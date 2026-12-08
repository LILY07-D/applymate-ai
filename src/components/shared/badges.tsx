import { Badge } from "@/components/ui/badge";
import type { ApplicationStatus, Recommendation } from "@/lib/types";
import { STATUS_LABELS } from "@/lib/types";

const STATUS_VARIANT: Record<ApplicationStatus, "secondary" | "default" | "violet" | "success" | "warning" | "danger" | "outline"> = {
  saved: "secondary", matched: "default", ready_to_apply: "violet", applied: "default", interview: "warning", rejected: "danger", selected: "success", withdrawn: "outline",
};

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABELS[status]}</Badge>;
}

export function DemoBadge({ show }: { show?: boolean }) {
  if (!show) return null;
  return <Badge variant="demo" title="Sample data — not a real record">Demo</Badge>;
}

const REC: Record<Recommendation, { label: string; variant: "success" | "default" | "warning" | "danger" }> = {
  strong_apply: { label: "Strong match", variant: "success" },
  apply: { label: "Worth applying", variant: "default" },
  consider: { label: "Consider", variant: "warning" },
  skip: { label: "Probably skip", variant: "danger" },
};
export function RecommendationBadge({ rec }: { rec: Recommendation }) {
  const r = REC[rec];
  return <Badge variant={r.variant}>{r.label}</Badge>;
}

export function MethodBadge({ method }: { method?: string }) {
  if (!method) return null;
  const ai = method === "ai";
  return (
    <Badge variant={ai ? "violet" : "secondary"} title={ai ? "Generated with Claude" : "Generated offline with rule-based logic (no AI key configured or AI unavailable)"}>
      {ai ? "Claude AI" : method === "template" ? "Template" : method === "manual" ? "Manual" : "Offline engine"}
    </Badge>
  );
}
