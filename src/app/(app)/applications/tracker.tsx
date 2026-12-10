"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScorePill } from "@/components/shared/score";
import { DemoBadge } from "@/components/shared/badges";
import { handleResult } from "@/components/shared/action-button";
import { setStatusAction } from "@/app/actions/applications";
import { APPLICATION_STATUSES, STATUS_LABELS, type ApplicationStatus } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

export interface TrackerRow {
  id: string; company: string; title: string; score: number | null; applied_at: string | null; resume_label: string | null; letter_version: number | null;
  url: string | null; status: ApplicationStatus; notes: string; is_demo?: boolean; job_id: string; review_state: string;
  follow_up_due?: boolean;
}

export function Tracker({ rows, initialStatus }: { rows: TrackerRow[]; initialStatus: string }) {
  const [status, setStatus] = useState(initialStatus);
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const counts = useMemo(() => Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length])), [rows]);
  const list = rows.filter((r) => (status === "all" || r.status === status) && (!q || `${r.company} ${r.title} ${r.notes}`.toLowerCase().includes(q.toLowerCase())));

  const change = (row: TrackerRow, s: ApplicationStatus) => {
    if (s === "applied" && !row.applied_at && !window.confirm("Mark as Applied? Only do this if you have already submitted the application yourself.")) return;
    start(async () => handleResult(await setStatusAction(row.id, { status: s, note: "Changed in tracker" }), router));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setStatus("all")} className={cn("rounded-full border px-3 py-1 text-xs font-medium cursor-pointer", status === "all" ? "border-primary bg-primary text-white" : "bg-white hover:bg-muted")}>All ({rows.length})</button>
        {APPLICATION_STATUSES.map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={cn("rounded-full border px-3 py-1 text-xs font-medium cursor-pointer", status === s ? "border-primary bg-primary text-white" : "bg-white hover:bg-muted")}>{STATUS_LABELS[s]} ({counts[s]})</button>
        ))}
      </div>
      <Input className="max-w-sm" placeholder="Search company, position, notes" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search applications" />
      <div className="rounded-xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Company</TableHead><TableHead>Position</TableHead><TableHead>Match</TableHead><TableHead>Applied</TableHead>
              <TableHead className="hidden lg:table-cell">CV version</TableHead><TableHead className="hidden lg:table-cell">Cover letter</TableHead>
              <TableHead className="hidden md:table-cell">Link</TableHead><TableHead>Status</TableHead><TableHead className="hidden xl:table-cell">Notes</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.length === 0 && <TableRow><TableCell colSpan={9} className="py-10 text-center text-muted-foreground">No applications here.</TableCell></TableRow>}
            {list.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{r.company || "—"} <DemoBadge show={r.is_demo} /></TableCell>
                <TableCell><Link className="hover:underline" href={`/applications/${r.id}`}>{r.title || "Untitled"}</Link>{r.review_state === "approved" && !r.applied_at && <div className="text-[11px] text-violet-700">Approved · awaiting your submission</div>}{r.follow_up_due && <Link href={`/applications/${r.id}#follow-up`} className="block text-[11px] font-medium text-amber-700 hover:underline">Follow-up due</Link>}</TableCell>
                <TableCell><ScorePill score={r.score} /></TableCell>
                <TableCell className="text-sm text-muted-foreground whitespace-nowrap">{formatDate(r.applied_at)}</TableCell>
                <TableCell className="hidden lg:table-cell max-w-48 truncate text-sm text-muted-foreground">{r.resume_label ?? "—"}</TableCell>
                <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">{r.letter_version ? `v${r.letter_version}` : "—"}</TableCell>
                <TableCell className="hidden md:table-cell">{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-primary" aria-label="Open application URL"><ExternalLink className="size-4" /></a> : "—"}</TableCell>
                <TableCell>
                  <NativeSelect className="h-8 w-36 text-xs" value={r.status} disabled={pending} onChange={(e) => change(r, e.target.value as ApplicationStatus)} aria-label={`Status for ${r.title}`}>
                    {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                  </NativeSelect>
                </TableCell>
                <TableCell className="hidden xl:table-cell max-w-56 truncate text-sm text-muted-foreground" title={r.notes}>{r.notes || "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
