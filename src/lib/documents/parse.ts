import "server-only";

export const ALLOWED_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
} as const;

export class FileValidationError extends Error {}

/** Validate by extension, declared type AND magic bytes (never trust the browser's MIME type alone). */
export function detectFileKind(name: string, bytes: Uint8Array, maxMb: number): "pdf" | "docx" | "txt" {
  if (bytes.byteLength === 0) throw new FileValidationError("The file is empty.");
  if (bytes.byteLength > maxMb * 1024 * 1024) throw new FileValidationError(`The file is larger than ${maxMb} MB.`);
  const ext = name.toLowerCase().split(".").pop();
  const head = Array.from(bytes.slice(0, 5));
  const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46; // %PDF
  const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04; // PK..
  if (ext === "pdf" && isPdf) return "pdf";
  if (ext === "docx" && isZip) return "docx";
  if (ext === "txt" && !isPdf && !isZip) return "txt";
  if (ext === "doc") throw new FileValidationError("Old .doc files aren't supported. Please save as .docx or PDF.");
  throw new FileValidationError("Only PDF, DOCX or TXT files are accepted, and the file content must match its extension.");
}

export async function extractText(kind: "pdf" | "docx" | "txt", bytes: Uint8Array): Promise<string> {
  let text = "";
  if (kind === "pdf") {
    const { getDocumentProxy, extractText: pdfText } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const res = await pdfText(pdf, { mergePages: false });
    text = (res.text as string[]).join("\n");
  } else if (kind === "docx") {
    const mammoth = await import("mammoth");
    const res = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    text = res.value;
  } else {
    text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }
  return normaliseText(text);
}

export function normaliseText(text: string) {
  return text
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
