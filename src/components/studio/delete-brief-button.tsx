"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui-kit";
import { useDeleteBrief } from "@/hooks/use-creative";
import { useIsAdmin } from "@/hooks/use-access";

/**
 * Deletes an archived ad for good (owner 2026-11-30, J5; admins only, rbac recordDelete): every
 * version, approved ones included, and every stored file. Posts already on the platforms stay
 * there. The API refuses while a boost, Run ads campaign or post still uses the ad.
 */
export function DeleteBriefButton({ briefId, title }: { briefId: string; title: string }) {
  const admin = useIsAdmin();
  const del = useDeleteBrief();
  const router = useRouter();
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const [open, setOpen] = useState(false);
  if (!admin) return null;
  return (
    <>
      <Button variant="outline" className="text-destructive" onClick={() => setOpen(true)}>
        <Trash2 /> Delete permanently
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Delete "${title}" for good?`}
        description="Every version, picture, voice-over and video of this ad is deleted now, from storage too. Posts already on Facebook, Instagram, YouTube or TikTok stay there; remove those with Delete from platform first if you want them gone. This cannot be undone."
        confirmLabel="Delete permanently"
        pending={del.isPending}
        onConfirm={() =>
          del.mutate(briefId, {
            onSuccess: () => {
              setOpen(false);
              router.push(`/${orgSlug}/studio`);
            },
          })
        }
      />
    </>
  );
}
