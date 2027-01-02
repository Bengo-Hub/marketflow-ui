"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Play, Plus, Repeat, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState, ErrorState, Field, GlassPanel, PageHeader, ToneBadge, type Tone } from "@/components/ui-kit";
import { AdminNotice } from "@/components/layout/admin-only";
import { BuyCreditsBadge } from "@/components/billing/buy-credits-badge";
import { useAdminLocked } from "@/hooks/use-access";
import { useCanApprove, useOfferingSearch, useOfferingsNamed } from "@/hooks/use-creative";
import { useBestTimes, usePublishAccounts } from "@/hooks/use-publishing";
import { PLATFORM_LABEL, cadenceLabel, type BestTimes, type Platform } from "@/lib/api/publishing";
import { useAdAccounts } from "@/hooks/use-ads";
import { useTenantCurrency } from "@/hooks/use-tenant-profile";
import { MoneyInput } from "@bengo-hub/shared-ui-lib/payments";
import { formatBudget } from "@/lib/money";
import {
  autopilotApi,
  autopilotPlanRefusal,
  clampStopDays,
  MAX_PERIOD_DAYS,
  paidBudgetProblems,
  creditCeilingProblem,
  CREDIT_CEILING_MAX,
  CREDIT_CEILING_MIN,
  STOP_CPL_DEFAULT_DAYS,
  STOP_CPL_MAX_DAYS,
  WEEKDAYS,
  type AutopilotAgent,
  type AutopilotConfig,
  type AutopilotPlan,
  type AutopilotPlanRefusal,
  type AutopilotPost,
} from "@/lib/api/autopilot";
import type { Offering } from "@/lib/api/creative";
import { apiErrorMessage } from "@/lib/api/errors";
import { AD_GOALS } from "@/lib/ads/goals";
import { canCreateAgents, canSwitchOn, planSummary, refusalText, showUpgrade, upgradeHref } from "@/lib/studio/autopilot-plan";
import {
  canOfferVetoWindow,
  canSaveVetoWindow,
  cancellableJobs,
  clampVetoHours,
  countdown,
  isCancellable,
  needsTermsAcceptance,
  openPosts,
  postStateLabel,
  termsPageUrl,
  type ApprovalMode,
} from "@/lib/studio/veto-window";
import { ACCOUNTS_URL } from "@/lib/urls";
import { RULE_TRIGGERS, ruleTriggers } from "@/lib/autopilot-triggers";
import { HoldCategoriesEditor } from "@/components/studio/hold-categories-editor";
import { useTodayPrompts } from "@/components/marketing-os/today-prompts";
import { defaultPicks, ideaOfferingName, offeringPickKey, pickList, recommendedOfferings } from "@/lib/studio/autopilot-picks";
import { AutopilotActivity } from "@/components/studio/autopilot-activity";
import { PostingPlanCard } from "@/components/studio/posting-plan-card";
import { draftHref } from "@/lib/studio/autopilot-dashboard";

const KEY = ["autopilot-agents"];
const when = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short" });
const inputClass = "min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";
/** A number input's value: empty or unreadable is 0, which the checks then refuse. */
const num = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? 0 : Number(v));

/** The brief keeps a snapshot of the offering; the catalogue stays its owner. */
function snapshot(o: Offering): Record<string, unknown> {
  const { source, source_id, type, name, sku, description, price, photo_urls } = o;
  return Object.fromEntries(Object.entries({ source, source_id, type, name, sku, description, price, photo_urls }).filter(([, v]) => v !== undefined && v !== ""));
}

const PLAN_KEY = [...KEY, "plan"];

/**
 * Shows a refused plan check (owner 2026-11-14: 403 not in the plan, 402 over the agent limit, 503
 * plan unknown) with an Upgrade action, or the API's message for any other error.
 */
function usePlanErrorToast() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const router = useRouter();
  return (e: unknown, fallback: string) => {
    const r = autopilotPlanRefusal(e);
    if (!r) {
      toast.error(apiErrorMessage(e, fallback));
      return;
    }
    toast.error(refusalText(r), r.code === "plan_unavailable" ? undefined : { action: { label: "Upgrade", onClick: () => router.push(upgradeHref(orgSlug, r.upgradePath)) } });
  };
}

/** The plan's Autopilot allowance: agents on against the limit, with an upgrade link when needed. */
function PlanBanner({ plan }: { plan: AutopilotPlan | undefined }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const text = planSummary(plan);
  if (!text) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
      <p className="text-muted-foreground">{text}</p>
      {showUpgrade(plan) && (
        <Link href={upgradeHref(orgSlug, plan?.upgrade_path)} className={buttonVariants({ size: "sm" })}>
          Upgrade your plan
        </Link>
      )}
    </div>
  );
}

