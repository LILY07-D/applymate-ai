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
          <Status ok={keyedSourcesConfigured().adzuna} label={keyedSourcesConfigured().adzuna ? `Adzuna connected (${(process.env.ADZUNA_COUNTRY || "in").toUpperCase()})` : "Adzuna not configured"} detail={keyedSourcesConfigured().adzuna ? "Job search across India (or the country in ADZUNA_COUNTRY) via Adzuna's official API." : "Free key from developer.adzuna.com. Add ADZUNA_APP_ID and ADZUNA_APP_KEY."} />
          <Status ok={keyedSourcesConfigured().jooble} label={keyedSourcesConfigured().jooble ? "Jooble connected" : "Jooble not configured"} detail={keyedSourcesConfigured().jooble ? "Job search via Jooble's official API (100 searches a day on the free plan)." : "Free key from jooble.org/api/about. Add JOOBLE_API_KEY."} />
          <Status ok={env.enablePublicJobFeeds} label="Public job feeds" detail={env.enablePublicJobFeeds ? "Remotive and Arbeitnow public APIs are enabled for discovery." : "Disabled via ENABLE_PUBLIC_JOB_FEEDS=false."} />
          <Status ok label={`Upload limit: ${env.maxUploadMb} MB`} detail="PDF, DOCX and TXT only; file contents are verified, not just the extension." />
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
