"use client";

import { useRouter, useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDiscard, useDiscardForever } from "@/hooks/use-creative";
import { useIsAdmin } from "@/hooks/use-access";

/**
 * Discard a draft or a finished render (owner 2026-11-30, J5), two ways:
 * "Discard" deletes its files now but keeps the entry under "Discarded and replaced" for a while
 * (it can be restored as an entry and made again); "Discard and delete forever" removes the entry
 * too, at once, and the ad itself when this was its last version. The second is for the owner or
 * an admin only (canDeleteForever).
 */
export function DiscardDialog({
  open,
  onOpenChange,
  briefId,
  versionId,
  what,
  canDeleteForever,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  briefId: string;
  versionId: string;
  /** "script", "video", "version 3" */
  what: string;
  /** Defaults to an admin of the organisation or the platform owner. */
  canDeleteForever?: boolean;
}) {
  const admin = useIsAdmin();
  const allowed = canDeleteForever ?? admin;
  const discard = useDiscard(briefId);
  const forever = useDiscardForever(briefId);
  const router = useRouter();
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const pending = discard.isPending || forever.isPending;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Discard this {what}?</DialogTitle>
          <DialogDescription>
            Its files are deleted now and credits already spent are not returned. Discard keeps the entry under
            &quot;Discarded and replaced&quot; for a while.
            {allowed && " Discard and delete forever removes the entry too, and the ad itself if this is its last version."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => discard.mutate(versionId, { onSuccess: () => onOpenChange(false) })}
          >
            {discard.isPending ? "Working..." : "Discard"}
          </Button>
          {allowed && (
            <Button
              disabled={pending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() =>
                forever.mutate(versionId, {
                  onSuccess: (r) => {
                    onOpenChange(false);
                    if (r.brief_deleted) router.push(`/${orgSlug}/studio`);
                  },
                })
              }
            >
              {forever.isPending ? "Working..." : "Discard and delete forever"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
