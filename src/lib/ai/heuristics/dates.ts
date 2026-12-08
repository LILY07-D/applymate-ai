const MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5,
  jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

const MONTH_RE = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DATE_TOKEN = `(?:${MONTH_RE}\\.?\\s*'?\\d{2,4}|\\d{1,2}[/.-]\\d{2,4}|(?:19|20)\\d{2})`;
const END_TOKEN = `(?:${DATE_TOKEN}|present|current|now|till date|to date|ongoing)`;

/** Matches "Jan 2020 – Present", "03/2019 - 08/2021", "2018 to 2020" … */
export const DATE_RANGE_RE = new RegExp(`(${DATE_TOKEN})\\s*(?:-|–|—|to|until|till)\\s*(${END_TOKEN})`, "i");

export function parseDateToken(token: string | undefined): Date | null {
  if (!token) return null;
  const t = token.trim().toLowerCase();
  if (/present|current|now|till date|to date|ongoing/.test(t)) return new Date();
  let m = t.match(new RegExp(`^(${MONTH_RE})\\.?\\s*'?(\\d{2,4})$`, "i"));
  if (m) {
    const month = MONTHS[m[1].slice(0, 3)] ?? MONTHS[m[1]] ?? 0;
    let year = Number(m[2]);
    if (year < 100) year += 2000;
    return new Date(Date.UTC(year, month, 1));
  }
  m = t.match(/^(\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    let year = Number(m[2]);
    if (year < 100) year += 2000;
    return new Date(Date.UTC(year, Math.max(0, Math.min(11, Number(m[1]) - 1)), 1));
  }
  m = t.match(/^((?:19|20)\d{2})$/);
  if (m) return new Date(Date.UTC(Number(m[1]), 0, 1));
  return null;
}

export function isPresent(token?: string) {
  return !!token && /present|current|now|till date|to date|ongoing/i.test(token);
}

/** Total years across ranges, merging overlaps. Returns one decimal. */
export function totalYears(ranges: { start?: string; end?: string }[]): number {
  const spans = ranges
    .map((r) => [parseDateToken(r.start), parseDateToken(r.end ?? "present")] as const)
    .filter((x): x is readonly [Date, Date] => !!x[0] && !!x[1] && x[1] >= x[0])
    .map(([a, b]) => [a.getTime(), b.getTime()] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const s of spans) {
    if (!cur) cur = [...s];
    else if (s[0] <= cur[1]) cur[1] = Math.max(cur[1], s[1]);
    else {
      total += cur[1] - cur[0];
      cur = [...s];
    }
  }
  if (cur) total += cur[1] - cur[0];
  return Math.round((total / (365.25 * 24 * 3600 * 1000)) * 10) / 10;
}
