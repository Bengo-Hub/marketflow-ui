"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, ExternalLink } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { RemedyLink } from "@/lib/api/ads";

/** The numbered steps of a remedy and a button to each page they are done on, the first one filled. */
export function RemedySteps({ steps, links }: { steps?: string[]; links?: RemedyLink[] }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const shown = (links ?? []).filter((l) => l.url || l.page);
  if (!steps?.length && !shown.length) return null;
  return (
    <div className="mt-2 space-y-3 text-foreground">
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
