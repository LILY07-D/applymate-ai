import { NextResponse } from "next/server";
import { fileResponse, withStore } from "@/lib/api";
import { resumeToDocx, resumeToPdf } from "@/lib/documents/generate";

export async function GET(request: Request, ctx: { params: Promise<{ id: string; format: string }> }) {
  const { id, format } = await ctx.params;
  if (format !== "pdf" && format !== "docx") return NextResponse.json({ error: "Unsupported format" }, { status: 400 });
  return withStore(async (store) => {
    const r = await store.collection("tailored_resumes").get(id);
    if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const job = await store.collection("jobs").get(r.job_id);
    const base = `${r.content.full_name || "CV"} - ${job?.company || "Tailored"} - v${r.version}`.replace(/[^\w\- ]+/g, "");
    const inline = new URL(request.url).searchParams.get("inline") === "1";
    return format === "pdf"
      ? fileResponse(await resumeToPdf(r.content), `${base}.pdf`, "application/pdf", inline)
      : fileResponse(await resumeToDocx(r.content), `${base}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  });
}
