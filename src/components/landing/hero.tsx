import Image from "next/image";
import { CalendarCheck, MessageCircle, ShieldCheck, Video } from "lucide-react";
import { WorkspaceCta } from "./account-cta";
import { AskVeraButton } from "./vera";
import { SCENES } from "./scenes";

const CHANNELS = ["Facebook", "Instagram", "WhatsApp", "YouTube", "TikTok", "Google Ads", "Google Calendar"];

/** Glass notes over the hero photo: the three things that just happened in the example workspace. */
const CHIPS = [
  { icon: Video, text: "Cake video posted to 4 platforms", place: "sm:-left-6 sm:top-8" },
  { icon: MessageCircle, text: "Brian asked about prices at 21:40. Vera answered.", place: "sm:-right-4 sm:bottom-24" },
  { icon: CalendarCheck, text: "Call booked for Friday 10:00", place: "sm:left-10 sm:-bottom-6" },
];

/**
 * The top of the home page: the whole promise in one line (make the ad, post it, answer the
 * leads), the two ways in (create a workspace, or ask the assistant on this page) and the real
 * MarketFlow screens on devices (the Codevertex website's scene). The only motion on load is one
 * staggered rise, skipped with reduced motion.
 */
export function Hero() {
  const scene = SCENES.hero;
  return (
    <section className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-8 sm:px-6 md:pt-14 lg:grid-cols-[1fr_1.05fr] lg:gap-12 lg:pb-20">
      <div>
        <p className="animate-rise inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">
          For small businesses, by Codevertex
        </p>
        <h1
          className="animate-rise mt-5 font-display text-[2.45rem] font-semibold leading-[1.04] tracking-[-0.025em] text-foreground sm:text-[3.6rem]"
          style={{ "--rise-delay": "80ms" } as React.CSSProperties}
        >
          Make the ad, post it, and answer every lead it brings in.
        </h1>
        <p className="animate-rise mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground" style={{ "--rise-delay": "160ms" } as React.CSSProperties}>
          MarketFlow writes and makes your video ads, posts them to Facebook, Instagram, YouTube and TikTok at the hours
          your customers are online, and answers every enquiry on WhatsApp and your website until the sale is closed.
        </p>
        <div className="animate-rise mt-7 grid gap-3 min-[420px]:flex min-[420px]:flex-wrap" style={{ "--rise-delay": "240ms" } as React.CSSProperties}>
          <WorkspaceCta className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-primary px-6 text-base font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-dark">
            Create your workspace
          </WorkspaceCta>
          <AskVeraButton className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-border bg-card/70 px-6 text-base font-semibold text-foreground transition-colors hover:bg-accent">
            <MessageCircle className="h-4 w-4 text-primary" aria-hidden />
            Ask Vera a question
          </AskVeraButton>
        </div>
        <p className="animate-rise mt-5 flex items-start gap-2 text-sm text-muted-foreground" style={{ "--rise-delay": "320ms" } as React.CSSProperties}>
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          Nothing is posted or paid for outside the approvals and spending caps you set.
        </p>
      </div>

      <div className="animate-rise relative" style={{ "--rise-delay": "200ms" } as React.CSSProperties}>
        <figure className="relative overflow-hidden rounded-[1.75rem] bg-muted shadow-lift">
          <Image
            src={scene.src}
            alt={scene.alt}
            width={scene.width}
            height={scene.height}
            sizes="(min-width: 1152px) 560px, (min-width: 1024px) 50vw, 100vw"
            preload
            className="h-auto w-full"
          />
          <figcaption className="absolute right-3 top-3 rounded-full bg-card/90 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
            Example workspace
          </figcaption>
        </figure>
        <ul className="mt-4 grid gap-2 sm:mt-0 sm:contents">
          {CHIPS.map(({ icon: Icon, text, place }) => (
            <li key={text} className={`glass-strong relative z-10 flex items-center gap-2 rounded-2xl px-3 py-2 text-sm font-medium text-foreground sm:absolute sm:max-w-[15rem] ${place}`}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>

      <div className="lg:col-span-2">
        <p className="text-sm text-muted-foreground">Connects to the accounts you already use</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {CHANNELS.map((c) => (
            <li key={c} className="rounded-full border border-border bg-card/60 px-3.5 py-1.5 text-sm font-medium text-foreground">
              {c}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
