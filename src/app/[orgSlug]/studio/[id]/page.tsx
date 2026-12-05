"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Archive, ArchiveRestore, ArrowLeft, ExternalLink, ImageIcon, TriangleAlert } from "lucide-react";
import { funnelUrl, publicProfileUrl } from "@/lib/urls";
import { useTenantProfile } from "@/hooks/use-tenant-profile";
import { Button, buttonVariants } from "@/components/ui/button";
import { CapsuleTabs, EmptyState, ErrorState, GlassPanel, PageHeader, ToneBadge } from "@/components/ui-kit";
import { PosterForm } from "@/components/studio/poster-form";
import { DeleteBriefButton } from "@/components/studio/delete-brief-button";
import { PPBApprovalCard } from "@/components/studio/ppb-approval-card";
import { VersionCard } from "@/components/studio/version-card";
import { VideoAdCard } from "@/components/studio/video-ad-card";
import { VideoAdForm } from "@/components/studio/video-ad-form";
import { useBrief, useCanApprove, useMakeLeadPage, useMakeTextCard, useUpdateBrief } from "@/hooks/use-creative";
import { useIsRestricted } from "@/hooks/use-access";
import { apiErrorMessage } from "@/lib/api/errors";
import { OBJECTIVES, type CreativeVersion } from "@/lib/api/creative";
import { cn } from "@/lib/utils";
import { boostAlternatives } from "@/lib/studio/boost-alternatives";
import { DRAFTS_ANCHOR, showNewDraft } from "@/lib/studio/show-new-draft";
import { JourneyBar } from "@/components/studio/journey-bar";
import { SeriesBoard } from "@/components/studio/series-board";
import { deriveJourney, stepIndex, type JourneyKey } from "@/lib/studio/journey";
import { handoffMessage, readHandoff } from "@/lib/studio/handoff";
import { readPostSeed } from "@/lib/studio/post-seed";
import { textCardWords } from "@/lib/studio/text-card";
import { planIsVideo } from "@/lib/studio/brief-choices";

