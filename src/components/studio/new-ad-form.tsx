"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { X } from "lucide-react";
import { AIFieldButton } from "@/components/marketing-os/ai-field-button";
import { StoryIdeasRow, TodayPromptsRow } from "@/components/marketing-os/today-prompts";
import type { TodayPrompt } from "@/lib/api/today-prompts";
import { marketingOsApi } from "@/lib/api/marketing-os";
import { SearchableCombobox, type ComboboxOption } from "@bengo-hub/shared-ui-lib/combobox";
import { Button, buttonVariants } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CapsuleTabs, Field } from "@/components/ui-kit";
import { useOfferingSearch } from "@/hooks/use-creative";
import { apiErrorMessage } from "@/lib/api/errors";
import { MAX_AUDIENCES, storyLimitOf, studioExtrasApi, type StoryLimit } from "@/lib/api/studio-extras";
import { TeaserSeriesFields, emptyTeaser, teaserInput, waitlistOk, type TeaserDraft } from "@/components/studio/teaser-series-fields";
import {
  FEATURE_STORY_IDEAS,
  FEATURE_STORY_SERIES,
  StorySeriesFields,
  emptyStory,
  storyDraftFromIdea,
  storyInput,
  storyOk,
  type StoryDraft,
} from "@/components/studio/story-series-fields";
import { upgradeHref } from "@/lib/studio/autopilot-plan";
import { FeatureLock, useFeature } from "@bengo-hub/shared-ui-lib/subscription";
import { FEATURE_TEASER_SERIES } from "@/components/studio/tactics-remix-fields";
import { creativeApi, OBJECTIVES, type Objective, type Offering } from "@/lib/api/creative";
import { kes } from "@/lib/api/billing";
import { CreativePlanStep } from "@/components/studio/creative-plan-step";
import type { BriefPlan } from "@/lib/studio/creative-plan";
import { rememberBriefPrompt } from "@/lib/studio/prompt-prefill";
import { adNameFor, audiencesFor, fullOfferingName, matchOffering, offeringOption, searchTerms } from "@/lib/studio/offering-match";

const optionOf = (o: Offering): ComboboxOption => offeringOption(o);

/** The brief keeps a snapshot of the offering; inventory, pos or the website stay its owner. */
function snapshot(o: Offering): Record<string, unknown> {
  const { source, source_id, type, name, sku, description, price, photo_urls, promo_code, ends_at } = o;
  return Object.fromEntries(Object.entries({ source, source_id, type, name, sku, description, price, photo_urls, promo_code, ends_at }).filter(([, v]) => v !== undefined && v !== ""));
}

