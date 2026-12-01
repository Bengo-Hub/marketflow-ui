import type { ReactNode } from "react";
import Image from "next/image";
import { ArrowDown, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CalendarMockup,
  ChatMockup,
  FollowUpMockup,
  InboxMockup,
  OptimiserMockup,
  PipelineMockup,
  PlanMockup,
  ResearchMockup,
  StudioMockup,
} from "./mockups";
import { SCENES, type Scene } from "./scenes";
import { AskVeraButton } from "./vera";

const HBR_URL = "https://hbr.org/2011/03/the-short-life-of-online-sales-leads";

const GAPS = [
  { when: "21:40", what: "Someone comments “price?” under your post. Nobody sees it until morning." },
  { when: "Day 2", what: "They asked once, got an answer, and went quiet. Nobody followed up." },
  { when: "Month end", what: "You paid for ads on three platforms and cannot say which one brought the sales." },
];

/**
 * Where sales leak, before the product: the cost of a slow reply (Oldroyd, McElheran and
 * Elkington, HBR March 2011) and three moments every owner knows. It ends on the question the
 * chapters answer.
 */
export function Gap() {
  return (
    <section aria-labelledby="gap-title" className="border-y border-border/60 bg-background/50">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-24">
        <div>
          <h2 id="gap-title" className="max-w-xl font-display text-3xl font-semibold tracking-tight sm:text-[2.6rem] sm:leading-[1.1]">
            The sale is won or lost between the ad and the reply
          </h2>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted-foreground">
            An ad has done its job when someone asks a question. Whether that question becomes a sale depends on how soon
            and how often they hear back. In
            research published in Harvard Business Review, firms that tried to reach a new lead within
            an hour were nearly seven times as likely to qualify that lead as firms that waited even one hour longer.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Source:{" "}
            <a href={HBR_URL} className="font-medium text-primary underline underline-offset-4" rel="noopener" target="_blank">
              Oldroyd, McElheran and Elkington, &ldquo;The Short Life of Online Sales Leads&rdquo;, HBR, March 2011
            </a>
          </p>
        </div>
        <div>
          <ul className="space-y-3">
            {GAPS.map((g) => (
              <li key={g.when} className="flex gap-4 rounded-2xl border border-border bg-card/70 p-4">
                <span className="w-20 shrink-0 font-display text-lg font-semibold text-primary tabular">{g.when}</span>
                <span className="text-[15px] leading-relaxed text-foreground">{g.what}</span>
              </li>
            ))}
          </ul>
          <a href="#journey" className="mt-5 inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline">
            MarketFlow closes each of these gaps. It starts one step earlier, with the ad.
            <ArrowDown className="h-4 w-4 shrink-0" aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
}

type Chapter = {
  id: string;
  step: string;
  title: string;
  body: ReactNode;
  points: string[];
  visual: ReactNode;
  next?: string;
};

function SceneFigure({ scene, sizes, className }: { scene: Scene; sizes: string; className?: string }) {
  return (
    <figure className={cn("overflow-hidden rounded-[1.5rem] bg-muted shadow-soft", className)}>
      <Image src={scene.src} alt={scene.alt} width={scene.width} height={scene.height} sizes={sizes} loading="lazy" className="h-auto w-full" />
    </figure>
  );
}

const CHAPTERS: Chapter[] = [
  {
    id: "make",
    step: "Make",
    title: "Tell it what you sell. It writes the ad and makes the video.",
    body: (
      <>
        The Studio starts from your catalogue, how you describe your business and up to five audiences you choose. It writes
        the script, records the voice-over, builds the scenes and puts your contacts and a short link on the end card. If a
        step fails, the card says which one and why, and the failed try costs nothing.
      </>
    ),
    points: [
      "Posters and captions from the same brief",
      "Teaser series: 3 to 5 linked ads that build up to a launch",
      "Your own app or till screens on the devices in a scene, never an invented screen",
    ],
    visual: <StudioMockup />,
    next: "A finished ad only works once people see it.",
  },
  {
    id: "post",
    step: "Post",
    title: "Posted where your customers scroll, at the hours they do",
    body: (
      <>
        One approval posts the video to your Facebook Page, Instagram, YouTube channel and TikTok, each with its own caption.
        The posting plan starts from recommended East Africa hours, such as weekday lunch and 19:00 to 21:00 on Facebook,
        at 3 posts a week, and you can change any of it. Every post carries its own short link, so you see which platform
        sent the clicks and the leads.
      </>
    ),
    points: ["Best time to post, per platform", "YouTube playlists picked as you post", "Comments on by default, off with one tick"],
    visual: (
      <div className="grid gap-4">
        <CalendarMockup />
        <SceneFigure scene={SCENES.post} sizes="(min-width: 1024px) 34vw, 92vw" className="mx-auto w-full max-w-md" />
      </div>
    ),
    next: "Some posts deserve money behind them. That is usually where budgets get away from people.",
  },
  {
    id: "pay",
    step: "Pay",
    title: "Paid ads with a budget check, a cap and your OK",
    body: (
      <>
        Run ads prepares one plan for Meta, Google and TikTok: a daily budget for each, the days, the total and your cap. A
        plan over the cap cannot be confirmed. Each budget says what it is based on, Meta&apos;s delivery estimate, Google&apos;s
        recommendation or your own past results, and says plainly when there is no source. You confirm in the Studio or
        with one WhatsApp reply. After launch, Meta results arrive every 15 minutes, and on Google MarketFlow makes small
        fixes itself, each with Undo, and asks before the rest.
      </>
    ),
    points: ["Campaigns are created in your own ad accounts", "Confirming twice never spends twice", "A large plan asks for a code sent to your WhatsApp"],
    visual: (
      <div className="grid gap-4">
        <PlanMockup />
        <div className="grid gap-4 sm:grid-cols-[0.8fr_1.2fr] sm:items-center">
          <SceneFigure scene={SCENES.approve} sizes="(min-width: 1024px) 18vw, (min-width: 640px) 44vw, 92vw" />
          <OptimiserMockup />
        </div>
      </div>
    ),
    next: "Then people start asking questions. Here is who answers them.",
  },
  {
    id: "assistant",
    step: "Answer",
    title: "Every question answered at 21:40 as well as at 10:00",
    body: (
      <>
        Vera, the assistant, answers from the knowledge base you write, on your website, your public page and your
        WhatsApp number. She can offer free times from your Google Calendar and book the call. When someone asks for a
        person or mentions a budget above the amount you set, the conversation comes to you. Comments and messages from
        your Facebook Page and Instagram land in one Inbox, tagged by what people want.
      </>
    ),
    points: [
      "Answers from your knowledge base, catalogue and brand details",
      "A visitor who leaves their details becomes a lead, with where they came from",
      "One person stays one lead, however many forms they fill",
    ],
    visual: (
      <div className="grid gap-4">
        <ChatMockup />
        <InboxMockup />
      </div>
    ),
    next: "Not everyone is ready on the first message. The next part is the one most businesses skip.",
  },
  {
    id: "close",
    step: "Follow up",
    title: "Follow-ups that stop the moment they reply",
    body: (
      <>
        A new lead gets a thank-you email straight away with a link to book a call, a WhatsApp message if they agreed to
        one, and follow-ups after one day and three days. It all stops by itself when they reply or book. If nobody on
        your team has contacted them, you are reminded after 15 minutes, 2 hours and 24 hours of business time. Mark a lead
        qualified and a deal opens in your pipeline with the price of what they asked about.
      </>
    ),
    points: ["Return on each campaign: spend, leads, cost per lead, deals won", "A Monday email with the week's numbers", "Reports as PDF, Excel or CSV"],
    visual: (
      <div className="grid gap-4">
        <FollowUpMockup />
        <PipelineMockup />
      </div>
    ),
    next: "There is one more job MarketFlow does every week without being asked.",
  },
  {
    id: "research",
    step: "Learn",
    title: "A weekly look at your competitors, turned into suggestions you approve",
    body: (
      <>
        Each week MarketFlow studies the ads that run longest in your market and what customers of similar businesses
        complain about. When it finds an angle, an offer or a buyer worry you have not covered, it suggests a change. Approve
        it and every new reply, caption and script uses it. Dismiss it and it is not suggested again. Ask the marketing team
        for a campaign plan or a weekly brief and you see the cost before anything runs.
      </>
    ),
    points: ["Never copies a competitor's words", "At most 10 suggestions wait at a time", "Every draft waits for your approval"],
    visual: (
      <div className="grid gap-4 sm:grid-cols-[1.1fr_0.9fr] sm:items-center">
        <ResearchMockup />
        <SceneFigure scene={SCENES.results} sizes="(min-width: 1024px) 20vw, (min-width: 640px) 40vw, 92vw" className="hidden sm:block" />
      </div>
    ),
  },
];

/**
 * One ad's path to a sale in six chapters. The order is the real order of the work (make, post,
 * pay, answer, follow up, learn), so the numbers carry meaning; each chapter ends on a line that
 * the next one answers. A rail joins the chapters on wide screens and fills as the page scrolls
 * where the browser supports scroll-driven animation (static otherwise and with reduced motion).
 */
export function Journey() {
  return (
    <section id="journey" aria-labelledby="journey-title" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
      <h2 id="journey-title" className="max-w-2xl font-display text-3xl font-semibold tracking-tight sm:text-[2.6rem] sm:leading-[1.1]">
        One cake ad, from the first script to the paid order
      </h2>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        Follow an example bakery in Nakuru and one customer, Brian, through the six things MarketFlow does.
      </p>

      <ol className="relative mt-12 space-y-20 lg:space-y-28 lg:pl-16">
        <span aria-hidden className="absolute bottom-0 left-[1.15rem] top-0 hidden w-0.5 rounded-full bg-border lg:block" />
        <span aria-hidden className="journey-rail absolute bottom-0 left-[1.15rem] top-0 hidden w-0.5 origin-top rounded-full bg-primary lg:block" />
        {CHAPTERS.map((c, i) => (
          <li key={c.id} id={c.id} className="relative scroll-mt-24">
            <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12">
              <div className="lg:sticky lg:top-24">
                <span className="absolute -left-16 top-0 hidden h-10 w-10 items-center justify-center rounded-full bg-primary font-display font-semibold text-primary-foreground shadow-soft lg:flex">
                  {i + 1}
                </span>
                <p className="flex items-center gap-2 font-display text-base font-semibold text-primary">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground lg:hidden">{i + 1}</span>
                  {c.step}
                </p>
                <h3 className="mt-2 font-display text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{c.title}</h3>
                <p className="mt-4 text-[16px] leading-relaxed text-muted-foreground">{c.body}</p>
                <ul className="mt-5 space-y-2">
                  {c.points.map((p) => (
                    <li key={p} className="flex gap-2.5 text-[15px] text-foreground">
                      <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      {p}
                    </li>
                  ))}
                </ul>
                {c.id === "assistant" && (
                  <div className="mt-6 rounded-2xl border border-primary/25 bg-primary/5 p-4">
                    <p className="font-semibold text-foreground">Vera is on this page now.</p>
                    <p className="mt-1 text-[15px] text-muted-foreground">
                      Ask her what MarketFlow would do for your business, in your own words. She answers the same way she would
                      answer your customers.
                    </p>
                    <AskVeraButton className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-dark">
                      <MessageCircle className="h-4 w-4" aria-hidden />
                      Ask Vera now
                    </AskVeraButton>
                  </div>
                )}
              </div>
              <div className="min-w-0">{c.visual}</div>
            </div>
            {c.next && (
              <p className="mt-10 flex items-center gap-2 text-[15px] font-medium text-foreground/80 lg:mt-14">
                <ArrowDown className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                {c.next}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
