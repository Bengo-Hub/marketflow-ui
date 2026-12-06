"use client";

import { useState } from "react";
import { BuyCreditsBadge } from "@/components/billing/buy-credits-badge";
import { AssetPicker, useAssetPicker } from "@/components/studio/asset-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CapsuleTabs, Field, GlassPanel } from "@/components/ui-kit";
import { useCreativeQuote, useMakePoster } from "@/hooks/use-creative";
import { kes } from "@/lib/api/billing";
import { FORMATS, type CreativeBrief, type CreativeVersion, type PosterFormat, type Tier } from "@/lib/api/creative";
import { cn } from "@/lib/utils";
import { readSeed } from "@/lib/studio/poster-seed";
import { planPosterTier, posterPromptDefault, shortHeadline } from "@/lib/studio/brief-choices";

const MAX_PHOTOS = 4;
const MAX_LINE = 200;

/** How the words are laid out (decisions log 164). The marketing team's poster brief picks one; the owner can change it. */
const LAYOUTS = [
  { value: "", label: "Plain" },
  { value: "event", label: "Event" },
  { value: "list", label: "List" },
  { value: "benefits", label: "Benefits" },
  { value: "teaser", label: "Teaser" },
  { value: "hero", label: "Product" },
  { value: "combo", label: "Combo" },
  { value: "keyword_dm", label: "DM keyword" },
] as const;
const ROW_LAYOUTS = ["event", "list", "benefits", "combo"];
const ROW_HINT: Record<string, string> = {
  event: "One row each for the date, the place and the time.",
  list: "One short item per row, up to 5. They are numbered on the poster.",
  benefits: "3 to 5 benefits, one per row. Use honest words like helps or supports.",
  combo: "2 or 3 products, one per row as Product - short note. Start a row with Use: for the How to use box.",
  keyword_dm: "A paper note on the poster says DM me the word and your keyword.",
};
const ROW_PLACEHOLDER: Record<string, string> = {
  combo: "Aloe Vera Gel - daily gut support\nForever Bee Pollen - natural energy\nUse: one capful each morning",
};
const MAX_KEYWORD = 20;

/** Words a first poster starts with, from the offering the ad is about. */
function defaults(brief: CreativeBrief) {
  // A brief made from the marketing team's poster brief starts from the team's words.
  const seed = readSeed(brief.metadata);
  if (seed)
    return { prompt: seed.prompt, headline: seed.headline, subline: seed.subline, price: "", cta: seed.cta, format: seed.format, layout: seed.layout, points: seed.points, accent_word: seed.accent_word };
  const o = brief.offering ?? {};
  const promo = o.type === "PROMOTION";
  const ends = o.ends_at ? new Date(o.ends_at).toLocaleDateString("en-KE", { day: "numeric", month: "short" }) : "";
  return {
    // The owner's own words first; a service shows people using it (brief-choices.ts).
    prompt: posterPromptDefault(brief),
    // A short headline, not the long offering name (owner, 2026-12-04).
    headline: shortHeadline(o.name ?? ""),
    subline: promo ? [o.promo_code && `Use code ${o.promo_code}`, ends && `ends ${ends}`].filter(Boolean).join(", ") : "",
    price: typeof o.price === "number" && o.price > 0 ? kes(o.price) : "",
    cta: brief.objective === "leads" ? "Message us on WhatsApp" : brief.objective === "traffic" ? "Visit our website" : "Order now",
  };
}

