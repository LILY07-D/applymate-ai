"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScorePill } from "@/components/shared/score";
import { DemoBadge, RecommendationBadge, StatusBadge } from "@/components/shared/badges";
import type { ApplicationStatus, Recommendation, WorkMode } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export interface JobRow {
  id: string; title: string; company: string; location: string; work_mode: WorkMode; source: string; created_at: string; is_demo?: boolean;
  score: number | null; recommendation: Recommendation | null; missing: number; status: ApplicationStatus | null; salary: string | null; posted_at: string | null;
}

export function JobsTable({ rows, threshold, initialFilter }: { rows: JobRow[]; threshold: number; initialFilter: string }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState(initialFilter);
  const [mode, setMode] = useState("any");
  const [sort, setSort] = useState("score");
  const router = useRouter();
  const list = useMemo(() => {
    const out = rows.filter((r) => {
      if (q && !`${r.title} ${r.company} ${r.location}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (filter === "strong" && (r.score ?? 0) < threshold) return false;
      if (filter === "unapplied" && r.status && !["saved", "matched", "ready_to_apply"].includes(r.status)) return false;
      if (mode !== "any" && r.work_mode !== mode) return false;
      return true;
    });
    return out.sort((a, b) => (sort === "score" ? (b.score ?? -1) - (a.score ?? -1) : b.created_at.localeCompare(a.created_at)));
  }, [rows, q, filter, mode, sort, threshold]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Input placeholder="Search title, company, location" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search jobs" />
        <NativeSelect value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Match filter">
          <option value="all">All jobs</option>
          <option value="strong">Strong matches (≥ {threshold})</option>
          <option value="unapplied">Not yet applied</option>
        </NativeSelect>
        <NativeSelect value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Work mode"><option value="any">Any work mode</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option></NativeSelect>
        <NativeSelect value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="score">Sort by match score</option><option value="recent">Sort by newest</option></NativeSelect>
      </div>
      <div className="rounded-xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Score</TableHead><TableHead>Role</TableHead><TableHead className="hidden md:table-cell">Location</TableHead>
              <TableHead className="hidden lg:table-cell">Recommendation</TableHead><TableHead className="hidden md:table-cell">Status</TableHead><TableHead className="hidden lg:table-cell">Added</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.length === 0 && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No jobs match these filters.</TableCell></TableRow>}
            {list.map((r) => (
              <TableRow key={r.id} className="cursor-pointer" onClick={() => router.push(`/jobs/${r.id}`)}>
                <TableCell><ScorePill score={r.score} /></TableCell>
                <TableCell>
                  <Link href={`/jobs/${r.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{r.title || "Untitled role"}</Link> <DemoBadge show={r.is_demo} />
                  <div className="text-xs text-muted-foreground">{r.company || "Unknown company"}{r.missing > 0 ? ` · ${r.missing} missing requirement${r.missing === 1 ? "" : "s"}` : ""}</div>
                </TableCell>
                <TableCell className="hidden md:table-cell text-sm text-muted-foreground">{[r.location, r.work_mode !== "unknown" ? r.work_mode : ""].filter(Boolean).join(" · ") || "—"}</TableCell>
                <TableCell className="hidden lg:table-cell">{r.recommendation ? <RecommendationBadge rec={r.recommendation} /> : <span className="text-xs text-muted-foreground">Upload CV to match</span>}</TableCell>
                <TableCell className="hidden md:table-cell">{r.status ? <StatusBadge status={r.status} /> : <span className="text-xs text-muted-foreground">—</span>}</TableCell>
                <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">{formatDate(r.created_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
