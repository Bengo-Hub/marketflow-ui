import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { ArrowUp, CalendarDays, Check, Globe, Handshake, MessageCircle, ShoppingBag, Star } from "lucide-react";
import { BookingWidget } from "@/components/booking/booking-widget";
import { WhatsAppIcon } from "@/components/public-profile/whatsapp-icon";
import { assistantName } from "@/components/public-profile/tenant-assistant";
import { flpJoinUrl, flpShopUrl, safeUrl, whatsAppLink } from "@/components/public-profile/links";
import { getPublicTestimonials, type PublicProfile } from "@/lib/api/public";
import { APP_URL, funnelUrl } from "@/lib/urls";
import { AB_HEADER, applyVariant, parseBucket, variantFor } from "@/lib/funnel-ab";
import { DOMAIN_TENANT_HEADER, domainAllows } from "@/lib/tenant-domains";
import { publicBaseUrl } from "@/lib/seo";
import { loadFunnel, type FunnelBusiness } from "./funnel-data";
import { FunnelForm } from "./funnel-form";
import { blockType, DEFAULT_LEAD_FIELDS, formFields, isAdFunnel, jumpLabel, needsDefaultForm, primaryStepIndex, splitBenefits, starCount, tidyClipped } from "./layout-plan";
import { ReadMore } from "./read-more";
import { StepView } from "./step-view";
import { StickyCta } from "./sticky-cta";
import type { FunnelStep, PublicFunnel } from "./types";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadFunnel(slug);
  if (!data) return { title: "Page not found" };
  const { funnel: f, business } = data;
  const title = f.headline ? `${f.headline} | ${business.name}` : f.name;
  const description = tidyClipped(f.subheadline || f.description) || undefined;
  const image = safeUrl(f.hero_image_url) ?? business.logo;
  // On the business's own domain the funnel is indexed under that domain.
  const h = await headers();
  const tenant = h.get(DOMAIN_TENANT_HEADER);
  const url = tenant ? `${publicBaseUrl(h.get("x-forwarded-host") ?? h.get("host"), tenant)}/f/${encodeURIComponent(f.slug)}` : funnelUrl(f.slug);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: business.name,
      images: image ? [image.startsWith("/") ? `${APP_URL}${image}` : image] : undefined,
    },
  };
}

