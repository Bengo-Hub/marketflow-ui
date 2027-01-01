"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, ExternalLink } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { PlatformAnswer, RemedyLink } from "@/lib/api/ads";

/**
 * The platform's own words, the numbered steps of a remedy and a button to each page they are done on,
 * the first one filled.
 */
export function RemedySteps({ steps, links, said }: { steps?: string[]; links?: RemedyLink[]; said?: PlatformAnswer }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const shown = (links ?? []).filter((l) => l.url || l.page);
  if (!steps?.length && !shown.length && !said) return null;
  return (
    <div className="mt-2 space-y-3 text-foreground">
      {said && <PlatformWords said={said} />}
      {!!steps?.length && (
        <ol className="list-decimal space-y-1 pl-5">
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      )}
      {shown.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {shown.map((l, i) => {
            const look = buttonVariants({ variant: i === 0 ? "default" : "outline" });
            return l.url ? (
              <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer" className={look}>
                {l.label} <ExternalLink aria-hidden />
              </a>
            ) : (
              <Link key={l.label} href={`/${orgSlug}/${l.page}`} className={look}>
                {l.label} <ArrowRight aria-hidden />
              </Link>
            );
          })}
        </div>
      )}
    </div>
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
