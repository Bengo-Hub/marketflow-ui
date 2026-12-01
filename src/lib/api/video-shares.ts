import { apiClient } from "./client";

/**
 * Video sharing between businesses (marketflow-api modules/videoshare, owner 2026-12-01). One
 * business lets another post one of its approved Studio videos, with a request and consent on both
 * sides. The video stays the owner's: it is linked, never copied, and the business it is shared
 * with can see and post it only. Asking, offering and answering are for admins.
 */

export type ShareDirection = "request" | "offer" | "code";
export type ShareStatus = "open" | "closed" | "pending" | "active" | "declined" | "cancelled" | "expired" | "revoked" | "ended";

/** The shared video, read only. */
export interface SharedVideo {
  version_id: string;
  asset_id: string;
  kind: string;
  title: string;
  words?: string;
  url: string;
  duration_ms: number;
  width: number;
  height: number;
}

export interface VideoShare {
  id: string;
  direction: ShareDirection;
  status: ShareStatus;
  /** The caller's side: source (its own video) or target (it may post it). */
  side: "source" | "target";
  source: string;
  target?: string;
  video?: SharedVideo;
  note?: string;
  code?: string;
  needs_video: boolean;
  can_decide: boolean;
  can_revoke: boolean;
  requested_by?: string;
  created_at: string;
  decided_at?: string;
  ended_at?: string;
  expires_at?: string;
  end_reason?: string;
}

export type ShareSide = "received" | "given";
export type ShareState = "live" | "past" | "all";

const base = "/api/v1/creative/shares";

export const videoSharesApi = {
  /** One page of a side's shares, with the total (q: the other business's name or a share code). */
  list: (side: ShareSide, state: ShareState = "live", opts: { page?: number; limit?: number; q?: string; status?: string } = {}) =>
    apiClient
      .get<{ data: VideoShare[] | null; enabled: boolean; total?: number; limit?: number; page?: number }>(base, {
        params: { side, state, page: opts.page ?? 1, limit: opts.limit ?? 20, q: opts.q || undefined, status: opts.status || undefined },
      })
      .then((r) => ({ data: r.data.data ?? [], enabled: r.data.enabled, total: r.data.total ?? 0, limit: r.data.limit ?? opts.limit ?? 20 })),
  get: (id: string) => apiClient.get<VideoShare>(`${base}/${id}`).then((r) => r.data),
  videos: () => apiClient.get<{ data: SharedVideo[] | null }>(`${base}/videos`).then((r) => r.data.data ?? []),
  /** Ask a business, named by its username or a share code it gave, for a video. */
  request: (business: string, note?: string) => apiClient.post<VideoShare>(`${base}/requests`, { business, note }).then((r) => r.data),
  offer: (versionId: string, business: string, note?: string) =>
    apiClient.post<VideoShare>(`${base}/offers`, { version_id: versionId, business, note }).then((r) => r.data),
  code: (versionId: string) => apiClient.post<VideoShare>(`${base}/codes`, { version_id: versionId }).then((r) => r.data),
  approve: (id: string, versionId?: string) =>
    apiClient.post<VideoShare>(`${base}/${id}/approve`, versionId ? { version_id: versionId } : {}).then((r) => r.data),
  decline: (id: string) => apiClient.post<VideoShare>(`${base}/${id}/decline`).then((r) => r.data),
  revoke: (id: string) => apiClient.post<VideoShare>(`${base}/${id}/revoke`).then((r) => r.data),
};
