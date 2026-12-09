import Link from "next/link";
import { ClipboardPaste, Link2, Compass, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert } from "@/components/ui/alert";
import { getStore } from "@/lib/data";
import { getPreferences } from "@/lib/services/preferences";
import { getProfile } from "@/lib/services/profile";
import { env } from "@/lib/env";
import { keyedSourcesConfigured } from "@/lib/jobs/sources";
import { defaultSearchTerms, searchSuggestions } from "@/lib/jobs/search-defaults";
import { PasteJobForm, UrlJobForm } from "./job-forms";
import { Discover } from "./discover";

export const metadata = { title: "Find Jobs" };

export default async function FindJobsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "paste" } = await searchParams;
  const store = await getStore();
  const [prefs, profile] = await Promise.all([getPreferences(store), getProfile(store)]);
  return (
    <div>
      <PageHeader title="Find Jobs" description="Add a job by pasting its description or link, or search permitted job sources." />
      {!profile && (
        <Alert variant="warning" className="mb-6"><span>Upload your CV first so jobs can be matched against your profile. <Link href="/cv" className="font-medium underline">Upload CV</Link></span></Alert>
      )}
      <Tabs defaultValue={["paste", "url", "discover"].includes(tab) ? tab : "paste"}>
        <TabsList>
          <TabsTrigger value="paste"><ClipboardPaste className="size-3.5" /> Paste description</TabsTrigger>
          <TabsTrigger value="url"><Link2 className="size-3.5" /> From URL</TabsTrigger>
          <TabsTrigger value="discover"><Compass className="size-3.5" /> Discover</TabsTrigger>
        </TabsList>
        <TabsContent value="paste">
          <Card><CardHeader><CardTitle>Paste a job description</CardTitle><CardDescription>The most reliable way to add any job, from any site.</CardDescription></CardHeader><CardContent><PasteJobForm /></CardContent></Card>
        </TabsContent>
        <TabsContent value="url">
          <Card><CardHeader><CardTitle>Import from a job link</CardTitle><CardDescription>Works with most company career pages and applicant-tracking systems.</CardDescription></CardHeader><CardContent><UrlJobForm /></CardContent></Card>
        </TabsContent>
        <TabsContent value="discover">
          <Card>
            <CardHeader>
              <CardTitle>Discover jobs</CardTitle>
              <CardDescription className="flex items-center gap-1.5"><ShieldCheck className="size-3.5" /> Only official, public job APIs. LinkedIn, Naukri and Indeed don&apos;t offer a permitted API for this, so they aren&apos;t scraped.</CardDescription>
            </CardHeader>
            <CardContent>
              <Discover boards={prefs.greenhouse_boards} leverCompanies={prefs.lever_companies} feedsEnabled={env.enablePublicJobFeeds} keyed={keyedSourcesConfigured()} suggestions={searchSuggestions(profile)} defaultKeywords={defaultSearchTerms(prefs, profile).keywords} defaultLocation={defaultSearchTerms(prefs, profile).location} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
