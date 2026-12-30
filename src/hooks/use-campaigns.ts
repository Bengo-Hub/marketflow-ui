"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { adsApi } from "@/lib/api/ads";
import { campaignsApi, runsOnAdPlatform, type Campaign, type CampaignInput } from "@/lib/api/campaigns";
import { apiErrorMessage } from "@/lib/api/errors";
import { isUuid } from "@/lib/utils";

export function useCampaigns(status: string, page: number) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({
    queryKey: ["campaigns", orgSlug, status, page],
    queryFn: () => campaignsApi.list({ status }, page),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

// Both hooks run only for a real campaign id: a path segment such as "live" used to reach the API and answer 400.
export function useCampaign(id: string) {
  return useQuery({ queryKey: ["campaign", id], queryFn: () => campaignsApi.get(id), enabled: isUuid(id) });
}

export function useCampaignMetrics(id: string, days: number) {
  return useQuery({
    queryKey: ["campaign-metrics", id, days],
    queryFn: () => campaignsApi.metrics(id, days),
    enabled: isUuid(id),
    refetchInterval: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return (id?: string) => {
    void qc.invalidateQueries({ queryKey: ["campaigns"] });
    if (id) void qc.invalidateQueries({ queryKey: ["campaign", id] });
  };
}

export function useSaveCampaign() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, data }: { id?: string; data: CampaignInput }) => (id ? campaignsApi.update(id, data) : campaignsApi.create(data)),
    onSuccess: (_c, v) => {
      toast.success(v.id ? "Campaign saved" : "Campaign created");
      invalidate(v.id);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the campaign")),
  });
}

/**
 * Whether a failed Meta boost can be tried again (the boost GET's retryable). Asked only for a
 * failed boost, so other campaigns make no extra call.
 */
export function useBoostRetryable(c: MaybeBoost) {
  return useQuery({ ...failedBoost(c), select: (b) => b.retryable === true });
}

/** What gets a failed Meta boost running: the cause, the steps and the pages (the same read). */
export function useBoostRemedy(c: MaybeBoost) {
  return useQuery({ ...failedBoost(c), select: (b) => b.remedy ?? null });
}

type MaybeBoost =
  | (Pick<Campaign, "id" | "status" | "platform"> & Partial<Pick<Campaign, "connected_account_id" | "meta_campaign_id">>)
  | undefined;

function failedBoost(c: MaybeBoost) {
  return {
    queryKey: ["boost", c?.id, "failed"],
    queryFn: () => adsApi.get(c!.id),
    enabled: !!c && c.status === "failed" && c.platform === "meta" && runsOnAdPlatform(c),
    staleTime: 30_000,
  };
}

/** Starts a failed boost again at the step it stopped at (POST /ads/boosts/{id}/retry). */
export function useBoostRetry() {
  const invalidate = useInvalidate();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adsApi.retry(id),
    onSuccess: (_b, id) => {
      toast.success("Trying the boost again. It carries on from where it stopped.");
      invalidate(id);
      void qc.invalidateQueries({ queryKey: ["boost", id] });
      void qc.invalidateQueries({ queryKey: ["ad-campaign"] });
      void qc.invalidateQueries({ queryKey: ["ad-campaigns"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not try the boost again")),
  });
}

/**
 * Pause or resume (the /pause and /resume endpoints had no UI), or end. DELETE /campaigns/{id}
 * does not delete: it marks the campaign completed, so the UI calls it "End".
 */
export function useCampaignAction() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, action, campaign }: { id: string; action: "pause" | "resume" | "end"; campaign?: Campaign }): Promise<void> => {
      // A boost is paused and resumed on Meta through the ads routes, never only in our database.
      const ads = runsOnAdPlatform(campaign);
      if (action === "pause") await (ads ? adsApi.pause(id) : campaignsApi.pause(id));
      else if (action === "resume") await (ads ? adsApi.resume(id) : campaignsApi.resume(id));
      else await campaignsApi.remove(id);
    },
    onSuccess: (_r, v) => {
      toast.success(v.action === "pause" ? "Campaign paused" : v.action === "resume" ? "Campaign resumed" : "Campaign ended");
      invalidate(v.id);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not update the campaign")),
  });
}
