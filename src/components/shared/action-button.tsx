"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";

export function handleResult(res: ActionResult, router: ReturnType<typeof useRouter>) {
  if (res.ok) {
    if (res.message) toast.success(res.message);
    if (res.warning) toast.warning(res.warning, { duration: 8000 });
    if (res.redirectTo) router.push(res.redirectTo);
    else router.refresh();
  } else toast.error(res.error ?? "Something went wrong.");
}

/** Calls a server action and reports the result with a toast. */
export function ActionButton({
  action, children, pendingText, confirm, ...props
}: Omit<React.ComponentProps<typeof Button>, "onClick" | "action"> & { action: () => Promise<ActionResult>; pendingText?: string; confirm?: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      {...props}
      disabled={pending || props.disabled}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => handleResult(await action(), router));
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : null}
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}
