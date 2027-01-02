"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * A video that waits in the Inbox of the person's TikTok app: what to tap, and the caption to copy,
 * because TikTok takes no caption with a video sent there.
 */
export function FinishInTikTok({ caption }: { caption: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      toast.success("Caption copied");
    } catch {
      toast.error("Could not copy. Select the caption below and copy it.");
    }
  };
  return (
    <div role="note" className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
      <p className="font-medium">Your video is in your TikTok app. It is not public yet.</p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Open TikTok on your phone and tap Inbox.</li>
        <li>Tap TikTok&apos;s message about your video.</li>
        {caption && <li>Paste the caption.</li>}
        <li>Choose who can watch it and tap Post.</li>
      </ol>
      {caption && (
        <Button size="sm" variant="outline" onClick={copy}>
          <Copy /> Copy caption
        </Button>
      )}
      <p className="text-muted-foreground">This page shows it as posted once TikTok tells us. Once TikTok has finished its own check of MarketFlow, your videos post by themselves.</p>
    </div>
  );
}
