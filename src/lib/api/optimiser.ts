import { apiClient } from "./client";

/**
 * The auto-optimiser (marketflow-api adsetup/auto.go, owner 2026-11-30): free improvements MarketFlow
 * made on its own, each with Undo, and the changes that wait for the owner (those that change
 * spend are marked so).
 */
export type ChangeStatus = "applied" | "undone" | "failed" | "pending" | "approved" | "dismissed" | "expired";

export interface OptimiserChange {
  id: string;
  at: string;
  platform: string;
  connected_account_id: string;
  campaign_id?: string;
  campaign_name?: string;
  kind: string;
  key: string;
  title: string;
  points?: string[];
  changes_spend: boolean;
  status: ChangeStatus;
  error?: string;
  can_undo: boolean;
  by?: string;
}

export interface OptimiserLog {
  changes: OptimiserChange[];
  can_manage: boolean;
}

const base = "/api/v1/ads-setup";

export const optimiserApi = {
  log: (params: { account_id?: string; campaign_id?: string }) =>
    apiClient.get<OptimiserLog>(`${base}/optimise`, { params }).then((r) => r.data),
  act: (id: string, action: "undo" | "approve" | "dismiss") =>
    apiClient.post<OptimiserChange>(`${base}/optimise/${id}/${action}`).then((r) => r.data),
  runNow: (accountId: string) =>
    apiClient.post<{ ran: boolean; error?: string }>(`${base}/${accountId}/optimise-now`).then((r) => r.data),
};

/** Status words shown on a change. */
export const CHANGE_LABEL: Record<ChangeStatus, string> = {
  applied: "Done",
  undone: "Undone",
  failed: "Not accepted",
  pending: "Waiting for you",
  approved: "Approved",
  dismissed: "Dismissed",
  expired: "No longer suggested",
};
