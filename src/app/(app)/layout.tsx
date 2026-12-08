import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { getSessionUser, getStore } from "@/lib/data";
import { env, isAIConfigured } from "@/lib/env";
import { redirect } from "next/navigation";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const store = await getStore();
  const unread = (await store.collection("notifications").list({ where: { read: false } })).length;
  return (
    <div className="flex min-h-screen">
      <Sidebar
        footer={
          <div className="rounded-lg border bg-white p-3 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">You stay in control</p>
            <p className="mt-1">ApplyMate never submits an application without your explicit approval.</p>
          </div>
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar mode={user.mode} ai={isAIConfigured()} unread={unread} email={user.email} canSignOut={user.mode === "supabase" || Boolean(env.localPassword)} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
