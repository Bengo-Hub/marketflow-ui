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
 * A moving poster ("Make it move", decisions log 176) is redrawn the same way from its source
 * poster with the same motion, length and quality. An uploaded video is not redrawn.
 */
export function canRedraw(v: Pick<CreativeVersion, "kind" | "status" | "metadata">, archived: boolean, canApprove: boolean): boolean {
  const motion = v.kind === "video" && v.metadata?.source !== "upload";
  return (v.kind === "poster" || motion) && !archived && canApprove && !IN_PROGRESS.includes(v.status);
}

export const REDRAW_QUESTION = "Make this poster again with our newest design rules? This poster and its files are deleted once the new one starts.";
export const REDRAW_MOTION_QUESTION =
  "Make this moving poster again from its poster with our newest design rules? This one and its files are deleted once the new one starts.";

export function RedrawDialog({
  briefId,
  versionId,
  motion = false,
  open,
  onOpenChange,
}: {
  briefId: string;
  versionId: string;
  /** A moving poster: the question names it. */
  motion?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const redraw = useRedraw(briefId);
  const refused = redraw.error ? apiErrorMessage(redraw.error, "Could not redraw the poster") : "";
  const question = motion ? REDRAW_MOTION_QUESTION : REDRAW_QUESTION;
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
          {question}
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
