/* ApplyMate popup: load an approved application from ApplyMate, then fill the current form. */
"use strict";

const $ = (id) => document.getElementById(id);
const BLOCKED = /(^|\.)(linkedin\.com|naukri\.com|indeed\.com|indeed\.co\.in)$/i;

function status(text, kind) {
  const el = $("status");
  el.textContent = text || "";
  el.className = kind || "";
}

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function runInTab(tabId, file, fnName, arg) {
  await chrome.scripting.executeScript({ target: { tabId }, files: [file] });
  const [res] = await chrome.scripting.executeScript({
    target: { tabId },
    func: (name, a) => window[name](a),
    args: [fnName, arg ?? null],
  });
  return res && res.result;
}

function button(text, onClick, secondary) {
  const b = document.createElement("button");
  b.textContent = text;
  if (secondary) b.className = "secondary";
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { await onClick(); } catch (e) { status(e && e.message ? e.message : String(e), "error"); }
    b.disabled = false;
  });
  return b;
}

async function render() {
  const { pkg } = await chrome.storage.local.get("pkg");
  const tab = await currentTab();
  let host = "";
  try { host = new URL(tab.url).hostname; } catch { /* chrome:// pages */ }

  const loaded = $("loaded");
  loaded.innerHTML = "";
  if (pkg) {
    const title = document.createElement("div");
    title.innerHTML = "<b></b><div class='muted'></div>";
    title.querySelector("b").textContent = `${pkg.job?.title || "Application"}${pkg.job?.company ? " · " + pkg.job.company : ""}`;
    const files = [pkg.files?.resume && "CV", pkg.files?.cover_letter && "cover letter"].filter(Boolean).join(" + ") || "no files";
    title.querySelector(".muted").textContent = `Loaded ${new Date(pkg.loadedAt).toLocaleString()} · ${files}`;
    loaded.appendChild(title);
  } else {
    loaded.innerHTML = "<div class='muted'>Nothing loaded yet. Open an <b>approved</b> application in ApplyMate and click <b>Load from this ApplyMate page</b>.</div>";
  }

  const actions = $("actions");
  actions.innerHTML = "";

  actions.appendChild(button("Load from this ApplyMate page", async () => {
    status("Loading…");
    const res = await runInTab(tab.id, "reader.js", "__applymateRead");
    if (!res || res.error) { status(res?.error || "This doesn't look like an ApplyMate application page.", "error"); return; }
    await chrome.storage.local.set({ pkg: res.pkg });
    status("Loaded. Now open the job's application form and click Fill this form.", "ok");
    render();
  }, Boolean(pkg)));

  if (pkg) {
    if (BLOCKED.test(host)) {
      status("Filling is switched off on this site to protect your account. Copy your answers from ApplyMate instead.", "error");
    } else {
      actions.appendChild(button("Fill this form", async () => {
        status("Filling…");
        const r = await runInTab(tab.id, "filler.js", "__applymateFill", pkg);
        if (!r) { status("This page can't be filled (browser pages and some sites block extensions).", "error"); return; }
        if (r.blocked) { status("Filling is switched off on this site.", "error"); return; }
        const parts = [`Filled ${r.filled} field(s)`];
        if (r.attached.length) parts.push(`attached your ${r.attached.join(" and ")}`);
        status(`${parts.join(", ")}. Check everything highlighted in purple, then press Submit yourself.`, "ok");
      }));
    }
    actions.appendChild(button("Clear loaded application", async () => {
      await chrome.storage.local.remove("pkg");
      status("Cleared.");
      render();
    }, true));
  }
}

render().catch((e) => status(e.message, "error"));
