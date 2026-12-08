"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileUp, Loader2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CVUploader({ hasProfile, maxMb, compact = false }: { hasProfile: boolean; maxMb: number; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [replaceProfile, setReplaceProfile] = useState(!hasProfile);
  const router = useRouter();

  async function upload(file: File) {
    const ext = file.name.toLowerCase().split(".").pop();
    if (!["pdf", "docx", "txt"].includes(ext ?? "")) return toast.error("Please choose a PDF, DOCX or TXT file.");
    if (file.size > maxMb * 1024 * 1024) return toast.error(`File is larger than ${maxMb} MB.`);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("replaceProfile", String(replaceProfile || !hasProfile));
      const res = await fetch("/api/cv/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      toast.success(
        replaceProfile || !hasProfile
          ? `CV uploaded. Extracted ${data.roles} role(s) and ${data.skills} skills using ${data.method === "ai" ? "Claude AI" : "the offline engine"}.`
          : "CV uploaded and set as your master CV. Your edited profile was kept.",
      );
      if (data.aiError) toast.warning(`AI extraction failed, offline engine used instead: ${data.aiError}`);
      router.push(replaceProfile || !hasProfile ? "/profile?fresh=1" : "/cv");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) upload(f); }}
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 text-center transition-colors",
          compact ? "py-6" : "py-12",
          drag ? "border-primary bg-blue-50/50" : "border-border bg-muted/20",
        )}
      >
        {busy ? <Loader2 className="size-8 animate-spin text-primary" /> : <UploadCloud className="size-8 text-primary" />}
        <p className="mt-3 text-sm font-medium">{busy ? "Reading your CV…" : "Drag & drop your CV here"}</p>
        <p className="mt-1 text-xs text-muted-foreground">PDF, DOCX or TXT · max {maxMb} MB · stored privately</p>
        <input ref={input} type="file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="hidden" data-testid="cv-file-input" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
        <Button className="mt-4" variant="brand" disabled={busy} onClick={() => input.current?.click()}>
          <FileUp /> {hasProfile ? "Upload a new version" : "Choose file"}
        </Button>
      </div>
      {hasProfile && (
        <label className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
          <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={replaceProfile} onChange={(e) => setReplaceProfile(e.target.checked)} />
          <span>Re-extract my profile from the new CV <span className="text-xs">(overwrites manual profile edits; leave unticked to keep them)</span></span>
        </label>
      )}
    </div>
  );
}
