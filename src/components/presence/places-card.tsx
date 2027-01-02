"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GlassPanel, ToneBadge } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { type PresencePlace, presenceApi, pushSummary } from "@/lib/api/presence";
import { CopyText } from "./copy-text";

const PLATFORM_WORDS: Record<PresencePlace["platform"], string> = {
  facebook: "Facebook Page",
  youtube: "YouTube channel",
  google_business: "Google Business Profile",
  instagram: "Instagram",
  tiktok: "TikTok",
};

function status(p: PresencePlace): { tone: "success" | "warning" | "neutral" | "danger"; text: string } {
  if (p.mode === "guide") return { tone: "neutral", text: "Paste by hand" };
  const r = p.record;
  if (!r) return { tone: "neutral", text: "Not checked yet" };
  if (r.waiting) return { tone: "warning", text: "Waiting for Google" };
  if (r.error) return { tone: "danger", text: "Could not read" };
  return r.diffs.length === 0 ? { tone: "success", text: "In step" } : { tone: "warning", text: `${r.diffs.length} to update` };
}

function Place({ p, canManage }: { p: PresencePlace; canManage: boolean }) {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: ["presence"] });
  const check = useMutation({ mutationFn: () => presenceApi.check(p.key), onSuccess: refresh, onError: (e) => toast.error(apiErrorMessage(e, "Could not read it.")) });
  const push = useMutation({
    mutationFn: (fields?: string[]) => presenceApi.push(p.key, fields),
    onSuccess: (r) => {
      const line = pushSummary(r);
      if (r.push?.confirmed) toast.success(line ?? "Updated.");
      else if (line) toast.warning(line);
      refresh();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not update it.")),
  });
  const st = status(p);
  const differing = p.fields.filter((f) => f.differs).map((f) => f.key);
  const busy = check.isPending || push.isPending;
  return (
    <div className="space-y-3 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{p.name}</p>
          <p className="text-xs text-muted-foreground">{PLATFORM_WORDS[p.platform]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToneBadge tone={st.tone}>{st.text}</ToneBadge>
          {p.check_url && (
            <a href={p.check_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Check it <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          )}
          {p.mode === "guide" && p.edit_url && (
            <a href={p.edit_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Edit profile <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{p.note}</p>
      {p.record?.error && <p className="text-xs text-destructive">{p.record.error}</p>}
      <ul className="space-y-2">
        {p.fields.map((f) => (
          <li key={f.key} className="grid gap-1 text-sm sm:grid-cols-[9rem_1fr_auto] sm:items-start">
            <span className="font-medium">{f.label}</span>
            <span className="min-w-0 space-y-1">
              <span className="block whitespace-pre-line break-words">{f.ours || <span className="text-muted-foreground">Nothing to show yet</span>}</span>
              {f.differs && <span className="block break-words text-xs text-muted-foreground">Now shows: {f.theirs || "nothing"}</span>}
            </span>
            <span className="flex gap-2">
              {p.mode === "guide" && <CopyText text={f.ours} />}
              {p.mode === "push" && canManage && f.differs && f.ours && (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => push.mutate([f.key])}>
                  Update
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {p.mode === "push" && canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => check.mutate()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            {check.isPending ? "Reading..." : "Check now"}
          </Button>
          {differing.length > 0 && (
            <Button size="sm" disabled={busy} onClick={() => push.mutate(differing)}>
              {push.isPending ? "Updating..." : `Update all ${differing.length}`}
            </Button>
          )}
          {pushSummary(p.record) && <span className="text-xs text-muted-foreground">{pushSummary(p.record)}</span>}
        </div>
      )}
    </div>
  );
}

/** Every connected place, what it should show, and whether it does. */
export function PlacesCard({ places, canManage }: { places: PresencePlace[]; canManage: boolean }) {
  return (
    <GlassPanel
      title="Your pages and channels"
      description="Checked once a day. Nothing changes on a platform until you press Update, unless you switch on automatic updates below."
    >
      <div className="grid gap-3 px-5 pb-5 pt-2 lg:grid-cols-2">
        {places.length === 0 && <p className="text-sm text-muted-foreground">Connect a Facebook Page, YouTube channel, Instagram or TikTok account under Connected accounts.</p>}
        {places.map((p) => (
          <Place key={p.key} p={p} canManage={canManage} />
        ))}
      </div>
    </GlassPanel>
  );
}
