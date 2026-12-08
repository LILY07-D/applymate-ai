import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { AlignmentType, BorderStyle, Document, Packer, Paragraph, TextRun, TabStopType } from "docx";
import type { TailoredResumeContent } from "@/lib/types";

/* ---------------- shared helpers ---------------- */

function dateRange(a?: string, b?: string) {
  return [a, b].filter(Boolean).join(" – ");
}

/** Helvetica in pdf-lib only supports WinAnsi; map common Unicode punctuation and drop the rest. */
export function toWinAnsi(s: string) {
  return (s ?? "")
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/[•●▪◦‣∙]/g, "-")
    .replace(/…/g, "...")
    .replace(/₹/g, "Rs.")
    .replace(/ /g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF€]/g, "");
}

/* ---------------- PDF ---------------- */

interface Ctx { doc: PDFDocument; page: PDFPage; y: number; font: PDFFont; bold: PDFFont; italic: PDFFont }
const MARGIN = 50;
const WIDTH = 595.28; // A4
const HEIGHT = 841.89;
const NAVY = rgb(0.06, 0.11, 0.24);
const ACCENT = rgb(0.17, 0.29, 0.85);
const GREY = rgb(0.35, 0.4, 0.5);

function ensure(ctx: Ctx, needed: number) {
  if (ctx.y - needed < MARGIN) {
    ctx.page = ctx.doc.addPage([WIDTH, HEIGHT]);
    ctx.y = HEIGHT - MARGIN;
  }
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = toWinAnsi(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function text(ctx: Ctx, s: string, opts: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; indent?: number; gap?: number; bullet?: boolean } = {}) {
  const size = opts.size ?? 10;
  const font = opts.font ?? ctx.font;
  const indent = opts.indent ?? 0;
  const lh = size * 1.35;
  const lines = wrap(s, font, size, WIDTH - 2 * MARGIN - indent - (opts.bullet ? 10 : 0));
  lines.forEach((ln, i) => {
    ensure(ctx, lh);
    if (opts.bullet && i === 0) ctx.page.drawText("-", { x: MARGIN + indent, y: ctx.y - size, size, font, color: GREY });
    ctx.page.drawText(ln, { x: MARGIN + indent + (opts.bullet ? 10 : 0), y: ctx.y - size, size, font, color: opts.color ?? NAVY });
    ctx.y -= lh;
  });
  ctx.y -= opts.gap ?? 0;
}

function rowWithRight(ctx: Ctx, left: string, right: string, size = 10.5) {
  ensure(ctx, size * 1.4);
  const r = toWinAnsi(right);
  const rw = ctx.font.widthOfTextAtSize(r, size - 1);
  const leftLines = wrap(left, ctx.bold, size, WIDTH - 2 * MARGIN - rw - 12);
  ctx.page.drawText(leftLines[0] ?? "", { x: MARGIN, y: ctx.y - size, size, font: ctx.bold, color: NAVY });
  if (r) ctx.page.drawText(r, { x: WIDTH - MARGIN - rw, y: ctx.y - size, size: size - 1, font: ctx.font, color: GREY });
  ctx.y -= size * 1.4;
  for (const extra of leftLines.slice(1)) text(ctx, extra, { font: ctx.bold, size });
}

function heading(ctx: Ctx, title: string) {
  ensure(ctx, 34);
  ctx.y -= 8;
  ctx.page.drawText(title.toUpperCase(), { x: MARGIN, y: ctx.y - 11, size: 10.5, font: ctx.bold, color: ACCENT });
  ctx.y -= 15;
  ctx.page.drawLine({ start: { x: MARGIN, y: ctx.y }, end: { x: WIDTH - MARGIN, y: ctx.y }, thickness: 0.6, color: rgb(0.85, 0.87, 0.92) });
  ctx.y -= 6;
}

export async function resumeToPdf(c: TailoredResumeContent): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${c.full_name || "Resume"} - CV`);
  doc.setCreator("ApplyMate AI");
  const ctx: Ctx = {
    doc, page: doc.addPage([WIDTH, HEIGHT]), y: HEIGHT - MARGIN,
    font: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold), italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  text(ctx, c.full_name || "Your Name", { size: 20, font: ctx.bold, gap: 2 });
  if (c.headline) text(ctx, c.headline, { size: 11.5, color: ACCENT, gap: 2 });
  const contact = [c.contact.email, c.contact.phone, c.contact.location, c.contact.linkedin_url, c.contact.portfolio_url].filter(Boolean).join("  |  ");
  if (contact) text(ctx, contact, { size: 9, color: GREY, gap: 4 });

  if (c.summary) { heading(ctx, "Professional Summary"); text(ctx, c.summary, { gap: 2 }); }
  if (c.skills.length) { heading(ctx, "Skills"); text(ctx, c.skills.join("  ·  ").replace(/·/g, "|"), { gap: 2 }); }
  if (c.experience.length) {
    heading(ctx, "Experience");
    for (const e of c.experience) {
      rowWithRight(ctx, [e.title, e.company].filter(Boolean).join(" — ").replace(/—/g, "-"), dateRange(e.start_date, e.end_date));
      if (e.location) text(ctx, e.location, { size: 9, font: ctx.italic, color: GREY });
      for (const b of e.bullets) text(ctx, b, { bullet: true, indent: 4 });
      ctx.y -= 5;
    }
  }
  if (c.projects.length) {
    heading(ctx, "Projects");
    for (const p of c.projects) {
      rowWithRight(ctx, p.name, "");
      if (p.description) text(ctx, p.description);
      if (p.technologies.length) text(ctx, `Technologies: ${p.technologies.join(", ")}`, { size: 9, color: GREY });
      ctx.y -= 4;
    }
  }
  if (c.education.length) {
    heading(ctx, "Education");
    for (const e of c.education) {
      rowWithRight(ctx, [e.degree, e.field].filter(Boolean).join(", ") || e.institution, dateRange(e.start_date, e.end_date));
      const sub = [e.degree || e.field ? e.institution : "", e.grade ? `Grade: ${e.grade}` : ""].filter(Boolean).join("  |  ");
      if (sub) text(ctx, sub, { size: 9.5, color: GREY, gap: 3 });
    }
  }
  if (c.certifications.length) { heading(ctx, "Certifications"); for (const x of c.certifications) text(ctx, x, { bullet: true }); }
  if (c.achievements.length) { heading(ctx, "Achievements"); for (const x of c.achievements) text(ctx, x, { bullet: true }); }
  return doc.save();
}

export async function letterToPdf(body: string, title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator("ApplyMate AI");
  const ctx: Ctx = {
    doc, page: doc.addPage([WIDTH, HEIGHT]), y: HEIGHT - MARGIN - 10,
    font: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold), italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  for (const para of body.split(/\n\s*\n/)) {
    for (const line of para.split("\n")) text(ctx, line, { size: 11 });
    ctx.y -= 9;
  }
  return doc.save();
}

/* ---------------- DOCX ---------------- */

const FONT = "Calibri";
function h(title: string) {
  return new Paragraph({
    spacing: { before: 220, after: 80 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "D9DEEA", space: 2 } },
    children: [new TextRun({ text: title.toUpperCase(), bold: true, size: 21, color: "2C4BD9", font: FONT })],
  });
}
function p(textValue: string, opts: { bold?: boolean; size?: number; color?: string; italics?: boolean; after?: number } = {}) {
  return new Paragraph({ spacing: { after: opts.after ?? 60 }, children: [new TextRun({ text: textValue, bold: opts.bold, italics: opts.italics, size: opts.size ?? 21, color: opts.color ?? "0F1B3D", font: FONT })] });
}
function rightRow(left: string, right: string) {
  return new Paragraph({
    spacing: { before: 100, after: 30 },
    tabStops: [{ type: TabStopType.RIGHT, position: 9600 }],
    children: [new TextRun({ text: left, bold: true, size: 22, font: FONT, color: "0F1B3D" }), new TextRun({ text: right ? `\t${right}` : "", size: 19, font: FONT, color: "5B6787" })],
  });
}
function bullet(textValue: string) {
  return new Paragraph({ bullet: { level: 0 }, spacing: { after: 40 }, children: [new TextRun({ text: textValue, size: 21, font: FONT, color: "0F1B3D" })] });
}

export async function resumeToDocx(c: TailoredResumeContent): Promise<Uint8Array> {
  const children: Paragraph[] = [];
  children.push(new Paragraph({ children: [new TextRun({ text: c.full_name || "Your Name", bold: true, size: 40, font: FONT, color: "0F1B3D" })] }));
  if (c.headline) children.push(p(c.headline, { color: "2C4BD9", size: 23 }));
  const contact = [c.contact.email, c.contact.phone, c.contact.location, c.contact.linkedin_url, c.contact.portfolio_url].filter(Boolean).join("  |  ");
  if (contact) children.push(p(contact, { size: 18, color: "5B6787", after: 120 }));
  if (c.summary) { children.push(h("Professional Summary")); children.push(p(c.summary)); }
  if (c.skills.length) { children.push(h("Skills")); children.push(p(c.skills.join("  |  "))); }
  if (c.experience.length) {
    children.push(h("Experience"));
    for (const e of c.experience) {
      children.push(rightRow([e.title, e.company].filter(Boolean).join(" — "), dateRange(e.start_date, e.end_date)));
      if (e.location) children.push(p(e.location, { italics: true, size: 18, color: "5B6787" }));
      e.bullets.forEach((b) => children.push(bullet(b)));
    }
  }
  if (c.projects.length) {
    children.push(h("Projects"));
    for (const pr of c.projects) {
      children.push(rightRow(pr.name, ""));
      if (pr.description) children.push(p(pr.description));
      if (pr.technologies.length) children.push(p(`Technologies: ${pr.technologies.join(", ")}`, { size: 18, color: "5B6787" }));
    }
  }
  if (c.education.length) {
    children.push(h("Education"));
    for (const e of c.education) {
      children.push(rightRow([e.degree, e.field].filter(Boolean).join(", ") || e.institution, dateRange(e.start_date, e.end_date)));
      const sub = [e.degree || e.field ? e.institution : "", e.grade ? `Grade: ${e.grade}` : ""].filter(Boolean).join("  |  ");
      if (sub) children.push(p(sub, { size: 19, color: "5B6787" }));
    }
  }
  if (c.certifications.length) { children.push(h("Certifications")); c.certifications.forEach((x) => children.push(bullet(x))); }
  if (c.achievements.length) { children.push(h("Achievements")); c.achievements.forEach((x) => children.push(bullet(x))); }

  const doc = new Document({
    creator: "ApplyMate AI",
    title: `${c.full_name} CV`,
    sections: [{ properties: { page: { margin: { top: 900, bottom: 900, left: 1000, right: 1000 } } }, children }],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

export async function letterToDocx(body: string, title: string): Promise<Uint8Array> {
  const doc = new Document({
    creator: "ApplyMate AI",
    title,
    sections: [{
      properties: { page: { margin: { top: 1200, bottom: 1200, left: 1200, right: 1200 } } },
      children: body.split(/\n\s*\n/).map((para) => new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { after: 200 },
        children: para.split("\n").flatMap((line, i) => [new TextRun({ text: line, size: 22, font: FONT, break: i > 0 ? 1 : 0 })]),
      })),
    }],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}
