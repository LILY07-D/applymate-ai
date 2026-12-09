// Packs ./extension into public/applymate-extension.zip (served from Settings → Browser extension).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import JSZip from "jszip";

const dir = new URL("../extension/", import.meta.url).pathname;
const zip = new JSZip();
const folder = zip.folder("applymate-extension");
for (const f of readdirSync(dir)) folder.file(f, readFileSync(join(dir, f)));
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
mkdirSync(new URL("../public/", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/applymate-extension.zip", import.meta.url), buf);
console.log(`extension v${manifest.version} packed (${buf.length} bytes)`);
