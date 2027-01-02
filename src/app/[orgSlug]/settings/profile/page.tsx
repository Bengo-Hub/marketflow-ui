"use client";

import { HQ_ADDRESS_URL } from "@/lib/urls";
import { useMemo, useState } from "react";
import { useBrandDraft } from "@/hooks/use-onboarding";
import type { BrandDraft } from "@/lib/api/onboarding";
import { CheckCircle2, CircleAlert, ExternalLink, Info, Save, UserCircle } from "lucide-react";
import { PhoneInputField, CountrySelect } from "@bengo-hub/shared-ui-lib/contact";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, Field, GlassPanel, PageHeader } from "@/components/ui-kit";
import { FeaturedProductsCurator } from "@/components/public-profile/offerings-editor";
import { AIFieldButton } from "@/components/marketing-os/ai-field-button";
import { BusinessTypePicker } from "@/components/business-type-picker";
import { businessTypeChosen, changedBusinessType, initialBusinessType } from "@/lib/business-types";
import { usePublicLink } from "@/hooks/use-public-link";
import { useTenantProfile, useUpdateTenantProfile } from "@/hooks/use-tenant-profile";
import type { Offering, PublicMetadata, Socials } from "@/lib/api/public";
import type { TenantProfile, TenantProfileUpdate } from "@/lib/api/tenant-profile";
import { CurrencySelect } from "@/components/money/currency-select";

/** The public metadata keys this form edits (marketflow-api tenant.PublicMetadataKeys). */
type Meta = Pick<
  PublicMetadata,
  "tagline" | "bio" | "story" | "video_url" | "logo_url" | "cover_url" | "contact_email" | "booking_enabled" | "brand_primary_color" | "opportunity_text"
> & {
  socials: Socials;
  offerings: Offering[];
  /** Private: where the business is, so its ads show scenes from its own town. */
  business_address?: string;
  business_city?: string;
  /** The business's own privacy policy, shown on its Meta lead forms. */
  privacy_url?: string;
  /** Private: how the business name is said aloud, so its ad voice-overs say it right. */
  brand_say?: string;
  /** Who the chat assistant introduces itself as (marketflow-api assistant.MetaKey). */
  assistant_name?: string;
};

const SOCIALS: Array<{ key: keyof Socials; label: string }> = [
  { key: "facebook", label: "Facebook" },
  { key: "instagram", label: "Instagram" },
  { key: "tiktok", label: "TikTok" },
  { key: "youtube", label: "YouTube" },
  { key: "website", label: "Website" },
];

const isHttp = (v?: string) => !v || /^https?:\/\/\S+$/i.test(v.trim());

export default function ProfileSettingsPage() {
  const { data, isLoading, error, refetch, dataUpdatedAt } = useTenantProfile();
  // A failed or slow draft only means nothing is prefilled; it never blocks the form for long.
  const draft = useBrandDraft(true);
  if (error) return <ErrorState message="Could not load your profile." onRetry={() => void refetch()} />;
  if (isLoading || !data || draft.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4" aria-busy>
        {[0, 1, 2].map((i) => (
          <div key={i} className="glass h-48 animate-pulse rounded-[1.25rem]" />
        ))}
      </div>
    );
  }
  // Remount the form when fresh data arrives, so its fields start from the saved values.
  return <ProfileForm key={dataUpdatedAt} data={data} draft={draft.data} />;
}

function initialMeta(data: TenantProfile): Meta {
  const m = data.metadata ?? {};
  return {
    tagline: m.tagline,
    bio: m.bio,
    story: m.story,
    video_url: m.video_url,
    logo_url: m.logo_url,
    cover_url: m.cover_url,
    contact_email: m.contact_email,
    booking_enabled: m.booking_enabled,
    brand_primary_color: m.brand_primary_color,
    opportunity_text: m.opportunity_text,
    business_address: m.business_address as string | undefined,
    business_city: m.business_city as string | undefined,
    privacy_url: m.privacy_url as string | undefined,
    brand_say: m.brand_say as string | undefined,
    assistant_name: m.assistant_name as string | undefined,
    socials: (m.socials as Socials) ?? {},
    offerings: Array.isArray(m.offerings) ? (m.offerings as Offering[]) : [],
  };
}