export function NewAdForm({ onDone }: { onDone: (briefId?: string) => void }) {
  const top = useOfferingSearch("");
  const known = useRef(new Map<string, Offering>());
  const [picked, setPicked] = useState("");
  const [offering, setOffering] = useState<Record<string, unknown> | null>(null);
  const [title, setTitleState] = useState("");
  // The ad name the form filled in itself; it follows the chosen offering until the owner types one.
  const autoTitle = useRef("");
  const setTitle = (t: string) => {
    autoTitle.current = "";
    setTitleState(t);
  };
  const suggestTitle = (t: string) => {
    if (title.trim() && title !== autoTitle.current) return;
    autoTitle.current = t;
    setTitleState(t);
  };
  // "Which one do you mean?": close catalogue items for what the owner wrote, best first.
  const [choices, setChoices] = useState<{ options: Offering[]; typed: string } | null>(null);
  const [objective, setObjective] = useState<Objective>("sales");
  // "Who is it for?" takes several audiences (owner, 2026-11-30): picked chips and typed ones.
  const [audiences, setAudiences] = useState<string[]>([]);
  const [typedAudience, setTypedAudience] = useState("");
  const [kind, setKindState] = useState<"single" | "teaser" | "story">("single");
  const [series, setSeries] = useState<TeaserDraft>(emptyTeaser);
  const seriesInPlan = useFeature(FEATURE_TEASER_SERIES);
  // Story series (owner, 2026-12-05): Growth and up, like the teaser series.
  const [storyDraft, setStoryDraft] = useState<StoryDraft>(emptyStory);
  const storyInPlan = useFeature(FEATURE_STORY_SERIES);
  const storyIdeasInPlan = useFeature(FEATURE_STORY_IDEAS);
  // A refused series over the plan's monthly story episodes (402), shown under the form.
  const [storyLimit, setStoryLimit] = useState<StoryLimit | null>(null);
  const setKind = (k: "single" | "teaser" | "story") => {
    setStoryLimit(null);
    setKindState(k);
  };
  const qc = useQueryClient();
  const story = useMutation({
    mutationFn: studioExtrasApi.createStorySeries,
    onSuccess: (briefs) => {
      void qc.invalidateQueries({ queryKey: ["creative-briefs"] });
      toast.success(`Story series ready: ${briefs.length} episodes, made in order.`);
      onDone(briefs[0]?.id);
    },
    onError: (e) => {
      const limit = storyLimitOf(e);
      if (limit) {
        setStoryLimit(limit);
        return;
      }
      toast.error(apiErrorMessage(e, "Could not create the story series"));
    },
  });
  const teaser = useMutation({
    mutationFn: studioExtrasApi.createTeaserSeries,
    onSuccess: (briefs) => {
      void qc.invalidateQueries({ queryKey: ["creative-briefs"] });
      toast.success(`Teaser series ready: ${briefs.length} ads, made in order.`);
      onDone(briefs[0]?.id);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not create the teaser series")),
  });
  const single = useMutation({
    mutationFn: studioExtrasApi.createBrief,
    onSuccess: (b) => {
      void qc.invalidateQueries({ queryKey: ["creative-briefs"] });
      // The owner's words carry into the video ad form for this brief (length, presenter).
      rememberBriefPrompt(b.id, describe);
      onDone(b.id);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not create the ad")),
  });
  const addAudience = (a: string) => {
    const t = a.trim().replace(/;/g, ",").slice(0, 200);
    if (!t) return;
    setAudiences((prev) =>
      prev.length >= MAX_AUDIENCES || prev.some((x) => x.toLowerCase() === t.toLowerCase()) ? prev : [...prev, t],
    );
  };
  const toggleAudience = (a: string) =>
    audiences.includes(a) ? setAudiences(audiences.filter((x) => x !== a)) : addAudience(a);
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const brand = useQuery({ queryKey: ["os-brand-context", orgSlug], queryFn: marketingOsApi.brandContext, staleTime: 5 * 60_000 });
  const [language, setLanguageState] = useState<"en" | "sw" | "mix">("en");
  // The business's default ad language (brand context) until the owner picks one here.
  const languagePicked = useRef(false);
  const setLanguage = (l: "en" | "sw" | "mix") => {
    languagePicked.current = true;
    setLanguageState(l);
  };
  const brandLanguage = brand.data?.ad_language;
  useEffect(() => {
    if (!languagePicked.current && (brandLanguage === "en" || brandLanguage === "sw" || brandLanguage === "mix")) setLanguageState(brandLanguage);
  }, [brandLanguage]);
  const [planning, setPlanning] = useState(false);
  const [plan, setPlan] = useState<BriefPlan | null>(null);

  const options = (top.data ?? []).map(optionOf);
  const catalogueDown = top.isError;

  // "Describe it in your words": the Marketing team reads the request (the same understanding
  // step as the team page, free) and fills the form; the owner checks it and goes on as usual.
  const [describe, setDescribe] = useState("");
  // The research play of the idea in the box. Edits keep it; an emptied box starts afresh.
  const [play, setPlay] = useState("");
  const [question, setQuestion] = useState("");
  const fill = useMutation({
    mutationFn: (text: string) => marketingOsApi.optimize(text),
    onSuccess: async (spec, text) => {
      if (spec.injection_suspected) {
        toast.error("That request could not be read. Describe the ad in your own words.");
        return;
      }
      const e = spec.entities ?? {};
      // The offering is found in the catalogue by meaning, not by the exact words (owner,
      // 2026-12-03): a clear best item is chosen, close ones are asked about, and only when
      // nothing fits is the owner's own text kept.
      const name = e.offering?.trim() ? fullOfferingName(text, e.offering.trim()) : "";
      setChoices(null);
      if (name || !catalogueDown) {
        const input = { offering: name, audience: e.audience, text };
        const found = await Promise.all(searchTerms(input).map((q) => creativeApi.offerings(q).catch(() => [] as Offering[])));
        const pool = new Map<string, Offering>();
        for (const o of [...(top.data ?? []), ...found.flat()]) {
          const key = `${o.source}:${o.source_id}`;
          known.current.set(key, o);
          if (!pool.has(key)) pool.set(key, o);
        }
        const m = matchOffering(input, [...pool.values()]);
        if (m.kind === "pick") choose(`${m.offering.source}:${m.offering.source_id}`);
        else if (m.kind === "ask") setChoices({ options: m.options, typed: name });
        else if (name) typed(name, true);
      }
      for (const a of (e.audience ?? "").split(/[,;]/)) addAudience(a);
      const goal = `${e.objective ?? ""} ${e.goal ?? ""}`.toLowerCase();
      if (/lead|sign.?up|enquir|inquir/.test(goal)) setObjective("leads");
      else if (/aware|brand|reach|know/.test(goal)) setObjective("awareness");
      else if (/traffic|visit|website|click/.test(goal)) setObjective("traffic");
      else if (/sale|sell|order|buy/.test(goal)) setObjective("sales");
      if (/^(sw|swahili|kiswahili)/i.test(e.language ?? "")) setLanguage("sw");
      setQuestion(spec.missing_fields?.length ? spec.clarifying_question ?? "" : "");
      toast.success("Filled in from your words. Check the details below.");
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Could not read that request")),
  });

  const choose = (value: string, opt?: ComboboxOption) => {
    setPicked(value);
    const o = top.data?.find((x) => `${x.source}:${x.source_id}` === value) ?? known.current.get(value);
    setChoices(null);
    if (o) {
      setOffering(snapshot(o));
      suggestTitle(o.type === "PROMOTION" ? o.name : adNameFor(o.name));
    } else if (opt) {
      setOffering({ name: opt.label });
    } else {
      setOffering(null);
    }
  };

  const typed = (name: string, fromWords = false) => {
    const t = name.trim();
    if (!t) return;
    const value = `typed:${t}`;
    setPicked(value);
    setOffering({ name: t });
    setChoices(null);
    // A program the owner wrote as "Name: detail" is named after the program.
    suggestTitle(adNameFor(t, fromWords));
    return { value, label: t };
  };

  const allAudiences = typedAudience.trim() && !audiences.includes(typedAudience.trim()) ? [...audiences, typedAudience.trim()].slice(0, MAX_AUDIENCES) : audiences;
  const isSeries = kind !== "single";
  const titleOk = title.trim().length > 0 && title.trim().length <= (isSeries ? 120 : 160);
  const valid =
    titleOk &&
    (kind === "single" || (kind === "teaser" && !!offering && waitlistOk(series.waitlist)) || (kind === "story" && !!offering && storyOk(storyDraft)));
  const pending = single.isPending || teaser.isPending || story.isPending;

  // A story idea fills the whole Story series form: the name, what it is about, the audience and
  // the story itself. The offering is matched in the catalogue by its exact name, else kept as written.
  const pickStoryIdea = async (idea: TodayPrompt) => {
    if (!idea.story) return;
    setStoryLimit(null);
    setTitle(idea.title.slice(0, 120));
    setStoryDraft((d) => storyDraftFromIdea(idea.story!, d));
    if (idea.audience) addAudience(idea.audience);
    const name = idea.offering.trim();
    if (!name) return;
    const found = await creativeApi.offerings(name).catch(() => [] as Offering[]);
    for (const o of found) known.current.set(`${o.source}:${o.source_id}`, o);
    const exact = found.find((o) => o.name.trim().toLowerCase() === name.toLowerCase());
    if (exact) {
      setPicked(`${exact.source}:${exact.source_id}`);
      setOffering(snapshot(exact));
      setChoices(null);
    } else {
      const value = `typed:${name}`;
      setPicked(value);
      setOffering({ name });
      setChoices(null);
    }
  };

  const submit = () => {
    if (kind === "story") {
      setStoryLimit(null);
      story.mutate(storyInput(storyDraft, { title: title.trim(), offering: offering ?? {}, audiences: allAudiences, language }));
      return;
    }
    if (kind === "teaser") {
      teaser.mutate(teaserInput(series, { title: title.trim(), offering: offering ?? {}, audiences: allAudiences, language }));
      return;
    }
    // The owner's own words reach the script writer and the poster (metadata.request, owner 2026-12-04).
    const request = describe.trim().slice(0, 600);
    const metadata = { ...(planning && plan ? { plan } : {}), ...(request ? { request } : {}), ...(request && play ? { play } : {}) };
    single.mutate({
      title: title.trim(),
      objective,
      language,
      audiences: allAudiences,
      offering: offering ?? undefined,
      // The chosen Creative Plan option, when the owner made one (metadata.plan).
      metadata: Object.keys(metadata).length ? metadata : undefined,
    });
  };

  return (
    <>
      <div className="space-y-4">
        <Field
          label="Type of ad"
          hint={
            kind === "teaser"
              ? "3 to 5 short vertical ads that build curiosity: the clues never name it, the last ad reveals it. Each one points to the next and is planned in order."
              : kind === "story"
                ? "3 to 8 short drama-style video episodes with the same characters. Each episode ends on a cliffhanger; the finale shows how your offering is the answer."
                : "One ad for one product, service or promotion."
          }
        >
          <CapsuleTabs
            label="Type of ad"
            value={kind}
            onChange={setKind}
            options={[
              { value: "single", label: "Single ad" },
              { value: "teaser", label: "Teaser series" },
              { value: "story", label: "Story series" },
            ]}
          />
        </Field>
        {kind === "story" && storyIdeasInPlan && <StoryIdeasRow onPick={(idea) => void pickStoryIdea(idea)} />}
        <Field
          label={kind === "teaser" ? "What does the series reveal?" : kind === "story" ? "What is the story about?" : "What is the ad for?"}
          hint={catalogueDown ? "Your catalogue can't be reached right now, so type the product or service." : "A product, service or running promotion. Type a name to add one that isn't listed."}
        >
          {catalogueDown ? (
            <Input placeholder="For example: Aloe vera gel 1 litre" onChange={(e) => setOffering(e.target.value.trim() ? { name: e.target.value.trim() } : null)} />
          ) : (
            <SearchableCombobox
              options={options}
              value={picked}
              valueLabel={typeof offering?.name === "string" ? offering.name : undefined}
              onChange={choose}
              loading={top.isLoading}
              placeholder="Choose a product, service or promotion"
              searchPlaceholder="Search by name or SKU"
              emptyText="Nothing found. Type the name to use it."
              onRemoteSearch={async (q) => {
                const found = await creativeApi.offerings(q).catch(() => []);
                for (const o of found) known.current.set(`${o.source}:${o.source_id}`, o);
                return found.map(optionOf);
              }}
              onCreate={(t) => typed(t)}
              createLabel={'Use "{text}"'}
            />
          )}
          {choices && (
            <div className="mt-2 space-y-1.5" role="group" aria-label="Which one do you mean?">
              <p className="text-sm font-medium">Which one do you mean?</p>
              <div className="flex flex-wrap gap-1.5">
                {choices.options.map((o) => (
                  <button
                    key={`${o.source}:${o.source_id}`}
                    type="button"
                    onClick={() => choose(`${o.source}:${o.source_id}`)}
                    className="rounded-full border border-primary/40 bg-primary/5 px-3 py-1 text-left text-xs font-medium hover:bg-primary/10"
                  >
                    {o.name}
                  </button>
                ))}
                {choices.typed && (
                  <button
                    type="button"
                    onClick={() => typed(choices.typed, true)}
                    className="rounded-full border border-border px-3 py-1 text-xs hover:bg-accent"
                  >
                    Use what I wrote
                  </button>
                )}
              </div>
            </div>
          )}
        </Field>
        {/* After "What is the ad for?" (owner, 2026-12-05): the offering chosen above feeds
            Generate with AI, which writes the brief from it, the goal, audience and brand context. */}
        <Field label="Describe it in your words" htmlFor="ad-describe" hint="Optional. Your marketing team fills in the form from it; you check it before anything is made. Free.">
          <div className="space-y-2">
            <TodayPromptsRow
              maxLength={600}
              onPick={(text, idea) => {
                setDescribe(text);
                setPlay(idea.play ?? "");
              }}
            />
            <Textarea
              id="ad-describe"
              rows={3}
              maxLength={600}
              value={describe}
              onChange={(e) => {
                setDescribe(e.target.value);
                if (!e.target.value.trim()) setPlay("");
              }}
              placeholder="For example: a sales ad for our 1 litre aloe vera gel for mothers in Kisumu, in Swahili"
            />
            <div className="flex flex-wrap items-center gap-2">
              <AIFieldButton
                field="ad_brief"
                form={() => ({
                  offer: typeof offering?.name === "string" ? offering.name : "",
                  description: typeof offering?.description === "string" ? offering.description : "",
                  kind:
                    kind === "teaser"
                      ? "teaser series of 3 to 5 short vertical ads"
                      : kind === "story"
                        ? "story series of 3 to 8 drama-style video episodes with recurring characters"
                        : "single ad",
                  goal: kind === "single" ? objective : "",
                  audience: allAudiences.join(", "),
                  language: language === "sw" ? "Swahili" : language === "mix" ? "Swahili and English mixed" : "English",
                  draft: describe.trim(),
                })}
                onResult={(s) => {
                  const text = (s.text ?? s.items?.join(" ") ?? "").trim();
                  if (text) setDescribe(text.slice(0, 600));
                }}
              />
              <Button type="button" variant="outline" size="sm" disabled={!describe.trim() || fill.isPending} onClick={() => fill.mutate(describe.trim())}>
                {fill.isPending ? "Reading your request" : "Fill the form"}
              </Button>
            </div>
            {!offering && <p className="text-xs text-muted-foreground">Choose what the ad is for first and Generate with AI writes a brief around it.</p>}
            {question && <p className="text-sm text-muted-foreground" role="status">{question}</p>}
          </div>
        </Field>
        <Field label={isSeries ? "Series name" : "Ad name"} required htmlFor="ad-title" hint="Only you see this.">
          <Input id="ad-title" value={title} maxLength={isSeries ? 120 : 160} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {kind === "single" ? (
          <Field label="Goal">
            <CapsuleTabs label="Goal" value={objective} onChange={setObjective} options={OBJECTIVES} />
          </Field>
        ) : kind === "story" ? (
          // Growth and up (owner, 2026-12-05): the lock names the plan that adds it.
          <FeatureLock feature={FEATURE_STORY_SERIES} mode="badge">
            <StorySeriesFields value={storyDraft} onChange={setStoryDraft} />
          </FeatureLock>
        ) : (
          // Growth and up (owner, 2026-12-03): the lock names the plan that adds it.
          <FeatureLock feature={FEATURE_TEASER_SERIES} mode="badge">
            <TeaserSeriesFields value={series} onChange={setSeries} />
          </FeatureLock>
        )}
        <Field label="Who is it for?" htmlFor="ad-aud" hint={`Optional. Pick up to ${MAX_AUDIENCES} of your audiences, have them written from your business details, or type your own and press Enter.`}>
          {audiences.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5" aria-label="Chosen audiences">
              {audiences.map((a) => (
                <span key={a} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                  {a}
                  <button type="button" aria-label={`Remove ${a}`} onClick={() => toggleAudience(a)} className="rounded-full hover:bg-primary/20">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <Input
            id="ad-aud"
            value={typedAudience}
            maxLength={200}
            disabled={audiences.length >= MAX_AUDIENCES}
            placeholder={audiences.length >= MAX_AUDIENCES ? "Five audiences chosen" : "For example: brides to be in Nairobi"}
            onChange={(e) => setTypedAudience(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addAudience(typedAudience);
                setTypedAudience("");
              }
            }}
          />
          {/* The brand context's audiences, one tap each to add or remove, and an AI suggestion that
              reads the brand context, knowledge base and the offer chosen above (owner, 2026-11-28). */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {/* A chosen audience shows once, in the chosen list above (owner, 2026-12-02). */}
            {/* Only the brand audiences that fit the chosen offering, best first (owner, 2026-12-03). */}
            {audiencesFor(brand.data?.audience ?? [], offering).filter((a) => !audiences.includes(a)).slice(0, 8).map((a) => (
              <button key={a} type="button" disabled={audiences.length >= MAX_AUDIENCES} onClick={() => toggleAudience(a)}
                className="rounded-full border border-border px-3 py-1 text-xs hover:bg-accent disabled:opacity-50">
                {a}
              </button>
            ))}
            <AIFieldButton
              field="audience"
              label="Generate with AI"
              form={() => ({
                offer: [offering?.name, offering?.description].filter((v): v is string => typeof v === "string" && v !== "").join(": "),
                price: typeof offering?.price === "number" ? kes(offering.price) : "",
                ad_name: title,
                goal: objective,
              })}
              onResult={(s) => (s.items ?? []).forEach((a) => addAudience(a))}
            />
          </div>
        </Field>
        <Field label="Language">
          <CapsuleTabs
            label="Language"
            value={language}
            onChange={setLanguage}
            options={[
              { value: "en", label: "English" },
              { value: "sw", label: "Swahili" },
              { value: "mix", label: "English + Swahili" },
            ]}
          />
        </Field>
        {kind === "single" && (
          <div className="space-y-2">
            <Button type="button" size="sm" variant="ghost" aria-expanded={planning} onClick={() => setPlanning((v) => !v)}>
              {planning ? "Skip the plan" : "Plan it first (optional)"}
            </Button>
            {planning && <CreativePlanStep onChange={setPlan} />}
          </div>
        )}
        {kind === "story" && storyLimit && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-medium">This month&apos;s story episodes are used up</p>
              <p className="text-muted-foreground">
                {storyLimit.limit !== undefined && storyLimit.used !== undefined
                  ? `Your plan includes ${storyLimit.limit} story episodes a month and ${storyLimit.used} are planned. This series has ${storyDraft.episodes}. Make a shorter series or move to a bigger plan.`
                  : storyLimit.message}
              </p>
            </div>
            <Link href={upgradeHref(orgSlug, storyLimit.upgradePath)} className={buttonVariants({ size: "sm" })}>
              See plans
            </Link>
          </div>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={() => onDone()}>
          Cancel
        </Button>
        {kind === "teaser" && !seriesInPlan ? (
          <FeatureLock feature={FEATURE_TEASER_SERIES} mode="badge">
            <Button disabled>{`Create ${series.parts} ads`}</Button>
          </FeatureLock>
        ) : kind === "story" && !storyInPlan ? (
          <FeatureLock feature={FEATURE_STORY_SERIES} mode="badge">
            <Button disabled>{`Create ${storyDraft.episodes} episodes`}</Button>
          </FeatureLock>
        ) : (
          <Button disabled={!valid || pending} onClick={submit}>
            {pending
              ? "Creating..."
              : kind === "teaser"
                ? `Create ${series.parts} ads`
                : kind === "story"
                  ? `Create ${storyDraft.episodes} episodes`
                  : "Create ad"}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
