"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui-kit";
import { AdGoal } from "@/components/studio/ad-goal";
import { useBoost } from "@/hooks/use-ads";
import { AdText } from "./ad-text";
import { RemedySteps } from "./remedy";
import { AD_TEXT_LIMIT, adsApi, leadTermsNeeded, NO_WHATSAPP, otpRequired, remedyIn, type Boost, type GoalInput, type Objective, type Remedy } from "@/lib/api/ads";
import { apiErrorMessage } from "@/lib/api/errors";
import { asksForOther, goalLabel } from "@/lib/ads/goals";

/** Statuses whose ad can still get another goal; an ended ad is boosted again from the Studio. */
const CHANGEABLE = new Set(["active", "paused", "failed", "launching", "in_review", "not_delivering"]);

/**
 * "Change goal" of a Meta ad MarketFlow launched (owner, 2026-12-28: an ad launched for engagement
 * was meant to bring leads). Shows nothing for any other campaign.
 */
export function ChangeGoal({ campaignId, status }: { campaignId: string; status: string }) {
  const boost = useBoost(CHANGEABLE.has(status) ? campaignId : null);
  const [open, setOpen] = useState(false);
  const b = boost.data;
  if (!b?.goal) return null;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Target /> Change goal
      </Button>
      {open && <ChangeGoalDialog boost={b} onClose={() => setOpen(false)} />}
    </>
  );
}

export function ChangeGoalDialog({ boost, onClose }: { boost: Boost; onClose: () => void }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const live = boost.launch?.stage === "live";
  // An ad Meta refused for the Page's missing WhatsApp number starts on the goal that needs nothing more.
  const noWhatsApp = boost.remedy?.code === NO_WHATSAPP;
  // Otherwise on Leads, or on Sales when it was Leads or its text already sends people to WhatsApp.
  const forSales = boost.goal === "leads" || (boost.goal !== "sales" && !!asksForOther("leads", boost.message ?? ""));
  const [goal, setGoal] = useState<Objective>(noWhatsApp ? "traffic" : forSales ? "sales" : "leads");
  const [message, setMessage] = useState(boost.message ?? "");
  const [privacy, setPrivacy] = useState(boost.privacy_url ?? "");
  const [link, setLink] = useState(boost.link ?? "");
  // An ad the owner paused waits for them; one that failed or is being set up goes on.
  const [start, setStart] = useState(boost.status !== "paused");
  const [error, setError] = useState<string | null>(null);
  const [termsURL, setTermsURL] = useState<string>();
  const [fix, setFix] = useState<Remedy>();

  const change = useMutation({
    mutationFn: (body: GoalInput) => adsApi.changeGoal(boost.id, body),
    onSuccess: (b) => {
      for (const key of ["boost", "ad-campaign", "ad-campaigns", "campaign", "campaigns"]) void qc.invalidateQueries({ queryKey: [key] });
      if (b.warning) toast.warning(b.warning, { duration: 20_000 });
      else toast.success(b.id !== boost.id ? `The new ${goalLabel(goal)} ad is being set up and the old one is paused.` : `The goal is ${goalLabel(goal)} now.`);
      onClose();
      // The old campaign is gone on Meta, so the page that showed it moves to MarketFlow's record.
      router.push(`/${orgSlug}/campaigns/${b.id}`);
    },
    onError: (e) => {
      setTermsURL(leadTermsNeeded(e));
      setFix(remedyIn(e));
      setError(
        otpRequired(e) !== null
          ? "What is left of this budget needs a code from your WhatsApp. Boost the video again from the Studio with the goal you want, then pause this ad."
          : apiErrorMessage(e, "Could not change the goal"),
      );
    },
  });

  const same = goal === boost.goal;
  const submit = () => {
    setError(null);
    setTermsURL(undefined);
    setFix(undefined);
    change.mutate({
      objective: goal,
      start: live || start,
      message: message.trim() || undefined,
      ...(goal === "leads" && privacy.trim() ? { privacy_url: privacy.trim() } : {}),
      ...(goal === "traffic" && link.trim() ? { link: link.trim() } : {}),
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !change.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change the goal of this ad</DialogTitle>
          <DialogDescription>
            {live
              ? "Meta does not change the goal of a running ad. MarketFlow makes the ad again with the budget and days it has left, and pauses this one."
              : "This ad has not run yet. It keeps its video, budget and days, and is set up on Meta again for the new goal."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Goal now: <strong className="text-foreground">{goalLabel(boost.goal)}</strong>
          </p>
          <AdGoal
            value={goal}
            onChange={setGoal}
            termsURL={termsURL}
            whatsappURL={noWhatsApp ? boost.remedy?.links?.[0]?.url : undefined}
            whatsappMissing={noWhatsApp}
            disabled={change.isPending}
          />
          <AdText id="goal-text" goal={goal} value={message} onChange={setMessage} />
          {goal === "leads" && (
            <Field label="Your privacy policy link" htmlFor="goal-privacy" hint="Meta shows it on the form. Left empty, the one from your public profile is used.">
              <Input id="goal-privacy" type="url" placeholder="https://" value={privacy} onChange={(e) => setPrivacy(e.target.value)} />
            </Field>
          )}
          {goal === "traffic" && (
            <Field label="Link" htmlFor="goal-link" hint="Left empty, the video's own lead page is used.">
              <Input id="goal-link" type="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
            </Field>
          )}
          {!live && (
            <label className="flex min-h-10 items-center gap-2 text-sm">
              <Checkbox checked={start} onCheckedChange={(v) => setStart(v === true)} />
              Start it once Meta approves it and the budget is in place
            </label>
          )}
          {error && (
            <div role="alert" className="text-sm">
              <p className="text-destructive">{fix ? `${fix.title}. ${fix.text}` : error}</p>
              <RemedySteps steps={fix?.steps} links={fix?.links} said={fix?.said} />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={change.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={same || change.isPending || !message.trim() || message.trim().length > AD_TEXT_LIMIT}>
            {change.isPending ? "Asking Meta..." : "Change goal"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
