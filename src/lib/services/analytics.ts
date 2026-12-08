import type { ApplicationRow } from "./applications";

export interface Analytics {
  total: number;
  submitted: number;
  responseRate: number | null;
  interviewRate: number | null;
  offers: number;
  avgScoreApplied: number | null;
  weekly: { label: string; count: number }[];
  bySource: { source: string; count: number }[];
  scoreBands: { band: string; applied: number; interviews: number }[];
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);

export function computeAnalytics(rows: ApplicationRow[], now = new Date()): Analytics {
  const submitted = rows.filter((r) => r.applied_at);
  const responded = submitted.filter((r) => ["interview", "rejected", "selected"].includes(r.status));
  const interviews = submitted.filter((r) => r.status === "interview" || r.status === "selected" || r.status_history.some((h) => h.status === "interview"));
  const scores = submitted.map((r) => r.score).filter((s): s is number => s != null);

  const weekly: Analytics["weekly"] = [];
  for (let i = 7; i >= 0; i--) {
    const start = new Date(now.getTime() - (i + 1) * 7 * 86400000);
    const end = new Date(now.getTime() - i * 7 * 86400000);
    weekly.push({
      label: end.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
      count: submitted.filter((r) => { const d = new Date(r.applied_at!); return d > start && d <= end; }).length,
    });
  }
  const sources = new Map<string, number>();
  for (const r of rows) sources.set(r.job?.source ?? "unknown", (sources.get(r.job?.source ?? "unknown") ?? 0) + 1);
  const bands = [["75–100", 75, 101], ["55–74", 55, 75], ["0–54", 0, 55]] as const;
  return {
    total: rows.length,
    submitted: submitted.length,
    responseRate: pct(responded.length, submitted.length),
    interviewRate: pct(interviews.length, submitted.length),
    offers: rows.filter((r) => r.status === "selected").length,
    avgScoreApplied: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    weekly,
    bySource: [...sources.entries()].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count),
    scoreBands: bands.map(([band, lo, hi]) => ({
      band,
      applied: submitted.filter((r) => r.score != null && r.score >= lo && r.score < hi).length,
      interviews: interviews.filter((r) => r.score != null && r.score >= lo && r.score < hi).length,
    })),
  };
}
