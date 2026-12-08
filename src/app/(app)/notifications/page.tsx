import Link from "next/link";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { ActionButton } from "@/components/shared/action-button";
import { DemoBadge } from "@/components/shared/badges";
import { getStore } from "@/lib/data";
import { markAllReadAction, clearNotificationsAction } from "@/app/actions/notifications";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const store = await getStore();
  const items = await store.collection("notifications").list({ limit: 100 });
  const unread = items.filter((n) => !n.read).length;
  return (
    <div>
      <PageHeader title="Notifications" description="New strong matches, interview reminders and application updates."
        actions={<>{unread > 0 && <ActionButton size="sm" variant="outline" action={markAllReadAction}><CheckCheck /> Mark all read</ActionButton>}{items.some((n) => n.read) && <ActionButton size="sm" variant="ghost" action={clearNotificationsAction}><Trash2 /> Clear read</ActionButton>}</>} />
      {items.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications" description="You'll be notified here when a new job scores above your strong-match threshold or an application reaches the interview stage." />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {items.map((n) => (
              <div key={n.id} className={`flex items-start gap-3 px-5 py-4 ${n.read ? "" : "bg-blue-50/40"}`}>
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-muted-foreground/30" : "bg-violet-600"}`} />
                <div className="flex-1">
                  <div className="text-sm font-medium">{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title} <DemoBadge show={n.is_demo} /></div>
                  <div className="text-sm text-muted-foreground">{n.body}</div>
                </div>
                <span className="text-xs text-muted-foreground">{timeAgo(n.created_at)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
