import { cn, scoreTone } from "@/lib/utils";

const TONE = {
  strong: { ring: "#10b981", text: "text-emerald-700", bg: "bg-emerald-50", label: "Strong" },
  good: { ring: "#2c4bd9", text: "text-blue-700", bg: "bg-blue-50", label: "Good" },
  fair: { ring: "#f59e0b", text: "text-amber-700", bg: "bg-amber-50", label: "Fair" },
  weak: { ring: "#ef4444", text: "text-red-700", bg: "bg-red-50", label: "Weak" },
};

export function ScoreRing({ score, size = 64, className }: { score: number; size?: number; className?: string }) {
  const tone = TONE[scoreTone(score)];
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className={cn("relative inline-flex items-center justify-center", className)} style={{ width: size, height: size }} aria-label={`Match score ${score} out of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#eef1f7" strokeWidth="6" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={tone.ring} strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
      </svg>
      <span className={cn("absolute font-semibold", tone.text, size >= 80 ? "text-2xl" : "text-base")}>{score}</span>
    </div>
  );
}

export function ScorePill({ score }: { score: number | null | undefined }) {
  if (score == null) return <span className="text-xs text-muted-foreground">—</span>;
  const tone = TONE[scoreTone(score)];
  return <span className={cn("inline-flex min-w-11 justify-center rounded-md px-2 py-0.5 text-xs font-semibold", tone.bg, tone.text)}>{score}</span>;
}
