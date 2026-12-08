// Generates PDF + DOCX versions of tests/fixtures/sample-cv.txt for parser and upload tests.
import { readFileSync, writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { Document, Packer, Paragraph, TextRun } from "docx";

const text = readFileSync("tests/fixtures/sample-cv.txt", "utf8");
const ascii = (s) => s.replace(/[–—]/g, "-").replace(/•/g, "-").replace(/[^\x20-\x7E]/g, "");

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
let page = pdf.addPage([595, 842]);
let y = 800;
for (const line of text.split("\n")) {
  if (y < 50) { page = pdf.addPage([595, 842]); y = 800; }
  page.drawText(ascii(line), { x: 50, y, size: 9.5, font });
  y -= 14;
}
writeFileSync("tests/fixtures/sample-cv.pdf", await pdf.save());

const doc = new Document({ sections: [{ children: text.split("\n").map((l) => new Paragraph({ children: [new TextRun(l)] })) }] });
writeFileSync("tests/fixtures/sample-cv.docx", await Packer.toBuffer(doc));
console.log("fixtures written");