/**
 * Fills only the empty fields from what the business already has: the account (auth-api, cached
 * in marketflow-api), the brand context, catalogue and website. Nothing is saved until the owner
 * saves, and the page says which fields were filled.
 */
function prefillFrom(data: TenantProfile, draft?: BrandDraft) {
  const meta = initialMeta(data);
  let whatsapp = data.whatsapp_number ?? "";
  const filled: string[] = [];
  const p = draft?.profile ?? {};
  const positioning = draft?.suggested?.positioning?.trim();
  if (!meta.bio && positioning) (meta.bio = positioning), filled.push("Bio");
  if (!meta.logo_url && p.logo_url) (meta.logo_url = p.logo_url), filled.push("Logo");
  if (!meta.contact_email && p.contact_email) (meta.contact_email = p.contact_email), filled.push("Email");
  if (!meta.brand_primary_color && p.brand_primary_color) (meta.brand_primary_color = p.brand_primary_color), filled.push("Brand colour");
  if (!meta.socials.website && p.website) (meta.socials = { ...meta.socials, website: p.website }), filled.push("Website");
  if (!whatsapp && p.whatsapp_number) (whatsapp = p.whatsapp_number), filled.push("WhatsApp number");
  return { meta, whatsapp, filled };
}

function ProfileForm({ data, draft }: { data: TenantProfile; draft?: BrandDraft }) {
  const save = useUpdateTenantProfile();
  const [prefill] = useState(() => prefillFrom(data, draft));
  const filled = prefill.filled;
  const typeChosen = businessTypeChosen(data.metadata);
  const [form, setForm] = useState<Required<Omit<TenantProfileUpdate, "metadata">>>({
    name: data.name ?? "",
    whatsapp_number: prefill.whatsapp,
    fbo_distrib_id: data.fbo_distrib_id ?? "",
    flp_store_code: data.flp_store_code ?? "",
    flp_language: data.flp_language ?? "",
    country: data.country ?? "",
    business_type: initialBusinessType(data.business_type, typeChosen),
  });
  const [meta, setMeta] = useState<Meta>(prefill.meta);
  // The owner's own currency (metadata.currency); empty follows the country, then the platform.
  const ownCurrency = typeof data.metadata?.currency === "string" ? data.metadata.currency : "";
  const [currency, setCurrency] = useState(ownCurrency);

  const isFLP = data.business_type === "flp";
  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = "Enter your business name.";
    for (const k of ["video_url", "logo_url", "cover_url"] as const) if (!isHttp(meta[k])) e[k] = "Use a full link starting with https://";
    if (meta.contact_email && !/^\S+@\S+\.\S+$/.test(meta.contact_email)) e.contact_email = "Enter a valid email address.";
    if (meta.privacy_url?.trim() && !/^https:\/\/\S+$/i.test(meta.privacy_url.trim())) e.privacy_url = "Use a full link starting with https://";
    if (meta.assistant_name?.trim() && !/^[\p{L}\p{M} .'’-]+$/u.test(meta.assistant_name.trim())) e.assistant_name = "Use letters only.";
    for (const s of SOCIALS) if (!isHttp(meta.socials[s.key])) e[`social_${s.key}`] = "Use a full link starting with https://";
    return e;
  }, [form, meta]);

  const missing = [
    !form.whatsapp_number && !meta.contact_email ? "WhatsApp number or email" : null,
    !meta.bio ? "Bio" : null,
    !meta.logo_url ? "Logo" : null,
    // No tenant declares products: Forever tenants show the seeded Forever products and need only
    // a distributor ID to link them to their own shop; others sell from their own catalogue.
    isFLP && !form.fbo_distrib_id && !/^\d{8,}$/.test(data.slug) ? "Distributor ID" : null,
    isFLP && meta.offerings.length > 0 && meta.offerings.every((o) => o.hidden) ? "At least one product shown" : null,
  ].filter(Boolean) as string[];
  const publicLink = usePublicLink(data.slug);
  const url = publicLink?.href ?? null;
  const hasErrors = Object.keys(errors).length > 0;
  const setM = (patch: Partial<Meta>) => setMeta((m) => ({ ...m, ...patch }));
  // What "Generate with AI" reads: the profile as the owner has it now.
  const profileValues = () => ({ name: form.name, tagline: meta.tagline ?? "", bio: meta.bio ?? "", story: meta.story ?? "", country: form.country });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasErrors) return;
    const socials = Object.fromEntries(Object.entries(meta.socials).filter(([, v]) => v && v.trim()));
    save.mutate({
      ...form,
      // Sent only when changed, so a legacy stored value never blocks a profile save.
      business_type: changedBusinessType(data.business_type, form.business_type, typeChosen),
      // Offerings are only the Forever tenant's seeded list (shown, hidden, ordered); nothing
      // else writes them, so other tenants never send a list.
      metadata: {
        ...(isFLP ? { ...meta, socials } : { ...withoutOfferings(meta), socials }),
        // Sent only when changed; null goes back to the country or platform default.
        ...(currency !== ownCurrency ? { currency: currency || null } : {}),
      },
    });
  };

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-4xl space-y-6" noValidate>
      <PageHeader
        icon={<UserCircle />}
        title="Your public page"
        description={
          url ? (
            <>
              {isFLP ? "Your page lives at " : "Customers who find you through MarketFlow go to "}
              <a href={url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
                {isFLP ? `/p/${data.slug}` : url.replace(/^https?:\/\//, "")}
              </a>
            </>
          ) : (
            "Add your website in your Codevertex account, or open your storefront in Ordering, to give customers a link."
          )
        }
        actions={
          url ? (
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-background/70 px-4 text-sm font-medium hover:bg-muted">
              <ExternalLink className="h-4 w-4" />
              {isFLP ? "View page" : `Open ${publicLink?.label.toLowerCase()}`}
            </a>
          ) : undefined
        }
      />

      {filled.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-info/25 bg-info/10 p-4 text-sm">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-info" />
          <p className="text-foreground">
            We filled {filled.join(", ")} from your account and business data. Check {filled.length > 1 ? "them" : "it"}, then save.
          </p>
        </div>
      )}

      {missing.length > 0 ? (
        <div className="flex items-start gap-3 rounded-2xl border border-warning/25 bg-warning/10 p-4 text-sm">
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <div>
            <p className="font-medium text-foreground">Your page is missing: {missing.join(", ")}.</p>
            <p className="mt-0.5 text-muted-foreground">Complete pages get more enquiries.</p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-2xl border border-success/25 bg-success/10 p-4 text-sm text-foreground">
          <CheckCircle2 className="h-5 w-5 text-success" />
          Your page has everything it needs.
        </div>
      )}

      <GlassPanel title="Type of business" description="Your ads, captions, posts and assistant follow the advertising rules for this type.">
        <BusinessTypePicker name="pf-business-type" value={form.business_type} onChange={(business_type) => setForm({ ...form, business_type })} />
      </GlassPanel>

      <GlassPanel title="About you" description="The top of your public page.">
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Business name" required error={errors.name} htmlFor="pf-name">
            <Input id="pf-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="How to say your business name" hint="Spell it the way it sounds, so your video ads say it right. Leave it empty if it reads plainly." htmlFor="pf-brand-say">
            <Input id="pf-brand-say" maxLength={60} value={meta.brand_say ?? ""} onChange={(e) => setM({ brand_say: e.target.value })} placeholder="For example: Code-ver-tex" />
          </Field>
          <Field
            label="Name in your chat"
            hint={data.assistant ? <>Your chat says: <span className="font-medium text-foreground">I&apos;m {data.assistant.line}</span>. Type another name to change who speaks.</> : "Who your chat introduces itself as."}
            error={errors.assistant_name}
            htmlFor="pf-assistant-name"
          >
            <Input id="pf-assistant-name" maxLength={40} value={meta.assistant_name ?? ""} onChange={(e) => setM({ assistant_name: e.target.value })} placeholder={data.assistant?.name ?? "Vera"} />
          </Field>
          <Field label="Tagline" hint="A few words under your name." htmlFor="pf-tagline" action={<AIFieldButton field="tagline" form={profileValues} onResult={(s) => s.text && setM({ tagline: s.text })} />}>
            <Input id="pf-tagline" maxLength={80} value={meta.tagline ?? ""} onChange={(e) => setM({ tagline: e.target.value })} placeholder={isFLP ? "For example: Forever Business Owner" : "For example: Bridal and events makeup in Nairobi"} />
          </Field>
          <Field label="Bio" hint="Two or three sentences about you and what you offer." className="md:col-span-2" htmlFor="pf-bio" action={<AIFieldButton field="bio" form={profileValues} onResult={(s) => s.text && setM({ bio: s.text })} />}>
            <Textarea id="pf-bio" rows={3} value={meta.bio ?? ""} onChange={(e) => setM({ bio: e.target.value })} />
          </Field>
          <Field label={isFLP ? "Your Forever story" : "Your story"} hint="Shown next to your video. Leave a blank line between paragraphs." className="md:col-span-2" htmlFor="pf-story" action={<AIFieldButton field="story" form={profileValues} onResult={(s) => s.text && setM({ story: s.text })} />}>
            <Textarea id="pf-story" rows={5} value={meta.story ?? ""} onChange={(e) => setM({ story: e.target.value })} />
          </Field>
          <Field label="Video link" hint="A YouTube or Vimeo link." error={errors.video_url} className="md:col-span-2" htmlFor="pf-video">
            <Input id="pf-video" inputMode="url" value={meta.video_url ?? ""} onChange={(e) => setM({ video_url: e.target.value })} placeholder="https://www.youtube.com/watch?v=..." />
          </Field>
        </div>
      </GlassPanel>

      {isFLP ? (
        <GlassPanel title="Featured products" description="Your Forever products, each linked to your own Forever shop. Choose which to show and in what order.">
          <FeaturedProductsCurator value={meta.offerings} onChange={(offerings) => setM({ offerings })} />
        </GlassPanel>
      ) : (
        <GlassPanel title="Products and services" description="Nothing to add here.">
          <p className="text-sm text-muted-foreground">
            MarketFlow reads what you sell from your own records: your catalogue in Inventory, your promotions in POS and your
            storefront. Keep them up to date there and your assistant, posters and ads use them.
          </p>
        </GlassPanel>
      )}

      <GlassPanel title="Contact and booking">
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="WhatsApp number" hint="Visitors chat with you here.">
            <PhoneInputField value={form.whatsapp_number} onChange={(v) => setForm({ ...form, whatsapp_number: v })} />
          </Field>
          <Field label="Country">
            <CountrySelect value={form.country} onChange={(v) => setForm({ ...form, country: v })} />
          </Field>
          <Field
            label="Currency"
            htmlFor="pf-currency"
            hint={`Budgets, prices and reports show in this currency. Leave it on the default to follow your country${data.currency && data.currency_source !== "tenant" ? ` (now ${data.currency})` : ""}.`}
          >
            <CurrencySelect id="pf-currency" value={currency} onChange={setCurrency} emptyLabel="Default for my country" />
          </Field>
          <Field label="Contact email" hint="Shown when there is no WhatsApp number." error={errors.contact_email} htmlFor="pf-email">
            <Input id="pf-email" type="email" autoComplete="email" value={meta.contact_email ?? ""} onChange={(e) => setM({ contact_email: e.target.value })} />
          </Field>
          <Field label="Your privacy policy link" hint="Your own business's policy. Meta shows it on your lead forms, and the Boost form fills it in." error={errors.privacy_url} htmlFor="pf-privacy">
            <Input id="pf-privacy" type="url" maxLength={500} placeholder="https://" value={meta.privacy_url ?? ""} onChange={(e) => setM({ privacy_url: e.target.value })} />
          </Field>
          <Field label="Business address" hint={<>Your head office address on your <a href={HQ_ADDRESS_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">account</a> is used first; this private copy is used only when it has none.</>} htmlFor="pf-address">
            <Input id="pf-address" maxLength={200} autoComplete="street-address" value={meta.business_address ?? ""} onChange={(e) => setM({ business_address: e.target.value })} placeholder="Building, street and area" />
          </Field>
          <Field label="Town or city" htmlFor="pf-city">
            <Input id="pf-city" maxLength={80} autoComplete="address-level2" value={meta.business_city ?? ""} onChange={(e) => setM({ business_city: e.target.value })} />
          </Field>
          <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-background/60 p-4">
            <div>
              <p className="text-sm font-medium">Online booking</p>
              <p className="text-xs text-muted-foreground">Visitors pick a free time from your connected Google Calendar.</p>
            </div>
            <Switch checked={meta.booking_enabled !== false} onCheckedChange={(v) => setM({ booking_enabled: v })} aria-label="Online booking" />
          </div>
        </div>
      </GlassPanel>

      <GlassPanel title="Look and links">
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Logo link" hint="A square image works best." error={errors.logo_url} htmlFor="pf-logo">
            <Input id="pf-logo" inputMode="url" value={meta.logo_url ?? ""} onChange={(e) => setM({ logo_url: e.target.value })} placeholder="https://..." />
          </Field>
          <Field label="Cover photo link" hint="A wide photo for the top of the page." error={errors.cover_url} htmlFor="pf-cover">
            <Input id="pf-cover" inputMode="url" value={meta.cover_url ?? ""} onChange={(e) => setM({ cover_url: e.target.value })} placeholder="https://..." />
          </Field>
          <Field
            label="Page colour"
            hint="Your workspace uses the colour set in your Codevertex account; this one only changes the public page."
            htmlFor="pf-color"
          >
            <div className="flex items-center gap-3">
              <input
                id="pf-color"
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(meta.brand_primary_color ?? "") ? meta.brand_primary_color : "#9100b0"}
                onChange={(e) => setM({ brand_primary_color: e.target.value })}
                className="h-10 w-14 cursor-pointer rounded-xl border border-input bg-background p-1"
              />
              {meta.brand_primary_color && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setM({ brand_primary_color: "" })}>
                  Use account colour
                </Button>
              )}
            </div>
          </Field>
          {SOCIALS.map((s) => (
            <Field key={s.key} label={s.label} error={errors[`social_${s.key}`]} htmlFor={`pf-${s.key}`}>
              <Input
                id={`pf-${s.key}`}
                inputMode="url"
                value={meta.socials[s.key] ?? ""}
                onChange={(e) => setM({ socials: { ...meta.socials, [s.key]: e.target.value } })}
                placeholder="https://..."
              />
            </Field>
          ))}
        </div>
      </GlassPanel>

      {isFLP && (
        <GlassPanel title="Forever Living" description="Links your products and the join form to your own Forever shop.">
          <div className="grid gap-5 md:grid-cols-3">
            <Field label="Distributor ID" htmlFor="pf-did">
              <Input id="pf-did" value={form.fbo_distrib_id} onChange={(e) => setForm({ ...form, fbo_distrib_id: e.target.value })} />
            </Field>
            <Field label="Store code" hint="Leave empty to use your country's Forever store (KEN for Kenya)." htmlFor="pf-store">
              <Input id="pf-store" value={form.flp_store_code} onChange={(e) => setForm({ ...form, flp_store_code: e.target.value.toUpperCase() })} placeholder="KEN" />
            </Field>
            <Field label="Language" htmlFor="pf-lang">
              <Input id="pf-lang" value={form.flp_language} onChange={(e) => setForm({ ...form, flp_language: e.target.value.toLowerCase() })} placeholder="en" />
            </Field>
            <Field label="Opportunity text" hint="No income figures or promises: Forever's rules. The income disclosure link is added for you." className="md:col-span-3" htmlFor="pf-opp" action={<AIFieldButton field="opportunity_text" form={profileValues} onResult={(s) => s.text && setM({ opportunity_text: s.text })} />}>
              <Textarea id="pf-opp" rows={4} value={meta.opportunity_text ?? ""} onChange={(e) => setM({ opportunity_text: e.target.value })} />
            </Field>
          </div>
        </GlassPanel>
      )}

      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 flex items-center justify-end gap-3 lg:bottom-4">
        {hasErrors && <p className="text-sm text-destructive">Fix the highlighted fields to save.</p>}
        <Button type="submit" size="lg" disabled={save.isPending || hasErrors}>
          <Save />
          {save.isPending ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

/** The profile's metadata without the offerings list, for tenants that have none. */
function withoutOfferings(meta: Meta): Omit<Meta, "offerings"> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { offerings, ...rest } = meta;
  return rest;
}
