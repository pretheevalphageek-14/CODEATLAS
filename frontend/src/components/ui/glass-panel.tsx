import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface GlassPanelProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  chamfer?: boolean;
  interactive?: boolean;
}

export function GlassPanel({
  children,
  className,
  chamfer = true,
  interactive = false,
  ...rest
}: GlassPanelProps) {
  return (
    <div
      className={cn(
        chamfer ? "atlas-glass-chamfer" : "atlas-glass rounded-xl",
        interactive &&
          "transition-colors duration-150 hover:border-[var(--atlas-glass-border-strong)]",
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
