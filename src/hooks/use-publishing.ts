"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api/errors";
import { publishingApi, type BestTimesUpdate, type JobTableQuery, type ScheduleInput } from "@/lib/api/publishing";

/** What a finished video is posted with; a refusal (no account, no video) leaves the dialog empty. */
export function usePostPlan(versionId: string, enabled = true) {
  return useQuery({ queryKey: ["post-plan", versionId], queryFn: () => publishingApi.postPlan(versionId), enabled, staleTime: 60_000, retry: false });
}

/** The accounts a video can go to; they change only when one is connected. */
export function usePublishAccounts(enabled = true) {
  return useQuery({ queryKey: ["publish-accounts"], queryFn: publishingApi.accounts, enabled, staleTime: 5 * 60_000 });
}

/**
 * Starts the video's 9:16 copy as soon as the publish dialog opens (owner 2026-12-02: post now is
 * now). A landscape video posted to TikTok, Reels or Shorts needs it, and it takes minutes to
 * encode; starting it here means "Post now" rarely waits. Fire and forget, once per video.
 */
export function usePrepareVideo(assetId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["publish-prepare", assetId],
    queryFn: () => publishingApi.prepare(assetId),
    enabled: enabled && !!assetId,
    staleTime: 30 * 60_000,
    retry: false,
  });
}

/**
 * The calendar table: one numbered page (shared pagination). It refreshes every 30 s while a post
 * on the page is still on its way, and keeps the last page on screen while the next loads.
 */
export function usePublishJobsTable(query: JobTableQuery) {
  return useQuery({
    queryKey: ["publish-jobs", "table", query],
    queryFn: () => publishingApi.table(query),
    placeholderData: keepPreviousData,
    refetchInterval: (q) => (q.state.data?.data.some((j) => j.status === "uploading" || j.status === "processing") ? 30_000 : false),
  });
}

function useJobAction(fn: (id: string) => Promise<unknown>, ok: string, fail: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast.success(ok);
      void qc.invalidateQueries({ queryKey: ["publish-jobs"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, fail)),
  });
}

export function useSchedulePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: ScheduleInput) => publishingApi.schedule(d),
    onSuccess: (jobs, d) => {
      // A video already on the YouTube channel is never posted twice (one video once): the API
      // answers with the existing post, so it is named here instead of counted as scheduled.
      const already = jobs.filter((j) => j.platform === "youtube" && j.status === "published");
      const queued = jobs.length - already.length;
      if (queued > 0) {
        toast.success(d.scheduled_at || d.best_time ? `Scheduled for ${queued} account${queued === 1 ? "" : "s"}` : "Posting now. It shows on the calendar.");
      }
      for (const j of already) {
        toast.info("This video is already on your YouTube channel, so it was not posted again.", {
          action: j.permalink ? { label: "Open", onClick: () => window.open(j.permalink, "_blank", "noopener") } : undefined,
          duration: 10_000,
        });
      }
      void qc.invalidateQueries({ queryKey: ["publish-jobs"] });
    },
    // The dialog shows the reason inline (preflight problems are long), so no toast here.
  });
}

export const useCancelPost = () => useJobAction(publishingApi.cancel, "Post cancelled", "Could not cancel the post");
export const useRetryPost = () => useJobAction(publishingApi.retry, "Trying the post again", "Could not retry the post");
export const useNotForKids = () =>
  useJobAction((id: string) => publishingApi.setAudience(id, false), "Set to not made for kids on YouTube", "Could not change the audience on YouTube");
export const useDeletePostRecord = () => useJobAction(publishingApi.remove, "Post deleted", "Could not delete the post");

/** Deletes several post records; each one that fails is counted, the rest still go. */
export function useDeletePostRecords() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const results = await Promise.allSettled(ids.map((id) => publishingApi.remove(id)));
      return { deleted: results.filter((r) => r.status === "fulfilled").length, failed: results.filter((r) => r.status === "rejected").length };
    },
    onSuccess: ({ deleted, failed }) => {
      if (deleted) toast.success(`${deleted} post${deleted === 1 ? "" : "s"} deleted`);
      if (failed) toast.error(`${failed} could not be deleted (a post that is uploading must finish or be cancelled first)`);
      void qc.invalidateQueries({ queryKey: ["publish-jobs"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the posts")),
  });
}

/** A post that has not started gets a new caption. */
export function useUpdatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, caption }: { id: string; caption: string }) => publishingApi.update(id, caption),
    onSuccess: () => {
      toast.success("Post updated");
      void qc.invalidateQueries({ queryKey: ["publish-jobs"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not update the post")),
  });
}

/**
 * Deletes a published post from its platform (owner 2026-11-14). The dialog shows a refusal or a
 * platform error inline (a refusal carries the platform's steps), so no toast on failure.
 */
export function useDeleteFromPlatform() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => publishingApi.deleteFromPlatform(id),
    onSuccess: () => {
      toast.success("Post deleted from the platform");
      void qc.invalidateQueries({ queryKey: ["publish-jobs"] });
    },
  });
}

export function useMovePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, scheduledAt, bestTime }: { id: string; scheduledAt: string; bestTime?: boolean }) =>
      publishingApi.move(id, scheduledAt, bestTime),
    onSuccess: () => {
      toast.success("Post moved");
      void qc.invalidateQueries({ queryKey: ["publish-jobs"] });
    },
    // The dialog shows the reason inline, because the post stays open to pick another time.
  });
}

/** The posting plan (best-time windows and cadence per platform); it changes only when saved. */
export function useBestTimes(enabled = true) {
  return useQuery({ queryKey: ["publish-best-times"], queryFn: publishingApi.bestTimes, enabled, staleTime: 5 * 60_000 });
}

export function useSaveBestTimes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: BestTimesUpdate) => publishingApi.saveBestTimes(d),
    onSuccess: (data) => {
      qc.setQueryData(["publish-best-times"], data);
      toast.success("Posting plan saved");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the posting plan")),
  });
}
