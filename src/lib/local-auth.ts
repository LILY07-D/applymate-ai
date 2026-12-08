import { createHash } from "node:crypto";

export const LOCAL_AUTH_COOKIE = "am_local_auth";

/** Token stored in an httpOnly cookie when LOCAL_APP_PASSWORD is set (local mode only). */
export function localAuthToken(password: string) {
  return createHash("sha256").update(`applymate-local:${password}`).digest("hex");
}
