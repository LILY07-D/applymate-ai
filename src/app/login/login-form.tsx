"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { signInAction } from "@/app/actions/auth";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/shared/submit-button";
import { Alert } from "@/components/ui/alert";

export function LoginForm({ mode, next }: { mode: "supabase" | "local"; next: string }) {
  const [state, action] = useActionState(signInAction, null);
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const router = useRouter();
  useEffect(() => {
    if (state?.ok && state.redirectTo) router.push(state.redirectTo);
    else if (state?.ok && state.message) toast.success(state.message);
  }, [state, router]);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="mode" value={tab} />
      {mode === "supabase" && (
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="password">{mode === "local" ? "App password" : "Password"}</Label>
        <Input id="password" name="password" type="password" autoComplete={tab === "signup" ? "new-password" : "current-password"} required minLength={mode === "local" ? 1 : 8} />
      </div>
      {state && !state.ok && <Alert variant="destructive">{state.error}</Alert>}
      <SubmitButton className="w-full" variant="brand" pendingText="Please wait…">
        {tab === "signup" ? "Create account" : "Sign in"}
      </SubmitButton>
      {mode === "supabase" && (
        <p className="text-center text-sm text-muted-foreground">
          {tab === "signin" ? "First time here? " : "Already have an account? "}
          <button type="button" className="font-medium text-primary hover:underline cursor-pointer" onClick={() => setTab(tab === "signin" ? "signup" : "signin")}>
            {tab === "signin" ? "Create an account" : "Sign in"}
          </button>
        </p>
      )}
    </form>
  );
}
