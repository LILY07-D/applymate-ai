import Link from "next/link";
import { Bell, Database, HardDrive, Sparkles, CircleSlash, LogOut } from "lucide-react";
import { MobileNav } from "./mobile-nav";
import { Brand } from "./brand";
import { signOutAction } from "@/app/actions/auth";
import { cn } from "@/lib/utils";

export function Topbar({ mode, ai, unread, email, canSignOut }: { mode: "local" | "supabase"; ai: boolean; unread: number; email: string | null; canSignOut: boolean }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-white/80 px-4 backdrop-blur md:px-8">
      <MobileNav />
      <div className="lg:hidden"><Brand /></div>
      <div className="ml-auto flex items-center gap-2">
        <span
          className={cn("hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs sm:inline-flex", mode === "supabase" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-50 text-slate-700")}
          title={mode === "supabase" ? "Data is stored in your Supabase project" : "Supabase not configured: data is stored on this computer in the .data folder"}
        >
          {mode === "supabase" ? <Database className="size-3.5" /> : <HardDrive className="size-3.5" />}
          {mode === "supabase" ? "Supabase" : "Local storage"}
        </span>
        <Link
          href="/settings#ai"
          className={cn("hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs sm:inline-flex", ai ? "border-violet-200 bg-violet-50 text-violet-800" : "border-amber-200 bg-amber-50 text-amber-800")}
          title={ai ? "Claude API is configured" : "No ANTHROPIC_API_KEY: using the offline rule-based engine"}
        >
          {ai ? <Sparkles className="size-3.5" /> : <CircleSlash className="size-3.5" />}
          {ai ? "Claude AI on" : "AI offline mode"}
        </Link>
        <Link href="/notifications" className="relative rounded-lg p-2 hover:bg-muted" aria-label={`Notifications (${unread} unread)`}>
          <Bell className="size-4.5 text-muted-foreground" />
          {unread > 0 && <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-violet-600 text-[10px] font-semibold text-white">{unread > 9 ? "9+" : unread}</span>}
        </Link>
        {email && <span className="hidden text-xs text-muted-foreground md:inline">{email}</span>}
        {canSignOut && (
          <form action={signOutAction}>
            <button className="rounded-lg p-2 hover:bg-muted cursor-pointer" aria-label="Sign out" title="Sign out"><LogOut className="size-4 text-muted-foreground" /></button>
          </form>
        )}
      </div>
    </header>
  );
}
