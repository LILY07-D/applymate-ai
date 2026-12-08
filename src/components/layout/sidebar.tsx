"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, UserRound, FileText, Search, Sparkles, KanbanSquare, MessagesSquare, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/profile", label: "My Profile", icon: UserRound },
  { href: "/cv", label: "My CV", icon: FileText },
  { href: "/find-jobs", label: "Find Jobs", icon: Search },
  { href: "/jobs", label: "Matched Jobs", icon: Sparkles },
  { href: "/applications", label: "Applications", icon: KanbanSquare },
  { href: "/interview-prep", label: "Interview Preparation", icon: MessagesSquare },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-white text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-border" : "text-muted-foreground hover:bg-white/70 hover:text-foreground",
            )}
          >
            <Icon className={cn("size-4", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar({ footer }: { footer?: React.ReactNode }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r bg-sidebar px-3 py-5 lg:flex">
      <Link href="/dashboard" className="px-2 pb-6">
        <Brand />
      </Link>
      <SidebarNav />
      <div className="mt-auto">{footer}</div>
    </aside>
  );
}
