"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorState, GlassPanel, PageHeader } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { consentProgressText, consentReconfirmApi } from "@/lib/api/consent-reconfirm";

/**
 * Consent check (owner 2026-12-01): contacts whose marketing opt-in has no recorded source are
 * asked once to confirm it, so the business can show their consent (Kenya Data Protection Act) and
 * use them in Customer Match. An admin starts it after seeing the count and the message; MarketFlow
 * sends in batches under a daily cap.
 */
export default function ConsentCheckPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["consent-reconfirm"], queryFn: consentReconfirmApi.preview, staleTime: 15_000 });
  const [confirming, setConfirming] = useState(false);
  const start = useMutation({
    mutationFn: consentReconfirmApi.start,
    onSuccess: (r) => {
      toast.success(`${r.queued} contacts will be asked (${r.by_email} by email, ${r.by_whatsapp} on WhatsApp).`);
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: ["consent-reconfirm"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not start the consent check.")),
  });

  if (q.error) return <ErrorState message="Could not load the consent check." onRetry={() => void q.refetch()} />;
  if (q.isLoading || !q.data) return <div className="glass mx-auto h-64 max-w-3xl animate-pulse rounded-[1.25rem]" aria-busy />;
  const p = q.data;
  const reachable = p.by_email + p.by_whatsapp;
  const days = Math.max(1, Math.ceil(reachable / Math.max(1, p.daily_cap)));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        icon={<ShieldCheck />}
        title="Consent check"
        description="Ask contacts who are on your list without a record of when they agreed to confirm that they want to keep hearing from you."
      />

      <GlassPanel
        title="Who would be asked"
        description="Each person is asked once. A yes is recorded with its date and channel, so they can join your Google Ads customer list. A no takes them off your marketing. No answer leaves them out of the customer list."
      >
        <div className="space-y-4 px-5 pb-5 pt-3 text-sm">
          <ul className="grid gap-2 sm:grid-cols-2">
            <li>
              <span className="font-semibold">{p.eligible}</span> contacts have no record of their consent
            </li>
            <li>
              <span className="font-semibold">{p.by_email}</span> by email
            </li>
            <li>
              <span className="font-semibold">{p.by_whatsapp}</span> on WhatsApp (no email, wrote to you in the last day)
            </li>
            <li>
              <span className="font-semibold">{p.unreachable}</span> cannot be reached now (phone only, no recent WhatsApp message)
            </li>
          </ul>
          <p className="text-muted-foreground">
            At most {p.daily_cap} a day, so this takes about {days} day{days === 1 ? "" : "s"}. Each link works for {p.link_days} days and
            once. Nothing is sent by SMS, and no WhatsApp message goes to someone who has not written to you in the last day.
          </p>
          <p className="text-muted-foreground">{consentProgressText(p.progress)}</p>
          {!p.enabled && <p className="font-medium">The consent check is switched off for this business.</p>}
          {p.can_start && !confirming && <Button onClick={() => setConfirming(true)}>Ask {reachable} contacts</Button>}
          {p.can_start && confirming && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3">
              <span>Send the message below to {reachable} contacts? This cannot be undone.</span>
              <Button disabled={start.isPending} onClick={() => start.mutate()}>
                {start.isPending ? "Starting..." : "Yes, send"}
              </Button>
              <Button variant="outline" disabled={start.isPending} onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          )}
          {!p.can_start && p.enabled && p.progress.queued > 0 && <p className="font-medium">Sending now. This page shows the answers as they come.</p>}
        </div>
      </GlassPanel>

      <GlassPanel title="The email" description="Each person gets their own link; Jane stands for their first name.">
        <div className="space-y-2 px-5 pb-5 pt-3 text-sm">
          <p className="font-medium">{p.subject}</p>
          <p className="whitespace-pre-line text-muted-foreground">{p.email_body}</p>
        </div>
      </GlassPanel>
      <GlassPanel title="The WhatsApp message" description="Sent from your own WhatsApp number, with a button that opens the person's link.">
        <p className="whitespace-pre-line px-5 pb-5 pt-3 text-sm text-muted-foreground">{p.whatsapp_text}</p>
      </GlassPanel>
    </div>
  );
}
