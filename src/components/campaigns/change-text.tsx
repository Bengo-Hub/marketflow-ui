"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui-kit";
import { useBoost } from "@/hooks/use-ads";
import { AD_TEXT_LIMIT, adsApi, type Boost, type TextInput } from "@/lib/api/ads";
import { apiErrorMessage } from "@/lib/api/errors";
import { AdText } from "./ad-text";

/**
 * "Change text" of a Meta ad that has not started (owner, 1 January 2027: an ad that opens WhatsApp
 * asked people to fill out a form). Goal, video, budget and days stay. Shows nothing for an ad that
 * runs or ran: Meta would review it and let it learn again, which is a new boost.
 */
export function ChangeText({ campaignId, status }: { campaignId: string; status: string }) {
  const boost = useBoost(status === "failed" || status === "paused" || status === "not_delivering" ? campaignId : null);
  const [open, setOpen] = useState(false);
  const b = boost.data;
  if (!b?.text_changeable) return null;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <PenLine /> Change text
      </Button>
      {open && <ChangeTextDialog boost={b} onClose={() => setOpen(false)} />}
    </>
  );
}

function ChangeTextDialog({ boost, onClose }: { boost: Boost; onClose: () => void }) {
  const qc = useQueryClient();
  const [message, setMessage] = useState(boost.message ?? "");
  const [headline, setHeadline] = useState(boost.headline ?? "");
  const change = useMutation({
    mutationFn: (body: TextInput) => adsApi.changeText(boost.id, body),
    onSuccess: (b) => {
      for (const key of ["boost", "ad-campaign", "ad-campaigns", "campaign", "campaigns"]) void qc.invalidateQueries({ queryKey: [key] });
      toast.success(b.retryable ? "The new text is saved. Press Try again when you are ready." : "The new text is saved.");
      onClose();
    },
  });
  const text = message.trim();
  const title = headline.trim();
  const same = text === (boost.message ?? "").trim() && (!title || title === (boost.headline ?? "").trim());
  return (
    <Dialog open onOpenChange={(o) => !o && !change.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change the text of this ad</DialogTitle>
          <DialogDescription>This ad has not run yet. It keeps its goal, video, budget and days. Saving does not start it.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Headline" htmlFor="text-headline" hint="The bold line under the video. Left empty, it stays as it is.">
            <Input id="text-headline" maxLength={60} value={headline} onChange={(e) => setHeadline(e.target.value)} />
          </Field>
          <AdText id="text-message" goal={boost.goal} value={message} onChange={setMessage} />
          {change.error && (
            <p role="alert" className="text-sm text-destructive">
              {apiErrorMessage(change.error, "Could not save the text")}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={change.isPending}>
            Cancel
          </Button>
          <Button onClick={() => change.mutate({ message: text, ...(title ? { headline: title } : {}) })} disabled={same || change.isPending || !text || text.length > AD_TEXT_LIMIT}>
            {change.isPending ? "Saving..." : "Save text"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
