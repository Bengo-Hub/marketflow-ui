"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Info } from "lucide-react";
import { GlassPanel, ToneBadge } from "@/components/ui-kit";
import { LockedList } from "@/components/billing/plan-notes";
import { apiErrorMessage } from "@/lib/api/errors";
import {
  countRows,
  FIELD_LABEL,
  googleAssetsApi,
  humanField,
  PERFORMANCE_LABEL,
  THEME_STATUS,
  youtubeLink,
  type AssetFieldType,
  type AssetGroup,
  type GoogleAsset,
} from "@/lib/api/google-assets";

const fieldName = (f: string) => FIELD_LABEL[f as AssetFieldType] ?? humanField(f);

/** One asset: a thumbnail, a YouTube link or a text, with who made it. */
function AssetItem({ a }: { a: GoogleAsset }) {
  const perf = a.performance_label ? PERFORMANCE_LABEL[a.performance_label] ?? a.performance_label : "";
  return (
    <li className="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5 text-sm">
      {a.image_url ? (
        // Google's own image address; it is not one of our files.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.image_url} alt="" loading="lazy" className="size-10 shrink-0 rounded object-cover" />
      ) : null}
      <span className="min-w-0 flex-1 wrap-break-word">
        {a.youtube_id ? (
          <a href={youtubeLink(a.youtube_id)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline">
            youtu.be/{a.youtube_id} <ExternalLink className="size-3.5" aria-hidden />
          </a>
        ) : (
          a.text || (a.image_url ? fieldName(a.field_type) : a.id)
        )}
      </span>
      <span className="flex shrink-0 flex-wrap items-center gap-1">
        {a.source === "google" && <ToneBadge tone="info">Made by Google</ToneBadge>}
        {perf && <ToneBadge tone={a.performance_label === "BEST" || a.performance_label === "GOOD" ? "success" : a.performance_label === "LOW" ? "warning" : "neutral"}>{perf}</ToneBadge>}
      </span>
    </li>
  );
}

function Group({ g }: { g: AssetGroup }) {
  const rows = countRows(g.counts);
  const assets = g.assets ?? [];
  const byField = new Map<string, GoogleAsset[]>();
  for (const a of assets) byField.set(a.field_type, [...(byField.get(a.field_type) ?? []), a]);
  const themes = g.search_themes;
  return (
    <section className="space-y-3 rounded-xl border border-border p-3" aria-label={g.name}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{g.name}</p>
        <div className="flex flex-wrap gap-1.5">
          {g.ad_strength && <ToneBadge tone={g.ad_strength === "EXCELLENT" || g.ad_strength === "GOOD" ? "success" : g.ad_strength === "POOR" ? "danger" : "warning"}>Ad strength: {humanField(g.ad_strength)}</ToneBadge>}
          {typeof g.audience_signals === "number" && <ToneBadge>{g.audience_signals === 1 ? "1 audience signal" : `${g.audience_signals} audience signals`}</ToneBadge>}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1.5">Asset</th>
                <th className="text-right">Ours</th>
                <th className="text-right">Made by Google</th>
                <th className="text-right">In use</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.field}>
                  <td className="py-1.5">{r.label}</td>
                  <td className="text-right tabular">{r.ours}</td>
                  <td className="text-right tabular">{r.google}</td>
                  <td className={`text-right tabular ${r.full ? "font-medium text-warning" : ""}`}>{r.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {assets.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer select-none font-medium">{assets.length === 1 ? "1 asset" : `${assets.length} assets`}</summary>
          <div className="mt-2 space-y-3">
            {[...byField.entries()].map(([field, list]) => (
              <div key={field}>
                <p className="mb-1 text-xs text-muted-foreground">{fieldName(field)}</p>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {list.map((a) => (
                    <AssetItem key={`${a.field_type}-${a.id}`} a={a} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      )}

      {themes && (
        <details className="text-sm">
          <summary className="cursor-pointer select-none font-medium">
            Search themes: {themes.limit > 0 ? `${themes.count} of ${themes.limit}` : themes.count}
          </summary>
          {themes.items && themes.items.length > 0 ? (
            <ul className="mt-2 space-y-1.5">
              {themes.items.map((t) => (
                <li key={t.text} className="rounded-lg border border-border px-2 py-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="wrap-break-word">{t.text}</span>
                    {t.approval_status && (
                      <ToneBadge tone={t.approval_status === "APPROVED" ? "success" : t.approval_status === "DISAPPROVED" ? "danger" : "neutral"}>
                        {THEME_STATUS[t.approval_status] ?? humanField(t.approval_status)}
                      </ToneBadge>
                    )}
                  </div>
                  {t.approval_status === "DISAPPROVED" && t.disapproval_reasons && t.disapproval_reasons.length > 0 && (
                    <p className="mt-1 text-xs text-destructive">{t.disapproval_reasons.join("; ")}</p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-muted-foreground">No search themes yet.</p>
          )}
        </details>
      )}
    </section>
  );
}

/**
 * The campaign's assets per asset group (plan M2): ours and the ones Google made, against
 * Google's limits, the search themes with their review status, and what a higher plan adds.
 * Shows nothing until the API offers the list.
 */
export function GoogleAssetsPanel({ accountId, campaignId }: { accountId: string; campaignId: string }) {
  const q = useQuery({ queryKey: ["google-assets", accountId, campaignId], queryFn: () => googleAssetsApi.get(accountId, campaignId), retry: 1 });
  if (q.isSuccess && q.data === null) return null;
  const d = q.data;
  return (
    <GlassPanel title="Google assets" description="The videos, pictures and texts in each asset group: ours and the ones Google made, against Google's limits.">
      {q.isLoading && <div className="h-16 animate-pulse rounded-xl bg-muted/50" />}
      {q.isError && <p className="text-sm text-destructive">{apiErrorMessage(q.error, "Could not load the assets")}</p>}
      {d && (
        <div className="space-y-3">
          {d.groups.length === 0 && <p className="text-sm text-muted-foreground">This campaign has no asset groups.</p>}
          {d.groups.map((g) => (
            <Group key={g.id} g={g} />
          ))}
          {d.video_note && (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {d.video_note}
            </p>
          )}
          <LockedList locked={d.locked} />
        </div>
      )}
    </GlassPanel>
  );
}
