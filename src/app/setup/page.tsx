import { redirect } from "next/navigation";
import { Brand } from "@/components/layout/brand";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";
import { supabaseConfigProblem } from "@/lib/deploy-config";
import { Alert } from "@/components/ui/alert";

export const metadata = { title: "Finish setup" };
export const dynamic = "force-dynamic";

/** Shown on a hosted deployment until the Supabase environment variables are set. */
export default function SetupPage() {
  if (isSupabaseConfigured()) redirect("/dashboard");
  const problem = supabaseConfigProblem();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_#eef1ff,_#ffffff_60%)] px-4">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex justify-center"><Brand /></div>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Almost there: connect Supabase</CardTitle>
            <CardDescription>This online copy of ApplyMate needs a database before it can store your CV and applications.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {problem && <Alert variant="destructive">{problem}</Alert>}
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              <li>In Vercel, open this project → <b>Settings</b> → <b>Environment Variables</b>.</li>
              <li>Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (or <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>) from your Supabase project.</li>
              <li>Go to <b>Deployments</b>, open the latest one, and click <b>Redeploy</b>.</li>
            </ol>
            <p className="mt-4 text-xs text-muted-foreground">Full instructions are in DEPLOY.md in the project repository.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
