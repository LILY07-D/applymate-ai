"use server";
import { getStore } from "@/lib/data";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export async function markAllReadAction(): Promise<ActionResult> {
  try {
    const store = await getStore();
    for (const n of await store.collection("notifications").list({ where: { read: false } })) await store.collection("notifications").update(n.id, { read: true });
    return ok("All caught up.");
  } catch (e) {
    return fail(e);
  }
}

export async function clearNotificationsAction(): Promise<ActionResult> {
  try {
    await (await getStore()).collection("notifications").removeWhere({ read: true });
    return ok("Cleared read notifications.");
  } catch (e) {
    return fail(e);
  }
}
