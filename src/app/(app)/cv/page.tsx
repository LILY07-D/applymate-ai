import Link from "next/link";
import { Download, Eye, FileText, RefreshCw, Star, Trash2, UserRound } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { ActionButton } from "@/components/shared/action-button";
import { getStore } from "@/lib/data";
import { getProfile } from "@/lib/services/profile";
import { env } from "@/lib/env";
import { formatDate } from "@/lib/utils";
import { deleteResumeAction, reextractProfileAction, setActiveResumeAction } from "@/app/actions/cv";
import { CVUploader } from "./uploader";

export const metadata = { title: "My CV" };

export default async function CVPage() {
  const store = await getStore();
  const [resumes, profile, tailored] = await Promise.all([store.collection("master_resumes").list(), getProfile(store), store.collection("tailored_resumes").list()]);
  const active = resumes.find((r) => r.is_active) ?? resumes[0];

  return (
    <div>
      <PageHeader title="My CV" description="Your master CV is preserved exactly as uploaded. Tailored versions are generated per job and never overwrite it." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {active ? (
            <Card>
              <CardHeader className="flex-row items-start justify-between gap-4">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2"><FileText className="size-4 text-primary" /> <span className="truncate">{active.file_name}</span></CardTitle>
                  <CardDescription>Master CV · uploaded {formatDate(active.created_at)} · {(active.size_bytes / 1024).toFixed(0)} KB</CardDescription>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button asChild size="sm" variant="outline"><a href={`/api/cv/${active.id}`}><Download /> Download</a></Button>
                  <ActionButton size="sm" variant="outline" action={reextractProfileAction.bind(null, active.id)} pendingText="Extracting…" confirm="Re-extract your profile from this CV? Manual profile edits will be overwritten."><RefreshCw /> Re-extract</ActionButton>
                </div>
              </CardHeader>
              <CardContent>
                <Tabs defaultValue={active.mime_type === "application/pdf" ? "preview" : "text"}>
                  <TabsList>
                    {active.mime_type === "application/pdf" && <TabsTrigger value="preview"><Eye className="size-3.5" /> Preview</TabsTrigger>}
                    <TabsTrigger value="text">Extracted text</TabsTrigger>
                  </TabsList>
                  {active.mime_type === "application/pdf" && (
                    <TabsContent value="preview">
                      <iframe src={`/api/cv/${active.id}?inline=1`} title="CV preview" className="h-[640px] w-full rounded-lg border" />
                    </TabsContent>
                  )}
                  <TabsContent value="text">
                    <pre className="max-h-[640px] overflow-auto whitespace-pre-wrap rounded-lg border bg-muted/30 p-4 font-sans text-sm leading-relaxed">{active.extracted_text}</pre>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Upload your CV</CardTitle>
                <CardDescription>We&apos;ll extract your name, contact details, skills, experience, education, projects, certifications and achievements. You can edit everything afterwards.</CardDescription>
              </CardHeader>
              <CardContent><CVUploader hasProfile={!!profile && !profile.is_demo} maxMb={env.maxUploadMb} /></CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {active && (
            <Card>
              <CardHeader>
                <CardTitle>Replace master CV</CardTitle>
                <CardDescription>Older versions are kept below.</CardDescription>
              </CardHeader>
              <CardContent><CVUploader hasProfile={!!profile && !profile.is_demo} maxMb={env.maxUploadMb} compact /></CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>All uploaded versions</CardTitle>
            </CardHeader>
            <CardContent>
              {resumes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No CVs uploaded yet.</p>
              ) : (
                <ul className="space-y-3">
                  {resumes.map((r) => (
                    <li key={r.id} className="rounded-lg border p-3">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <span className="truncate">{r.file_name}</span>
                        {r.is_active && <Badge variant="success"><Star /> Master</Badge>}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{formatDate(r.created_at)}</div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Button asChild size="sm" variant="ghost"><a href={`/api/cv/${r.id}`}><Download /> Download</a></Button>
                        {!r.is_active && <ActionButton size="sm" variant="ghost" action={setActiveResumeAction.bind(null, r.id)}>Make master</ActionButton>}
                        <ActionButton size="sm" variant="ghost" className="text-red-600" action={deleteResumeAction.bind(null, r.id)} confirm={`Delete ${r.file_name}? This cannot be undone.`}><Trash2 /> Delete</ActionButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Tailored versions</CardTitle>
              <CardDescription>{tailored.length} job-specific CV{tailored.length === 1 ? "" : "s"}</CardDescription>
            </CardHeader>
            <CardContent>
              {tailored.length === 0 ? (
                <EmptyState icon={UserRound} title="None yet" description="Open a matched job and click “Generate tailored CV”." className="py-6" />
              ) : (
                <ul className="space-y-2 text-sm">
                  {tailored.slice(0, 8).map((t) => (
                    <li key={t.id}><Link className="hover:underline" href={`/jobs/${t.job_id}?tab=cv`}>{t.label}</Link></li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
