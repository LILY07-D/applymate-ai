import { NextResponse } from "next/server";
import { fileResponse, withStore } from "@/lib/api";

/** Download or preview (?inline=1) an original uploaded CV. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return withStore(async (store) => {
    const r = await store.collection("master_resumes").get(id);
    if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const bytes = await store.files.get(r.storage_path);
    if (!bytes) return NextResponse.json({ error: "File missing from storage" }, { status: 404 });
    const inline = new URL(request.url).searchParams.get("inline") === "1" && r.mime_type === "application/pdf";
    return fileResponse(bytes, r.file_name, r.mime_type, inline);
  });
}
