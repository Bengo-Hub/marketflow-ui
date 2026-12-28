"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api/errors";
import { adsApi, type BoostInput } from "@/lib/api/ads";

export function useAdAccounts(enabled = true) {
  return useQuery({ queryKey: ["ad-accounts"], queryFn: adsApi.accounts, enabled, staleTime: 60_000, retry: 1 });
}

/** What the Boost dialog starts with for a video. */
export function useBoostPreset(versionId: string | undefined, enabled = true) {
  return useQuery({ queryKey: ["boost-preset", versionId], queryFn: () => adsApi.boostPreset(versionId!), enabled: enabled && !!versionId, staleTime: 60_000, retry: false });
}

/** The interests a boost's audience starts from; finding them the first time takes some seconds. */
export function useBoostAudience(versionId: string | undefined, accountID: string, enabled = true) {
  return useQuery({
    queryKey: ["boost-audience", versionId, accountID],
    queryFn: () => adsApi.boostAudience(versionId!, accountID),
    enabled: enabled && !!versionId && !!accountID,
    staleTime: 300_000,
    retry: false,
  });
}

/**
 * The live quote; it refreshes when the account, budget, days or budget mode change. With mode
 * "daily", budget is the amount for each day.
 */
export function useAdQuote(accountID: string, budget: number, days: number, mode: import("@/lib/api/ads").BudgetMode = "total", noEndDate = false) {
  return useQuery({
    queryKey: ["ad-quote", accountID, budget, days, mode, noEndDate],
    queryFn: () =>
      adsApi.quote({ ad_account_connected_id: accountID, budget, days, ...(mode === "daily" ? { budget_mode: mode, no_end_date: noEndDate } : {}) }),
    enabled: !!accountID && budget > 0 && days > 0,
    staleTime: 30_000,
    retry: false,
  });
}

/** A boost's progress; it polls while the launch is still on its way. */
export function useBoost(id: string | null) {
  return useQuery({
    queryKey: ["boost", id],
    queryFn: () => adsApi.get(id as string),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.status === "launching" ? 15_000 : false),
  });
}

export function useLaunchBoost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: BoostInput) => adsApi.boost(b),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["ad-accounts"] }),
    // The dialog shows the reason inline.
  });
}

/** Sends the WhatsApp code a boost over the limit needs. The dialog shows errors inline. */
export function useBoostOtp() {
  return useMutation({ mutationFn: (b: BoostInput) => adsApi.boostOtp(b) });
}

export function useBoostAction(fn: (id: string) => Promise<unknown>, ok: string, fail: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_d, id) => {
      toast.success(ok);
      void qc.invalidateQueries({ queryKey: ["boost", id] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, fail)),
  });
}

/** The boost review's tips for the dialog's current settings (debounced by the caller). */
export function useBoostReview(input: import("@/lib/api/ads").BoostReviewInput | null) {
  return useQuery({
    queryKey: ["boost-review", input],
    queryFn: () => adsApi.review(input!),
    enabled: !!input && !!input.ad_account_id && input.budget > 0 && input.days > 0,
    staleTime: 60_000,
    retry: false,
  });
}
