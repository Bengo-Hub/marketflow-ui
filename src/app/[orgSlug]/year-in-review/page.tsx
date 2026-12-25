"use client";

import { useMemo, useState } from "react";
import { RecapPanel, recapBrandFromTenant } from "@bengo-hub/shared-ui-lib/recap";
import { useTenantBranding } from "@bengo-hub/shared-ui-lib/tenant";
import { recentYears, useBusinessRecap } from "@/hooks/use-business-recap";
import { RECAP_SOURCE_NAMES } from "@/lib/api/customer-recap";

/**
 * The business's Year in Review: its year in store and online on one page (marketflow-api
 * GET /analytics/year-in-review, which merges the POS and Ordering recaps). RecapPanel brings
 * its own heading, the story and the share cards.
 */
export default function BusinessYearPage() {
  const [year, setYear] = useState<number | undefined>(undefined);
  const q = useBusinessRecap(year);
  const { tenant } = useTenantBranding();
  const brand = useMemo(() => recapBrandFromTenant(tenant), [tenant]);
  const years = useMemo(() => recentYears(), []);

  return (
    <RecapPanel
      recap={q.data?.recap ?? null}
      brand={brand}
      loading={q.isLoading}
      error={q.isError ? q.error : undefined}
      onRetry={() => void q.refetch()}
      years={years}
      year={q.data?.year ?? year}
      onYearChange={setYear}
      sourceNames={RECAP_SOURCE_NAMES}
      appKey="marketflow"
    />
  );
}
