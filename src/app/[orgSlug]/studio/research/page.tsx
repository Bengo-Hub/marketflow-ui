"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Compass, ExternalLink, Sparkles } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, GlassPanel, PageHeader, ToneBadge } from "@/components/ui-kit";
import { apiError, marketingOsApi, type ResearchCompetitor, type ResearchWinner } from "@/lib/api/marketing-os";
import { isRelevant, quotaLine, tagLabels, tagsForBrief } from "@/lib/research-tags";

/** Drafts describe a winner by its shape and tags only, so no competitor's words reach a new ad. */
function winnerDraft(w: ResearchWinner) {
  const tags = tagsForBrief(w.tags);
  const shape = tags ? ` It ${tags}.` : "";
  return `Write a short video ad for my business. A ${w.format.toLowerCase()} ad that ran ${w.total_days_shown} days is working in my market.${shape} Keep that kind of structure, change the angle for my customers, and answer one complaint from my list. Use only true facts from my brand context.`;
}

function complaintDraft(complaint: string) {
  return `Write a short video ad that answers this complaint customers have in my market: "${complaint}". Promise only what my brand context says is true.`;
}

function referenceDraft(notes: string) {
  return `Write a short video ad for my business. I saw an ad that works. My notes on it: ${notes}. Keep that kind of structure, change the angle for my customers, and use only true facts from my brand context.`;
}

function UseInAd({ orgSlug, brief }: { orgSlug: string; brief: string }) {
  return (
    <Link href={`/${orgSlug}/team?brief=${encodeURIComponent(brief)}`} className={buttonVariants({ variant: "ghost", size: "sm", className: "shrink-0" })}>
      <Sparkles /> Use in a new ad
    </Link>
  );
}

/** The website searched for a competitor, which the owner can confirm or correct. */
function CompetitorWebsite({ competitor, orgSlug }: { competitor: ResearchCompetitor; orgSlug: string }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(competitor.domain ?? "");
  const save = useMutation({
    mutationFn: (domain: string) => marketingOsApi.setCompetitorDomain(competitor.query, domain),
    onSuccess: (r) => {
      toast.success(r.domain ? `Next week's scan searches ${r.domain}` : "The name will be looked up again");
      setEditing(false);
      void qc.invalidateQueries({ queryKey: ["market-research", orgSlug] });
    },
    onError: (e) => toast.error(apiError(e, "Could not save the website")),
  });
  if (editing) {
    return (
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(value.trim());
        }}
      >
        <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="example.com" className="h-8 max-w-xs" aria-label={`Website of ${competitor.query}`} />
        <Button type="submit" size="sm" disabled={save.isPending}>
          Save
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      {competitor.domain ? (
        <span>
          Searched as <span className="font-medium text-foreground">{competitor.domain}</span>
          {competitor.domain_set ? " (you set this)" : " (found automatically)"}
          {competitor.region === "anywhere" ? ", ads found outside Kenya" : ""}
        </span>
      ) : (
        <span>Searched by name</span>
      )}
      <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => setEditing(true)}>
        {competitor.domain ? "Change website" : "Add website"}
      </Button>
    </div>
  );
}

/**
 * Find, Flip, Fix in one place: what already sells in this market and what customers complain
 * about. Opening a draft costs nothing; the Marketing Manager quotes anything that does.
 */
