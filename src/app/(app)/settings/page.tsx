import { CheckCircle2, CircleAlert } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/shared/action-button";
import { getStore } from "@/lib/data";
import { getPreferences } from "@/lib/services/preferences";
import { hasDemoData } from "@/lib/services/demo";
import { env, isAIConfigured, isSupabaseConfigured } from "@/lib/env";
import { clearDemoAction, loadDemoAction } from "@/app/actions/demo";
import { SettingsForm } from "./settings-form";
import { keyedSourcesConfigured } from "@/lib/jobs/sources";

export const metadata = { title: "Settings" };

function Status({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border p-3">
      {ok ? <CheckCircle2 className="mt-0.5 size-4 text-emerald-600" /> : <CircleAlert className="mt-0.5 size-4 text-amber-600" />}
      <div className="text-sm"><div className="font-medium">{label}</div><div className="text-muted-foreground">{detail}</div></div>
    </div>
  );
}

export default async function SettingsPage() {
  const store = await getStore();
  const [prefs, demo] = await Promise.all([getPreferences(store), hasDemoData(store)]);
  const { id: _i, user_id: _u, created_at: _c, updated_at: _p, is_demo: _d, ...rest } = prefs;
  void _i; void _u; void _c; void _p; void _d;
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Preferences that shape your matches, plus integration status." />
      <SettingsForm initial={rest} />
      <Card id="ai">
        <CardHeader>
          <CardTitle>Integrations</CardTitle>
          <CardDescription>Configured through environment variables in <code>.env.local</code> (never stored in the database).</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <Status ok={isAIConfigured()} label={isAIConfigured() ? `Claude AI connected (${env.anthropicModel})` : "Claude AI not configured"} detail={isAIConfigured() ? "CV parsing, job analysis, tailoring, cover letters and interview prep use Claude." : "Add ANTHROPIC_API_KEY to enable AI. Until then the offline rule-based engine is used and labelled “Offline engine”."} />
          <Status ok={isSupabaseConfigured()} label={isSupabaseConfigured() ? "Supabase connected" : "Local storage mode"} detail={isSupabaseConfigured() ? "Data, auth and private CV storage use your Supabase project." : "Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to use Supabase. Data is currently saved in the .data folder on this computer."} />
          <Status ok={keyedSourcesConfigured().jooble} label={keyedSourcesConfigured().jooble ? "Jooble connected" : "Jooble not configured"} detail={keyedSourcesConfigured().jooble ? "Job search via Jooble's official API (100 searches a day on the free plan)." : "Free key from jooble.org/api/about. Add JOOBLE_API_KEY."} />
          <Status ok={env.enablePublicJobFeeds} label="Public job feeds" detail={env.enablePublicJobFeeds ? "Remotive and Arbeitnow public APIs are enabled for discovery." : "Disabled via ENABLE_PUBLIC_JOB_FEEDS=false."} />
          <Status ok label={`Upload limit: ${env.maxUploadMb} MB`} detail="PDF, DOCX and TXT only; file contents are verified, not just the extension." />
        </CardContent>
      </Card>
      <Card id="extension">
        <CardHeader>
          <CardTitle>Browser extension (Chrome or Edge)</CardTitle>
          <CardDescription>Fills job application forms with your approved answers and attaches your tailored CV and cover letter. It never presses Submit, and it stays switched off on LinkedIn, Naukri and Indeed.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <a href="/applymate-extension.zip" download className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-[#3b5bfd] to-[#8b3dff] px-4 font-medium text-white" data-testid="download-extension">Download extension (.zip)</a>
          <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
            <li>Unzip the downloaded file (right-click → <b>Extract All</b>). Keep the folder somewhere safe, for example Documents.</li>
            <li>In Chrome, open <code>chrome://extensions</code> (in Edge: <code>edge://extensions</code>).</li>
            <li>Turn on <b>Developer mode</b> (top right), click <b>Load unpacked</b>, and choose the unzipped folder.</li>
            <li>Click the puzzle-piece icon in the toolbar and pin <b>ApplyMate</b>.</li>
          </ol>
          <p className="text-muted-foreground">To use it: approve an application, click the ApplyMate icon → <b>Load from this ApplyMate page</b>, open the job&apos;s form → <b>Fill this form</b>, check the purple-highlighted fields, then submit yourself. Your data stays in this browser only.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Demo data</CardTitle>
          <CardDescription>Sample jobs and applications to explore the app. Always labelled “Demo”.</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <ActionButton variant="outline" action={loadDemoAction} pendingText="Loading…">Load demo data</ActionButton>
          {demo && <ActionButton variant="outline" action={clearDemoAction} confirm="Remove all demo records?">Clear demo data</ActionButton>}
        </CardContent>
      </Card>
    </div>
  );
}