export default function AutopilotPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const qc = useQueryClient();
  const agents = useQuery({ queryKey: KEY, queryFn: autopilotApi.list });
  const templates = useQuery({ queryKey: ["agent-templates"], queryFn: autopilotApi.templates, retry: false });
  // The plan's allowance; an error leaves the page usable and the API still checks every change.
  const plan = useQuery({ queryKey: PLAN_KEY, queryFn: autopilotApi.plan, retry: false });
  const planToast = usePlanErrorToast();
  const refresh = () => void qc.invalidateQueries({ queryKey: KEY });
  const create = useMutation({
    mutationFn: () => autopilotApi.create("Weekly ads"),
    onSuccess: (a) => {
      // The agent is an autopilot once its settings are saved, so it opens straight away.
      setDraft(a);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not create the agent")),
  });
  const hire = useMutation({
    mutationFn: autopilotApi.hire,
    onSuccess: (a) => {
      toast.success("Hired. Check its settings, then switch it on.");
      setDraft(a);
      refresh();
    },
    onError: (e) => planToast(e, "Could not hire the template"),
  });
  const [draft, setDraft] = useState<AutopilotAgent | null>(null);
  const list = agents.data ?? [];
  // Creating, hiring and switching Autopilot agents is an admin's (owner 2026-11-25).
  const locked = useAdminLocked();
  const mayCreate = !locked && canCreateAgents(plan.data);

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Repeat />}
        title="Ad autopilot"
        description="An agent drafts ads for your products on a schedule. By default nothing is posted until you approve it in the Studio. On plans that include it, an agent can post after a veto window you can cancel. Paid boosts always wait for you."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/${orgSlug}/studio`} className={buttonVariants({ variant: "outline" })}>
              Back to Studio
            </Link>
            <Button disabled={create.isPending || !mayCreate} onClick={() => create.mutate()}>
              <Plus /> New agent
            </Button>
          </div>
        }
      />

      {locked && <AdminNotice text="You can view the agents. Only a MarketFlow admin can create, hire or switch them." />}
      <PlanBanner plan={plan.data} />

      {draft && <Settings key={draft.id} agent={draft} onDone={() => { setDraft(null); refresh(); }} />}

      <ScheduledPosts />

      <PostingPlanCard />

      {agents.isError ? (
        <ErrorState message={apiErrorMessage(agents.error, "Could not load your agents.")} onRetry={() => void agents.refetch()} />
      ) : agents.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : list.length === 0 && !draft ? (
        <EmptyState icon={<Repeat />} title="No ad agents yet" description="Create one, or hire a ready-made agent below." />
      ) : (
        <div className="space-y-3">
          {list.map((a) => (
            <AgentCard key={a.id} agent={a} plan={plan.data} onEdit={() => setDraft(a)} onChange={refresh} />
          ))}
        </div>
      )}

      {(templates.data?.length ?? 0) > 0 && (
        <GlassPanel title="Ready-made agents">
          <div className="grid gap-3 sm:grid-cols-2">
            {templates.data?.map((t) => (
              <div key={t.id} className="flex flex-col gap-2 rounded-lg border border-border p-3">
                <p className="text-sm font-medium">{t.name}</p>
                <p className="flex-1 text-sm text-muted-foreground">{t.description}</p>
                <Button size="sm" variant="outline" disabled={locked || hire.isPending || (t.kind === "ad_autopilot" && !mayCreate)} onClick={() => hire.mutate(t.id)}>
                  Hire
                </Button>
              </div>
            ))}
          </div>
        </GlassPanel>
      )}
    </div>
  );
}

const postTone: Record<string, Tone> = { scheduled: "warning", active: "info", held: "primary", vetoed: "neutral", released: "success", failed: "danger" };

/** The clock for the countdowns, ticking each half minute. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/**
 * Posts the agents make in veto-window mode: what is being made, what is scheduled and when, with
 * a Cancel button while the window is open. A cancel stops the post; the video stays in the Studio.
 */
function ScheduledPosts() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const qc = useQueryClient();
  const now = useNow();
  // Owner 2026-11-14: the approving roles cancel (and the emailed link); members see the countdown only.
  const canCancel = useCanApprove();
  const posts = useQuery({ queryKey: [...KEY, "posts"], queryFn: () => autopilotApi.posts(), refetchInterval: 60_000 });
  const veto = useMutation({
    mutationFn: (p: AutopilotPost) => autopilotApi.veto(p.version_id),
    onSuccess: (r) => {
      toast.success(r.message || "Cancelled. Nothing will be posted.");
      void qc.invalidateQueries({ queryKey: [...KEY, "posts"] });
    },
    onError: (e) => {
      toast.error(apiErrorMessage(e, "Could not cancel the post"));
      void qc.invalidateQueries({ queryKey: [...KEY, "posts"] });
    },
  });
  // Owner 2026-11-14: one account's post can be cancelled on its own; the others still go out.
  const vetoJob = useMutation({
    mutationFn: ({ versionId, jobId }: { versionId: string; jobId: string }) => autopilotApi.vetoJob(versionId, jobId),
    onSuccess: (r) => {
      toast.success(r.message || "Cancelled on this account.");
      void qc.invalidateQueries({ queryKey: [...KEY, "posts"] });
    },
    onError: (e) => {
      toast.error(apiErrorMessage(e, "Could not cancel the post on this account"));
      void qc.invalidateQueries({ queryKey: [...KEY, "posts"] });
    },
  });
  const accounts = usePublishAccounts(!!canCancel);
  const accountName = (id?: string) => accounts.data?.find((a) => a.id === id)?.display_name;
  const open = openPosts(posts.data ?? []);
  if (posts.isError || open.length === 0) return null;
  return (
    <GlassPanel title="Posts the agents will make">
      <ul className="space-y-3">
        {open.map((p) => {
          const left = countdown(p.publish_at, now);
          const places = [...new Set((p.jobs ?? []).map((j) => j.platform))].join(", ");
          return (
            <li key={p.version_id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border p-3">
              <div className="min-w-0 space-y-1 text-sm">
                <p className="font-medium">
                  {p.offering}
                  {p.agent_name && <span className="font-normal text-muted-foreground"> by {p.agent_name}</span>}
                </p>
                {p.state === "scheduled" && p.publish_at && (
                  <p className="text-muted-foreground">
                    Posts to {places || "your accounts"} on {when.format(new Date(p.publish_at))}
                    {left && <span className="font-medium text-foreground"> ({left === "due now" ? "due now" : `in ${left}`})</span>}
                  </p>
                )}
                {p.state === "active" && <p className="text-muted-foreground">The agent is making the video. You get an email before anything is posted.</p>}
                {p.state === "held" && p.reason && <p className="text-muted-foreground">It waits for you because {p.reason}.</p>}
                {p.caption && <p className="line-clamp-2 text-xs text-muted-foreground">{p.caption}</p>}
                {canCancel && cancellableJobs(p, now).length > 0 && (
                  <ul className="flex flex-wrap gap-2 pt-1" aria-label="Cancel on one account">
                    {cancellableJobs(p, now).map((j) => {
                      const name = accountName(j.connected_account_id);
                      const label = name ? `${j.platform} (${name})` : j.platform;
                      return (
                        <li key={j.id}>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={vetoJob.isPending || veto.isPending}
                            onClick={() => vetoJob.mutate({ versionId: p.version_id, jobId: j.id })}
                            aria-label={`Cancel the post on ${label} only`}
                          >
                            <Ban /> Not on {label}
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ToneBadge tone={postTone[p.state] ?? "neutral"}>{postStateLabel(p.state)}</ToneBadge>
                <Link href={draftHref(orgSlug, p)} className={buttonVariants({ size: "sm", variant: "ghost" })}>
                  Open
                </Link>
                {canCancel && isCancellable(p, now) && (
                  <Button size="sm" variant="outline" disabled={veto.isPending} onClick={() => veto.mutate(p)}>
                    <Ban /> Cancel this post
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </GlassPanel>
  );
}

/** What the next run would make and what a month can cost. It makes and charges nothing. */
function DryRunPreview({ agentId }: { agentId: string }) {
  const preview = useQuery({ queryKey: [...KEY, agentId, "dry-run"], queryFn: () => autopilotApi.dryRun(agentId), staleTime: 60_000 });
  if (preview.isLoading) return <p className="text-sm text-muted-foreground">Working out the next run.</p>;
  if (preview.isError) return <ErrorState message={apiErrorMessage(preview.error, "Could not preview this agent.")} onRetry={() => void preview.refetch()} />;
  const d = preview.data;
  if (!d) return null;
  return (
    <div className="space-y-1 rounded-lg border border-border p-3 text-sm">
      <p>
        Next draft: <span className="font-medium">{d.offering}</span>, in {d.language === "sw" ? "Swahili" : "English"}.
      </p>
      {d.credits_known ? (
        <>
          <p className="text-muted-foreground">
            Each draft costs {d.script_credits} credit{d.script_credits === 1 ? "" : "s"}. Rendering one into a video costs about {d.render_credits} more, and only when you choose to.
          </p>
          <p className="text-muted-foreground">
            In a month of up to {d.runs_per_month} runs: {d.monthly_draft_credits} credits for drafts, or {d.monthly_full_credits} if you render them all. Your ceiling of {d.credit_ceiling} covers {d.drafts_within_ceiling} draft{d.drafts_within_ceiling === 1 ? "" : "s"}, or {d.ads_within_ceiling} rendered ad{d.ads_within_ceiling === 1 ? "" : "s"}.
          </p>
          {d.balance >= 0 && <p className="text-muted-foreground">Your balance is {d.balance} credits.</p>}
        </>
      ) : (
        <p className="text-muted-foreground">Credit prices are not available right now. Your ceiling of {d.credit_ceiling} credits a month still applies.</p>
      )}
    </div>
  );
}

function AgentCard({ agent: a, plan, onEdit, onChange }: { agent: AutopilotAgent; plan: AutopilotPlan | undefined; onEdit: () => void; onChange: () => void }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const cfg = a.metadata?.autopilot;
  // Paid budgets are in the ad account's currency; the tenant's currency until it is known.
  const tenantCurrency = useTenantCurrency();
  const cardAds = useAdAccounts(!!cfg?.paid);
  const cardCurrency =
    cardAds.data?.find((x) => (cfg?.connected_account_ids ?? []).includes(x.connected_account_id))?.currency || tenantCurrency;
  const offerings = a.metadata?.autopilot_offerings ?? [];
  const latest = useQuery({ queryKey: [...KEY, a.id, "latest-run"], queryFn: () => autopilotApi.latestRun(a.id), enabled: !!cfg });
  const versions = a.metadata?.versions ?? [];
  const planToast = usePlanErrorToast();
  // Autopilot settings are an admin's.
  const locked = useAdminLocked();
  const setActive = useMutation({
    mutationFn: (on: boolean) => autopilotApi.setActive(a.id, on),
    onSuccess: (_d, on) => {
      toast.success(on ? "Agent switched on" : "Agent switched off");
      onChange();
    },
    onError: (e) => {
      planToast(e, "Could not change the agent");
      onChange();
    },
  });
  // A switched-off agent cannot go on past the plan's limit; one that is on can always go off.
  const blockedOn = !a.is_active && !canSwitchOn(plan);
  const run = useMutation({
    mutationFn: () => autopilotApi.runNow(a.id),
    onSuccess: () => toast.success("Drafting now. You will get an email when it is ready."),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not start the agent")),
  });
  const rollback = useMutation({
    mutationFn: (v: number) => autopilotApi.rollback(a.id, v),
    onSuccess: () => {
      toast.success("Earlier settings restored");
      onChange();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not restore the settings")),
  });
  const [previewing, setPreviewing] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const previous = versions.slice(0, -1).slice(-3).reverse();
  return (
    <GlassPanel>
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium">{a.name}</p>
            {cfg && (
              <p className="mt-1 text-sm text-muted-foreground">
                {cfg.cadence === "weekly" ? `Every ${WEEKDAYS[cfg.weekday]}` : "Every day"} at {cfg.time}, {offerings.length} product{offerings.length === 1 ? "" : "s"}, up to {cfg.monthly_credit_ceiling} credits a month
              </p>
            )}
            {cfg?.paid && (
              <p className="mt-1 text-xs text-muted-foreground">
                Paid ads: {formatBudget(cfg.per_ad_budget, cardCurrency)} per ad over {cfg.period_days} day{cfg.period_days === 1 ? "" : "s"}, at most {formatBudget(cfg.monthly_ad_ceiling, cardCurrency)} a month on your ad account.
              </p>
            )}
            {cfg?.end_date && <p className="mt-1 text-xs text-muted-foreground">Last day: {cfg.end_date}</p>}
            {cfg && (
              <p className="mt-1 text-xs text-muted-foreground">
                {cfg.approval_mode === "auto_publish"
                  ? `Posts a finished video ${cfg.veto_hours ?? 4} hours after your heads-up email, unless you cancel it.`
                  : "Waits for your approval of each ad."}
              </p>
            )}
            {a.last_run_at && <p className="mt-1 text-xs text-muted-foreground">Last run {when.format(new Date(a.last_run_at))}</p>}
            {latest.data?.status === "skipped" && (
              <p className="mt-1 text-xs text-muted-foreground">
                The last draft was skipped.{" "}
                {latest.data.trace?.skip === "credits" ? (
                  <BuyCreditsBadge inline message="Your AI credits ran out. Buy AI credits and it runs again on its next schedule." />
                ) : latest.data?.trace?.skip === "ad_ceiling" ? (
                  "Its ads reached this month's ad ceiling. It makes paid ads again next month, or sooner if you raise the ceiling in Settings."
                ) : latest.data?.trace?.skip === "ad_funds" ? (
                  "Your ad account could not pay for the next ad. Add funds on Meta and it runs again on its next schedule."
                ) : latest.data?.trace?.skip === "ended" ? (
                  "Its last day has passed. Set a later last day in Settings to carry on."
                ) : (
                  "It runs again on its next schedule."
                )}
              </p>
            )}
          </div>
          <Switch checked={a.is_active} disabled={locked || setActive.isPending || !cfg || blockedOn} onCheckedChange={(v: boolean) => setActive.mutate(v)} aria-label={`Switch ${a.name} on or off`} />
        </div>
        {cfg && blockedOn && plan && (
          <p className="text-xs text-muted-foreground">
            {plan.included
              ? `Your plan allows ${plan.limit} agent${plan.limit === 1 ? "" : "s"} on at once. Switch another off, or `
              : "Autopilot agents are not in your plan. "}
            <Link href={upgradeHref(orgSlug, plan.upgrade_path)} className="font-medium text-primary hover:underline">
              {plan.included ? "upgrade for more" : "Upgrade to MarketFlow Lite or higher"}
            </Link>
            .
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={run.isPending || !cfg} onClick={() => run.mutate()}>
            <Play /> Draft one now
          </Button>
          {!cfg && <span className="text-xs text-muted-foreground">Open Settings to choose products first.</span>}
          <Button size="sm" variant="ghost" onClick={onEdit}>
            Settings
          </Button>
          {cfg && (
            <Button size="sm" variant="ghost" aria-expanded={previewing} onClick={() => setPreviewing((v) => !v)}>
              {previewing ? "Hide preview" : "Preview next run"}
            </Button>
          )}
          {cfg && (
            <Button size="sm" variant="ghost" aria-expanded={showActivity} onClick={() => setShowActivity((v) => !v)}>
              {showActivity ? "Hide activity" : "Activity"}
            </Button>
          )}
          {a.is_active && <ToneBadge tone="success">On</ToneBadge>}
        </div>
        {previewing && <DryRunPreview agentId={a.id} />}
        {showActivity && <AutopilotActivity agentId={a.id} orgSlug={orgSlug} currency={cardCurrency} />}
        {previous.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Earlier settings:</span>
            {previous.map((v) => (
              <Button key={v.version} size="sm" variant="ghost" disabled={locked || rollback.isPending} onClick={() => rollback.mutate(v.version)}>
                <RotateCcw /> {when.format(new Date(v.saved_at))}
              </Button>
            ))}
          </div>
        )}
      </div>
    </GlassPanel>
  );
}

function Settings({ agent, onDone }: { agent: AutopilotAgent; onDone: () => void }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    panelRef.current?.focus({ preventScroll: true });
  }, [agent.id]);
  const cfg = agent.metadata?.autopilot;
  const catalogue = useOfferingSearch("");
  // Search beyond the first page of the catalogue (owner, 2026-12-05): any product or service can
  // be added next to the recommended ones.
  const [productQuery, setProductQuery] = useState("");
  const found = useOfferingSearch(productQuery.trim().length >= 2 ? productQuery.trim() : null);
  const ideas = useTodayPrompts();
  // Today's ideas may name products past the catalogue's first page: each is looked up by name.
  const ideaNames = [...new Set((ideas.data?.items ?? []).map(ideaOfferingName).filter(Boolean))];
  const named = useOfferingsNamed(ideaNames);
  const pool = [...(catalogue.data ?? []), ...named];
  const recommended = recommendedOfferings(ideas.data?.items, pool);
  const productList = pickList(pool, found.data ?? [], recommended);
  const accounts = usePublishAccounts();
  const [picked, setPicked] = useState<Array<Record<string, unknown>>>(agent.metadata?.autopilot_offerings ?? []);
  // A new autopilot starts with the market-research picks (recommended items with a photo), once,
  // and only while the owner has not chosen anything; every pick stays the owner's to change.
  const [seeded, setSeeded] = useState((agent.metadata?.autopilot_offerings ?? []).length > 0);
  const firstPicks = defaultPicks(productList, recommended);
  if (!seeded && picked.length === 0 && firstPicks.length > 0) {
    setSeeded(true);
    setPicked(firstPicks.map(snapshot));
  }
  const [cadence, setCadence] = useState<"daily" | "weekly">(cfg?.cadence ?? "weekly");
  const [weekday, setWeekday] = useState(cfg?.weekday ?? 1);
  const [time, setTime] = useState(cfg?.time ?? "09:00");
  // New agents follow the posting plan; agents saved before it keep posting as they did.
  const [followCadence, setFollowCadence] = useState(cfg ? cfg.follow_cadence === true : true);
  const [useToday, setUseToday] = useState(cfg?.use_today_suggestions === true);
  const postingPlan = useBestTimes();
  const [objective, setObjective] = useState<AutopilotConfig["objective"]>(cfg?.objective ?? "leads");
  const [credits, setCredits] = useState(cfg?.monthly_credit_ceiling ?? 100);
  const [triggers, setTriggers] = useState(() => ruleTriggers(cfg));
  // The CPL stop (Sprint 20): 0 is off.
  const [stopCPL, setStopCPL] = useState(cfg?.stop_cpl ?? 0);
  const [stopDays, setStopDays] = useState(cfg?.stop_cpl_days ?? STOP_CPL_DEFAULT_DAYS);
  const [acctIDs, setAcctIDs] = useState<string[]>(cfg?.connected_account_ids ?? []);
  // Paid ads (Sprint 20). Budgets are whole amounts in the ad account's currency.
  const [paid, setPaid] = useState(cfg?.paid ?? false);
  const [perAd, setPerAd] = useState(cfg?.per_ad_budget ?? 0);
  const [periodDays, setPeriodDays] = useState(cfg?.period_days ?? 7);
  const [adCeiling, setAdCeiling] = useState(cfg?.monthly_ad_ceiling ?? 0);
  const [endDate, setEndDate] = useState(cfg?.end_date ?? "");
  // The Meta ad account a paid run checks lives among connected_account_ids; organic posting skips it.
  const adAccounts = useAdAccounts(paid);
  const adIDs = new Set((adAccounts.data ?? []).map((a) => a.connected_account_id));
  const [adChoice, setAdChoice] = useState<string | null>(null);
  const adAcct = adChoice ?? (adAccounts.data ?? []).find((a) => acctIDs.includes(a.connected_account_id))?.connected_account_id ?? "";
  const chosenAd = adAccounts.data?.find((a) => a.connected_account_id === adAcct);
  // Budgets and the CPL stop are in the paying ad account's currency (the API compares them
  // there); the tenant's currency until an account is chosen.
  const tenantCurrency = useTenantCurrency();
  const adCurrency = chosenAd?.currency || tenantCurrency;
  const postIDs = acctIDs.filter((id) => !adIDs.has(id));
  const creditProblem = creditCeilingProblem(credits);
  const budgetProblems = [
    ...(creditProblem ? [creditProblem] : []),
    ...paidBudgetProblems({ paid, per_ad_budget: perAd, period_days: periodDays, monthly_ad_ceiling: adCeiling, end_date: endDate }),
  ];
  const [mode, setMode] = useState<ApprovalMode>(cfg?.approval_mode ?? "approve_each");
  const [vetoHours, setVetoHours] = useState<number | null>(cfg?.veto_hours ?? null);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A plan refusal (not in the plan, over the limit) gets an upgrade link under the message.
  const [refusal, setRefusal] = useState<AutopilotPlanRefusal | null>(null);
  const list = accounts.data ?? [];
  const autoPublish = useQuery({ queryKey: [...KEY, "auto-publish"], queryFn: autopilotApi.autoPublish, retry: false });
  const veto = autoPublish.data;
  // The settings, the terms and the hold list are an admin's, as the API's role gate checks.
  const locked = useAdminLocked();
  const hours =clampVetoHours(vetoHours ?? veto?.default_veto_hours ?? 4, veto);
  const vetoBlocked = mode === "auto_publish" && !canSaveVetoWindow(veto, acceptTerms);

  const save = useMutation({
    mutationFn: async () => {
      // The terms are accepted first, so the save that follows is allowed.
      if (mode === "auto_publish" && acceptTerms && needsTermsAcceptance(veto)) {
        // The version shown is sent back, so a version published meanwhile is not accepted unread.
        await autopilotApi.setAutoPublish({ accept_terms: true, terms_version: veto?.terms_version });
      }
      const chosen = list.filter((a) => postIDs.includes(a.id));
      return autopilotApi.save(
        agent.id,
        {
          // Settings this form does not show (languages, video tiers, anything added later) are kept as saved.
          ...(cfg ?? {}),
          offering_ids: picked.map((o) => String(o.source_id)),
          objective,
          ...triggers,
          languages: cfg?.languages ?? ["en"],
          video_tiers: cfg?.video_tiers ?? ["template"],
          cadence,
          weekday,
          time,
          follow_cadence: followCadence,
          use_today_suggestions: useToday,
          platforms: [...new Set(chosen.map((a) => a.platform))],
          connected_account_ids: paid && adAcct ? [...postIDs, adAcct] : postIDs,
          paid,
          // Kept while paid is off, so switching it back on restores them; the API checks them only when paid.
          per_ad_budget: perAd,
          period_days: periodDays,
          monthly_ad_ceiling: adCeiling,
          // undefined drops the key, so clearing the date removes it.
          end_date: endDate || undefined,
          monthly_credit_ceiling: credits,
          approval_mode: mode,
          veto_hours: mode === "auto_publish" ? hours : undefined,
          stop_cpl: stopCPL > 0 ? stopCPL : 0,
          stop_cpl_days: stopCPL > 0 ? clampStopDays(stopDays) : undefined,
        },
        picked,
      );
    },
    onSuccess: () => {
      toast.success("Settings saved. Switch the agent on when you are ready.");
      onDone();
    },
    onError: (e) => {
      const r = autopilotPlanRefusal(e);
      setRefusal(r);
      setError(r ? refusalText(r) : apiErrorMessage(e, "Could not save the settings"));
      // A newer terms version may have been published (409 terms_changed): show it, to be read
      // and accepted again.
      if (acceptTerms) {
        setAcceptTerms(false);
        void autoPublish.refetch();
      }
    },
  });

  const togglePick = (o: Offering, on: boolean) =>
    setPicked((p) => (on ? [...p, snapshot(o)] : p.filter((x) => x.source_id !== o.source_id)));

  return (
    // The panel opens above the agent list: bring it into view, or a Settings click on an agent
    // further down looks like it did nothing (owner, 2026-12-05).
    <div ref={panelRef} tabIndex={-1} className="scroll-mt-24 outline-none">
    <GlassPanel title={`Settings for ${agent.name}`}>
      <div className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Products to advertise, in turn</legend>
          <p className="text-xs text-muted-foreground">
            Recommended ones come from your market research and today&apos;s ideas. Keep them, untick any, or search to add other products and services.
          </p>
          <Input
            type="search"
            value={productQuery}
            onChange={(e) => setProductQuery(e.target.value)}
            placeholder="Search your products and services to add more"
            aria-label="Search products and services"
          />
          {(catalogue.isLoading || found.isFetching) && <p className="text-sm text-muted-foreground">Loading your catalogue...</p>}
          {catalogue.isError && <p className="text-sm text-destructive">Your catalogue could not be loaded. Reload the page to try again.</p>}
          {productList.map((o) => {
            const hasPhoto = (o.photo_urls?.length ?? 0) > 0;
            const rec = recommended.get(offeringPickKey(o));
            return (
              <label key={offeringPickKey(o)} className="flex min-h-11 items-center gap-3 text-sm has-[:disabled]:opacity-60">
                <Checkbox
                  checked={picked.some((x) => x.source_id === o.source_id)}
                  disabled={!hasPhoto}
                  onCheckedChange={(on) => togglePick(o, on === true)}
                  aria-label={o.name}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex flex-wrap items-center gap-1.5">
                    {o.name}
                    {rec && <ToneBadge tone="success">Recommended</ToneBadge>}
                  </span>
                  {rec?.why && <span className="text-xs text-muted-foreground">{rec.why}</span>}
                </span>
                {!hasPhoto && <span className="text-xs text-muted-foreground">Add a photo first</span>}
              </label>
            );
          })}
          {productQuery.trim().length >= 2 && !found.isFetching && (found.data ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">Nothing in your catalogue matches that. Add it to your catalogue first, then pick it here.</p>
          )}
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="How often" htmlFor="ap-cadence">
            <select id="ap-cadence" className={inputClass} value={cadence} onChange={(e) => setCadence(e.target.value as "daily" | "weekly")}>
              <option value="weekly">Weekly</option>
              <option value="daily">Daily</option>
            </select>
          </Field>
          {cadence === "weekly" && (
            <Field label="Day" htmlFor="ap-day">
              <select id="ap-day" className={inputClass} value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
                {WEEKDAYS.map((d, i) => (
                  <option key={d} value={i}>{d}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Time" htmlFor="ap-time">
            <Input id="ap-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>

        <FollowCadence
          on={followCadence}
          onChange={setFollowCadence}
          platforms={[...new Set(list.filter((a) => postIDs.includes(a.id)).map((a) => a.platform))]}
          weekly={cadence === "weekly"}
          plan={postingPlan.data}
        />

        <label className="flex items-start gap-2 text-sm">
          <Checkbox className="mt-0.5" checked={useToday} onCheckedChange={(v) => setUseToday(v === true)} />
          <span>
            Use today&apos;s suggestions
            <span className="block text-xs text-muted-foreground">
              Each run drafts the day&apos;s &quot;Made for you today&quot; video idea about one of the products above, following its angle and hook. On a day with no idea for them, it takes the next product as usual.
            </span>
          </span>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Goal of the ads" htmlFor="ap-objective" hint={AD_GOALS.find((g) => g.value === objective)?.what}>
            <select id="ap-objective" className={inputClass} value={objective} onChange={(e) => setObjective(e.target.value as AutopilotConfig["objective"])}>
              {AD_GOALS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Most AI credits a month" htmlFor="ap-credits" required error={creditProblem} hint="The agent stops drafting for the month once it reaches this.">
            <Input id="ap-credits" type="number" min={CREDIT_CEILING_MIN} max={CREDIT_CEILING_MAX} step={1} value={credits || ""} aria-invalid={!!creditProblem} onChange={(e) => setCredits(num(e.target.value))} />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Pause boosts when a lead costs more than"
            htmlFor="ap-stop-cpl"
            hint="For boosts of this agent's videos. Leave at 0 for no limit. You get an email when a boost is paused."
          >
            <MoneyInput id="ap-stop-cpl" currency={adCurrency} min={0} value={stopCPL || null} placeholder="0" onChange={(v) => setStopCPL(Math.max(0, v ?? 0))} />
          </Field>
          {stopCPL > 0 && (
            <Field label="Judged over the last days" htmlFor="ap-stop-days" hint={`1 to ${STOP_CPL_MAX_DAYS} days, today included. A boost is judged once it has run that long.`}>
              <Input
                id="ap-stop-days"
                type="number"
                min={1}
                max={STOP_CPL_MAX_DAYS}
                value={stopDays}
                onChange={(e) => setStopDays(Number(e.target.value))}
                onBlur={() => setStopDays(clampStopDays(stopDays))}
              />
            </Field>
          )}
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Paid ads</legend>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <Checkbox checked={paid} onCheckedChange={(on) => setPaid(on === true)} aria-label="Make paid ads" />
            <span>
              Make paid ads
              <span className="block text-xs text-muted-foreground">
                Before each draft the agent checks your Meta ad account can pay for the ad and that this month&apos;s ad spend stays within your ceiling. The money goes from you to Meta, and each boost still waits for your approval.
              </span>
            </span>
          </label>
          {!paid && (
            <p className="text-sm text-muted-foreground">Turn on paid ads to set the budget per ad, the days each ad runs and the most ad spend a month.</p>
          )}
          {paid && (
            <div className="space-y-3 rounded-lg border border-primary/40 bg-primary/5 p-3">
              <p className="text-sm font-medium">Ad budget</p>
              <Field label="Meta ad account that pays" htmlFor="ap-ad-account">
                <select id="ap-ad-account" className={inputClass} value={adAcct} onChange={(e) => setAdChoice(e.target.value)} disabled={adAccounts.isLoading}>
                  <option value="">{adAccounts.isLoading ? "Loading..." : "Choose an ad account"}</option>
                  {(adAccounts.data ?? []).map((a) => (
                    <option key={a.connected_account_id} value={a.connected_account_id}>
                      {`${a.name}${a.currency ? ` (${a.currency})` : ""}${a.problem ? `: ${a.problem}` : ""}`}
                    </option>
                  ))}
                </select>
              </Field>
              {adAccounts.isSuccess && adAccounts.data.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No Meta ad account is connected. Connect one in <Link href={`/${orgSlug}/settings/integrations`} className="font-medium text-primary hover:underline">Connected accounts</Link>, or every paid run is skipped.
                </p>
              )}
              {adAccounts.isSuccess && adAccounts.data.length > 0 && !adAcct && (
                <p className="text-sm text-muted-foreground">Without an ad account every paid run is skipped and you get an email.</p>
              )}
              {adAccounts.isError && <p className="text-sm text-destructive">{apiErrorMessage(adAccounts.error, "Could not load your ad accounts")}</p>}
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Budget per ad" htmlFor="ap-per-ad" required error={paid && !(perAd > 0) ? "Enter the budget for each ad." : null} hint={chosenAd?.currency ? `In ${chosenAd.currency}, for the whole run of the ad.` : "In your ad account's currency, for the whole run of the ad."}>
                  <MoneyInput id="ap-per-ad" currency={adCurrency} wholeOnly min={1} value={perAd || null} onChange={(v) => setPerAd(v ?? 0)} />
                </Field>
                <Field label="Days each ad runs" htmlFor="ap-period" required error={paid && !(periodDays >= 1 && periodDays <= MAX_PERIOD_DAYS) ? `1 to ${MAX_PERIOD_DAYS} days.` : null} hint={`1 to ${MAX_PERIOD_DAYS} days.`}>
                  <Input id="ap-period" type="number" min={1} max={MAX_PERIOD_DAYS} step={1} value={periodDays || ""} onChange={(e) => setPeriodDays(num(e.target.value))} />
                </Field>
                <Field label="Most ad spend a month" htmlFor="ap-ad-ceiling" required error={paid && adCeiling > 0 && perAd > adCeiling ? "Below the budget per ad." : paid && !(adCeiling > 0) ? "Enter the monthly ceiling." : null} hint="Checked against what the agent's ads really spent this month.">
                  <MoneyInput id="ap-ad-ceiling" currency={adCurrency} wholeOnly min={1} value={adCeiling || null} onChange={(v) => setAdCeiling(v ?? 0)} />
                </Field>
              </div>
            </div>
          )}
        </fieldset>

        <Field label="Last day the agent runs" htmlFor="ap-end-date" hint="Optional. Leave it empty to keep running.">
          <Input id="ap-end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>

        {budgetProblems.length > 0 && (
          <ul role="alert" className="list-disc space-y-1 pl-5 text-sm text-destructive">
            {budgetProblems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}

        {RULE_TRIGGERS.map((t) => (
          <label key={t.key} className="flex min-h-11 items-center gap-3 text-sm">
            <Checkbox
              checked={triggers[t.key]}
              onCheckedChange={(on) => setTriggers((prev) => ({ ...prev, [t.key]: on === true }))}
              aria-label={t.label}
            />
            <span>
              {t.label}
              <span className="block text-xs text-muted-foreground">{t.help}</span>
            </span>
          </label>
        ))}

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Where approved ads will go</legend>
          {accounts.isSuccess && list.length === 0 && <p className="text-sm text-muted-foreground">No page or channel is connected yet.</p>}
          {list.map((a) => (
            <label key={a.id} className="flex min-h-11 items-center gap-3 text-sm">
              <Checkbox
                checked={acctIDs.includes(a.id)}
                onCheckedChange={(on) => setAcctIDs((p) => (on === true ? [...p, a.id] : p.filter((x) => x !== a.id)))}
                aria-label={a.display_name}
              />
              {a.display_name}
            </label>
          ))}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Before a video is posted</legend>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="radio" name="ap-mode" className="mt-1" checked={mode === "approve_each"} onChange={() => setMode("approve_each")} />
            <span>
              Wait for my approval of each ad
              <span className="block text-xs text-muted-foreground">Drafts wait in the Studio. Nothing is posted until you approve it.</span>
            </span>
          </label>
          <label className="flex min-h-11 items-start gap-3 text-sm has-[:disabled]:opacity-60">
            <input
              type="radio"
              name="ap-mode"
              className="mt-1"
              checked={mode === "auto_publish"}
              disabled={!canOfferVetoWindow(veto)}
              onChange={() => setMode("auto_publish")}
            />
            <span>
              Publish after a veto window
              <span className="block text-xs text-muted-foreground">
                {canOfferVetoWindow(veto)
                  ? "The agent finishes the video and emails you what it will post, where and when, with a link to cancel. It posts when the window ends unless you cancel. Paid boosts always wait for your approval."
                  : "Not included in your plan."}
              </span>
            </span>
          </label>
          {mode === "auto_publish" && veto && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <Field label="Veto window in hours" htmlFor="ap-veto" hint={`${veto.min_veto_hours} to ${veto.max_veto_hours} hours. The default is ${veto.default_veto_hours}.`}>
                <Input
                  id="ap-veto"
                  type="number"
                  min={veto.min_veto_hours}
                  max={veto.max_veto_hours}
                  value={vetoHours ?? veto.default_veto_hours}
                  onChange={(e) => setVetoHours(Number(e.target.value))}
                  onBlur={() => setVetoHours(hours)}
                />
              </Field>
              {needsTermsAcceptance(veto) && (
                <div className="space-y-2 text-sm">
                  <p className="font-medium">{veto.new_terms_pending ? "New Autopilot terms" : "Autopilot terms"}</p>
                  {veto.new_terms_pending && veto.terms_effective_at && (
                    <p className="text-muted-foreground">
                      These apply from {when.format(new Date(veto.terms_effective_at))}. Accept them before then, or posts waiting in a veto
                      window are cancelled and every video waits for your approval.
                    </p>
                  )}
                  <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                    {veto.terms.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                  <a
                    href={termsPageUrl(veto, ACCOUNTS_URL)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
                  >
                    Read the full Autopilot terms{veto.terms_document ? ` (version ${veto.terms_version})` : ""}
                  </a>
                  <label className="flex min-h-11 items-center gap-3">
                    <Checkbox checked={acceptTerms} onCheckedChange={(on) => setAcceptTerms(on === true)} aria-label="I accept the Autopilot terms" />
                    I accept the Autopilot terms
                  </label>
                </div>
              )}
              {veto.terms_unknown && (
                <div role="status" className="text-sm text-muted-foreground">
                  The Autopilot terms could not be checked just now. Videos wait for your approval until they can be, and
                  nothing already scheduled is cancelled. Try again in a few minutes.
                </div>
              )}
            </div>
          )}
        </fieldset>

        {mode === "auto_publish" && veto && (
          <HoldCategoriesEditor status={veto} canEdit={!locked} queryKey={[...KEY, "auto-publish"]} />
        )}

        {locked && <p className="text-sm text-muted-foreground">Only a MarketFlow admin can save these settings.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {refusal && refusal.code !== "plan_unavailable" && (
          <Link href={upgradeHref(orgSlug, refusal.upgradePath)} className={buttonVariants({ size: "sm", variant: "outline" })}>
            Upgrade your plan
          </Link>
        )}
        <div className="flex flex-wrap gap-2">
          <Button disabled={locked || save.isPending || picked.length === 0 || postIDs.length === 0 || budgetProblems.length > 0 || vetoBlocked} onClick={() => { setError(null); setRefusal(null); save.mutate(); }}>

            {save.isPending ? "Saving..." : "Save settings"}
          </Button>
          <Button variant="ghost" onClick={onDone}>Cancel</Button>
        </div>
      </div>
    </GlassPanel>
    </div>
  );
}

/** The "follow my posting plan" choice, with each chosen platform's cadence from that plan. */
function FollowCadence({
  on,
  onChange,
  platforms,
  weekly,
  plan,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  platforms: Platform[];
  weekly: boolean;
  plan?: BestTimes;
}) {
  const perWeek = (p: Platform) => {
    const c = plan?.platforms[p]?.cadence;
    return !c ? 0 : c.per === "week" ? c.count : Math.ceil((c.count * 7) / 30);
  };
  const tooFew = on && weekly && platforms.some((p) => perWeek(p) > 1);
  return (
    <div className="space-y-1">
      <label className="flex items-start gap-2 text-sm">
        <Checkbox className="mt-0.5" checked={on} onCheckedChange={(v) => onChange(v === true)} />
        <span>
          Follow my posting plan
          <span className="block text-xs text-muted-foreground">
            Drafts only while a platform still needs posts, and posts each one at its best time. Runs that are not needed cost nothing.
            {plan && platforms.length > 0 && <> Plan: {platforms.map((p) => `${PLATFORM_LABEL[p]} ${cadenceLabel(plan.platforms[p].cadence)}`).join(", ")}.</>}
          </span>
        </span>
      </label>
      {tooFew && <p className="text-xs text-warning">A weekly agent makes one video a week. Choose daily to reach the plan&apos;s posts.</p>}
    </div>
  );
}
