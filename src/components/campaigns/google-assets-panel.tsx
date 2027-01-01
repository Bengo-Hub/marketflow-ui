"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Info, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlassPanel, ToneBadge } from "@/components/ui-kit";
import { LockedList } from "@/components/billing/plan-notes";
import { timeAgo } from "@/lib/api/ads";
import { apiErrorMessage } from "@/lib/api/errors";
import {
  countRows,
  FIELD_LABEL,
  googleAssetsApi,
  heldBack,
  humanField,
  madeText,
  needText,
  PRIMARY_STATUS,
  THEME_STATUS,
  youtubeLink,
  type AssetFieldType,
  type AssetGroup,
  type AssetNeed,
  type CampaignExtra,
  type GoogleAsset,
} from "@/lib/api/google-assets";
import { RemedySteps } from "./remedy";

const fieldName = (f: string) => FIELD_LABEL[f as AssetFieldType] ?? humanField(f);

/** One asset: a thumbnail, a YouTube link or a text, with who made it. */
function AssetItem({ a }: { a: GoogleAsset }) {
  const serving = a.primary_status ? PRIMARY_STATUS[a.primary_status] : undefined;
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
        {serving && <ToneBadge tone={serving.tone}>{serving.label}</ToneBadge>}
      </span>
    </li>
  );
}

const STRENGTH_TONE: Record<string, "success" | "warning" | "danger" | "info"> = {
  EXCELLENT: "success", GOOD: "success", AVERAGE: "warning", POOR: "danger", NO_ADS: "danger", PENDING: "info",
};

/** Google's rating. PENDING is Google at work after a change, not a bad mark. */
function Strength({ value }: { value: string }) {
  return <ToneBadge tone={STRENGTH_TONE[value] ?? "warning"}>{value === "PENDING" ? "Google is rating it again" : `Ad strength: ${humanField(value)}`}</ToneBadge>;
}

/** What still keeps the group from Google's "Excellent"; nothing when it is all there. */
function Missing({ needs }: { needs: AssetNeed[] }) {
  if (needs.length === 0) return <p className="text-sm text-success">Everything Google asks for its best rating is here.</p>;
  return (
    <div className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
      <p className="font-medium">Still needed for Google&apos;s best rating</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
        {needs.map((n) => (
          <li key={n.field}>{needText(n)}</li>
        ))}
      </ul>
    </div>
  );
}

/** What Google's review limits or refuses in the group: Google's reason, and how to solve it. */
function HeldBack({ assets, approval, groupsLink, policyLink }: { assets: GoogleAsset[]; approval?: string; groupsLink?: string; policyLink?: string }) {
  const held = heldBack(assets);
  if (held.length === 0 && !approval) return null;
  const count = held.reduce((n, h) => n + h.items.length, 0);
  return (
    <div className="space-y-2 rounded-lg border border-warning/40 bg-warning/5 px-3 py-2 text-sm">
      {held.length > 0 ? (
        <>
          <p className="font-medium">Google&apos;s review holds back {count === 1 ? "1 item" : `${count} items`}</p>
          <p className="text-muted-foreground">A limited item still shows, but not to everyone. A refused item does not show.</p>
        </>
      ) : (
        <>
          <p className="font-medium">Google&apos;s review {approval === "DISAPPROVED" ? "refuses" : "limits"} this asset group as a whole</p>
          <p className="text-muted-foreground">It does not tell MarketFlow which item it is about. Google Ads shows that.</p>
        </>
      )}
      {held.map((h) => (
        <div key={`${h.refused}-${h.reason}`} className="space-y-1.5">
          <p className="flex flex-wrap items-center gap-1.5">
            <ToneBadge tone={h.refused ? "danger" : "warning"}>{h.refused ? "Refused" : "Limited"}</ToneBadge>
            <span>{h.reason ? <>Google says: <strong className="font-medium">{h.reason}</strong></> : "Google names no reason here. Google Ads shows it."}</span>
          </p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {h.items.map((a) => (
              <AssetItem key={`${a.field_type}-${a.id}`} a={a} />
            ))}
          </ul>
        </div>
      ))}
      <RemedySteps
        steps={[
          "Open the asset groups and point at the word in the Status column. Google explains the policy there.",
          "To follow it, change these items in one go and save. Google checks the group again, usually within two working days, and shows it again after that.",
          "Is Google wrong? Open the policy manager and press Appeal beside the item. 3 tries, a day apart.",
        ]}
        links={[{ label: "Open the asset groups", url: groupsLink }, { label: "Open the policy manager", url: policyLink }]}
      />
    </div>
  );
}

