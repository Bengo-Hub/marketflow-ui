import type { ReactNode } from "react";
import {
  BadgeCheck,
  CalendarCheck,
  Check,
  CircleAlert,
  Clapperboard,
  Clock,
  Link2,
  Loader2,
  MessageCircle,
  Mic,
  Music,
  PenLine,
  Search,
  Send,
  Undo2,
  Video,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Drawn MarketFlow screens for the home page, in the app's own shapes and words (Studio render
 * card, posting plan, Run ads plan, chat, sequence, pipeline, research suggestions). One example
 * business runs through all of them, Wanjiru's Bakery in Nakuru, and one lead, Brian, so the page
 * reads as one story. Each is an image to assistive tech (role="img" with a description) and is
 * marked as an example on screen: none of it is a customer's real data.
 */

export function Frame({ title, label, className, children }: { title: string; label: string; className?: string; children: ReactNode }) {
  return (
    <div role="img" aria-label={label} className={cn("glass-strong overflow-hidden rounded-[1.5rem] shadow-lift", className)}>
      <div aria-hidden className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-2.5">
        <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary text-[11px] font-bold text-primary-foreground">M</span>
          {title}
        </span>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Example</span>
      </div>
      <div aria-hidden className="p-4 sm:p-5">
        {children}
      </div>
    </div>
  );
}

const RENDER_STEPS: { label: string; icon: typeof Mic; state: "done" | "now" | "next" }[] = [
  { label: "Voice-over, 5 of 5 scenes", icon: Mic, state: "done" },
  { label: "Presenter and scene clips", icon: Video, state: "done" },
  { label: "Sound effects and music", icon: Music, state: "done" },
  { label: "Putting the ad together", icon: Clapperboard, state: "now" },
  { label: "Checking every scene", icon: BadgeCheck, state: "next" },
];

