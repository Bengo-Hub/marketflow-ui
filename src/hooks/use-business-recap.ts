"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { businessRecapApi } from "@/lib/api/customer-recap";

/**
 * The business's Year in Review across POS and online orders. The API keeps it for 15 minutes (a
 * finished year a day), so a long staleTime is safe; year undefined means the season's year.
 */
export function useBusinessRecap(year?: number, enabled = true) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({
    queryKey: ["analytics", "year-in-review", orgSlug, year ?? "season"],
    queryFn: () => businessRecapApi.get(year),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
    placeholderData: keepPreviousData,
  });
}

/** The years the picker offers: this one and the two before it. */
export function recentYears(now = new Date()): number[] {
  const y = now.getFullYear();
  return [y, y - 1, y - 2];
}
