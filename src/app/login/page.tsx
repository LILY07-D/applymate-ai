import { redirect } from "next/navigation";
import { Brand } from "@/components/layout/brand";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { env, isSupabaseConfigured } from "@/lib/env";
import { Alert } from "@/components/ui/alert";
import { LoginForm } from "./login-form";

const ERRORS: Record<string, string> = {
  "not-allowed": "This account isn't on the allowed list for this workspace. Sign in with an allowed email.",
  "link-expired": "That sign-in link has expired or was already used. Sign in with your password instead.",
};

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = "/dashboard", error } = await searchParams;
  const mode = isSupabaseConfigured() ? "supabase" : "local";
  if (mode === "local" && !env.localPassword) redirect("/dashboard");
  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_#eef1ff,_#ffffff_60%)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Brand /></div>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Welcome back</CardTitle>
            <CardDescription>{mode === "supabase" ? "Sign in to your private workspace." : "Enter the app password set in LOCAL_APP_PASSWORD."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && ERRORS[error] && <Alert variant="destructive">{ERRORS[error]}</Alert>}
            <LoginForm mode={mode} next={next} />
          </CardContent>
        </Card>
        <p className="mt-6 text-center text-xs text-muted-foreground">Your CV and applications are private to your account.</p>
      </div>
    </div>
  );
}
