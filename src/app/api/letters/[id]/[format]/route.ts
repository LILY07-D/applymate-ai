import { NextResponse } from "next/server";
import { fileResponse, withStore } from "@/lib/api";
import { letterToDocx, letterToPdf } from "@/lib/documents/generate";

export async function GET(request: Request, ctx: { params: Promise<{ id: string; format: string }> }) {
  const { id, format } = await ctx.params;
  if (format !== "pdf" && format !== "docx") return NextResponse.json({ error: "Unsupported format" }, { status: 400 });
  return withStore(async (store) => {
    const l = await store.collection("cover_letters").get(id);
    if (!l) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const job = await store.collection("jobs").get(l.job_id);
    const title = `Cover letter - ${job?.company || "Job"} - v${l.version}`.replace(/[^\w\- ]+/g, "");
    return format === "pdf"
      ? fileResponse(await letterToPdf(l.body, title), `${title}.pdf`, "application/pdf", new URL(request.url).searchParams.get("inline") === "1")
      : fileResponse(await letterToDocx(l.body, title), `${title}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  });
}
