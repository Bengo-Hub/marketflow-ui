"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Compass, Database, MessageSquareText, Plus, Trash2 } from "lucide-react";
import { apiError, marketingOsApi, type BrandContext, type BrandSuggestion, type ReferenceAd, type ReferencePlatform, type VeraVoice } from "@/lib/api/marketing-os";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, Field, GlassPanel, ListEditor, PageHeader, ToneBadge } from "@/components/ui-kit";
import { BrandInterview } from "@/components/marketing-os/brand-interview";
import { PrivatePreviewsSetting } from "@/components/studio/private-previews-setting";
import { AIFieldButton } from "@/components/marketing-os/ai-field-button";
import { ActorNamesFields } from "@/components/marketing-os/actor-names-fields";
import { AILabelPanel } from "@/components/marketing-os/ai-label-panel";
import { ContactProfilesPanel } from "@/components/marketing-os/contact-profiles-panel";
import { SalesPlayPanel } from "@/components/marketing-os/sales-play-panel";
import { BrandFacesPanel } from "@/components/media/brand-faces-panel";
import { BrandImagesPanel } from "@/components/media/brand-images-panel";
import { ScreenshotsPanel } from "@/components/media/screenshots-panel";
import { StorageUsageCard } from "@/components/media/storage-usage-card";
import { brandFormValues, mergeItems } from "@/lib/brand-form";
import { AdminOnly } from "@/components/layout/admin-only";
import { useAdminLocked } from "@/hooks/use-access";
import { useBrandDraft } from "@/hooks/use-onboarding";
import { cn } from "@/lib/utils";
import { inheritedLabel, showsDefault } from "@/lib/brand-inherited";

/** The badge and Customise button of a field shown from a shared default (plan item B7). */
function DefaultBadge({ field, locked, onCustomise }: { field: string; locked: boolean; onCustomise: () => void }) {
  return (
    <span className="flex items-center gap-2">
      <ToneBadge tone="info">{inheritedLabel(field)}</ToneBadge>
      <Button type="button" size="sm" variant="outline" disabled={locked} onClick={onCustomise}>
        Customise
      </Button>
    </span>
  );
}

// Server limits (marketflow-api marketingos.BrandContext.Validate).
const MAX_TEXT = 1200;

type ListKey = "audience" | "offers" | "proof" | "voice_examples" | "banned_claims" | "learnings";

const LISTS: { key: ListKey; label: string; help: string; placeholder: string }[] = [
  { key: "audience", label: "Who you sell to", help: "One customer group per item.", placeholder: "Women 25 to 45 in Kisumu who buy natural skincare" },
  { key: "offers", label: "What you sell", help: "Products or services the team may promote.", placeholder: "Shea Butter Body Lotion 250ml (KES 850)" },
  { key: "proof", label: "Proof you can stand behind", help: "Reviews, numbers or awards the team may quote.", placeholder: "4.8 stars from 120 customer reviews" },
  { key: "voice_examples", label: "Sentences that sound like you", help: "Real lines from your posts or chats.", placeholder: "Karibu! Your skin will thank you." },
  { key: "banned_claims", label: "Claims the team must never make", help: "The reviewer blocks any draft that says these, as whole words: a single word works too (a word you never want in an ad).", placeholder: "Cures eczema" },
  { key: "learnings", label: "What has worked before", help: "The team adds lessons here over time; you can edit them.", placeholder: "Swahili hooks beat English hooks on TikTok" },
];

const EMPTY: BrandContext = { positioning: "", audience: [], offers: [], proof: [], objections: [], voice: "", voice_examples: [], banned_claims: [], learnings: [] };

const SOURCE_LABEL: Record<string, string> = {
  profile: "your profile",
  account: "your account details",
  catalogue: "your best sellers",
  website: "the Codevertex website",
};

function normalise(bc?: Partial<BrandContext> | null): BrandContext {
  const b = { ...EMPTY, ...(bc ?? {}) };
  for (const l of LISTS) b[l.key] = b[l.key] ?? [];
  b.objections = b.objections ?? [];
  return b;
}

/** Fills only what is empty in `form` from `src`, so nothing the owner wrote is replaced. */
function fillEmpty(form: BrandContext, src: BrandContext): BrandContext {
  const out = { ...form };
  if (!out.positioning.trim()) out.positioning = src.positioning ?? "";
  if (!out.voice.trim()) out.voice = src.voice ?? "";
  for (const l of LISTS) if (out[l.key].length === 0) out[l.key] = src[l.key] ?? [];
  return out;
}