export function PosterForm({ brief, base, onStarted }: { brief: CreativeBrief; base: CreativeVersion | null; onStarted: () => void }) {
  const start = base?.copy ?? defaults(brief);
  // Pictures are gathered and the best few ticked for the owner (asset-picker.tsx).
  const pictures = useAssetPicker(brief.id, MAX_PHOTOS);
  const [prompt, setPrompt] = useState(start.prompt ?? "");
  const [format, setFormat] = useState<PosterFormat>(base?.format ?? readSeed(brief.metadata)?.format ?? "1080x1350");
  // The quality the owner planned (metadata.plan) until a poster or the owner sets one.
  const [tier, setTier] = useState<Tier>(base?.tier ?? planPosterTier(brief.metadata) ?? "standard");
  const [headline, setHeadline] = useState(start.headline ?? "");
  const [subline, setSubline] = useState(start.subline ?? "");
  const [price, setPrice] = useState(start.price ?? "");
  const [cta, setCta] = useState(start.cta ?? "");
  const [layout, setLayout] = useState<string>(start.layout ?? "");
  const [rows, setRows] = useState((start.points ?? []).join("\n"));
  // For a DM keyword poster the accent word is the keyword the buyer sends (one word, in capitals).
  const [accentWord, setAccentWord] = useState(start.accent_word ?? "");
  const points = rows
    .split("\n")
    .map((r) => r.trim())
    .filter(Boolean)
    .slice(0, 5);
  const photos = pictures.photoUrls;
  // The quote follows both choices, and the tier the poster is really made at (a platform account
  // gets premium by default) comes back in it.
  const quote = useCreativeQuote(brief.tenant_id, tier, format);
  const make = useMakePoster(brief.id);

  const q = quote.data;
  const short = q && !q.enough;
  const valid = prompt.trim().length > 0 && prompt.length <= 2000 && (layout !== "keyword_dm" || accentWord.trim().length > 0);

  const submit = () =>
    make.mutate(
      {
        prompt: prompt.trim(),
        format,
        tier,
        headline: headline.trim(),
        subline: subline.trim(),
        price: price.trim(),
        cta: cta.trim(),
        photo_urls: photos.length ? photos : undefined,
        parent_version_id: base?.id,
        layout: layout || undefined,
        points: ROW_LAYOUTS.includes(layout) && points.length ? points : undefined,
        accent_word: accentWord || undefined,
      },
      { onSuccess: onStarted },
    );

  return (
    <GlassPanel title={base ? `New poster from version ${base.version_no}` : "Make a poster"} description="Each poster is a draft for 3 days unless you approve or keep it.">
      <div className="space-y-4">
        <Field label="Picture" required htmlFor="pf-prompt" hint="What should the photo show? Name the product, the setting and the mood.">
          <Textarea id="pf-prompt" rows={4} value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)} />
        </Field>

        <AssetPicker briefId={brief.id} state={pictures} label="Your pictures" />

        <Field label="Size">
          <CapsuleTabs label="Poster size" value={format} onChange={setFormat} options={FORMATS.map((f) => ({ value: f.value, label: f.label }))} />
          <p className="text-xs text-muted-foreground">{FORMATS.find((f) => f.value === format)?.hint}</p>
        </Field>

        <Field label="Quality" hint={tier === "premium" ? "Sharper detail for products that need it. Uses more credits." : "Good for most posts."}>
          <CapsuleTabs
            label="Quality"
            value={tier}
            onChange={setTier}
            options={[
              { value: "standard", label: "Standard" },
              { value: "premium", label: "Premium" },
            ]}
          />
        </Field>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-foreground">Words on the poster</legend>
          <Input aria-label="Headline" placeholder="Headline" value={headline} maxLength={MAX_LINE} onChange={(e) => setHeadline(e.target.value)} />
          <Input aria-label="Second line" placeholder="Second line" value={subline} maxLength={MAX_LINE} onChange={(e) => setSubline(e.target.value)} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <Input aria-label="Price" placeholder="Price" value={price} maxLength={MAX_LINE} onChange={(e) => setPrice(e.target.value)} />
            <Input aria-label="Button text" placeholder="Button text" value={cta} maxLength={MAX_LINE} onChange={(e) => setCta(e.target.value)} />
          </div>
          <p className="text-xs text-muted-foreground">You can change the words later for free. The picture stays the same.</p>
        </fieldset>

        <Field label="Layout" hint={ROW_HINT[layout] ?? (layout === "teaser" ? "A short headline in the middle and one button." : layout === "hero" ? "Your product with your brand and only a few words." : "The headline and your words over the picture.")}>
          <CapsuleTabs label="Layout" value={layout} onChange={setLayout} options={LAYOUTS.map((l) => ({ value: l.value, label: l.label }))} />
          {ROW_LAYOUTS.includes(layout) && (
            <Textarea aria-label="Rows on the poster" rows={4} value={rows} maxLength={500} onChange={(e) => setRows(e.target.value)} placeholder={ROW_PLACEHOLDER[layout] ?? "One row per line"} />
          )}
          {layout === "keyword_dm" && (
            <Input
              aria-label="Keyword"
              placeholder="Keyword, for example ALOE"
              value={accentWord}
              maxLength={MAX_KEYWORD}
              onChange={(e) => setAccentWord(e.target.value.replace(/\s+/g, "").toUpperCase())}
            />
          )}
        </Field>

        <div className={cn("rounded-xl px-3 py-2.5 text-sm", short ? "bg-warning/10 text-warning" : "bg-muted text-muted-foreground")} aria-live="polite">
          {quote.isLoading && "Checking your credits..."}
          {quote.isError && "Couldn't check your credits. The poster still starts if you have enough."}
          {q && q.enough && (
            <>
              This poster uses <span className="font-medium text-foreground tabular">{q.credits_each}</span> AI credits
              {q.balance >= 0 && (
                <>
                  . You have <span className="font-medium text-foreground tabular">{q.balance.toLocaleString()}</span>
                </>
              )}
              .
            </>
          )}
          {short && (
            <BuyCreditsBadge
              inline
              message={
                `This poster needs ${q.credits_needed} AI credits and you have ${Math.max(0, q.balance)}.` +
                (q.suggested_bundle ? ` The ${q.suggested_bundle.units.toLocaleString()} credit bundle (${kes(q.suggested_bundle.price_kes)}) covers it.` : "")
              }
            />
          )}
        </div>

        <div className="flex gap-2">
          {base && (
            <Button variant="outline" onClick={onStarted}>
              Cancel
            </Button>
          )}
          <Button className="flex-1" disabled={!valid || make.isPending || pictures.loading || !!short} onClick={submit}>
            {make.isPending ? "Starting..." : "Make poster"}
          </Button>
        </div>
      </div>
    </GlassPanel>
  );
}
