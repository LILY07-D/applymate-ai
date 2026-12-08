import * as React from "react";
import { cn } from "@/lib/utils";

/** Styled native <select> — accessible, works without JS and inside server-action forms. */
function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-9 w-full rounded-lg border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}
export { NativeSelect };
