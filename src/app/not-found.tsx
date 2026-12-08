import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/layout/brand";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <Brand />
      <h1 className="mt-6 text-xl font-semibold">Page not found</h1>
      <p className="text-sm text-muted-foreground">That record may have been deleted, or the link is wrong.</p>
      <Button asChild variant="brand"><Link href="/dashboard">Back to dashboard</Link></Button>
    </div>
  );
}