/** Scrolls to a version's card, or to the form when there is none yet. */
function goTo(versionId?: string) {
  // After the tab switch has rendered.
  window.setTimeout(() => {
    const el = (versionId && document.getElementById(`version-${versionId}`)) || document.getElementById("studio-form");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 50);
}

export default function AdPage() {
  const { orgSlug, id } = useParams<{ orgSlug: string; id: string }>();
  const brief = useBrief(id);
  const update = useUpdateBrief(id);
  const makeLeadPage = useMakeLeadPage(id);
  const makeTextCard = useMakeTextCard(id);
  const tenant = useTenantProfile();
  const flpSlug = tenant.data?.business_type === "flp" ? tenant.data.slug : null;
  const canApprove = useCanApprove();
  // The app reviewer posts and boosts approved ads only: nothing to make, change or archive.
  const restricted = useIsRestricted();
  // A poster to start from: "Make another like this" fills the form from it.
  const [base, setBase] = useState<CreativeVersion | null>(null);
  // A hand-off link opens the right tab and says where the owner came from (item 38).
  const handoff = readHandoff(useSearchParams());
  const [chosen, setMake] = useState<"poster" | "video" | null>(handoff.make ?? null);
  // The journey's last step, to notice when it moves forward (render done, script saved).
  const lastStep = useRef<{ key: JourneyKey; versionId?: string } | null>(null);
  const versionsNow = brief.data?.edges?.versions ?? [];
  // With no choice made, the tab follows what the brief already has: a video ad and no poster opens the video tab.
  // A brief with nothing made yet opens on what its Creative Plan chose (metadata.plan, owner 2026-12-04).
  const hasVideo = versionsNow.some((v) => v.kind === "video_ad");
  const hasPoster = versionsNow.some((v) => v.kind === "poster");
  const make: "poster" | "video" =
    chosen ?? ((hasVideo && !hasPoster) || (!hasVideo && !hasPoster && planIsVideo(brief.data?.metadata)) ? "video" : "poster");
  const journey = brief.data ? deriveJourney(brief.data, make) : null;
  const journeyKey = journey?.current;
  const journeyVersion = journey?.versionId;
  useEffect(() => {
    if (!journeyKey) return;
    const prev = lastStep.current;
    lastStep.current = { key: journeyKey, versionId: journeyVersion };
    if (!prev || prev.versionId !== journeyVersion || stepIndex(journeyKey) <= stepIndex(prev.key)) return;
    // The journey moved on by itself: take the owner to the next step.
    if (prev.key === "make" && journeyKey === "approve") {
      toast.success(make === "video" ? "Your video is ready. Watch it, then press Approve." : "Your poster is ready. Look at it, then press Approve.", {
        action: { label: "Show me", onClick: () => goTo(journeyVersion) },
        duration: 15_000,
      });
    }
    goTo(journeyVersion);
  }, [journeyKey, journeyVersion, make]);

  const back = (
    <Link href={`/${orgSlug}/studio`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
      <ArrowLeft /> All ads
    </Link>
  );

  if (brief.isError) {
    return (
      <div className="space-y-4">
        {back}
        <ErrorState message={apiErrorMessage(brief.error, "Could not load this ad.")} onRetry={() => void brief.refetch()} />
      </div>
    );
  }
  if (!brief.data) {
    return (
      <div className="space-y-4">
        {back}
        <div className="h-24 animate-pulse rounded-[1.25rem] bg-muted" />
        <div className="h-96 animate-pulse rounded-[1.25rem] bg-muted" />
      </div>
    );
  }

  const b = brief.data;
  const versions = b.edges?.versions ?? [];
  const archived = b.status === "archived";
  const goal = OBJECTIVES.find((o) => o.value === b.objective)?.label ?? b.objective;
  const live = versions.filter((v) => v.status !== "rejected" && v.status !== "superseded");
  // A team post opened here (item 36): its caption goes to the publish dialog, its open questions show here.
  const post = readPostSeed(b.metadata);
  const old = versions.filter((v) => v.status === "rejected" || v.status === "superseded");
  const cardWords = textCardWords(b, live);

  return (
    <div className="space-y-6">
      {back}
      <PageHeader
        icon={<ImageIcon />}
        title={b.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {b.offering?.name && <span>{b.offering.name}</span>}
            {b.offering?.type === "PROMOTION" && <ToneBadge tone="warning">Promotion</ToneBadge>}
            <ToneBadge>{goal}</ToneBadge>
            {b.language === "sw" && <ToneBadge>Swahili</ToneBadge>}
          </span>
        }
        actions={
          <>
            {flpSlug ? (
              // A Forever distributor's lead page is their /p page (owner, 2026-11-29).
              <a href={publicProfileUrl(flpSlug)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
                <ExternalLink /> Lead page
              </a>
            ) : typeof b.metadata?.funnel_slug === "string" ? (
              <a href={funnelUrl(b.metadata.funnel_slug)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
                <ExternalLink /> Lead page
              </a>
            ) : (
              !archived && !restricted && (
                <Button variant="outline" disabled={makeLeadPage.isPending} onClick={() => makeLeadPage.mutate()}>
                  <ExternalLink /> {makeLeadPage.isPending ? "Making..." : "Make a lead page"}
                </Button>
              )
            )}
            {!restricted && (
              <Button variant="outline" disabled={update.isPending} onClick={() => update.mutate({ status: archived ? "active" : "archived" })}>
                {archived ? <ArchiveRestore /> : <Archive />} {archived ? "Restore" : "Archive"}
              </Button>
            )}
            {archived && !restricted && <DeleteBriefButton briefId={b.id} title={b.title} />}
          </>
        }
      />

      {!canApprove && !restricted && (
        <GlassPanel>
          <p className="flex gap-2 text-sm text-muted-foreground">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            You can make posters and share them for review. The business owner or an admin approves them.
          </p>
        </GlassPanel>
      )}

      {journey && !archived && !restricted && (
        <JourneyBar
          journey={journey}
          notice={handoff.from ? handoffMessage(handoff.from) : undefined}
          onGo={() => {
            setMake(journey.tab);
            goTo(journey.versionId);
          }}
        />
      )}

      {/* A teaser or story series part shows the whole series in order and a story's bible (owner, 2026-12-05). */}
      <SeriesBoard briefId={b.id} meta={b.metadata} />

      {post?.needs && post.needs.length > 0 && (
        <GlassPanel>
          <p className="flex gap-2 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              <span className="font-medium">Please confirm before posting: </span>
              {post.needs.join("; ")}. These are left out of the caption until you add them.
            </span>
          </p>
        </GlassPanel>
      )}

      {/* Any brief with words but no picture yet (a text-only team post, a team poster brief, a
          poster that failed) can go out as a free branded text card: the words on the brand's
          colours and logo. It is approved and posted like a poster; nothing posts until the owner
          presses Post (owner, 2026-12-03; the rule is decisions log 180, lib/studio/text-card.ts). */}
      {cardWords && !archived && !restricted && (
        <GlassPanel>
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 text-sm text-muted-foreground">
              No picture yet? Post it as a text card: your words on your brand colours and logo, free.
            </p>
            <Button variant="outline" size="sm" disabled={makeTextCard.isPending} onClick={() => makeTextCard.mutate(cardWords)}>
              <ImageIcon /> {makeTextCard.isPending ? "Making..." : "Make a text card"}
            </Button>
          </div>
        </GlassPanel>
      )}

      {/* A pharmacy's medicine ad needs its PPB advert approval reference before it can be approved. */}
      {!archived && <PPBApprovalCard briefId={b.id} canApprove={canApprove && !restricted} />}

      <div className={cn("grid grid-cols-1 gap-6", !restricted && "lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]")}>
        {/* On a phone the posters to review come first once there are some. */}
        <div id="studio-form" className={cn("min-w-0 scroll-mt-24 lg:sticky lg:top-24 lg:self-start", live.length > 0 && "order-2 lg:order-0", restricted && "hidden")}>
          {restricted ? null : archived ? (
            <GlassPanel title="Archived">
              <p className="text-sm text-muted-foreground">Restore this ad to make new posters for it.</p>
            </GlassPanel>
          ) : (
            <div className="space-y-3">
              <CapsuleTabs
                label="What to make"
                options={[
                  { value: "poster" as const, label: "Poster" },
                  { value: "video" as const, label: "Video ad" },
                ]}
                value={make}
                onChange={setMake}
              />
              {make === "poster" ? (
                <PosterForm
                  key={base?.id ?? "new"}
                  brief={b}
                  base={base}
                  onStarted={() => {
                    setBase(null);
                    showNewDraft();
                  }}
                />
              ) : (
                <VideoAdForm brief={b} />
              )}
            </div>
          )}
        </div>

        <div id={DRAFTS_ANCHOR} className="min-w-0 scroll-mt-28 space-y-6">
          {live.length === 0 ? (
            <GlassPanel>
              <EmptyState
                icon={<ImageIcon />}
                title="Nothing made yet"
                description="Make a poster or a video ad. Each one is a draft you can approve, change or discard."
              />
            </GlassPanel>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {live.map((v) =>
                v.kind === "video_ad" ? (
                  <div key={v.id} id={`version-${v.id}`} className="scroll-mt-24 sm:col-span-2">
                    <VideoAdCard
                      briefId={b.id}
                      version={v}
                      canApprove={canApprove}
                      archived={archived}
                      funnelSlug={typeof b.metadata?.funnel_slug === "string" ? b.metadata.funnel_slug : undefined}
                      otherVideos={boostAlternatives(live, v.id)}
                      seedCaption={post?.caption}
                    />
                  </div>
                ) : (
                  <div key={v.id} id={`version-${v.id}`} className="scroll-mt-24">
                    <VersionCard briefId={b.id} version={v} canApprove={canApprove} archived={archived} onRemake={() => setBase(v)} seedCaption={post?.caption} />
                  </div>
                ),
              )}
            </div>
          )}

          {old.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground">
                Discarded and replaced ({old.length})
              </summary>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {old.map((v) =>
                  v.kind === "video_ad" ? (
                    <div key={v.id} className="sm:col-span-2">
                      <VideoAdCard briefId={b.id} version={v} canApprove={false} archived />
                    </div>
                  ) : (
                    <VersionCard key={v.id} briefId={b.id} version={v} canApprove={false} archived onRemake={() => setBase(v)} />
                  ),
                )}
              </div>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
