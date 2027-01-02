"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCreateBrief } from "@/hooks/use-creative";
import { posterSeed } from "@/lib/studio/poster-seed";
import { postSeed, posterSeedFromPost, splitNeeds } from "@/lib/studio/post-seed";
import { studioHref } from "@/lib/studio/handoff";
import { blockedAction, type Blocked } from "@/lib/studio/blocked-action";
import { AddCreditsButton } from "@/components/billing/add-credits";
import { isCreditsExhausted } from "@/lib/api/credits-exhausted";
import { SafeMarkdown } from "@/components/safe-markdown";
import { ReviewNotes } from "@/components/review-notes";
import { toast } from "sonner";
import {
  apiError,
  marketingOsApi,
  MEDIA_ACTIONS,
  TEAM_SETUP_TEXT,
  type AskResponse,
  type BrandContext,
  type CreativePlan,
  type MadeMedia,
  type PlanOption,
  type TaskSpec,
  type TeamMember,
  type TeamProgress,
  type TeamStep,
} from "@/lib/api/marketing-os";
import { Button, buttonVariants } from "@/components/ui/button";
import { BuyCreditsBadge } from "@/components/billing/buy-credits-badge";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, Check, Loader2, Users } from "lucide-react";
import { BrandImagesRequired } from "@/components/media/brand-images-required";
import { isBrandImagesRequired } from "@/lib/api/brand-images";
import { cn } from "@/lib/utils";
import { TodayPromptsRow } from "@/components/marketing-os/today-prompts";
import { fieldLabel, unfilledFields } from "@/lib/templates/fill";
import { formatBudget } from "@/lib/money";
import { CapsuleTabs } from "@/components/ui-kit";
import { adLanguageOf, LANGUAGE_OPTIONS, PERIOD_DAYS, periodLabel, withLanguage, withPeriod, type AdLanguage } from "@/lib/templates/period-language";

const MAX_ASK = 2000;

const ENTITY_LABELS: Record<string, string> = {
  offering: "Product",
  audience: "Audience",
  objective: "Objective",
  goal: "Goal",
  topic: "Topic",
  competitors: "Competitors",
  platforms: "Platforms",
  budget_kes: "Ad budget",
  period_days: "Period",
  url: "Link",
  language: "Language",
};

function entityValue(key: string, v: unknown): string {
  if (Array.isArray(v)) return v.join(", ");
  if (key === "budget_kes") return formatBudget(Number(v), "KES");
  if (key === "period_days") return `${v} days`;
  return String(v);
}


/**
 * What the optimiser understood: shown before anything is charged. Period and language can be
 * changed here; a change rewrites the request text and reads it again, so the request and the
 * team's task spec always agree.
 */
