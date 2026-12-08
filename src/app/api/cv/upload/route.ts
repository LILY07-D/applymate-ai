import { NextResponse } from "next/server";
import { withStore } from "@/lib/api";
import { uploadMasterCV } from "@/lib/services/profile";
import { FileValidationError } from "@/lib/documents/parse";
import { recomputeAllMatches } from "@/lib/services/jobs";

export async function POST(request: Request) {
  return withStore(async (store) => {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await uploadMasterCV(store, file.name, bytes, { replaceProfile: form.get("replaceProfile") === "true" });
      await recomputeAllMatches(store);
      return NextResponse.json({
        ok: true,
        resumeId: result.resume.id,
        method: result.method,
        aiError: result.aiError ?? null,
        skills: result.profile.technical_skills.length,
        roles: result.profile.experience.length,
      });
    } catch (e) {
      const status = e instanceof FileValidationError ? 415 : 400;
      return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status });
    }
  });
}
