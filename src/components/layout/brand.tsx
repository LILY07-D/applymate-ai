import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <defs>
        <linearGradient id="am-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2c4bd9" />
          <stop offset="1" stopColor="#7c5cf5" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#am-g)" />
      <path d="M9.5 22.5 15 9.5h2l5.5 13" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m12.6 18.2 2.6 2.3 4.6-5" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".9" />
    </svg>
  );
}

export function Brand({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      <div className="leading-tight">
        <div className="text-[15px] font-semibold tracking-tight text-foreground">
          ApplyMate <span className="bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">AI</span>
        </div>
        <div className="text-[11px] text-muted-foreground">Job application assistant</div>
      </div>
    </div>
  );
}
