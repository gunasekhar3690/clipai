import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default: "bg-violet-500/20 text-violet-300 border border-violet-500/30",
        cyan: "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30",
        lime: "bg-lime-400/15 text-lime-300 border border-lime-400/30",
        amber: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
        rose: "bg-rose-500/15 text-rose-300 border border-rose-500/30",
        muted: "bg-white/[0.06] text-slate-300 border border-white/10",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
