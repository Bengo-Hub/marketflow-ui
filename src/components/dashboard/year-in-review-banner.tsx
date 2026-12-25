"use client";

import { useMemo } from "react";
import { RecapLauncher, recapBrandFromTenant, useRecapSeason } from "@bengo-hub/shared-ui-lib/recap";
import { useTenantBranding } from "@bengo-hub/shared-ui-lib/tenant";
import { useBusinessRecap } from "@/hooks/use-business-recap";

/**
 * The season's Year in Review banner at the top of the dashboard (1 December to the end of
 * January), with the one-time spotlight on the first visit. Fetched only in season; nothing
 * renders without a year to show.
 */
export function YearInReviewBanner({ orgSlug }: { orgSlug: string }) {
  const season = useRecapSeason();
  // No year: the API picks the season's, and the page shares this cached answer.
  const q = useBusinessRecap(undefined, season !== null);
  const { tenant } = useTenantBranding();
  const brand = useMemo(() => recapBrandFromTenant(tenant), [tenant]);
  if (!season) return null;
  return <RecapLauncher recap={q.data?.recap ?? null} brand={brand} appKey="marketflow" href={`/${orgSlug}/year-in-review`} />;
}
