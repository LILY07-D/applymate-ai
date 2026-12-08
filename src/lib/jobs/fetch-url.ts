import "server-only";
import { lookup } from "node:dns/promises";
import net from "node:net";
import * as cheerio from "cheerio";

/**
 * Fetch a job page that the user explicitly pasted. One polite GET, no login,
 * no CAPTCHA solving, no retries against bot protection. Private/internal
 * addresses are blocked (SSRF protection).
 */

const BLOCKED_HOSTS_HINT: Record<string, string> = {
  "linkedin.com": "LinkedIn",
  "naukri.com": "Naukri",
  "indeed.com": "Indeed",
  "glassdoor.com": "Glassdoor",
};

export class UrlImportError extends Error {}

function isPrivateIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new UrlImportError("That doesn't look like a valid URL.");
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new UrlImportError("Only http(s) links are supported.");
  if (url.username || url.password) throw new UrlImportError("Links with credentials are not allowed.");
  const host = url.hostname;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new UrlImportError("Internal addresses are not allowed.");
  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addrs.length === 0) throw new UrlImportError("Could not resolve that website.");
  if (addrs.some((a) => isPrivateIp(a.address))) throw new UrlImportError("Internal addresses are not allowed.");
  return url;
}

export function platformName(url: URL) {
  const h = url.hostname.replace(/^www\./, "");
  for (const [k, v] of Object.entries(BLOCKED_HOSTS_HINT)) if (h === k || h.endsWith("." + k)) return v;
  return null;
}

export interface FetchedPage {
  url: string;
  title: string;
  text: string;
  /** JSON-LD JobPosting data when the page publishes it (common on career sites) */
  structured?: { title?: string; company?: string; location?: string; datePosted?: string; description?: string; remote?: boolean };
}

export async function fetchJobPage(raw: string): Promise<FetchedPage> {
  const url = await assertPublicUrl(raw);
  const platform = platformName(url);
  let res: Response;
  try {
    res = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": "ApplyMateAI/1.0 (personal job-application assistant; single user-initiated request)", Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(15000),
    });
    // follow at most 3 redirects, re-checking each hop
    for (let i = 0; i < 3 && res.status >= 300 && res.status < 400 && res.headers.get("location"); i++) {
      const next = await assertPublicUrl(new URL(res.headers.get("location")!, url).toString());
      res = await fetch(next, { redirect: "manual", headers: { "User-Agent": "ApplyMateAI/1.0" }, signal: AbortSignal.timeout(15000) });
    }
  } catch (e) {
    if (e instanceof UrlImportError) throw e;
    throw new UrlImportError("Couldn't reach that page. Paste the job description text instead.");
  }
  if (!res.ok) {
    throw new UrlImportError(
      platform
        ? `${platform} doesn't allow automated access to job pages (HTTP ${res.status}). Open the job in your browser and paste the description instead.`
        : `The page returned HTTP ${res.status}. Paste the job description text instead.`,
    );
  }
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("html") && !type.includes("text")) throw new UrlImportError("That link isn't a web page.");
  const html = (await res.text()).slice(0, 2_000_000);
  return parseJobHtml(html, url.toString(), platform);
}

export function parseJobHtml(html: string, url: string, platform: string | null = null): FetchedPage {
  const $ = cheerio.load(html);
  let structured: FetchedPage["structured"];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      const items = Array.isArray(data) ? data : data["@graph"] ?? [data];
      for (const it of items) {
        if (it?.["@type"] === "JobPosting") {
          const loc = Array.isArray(it.jobLocation) ? it.jobLocation[0] : it.jobLocation;
          const addr = loc?.address ?? {};
          structured = {
            title: it.title,
            company: typeof it.hiringOrganization === "string" ? it.hiringOrganization : it.hiringOrganization?.name,
            location: [addr.addressLocality, addr.addressRegion, addr.addressCountry?.name ?? addr.addressCountry].filter(Boolean).join(", "),
            datePosted: it.datePosted,
            description: it.description ? cheerio.load(it.description).text() : undefined,
            remote: it.jobLocationType === "TELECOMMUTE",
          };
        }
      }
    } catch {
      /* ignore malformed JSON-LD */
    }
  });
  $("script, style, noscript, svg, nav, footer, header, iframe, form").remove();
  // keep line structure for lists/headings
  $("br").replaceWith("\n");
  $("li").each((_, el) => { $(el).prepend("\n• "); });
  $("p, div, h1, h2, h3, h4, h5, h6, section, article, ul, ol, tr").each((_, el) => { $(el).append("\n"); });
  const main = $("main").text() || $("article").text() || $("body").text();
  const text = (structured?.description && structured.description.length > 200 ? structured.description : main)
    .replace(/[ \t ]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim()
    .slice(0, 40000);
  if (text.length < 200) {
    throw new UrlImportError(
      platform
        ? `${platform} shows job details only to signed-in browsers, so ApplyMate can't read it. Please paste the job description instead.`
        : "The page didn't contain a readable job description (it may require JavaScript or a login). Please paste the description instead.",
    );
  }
  return { url, title: $("title").first().text().trim(), text, structured };
}
