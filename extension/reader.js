/*
 * Reads the approved application package from an ApplyMate application page.
 * Injected only when the user clicks "Load from this ApplyMate page" in the popup.
 * Files are downloaded with the user's own ApplyMate session (same site), and the
 * package is kept only in this browser's extension storage.
 */
(function () {
  "use strict";

  function toBase64(buf) {
    var bytes = new Uint8Array(buf), out = "", chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) out += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(out);
  }

  async function download(file) {
    if (!file || !file.url) return null;
    var url = new URL(file.url, location.href);
    if (url.origin !== location.origin) return null; // only ApplyMate's own files
    var res = await fetch(url.href, { credentials: "same-origin" });
    if (!res.ok) throw new Error("Couldn't download " + file.name + " (HTTP " + res.status + ")");
    return { name: file.name, type: res.headers.get("content-type") || "application/pdf", base64: toBase64(await res.arrayBuffer()) };
  }

  async function read() {
    var node = document.getElementById("applymate-extension-package");
    if (!node) {
      return { error: document.querySelector('[data-testid="approve-application"]')
        ? "Approve this application first. The extension only uses approved answers."
        : "Open an approved application in ApplyMate (Applications → your job), then try again." };
    }
    var pkg;
    try { pkg = JSON.parse(node.textContent || "{}"); } catch { return { error: "The application data on this page couldn't be read." }; }
    if (pkg.version !== 1) return { error: "Please update the ApplyMate extension (Settings → Browser extension)." };
    var files = {};
    try {
      files.resume = await download(pkg.files && pkg.files.resume);
      files.cover_letter = await download(pkg.files && pkg.files.cover_letter);
    } catch (e) { return { error: e.message }; }
    return { pkg: { version: 1, loadedAt: new Date().toISOString(), job: pkg.job, fields: pkg.fields, answers: pkg.answers, files: files } };
  }

  window.__applymateRead = read;
})();
