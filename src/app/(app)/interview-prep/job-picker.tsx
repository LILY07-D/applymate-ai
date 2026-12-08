"use client";
import { useRouter } from "next/navigation";
import { NativeSelect } from "@/components/ui/select";

export function JobPicker({ jobs, value }: { jobs: { id: string; label: string }[]; value: string }) {
  const router = useRouter();
  return (
    <NativeSelect className="max-w-md" value={value} onChange={(e) => router.push(`/interview-prep?job=${e.target.value}`)} aria-label="Choose a job">
      {jobs.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
    </NativeSelect>
  );
}
