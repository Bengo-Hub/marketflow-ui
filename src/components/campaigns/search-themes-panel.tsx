"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlassPanel, ToneBadge } from "@/components/ui-kit";
import { pct, seoApi } from "@/lib/api/seo";

const TONE = { ok: "success", warning: "warning", info: "info", action: "danger", unknown: "neutral" } as const;

/**
 * Search terms into the ads, a first step (growth plan Phase 6): searches that show the business's
 * pages but are rarely clicked, offered as Performance Max search themes. It sits with the Google
 * campaign's setup list and only suggests; the owner adds them in Google Ads. Hidden when the plan
 * has no search terms in ads.
 */
export function SearchThemesPanel() {
  const q = useQuery({ queryKey: ["seo", "search-themes"], queryFn: seoApi.searchThemes, staleTime: 10 * 60_000 });
  const d = q.data;
  if (!d) return null;
  const copy = () => {
    void navigator.clipboard.writeText(d.themes.map((t) => t.phrase).join("\n"));
    toast.success("Copied. Paste them as search themes in the campaign's asset group.");
  };
  return (
    <GlassPanel title={d.item.title}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <ToneBadge tone={TONE[d.item.status as keyof typeof TONE] ?? "neutral"}>{d.item.status === "ok" ? "Nothing to add" : "Suggestion"}</ToneBadge>
          <span>{d.item.detail}</span>
          {d.item.link && (
            <Link href={d.item.link.url} className="font-medium text-primary hover:underline">{d.item.link.label}</Link>
          )}
        </div>
        {d.themes.length > 0 && (
          <>
            <ul className="divide-y rounded-lg border text-sm">
              {d.themes.map((t) => (
                <li key={t.phrase} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <span>{t.phrase}</span>
                  <span className="text-xs text-muted-foreground">seen {t.impressions}, CTR {pct(t.ctr)}, position {t.position.toFixed(1)}</span>
                </li>
              ))}
            </ul>
            <Button size="sm" variant="outline" onClick={copy}>
              <Copy className="mr-1 size-4" aria-hidden /> Copy the themes
            </Button>
          </>
        )}
      </div>
    </GlassPanel>
  );
}
