"use client";

import { useQuery } from "@tanstack/react-query";
import { EmptyState } from "@/components/ui-kit";
import { METRIC_LABELS, pct, seoApi, type SearchTermsSummary } from "@/lib/api/seo";

const num = new Intl.NumberFormat("en-KE");

/** The top search terms with clicks, impressions, CTR, position and the page they reached. */
export function SearchTermsTable({ summary }: { summary: SearchTermsSummary | null }) {
  if (!summary || summary.terms.length === 0) {
    return (
      <EmptyState
        title="No search terms yet"
        description="Search terms appear after the first daily read. Google's numbers run about three days behind."
      />
    );
  }
  const path = (u: string) => {
    try {
      return new URL(u).pathname;
    } catch {
      return u;
    }
  };
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <caption className="px-3 py-2 text-left text-xs text-muted-foreground">
          {summary.start} to {summary.end}, from {summary.property}
        </caption>
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Search term</th>
            <th className="px-3 py-2 text-right font-medium">Clicks</th>
            <th className="px-3 py-2 text-right font-medium">Seen</th>
            <th className="px-3 py-2 text-right font-medium">CTR</th>
            <th className="px-3 py-2 text-right font-medium">Position</th>
            <th className="px-3 py-2 font-medium">Page</th>
          </tr>
        </thead>
        <tbody>
          {summary.terms.map((t) => (
            <tr key={t.query} className="border-t">
              <td className="px-3 py-2">{t.query}</td>
              <td className="px-3 py-2 text-right tabular-nums">{num.format(t.clicks)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{num.format(t.impressions)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{pct(t.ctr)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{t.position.toFixed(1)}</td>
              <td className="max-w-56 truncate px-3 py-2">
                {t.page && (
                  <a href={t.page} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    {path(t.page)}
                  </a>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The Business Profile's last 28 days and last month's keywords, shown beside the search terms. */
export function ProfilePerformanceCard({ enabled }: { enabled: boolean }) {
  const q = useQuery({ queryKey: ["seo", "performance"], queryFn: seoApi.performance, enabled, staleTime: 10 * 60_000 });
  if (!enabled) return null;
  const d = q.data;
  return (
    <section className="space-y-3 rounded-xl border bg-card p-5" aria-labelledby="perf-title">
      <h2 id="perf-title" className="text-base font-semibold">Business Profile, last 28 days</h2>
      {q.isLoading && <p className="text-sm text-muted-foreground">Reading your profile...</p>}
      {d && d.state !== "connected" && <p className="text-sm text-muted-foreground">{d.message}</p>}
      {d && d.state === "connected" && (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Object.entries(d.totals).map(([k, v]) => (
              <div key={k} className="rounded-lg bg-muted/40 p-3">
                <dt className="text-xs text-muted-foreground">{METRIC_LABELS[k] ?? k}</dt>
                <dd className="text-lg font-semibold tabular-nums">{num.format(v)}</dd>
              </div>
            ))}
          </dl>
          {d.keywords.length > 0 && (
            <div>
              <h3 className="mb-1 text-sm font-medium">What people searched to find you last month</h3>
              <ul className="flex flex-wrap gap-2 text-sm">
                {d.keywords.map((k) => (
                  <li key={k.keyword} className="rounded-full border px-2.5 py-0.5">
                    {k.keyword} <span className="text-muted-foreground">{k.below_threshold ? `under ${k.value}` : num.format(k.value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
