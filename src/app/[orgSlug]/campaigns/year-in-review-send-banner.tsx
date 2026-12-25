"use client";

import { useEffect, useState } from "react";
import { CalendarRange, X } from "lucide-react";
import { useRecapSeason } from "@bengo-hub/shared-ui-lib/recap";
import { FeatureLock, useFeature } from "@bengo-hub/shared-ui-lib/subscription";
import { Button } from "@/components/ui/button";
import { SendRecapDialog } from "./send-recap-dialog";

const dismissKey = (year: number) => `mf:recap-send-banner:${year}:dismissed`;

/**
 * The season's call to send customers their Year in Review (1 December to the end of January),
 * at the top of Campaigns so it is seen without looking for it. Closing it hides it for that year.
 */
export function YearInReviewSendBanner() {
  const year = useRecapSeason();
  const has = useFeature("customer_year_recap");
  const [hidden, setHidden] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!year) return;
    try {
      setHidden(window.localStorage.getItem(dismissKey(year)) === "1");
    } catch {
      setHidden(false);
    }
  }, [year]);

  if (!year || hidden) return null;

  const dismiss = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(dismissKey(year), "1");
    } catch {
      // Private mode: it stays hidden for this visit only.
    }
  };

  const action = (
    <Button variant="secondary" size="lg" onClick={() => setOpen(true)}>
      <CalendarRange />
      Send Year in Review
    </Button>
  );

  return (
    <section aria-labelledby="recap-send-title" className="relative rounded-2xl bg-primary px-6 py-6 text-primary-foreground sm:px-8">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Hide until next year"
        className="absolute right-3 top-3 rounded-md p-1.5 opacity-80 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
      <div className="flex flex-wrap items-center justify-between gap-5 pr-8">
        <div className="max-w-2xl">
          <h2 id="recap-send-title" className="text-2xl font-bold tracking-tight">
            Send your customers their {year}
          </h2>
          <p className="mt-1.5 text-base opacity-90">
            Each customer gets their own page of the year with you: what they came back for, their busiest month and more. A thank you
            that brings them back.
          </p>
        </div>
        {has ? action : <FeatureLock feature="customer_year_recap" mode="block">{action}</FeatureLock>}
      </div>
      {has && open && <SendRecapDialog year={year} open={open} onOpenChange={setOpen} />}
    </section>
  );
}