const EXTRA_TITLE: Record<CampaignExtra["kind"], string> = { sitelink: "Sitelinks", callout: "Callouts", lead_form: "Lead form" };

/** Sitelinks, callouts and the lead form: Google keeps them on the campaign, not in a group. */
function Extras({ extras, wantSitelinks }: { extras: CampaignExtra[]; wantSitelinks?: number }) {
  return (
    <section className="space-y-2 rounded-xl border border-border p-3" aria-label="Under every ad of the campaign">
      <p className="font-medium">Under every ad of the campaign</p>
      {(Object.keys(EXTRA_TITLE) as CampaignExtra["kind"][]).map((kind) => {
        const list = extras.filter((e) => e.kind === kind);
        return (
          <div key={kind} className="text-sm">
            <p className="text-xs text-muted-foreground">
              {EXTRA_TITLE[kind]}: {kind === "sitelink" && wantSitelinks ? `${list.length} of the ${wantSitelinks} Google advises` : list.length || "none yet"}
            </p>
            {list.length > 0 && (
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {list.map((e, i) => (
                  <li key={`${e.text}-${i}`} className="flex items-center gap-1.5 rounded-lg border border-border px-2 py-1">
                    {e.url ? (
                      <a href={e.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">{e.text || e.url}</a>
                    ) : (
                      e.text || "Without a name"
                    )}
                    {e.source === "google" && <ToneBadge tone="info">Made by Google</ToneBadge>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}

function Group({ g, groupsLink, policyLink }: { g: AssetGroup; groupsLink?: string; policyLink?: string }) {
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
          {g.status === "PAUSED" && <ToneBadge>Paused</ToneBadge>}
          {g.ad_strength && <Strength value={g.ad_strength} />}
          {typeof g.audience_signals === "number" && <ToneBadge>{g.audience_signals === 1 ? "1 audience signal" : `${g.audience_signals} audience signals`}</ToneBadge>}
        </div>
      </div>

      {g.status !== "PAUSED" && <HeldBack assets={assets} approval={g.approval} groupsLink={groupsLink} policyLink={policyLink} />}
      {g.missing && g.status !== "PAUSED" && <Missing needs={g.missing} />}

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
    <GlassPanel
      title="Google assets"
      description="The videos, pictures and texts in each asset group: ours and the ones Google made, against Google's limits."
      actions={
        <>
          {d?.read_at && <span className="text-xs text-muted-foreground">Read from Google {timeAgo(d.read_at)}</span>}
          <Button variant="outline" size="sm" onClick={() => void q.refetch()} disabled={q.isFetching}>
            <RefreshCw className={q.isFetching ? "animate-spin" : undefined} /> {q.isFetching ? "Reading..." : "Read again"}
          </Button>
        </>
      }
    >
      {q.isLoading && <div className="h-16 animate-pulse rounded-xl bg-muted/50" />}
      {q.isError && <p className="text-sm text-destructive">{apiErrorMessage(q.error, "Could not load the assets")}</p>}
      {d && (
        <div className="space-y-3">
          {d.groups.length === 0 && <p className="text-sm text-muted-foreground">This campaign has no asset groups.</p>}
          {d.groups.map((g) => (
            <Group key={g.id} g={g} groupsLink={d.groups_link} policyLink={d.policy_link} />
          ))}
          {d.extras && <Extras extras={d.extras} wantSitelinks={d.want_sitelinks} />}
          {d.google_made && (
            <p className="text-sm text-muted-foreground">
              {d.google_made.length > 0
                ? `Google made ${madeText(d.google_made)} by itself on this ad account. The ones it uses in a group are marked "Made by Google".`
                : "Google has made nothing by itself on this ad account yet. It decides when, usually once a campaign has had some visitors."}
            </p>
          )}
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
