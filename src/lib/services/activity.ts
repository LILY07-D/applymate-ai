import "server-only";
import type { UserStore } from "@/lib/data";
import type { Notification } from "@/lib/types";

export async function logActivity(store: UserStore, kind: string, message: string, link?: string) {
  await store.collection("activities").insert({ kind, message, link });
}

export async function notify(store: UserStore, n: Pick<Notification, "kind" | "title" | "body" | "link" | "is_demo">) {
  await store.collection("notifications").insert({ ...n, read: false });
}
