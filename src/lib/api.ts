import "server-only";
import { NextResponse } from "next/server";
import { tryGetStore, type UserStore } from "@/lib/data";

/** Wrap a route handler: resolves the user's store (401 if signed out) and converts errors to JSON. */
export async function withStore(fn: (store: UserStore) => Promise<Response>): Promise<Response> {
  const store = await tryGetStore();
  if (!store) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  try {
    return await fn(store);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unexpected error";
    console.error("[api]", message);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export function fileResponse(bytes: Uint8Array, fileName: string, mime: string, inline = false) {
  const safe = fileName.replace(/[^\w.\- ]+/g, "_");
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safe}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
