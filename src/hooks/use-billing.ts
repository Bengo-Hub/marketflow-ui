"use client";

import { useCallback } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { billingApi, type CreditService } from "@/lib/api/billing";

/**
 * How long a credits read stays fresh. Credits move with every render and refund, so this is
 * short (2026-12-05: a five minute cache showed a stale balance after a refund); the Add credits
 * flow and a finished render reload them at once through useRefreshCredits.
 */
export const CREDITS_STALE_MS = 60_000;

/** Rows per page of a credit history. */
export const CREDIT_HISTORY_PAGE = 10;

/** Plan, usage and credits come from subscriptions-api; each query is scoped to the page's tenant. */
export function useTenantSubscription() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({ queryKey: ["billing", orgSlug, "subscription"], queryFn: billingApi.subscription, retry: 1 });
}

export function useUsage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({ queryKey: ["billing", orgSlug, "usage"], queryFn: billingApi.usage, retry: 1, staleTime: CREDITS_STALE_MS });
}

export function useCredits() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({
    queryKey: ["billing", orgSlug, "credits"],
    queryFn: billingApi.creditsWithIssues,
    select: (d) => d.services,
    retry: 1,
    staleTime: CREDITS_STALE_MS,
  });
}

/**
 * Paid purchases whose credits are not in yet (subscriptions-api retries them, then marks them
 * failed for support). Read from the same request as useCredits.
 */
export function usePurchaseIssues() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({
    queryKey: ["billing", orgSlug, "credits"],
    queryFn: billingApi.creditsWithIssues,
    select: (d) => d.purchaseIssues,
    retry: 1,
    staleTime: CREDITS_STALE_MS,
  });
}

/** Reloads credits, their history and the plan's usage, after anything that charged or refunded. */
export function useRefreshCredits() {
  const qc = useQueryClient();
  const { orgSlug } = useParams<{ orgSlug?: string }>();
  return useCallback(() => {
    if (!orgSlug) return;
    void qc.invalidateQueries({ queryKey: ["billing", orgSlug, "credits"] });
    void qc.invalidateQueries({ queryKey: ["billing", orgSlug, "usage"] });
  }, [qc, orgSlug]);
}

/** A service's credit history, CREDIT_HISTORY_PAGE rows at a time, newest first. */
export function useCreditHistory(service: CreditService, enabled: boolean) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useInfiniteQuery({
    queryKey: ["billing", orgSlug, "credits", service, "history"],
    queryFn: ({ pageParam }) => billingApi.creditHistory(service, CREDIT_HISTORY_PAGE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => {
      const next = last.offset + last.data.length;
      return last.data.length > 0 && next < last.total ? next : undefined;
    },
    enabled,
  });
}

/** Money paid into the Treasury wallet under the retired ad-payment flow; shown only when above zero. */
export function useLegacyWallet() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({
    queryKey: ["billing", orgSlug, "wallet"],
    queryFn: () => billingApi.wallet(orgSlug).catch(() => null),
    staleTime: 5 * 60_000,
  });
}