export default async function PublicFunnelPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const data = await loadFunnel(slug);
  if (!data) notFound();
  const { funnel: raw, business } = data;
  const reqHeaders = await headers();
  const domainTenant = reqHeaders.get(DOMAIN_TENANT_HEADER);
  // On a business's own domain only its own funnels are shown (proxy.ts sets the header).
  if (!domainAllows(domainTenant, raw.tenant_slug)) notFound();
  // A Forever distributor's lead page is their /p page, which carries their distributor id
  // (owner, 2026-11-29): an ad page made for them goes there with its UTM tags. Funnels they
  // built themselves still open here.
  if (business.isFLP && isAdFunnel(raw.name)) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string") q.set(k, v);
    const base = domainTenant ? "/" : `/p/${encodeURIComponent(raw.tenant_slug)}`;
    redirect(q.size ? `${base}?${q}` : base);
  }
  // The version this visitor sees (Sprint 7 #53); proxy.ts gives each visitor a bucket.
  const variant = variantFor(raw.ab_test, parseBucket(reqHeaders.get(AB_HEADER)));
  const f = applyVariant(raw, variant);
  const tested = f.ab_test ? variant : undefined;

  // Custom HTML from the funnel editor (sanitised by the API on save and on read).
  if (f.landing_page_html && f.landing_page_html.trim()) {
    return <main id="main" className="mx-auto max-w-5xl px-4 py-10" dangerouslySetInnerHTML={{ __html: f.landing_page_html }} />;
  }

  const testimonials = await getPublicTestimonials(f.tenant_slug, 3);
  const profile = business.profile;
  const steps = f.steps ?? [];
  const hero = safeUrl(f.hero_image_url);
  const businessName = business.name;
  const subheadline = tidyClipped(f.subheadline);

  // One main call to action: the first form (or action block) sits beside the headline and a
  // phone-width bar keeps it in reach; the other steps follow in their saved order.
  const primary = primaryStepIndex(steps);
  const defaultForm = needsDefaultForm(steps);
  const primaryLabel = defaultForm ? "Get in touch" : ctaLabel(steps[primary]);
  const jump = jumpLabel(primaryLabel, steps[primary]?.title);
  const rest = steps.map((step, i) => ({ step, i })).filter(({ i }) => i !== primary);
  const { intro, benefits } = splitBenefits(f.description);
  const rated = testimonials.filter((t) => starCount(t.rating) > 0);
  const average = rated.length ? rated.reduce((s, t) => s + starCount(t.rating), 0) / rated.length : 0;

  return (
    <>
      <main id="main" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-12 sm:px-6">
        {/* On a desktop the offer reads down the left edge and the form sits on the right. On a phone
            the form comes straight after the headline: with the benefits, reviews and buttons above
            it, visitors from an ad had to scroll past a whole screen to find it (Dec 2026). */}
        <section
          aria-labelledby="funnel-title"
          className="grid gap-6 pt-6 md:pt-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-14"
        >
          <div className="max-w-[40rem] space-y-4 lg:col-start-1">
            <h1 id="funnel-title" className="text-balance font-display text-[2.15rem] font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
              {f.headline || f.name}
            </h1>
            {(subheadline || intro) && (
              <ReadMore lines={4} className="space-y-3 text-pretty">
                {subheadline && <p className="text-lg leading-relaxed text-foreground/80 sm:text-xl">{subheadline}</p>}
                {intro && <p className="text-[15px] leading-relaxed text-muted-foreground">{intro}</p>}
              </ReadMore>
            )}
          </div>

          <div className="lg:sticky lg:top-6 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-start">
            {defaultForm ? (
              <FunnelForm
                id={PRIMARY_ID}
                prominent
                businessName={businessName}
                tenantSlug={f.tenant_slug}
                funnelSlug={f.slug}
                variant={tested}
                title="Leave your details"
                ctaText={primaryLabel}
                fields={DEFAULT_LEAD_FIELDS}
              />
            ) : (
              <StepView funnelSlug={f.slug} index={primary} variant={tested}>
                <Block step={steps[primary]} funnel={f} profile={profile} variant={tested} anchorId={PRIMARY_ID} prominent />
              </StepView>
            )}
          </div>

          <div className="max-w-[40rem] space-y-6 lg:col-start-1">
            {benefits.length > 0 && (
              <ul className="space-y-3">
                {benefits.map((b) => (
                  <li key={b} className="flex items-start gap-3 text-[15px] leading-snug">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
            {testimonials.length > 0 && (
              <a href="#reviews" className="group flex items-center gap-3 text-sm">
                <span className="flex -space-x-2" aria-hidden>
                  {testimonials.map((t) => (
                    <span key={t.id} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-background bg-primary/15 text-xs font-semibold text-primary">
                      {t.author_name.charAt(0).toUpperCase()}
                    </span>
                  ))}
                </span>
                <span className="text-muted-foreground group-hover:text-foreground">
                  {rated.length > 0 && (
                    <span className="mr-1.5 inline-flex items-center gap-1 font-semibold text-foreground">
                      <Star className="h-4 w-4 text-warning" fill="currentColor" aria-hidden />
                      {average.toFixed(1)}
                    </span>
                  )}
                  See what customers say
                </span>
              </a>
            )}
            <SecondaryActions business={business} />
          </div>

          {hero && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hero} alt="" className="aspect-[4/3] w-full rounded-[1.5rem] object-cover shadow-soft sm:aspect-video lg:col-start-1" />
          )}
        </section>

        {testimonials.length > 0 && (
          <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-6 pt-16">
            <h2 id="reviews-title" className="text-center font-display text-2xl font-semibold tracking-tight sm:text-3xl">What customers say</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {testimonials.map((t) => (
                <figure key={t.id} className="glass flex flex-col rounded-[1.25rem] p-5">
                  {starCount(t.rating) > 0 && (
                    <div className="flex gap-0.5 text-warning" role="img" aria-label={`${starCount(t.rating)} out of 5`}>
                      {Array.from({ length: starCount(t.rating) }).map((_, i) => (
                        <Star key={i} className="h-4 w-4" fill="currentColor" aria-hidden />
                      ))}
                    </div>
                  )}
                  <blockquote className="mt-3 flex-1 text-[15px] leading-relaxed">&ldquo;{t.body}&rdquo;</blockquote>
                  <figcaption className="mt-4 flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/12 text-sm font-semibold text-primary" aria-hidden>
                      {t.author_name.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{t.author_name}</span>
                      {t.author_role && <span className="block text-xs text-muted-foreground">{t.author_role}</span>}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {rest.length > 0 && (
          <div className="mx-auto max-w-3xl space-y-6 pt-16">
            {rest.map(({ step, i }) => (
              <StepView key={step.id ?? `step-${i}`} funnelSlug={f.slug} index={i} variant={tested}>
                <Block step={step} funnel={f} profile={profile} variant={tested} />
              </StepView>
            ))}
          </div>
        )}

        <HelpBand business={business} headline={f.headline || f.name} primaryLabel={jump} />
      </main>
      <StickyCta targetId={PRIMARY_ID} label={jump} />
    </>
  );
}

const ghostBtn =
  "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background/70 px-4 text-sm font-semibold transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

/** Other ways to get an answer, beside the form: WhatsApp, a call, the assistant. */
function SecondaryActions({ business: b }: { business: FunnelBusiness }) {
  return (
    <div className="space-y-3 pt-1">
      <div className="flex flex-wrap gap-2.5">
        {b.whatsappHref && (
          <a href={b.whatsappHref} target="_blank" rel="noreferrer" className={ghostBtn}>
            <WhatsAppIcon className="h-4 w-4 text-primary" />
            WhatsApp
          </a>
        )}
        {b.bookHref && (
          <a href={b.bookHref} className={ghostBtn}>
            <CalendarDays className="h-4 w-4 text-primary" aria-hidden />
            Book a call
          </a>
        )}
        <button type="button" data-vera-open className={ghostBtn}>
          <MessageCircle className="h-4 w-4 text-primary" aria-hidden />
          Chat with {assistantName(b.name)}
        </button>
      </div>
      <p className="text-sm text-muted-foreground">Free to ask, with no commitment. Questions get an answer straight away in the chat.</p>
    </div>
  );
}

/**
 * The close of the page: one more way to the main action and every other kind of help, so a
 * visitor who is not ready for the form still has somewhere to go.
 */
function HelpBand({ business: b, headline, primaryLabel }: { business: FunnelBusiness; headline: string; primaryLabel: string }) {
  const tile =
    "flex min-h-24 flex-col justify-between gap-3 rounded-2xl bg-primary-foreground/10 p-4 text-left text-sm font-semibold transition-colors hover:bg-primary-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/70";
  return (
    <section aria-labelledby="help-title" className="mt-20 overflow-hidden rounded-[1.75rem] bg-primary px-6 py-10 text-primary-foreground shadow-soft sm:px-10 sm:py-12">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
        <div>
          <h2 id="help-title" className="text-balance font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            {headline}
          </h2>
          <p className="mt-2 max-w-md opacity-90">Leave your details, or pick another way to reach {b.name}.</p>
          <a
            href={`#${PRIMARY_ID}`}
            className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-background px-7 text-base font-semibold text-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/70"
          >
            {primaryLabel}
            <ArrowUp className="h-4 w-4" aria-hidden />
          </a>
        </div>
        <ul className="grid grid-cols-2 gap-3">
          <li>
            <button type="button" data-vera-open className={`${tile} w-full`}>
              <MessageCircle className="h-5 w-5" aria-hidden />
              <span>
                Ask {assistantName(b.name)}
                <span className="block text-xs font-normal opacity-80">Answers now, any time</span>
              </span>
            </button>
          </li>
          {b.bookHref && (
            <li>
              <a href={b.bookHref} className={tile}>
                <CalendarDays className="h-5 w-5" aria-hidden />
                <span>
                  Book a call
                  <span className="block text-xs font-normal opacity-80">Pick a time that suits you</span>
                </span>
              </a>
            </li>
          )}
          {b.whatsappHref && (
            <li>
              <a href={b.whatsappHref} target="_blank" rel="noreferrer" className={tile}>
                <WhatsAppIcon className="h-5 w-5" />
                <span>
                  WhatsApp
                  <span className="block text-xs font-normal opacity-80">Message {b.name}</span>
                </span>
              </a>
            </li>
          )}
          {b.website && (
            <li>
              <a href={b.website.href} target="_blank" rel="noreferrer" className={tile}>
                <Globe className="h-5 w-5" aria-hidden />
                <span>
                  {b.isFLP ? "My page" : "Visit the website"}
                  <span className="block text-xs font-normal opacity-80">{b.isFLP ? "Products and my story" : "More about the business"}</span>
                </span>
              </a>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

/** The anchor of the page's main call to action. */
const PRIMARY_ID = "get-started";

/** The words on the main call to action, from the step or its type. */
function ctaLabel(step: FunnelStep): string {
  if (step.cta_text) return step.cta_text;
  switch (blockType(step)) {
    case "whatsapp":
      return "Chat on WhatsApp";
    case "google_calendar":
      return "Book a time";
    case "product":
      return "Buy now";
    case "recruit":
      return "Join my team";
    default:
      return "Send";
  }
}

const btn = "inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-dark";

function Block({
  step,
  funnel,
  profile,
  variant,
  anchorId,
  prominent = false,
}: {
  step: FunnelStep;
  funnel: PublicFunnel;
  profile: PublicProfile | null;
  variant?: "a" | "b";
  /** Set on the page's main call to action, so the sticky bar can scroll to it. */
  anchorId?: string;
  prominent?: boolean;
}) {
  const type = blockType(step);
  const card = prominent
    ? "scroll-mt-6 rounded-[1.5rem] border border-border/70 bg-card p-5 shadow-soft ring-1 ring-primary/10 sm:p-7"
    : "glass scroll-mt-6 rounded-[1.5rem] p-6 sm:p-8";
  const wide = prominent ? "w-full justify-center min-h-12 text-base" : "";

  if (type === "form") {
    return (
      <FunnelForm
        id={anchorId}
        prominent={prominent}
        businessName={profile?.name}
        tenantSlug={funnel.tenant_slug}
        funnelSlug={funnel.slug}
        variant={variant}
        title={step.title}
        description={step.description}
        ctaText={step.cta_text}
        fields={formFields(step)}
      />
    );
  }

  if (type === "google_calendar") {
    return (
      <section id={anchorId} className={prominent ? card : "scroll-mt-6 space-y-4"}>
        {step.title && <h2 className="font-display text-xl font-semibold">{step.title}</h2>}
        {step.description && <p className="mt-1 text-sm text-muted-foreground">{step.description}</p>}
        <div className={prominent ? "mt-4" : ""}>
          <BookingWidget tenantSlug={funnel.tenant_slug} />
        </div>
      </section>
    );
  }

  let action: React.ReactNode = null;
  if (type === "whatsapp" && profile) {
    const href = whatsAppLink(profile.whatsapp_number, step.whatsapp_message || `Hi ${profile.name}, I'm interested in learning more.`);
    if (href) {
      action = (
        <a href={href} target="_blank" rel="noreferrer" className={`${btn} ${wide}`}>
          <WhatsAppIcon className="h-4 w-4" />
          {step.cta_text || "Chat on WhatsApp"}
        </a>
      );
    }
  } else if (type === "product" && profile) {
    const shop = flpShopUrl(profile);
    const href = shop ? (step.product_code ? `${shop}&itemCode=${encodeURIComponent(step.product_code)}` : shop) : null;
    const img = safeUrl(step.product_image);
    return (
      <section id={anchorId} className={`${card} flex flex-col gap-5 ${prominent ? "" : "sm:flex-row sm:items-center"}`}>
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={img}
            alt={step.product_name ?? ""}
            className={`${prominent ? "mx-auto h-48 w-48" : "h-40 w-40"} shrink-0 rounded-2xl bg-background/60 object-contain p-2`}
          />
        )}
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold">{step.product_name || step.title || "Featured product"}</h2>
          {step.description && <p className="mt-1 text-sm text-muted-foreground">{step.description}</p>}
          <p className="mt-2 text-sm font-semibold tabular">
            {[step.product_price, step.product_cc ? `CC ${step.product_cc}` : ""].filter(Boolean).join("   ")}
          </p>
          {href && (
            <a href={href} target="_blank" rel="noreferrer" className={`${btn} ${wide} mt-4`}>
              <ShoppingBag className="h-4 w-4" />
              {step.cta_text || "Buy now"}
            </a>
          )}
        </div>
      </section>
    );
  } else if (type === "recruit" && profile) {
    // A Forever business sends people to its join form; any other business to the block's own
    // hiring or sign-up link.
    const href = flpJoinUrl(profile) ?? safeUrl(step.cta_url);
    if (href) {
      action = (
        <a href={href} target="_blank" rel="noreferrer" className={`${btn} ${wide}`}>
          <Handshake className="h-4 w-4" />
          {step.cta_text || "Join my team"}
        </a>
      );
    }
  } else if (step.cta_text) {
    const href = safeUrl(step.cta_url);
    if (href) {
      action = (
        <a href={href} className={btn}>
          {step.cta_text}
        </a>
      );
    }
  }

  if (!step.title && !step.description && !action) return null;
  return (
    <section id={anchorId} className={card}>
      {step.title && <h2 className="font-display text-xl font-semibold">{step.title}</h2>}
      {step.description && <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-muted-foreground">{step.description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </section>
  );
}
