"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui-kit";
import { useDiscardForever, useRestoreVersion } from "@/hooks/use-creative";

/**
 * Deletes one never-approved version for good (account owner and admins): the files and the version
 * go at once, and the ad too when it was its only version, so nothing is left to clean up.
 */
export function DeleteVersionButton({ briefId, versionId, versionNo }: { briefId: string; versionId: string; versionNo: number }) {
  const [open, setOpen] = useState(false);
  const del = useDiscardForever(briefId);
  const router = useRouter();
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return (
    <>
      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setOpen(true)}>
        <Trash2 /> Delete permanently
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Delete version ${versionNo} permanently?`}
        description="It is removed for good with its files, and the ad too when this is its only version. It cannot be brought back, and credits already used are not returned."
        confirmLabel="Delete permanently"
        variant="danger"
        pending={del.isPending}
        onConfirm={() =>
          del.mutate(versionId, {
            onSuccess: (r) => {
              setOpen(false);
              if (r.brief_deleted) router.push(`/${orgSlug}/studio`);
            },
          })
        }
      />
    </>
  );
}

/** Brings back a discarded version while its files are still stored (account owner and admins). */
export function RestoreVersionButton({ briefId, versionId }: { briefId: string; versionId: string }) {
  const restore = useRestoreVersion(briefId);
  return (
    <Button size="sm" variant="outline" disabled={restore.isPending} onClick={() => restore.mutate(versionId)}>
      <RotateCcw /> {restore.isPending ? "Restoring..." : "Restore"}
    </Button>
  );
}
