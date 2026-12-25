"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { RecapPanel, type RecapBrand } from "@bengo-hub/shared-ui-lib/recap";
import { AppCanvas } from "@/components/ui-kit";
import { RECAP_SOURCE_NAMES, readCustomerRecap, type CustomerRecapRead } from "@/lib/api/customer-recap";

// MarketFlow's neutral default when the business has no brand colour.
const FALLBACK_PRIMARY = "#1f2937";

/** The customer's page: the business's brand, their year in the shared panel, nothing else. */
export function CustomerRecapView({ token }: { token: string }) {
  const [read, setRead] = useState<CustomerRecapRead | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void readCustomerRecap(token).then((r) => {
      if (live) setRead(r);
    });
    return () => {
      live = false;
    };
  }, [token, attempt]);

  const retry = useCallback(() => {
    setRead(null);
    setAttempt((n) => n + 1);
  }, []);

  const page = read?.state === "ready" ? read.page : null;
  const business = page?.business.name || "";
  const brand: RecapBrand = useMemo(
    () => ({
      name: business,
      logoUrl: page?.business.logo_url ?? null,
      theme: { primary: page?.business.primary_color || FALLBACK_PRIMARY },
    }),
    [business, page?.business.logo_url, page?.business.primary_color],
  );
  const first = page?.first_name?.trim();
  const labels = useMemo(
    () =>
      business
        ? { heroTitle: (y: number) => (first ? `${first}, your ${y} with ${business}` : `Your ${y} with ${business}`) }
        : undefined,
    [business, first],
  );

  return (
    <div className="app-surface relative min-h-dvh">
      <AppCanvas />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
        {read?.state === "invalid" ? (
          <Notice title="This link is not valid any more">
            Year in Review links work until the end of March after the year they are about. Ask the business to send you a new one.
          </Notice>
        ) : read?.state === "empty" ? (
          <Notice title="Nothing to show yet">There is no year in review for this link. It shows once you have visited a few times.</Notice>
        ) : (
          <RecapPanel
            recap={page?.recap ?? null}
            brand={brand}
            loading={read === null}
            error={read?.state === "error" ? true : undefined}
            onRetry={retry}
            labels={labels}
            sourceNames={RECAP_SOURCE_NAMES}
          />
        )}
      </main>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="max-w-xl">
      <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-3 text-base text-muted-foreground">{children}</p>
    </section>
  );
}
