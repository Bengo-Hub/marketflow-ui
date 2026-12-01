import { ChevronDown, Leaf, MessageCircle, ShieldCheck, Store } from "lucide-react";
import { FAQS } from "@/lib/landing/content";
import { WorkspaceCta } from "./account-cta";
import { BrandMark } from "./brand-mark";
import { FooterLegalLinks } from "./footer-legal-links";
import { AskVeraButton } from "./vera";

export function Audiences() {
  return (
    <section aria-label="Who MarketFlow is for" className="mx-auto grid max-w-6xl gap-4 px-4 pb-16 sm:px-6 md:grid-cols-2 lg:pb-24">
      <article className="glass rounded-[1.5rem] p-7">
        <Store className="h-6 w-6 text-primary" aria-hidden />
        <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight">For shops, salons, clinics and service businesses</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          List your products and services on your page, take bookings, and keep every customer&apos;s history in one place.
          Pick your business type and the assistant and your ads follow its advertising rules: a pharmacy, for example,
          never gets discount copy on medicines. It works with Codevertex PowerSuite, so customers you serve at the till
          show up here too.
        </p>
      </article>
      <article className="glass rounded-[1.5rem] p-7">
        <Leaf className="h-6 w-6 text-primary" aria-hidden />
        <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight">For Forever Business Owners</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          Add your distributor ID and your page lists featured Forever products that open your own Forever shop.
          Opportunity wording follows Forever&apos;s income disclosure rules, and prospects can book a call with you directly.
        </p>
      </article>
    </section>
  );
}

export const PRIVACY_URL = "https://accounts.codevertexafrica.com/privacy";
export const TERMS_URL = "https://accounts.codevertexafrica.com/terms-of-service";

/**
 * What MarketFlow does with Google user data, on the public homepage, as Google's OAuth
 * verification asks (homepage explains why the app requests user data and links the privacy
 * policy, support.google.com/cloud/answer/13807376). Keep it in step with the privacy policy
 * Section 5F scope table and the scopes in marketflow-api.
 */
const GOOGLE_USES = [
  {
    name: "Google Calendar",
    body: "Only when you connect your calendar: we read when you are free or busy (not your event details) so your booking page offers only free times, and we add, change or cancel the meetings customers book with you.",
  },
  {
    name: "YouTube",
    body: "Only when you connect your channel: we upload the videos you approve, put them in the playlists you pick, and let you update or delete the videos MarketFlow posted.",
  },
  {
    name: "Google Ads",
    body: "Only when you connect your ad account: we create and manage the campaigns you set up or approve, show their results, and report your leads and sales back to Google as conversions without names, emails or phone numbers.",
  },
];

export function GoogleData() {
  return (
    <section id="google-data" className="scroll-mt-20 mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-24">
      <div className="glass rounded-[1.5rem] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-6 w-6 text-primary" aria-hidden />
          <h2 className="font-display text-2xl font-semibold tracking-tight">How MarketFlow uses your Google data</h2>
        </div>
        <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
          Signing in with Google shares only your name, email address and picture. Each Google service below is
          connected separately, by you, on Google&apos;s own consent screen, and you can disconnect it in MarketFlow or at
          myaccount.google.com/permissions at any time.
        </p>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {GOOGLE_USES.map((g) => (
            <li key={g.name}>
              <h3 className="font-display text-lg font-semibold">{g.name}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{g.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
          We use Google data only for the features you see, never sell it, never use it for advertising to you
          and never use it to train general AI models. MarketFlow&apos;s use of information received from Google APIs
          follows the Google API Services User Data Policy, including the Limited Use requirements. Read our{" "}
          <a href={PRIVACY_URL} className="font-medium text-primary underline underline-offset-4">Privacy Policy</a> and{" "}
          <a href={TERMS_URL} className="font-medium text-primary underline underline-offset-4">Terms of Service</a>.
        </p>
      </div>
    </section>
  );
}

/** The questions people ask before they start, in native details elements (no client code). */
export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 mx-auto grid max-w-6xl gap-8 px-4 pb-16 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:pb-24">
      <div>
        <h2 id="faq-title" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Questions owners ask first</h2>
        <p className="mt-3 text-lg text-muted-foreground">Something else on your mind? Vera answers questions about MarketFlow any time.</p>
        <AskVeraButton className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card/70 px-4 text-sm font-semibold text-foreground transition-colors hover:bg-accent">
          <MessageCircle className="h-4 w-4 text-primary" aria-hidden />
          Ask Vera
        </AskVeraButton>
      </div>
      <div className="grid gap-3">
        {FAQS.map((f) => (
          <details key={f.q} className="glass group rounded-2xl">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 font-semibold text-foreground [&::-webkit-details-marker]:hidden">
              {f.q}
              <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <p className="px-5 pb-4 text-[15px] leading-relaxed text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Closing() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
      <div className="rounded-[1.75rem] bg-primary px-6 py-12 text-primary-foreground sm:px-12">
        <h2 className="max-w-2xl font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Your next customer may already be asking
        </h2>
        <p className="mt-3 max-w-xl text-lg text-primary-foreground/85">
          Set up your page, connect your WhatsApp and your Facebook Page, and the next enquiry gets an answer while it is
          still warm.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <WorkspaceCta className="inline-flex min-h-12 items-center rounded-2xl bg-white px-6 text-base font-semibold text-primary transition-colors hover:bg-white/90">
            Create your workspace
          </WorkspaceCta>
          <AskVeraButton className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-white/40 px-6 text-base font-semibold text-white transition-colors hover:bg-white/10">
            Ask Vera a question
          </AskVeraButton>
        </div>
      </div>
    </section>
  );
}

/** On phones, the main action stays at hand once the hero has scrolled away; it stops before the footer. */
export function StickyCta() {
  return (
    <div className="glass-strong sticky bottom-0 z-30 py-3 pl-4 pr-24 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:hidden">
      <WorkspaceCta className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-primary text-base font-semibold text-primary-foreground">
        Create your workspace
      </WorkspaceCta>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60 pb-safe">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-6 w-6" />
          <span className="font-medium text-foreground">MarketFlow</span>
          <span>by</span>
          <a href="https://codevertexafrica.com" className="font-medium text-foreground hover:text-primary">Codevertex Africa</a>
        </div>
        <nav aria-label="Policies" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <a href={PRIVACY_URL} className="font-medium text-foreground hover:text-primary">Privacy Policy</a>
          <a href={TERMS_URL} className="font-medium text-foreground hover:text-primary">Terms of Service</a>
          <span>&copy; {new Date().getFullYear()} Codevertex Africa Ltd.</span>
        </nav>
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
        <FooterLegalLinks />
      </div>
    </footer>
  );
}
