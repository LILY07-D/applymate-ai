import Link from "next/link";
import { FileUp, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { MethodBadge, DemoBadge } from "@/components/shared/badges";
import { getStore } from "@/lib/data";
import { EMPTY_PROFILE, getProfile, profileCompleteness } from "@/lib/services/profile";
import { ProfileEditor } from "./profile-editor";

export const metadata = { title: "My Profile" };

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ fresh?: string; new?: string }> }) {
  const sp = await searchParams;
  const store = await getStore();
  const profile = await getProfile(store);
  if (!profile && !sp.new) {
    return (
      <div>
        <PageHeader title="My Profile" description="Your structured candidate profile, used for matching and tailoring." />
        <EmptyState icon={Sparkles} title="No profile yet" description="Upload your CV and ApplyMate will build your profile automatically. You can also start from scratch.">
          <Button asChild variant="brand"><Link href="/cv"><FileUp /> Upload CV</Link></Button>
          <Button asChild variant="outline"><Link href="/profile?new=1">Fill in manually</Link></Button>
        </EmptyState>
      </div>
    );
  }
  const { percent } = profileCompleteness(profile);
  const { id: _id, user_id: _u, created_at: _c, updated_at: _up, ...data } = profile ?? { ...EMPTY_PROFILE, id: "", user_id: "", created_at: "", updated_at: "" };
  void _id; void _u; void _c; void _up;
  return (
    <div>
      <PageHeader
        title="My Profile"
        description={<span className="inline-flex flex-wrap items-center gap-2">Profile {percent}% complete {profile && <MethodBadge method={profile.extraction_method} />} <DemoBadge show={profile?.is_demo} /></span>}
      />
      {sp.fresh && (
        <Alert variant="info" className="mb-6">
          <Sparkles />
          <div><strong>Please review what was extracted.</strong> Automated extraction can miss or mis-read details. Fix anything that&apos;s wrong, then click Save — your original CV file is never modified.</div>
        </Alert>
      )}
      <ProfileEditor initial={data as typeof EMPTY_PROFILE} />
    </div>
  );
}