export default function ResearchPage() {
  const params = useParams();
  const orgSlug = params?.orgSlug as string;
  const researchQ = useQuery({ queryKey: ["market-research", orgSlug], queryFn: marketingOsApi.research });
  const settingsQ = useQuery({ queryKey: ["os-settings", orgSlug], queryFn: marketingOsApi.settings });

  const contextHref = `/${orgSlug}/settings/marketing-context`;
  const failed = researchQ.error ?? settingsQ.error;
  if (failed) {
    return (
      <ErrorState
        message={apiError(failed, "Could not load your market research")}
        onRetry={() => {
          void researchQ.refetch();
          void settingsQ.refetch();
        }}
      />
    );
  }

  const loading = researchQ.isLoading || settingsQ.isLoading;
  const scanned = researchQ.data?.competitors ?? [];
  const tracked = settingsQ.data?.competitors ?? [];
  const references = settingsQ.data?.reference_ads ?? [];
  const complaints = settingsQ.data?.customer_complaints ?? [];
  const waiting = tracked.filter((q) => !scanned.some((c) => c.query.toLowerCase() === q.toLowerCase()));
  const summary = researchQ.data?.summary ?? "";
  const quota = quotaLine(researchQ.data?.quota);

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Compass />}
        title="Market research"
        description="What already sells in your market and what customers complain about. Your team uses this when it writes your ads."
        actions={
          <Link href={contextHref} className={buttonVariants({ variant: "outline" })}>
            Edit your lists
          </Link>
        }
      />

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
      ) : (
        <>
          <GlassPanel title="Competitor ads" description="Each week we look for the ads your competitors have run longest. An ad that runs for months is usually paying for itself.">
            {scanned.length === 0 && waiting.length === 0 ? (
              <EmptyState
                icon={<Compass />}
                title="No competitors yet"
                description="Add up to 10 competitors and the weekly scan looks for their longest running ads."
                action={
                  <Link href={contextHref} className={buttonVariants()}>
                    Add competitors
                  </Link>
                }
              />
            ) : (
              <div className="space-y-5">
                {summary && (
                  <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
                    <span className="font-medium">What the winners have in common: </span>
                    {summary}
                  </p>
                )}
                {scanned.map((c) => (
                  <section key={c.query} className="space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold">{c.query}</h3>
                      {c.read_at && <p className="text-xs text-muted-foreground">Read {new Date(c.read_at).toLocaleDateString()}</p>}
                    </div>
                    <CompetitorWebsite competitor={c} orgSlug={orgSlug} />
                    {c.error && <p className="text-sm text-destructive">This week&apos;s search failed: {c.error}</p>}
                    {c.pending && <p className="text-sm text-muted-foreground">Not searched yet. It runs with next week&apos;s scan.</p>}
                    {c.winners.length === 0 ? (
                      !c.error && !c.pending && (
                        <p className="text-sm text-muted-foreground">No ads found{c.domain ? ` for ${c.domain}` : " for this name"}. Check the website above, or enter their Google advertiser id in your lists.</p>
                      )
                    ) : (
                      <ul className="divide-y divide-border">
                        {c.winners.map((w, i) => (
                          <li key={`${w.advertiser}-${i}`} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                              <span className="font-medium">{w.advertiser}</span>
                              <ToneBadge>{w.format}</ToneBadge>
                              <span className="text-muted-foreground">{w.total_days_shown} days</span>
                              {w.still_running && <ToneBadge tone="success">Still running</ToneBadge>}
                              {tagLabels(w.tags).map((label) => (
                                <ToneBadge key={label} tone="info">
                                  {label}
                                </ToneBadge>
                              ))}
                              {isRelevant(w.tags) && <ToneBadge tone="primary">Close to your business</ToneBadge>}
                              {w.link && (
                                <a href={w.link} target="_blank" rel="noopener noreferrer" aria-label={`See this ${w.advertiser} ad`} className="text-muted-foreground hover:text-primary">
                                  <ExternalLink className="size-4" />
                                </a>
                              )}
                            </div>
                            <UseInAd orgSlug={orgSlug} brief={winnerDraft(w)} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
                {waiting.length > 0 && <p className="text-sm text-muted-foreground">Waiting for the next weekly scan: {waiting.join(", ")}.</p>}
              </div>
            )}
            {quota && <p className="mt-4 text-xs text-muted-foreground">{quota}</p>}
          </GlassPanel>

          <GlassPanel title="Ads you saved" description="Ads you saw working, with your notes on why.">
            {references.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing saved yet. Paste ads you saw working on your{" "}
                <Link href={contextHref} className="underline underline-offset-2">
                  brand context
                </Link>{" "}
                page.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {references.map((r) => (
                  <li key={r.url} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 text-sm">
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="block truncate font-medium hover:text-primary">
                        {r.url}
                      </a>
                      {r.notes && <p className="text-muted-foreground">{r.notes}</p>}
                    </div>
                    {r.notes && <UseInAd orgSlug={orgSlug} brief={referenceDraft(r.notes)} />}
                  </li>
                ))}
              </ul>
            )}
          </GlassPanel>

          <GlassPanel title="What customers complain about" description="Your ads answer these only with things that are true of your business.">
            {complaints.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing listed yet. Search public reviews or add your own on your{" "}
                <Link href={contextHref} className="underline underline-offset-2">
                  brand context
                </Link>{" "}
                page.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {complaints.map((c) => (
                  <li key={c} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="min-w-0 text-sm">{c}</p>
                    <UseInAd orgSlug={orgSlug} brief={complaintDraft(c)} />
                  </li>
                ))}
              </ul>
            )}
          </GlassPanel>
        </>
      )}
    </div>
  );
}
