"use client";

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api/errors";
import { inboxApi, type InboxFilter } from "@/lib/api/inbox";

/**
 * One page of the inbox table: the API pages by keyset cursor, so the page number maps to the
 * cursor that the previous page returned (kept by the caller). Only the first page refreshes on
 * its own, once a minute, so new comments show up without reloading older pages.
 */
export function useInboxPage(f: InboxFilter, cursor: string | undefined) {
  return useQuery({
    queryKey: ["inbox", "page", f, cursor ?? ""],
    queryFn: () => inboxApi.list(f, cursor),
    placeholderData: keepPreviousData,
    refetchInterval: cursor ? false : 60_000,
  });
}

/** The inbox for a filter, page by page (keyset cursor); new comments show within a minute. */
export function useInbox(f: InboxFilter) {
  return useInfiniteQuery({
    queryKey: ["inbox", f.kind ?? "all", f.intent ?? "all", f.open ? "open" : "all"],
    queryFn: ({ pageParam }) => inboxApi.list(f, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.has_more ? last.next_cursor : undefined),
    refetchInterval: 60_000,
  });
}

function useInboxAction<A>(fn: (a: A) => Promise<unknown>, ok: string, fail: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast.success(ok);
      void qc.invalidateQueries({ queryKey: ["inbox"] });
    },
    onError: (e) => {
      toast.error(apiErrorMessage(e, fail));
      // A comment removed on the platform is marked so by the API (410): refresh to show it.
      void qc.invalidateQueries({ queryKey: ["inbox"] });
    },
  });
}

export const useInboxReply = () =>
  useInboxAction(({ id, text }: { id: string; text: string }) => inboxApi.reply(id, text), "Reply sent", "Could not send the reply");
export const useInboxPrivateReply = () =>
  useInboxAction(
    ({ id, text }: { id: string; text: string }) => inboxApi.privateReply(id, text),
    "Private message sent",
    "Could not send the private message",
  );
export const useInboxHandled =() => useInboxAction(inboxApi.handled, "Marked as handled", "Could not mark it handled");
export const useInboxPromote = () => useInboxAction(inboxApi.promote, "Added to your leads", "Could not add the lead");
export const useInboxHide = () =>
  useInboxAction(({ id, hidden }: { id: string; hidden: boolean }) => inboxApi.hide(id, hidden), "Comment updated", "Could not change the comment");
export const useInboxDelete = () => useInboxAction(inboxApi.remove, "Comment deleted", "Could not delete the comment");
