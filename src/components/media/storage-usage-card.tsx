"use client";

import { useQuery } from "@tanstack/react-query";
import { HardDrive } from "lucide-react";
import { GlassPanel } from "@/components/ui-kit";
import { UpgradeLink } from "@/components/billing/plan-notes";
import { adAutomationApi } from "@/lib/api/ad-automation";
import { nearLimit, sentence, unlimited, usagePercent, usageText, type Usage } from "@/lib/api/plan-limits";
import { cn } from "@/lib/utils";
import { InputSpaceNote } from "@/components/studio/clip-upload";

export const libraryUsageKey = ["library-usage"] as const;

function Bar({ label, u, unit }: { label: string; u: Usage; unit?: string }) {
  const pct = usagePercent(u);
  const near = nearLimit(u);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className={cn("tabular text-muted-foreground", near && "font-medium text-warning")}>{usageText(u, unit)}</span>
      </div>
      <div
        className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={unlimited(u) ? undefined : u.limit}
        aria-valuenow={u.used}
      >
        <div className={cn("h-full rounded-full", near ? "bg-amber-500" : "bg-primary")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/**
 * My files against my plan (plan M3): files kept, space used and uploads today, with the plan's
 * upgrade hint once any of them reaches 80 percent. Shows nothing until the API offers it.
 */
export function StorageUsageCard() {
  const q = useQuery({ queryKey: libraryUsageKey, queryFn: adAutomationApi.usage, staleTime: 60_000, retry: 1 });
  if (q.isError || (q.isSuccess && q.data === null)) return null;
  const d = q.data;
  const near = d ? [d.files, d.megabytes, d.uploads_today].some((u) => u && nearLimit(u)) : false;
  return (
    <GlassPanel title="Storage" description={d?.plan ? `What my files use on ${d.plan}.` : "What my files use on my plan."}>
      {q.isLoading && <div className="h-24 animate-pulse rounded-xl bg-muted/50" />}
      {d && (
        <div className="space-y-3">
          {d.files && <Bar label="Files" u={d.files} />}
          {d.megabytes && <Bar label="Space" u={d.megabytes} unit=" MB" />}
          {d.uploads_today && <Bar label="Uploads today" u={d.uploads_today} />}
          {/* Device uploads: how much they take and when used ones are deleted (clip-upload.tsx). */}
          <InputSpaceNote />
          {near && (
            <p className="flex flex-wrap items-center gap-1 text-sm">
              <HardDrive className="size-4 text-warning" aria-hidden />
              {d.upgrade_hint ? sentence(d.upgrade_hint) : "A higher plan keeps more files."} <UpgradeLink />
            </p>
          )}
        </div>
      )}
    </GlassPanel>
  );
}
