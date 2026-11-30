import { CalendarDays, Clapperboard, Globe, KanbanSquare, Megaphone, MessagesSquare, Repeat, ShieldCheck, UsersRound, Store, Leaf } from "lucide-react";
import { cn } from "@/lib/utils";
import { SignUpButton } from "./auth-actions";
import { BrandMark } from "./brand-mark";
import { FooterLegalLinks } from "./footer-legal-links";

const CAPABILITIES = [
  {
    icon: Globe,
    title: "Collect leads wherever people find you",
    body: "Your own public page and landing pages, Facebook and TikTok lead forms, and short links that count every click. Each enquiry lands in one list with where it came from.",
    span: "lg:col-span-7",
  },
  {
    icon: MessagesSquare,
    title: "A chat assistant that knows your business",
    body: "It answers from the knowledge base you write, on your website and your public page, and points people to your WhatsApp or a booked call when they want to talk to you.",
    span: "lg:col-span-5",
  },
  {
    icon: Repeat,
    title: "Follow-ups that go out on time",
    body: "Sequences send email, SMS and WhatsApp messages on the days you choose, and each sequence shows how many were opened, clicked and replied to.",
    span: "lg:col-span-4",
  },
  {
    icon: CalendarDays,
    title: "Bookings without the back and forth",
    body: "Visitors pick a free slot from your Google Calendar on your public page or in chat.",
    span: "lg:col-span-4",
  },
  {
    icon: KanbanSquare,
    title: "A pipeline you can keep up to date",
    body: "Deals by stage, tasks with due dates, and every call, message and note on one timeline.",
    span: "lg:col-span-4",
  },
  {
    icon: Clapperboard,
    title: "Ads and videos made from your brief",
    body: "The Studio writes the script, makes the pictures, voice-over and short video, and posts what you approve to your Facebook Page, Instagram, YouTube channel and TikTok.",
    span: "lg:col-span-6",
  },
  {
    icon: Megaphone,
    title: "Paid ads you stay in charge of",
    body: "Set up and watch Google, Meta and TikTok campaigns from one page. You see the budget check first, nothing spends money without your approval, and every lead is counted back to the ad.",
    span: "lg:col-span-6",
  },
  {
    icon: UsersRound,
    title: "A marketing team on call",
    body: "Ask for a campaign plan, ad copy or a weekly brief. You see the cost before anything runs, and every draft waits for your approval.",
    span: "lg:col-span-12",
  },
];

export function Capabilities() {
  return (
    <section id="what-it-does" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
      <h2 className="max-w-2xl font-display text-3xl font-semibold tracking-tight sm:text-4xl">
        From the first question to the paid invoice
      </h2>
      <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
        Eight jobs that usually live in eight different apps, or in a notebook.
      </p>
      <div className="mt-10 grid gap-4 lg:grid-cols-12">
        {CAPABILITIES.map(({ icon: Icon, title, body, span }) => (
          <article key={title} className={cn("glass rounded-[1.5rem] p-6", span)}>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </span>
            <h3 className="mt-5 font-display text-xl font-semibold tracking-tight">{title}</h3>
            <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  {
    title: "Set up your page",
    body: "Add your logo, what you sell, your WhatsApp number and your calendar. MarketFlow gives you a public page at your own link.",
  },
  {
    title: "Share it and run your ads",
    body: "Put the link in your bio, your status and your ads, or connect your Facebook and TikTok lead forms.",
  },
  {
    title: "Work your leads in one list",
    body: "The assistant answers first, follow-ups go out on schedule, and you step in to close.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 border-y border-border/60 bg-background/40">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Up and running in an afternoon</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-primary font-display font-semibold text-primary">
                {i + 1}
              </span>
              <h3 className="mt-4 font-display text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Audiences() {
  return (
    <section className="mx-auto grid max-w-6xl gap-4 px-4 py-16 sm:px-6 md:grid-cols-2 lg:py-24">
      <article className="glass rounded-[1.5rem] p-7">
        <Store className="h-6 w-6 text-primary" />
        <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight">For shops, salons, clinics and service businesses</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          List your products and services on your page, take bookings, and keep every customer&apos;s history in
          one place. It works with Codevertex PowerSuite, so customers you serve at the till show up here too.
        </p>
      </article>
      <article className="glass rounded-[1.5rem] p-7">
        <Leaf className="h-6 w-6 text-primary" />
        <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight">For Forever Business Owners</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          Add your distributor ID and your page lists featured Forever products that open your own Forever shop.
          Opportunity wording follows Forever&apos;s income disclosure rules, and prospects can book a call with you directly.
        </p>
      </article>
    </section>
  );
}

const CONNECTS = [
  "Facebook and Instagram",
  "TikTok",
  "YouTube",
  "Google Calendar",
  "Google Ads",
  "WhatsApp",
  "Email",
  "SMS",
  "Codevertex PowerSuite",
];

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
          <ShieldCheck className="h-6 w-6 text-primary" />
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

export function Connects() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-24">
      <h2 className="font-display text-2xl font-semibold tracking-tight">Works with what you already use</h2>
      <ul className="mt-6 flex flex-wrap gap-2.5">
        {CONNECTS.map((c) => (
          <li key={c} className="glass rounded-full px-4 py-2 text-sm font-medium text-foreground">
            {c}
          </li>
        ))}
      </ul>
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
        <p className="mt-3 max-w-xl text-lg text-primary-foreground/85">Set up your page today and see the first leads arrive in your list.</p>
        <SignUpButton
          className="mt-8 inline-flex min-h-12 items-center rounded-2xl bg-white px-6 text-base font-semibold text-primary transition-colors hover:bg-white/90"
        >
          Create your workspace
        </SignUpButton>
      </div>
    </section>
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
        <nav aria-label="Policies" className="flex items-center gap-4">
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
