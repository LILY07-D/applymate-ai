"use client";
import { useMemo } from "react";
import { PenLine, UsersRound } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { checkWriting } from "@/lib/writing/rules";

/** Live check for cliches, em-dashes, hedging and sentences copied from the job posting. */
export function WritingCheckCard({ text, posting }: { text: string; posting: string }) {
  const issues = useMemo(() => checkWriting(text, posting), [text, posting]);
  return (
    <Card data-testid="writing-check">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><PenLine className="size-4 text-blue-600" />Writing check</CardTitle>
        <CardDescription>Cliches, em-dashes, hedging, and sentences copied word for word from the posting. Keywords are fine; copied sentences read as generated.</CardDescription>
      </CardHeader>
      <CardContent>
        {issues.length
          ? <ul className="list-disc space-y-1.5 pl-5 text-sm text-amber-800">{issues.map((i, n) => <li key={n}>{i.message}</li>)}</ul>
          : <p className="text-sm text-emerald-700">Nothing to flag.</p>}
      </CardContent>
    </Card>
  );
}

/** What the second-pass AI reviewer asked the drafter to change. */
export function ReviewerCard({ notes, method }: { notes?: string[]; method: string }) {
  return (
    <Card data-testid="reviewer-pass">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><UsersRound className="size-4 text-violet-600" />Reviewer pass</CardTitle>
        <CardDescription>A second AI, which didn&apos;t write the draft, critiqued it against the job and your profile. The draft was then revised.</CardDescription>
      </CardHeader>
      <CardContent>
        {method !== "ai"
          ? <p className="text-sm text-muted-foreground">The reviewer runs when Claude AI is turned on. Use the writing check to polish this version.</p>
          : notes?.length
            ? <ul className="list-disc space-y-1.5 pl-5 text-sm">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
            : <p className="text-sm text-muted-foreground">This version was made before the reviewer existed. Generate a new version to get a review.</p>}
      </CardContent>
    </Card>
  );
}
