"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { ErrorState, GlassPanel, PageHeader } from "@/components/ui-kit";
import { BiosCard } from "@/components/presence/bios-card";
import { GbpConnectPanel } from "@/components/integrations/gbp-connect-panel";
import { GoogleCard } from "@/components/presence/google-card";
import { PlacesCard } from "@/components/presence/places-card";
import { PresenceProfileCard } from "@/components/presence/profile-card";
import { apiErrorMessage } from "@/lib/api/errors";
import { presenceApi } from "@/lib/api/presence";
import { ACCOUNTS_URL } from "@/lib/urls";

/**
 * One presence across every connected platform (growth plan Phase 7, owner 2026-12-08): the
 * business's facts and bios once, what each page and channel should show, and whether it does.
 */
export default function PresencePage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["presence"], queryFn: presenceApi.get, staleTime: 30_000 });
  const autosync = useMutation({
    mutationFn: presenceApi.setAutosync,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["presence"] }),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not change automatic updates.")),
  });

  if (q.error) return <ErrorState message={apiErrorMessage(q.error, "Could not load your social media profiles.")} onRetry={() => void q.refetch()} />;
  if (q.isLoading || !q.data) return <div className="glass mx-auto h-64 max-w-5xl animate-pulse rounded-[1.25rem]" aria-busy />;
  const v = q.data;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        icon={<Globe />}
        title="Social media profiles"
        description="Your business the same on Facebook, YouTube, Google, Instagram and TikTok: one profile, kept in step."
      />
      <PresenceProfileCard p={v.profile} accountUrl={`${ACCOUNTS_URL}/dashboard/my-tenant`} />
      <BiosCard bios={v.profile.bios} canManage={v.can_manage} />
      <PlacesCard places={v.places} canManage={v.can_manage} />
      <GbpConnectPanel canManage={v.can_manage} />
      <GoogleCard />

      <GlassPanel
        title="Automatic updates"
        description="When on, the daily check also updates every page and channel whose API allows it, then reads it back to confirm. On Google it also adds your offers as services and drafts a fresh description every three months for you to approve. A change made on Google itself waits for you."
      >
        <div className="flex flex-wrap items-center gap-3 px-5 pb-5 pt-2 text-sm">
          <Switch
            checked={v.autosync}
            disabled={!v.can_manage || autosync.isPending}
            onCheckedChange={(on) => autosync.mutate(on)}
            aria-label="Update my pages and channels automatically"
          />
          <span>Update my pages and channels automatically</span>
          {v.autosync && !v.autosync_plan && (
            <span className="text-xs text-muted-foreground">Your plan does not include automatic updates yet, so changes wait for you.</span>
          )}
        </div>
      </GlassPanel>

      <GlassPanel title="What each platform allows" description="Checked on each platform's own documentation.">
        <div className="overflow-x-auto px-5 pb-5 pt-2">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-1 pr-3 font-medium">Platform</th>
                <th className="py-1 pr-3 font-medium">How</th>
                <th className="py-1 pr-3 font-medium">Fields</th>
                <th className="py-1 font-medium">Checked</th>
              </tr>
            </thead>
            <tbody>
              {v.capabilities.map((c) => (
                <tr key={c.platform} className="border-t border-border/60 align-top">
                  <td className="py-2 pr-3 font-medium">
                    <a href={c.doc_url} target="_blank" rel="noreferrer" className="hover:underline">
                      {c.label}
                    </a>
                  </td>
                  <td className="py-2 pr-3">{c.mode === "push" ? "MarketFlow updates it" : "You paste it"}</td>
                  <td className="py-2 pr-3">{c.fields.map((f) => f.label + (f.limit ? ` (${f.limit})` : "")).join(", ")}</td>
                  <td className="py-2 text-muted-foreground">{c.checked}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassPanel>
    </div>
  );
}
