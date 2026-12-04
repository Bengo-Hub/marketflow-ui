"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { todayPromptsApi, type TodayPrompt } from "@/lib/api/today-prompts";

/**
 * Today's ideas for this business, refetched while the day's set is still being written (at most
 * a few times, 20 seconds apart), then cached for the session's hour.
 */
export function useTodayPrompts() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({
    queryKey: ["today-prompts", orgSlug],
    queryFn: todayPromptsApi.get,
    staleTime: 60 * 60_000,
    retry: 1,
    refetchInterval: (q) => (q.state.data?.generating && q.state.dataUpdateCount < 6 ? 20_000 : false),
  });
}

/**
 * "Made for you today": a highlighted row of pills, one per idea the marketing team wrote for
 * today. A tap fills the box (onPick) and sends nothing. Shared by the team chat, the Studio and
 * the chat page.
 */
export function TodayPromptsRow({ onPick, maxLength, className }: { onPick: (prompt: string) => void; maxLength?: number; className?: string }) {
  const q = useTodayPrompts();
  const items = q.data?.enabled ? q.data.items : [];
  if (!items.length) return null;
  const pick = (p: TodayPrompt) => onPick(maxLength ? p.prompt.slice(0, maxLength) : p.prompt);
  return (
    <section aria-label="Made for you today" className={cn("rounded-xl border border-primary/30 bg-primary/5 p-3", className)}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 className="text-sm font-semibold">Made for you today</h3>
        <p className="text-xs text-muted-foreground">
          {q.data?.generating ? "Your team is writing today's ideas. These are ready now." : "Video and poster ideas from your market, season and best sellers. Tap one to fill the box."}
        </p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {items.map((p) => (
          <li key={p.title + p.offering}>
            <button
              type="button"
              onClick={() => pick(p)}
              title={p.why_today ? `${p.why_today}\n\n${p.prompt}` : p.prompt}
              className="inline-flex max-w-full items-center gap-2 rounded-full border border-primary/40 bg-background px-3 py-1.5 text-left text-sm transition-colors hover:border-primary hover:bg-primary/10 active:scale-[0.99]"
            >
              <span className="shrink-0 rounded-full bg-primary/15 px-1.5 text-[11px] font-medium uppercase tracking-wide text-primary">
                {p.format === "poster" ? "Poster" : "Video"}
              </span>
              <span className="truncate">{p.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