/** Chapter 1: the Studio's video card while an ad renders, with the script beside it. */
export function StudioMockup() {
  return (
    <Frame title="Studio" label="Example: the Studio making a 20-second birthday cake video ad, with the script written and the video being put together step by step">
      <div className="grid gap-4 sm:grid-cols-[9.5rem_1fr]">
        <div className="relative mx-auto aspect-[9/16] w-36 overflow-hidden rounded-2xl bg-[linear-gradient(160deg,#5b1a63_0%,#9100b0_45%,#f0a35e_100%)] sm:w-full">
          <div className="absolute inset-x-0 top-3 flex justify-center">
            <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold text-[#5b1a63]">Wanjiru&apos;s Bakery</span>
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/25 backdrop-blur">
              <span className="ml-1 h-0 w-0 border-y-[9px] border-l-[14px] border-y-transparent border-l-white" />
            </span>
          </div>
          <p className="absolute inset-x-3 bottom-10 text-center text-[11px] font-semibold leading-snug text-white">
            Birthday cakes, baked the morning you collect
          </p>
          <p className="absolute inset-x-0 bottom-3 text-center text-[9px] text-white/85">marketflow…/s/Bk7q2Lm</p>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">Script, scene 2 of 5</p>
          <p className="mt-1 rounded-xl bg-muted px-3 py-2 text-sm leading-relaxed text-foreground">
            &ldquo;Tell us the name and the flavour on WhatsApp. We bake it the morning you collect.&rdquo;
          </p>
          <ul className="mt-3 space-y-1.5">
            {RENDER_STEPS.map(({ label, icon: Icon, state }) => (
              <li key={label} className="flex items-center gap-2.5 text-sm">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                    state === "done" && "bg-success/15 text-success",
                    state === "now" && "bg-primary/12 text-primary",
                    state === "next" && "bg-muted text-muted-foreground",
                  )}
                >
                  {state === "done" ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : state === "now" ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Icon className="h-3.5 w-3.5" />}
                </span>
                <span className={state === "next" ? "text-muted-foreground" : "text-foreground"}>{label}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
            <PenLine className="h-3.5 w-3.5" /> For: parents planning a party, office teams
          </p>
        </div>
      </div>
    </Frame>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
type Slot = { day: number; time: string; platform: "Facebook" | "Instagram" | "TikTok" | "YouTube"; done?: boolean };
const SLOTS: Slot[] = [
  { day: 0, time: "12:30", platform: "Facebook", done: true },
  { day: 1, time: "17:00", platform: "TikTok", done: true },
  { day: 2, time: "19:30", platform: "Instagram" },
  { day: 3, time: "12:30", platform: "Facebook" },
  { day: 4, time: "17:30", platform: "TikTok" },
  { day: 5, time: "10:00", platform: "YouTube" },
];
const PLATFORM_DOT: Record<Slot["platform"], string> = {
  Facebook: "bg-[#1877f2]",
  Instagram: "bg-[#d62976]",
  TikTok: "bg-foreground",
  YouTube: "bg-[#ff0000]",
};

/** Chapter 2: the posting plan, a week of posts at each platform's best hours. */
export function CalendarMockup() {
  return (
    <Frame title="Posting plan" label="Example: a week's posting plan with the birthday cake video going to Facebook, TikTok, Instagram and YouTube at each platform's best hours">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-base font-semibold text-foreground">This week</p>
        <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">3 posts a week per platform</span>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1.5">
        {DAYS.map((d, i) => (
          <div key={d} className="min-w-0">
            <p className="text-center text-[11px] font-medium text-muted-foreground">{d}</p>
            <div className="mt-1 h-24 rounded-xl bg-muted/70 p-1 sm:h-28">
              {SLOTS.filter((s) => s.day === i).map((s) => (
                <div key={s.time + s.platform} className={cn("rounded-lg p-1", s.done ? "bg-card" : "bg-card/80 ring-1 ring-primary/30")}>
                  <span className={cn("block h-1.5 w-1.5 rounded-full", PLATFORM_DOT[s.platform])} />
                  <p className="mt-1 truncate text-[10px] font-semibold text-foreground tabular">{s.time}</p>
                  <p className="truncate text-[9px] text-muted-foreground">{s.platform}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" /> Facebook best: weekday lunch, 19:00 to 21:00
        </span>
        <span className="flex items-center gap-1.5">
          <Link2 className="h-3.5 w-3.5" /> Clicks per platform: Facebook 41, TikTok 23
        </span>
      </div>
    </Frame>
  );
}

const PLAN = [
  { name: "Meta", daily: "KES 600", note: "Meta's estimate for your account" },
  { name: "Google", daily: "KES 500", note: "Google's recommendation" },
  { name: "TikTok", daily: "KES 400", note: "Guided setup, you pay TikTok" },
];

/** Chapter 3: the Run ads plan and the one WhatsApp approval. */
export function PlanMockup() {
  return (
    <Frame title="Run ads" label="Example: a Run ads plan for Meta, Google and TikTok, seven days, total KES 10,500 under a KES 12,000 cap, waiting for approval on WhatsApp">
      <ul className="space-y-2">
        {PLAN.map((p) => (
          <li key={p.name} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">{p.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{p.note}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold text-foreground tabular">{p.daily}<span className="font-normal text-muted-foreground"> a day</span></span>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-xl bg-muted px-3 py-2.5">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-muted-foreground">7 days, total</span>
          <span className="font-semibold text-foreground tabular">KES 10,500</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-background">
          <div className="h-full w-[87.5%] rounded-full bg-primary" />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">Your cap: KES 12,000. A plan over the cap cannot be confirmed.</p>
      </div>
      <div className="mt-3 rounded-2xl rounded-tl-sm bg-[#e7f8e9] p-3 text-sm text-[#103c1c] dark:bg-[#183a22] dark:text-[#dff5e3]">
        <p className="flex items-center gap-1.5 font-semibold">
          <MessageCircle className="h-4 w-4" /> WhatsApp from MarketFlow
        </p>
        <p className="mt-1 leading-snug">Your cake video is ready. Post to 4 channels and run the plan above?</p>
        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-xs font-semibold">
          <span className="rounded-lg bg-white/80 py-1.5 dark:bg-white/10">Post and run ads</span>
          <span className="rounded-lg bg-white/80 py-1.5 dark:bg-white/10">Post only</span>
          <span className="rounded-lg bg-white/80 py-1.5 dark:bg-white/10">Change</span>
        </div>
      </div>
    </Frame>
  );
}

/** Chapter 3, after launch: Google improvements with Undo and one waiting for approval. */
export function OptimiserMockup() {
  return (
    <Frame title="Campaign improvements" label="Example: two automatic Google campaign improvements with Undo, and one change waiting for the owner's approval">
      <ul className="space-y-2 text-sm">
        <li className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2">
          <span className="flex min-w-0 items-center gap-2"><Check className="h-4 w-4 shrink-0 text-success" strokeWidth={3} /> <span>Added sitelinks: Order a cake, Prices</span></span>
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-primary"><Undo2 className="h-3.5 w-3.5" /> Undo</span>
        </li>
        <li className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2">
          <span className="flex min-w-0 items-center gap-2"><Check className="h-4 w-4 shrink-0 text-success" strokeWidth={3} /> <span>Added callouts: Custom designs, Collect in Nakuru</span></span>
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-primary"><Undo2 className="h-3.5 w-3.5" /> Undo</span>
        </li>
        <li className="flex items-center justify-between gap-3 rounded-xl bg-accent px-3 py-2 text-accent-foreground">
          <span className="flex min-w-0 items-center gap-2"><CircleAlert className="h-4 w-4 shrink-0" /> <span>Send leads to Google as conversions?</span></span>
          <span className="shrink-0 text-xs font-semibold">Waits for you</span>
        </li>
      </ul>
    </Frame>
  );
}

/** Chapter 4: the assistant answering on WhatsApp and booking from Google Calendar. */
export function ChatMockup() {
  return (
    <Frame title="Chat" label="Example: at 21:40 Brian asks on WhatsApp whether a cake can be ready for Saturday; Vera answers from the bakery's knowledge base and books a call for Friday at 10:00">
      <div className="space-y-2 text-sm">
        <p className="text-center text-[11px] text-muted-foreground">Today 21:40, from the Facebook ad</p>
        <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-muted px-3 py-2 text-foreground">Hi, can you do a chocolate cake for 20 people this Saturday? How much?</p>
        <p className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-primary px-3 py-2 text-primary-foreground">
          Yes. A 2 kg chocolate cake serves about 20 and costs KES 4,800. Saturday collection is open. Would you like a quick call to agree the design?
        </p>
        <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-muted px-3 py-2 text-foreground">Yes please, tomorrow morning</p>
        <div className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-primary/10 p-2.5">
          <p className="text-xs font-medium text-foreground">Free times from Wanjiru&apos;s calendar</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {["09:30", "10:00", "11:30"].map((t, i) => (
              <span key={t} className={cn("rounded-lg px-2.5 py-1 text-xs font-semibold tabular", i === 1 ? "bg-primary text-primary-foreground" : "bg-card text-foreground")}>
                Fri {t}
              </span>
            ))}
          </div>
        </div>
        <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-success">
          <CalendarCheck className="h-3.5 w-3.5" /> Call booked, Friday 10:00. Brian added to Leads.
        </p>
      </div>
    </Frame>
  );
}

/** Chapter 4: the Inbox table of comments and messages sorted by intent. */
export function InboxMockup() {
  const rows = [
    { who: "Achieng", what: "“Price for 1 kg?”", tag: "Price", where: "Instagram comment" },
    { who: "Brian", what: "“Can you deliver to Milimani?”", tag: "Delivery", where: "Facebook message" },
    { who: "Joy", what: "“Do you do sugar-free?”", tag: "Buyer question", where: "Facebook comment" },
  ];
  return (
    <Frame title="Inbox" label="Example: the Inbox listing comments and messages from Facebook and Instagram, tagged price, delivery and buyer question">
      <ul className="divide-y divide-border text-sm">
        {rows.map((r) => (
          <li key={r.who} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
            <span className="min-w-0">
              <span className="block truncate font-medium text-foreground">{r.who}: {r.what}</span>
              <span className="block text-xs text-muted-foreground">{r.where}</span>
            </span>
            <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">{r.tag}</span>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

const SEQUENCE = [
  { when: "At once", what: "Thank-you email with a link to book a call", done: true },
  { when: "At once", what: "WhatsApp message, because Brian agreed to one", done: true },
  { when: "Day 1", what: "Follow-up email", done: false },
  { when: "Day 3", what: "Second follow-up email", done: false },
];

/** Chapter 5: the instant follow-up sequence, stopped by a reply. */
export function FollowUpMockup() {
  return (
    <Frame title="Instant follow-up" label="Example: Brian's follow-up sequence; the thank-you email and WhatsApp message went out, then the sequence stopped because he booked a call">
      <ol className="relative space-y-3 pl-6 text-sm">
        <span aria-hidden className="absolute bottom-2 left-[0.55rem] top-2 w-px bg-border" />
        {SEQUENCE.map((s) => (
          <li key={s.what} className="relative">
            <span className={cn("absolute -left-6 top-0.5 flex h-[1.15rem] w-[1.15rem] items-center justify-center rounded-full", s.done ? "bg-success text-success-foreground" : "border border-border bg-card")}>
              {s.done && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            <span className="block text-xs font-medium text-muted-foreground">{s.when}</span>
            <span className={s.done ? "text-foreground" : "text-muted-foreground line-through decoration-muted-foreground/60"}>{s.what}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 rounded-xl bg-success/10 px-3 py-2 text-xs font-medium text-success">Stopped by itself: Brian booked a call.</p>
    </Frame>
  );
}

const STAGES = [
  { name: "New", deals: [{ who: "Joy", amount: "Needs a quote" }] },
  { name: "Qualified", deals: [{ who: "Brian", amount: "KES 4,800" }] },
  { name: "Won", deals: [{ who: "Office party", amount: "KES 12,500" }] },
];

/** Chapter 5: the sales pipeline and the return on one campaign. */
export function PipelineMockup() {
  return (
    <Frame title="Sales pipeline" label="Example: a sales pipeline with Brian's KES 4,800 deal in Qualified, and the cake campaign's spend, leads, cost per lead and deals won">
      <div className="grid grid-cols-3 gap-2">
        {STAGES.map((s) => (
          <div key={s.name} className="min-w-0 rounded-xl bg-muted/70 p-2">
            <p className="text-xs font-semibold text-muted-foreground">{s.name}</p>
            {s.deals.map((d) => (
              <div key={d.who} className="mt-1.5 rounded-lg bg-card p-2 shadow-soft">
                <p className="truncate text-xs font-semibold text-foreground">{d.who}</p>
                <p className="truncate text-[11px] text-muted-foreground tabular">{d.amount}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl border border-border bg-card p-2.5 text-center">
        {[
          ["Spend", "KES 10,500"],
          ["Leads", "26"],
          ["Per lead", "KES 404"],
          ["Won", "9 deals"],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <p className="text-[11px] text-muted-foreground">{k}</p>
            <p className="truncate text-xs font-semibold text-foreground tabular sm:text-sm">{v}</p>
          </div>
        ))}
      </div>
    </Frame>
  );
}

/** Chapter 6: suggestions from the weekly market research, each approved or dismissed. */
export function ResearchMockup() {
  const items = [
    { kind: "Buyer worry", text: "“Will the cake arrive on time?” Answer: we confirm the collection time on WhatsApp the day before." },
    { kind: "Offer worth adding", text: "Ads that run longest near you show the cake being cut, not the price." },
  ];
  return (
    <Frame title="Market research" label="Example: two suggestions from this week's competitor scan, a buyer worry with an answer and an offer idea, each with Approve and Dismiss">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Search className="h-3.5 w-3.5" /> From this week&apos;s scan of local bakery ads and reviews
      </p>
      <ul className="mt-2.5 space-y-2">
        {items.map((s) => (
          <li key={s.kind} className="rounded-xl border border-border bg-card p-3">
            <p className="text-xs font-semibold text-primary">{s.kind}</p>
            <p className="mt-1 text-sm leading-snug text-foreground">{s.text}</p>
            <div className="mt-2 flex gap-2 text-xs font-semibold">
              <span className="rounded-lg bg-primary px-2.5 py-1 text-primary-foreground">Approve</span>
              <span className="rounded-lg bg-muted px-2.5 py-1 text-foreground">Dismiss</span>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Send className="h-3.5 w-3.5" /> Approved ideas reach every reply, caption and script
      </p>
    </Frame>
  );
}