function BrandForm({ saved, orgSlug }: { saved: BrandContext; orgSlug: string }) {
  const qc = useQueryClient();
  const locked = useAdminLocked();
  const [form, setForm] = useState<BrandContext>(saved);
  const [wantDraft, setWantDraft] = useState(false);
  const [interview, setInterview] = useState(false);
  const draft = useBrandDraft(wantDraft);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  // Inherited fields the owner chose to customise; the rest stay read only and shared.
  const [customised, setCustomised] = useState<ReadonlySet<string>>(new Set());
  const isDefault = (field: string) => showsDefault(form.inherited, customised, field);
  const customise = (field: string) => setCustomised((s) => new Set(s).add(field));
  const defaultBadge = (field: string) => <DefaultBadge field={field} locked={locked} onCustomise={() => customise(field)} />;

  const save = useMutation({
    mutationFn: () => marketingOsApi.saveBrandContext(form),
    onSuccess: (next) => {
      qc.setQueryData(["os-brand-context", orgSlug], next);
      void qc.invalidateQueries({ queryKey: ["onboarding"] });
      toast.success("Saved. Your marketing team works with it from now on.");
    },
    onError: (e) => toast.error(apiError(e, "Could not save your changes")),
  });

  const missing = [
    !form.positioning.trim() && "what you do",
    form.audience.length === 0 && "who you sell to",
    form.offers.length === 0 && "what you sell",
  ].filter(Boolean) as string[];
  const tooLong = form.positioning.length > MAX_TEXT || form.voice.length > MAX_TEXT;

  const applyDraft = () => {
    if (!draft.data) return;
    const next = fillEmpty(form, normalise(draft.data.suggested));
    const changed = JSON.stringify(next) !== JSON.stringify(form);
    setForm(next);
    toast[changed ? "success" : "info"](changed ? "Empty fields filled. Review them, then save." : "Every field already has your own words; nothing was replaced.");
  };

  const addOffer = (line: string) => {
    if (form.offers.includes(line) || form.offers.length >= 20) return;
    setForm({ ...form, offers: [...form.offers, line] });
  };

  const sources = (draft.data?.sources ?? []).map((s) => SOURCE_LABEL[s]).filter(Boolean);
  const suggestions = (draft.data?.offerings ?? []).map((o) => (o.price_label ? `${o.name} (${o.price_label})` : o.name));

  return (
    <div className="space-y-6 pb-24 md:pb-0">
      <PageHeader
        icon={<Compass />}
        title="About your business"
        description="Your marketing team reads this before writing anything. The clearer it is, the closer the first draft lands."
        actions={
          <Button className="hidden md:inline-flex" disabled={locked || !dirty || tooLong || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "Saving..." : "Save"}
          </Button>
        }
      />

      <GlassPanel>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Database className="size-5" /></div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold">Start from what your business already has</h2>
              <p className="text-sm text-muted-foreground">
                {draft.data
                  ? sources.length
                    ? `Found in ${sources.join(", ")}. Only empty fields are filled.`
                    : "Nothing to suggest yet. Add products in Inventory or POS, or fill the profile first."
                  : "We read your profile, account details and best sellers. Only empty fields are filled; nothing is saved until you save."}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {!draft.data ? (
              <Button variant="outline" disabled={draft.isFetching} onClick={() => setWantDraft(true)}>
                {draft.isFetching ? "Looking..." : "Fill from my business data"}
              </Button>
            ) : (
              <Button variant="outline" onClick={applyDraft}>Fill empty fields</Button>
            )}
            <Button variant="ghost" onClick={() => setInterview((v) => !v)}>
              <MessageSquareText /> {interview ? "Hide the questions" : "Answer five questions"}
            </Button>
          </div>
        </div>
        {draft.isError && <p className="mt-3 text-sm text-destructive">{apiError(draft.error, "Could not gather your business data. Try again.")}</p>}
        {suggestions.length > 0 && (
          <div className="mt-4 border-t border-border pt-4">
            <p className="mb-2 text-sm font-medium">Your products and services</p>
            <ul className="flex flex-wrap gap-1.5">
              {suggestions.map((s) => {
                const added = form.offers.includes(s);
                return (
                  <li key={s}>
                    <button
                      type="button"
                      disabled={added || form.offers.length >= 20}
                      onClick={() => addOffer(s)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm transition-colors",
                        added ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background/70 hover:border-primary/40",
                      )}
                    >
                      {added ? <Check className="size-3.5" /> : <Plus className="size-3.5" />} {s}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </GlassPanel>

      {interview && (
        <BrandInterview
          onDraft={(bc) => {
            // Keep what the team has learned so far; the interview does not know it.
            const next = normalise(bc);
            setForm({ ...next, learnings: form.learnings.length ? form.learnings : next.learnings });
            setInterview(false);
          }}
        />
      )}

      <BrandSuggestionsPanel orgSlug={orgSlug} dirty={dirty} locked={locked} />

      {missing.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          Still missing: {missing.map((m) => <ToneBadge key={m} tone="warning">{m}</ToneBadge>)}
        </p>
      )}

      <GlassPanel title="Positioning and voice">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Field
            label="What you do and why customers pick you"
            htmlFor="bc-pos"
            hint={`${form.positioning.length}/${MAX_TEXT}`}
            error={form.positioning.length > MAX_TEXT ? `Keep it under ${MAX_TEXT} characters.` : undefined}
            action={isDefault("positioning") ? defaultBadge("positioning") : <AIFieldButton field="positioning" form={() => brandFormValues(form)} onResult={(s) => s.text && setForm((f) => ({ ...f, positioning: s.text! }))} />}
          >
            <Textarea id="bc-pos" rows={4} value={form.positioning} readOnly={isDefault("positioning")} placeholder="Handmade shea butter skincare from Kisumu, made in small batches with no added fragrance." onChange={(e) => setForm({ ...form, positioning: e.target.value })} />
          </Field>
          <Field
            label="How you sound"
            htmlFor="bc-voice"
            hint={`${form.voice.length}/${MAX_TEXT}`}
            error={form.voice.length > MAX_TEXT ? `Keep it under ${MAX_TEXT} characters.` : undefined}
            action={isDefault("voice") ? defaultBadge("voice") : <AIFieldButton field="voice" form={() => brandFormValues(form)} onResult={(s) => s.text && setForm((f) => ({ ...f, voice: s.text! }))} />}
          >
            <Textarea id="bc-voice" rows={4} value={form.voice} readOnly={isDefault("voice")} placeholder="Warm, plain and local. Mixes Swahili greetings with English. Never pushy." onChange={(e) => setForm({ ...form, voice: e.target.value })} />
          </Field>
          <Field
            label="Your ads' language"
            hint="New ads start in this language; you can change it on each ad."
            action={isDefault("ad_language") ? defaultBadge("ad_language") : undefined}
          >
            <Select disabled={isDefault("ad_language")} value={form.ad_language || "en"} onValueChange={(v) => setForm({ ...form, ad_language: v as "en" | "sw" | "mix" })}>
              <SelectTrigger aria-label="Your ads' language"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="sw">Swahili</SelectItem>
                <SelectItem value="mix">English + Swahili</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <PrivatePreviewsSetting />
        </div>
      </GlassPanel>

      {/* grid-cols-1 + min-w-0: an implicit grid column would grow to the widest chip's text. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {LISTS.map((l) => (
          <GlassPanel
            key={l.key}
            title={l.label}
            description={l.help}
            className="min-w-0"
            actions={
              // "What has worked before" suggests lessons from this business's own competitors and
              // reference ads (Settings, Competitors), so it is worth pressing once they are set.
              isDefault(l.key) ? defaultBadge(l.key) : (
                <AIFieldButton
                  field={l.key}
                  form={() => brandFormValues(form)}
                  label="Suggest"
                  onResult={(s) => s.items?.length && setForm((f) => ({ ...f, [l.key]: mergeItems(f[l.key], s.items!) }))}
                />
              )
            }
          >
            {l.key === "banned_claims" && (form.shared_banned_claims?.length ?? 0) > 0 && (
              <div className="mb-3 text-sm">
                <p className="font-medium">Always blocked for your kind of business</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                  {form.shared_banned_claims?.map((c) => <li key={c}>{c}</li>)}
                </ul>
                <p className="mt-3 font-medium">Your own</p>
              </div>
            )}
            {/* A shared default is read only until Customise; the disabled fieldset locks its controls. */}
            <fieldset disabled={isDefault(l.key)} className="min-w-0">
              <ListEditor label={l.label.toLowerCase()} value={form[l.key]} placeholder={l.placeholder} onChange={(v) => setForm({ ...form, [l.key]: v })} />
            </fieldset>
          </GlassPanel>
        ))}
        <GlassPanel
          title="Worries buyers have, and your answer"
          description="What stops a customer from buying and how you answer it. The weekly market research suggests some for you to approve."
          className="min-w-0"
          actions={isDefault("objections") ? defaultBadge("objections") : undefined}
        >
          <fieldset disabled={isDefault("objections")} className="min-w-0">
            <ListEditor
              label="worries and answers"
              value={form.objections ?? []}
              maxItems={20}
              placeholder="Worried about late delivery? We confirm a delivery time on WhatsApp."
              onChange={(v) => setForm({ ...form, objections: v })}
            />
          </fieldset>
        </GlassPanel>
      </div>

      <GlassPanel
        title="People in your videos"
        description="Video ads give their actors names. Choose which names fit your business; saved with the rest of this page."
        actions={isDefault("actor_name_style") ? defaultBadge("actor_name_style") : undefined}
      >
        <fieldset disabled={isDefault("actor_name_style")} className="min-w-0">
          <ActorNamesFields
            idPrefix="bc-actor"
            value={{ actor_name_style: form.actor_name_style, actor_names: form.actor_names }}
            onChange={(v) => setForm({ ...form, ...v })}
          />
        </fieldset>
      </GlassPanel>

      <GlassPanel
        title="Brand images"
        description="Three to five pictures of your business: the shop, your team, your products in use. Video ads and presenter videos need them. They stay private to your business."
      >
        <BrandImagesPanel />
      </GlassPanel>

      <StorageUsageCard />

      <GlassPanel
        title="Screenshots of your app"
        description="When a video scene shows a laptop, tablet, till or phone, your real screen goes on it. We never draw an invented screen. No screenshots, nothing changes."
      >
        <ScreenshotsPanel />
      </GlassPanel>

      <GlassPanel
        title="Brand faces"
        description="Let your AI presenter look like people in your own pictures who agreed. Each person is a consent record you can end at any time."
      >
        <BrandFacesPanel />
      </GlassPanel>

      <AILabelPanel />

      {dirty && (
        <div className="glass-strong fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 rounded-2xl p-3 shadow-lift md:sticky md:inset-x-auto md:bottom-4">
          <p className="text-sm font-medium">You have unsaved changes</p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setForm(saved)}>Undo</Button>
            <Button disabled={locked || tooLong || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving..." : "Save"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Brand context: what every member of the marketing team reads before writing.
 * Stored in Tenant.metadata.marketing_context by marketflow-api (marketingos is the only writer).
 */
export default function MarketingContextPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const qc = useQueryClient();
  const ctxQ = useQuery({ queryKey: ["os-brand-context", orgSlug], queryFn: marketingOsApi.brandContext });
  const settingsQ = useQuery({ queryKey: ["os-settings", orgSlug], queryFn: marketingOsApi.settings });

  const brief = useMutation({
    mutationFn: (on: boolean) => marketingOsApi.saveSettings({ daily_brief: on }),
    onSuccess: (saved) => {
      qc.setQueryData(["os-settings", orgSlug], saved);
      toast.success(saved.daily_brief ? "Morning brief turned on" : "Morning brief turned off");
    },
    onError: (e) => toast.error(apiError(e, "Could not change the morning brief")),
  });
  const summaries = useMutation({
    mutationFn: (on: boolean) => marketingOsApi.saveSettings({ chat_summaries: on }),
    onSuccess: (saved) => {
      qc.setQueryData(["os-settings", orgSlug], saved);
      toast.success(saved.chat_summaries === false ? "Chat summaries turned off" : "Chat summaries turned on");
    },
    onError: (e) => toast.error(apiError(e, "Could not change the chat summaries")),
  });
  // Vera's voice: the platform's until the business picks its own; picking the platform's again
  // drops the business's own row (marketflow-api saveVoice).
  const voice: VeraVoice = settingsQ.data?.vera_voice ?? settingsQ.data?.vera_voice_platform ?? { humour: "light", mirror_language: true };
  const saveVoice = useMutation({
    mutationFn: (v: VeraVoice) => marketingOsApi.saveSettings({ vera_voice: v }),
    onSuccess: (saved) => {
      qc.setQueryData(["os-settings", orgSlug], saved);
      toast.success("Vera's voice saved");
    },
    onError: (e) => toast.error(apiError(e, "Could not change Vera's voice")),
  });

  if (ctxQ.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-16 animate-pulse rounded-2xl bg-muted" />
        <div className="glass h-40 animate-pulse rounded-[1.25rem]" />
        <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="glass h-36 animate-pulse rounded-[1.25rem]" />)}</div>
      </div>
    );
  }
  if (ctxQ.isError) return <ErrorState message={apiError(ctxQ.error, "Could not load your business details")} onRetry={() => void ctxQ.refetch()} />;

  const saved = normalise(ctxQ.data);
  return (
    <div className="space-y-6">
      {/* Keyed on the saved value so a save or refetch resets the form to what the server holds. */}
      <BrandForm key={JSON.stringify(saved)} saved={saved} orgSlug={orgSlug} />
      <AdminOnly>
      <GlassPanel>
        <div className="flex items-start justify-between gap-6">
          <div>
            <p className="text-sm font-medium">Morning brief by email</p>
            <p className="mt-1 text-sm text-muted-foreground">
              At 6:30 each morning, admins get one page: yesterday&apos;s customers, leads and spend against the 7-day average, and the three changes worth acting on.
            </p>
          </div>
          <Switch
            checked={settingsQ.data?.daily_brief ?? true}
            disabled={settingsQ.isLoading || brief.isPending}
            onCheckedChange={(v: boolean) => brief.mutate(v)}
            aria-label="Morning brief by email"
          />
        </div>
      </GlassPanel>
      <GlassPanel>
        <div className="flex items-start justify-between gap-6">
          <div>
            <p className="text-sm font-medium">Vera chat summaries by email</p>
            <p className="mt-1 text-sm text-muted-foreground">
              When a visitor&apos;s chat with Vera on your website goes quiet for 30 minutes, admins get the whole conversation, the visitor&apos;s details, and what to do next.
            </p>
          </div>
          <Switch
            checked={settingsQ.data?.chat_summaries ?? true}
            disabled={settingsQ.isLoading || summaries.isPending}
            onCheckedChange={(v: boolean) => summaries.mutate(v)}
            aria-label="Vera chat summaries by email"
          />
        </div>
      </GlassPanel>
      <GlassPanel>
        <p className="text-sm font-medium">Vera&apos;s voice</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Vera follows each visitor&apos;s tone and never repeats her own lines. Choose whether she jokes back when a visitor is relaxed, and whether she mixes English and Swahili when they do.
        </p>
        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-6">
            <p className="text-sm">Light humour</p>
            <Switch
              checked={voice.humour === "light"}
              disabled={settingsQ.isLoading || saveVoice.isPending}
              onCheckedChange={(v: boolean) => saveVoice.mutate({ ...voice, humour: v ? "light" : "off" })}
              aria-label="Light humour"
            />
          </div>
          <div className="flex items-center justify-between gap-6">
            <p className="text-sm">Reply in the visitor&apos;s mix of English and Swahili</p>
            <Switch
              checked={voice.mirror_language}
              disabled={settingsQ.isLoading || saveVoice.isPending}
              onCheckedChange={(v: boolean) => saveVoice.mutate({ ...voice, mirror_language: v })}
              aria-label="Reply in the visitor's mix of English and Swahili"
            />
          </div>
        </div>
      </GlassPanel>
      {settingsQ.data?.sales_play && (
        <SalesPlayPanel key={JSON.stringify(settingsQ.data.sales_play)} saved={settingsQ.data.sales_play} inherited={settingsQ.data.sales_play_inherited} orgSlug={orgSlug} />
      )}
      <ContactProfilesPanel settings={settingsQ.data} loading={settingsQ.isLoading} orgSlug={orgSlug} />
      {settingsQ.isSuccess && <CompetitorsPanel key={(settingsQ.data?.competitors ?? []).join("|")} saved={settingsQ.data?.competitors ?? []} orgSlug={orgSlug} />}
      {settingsQ.isSuccess && (
        <MarketResearchPanel
          key={JSON.stringify([settingsQ.data?.reference_ads ?? [], settingsQ.data?.customer_complaints ?? []])}
          savedAds={settingsQ.data?.reference_ads ?? []}
          savedComplaints={settingsQ.data?.customer_complaints ?? []}
          orgSlug={orgSlug}
        />
      )}
      </AdminOnly>
    </div>
  );
}

// Server limits (marketflow-api marketingos/market_signals.go).
const MAX_REFERENCE_ADS = 20;
const MAX_REFERENCE_NOTES = 300;
const MAX_COMPLAINTS = 20;
const MAX_COMPLAINT = 200;

const PLATFORM_ITEMS: Record<ReferencePlatform, string> = { meta: "Facebook or Instagram", tiktok: "TikTok", youtube: "YouTube", google: "Google", other: "Other" };

const NEW_AD: ReferenceAd = { url: "", platform: "meta", notes: "" };

/** Searches public reviews of similar businesses. The owner adds only the themes they agree with. */
function ComplaintFinder({ added, full, onAdd, orgSlug }: { added: string[]; full: boolean; onAdd: (text: string) => void; orgSlug: string }) {
  const qc = useQueryClient();
  // The onboarding search (run once, automatically) fills the box and the first results, so the
  // owner only confirms. A new search replaces them.
  const researchQ = useQuery({ queryKey: ["market-research", orgSlug], queryFn: marketingOsApi.research });
  const suggested = researchQ.data?.suggestions;
  const [typed, setQuery] = useState<string | null>(null);
  const query = typed ?? suggested?.query ?? "";
  const find = useMutation({ mutationFn: () => marketingOsApi.findComplaints(query.trim()) });
  const fromOnboarding = !find.data && suggested?.status === "ready";
  const themes = (find.data?.themes ?? (fromOnboarding ? suggested?.themes : null)) ?? [];
  const places = (find.data?.places ?? (fromOnboarding ? suggested?.places : null)) ?? [];
  // Similar businesses from the same search, saved straight onto the competitor list. The website
  // is preferred: the weekly ad scan matches advertisers by domain more reliably than by name.
  const settingsQ = useQuery({ queryKey: ["os-settings", orgSlug], queryFn: marketingOsApi.settings });
  const tracked = settingsQ.data?.competitors ?? [];
  const track = useMutation({
    mutationFn: (entry: string) => marketingOsApi.saveSettings({ competitors: [...tracked, entry].slice(0, MAX_COMPETITORS) }),
    onSuccess: (s) => {
      qc.setQueryData(["os-settings", orgSlug], s);
      toast.success("Added to your competitors. The weekly scan will look for their ads.");
    },
    onError: (e) => toast.error(apiError(e, "Could not add the competitor")),
  });
  const entryFor = (p: { name: string; website?: string }) => (p.website ? new URL(p.website).hostname.replace(/^www\./, "") : p.name);
  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <Field label="Find what customers complain about" htmlFor="mf-find-complaints" hint="Describe your kind of business and town. We read public reviews of similar businesses and list them so you can track your competitors. A new search uses 1 AI credit.">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input id="mf-find-complaints" className="min-w-0 flex-1" maxLength={120} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Coding classes for kids in Kisumu" />
          <Button size="sm" variant="outline" className="h-10" disabled={find.isPending || !query.trim()} onClick={() => find.mutate()}>
            {find.isPending ? "Searching..." : "Search reviews"}
          </Button>
        </div>
      </Field>
      {find.isError && (
        <p role="alert" className="text-sm text-destructive">
          {apiError(find.error, "The search failed. Try again later.")}
        </p>
      )}
      {fromOnboarding && (themes.length > 0 || places.length > 0) && (
        <p className="text-xs text-muted-foreground">We searched this when you set up your brand. Add what rings true; nothing is used until you do.</p>
      )}
      {!find.data && suggested?.status === "no_credits" && (
        <p className="text-xs text-muted-foreground">We could not search your market at setup because there were no AI credits to spend. A free trial includes none; your plan&apos;s credits start with your first payment, or you can buy a bundle on your billing page. We search again the next time you save your brand, or search here once you have credits.</p>
      )}
      {find.isSuccess && themes.length === 0 && <p className="text-sm text-muted-foreground">No low reviews found for that search. Try a broader description.</p>}
      {themes.length > 0 && (
        <ul className="space-y-2">
          {themes.map((t) => {
            const inList = added.includes(t.description);
            return (
              <li key={t.key} className="flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {t.description} <span className="font-normal text-muted-foreground">({t.count})</span>
                  </p>
                  {t.example && <p className="text-xs text-muted-foreground">&ldquo;{t.example}&rdquo;</p>}
                </div>
                <Button size="sm" variant="ghost" className="shrink-0" disabled={inList || full} onClick={() => onAdd(t.description)}>
                  {inList ? <Check /> : <Plus />} {inList ? "Added" : "Add"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {places.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-sm font-medium">Similar businesses nearby</p>
          <p className="text-xs text-muted-foreground">Track the ones you compete with, and the weekly scan looks for their longest running ads.</p>
          <ul className="space-y-1">
            {places.map((p) => {
              const entry = entryFor(p);
              const isTracked = tracked.some((t) => t.toLowerCase() === entry.toLowerCase());
              return (
                <li key={`${p.name}-${entry}`} className="flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[p.website ? entry : null, p.rating ? `${p.rating.toFixed(1)} stars` : null, p.reviews ? `${p.reviews} reviews` : null].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="shrink-0"
                    disabled={isTracked || track.isPending || tracked.length >= MAX_COMPETITORS}
                    onClick={() => track.mutate(entry)}
                  >
                    {isTracked ? <Check /> : <Plus />} {isTracked ? "Tracked" : "Track"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

const MAX_COMPETITORS = 10;

/** Find, Flip, Fix inputs: ads that already sell in this market and what customers complain about. */
function MarketResearchPanel({ savedAds, savedComplaints, orgSlug }: { savedAds: ReferenceAd[]; savedComplaints: string[]; orgSlug: string }) {
  const qc = useQueryClient();
  const [ads, setAds] = useState<ReferenceAd[]>(savedAds);
  const [complaints, setComplaints] = useState<string[]>(savedComplaints);
  const save = useMutation({
    mutationFn: () =>
      marketingOsApi.saveSettings({
        reference_ads: ads.filter((a) => a.url.trim() || a.notes.trim()),
        customer_complaints: complaints,
      }),
    onSuccess: (s) => {
      qc.setQueryData(["os-settings", orgSlug], s);
      toast.success("Saved. New ads and scripts will learn from these.");
    },
    onError: (e) => toast.error(apiError(e, "Could not save the market research")),
  });
  const update = (i: number, patch: Partial<ReferenceAd>) => setAds((list) => list.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  return (
    <GlassPanel
      title="What already sells"
      description="Ads you have seen working, and what customers in your market complain about. The team keeps what works, changes the angle for your customers, and answers a complaint only with something you really do. It never copies an ad's words or names another business."
    >
      <div className="space-y-5">
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Reference ads</legend>
          <p className="text-xs text-muted-foreground">
            Paste the link from the Meta Ad Library, TikTok Creative Center or anywhere else, and note what makes it work: the hook, who speaks, how it ends.
          </p>
          {ads.map((a, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  className="min-w-0 flex-1"
                  type="url"
                  inputMode="url"
                  value={a.url}
                  onChange={(e) => update(i, { url: e.target.value })}
                  placeholder="https://www.facebook.com/ads/library/?id=..."
                  aria-label={`Reference ad ${i + 1} link`}
                />
                <Select items={PLATFORM_ITEMS} value={a.platform} onValueChange={(v) => v && update(i, { platform: v as ReferencePlatform })}>
                  <SelectTrigger className="h-10 sm:w-48" aria-label={`Reference ad ${i + 1} platform`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PLATFORM_ITEMS) as ReferencePlatform[]).map((p) => (
                      <SelectItem key={p} value={p}>
                        {PLATFORM_ITEMS[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Textarea
                rows={2}
                maxLength={MAX_REFERENCE_NOTES}
                value={a.notes}
                onChange={(e) => update(i, { notes: e.target.value })}
                placeholder="A mother talks to camera about screen time, then shows her child's project"
                aria-label={`Reference ad ${i + 1} notes`}
              />
              <Button size="sm" variant="ghost" onClick={() => setAds((list) => list.filter((_, j) => j !== i))}>
                <Trash2 /> Remove
              </Button>
            </div>
          ))}
          <Button size="sm" variant="outline" disabled={ads.length >= MAX_REFERENCE_ADS} onClick={() => setAds((list) => [...list, { ...NEW_AD }])}>
            <Plus /> Add a reference ad
          </Button>
        </fieldset>
        <ComplaintFinder
          orgSlug={orgSlug}
          added={complaints}
          full={complaints.length >= MAX_COMPLAINTS}
          onAdd={(text) => setComplaints((list) => (list.includes(text) ? list : [...list, text]))}
        />
        <Field label="What customers complain about" htmlFor="mf-complaints" hint="One complaint per item, in your customers' words, for example about other shops or the market in general.">
          <ListEditor
            id="mf-complaints"
            value={complaints}
            onChange={setComplaints}
            maxItems={MAX_COMPLAINTS}
            maxLength={MAX_COMPLAINT}
            placeholder="Deliveries take days and nobody answers on WhatsApp"
            label="Complaint"
          />
        </Field>
        <Button size="sm" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving..." : "Save market research"}
        </Button>
      </div>
    </GlassPanel>
  );
}

/** Competitors the weekly ad scan looks up; their long-running ads teach the Ads Specialist. */
function CompetitorsPanel({ saved, orgSlug }: { saved: string[]; orgSlug: string }) {
  const qc = useQueryClient();
  const [text, setText] = useState(saved.join("\n"));
  const save = useMutation({
    mutationFn: () =>
      marketingOsApi.saveSettings({ competitors: text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, MAX_COMPETITORS) }),
    onSuccess: (s) => {
      qc.setQueryData(["os-settings", orgSlug], s);
      toast.success("Competitors saved. They are scanned once a week.");
    },
    onError: (e) => toast.error(apiError(e, "Could not save the competitors")),
  });
  return (
    <GlassPanel title="Competitors" description="Up to 10, one per line: a business name, its website, or its Google advertiser id. Each week we look for their ads that have run longest.">
      <div className="space-y-3">
        <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={"rival.co.ke\nAnother Shop"} aria-label="Competitors" />
        <Button size="sm" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving..." : "Save competitors"}
        </Button>
      </div>
    </GlassPanel>
  );
}

const SUGGESTION_FIELD: Record<BrandSuggestion["field"], string> = {
  positioning: "Replaces your positioning",
  offers: "Adds to what you sell",
  objections: "Adds a buyer worry and your answer",
  proof: "Adds proof worth collecting",
};

/**
 * Brand context edits the weekly market research proposes (marketflow-api brand_suggestions.go).
 * Approve merges one into the brand context through the normal save; Dismiss drops it for good.
 */
function BrandSuggestionsPanel({ orgSlug, dirty, locked }: { orgSlug: string; dirty: boolean; locked: boolean }) {
  const qc = useQueryClient();
  const listQ = useQuery({ queryKey: ["os-brand-suggestions", orgSlug], queryFn: marketingOsApi.brandSuggestions });
  const resolve = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      approve ? marketingOsApi.approveBrandSuggestion(id) : marketingOsApi.dismissBrandSuggestion(id).then(() => null),
    onSuccess: (next, { approve }) => {
      if (next) qc.setQueryData(["os-brand-context", orgSlug], next);
      void qc.invalidateQueries({ queryKey: ["os-brand-suggestions", orgSlug] });
      toast.success(approve ? "Added to your business details" : "Suggestion dismissed");
    },
    onError: (e) => toast.error(apiError(e, "Could not update the suggestion")),
  });
  const list = listQ.data ?? [];
  if (list.length === 0) return null;
  return (
    <GlassPanel
      title="Suggestions from your market research"
      description="Each week we compare what competitors' longest running ads and customer reviews show with what you wrote here. Only ideas you do not have yet appear here."
    >
      {dirty && <p className="mb-3 text-sm text-muted-foreground">Save or undo your changes first; approving a suggestion saves this page.</p>}
      <ul className="space-y-3">
        {list.map((s) => (
          <li key={s.id} className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{SUGGESTION_FIELD[s.field] ?? s.field}</p>
              <p className="text-sm">{s.text}</p>
              {s.reason && <p className="mt-1 text-xs text-muted-foreground">From: {s.reason}</p>}
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" disabled={locked || dirty || resolve.isPending} onClick={() => resolve.mutate({ id: s.id, approve: true })}>
                <Check /> Approve
              </Button>
              <Button size="sm" variant="ghost" disabled={locked || resolve.isPending} onClick={() => resolve.mutate({ id: s.id, approve: false })}>
                Dismiss
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </GlassPanel>
  );
}
