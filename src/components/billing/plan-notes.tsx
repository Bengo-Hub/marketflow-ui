"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Lock } from "lucide-react";
import { lockedLine, refusalLine, upgradeHref, type LockedFeature, type PlanRefusal } from "@/lib/api/plan-limits";
import { cn } from "@/lib/utils";

/** The link to the plan page, inside the organisation. */
export function UpgradeLink({ className, children = "See plans" }: { className?: string; children?: ReactNode }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return (
    <Link href={upgradeHref(orgSlug)} className={cn("font-medium text-primary underline-offset-2 hover:underline", className)}>
      {children}
    </Link>
  );
}

/** "Plan Growth adds: ..." lines for features the current plan leaves out. */
export function LockedList({ locked, className }: { locked?: LockedFeature[]; className?: string }) {
  if (!locked || locked.length === 0) return null;
  return (
    <ul className={cn("space-y-1 text-xs text-muted-foreground", className)} aria-label="What a higher plan adds">
      {locked.map((l) => (
        <li key={`${l.feature}-${l.plan}`} className="flex flex-wrap items-center gap-1.5">
          <Lock className="size-3.5" aria-hidden />
          <span>{lockedLine(l)}</span>
          <UpgradeLink />
        </li>
      ))}
    </ul>
  );
}

/** A plan refusal: the server's message, the plan hint and the upgrade link. */
export function RefusalNote({ refusal, className }: { refusal: PlanRefusal; className?: string }) {
  return (
    <p role="alert" className={cn("rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-sm", className)}>
      {refusalLine(refusal)} <UpgradeLink />
    </p>
  );
}
