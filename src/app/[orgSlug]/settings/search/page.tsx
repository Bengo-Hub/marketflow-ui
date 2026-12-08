"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { ErrorState, PageHeader } from "@/components/ui-kit";
import { ReviewsList } from "@/components/seo/reviews-list";
import { SearchStatusCard } from "@/components/seo/search-status-card";
import { ProfilePerformanceCard, SearchTermsTable } from "@/components/seo/search-terms";
import { seoApi } from "@/lib/api/seo";

/**
 * Search and Google profile (growth plan Phase 6): what people search before they find the
 * business, the Business Profile's numbers beside them, and Google reviews with Vera's replies.
 */
export default function SearchPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const q = useQuery({ queryKey: ["seo", "insights"], queryFn: seoApi.insights, retry: false });
  const status = (q.error as { response?: { status?: number } } | null)?.response?.status;
  const linked = !!q.data?.business_profile.linked;

  return (
    <div className="space-y-6">
      <PageHeader icon={<Search />} title="Search and Google profile"
        description="What people search on Google before they find you, your Business Profile's numbers and your Google reviews." />
      {status === 403 ? (
        <p className="rounded-xl border p-5 text-sm">
          Search insights are not in your plan.{" "}
          <Link href={`/${orgSlug}/settings/billing`} className="font-medium text-primary hover:underline">See plans</Link>
        </p>
      ) : q.isError ? (
        <ErrorState onRetry={() => void q.refetch()} />
      ) : q.data ? (
        <>
          <SearchStatusCard data={q.data} />
          <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
            <section id="terms" className="space-y-2" aria-labelledby="terms-title">
              <h2 id="terms-title" className="text-lg font-semibold">Top search terms</h2>
              <SearchTermsTable summary={q.data.search_console.summary} />
            </section>
            <ProfilePerformanceCard enabled={linked} />
          </div>
          <ReviewsList enabled={linked} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Loading...</p>
      )}
    </div>
  );
}
