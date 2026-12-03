"use client";

import { ConfirmDialog } from "@/components/ui-kit";
import { useRedraw } from "@/hooks/use-creative";
import { apiErrorMessage } from "@/lib/api/errors";
import { IN_PROGRESS, type CreativeVersion } from "@/lib/api/creative";
import { showNewDraft } from "@/lib/studio/show-new-draft";

/**
 * Redraw with latest (decisions log 163): a poster, failed ones included, is made again from the
 * same brief, words, pictures and size with today's design rules; the old poster and its files are
 * deleted once the new one starts. Only the account owner and admins, since it deletes. A poster
 * still being made is left alone; the API refuses one that is posted or scheduled (409).
 */
export function canRedraw(v: Pick<CreativeVersion, "kind" | "status">, archived: boolean, canApprove: boolean): boolean {
  return v.kind === "poster" && !archived && canApprove && !IN_PROGRESS.includes(v.status);
}

export const REDRAW_QUESTION = "Make this poster again with our newest design rules? This poster and its files are deleted once the new one starts.";

export function RedrawDialog({
  briefId,
  versionId,
  open,
  onOpenChange,
}: {
  briefId: string;
  versionId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const redraw = useRedraw(briefId);
  const refused = redraw.error ? apiErrorMessage(redraw.error, "Could not redraw the poster") : "";
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) redraw.reset();
        onOpenChange(o);
      }}
      title="Redraw with latest"
      description={
        <>
          {REDRAW_QUESTION}
          {refused && (
            <span role="alert" className="mt-2 block text-destructive">
              {refused}
            </span>
          )}
        </>
      }
      confirmLabel="Redraw"
      variant="default"
      pending={redraw.isPending}
      onConfirm={() =>
        redraw.mutate(versionId, {
          onSuccess: () => {
            onOpenChange(false);
            showNewDraft();
          },
        })
      }
    />
  );
}
