"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStoryCover } from "@/hooks/use-video-ads";
import { GlassPanel, ToneBadge, type Tone } from "@/components/ui-kit";
import { studioExtrasApi, type SeriesBoard as Board, type SeriesBoardPart } from "@/lib/api/studio-extras";
import { cn } from "@/lib/utils";

/** The ad's series part as stored on its brief (marketflow-api creative.SeriesPart), or null. */
export function seriesPartOf(meta: Record<string, unknown> | undefined): { id: string; kind?: string } | null {
  const s = meta?.series as { id?: unknown; kind?: unknown } | undefined;
  return s && typeof s.id === "string" && s.id ? { id: s.id, kind: typeof s.kind === "string" ? s.kind : undefined } : null;
}

const STATUS: Record<SeriesBoardPart["status"], { label: string; tone: Tone }> = {
  planned: { label: "Not made yet", tone: "neutral" },
  making: { label: "Being made", tone: "info" },
  failed: { label: "Failed, make again", tone: "danger" },
  to_review: { label: "Ready to review", tone: "warning" },
  approved: { label: "Approved", tone: "primary" },
  scheduled: { label: "Post planned", tone: "info" },
  posted: { label: "Posted", tone: "success" },
  archived: { label: "Archived", tone: "neutral" },
};

/**
 * Cover posters for a story series (Phase 5): the series cover and this episode's cover, drawn
 * from the cast key art with the best scored title and the cliffhanger line. Priced as a poster.
 */
function CoverButtons({ briefId }: { briefId: string }) {
  const cover = useStoryCover(briefId);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Covers from your cast:</span>
      <Button size="sm" variant="outline" disabled={cover.isPending} onClick={() => cover.mutate({ briefId, scope: "episode" })}>
        <ImageIcon /> This episode&apos;s cover
      </Button>
      <Button size="sm" variant="outline" disabled={cover.isPending} onClick={() => cover.mutate({ briefId, scope: "series" })}>
        <ImageIcon /> Series cover
      </Button>
      <span className="w-full text-xs text-muted-foreground">Each cover is a poster and uses the poster price in AI credits.</span>
    </div>
  );
}

/** "Episode 2", "The finale", "Clue 1" or "The reveal". */
export function partLabel(kind: Board["kind"], p: Pick<SeriesBoardPart, "index" | "total">): string {
  const last = p.index === p.total;
  if (kind === "story") return last ? "The finale" : `Episode ${p.index}`;
  return last ? "The reveal" : `Clue ${p.index}`;
}

const when = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function fmt(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : when.format(d);
}

/**
 * The series board (owner, 2026-12-05): on an ad that is part of a teaser or story series, every
 * part in order with its planned post time and where it stands, and a story series' bible (the
 * premise, genre and recurring cast), so the owner makes and posts them in order.
 */
export function SeriesBoard({ briefId, meta }: { briefId: string; meta: Record<string, unknown> | undefined }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const part = seriesPartOf(meta);
  const q = useQuery({
    queryKey: ["creative-series", briefId],
    queryFn: () => studioExtrasApi.seriesBoard(briefId),
    enabled: !!part,
    staleTime: 30_000,
    retry: 1,
  });
  if (!part || !q.data) return null;
  const b = q.data;
  const story = b.kind === "story";
  const posted = b.parts.filter((p) => p.status === "posted").length;
  return (
    <GlassPanel
      title={story ? "Story series" : "Teaser series"}
      description={`${b.parts.length} ${story ? "episodes" : "ads"}, ${posted} posted. Make and post them in order so each one points to the next.`}
    >
      <div className="space-y-4">
        {story && b.story && (
          <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">The story</p>
              {b.story.genre && <ToneBadge tone="primary">{b.story.genre}</ToneBadge>}
            </div>
            <p className="text-muted-foreground">{b.story.premise}</p>
            {b.story.cast.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="The characters">
                {b.story.cast.map((c) => (
                  <li key={c.name} className="rounded-lg bg-muted px-2.5 py-1.5 text-xs" title={c.look || undefined}>
                    <span className="font-medium">{c.name}</span>
                    {c.role && <span className="text-muted-foreground">, {c.role}</span>}
                    {c.voice && <span className="text-muted-foreground"> ({c.voice} voice)</span>}
                  </li>
                ))}
              </ul>
            )}
            {b.cta && <p className="text-xs text-muted-foreground">The finale asks: {b.cta}</p>}
          </div>
        )}
        {story && <CoverButtons briefId={briefId} />}
        <ol className="space-y-2" aria-label={story ? "Episodes in order" : "Ads in order"}>
          {b.parts.map((p) => {
            const s = STATUS[p.status] ?? STATUS.planned;
            const time = p.status === "posted" && p.posted_at ? `Posted ${fmt(p.posted_at)}` : p.publish_at ? `Planned for ${fmt(p.publish_at)}` : "";
            return (
              <li
                key={p.brief_id}
                aria-current={p.current ? "true" : undefined}
                className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-2.5 text-sm", p.current ? "border-primary bg-primary/5" : "border-border")}
              >
                <span className="w-24 shrink-0 font-medium">{partLabel(b.kind, p)}</span>
                <span className="min-w-0 flex-1">
                  {p.current ? (
                    <span className="block truncate">{p.line || p.title} <span className="text-xs text-muted-foreground">(this ad)</span></span>
                  ) : (
                    <Link href={`/${orgSlug}/studio/${p.brief_id}`} className="block truncate hover:underline">
                      {p.line || p.title}
                    </Link>
                  )}
                  {time && <span className="block text-xs text-muted-foreground">{time}</span>}
                </span>
                <ToneBadge tone={s.tone}>{s.label}</ToneBadge>
              </li>
            );
          })}
        </ol>
      </div>
    </GlassPanel>
  );
}
