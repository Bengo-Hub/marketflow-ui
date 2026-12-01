"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api/errors";
import { videoSharesApi, type ShareSide, type ShareState } from "@/lib/api/video-shares";

/** One side's shares: received (shared with this business, or offered to it) or given (its own). */
export function useVideoShares(
  side: ShareSide,
  state: ShareState = "live",
  enabled = true,
  opts: { page?: number; limit?: number; q?: string; status?: string } = {},
) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({
    queryKey: ["video-shares", orgSlug, side, state, opts],
    queryFn: () => videoSharesApi.list(side, state, opts),
    enabled,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

/** The business's own approved videos that can be shared (offer, code, or answering a request). */
export function useShareableVideos(enabled = true) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({
    queryKey: ["video-shares", orgSlug, "videos"],
    queryFn: () => videoSharesApi.videos(),
    enabled,
    staleTime: 60_000,
  });
}

function useShareMutation<T>(fn: (input: T) => Promise<unknown>, done: string, fallback: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast.success(done);
      void qc.invalidateQueries({ queryKey: ["video-shares"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, fallback)),
  });
}

export function useRequestVideo() {
  return useShareMutation(
    (i: { business: string; note?: string }) => videoSharesApi.request(i.business, i.note),
    "Request sent. You will see the video here once they approve it.",
    "Could not send the request.",
  );
}

export function useOfferVideo() {
  return useShareMutation(
    (i: { versionId: string; business: string; note?: string }) => videoSharesApi.offer(i.versionId, i.business, i.note),
    "Offer sent. The video is shared once they accept.",
    "Could not send the offer.",
  );
}

export function useShareCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) => videoSharesApi.code(versionId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["video-shares"] }),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not make a share code.")),
  });
}

export function useApproveShare() {
  return useShareMutation(
    (i: { id: string; versionId?: string }) => videoSharesApi.approve(i.id, i.versionId),
    "Approved. They can post this one video until the share ends.",
    "Could not approve.",
  );
}

export function useDeclineShare() {
  return useShareMutation((id: string) => videoSharesApi.decline(id), "Declined.", "Could not decline.");
}

export function useRevokeShare() {
  return useShareMutation((id: string) => videoSharesApi.revoke(id), "Done. Published posts stay where they are.", "Could not stop the share.");
}
