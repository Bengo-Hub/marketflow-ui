"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, ExternalLink } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { PlatformAnswer, RemedyLink } from "@/lib/api/ads";

/**
 * The platform's own words and the numbered steps of a remedy, each with the button to its page right
 * under it. A link that belongs to no step stands below them. The page to start with is the filled one.
 */
export function RemedySteps({ steps, links, said, onLeave }: { steps?: string[]; links?: RemedyLink[]; said?: PlatformAnswer; onLeave?: () => void }) {
  const shown = (links ?? []).filter((l) => l.url || l.page);
  if (!steps?.length && !shown.length && !said) return null;
  const ofStep = (n: number) => shown.filter((l) => l.step === n);
  const rest = shown.filter((l) => !l.step || l.step > (steps?.length ?? 0));
  const buttons = (of: RemedyLink[]) =>
    of.length > 0 && (
      <div className="mt-2 flex flex-wrap gap-2">
        {of.map((l) => (
          <RemedyButton key={l.label} link={l} first={l === shown[0]} onLeave={onLeave} />
        ))}
      </div>
    );
  return (
    <div className="mt-2 space-y-3 text-foreground">
      {said && <PlatformWords said={said} />}
      {!!steps?.length && (
        <ol className="list-decimal space-y-2 break-words pl-5">
          {steps.map((s, i) => (
            <li key={s}>
              <p>{s}</p>
              {buttons(ofStep(i + 1))}
            </li>
          ))}
        </ol>
      )}
      {buttons(rest)}
    </div>
  );
}

/** A platform's page opens in a new tab, a page of MarketFlow in this one. */
function RemedyButton({ link: l, first, onLeave }: { link: RemedyLink; first: boolean; onLeave?: () => void }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const look = buttonVariants({ variant: first ? "default" : "outline" });
  return l.url ? (
    <a href={l.url} target="_blank" rel="noopener noreferrer" className={look} onClick={onLeave}>
      {l.label} <ExternalLink aria-hidden />
    </a>
  ) : (
    <Link href={`/${orgSlug}/${l.page}`} className={look}>
      {l.label} <ArrowRight aria-hidden />
    </Link>
  );
}

/**
 * What the platform answered, word for word, apart from MarketFlow's explanation above it, so the
 * owner can check one against the other and show it to the platform's support.
 */
function PlatformWords({ said }: { said: PlatformAnswer }) {
  const facts = [
    said.code ? `Error ${said.code}${said.subcode ? ` (${said.subcode})` : ""}` : "",
    said.step ? `while ${said.step}` : "",
    said.at ? new Date(said.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "",
    said.trace_id ? `support id ${said.trace_id}` : "",
  ].filter(Boolean);
  return (
    <figure className="rounded-lg border bg-muted/40 p-3">
      <figcaption className="text-xs font-medium text-muted-foreground">{said.by}&apos;s own words</figcaption>
      <blockquote className="mt-1 whitespace-pre-line break-words">
        {said.title && <p className="font-medium">{said.title}</p>}
        <p>{said.message}</p>
      </blockquote>
      {facts.length > 0 && <p className="mt-1 break-words text-xs text-muted-foreground">{facts.join(", ")}</p>}
    </figure>
  );
}