function SpecPreview({
  spec,
  team,
  onPeriod,
  onLanguage,
  busy,
}: {
  spec: TaskSpec;
  team: TeamMember[];
  onPeriod: (days: number) => void;
  onLanguage: (l: AdLanguage) => void;
  busy: boolean;
}) {
  const who = team.find((m) => m.key === spec.specialist);
  const entries = Object.entries(spec.entities ?? {}).filter(
    ([k, v]) => k !== "period_days" && k !== "language" && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0),
  );
  const days = spec.entities?.period_days;
  const offered: number[] = [...PERIOD_DAYS];
  const periodOptions = (days && !offered.includes(days) ? [...offered, days].sort((a, b) => a - b) : offered).map((d) => ({
    value: String(d),
    label: periodLabel(d),
  }));
  const language = adLanguageOf(spec.entities?.language) ?? "en";
  // The brief's first line names the job ("Task: Recurring marketing loops."); the rest is for the
  // team, so it stays folded away (owner, 2026-12-03: the card must read easily).
  const brief = spec.optimised_brief || "";
  const task = brief.match(/Task:\s*([^.\n]+)/i)?.[1]?.trim() || spec.playbook;
  const missing = spec.missing_fields ?? [];
  return (
    <div className="rounded-xl border bg-card p-4 space-y-4 shadow-sm">
      <div className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Here is what we will do</p>
        <p className="text-base font-semibold">{task}</p>
        <p className="text-sm text-muted-foreground">
          {who ? `${who.name}, your ${who.role}, takes it.` : "Your Marketing Manager plans it."}
          {spec.complexity === "campaign" && " It has a few steps, so the manager shares them across the team."}
        </p>
      </div>
      {entries.length > 0 && (
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {entries.map(([k, v]) => (
            <div key={k} className="rounded-lg bg-muted/50 px-3 py-2">
              <dt className="text-xs text-muted-foreground">{ENTITY_LABELS[k] ?? k}</dt>
              <dd className="text-sm font-medium break-words">{entityValue(k, v)}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="text-xs text-muted-foreground">How long</span>
          <select
            className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
            aria-label="Period"
            value={days ? String(days) : ""}
            disabled={busy}
            onChange={(e) => onPeriod(Number(e.target.value))}
          >
            {!days && <option value="">Choose how long</option>}
            {periodOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <div className="space-y-1 text-sm">
          <span className="text-xs text-muted-foreground">Language</span>
          <CapsuleTabs label="Language" options={LANGUAGE_OPTIONS} value={language} onChange={(l) => !busy && onLanguage(l)} />
        </div>
      </div>
      {missing.length > 0 && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
          One more thing: please add {missing.map((f) => (ENTITY_LABELS[f] ?? f).toLowerCase()).join(" and ")} to your request.
        </p>
      )}
      {brief && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">See the full brief for the team</summary>
          <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{brief}</p>
        </details>
      )}
    </div>
  );
}

function OptionRow({
  option,
  recommended,
  current,
  onPick,
}: {
  option: PlanOption;
  recommended?: boolean;
  current: boolean;
  onPick?: () => void;
}) {
  return (
    <div className={cn("rounded-lg border p-4 space-y-2", recommended && "border-primary/60 bg-primary/5")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">
            {option.label}
            {recommended && <Badge className="ml-2 align-middle text-[10px]">Recommended</Badge>}
          </p>
          <p className="text-sm text-muted-foreground">{option.description}</p>
        </div>
        <p className="text-right shrink-0">
          <span className="text-lg font-semibold tabular-nums">{option.credits}</span>
          <span className="block text-xs text-muted-foreground">credits</span>
        </p>
      </div>
      <p className="text-sm">
        Writes {option.variants} variants, then picks the best {option.shortlist} for you to review.
      </p>
      <ul className="text-xs text-muted-foreground space-y-0.5">
        {option.lines.map((l) => (
          <li key={l.key} className="flex justify-between gap-3">
            <span>
              {l.name}
              {l.qty > 1 && ` × ${l.qty}`}
            </span>
            <span className="tabular-nums">{l.credits}</span>
          </li>
        ))}
      </ul>
      {!option.affordable && <p className="text-xs text-destructive">More than your credit balance.</p>}
      {onPick && !current && (
        <Button size="sm" variant="outline" onClick={onPick}>
          Quote this instead
        </Button>
      )}
    </div>
  );
}

function PlanView({
  plan,
  approving,
  onApprove,
  onRequote,
}: {
  plan: CreativePlan;
  approving: boolean;
  onApprove: () => void;
  onRequote: (tier: string) => void;
}) {
  const copy = plan.recommended.lines.find((l) => l.key === "copy_batch");
  return (
    <div className="space-y-4">
      <div className="grid gap-3 text-sm sm:grid-cols-3">
        <div className="rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Ad budget</p>
          <p className="font-medium">
            {plan.ad_budget_kes > 0 ? `${formatBudget(plan.ad_budget_kes, "KES")} over ${plan.days} days` : "Organic only"}
          </p>
        </div>
        <div className="rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Ads the budget can test</p>
          <p className="font-medium">
            {plan.ad_budget_kes > 0 ? `${plan.max_live_ads} at once` : "Not running paid ads"}
            {plan.daily_per_ad_kes ? `, ${formatBudget(plan.daily_per_ad_kes, "KES")} a day each` : ""}
          </p>
        </div>
        <div className="rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Your credits</p>
          <p className="font-medium">{plan.credits_available < 0 ? "Unknown" : plan.credits_available}</p>
        </div>
      </div>

      <OptionRow option={plan.recommended} recommended current />
      {plan.alternatives.map((a) => (
        <OptionRow
          key={a.label}
          option={a}
          current={false}
          onPick={a.tier && a.tier !== plan.recommended.tier ? () => onRequote(a.tier!) : undefined}
        />
      ))}

      {plan.notes?.map((n) => (
        <p key={n} className="text-sm text-muted-foreground">
          {n}
        </p>
      ))}

      {plan.shortfall > 0 ? (
        <BuyCreditsBadge
          message={
            `This plan needs ${plan.shortfall} more credits than you have.` +
            (plan.suggested_bundle
              ? ` The ${plan.suggested_bundle.units}-credit bundle (KES ${plan.suggested_bundle.price_kes.toLocaleString()}) covers it.`
              : "")
          }
        />
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Approving now writes and reviews the drafts
            {copy ? ` (${copy.credits} credits plus 1 for the request)` : ""}. A video then opens in the Studio,
            which writes its script and storyboard; nothing is rendered, posted or paid for until you say so.
          </p>
          <Button onClick={onApprove} disabled={approving} className="gap-2">
            {approving && <Loader2 className="h-4 w-4 animate-spin" />}
            Approve plan
          </Button>
        </div>
      )}
    </div>
  );
}

type AdVariant = {
  id: string;
  format?: string;
  angle: string;
  hook: string;
  headline: string;
  primary_text: string;
  cta: string;
  hypothesis: string;
};

function StepOutput({ step, shortlist }: { step: TeamStep; shortlist: Set<string> }) {
  if (step.error) return <p className="text-sm text-destructive">{step.error}</p>;
  const out = step.output as Record<string, unknown> | undefined;

  if (step.contract === "ad_copy_batch" && Array.isArray(out?.variants)) {
    const variants = [...(out.variants as AdVariant[])].sort(
      (a, b) => Number(shortlist.has(b.id)) - Number(shortlist.has(a.id)),
    );
    return (
      <div className="grid gap-3 md:grid-cols-2">
        {variants.map((v) => (
          <div
            key={v.id}
            className={cn("rounded-lg border p-3 space-y-1.5 text-sm", shortlist.has(v.id) && "border-primary/60 bg-primary/5")}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{v.angle}</span>
              {shortlist.has(v.id) && (
                <Badge className="text-[10px] gap-1">
                  <Check className="h-3 w-3" /> Shortlisted
                </Badge>
              )}
            </div>
            <p className="font-medium">{v.headline}</p>
            <p>{v.hook}</p>
            <p className="text-muted-foreground whitespace-pre-wrap">{v.primary_text}</p>
            <p className="text-xs">
              Button: <span className="font-medium">{v.cta}</span>
            </p>
            <p className="text-xs text-muted-foreground">Testing: {v.hypothesis}</p>
          </div>
        ))}
      </div>
    );
  }

  if (step.text) {
    return (
      <div className="prose prose-sm dark:prose-invert max-w-none">
        <SafeMarkdown>{step.text}</SafeMarkdown>
      </div>
    );
  }
  // Every other output is JSON for the team; the owner reads it as cards (owner, 2026-12-03: raw
  // JSON loses a layman). Posts get their own card; anything else is shown as labelled sections.
  const posts = Array.isArray(out?.posts) ? (out.posts as Record<string, unknown>[]) : null;
  if (posts) {
    return (
      <div className="grid gap-3 md:grid-cols-2">
        {posts.map((p, i) => (
          <PostCard key={i} post={p} />
        ))}
      </div>
    );
  }
  return <ReadableValue value={out} />;
}

function PostCard({ post }: { post: Record<string, unknown> }) {
  const str = (k: string) => (typeof post[k] === "string" ? (post[k] as string) : "");
  const text = splitNeeds(str("text"));
  const hook = splitNeeds(str("hook"));
  const needs = [...hook.needs, ...text.needs];
  return (
    <div className="rounded-lg border p-3 space-y-2 text-sm">
      {str("platform") && <Badge variant="secondary" className="text-[10px]">{str("platform")}</Badge>}
      {hook.body && <p className="font-medium">{hook.body}</p>}
      {text.body && <p className="whitespace-pre-wrap">{text.body}</p>}
      {str("visual") && (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium">What it shows: </span>
          {str("visual")}
        </p>
      )}
      {needs.length > 0 && (
        <div className="rounded-md bg-amber-500/10 px-2 py-1.5 text-xs text-amber-800 dark:text-amber-300">
          Please confirm: {needs.join("; ")}
        </div>
      )}
    </div>
  );
}

function humanKey(k: string) {
  const s = k.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Any JSON value as plain sections: objects as labelled rows, lists as cards or bullets. */
function ReadableValue({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    const { body, needs } = splitNeeds(String(value));
    return (
      <span className="whitespace-pre-wrap">
        {body}
        {needs.length > 0 && <span className="ml-1 text-xs text-amber-700 dark:text-amber-400">(please confirm: {needs.join("; ")})</span>}
      </span>
    );
  }
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v !== "object" || v === null)) {
      return (
        <ul className="list-disc pl-5 space-y-1">
          {value.map((v, i) => (
            <li key={i}>
              <ReadableValue value={v} depth={depth + 1} />
            </li>
          ))}
        </ul>
      );
    }
    return (
      <div className="grid gap-3 md:grid-cols-2">
        {value.map((v, i) => (
          <div key={i} className="rounded-lg border p-3 text-sm">
            <ReadableValue value={v} depth={depth + 1} />
          </div>
        ))}
      </div>
    );
  }
  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== null && v !== undefined && v !== "");
  return (
    <div className={cn("space-y-2 text-sm", depth === 0 && "rounded-lg border p-3")}>
      {entries.map(([k, v]) => (
        <div key={k}>
          <p className="text-xs font-medium text-muted-foreground">{humanKey(k)}</p>
          <ReadableValue value={v} depth={depth + 1} />
        </div>
      ))}
    </div>
  );
}

/** An action that cannot run here: shown dimmed, with the reason and a link to the fix. */
function BlockedAction({ label, why, fix }: { label: string; why: string; fix?: Blocked["fix"] }) {
  return (
    <span className="inline-flex max-w-xs flex-col gap-0.5 rounded-lg border border-dashed px-3 py-1.5 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      <span className="text-xs text-muted-foreground">
        {why}
        {fix?.addCredits ? (
          <>
            {" "}
            <AddCreditsButton service="ai_credits" variant="link" className="h-auto p-0 text-xs">
              {fix.label}
            </AddCreditsButton>
          </>
        ) : fix && (
          <>
            {" "}
            <Link href={fix.href} className="font-medium text-primary hover:underline">
              {fix.label}
            </Link>
          </>
        )}
      </span>
    </span>
  );
}

/** Seconds since `active` became true, ticking once a second; 0 when idle. */
function useElapsed(active: boolean): number {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!active) return;
    const started = Date.now();
    const id = setInterval(() => setSecs(Math.floor((Date.now() - started) / 1000)), 1000);
    // Reset when the work stops, in the cleanup rather than the effect body (no cascading render).
    return () => {
      clearInterval(id);
      setSecs(0);
    };
  }, [active]);
  return active ? secs : 0;
}

