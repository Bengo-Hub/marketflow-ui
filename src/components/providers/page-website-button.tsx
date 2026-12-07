"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiErrorMessage } from "@/lib/api/errors";
import { studioExtrasApi } from "@/lib/api/studio-extras";

/**
 * "Set my Page website" (owner, 2026-11-30): one tap sets the Facebook Page's website, so "Link on
 * our Page" in every Facebook post leads somewhere. marketflow-api picks the link (owner,
 * 2026-12-07): the business's own website, else its storefront, else for a Forever distributor its
 * MarketFlow page.
 */
export function PageWebsiteButton({ pageId }: { pageId: string }) {
  const set = useMutation({
    mutationFn: () => studioExtrasApi.setPageWebsite(pageId),
    onSuccess: (r) => toast.success(`Your Page's website is now ${r.website}`),
    onError: (e) => toast.error(apiErrorMessage(e, "Facebook did not accept the change")),
  });
  return (
    <Button size="sm" variant="outline" className="shrink-0" disabled={set.isPending} onClick={() => set.mutate()}
      title="Sets the Page's website to your own website, or your online shop if you have no website">
      <Link2 /> {set.isPending ? "Setting..." : "Set my Page website"}
    </Button>
  );
}
