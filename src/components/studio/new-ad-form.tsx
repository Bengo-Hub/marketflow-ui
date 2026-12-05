"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { X } from "lucide-react";
import { AIFieldButton } from "@/components/marketing-os/ai-field-button";
import { TodayPromptsRow } from "@/components/marketing-os/today-prompts";
import { marketingOsApi } from "@/lib/api/marketing-os";
import { SearchableCombobox, type ComboboxOption } from "@bengo-hub/shared-ui-lib/combobox";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CapsuleTabs, Field } from "@/components/ui-kit";
import { useOfferingSearch } from "@/hooks/use-creative";
import { apiErrorMessage } from "@/lib/api/errors";
import { MAX_AUDIENCES, studioExtrasApi } from "@/lib/api/studio-extras";
import { TeaserSeriesFields, emptyTeaser, teaserInput, waitlistOk, type TeaserDraft } from "@/components/studio/teaser-series-fields";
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
  const [kind, setKind] = useState<"single" | "teaser">("single");
  const [series, setSeries] = useState<TeaserDraft>(emptyTeaser);
  const seriesInPlan = useFeature(FEATURE_TEASER_SERIES);
  const qc = useQueryClient();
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
  const titleOk = title.trim().length > 0 && title.trim().length <= (kind === "teaser" ? 120 : 160);
  const valid = titleOk && (kind === "single" || (!!offering && waitlistOk(series.waitlist)));
  const pending = single.isPending || teaser.isPending;
  const submit = () => {
    if (kind === "teaser") {
      teaser.mutate(teaserInput(series, { title: title.trim(), offering: offering ?? {}, audiences: allAudiences, language }));
      return;
    }
    // The owner's own words reach the script writer and the poster (metadata.request, owner 2026-12-04).
    const request = describe.trim().slice(0, 600);
    const metadata = { ...(planning && plan ? { plan } : {}), ...(request ? { request } : {}) };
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
        <Field label="Type of ad" hint={kind === "teaser" ? "3 to 5 short vertical ads that build curiosity: the clues never name it, the last ad reveals it. Each one points to the next and is planned in order." : "One ad for one product, service or promotion."}>
          <CapsuleTabs
            label="Type of ad"
            value={kind}
            onChange={setKind}
            options={[
              { value: "single", label: "Single ad" },
              { value: "teaser", label: "Teaser series" },
            ]}
          />
        </Field>
        <Field
          label={kind === "teaser" ? "What does the series reveal?" : "What is the ad for?"}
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
            <TodayPromptsRow maxLength={600} onPick={setDescribe} />
            <Textarea
              id="ad-describe"
              rows={3}
              maxLength={600}
              value={describe}
              onChange={(e) => setDescribe(e.target.value)}
              placeholder="For example: a sales ad for our 1 litre aloe vera gel for mothers in Kisumu, in Swahili"
            />
            <div className="flex flex-wrap items-center gap-2">
              <AIFieldButton
                field="ad_brief"
                form={() => ({
                  offer: typeof offering?.name === "string" ? offering.name : "",
                  description: typeof offering?.description === "string" ? offering.description : "",
                  kind: kind === "teaser" ? "teaser series of 3 to 5 short vertical ads" : "single ad",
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
        <Field label={kind === "teaser" ? "Series name" : "Ad name"} required htmlFor="ad-title" hint="Only you see this.">
          <Input id="ad-title" value={title} maxLength={kind === "teaser" ? 120 : 160} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {kind === "single" ? (
          <Field label="Goal">
            <CapsuleTabs label="Goal" value={objective} onChange={setObjective} options={OBJECTIVES} />
          </Field>
        ) : (
          // Growth and up (owner, 2026-12-03): the lock names the plan that adds it.
          <FeatureLock feature={FEATURE_TEASER_SERIES} mode="badge">
            <TeaserSeriesFields value={series} onChange={setSeries} />
          </FeatureLock>
        )}
        <Field label="Who is it for?" htmlFor="ad-aud" hint={`Optional. Pick up to ${MAX_AUDIENCES} of your audiences, generate them from your brand context, or type your own and press Enter.`}>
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
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={() => onDone()}>
          Cancel
        </Button>
        {kind === "teaser" && !seriesInPlan ? (
          <FeatureLock feature={FEATURE_TEASER_SERIES} mode="badge">
            <Button disabled>{`Create ${series.parts} ads`}</Button>
          </FeatureLock>
        ) : (
          <Button disabled={!valid || pending} onClick={submit}>
            {pending ? "Creating..." : kind === "teaser" ? `Create ${series.parts} ads` : "Create ad"}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
