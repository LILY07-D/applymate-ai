import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { LOCAL_AUTH_COOKIE, localAuthToken } from "@/lib/local-auth";
import { isEmailAllowed, isHostedDeployment, supabaseConfigProblem, supabaseKeyFromEnv, supabaseUrlFromEnv } from "@/lib/deploy-config";

const PUBLIC_PATHS = ["/login", "/auth/callback", "/setup"];

/**
 * Optimistic auth gate + Supabase session refresh. Real authorisation is enforced
 * again server-side (getStore) and in the database by Row Level Security.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  const url = supabaseUrlFromEnv();
  const key = supabaseKeyFromEnv();

  if (supabaseConfigProblem()) {
    // Settings were entered but look wrong: show what to fix instead of a cryptic error.
    if (pathname.startsWith("/setup")) return NextResponse.next();
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Supabase settings need fixing" }, { status: 503 });
    const setup = request.nextUrl.clone();
    setup.pathname = "/setup";
    setup.search = "";
    return NextResponse.redirect(setup);
  }

  if (!url || !key) {
    // A hosted deployment can't keep data in local files: explain how to finish setup.
    if (isHostedDeployment() && !pathname.startsWith("/setup")) {
      if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
      const setup = request.nextUrl.clone();
      setup.pathname = "/setup";
      setup.search = "";
      return NextResponse.redirect(setup);
    }
    // Local mode: optional password protection.
    const pw = process.env.LOCAL_APP_PASSWORD;
    if (pw && !isPublic && request.cookies.get(LOCAL_AUTH_COOKIE)?.value !== localAuthToken(pw)) {
      return redirectToLogin(request);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (!data.user && !isPublic) return redirectToLogin(request);
  if (data.user && !isEmailAllowed(data.user.email) && !isPublic) return redirectToLogin(request, "not-allowed");
  return response;
}

function redirectToLogin(request: NextRequest, error?: string) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}${error ? `&error=${error}` : ""}`;
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