/** What the owner sees while the team works, so a long request never looks frozen. */
function workingText(secs: number, approving: boolean): string {
  if (secs < 5) return approving ? "Starting the work…" : "Reading your request…";
  if (secs < 25) return approving ? "The team is writing your drafts…" : "The team is working on it…";
  if (secs < 60) return `Still working (${secs}s). Bigger jobs take up to a minute and a half.`;
  return `Still working (${secs}s). If a writer is slow the team switches to a backup, and you get whatever is ready.`;
}

/**
 * The owner's one box: type what you need, see what the team understood (free),
 * send it (1 credit), answer a question or approve a quote, review the drafts.
 */
export function ManagerConsole({
  orgSlug,
  team,
  draft,
  onDraftChange,
}: {
  orgSlug: string;
  team: TeamMember[];
  draft: string;
  onDraftChange: (v: string) => void;
}) {
  const qc = useQueryClient();
  const router = useRouter();
  const createBrief = useCreateBrief();
  const [spec, setSpec] = useState<TaskSpec | null>(null);
  const [res, setRes] = useState<AskResponse | null>(null);
  const [tier, setTier] = useState("");

  const preview = useMutation({
    mutationFn: (text: string) => marketingOsApi.optimize(text.trim()),
    onSuccess: (s) => {
      setSpec(s);
      setRes(null);
    },
    onError: (e) => toast.error(apiError(e, "Could not read the request")),
  });

  const [stages, setStages] = useState<TeamProgress[]>([]);
  const ask = useMutation({
    mutationFn: (opts: { approve?: boolean; tier?: string; teamSetup?: boolean }) => {
      setStages([]);
      if (opts.teamSetup) {
        setSpec(null);
        return marketingOsApi.askStream({ text: TEAM_SETUP_TEXT, team_setup: true }, (p) => setStages((s) => [...s, p]));
      }
      return marketingOsApi.askStream(
        { text: draft.trim(), approve_plan: opts.approve, tier: opts.tier || undefined },
        (p) => setStages((s) => [...s, p]),
      );
    },
    onSuccess: (r) => {
      setRes(r);
      if (r.result.spec) setSpec(r.result.spec);
      if (r.credits_charged > 0) qc.invalidateQueries({ queryKey: ["wallet"] });
      // The setup may switch members on or off: the Team tab reads the new roster.
      if (r.result.route === "team") qc.invalidateQueries({ queryKey: ["os-team"] });
    },
    onError: (e) => {
      const timedOut = (e as { code?: string })?.code === "ECONNABORTED";
      toast.error(
        timedOut
          ? "The team took too long to answer. Try again, or ask for one part at a time."
          : apiError(e, "The team could not finish this request"),
      );
    },
  });

  const saveBrand = useMutation({
    mutationFn: (bc: BrandContext) => marketingOsApi.saveBrandContext(bc),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["os-brand-context"] });
      toast.success("Saved under About your business");
    },
    onError: (e) => toast.error(apiError(e, "Could not save your business details")),
  });

  // An approved turn's video becomes a Studio brief with the form filled in; the Studio writes the script (marketflow-ai
  // make-media); the render stays a separate, paid step in the Studio.
  const [made, setMade] = useState<MadeMedia | null>(null);
  const makeMedia = useMutation({
    mutationFn: (runId: string) => marketingOsApi.makeMedia(runId),
    onSuccess: (m) => {
      setMade(m);
      toast.success("Opening in the Studio with your request filled in.");
      router.push(studioHref(orgSlug, m.studio_path, { make: "video", from: "team" }));
    },
    onError: (e) => {
      if (!isBrandImagesRequired(e) && !isCreditsExhausted(e)) toast.error(apiError(e, "Could not make the video"));
    },
  });

  // "Schedule these posts" (item 36): each post becomes a Studio draft with its caption and picture
  // idea. Nothing is posted here; the owner pictures and schedules each one in the Studio.
  const [drafts, setDrafts] = useState<{ id: string; title: string; platform?: string }[] | null>(null);
  const makeDrafts = useMutation({
    mutationFn: async (posts: Record<string, unknown>[]) => {
      const out: { id: string; title: string; platform?: string }[] = [];
      for (const p of posts) {
        const seed = postSeed(p);
        if (!seed) continue;
        const hook = typeof p.hook === "string" ? p.hook : "";
        const title = (splitNeeds(hook).body || seed.caption.split("\n")[0]).slice(0, 120) || "Post from the marketing team";
        const b = await createBrief.mutateAsync({
          title,
          objective: "awareness",
          language: adLanguageOf(result?.spec?.entities?.language) ?? "en",
          metadata: { post_seed: seed, poster_seed: posterSeedFromPost(seed, hook) },
        });
        out.push({ id: b.id, title, platform: seed.platform });
      }
      return out;
    },
    onSuccess: (list) => {
      setDrafts(list);
      if (list.length === 0) toast.error("These posts have no words to post yet. Ask the team to write them again.");
      else toast.success(`${list.length} ${list.length === 1 ? "post is" : "posts are"} ready in the Studio. Open each one to add the picture and choose when it goes out.`);
    },
  });

  const result = res?.result;
  const shortlist = new Set(result?.shortlist ?? []);
  const tooLong = draft.length > MAX_ASK;
  // A template's ${field} left in the brief: the team would read it literally.
  const unfilled = unfilledFields(draft);
  const busy = preview.isPending || ask.isPending;
  const elapsed = useElapsed(ask.isPending);
  const brandStep = result?.steps?.find((s) => s.contract === "brand_context" && s.output);
  // A poster brief goes to the Studio's poster maker with the team's words (posters cost credits
  // there, with a quote first); "Make posters" otherwise waits for a video script.
  const posterStep = result?.steps?.find((s) => s.contract === "poster_brief" && posterSeed(s.output));
  // The first available media action makes the Studio draft; the others open it afterwards.
  const mediaKey = result?.next_actions?.find((a) => MEDIA_ACTIONS.has(a.key) && a.available)?.key;
  // The team's posts, for "Schedule these posts".
  const posts = result?.steps?.flatMap((s) => {
    const out = s.output as Record<string, unknown> | undefined;
    return Array.isArray(out?.posts) ? (out.posts as Record<string, unknown>[]) : [];
  }) ?? [];

  const reset = () => {
    setSpec(null);
    setRes(null);
    setTier("");
    setMade(null);
    makeMedia.reset();
    setDrafts(null);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Ask your Marketing Manager</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <TodayPromptsRow
            maxLength={MAX_ASK}
            onPick={(p) => {
              onDraftChange(p);
              if (spec || res) reset();
            }}
          />
          <Textarea
            rows={4}
            value={draft}
            aria-label="What do you need?"
            placeholder="Nataka matangazo ya TikTok ya bidhaa au huduma yetu, budget elfu tatu kwa wiki"
            onChange={(e) => {
              onDraftChange(e.target.value);
              if (spec || res) reset();
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={cn("text-xs", tooLong || unfilled.length > 0 ? "text-destructive" : "text-muted-foreground")}>
              {unfilled.length > 0
                ? `Fill in ${unfilled.map((f) => fieldLabel(f).toLowerCase()).join(", ")} before sending.`
                : <>English or Swahili. {draft.length}/{MAX_ASK}</>}
            </span>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => ask.mutate({ teamSetup: true })}
                disabled={busy}
                title="Fits the team to your business and shows who does what. The first setup is free, even with no credits; a later review costs 1 credit."
              >
                {ask.isPending && ask.variables?.teamSetup ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Users className="mr-1.5 h-4 w-4" />
                )}
                Set up my team
              </Button>
              <Button variant="outline" onClick={() => preview.mutate(draft)} disabled={!draft.trim() || tooLong || unfilled.length > 0 || busy}>
                {preview.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Check first (free)
              </Button>
              <Button onClick={() => ask.mutate({})} disabled={!draft.trim() || tooLong || unfilled.length > 0 || busy}>
                {ask.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Send to the team (1 credit)
              </Button>
            </div>
          </div>
        </div>

        {ask.isPending && (
          <div role="status" aria-live="polite" className="space-y-1.5 text-sm">
            {stages.slice(0, -1).map((s, i) => (
              <p key={i} className="flex items-center gap-2 text-muted-foreground">
                <Check className="h-4 w-4 text-primary" /> {s.label}
              </p>
            ))}
            <p className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {stages.length > 0
                ? `${stages[stages.length - 1].label}${elapsed >= 25 ? ` (${elapsed}s)` : ""}`
                : workingText(elapsed, !!ask.variables?.approve)}
            </p>
          </div>
        )}

        {spec && (
          <SpecPreview
            spec={spec}
            team={team}
            busy={busy}
            onPeriod={(d) => {
              const next = withPeriod(draft, d);
              onDraftChange(next);
              setRes(null);
              preview.mutate(next);
            }}
            onLanguage={(l) => {
              const next = withLanguage(draft, l);
              onDraftChange(next);
              setRes(null);
              preview.mutate(next);
            }}
          />
        )}

        {spec?.injection_suspected && (
          <p className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4" /> Part of this reads like instructions to the AI. The team will treat it as text.
          </p>
        )}

        {result?.route === "clarify" && (
          <div className="rounded-lg border border-primary/40 p-4 space-y-1">
            <p className="text-sm font-medium">{result.question}</p>
            <p className="text-xs text-muted-foreground">
              Add the answer to your request above and send it again. You were not charged for this question.
            </p>
          </div>
        )}

        {result?.route === "team" && res?.answer && (
          // The org chart is plain text written to fit one WhatsApp message.
          <div className="space-y-2 rounded-lg bg-muted/50 p-4">
            <p className="whitespace-pre-wrap text-sm">{res.answer}</p>
            <p className="text-xs text-muted-foreground">
              {res.credits_charged > 0
                ? `This review used ${res.credits_charged} credit.`
                : "Free. Change names, instructions or who is on in the Team tab."}
            </p>
          </div>
        )}

        {(result?.route === "chat" || result?.route === "blocked") && res?.answer && (
          <div className="prose prose-sm dark:prose-invert max-w-none rounded-lg bg-muted/50 p-4">
            <SafeMarkdown>{res.answer}</SafeMarkdown>
            <ReviewNotes notes={res.answer_review_notes} />
          </div>
        )}

        {result?.route === "quote" && result.plan && (
          <PlanView
            plan={result.plan}
            approving={ask.isPending}
            onApprove={() => ask.mutate({ approve: true, tier })}
            onRequote={(t) => {
              setTier(t);
              ask.mutate({ tier: t });
            }}
          />
        )}

        {result?.route === "done" && (
          <div className="space-y-5">
            {result.steps?.map((s, i) => {
              const m = team.find((t) => t.key === s.member);
              return (
                <section key={`${s.member}-${i}`} className="space-y-2">
                  <h3 className="text-sm font-medium">
                    {m ? `${m.name}, ${m.role}` : s.member}
                    <span className="block font-normal text-muted-foreground">{s.task}</span>
                  </h3>
                  <StepOutput step={s} shortlist={shortlist} />
                </section>
              );
            })}

            {result.findings && result.findings.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-medium">Reviewer notes</h3>
                <ul className="space-y-2">
                  {result.findings.map((f, i) => (
                    <li key={i} className="rounded-lg border p-3 text-sm space-y-1">
                      <Badge
                        variant={f.severity === "high" ? "destructive" : "secondary"}
                        className="text-[10px] capitalize"
                      >
                        {f.severity === "high" ? "Must fix" : f.severity === "review" ? "Check" : "Minor"}
                      </Badge>
                      <p>&ldquo;{f.quote}&rdquo;: {f.issue}</p>
                      {f.fix && <p className="text-muted-foreground">Suggested: {f.fix}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {result.next_actions && result.next_actions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {result.next_actions.map((a) =>
                  a.key === "save_brand_context" && brandStep ? (
                    <Button
                      key={a.key}
                      size="sm"
                      onClick={() => saveBrand.mutate(brandStep.output as BrandContext)}
                      disabled={saveBrand.isPending}
                    >
                      {a.label}
                    </Button>
                  ) : a.key === "produce_media" && posterStep ? (
                    <Button
                      key={a.key}
                      size="sm"
                      onClick={() => {
                        const seed = posterSeed(posterStep.output)!;
                        createBrief.mutate(
                          {
                            title: seed.headline || "Poster from the marketing team",
                            objective: "awareness",
                            language: adLanguageOf(result.spec?.entities?.language) ?? "en",
                            metadata: { poster_seed: seed, source: "marketing_team", run_id: res?.run_id },
                          },
                          {
                            onSuccess: (b) => {
                              toast.success("Opening in the Studio");
                              router.push(studioHref(orgSlug, b.id, { make: "poster", from: "team" }));
                            },
                          },
                        );
                      }}
                      disabled={createBrief.isPending}
                      className="gap-2"
                    >
                      {createBrief.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                      Make this poster in the Studio
                    </Button>
                  ) : MEDIA_ACTIONS.has(a.key) && a.available && res?.run_id ? (
                    made ? (
                      <Link
                        key={a.key}
                        href={studioHref(orgSlug, made.studio_path, { make: "video", from: "team" })}
                        className={buttonVariants({ size: "sm", variant: a.key === mediaKey ? "default" : "outline" })}
                      >
                        {a.key === mediaKey ? "Open in the Studio" : a.label}
                      </Link>
                    ) : a.key !== mediaKey ? (
                      <BlockedAction key={a.key} label={a.label} why="This step is in the Studio, after the script and storyboard. Press Write it in the Studio to start." />
                    ) : (
                      <Button
                        key={a.key}
                        size="sm"
                        onClick={() => makeMedia.mutate(res.run_id)}
                        disabled={makeMedia.isPending}
                        className="gap-2"
                      >
                        {makeMedia.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                        {a.label}
                      </Button>
                    )
                  ) : a.key === "schedule" && posts.length > 0 ? (
                    <Button
                      key={a.key}
                      size="sm"
                      onClick={() => makeDrafts.mutate(posts)}
                      disabled={makeDrafts.isPending || drafts !== null}
                      className="gap-2"
                    >
                      {makeDrafts.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                      {a.label}
                    </Button>
                  ) : (
                    // No dead buttons (item 38): an action that cannot run here says why and where to go.
                    <BlockedAction key={a.key} label={a.label} {...blockedAction(a.key, { orgSlug, made: !!made, hasPosts: posts.length > 0 })} />
                  ),
                )}
              </div>
            )}
            {drafts && drafts.length > 0 && (
              <div className="space-y-2 rounded-lg border p-3">
                <p className="text-sm font-medium">Your posts are drafts in the Studio</p>
                <p className="text-xs text-muted-foreground">
                  Open each one: the pictures are picked for you, then press Make the poster, Approve and Post. You choose the
                  pages and the time; nothing goes out until you press Post.
                </p>
                <ul className="space-y-1.5">
                  {drafts.map((d, i) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate">
                        {d.platform && <Badge variant="secondary" className="mr-2 text-[10px] capitalize">{d.platform}</Badge>}
                        {d.title}
                      </span>
                      <Link
                        href={studioHref(orgSlug, d.id, { make: "poster", from: "team" })}
                        className={buttonVariants({ size: "sm", variant: i === 0 ? "default" : "outline" })}
                      >
                        Open in the Studio
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {made && (
              <div className="space-y-2 rounded-md border p-3">
                <p className="text-sm text-muted-foreground">
                  Your {made.seconds}-second {made.kind.replace("_", " ")} video is set up in the Studio with your request
                  filled in. Next: 1. press Write the script, 2. check the storyboard, 3. render. The price shows before
                  anything is charged.
                </p>
                <Link
                  href={studioHref(orgSlug, made.studio_path, { make: "video", from: "team" })}
                  className={buttonVariants({ size: "sm" })}
                >
                  Open in the Studio
                </Link>
              </div>
            )}
            <BrandImagesRequired error={makeMedia.error} />
            {isCreditsExhausted(makeMedia.error) && <BuyCreditsBadge message="Making the video needs AI credits." />}
          </div>
        )}

        {res && (
          <div className="flex items-center justify-between gap-3 border-t pt-3">
            <p className="text-xs text-muted-foreground">
              {res.credits_charged > 0
                ? `${res.credits_charged} ${res.credits_charged === 1 ? "credit" : "credits"} used.`
                : "No credits used."}
            </p>
            <Button size="sm" variant="ghost" onClick={reset} disabled={busy}>
              Discard
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
