import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva("relative w-full rounded-lg border px-4 py-3 text-sm flex gap-3 [&>svg]:size-4 [&>svg]:mt-0.5 [&>svg]:shrink-0", {
  variants: {
    variant: {
      default: "bg-card text-card-foreground",
      info: "border-blue-200 bg-blue-50/60 text-blue-900",
      warning: "border-amber-200 bg-amber-50/70 text-amber-900",
      destructive: "border-red-200 bg-red-50/70 text-red-900",
      success: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
    },
  },
  defaultVariants: { variant: "default" },
});

function Alert({ className, variant, ...props }: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}
export { Alert };
