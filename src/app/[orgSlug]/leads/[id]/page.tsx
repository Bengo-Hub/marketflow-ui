"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Mail, Phone, Trash2, UserRound } from "lucide-react";
import { WhatsAppCreditsNote } from "@/components/billing/whatsapp-credits-note";
import { WhatsAppIcon } from "@/components/public-profile/whatsapp-icon";
import { ActivityTimeline } from "@/components/crm/activity-timeline";
import { CustomFieldsPanel } from "@/components/crm/custom-fields-panel";
import { ExistingCustomerBadge } from "@/components/crm/existing-customer-badge";
import { CapsuleTabs, ConfirmDialog, ErrorState, GlassPanel, ToneBadge, humanize } from "@/components/ui-kit";
import { useLeadDeals } from "@/hooks/use-deals";
import { useLead, useUpdateLead } from "@/hooks/use-leads";
import { useAdminLocked, useIsRestricted } from "@/hooks/use-access";
import { apiErrorMessage } from "@/lib/api/errors";
import { LEAD_STATUSES, leadName, leadsApi } from "@/lib/api/leads";

const when = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short" });

// The reasons marketflow-api saves when a person takes a lead over (leadresponse.Takeover*).
function teamHandling(reason: unknown): boolean {
  return typeof reason === "string" && reason.startsWith("the team ");
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

export default function LeadDetailPage() {
  const { orgSlug, id } = useParams<{ orgSlug: string; id: string }>();
  const lead = useLead(id);
  const update = useUpdateLead(id);
  // The app reviewer views a lead: no status changes, custom fields or CRM timeline.
  const restricted = useIsRestricted();
  const deals = useLeadDeals(id, !restricted);
  const l = lead.data;
  const wa = l?.phone ? `https://wa.me/${l.phone.replace(/\D/g, "")}` : null;
  // Delete for good is an admin's (marketflow-api rbac recordDelete).
  const locked = useAdminLocked();
  const router = useRouter();
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const stop = useMutation({
    mutationFn: () => leadsApi.stopAutomation(id),
    onSuccess: () => {
      toast.success("Automatic messages stopped for this lead");
      void qc.invalidateQueries({ queryKey: ["lead", id] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not stop automatic messages")),
  });
  const purge = useMutation({
    mutationFn: () => leadsApi.removePermanently(id),
    onSuccess: (r) => {
      if (r.calendar_warning) toast.warning(r.calendar_warning);
      else toast.success("Lead deleted for good");
      void qc.invalidateQueries({ queryKey: ["leads"] });
      void qc.invalidateQueries({ queryKey: ["meetings"] });
      router.push(`/${orgSlug}/leads`);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the lead")),
  });

  return (
    <div className="space-y-6">
      <Link href={`/${orgSlug}/leads`} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        All leads
      </Link>

      {lead.isError && <ErrorState message="Could not load this lead." onRetry={() => void lead.refetch()} />}
      {lead.isLoading && <div className="glass h-40 animate-pulse rounded-[1.25rem]" />}

      {l && (
        <>
          <div className="glass rounded-[1.25rem] p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <UserRound className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight">{leadName(l)}</h1>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <ToneBadge>{humanize(l.source)}</ToneBadge>
                    {l.lead_type === "recruit" && <ToneBadge tone="primary">Recruit</ToneBadge>}
                    <ExistingCustomerBadge meta={l.metadata} />
                    <span className="text-xs text-muted-foreground">Received {when.format(new Date(l.created_at))}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {wa && (
                  <a href={wa} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-dark">
                    <WhatsAppIcon className="h-4 w-4" />
                    WhatsApp
                  </a>
                )}
                {l.phone && (
                  <a href={`tel:${l.phone}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-background/70 px-4 text-sm font-medium hover:bg-muted">
                    <Phone className="h-4 w-4" />
                    Call
                  </a>
                )}
                {l.email && (
                  <a href={`mailto:${l.email}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-background/70 px-4 text-sm font-medium hover:bg-muted">
                    <Mail className="h-4 w-4" />
                    Email
                  </a>
                )}
                {!locked && !restricted && (
                  <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-destructive/40 px-4 text-sm font-medium text-destructive hover:bg-destructive/10">
                    <Trash2 className="h-4 w-4" />
                    Delete for good
                  </button>
                )}
              </div>
            </div>
            {typeof l.metadata?.sales_handoff_at === "string" ? (
              teamHandling(l.metadata.sales_handoff_reason) ? (
                <div className="mt-5 rounded-2xl border border-border bg-muted/40 p-4 text-sm" role="status">
                  <p className="font-medium text-foreground">Your team is handling this lead.</p>
                  <p className="mt-0.5 text-muted-foreground">
                    Automatic messages stopped on {when.format(new Date(l.metadata.sales_handoff_at as string))}, when {String(l.metadata.sales_handoff_reason)}. No follow-up or assistant reply goes to them now.
                  </p>
                </div>
              ) : (
                <div className="mt-5 rounded-2xl border border-warning/25 bg-warning/10 p-4 text-sm" role="status">
                  <p className="font-medium text-foreground">This lead is waiting for you to reply personally.</p>
                  <p className="mt-0.5 text-muted-foreground">
                    {typeof l.metadata?.sales_handoff_reason === "string" ? `Reason: ${l.metadata.sales_handoff_reason}. ` : ""}
                    The assistant stopped answering them on {when.format(new Date(l.metadata.sales_handoff_at as string))}. Their messages are in the timeline below.
                  </p>
                </div>
              )
            ) : (
              !restricted && (
                <>
                  <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-border bg-background/60 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-muted-foreground">
                      Follow-up messages and the assistant can still message this lead. Talking to them yourself? Changing the status or logging a call or message also stops them.
                    </p>
                    <button
                      type="button"
                      onClick={() => stop.mutate()}
                      disabled={stop.isPending}
                      className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background px-4 text-sm font-medium hover:bg-muted disabled:opacity-60"
                    >
                      {stop.isPending ? "Stopping…" : "Stop automatic messages"}
                    </button>
                  </div>
                  {l.phone && <WhatsAppCreditsNote className="mt-3" />}
                </>
              )
            )}
            <div className="mt-5">
              <p className="mb-2 text-sm font-medium">Status</p>
              {restricted ? (
                <ToneBadge>{humanize(l.status)}</ToneBadge>
              ) : (
                <CapsuleTabs
                  label="Lead status"
                  value={l.status}
                  onChange={(s) => s !== l.status && update.mutate({ status: s })}
                  options={LEAD_STATUSES.map((s) => ({ value: s, label: humanize(s) }))}
                />
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
            <div className="space-y-6">
              <GlassPanel title="Details">
                <div className="divide-y divide-border">
                  <Row label="Email">{l.email || "Not given"}</Row>
                  <Row label="Phone">{l.phone || "Not given"}</Row>
                  <Row label="Score">{l.score}</Row>
                  {(deals.data?.data ?? []).map((d) => (
                    <Row key={d.id} label="Deal">
                      <Link href={`/${orgSlug}/crm/deals?deal=${d.id}`} className="text-primary hover:underline">
                        {d.title}
                      </Link>
                    </Row>
                  ))}
                  {l.interest && <Row label="Interested in">{l.interest}</Row>}
                  {(l.utm_source || l.utm_medium || l.utm_campaign) && (
                    <Row label="Ad tracking">{[l.utm_source, l.utm_medium, l.utm_campaign].filter(Boolean).join(" / ")}</Row>
                  )}
                </div>
              </GlassPanel>
              {l.qualification_answers && Object.keys(l.qualification_answers).length > 0 && (
                <GlassPanel title="Their answers">
                  <div className="divide-y divide-border">
                    {Object.entries(l.qualification_answers).map(([k, v]) => (
                      <Row key={k} label={humanize(k)}>
                        {typeof v === "string" || typeof v === "number" ? String(v) : JSON.stringify(v)}
                      </Row>
                    ))}
                  </div>
                </GlassPanel>
              )}
              {!restricted && <CustomFieldsPanel entity="lead" id={id} />}
            </div>
            {!restricted && <ActivityTimeline entity="lead" id={id} />}
          </div>
        </>
      )}

      {confirmDelete && l && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirmDelete(false)}
          title={`Delete ${leadName(l)} for good?`}
          description="The lead, its meetings (and their Google Calendar events), activities, tasks, chats and follow-ups are removed. A guest with a meeting still on gets Google's cancellation email. A linked contact and deals are kept. This cannot be undone."
          confirmLabel="Delete for good"
          pending={purge.isPending}
          onConfirm={() => purge.mutate()}
        />
      )}
    </div>
  );
}
