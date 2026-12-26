"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { TikTokPostOptions } from "@/components/studio/tiktok-post-options";
import { emptyTikTokDraft, tiktokOptions, tiktokProblem, withTikTokDefaults, type TikTokDraft } from "@/lib/studio/tiktok-post";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, ToneBadge } from "@/components/ui-kit";
import { useBestTimes, usePostPlan, usePrepareVideo, usePublishAccounts, useSchedulePost } from "@/hooks/use-publishing";
import { useTenantProfile } from "@/hooks/use-tenant-profile";
import { aiLabelOn } from "@/lib/ai-label";
import { apiErrorMessage } from "@/lib/api/errors";
import { CAPTION_LIMIT, PLATFORM_LABEL, presetAccounts, publishingApi, windowLabel, type PublishAccount } from "@/lib/api/publishing";
import { DestinationAvatar, PlatformTag } from "@/components/studio/destination-avatar";
import { cn } from "@/lib/utils";
import { studioExtrasApi, type PostPlanExtras, type YouTubePostOptions } from "@/lib/api/studio-extras";
import { PostPlanChannels } from "./post-plan-channels";

const bestFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });
import { reconnectToDeleteHint } from "@/lib/studio/delete-from-platform";
import { mergeCaption } from "@/lib/studio/post-seed";
import { uploadPostCost } from "@/lib/studio/upload-post";
import { BuyCreditsBadge } from "@/components/billing/buy-credits-badge";
import { creditsExhaustedMessage, isCreditsExhausted } from "@/lib/api/credits-exhausted";
import { billingHref } from "@/lib/urls";

/** The local date and time a datetime-local input shows, for a Date. */
export function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Posts an approved video to the business's own accounts, now or at a set time. Accounts whose
 * platform is not switched on yet, or that lost a permission, are shown but cannot be picked, so
 * the owner sees why. The server checks every rule again before anything is posted.
 */
export function PublishDialog({
  open,
  onOpenChange,
  assetId,
  versionId,
  defaultCaption,
  seedCaption,
  photo = false,
  videoSeconds = 0,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assetId: string;
  versionId: string;
  /** The ad's own words, shown until the server's caption (contacts, lead page link) loads. */
  defaultCaption?: string;
  /** A team post's own caption (metadata.post_seed): it leads, followed by the plan's contact lines. */
  seedCaption?: string;
  /** An approved poster: it posts as a picture to Facebook and Instagram; YouTube and TikTok take videos only. */
  photo?: boolean;
  /** The video's length, checked against the TikTok account's limit (0 when unknown; the server checks it too). */
  videoSeconds?: number;
}) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const accounts = usePublishAccounts(open);
  // The 9:16 copy a vertical platform needs starts now, so "Post now" does not wait for it.
  usePrepareVideo(assetId, open && !photo);
  const schedule = useSchedulePost();
  // What the post starts with (accounts, caption, AI label, best time): the same server rule the
  // WhatsApp approval shows and posts (owner, 2026-11-25). Anything the person changes wins.
  const preset = usePostPlan(versionId, open);
  const [pickedByHand, setPicked] = useState<string[] | null>(null);
  const picked = useMemo(() => pickedByHand ?? presetAccounts(preset.data), [pickedByHand, preset.data]);
  const [edited, setCaption] = useState<string | null>(null);
  const planned = preset.data?.caption ?? defaultCaption;
  const caption = edited ?? (seedCaption ? mergeCaption(seedCaption, planned) : planned ?? "");
  const profile = useTenantProfile();
  const [aiTick, setAITick] = useState<boolean | null>(null);
  const ai = aiTick ?? preset.data?.ai_generated ?? aiLabelOn(profile.data?.metadata);
  // The plan's extras: per-platform hashtags, the playlist name to offer, a teaser part's planned time.
  const extras = preset.data as (typeof preset.data & PostPlanExtras) | undefined;
  const seriesAt = extras?.series_at ? new Date(extras.series_at) : null;
  // "Now" is fixed when the dialog opens, so render stays pure; the server moves a past time to now.
  const [openedAt] = useState(() => Date.now());
  // A teaser series part starts scheduled at its planned time (owner, 2026-11-30: in order).
  const [laterTick, setLater] = useState<boolean | null>(null);
  const later = laterTick ?? (seriesAt !== null && seriesAt.getTime() > openedAt);
  const [whenTyped, setWhen] = useState<string | null>(null);
  const when = whenTyped ?? (seriesAt && seriesAt.getTime() > openedAt ? toLocalInput(seriesAt) : toLocalInput(new Date(openedAt + 60 * 60_000)));
  const [kids, setKids] = useState(false);
  // Comments are on by default on every platform (owner, 2026-11-29); the person can untick them.
  const [comments, setComments] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const list = useMemo(() => accounts.data ?? [], [accounts.data]);
  const pickedAccounts = useMemo(() => list.filter((a) => picked.includes(a.id)), [list, picked]);
  const youtube = pickedAccounts.some((a) => a.platform === "youtube");
  // YouTube playlists (owner, 2026-11-30): pick the channel's own, or name a new one.
  const ytAccount = pickedAccounts.find((a) => a.platform === "youtube");
  const playlists = useQuery({
    queryKey: ["youtube-playlists", ytAccount?.id],
    queryFn: () => studioExtrasApi.youtubePlaylists(ytAccount!.id),
    enabled: open && !!ytAccount,
    staleTime: 5 * 60_000,
  });
  const [playlistIds, setPlaylistIds] = useState<string[]>([]);
  const [newPlaylistOn, setNewPlaylistOn] = useState(false);
  const [newPlaylistTyped, setNewPlaylist] = useState<string | null>(null);
  const newPlaylist = newPlaylistTyped ?? extras?.playlist_name ?? "";
  const playlistRoom = 5 - playlistIds.length - (newPlaylistOn ? 1 : 0);
  // One TikTok account per post: TikTok's options and consent belong to the account they show.
  const tiktokAccount = pickedAccounts.find((a) => a.platform === "tiktok");
  const [tiktokDraft, setTikTokDraft] = useState<TikTokDraft>(emptyTikTokDraft);
  const [tiktokConsent, setTikTokConsent] = useState(false);
  const creator = useQuery({
    queryKey: ["tiktok-creator-info", tiktokAccount?.id],
    queryFn: () => publishingApi.tiktokCreatorInfo(tiktokAccount!.id),
    enabled: open && !!tiktokAccount,
    staleTime: 0, // TikTok asks for fresh creator info each time the options are shown
  });
  const tiktok = withTikTokDefaults(tiktokDraft, creator.data);
  const tiktokBlock = tiktokAccount ? tiktokProblem(tiktok, creator.data, videoSeconds, tiktokConsent) : null;
  // The posting plan's best times for the picked platforms (marketflow-api postingplan).
  const plan = useBestTimes(open);
  const [bestTimeTick, setBestTime] = useState<boolean | null>(null);
  const bestTime = bestTimeTick ?? preset.data?.best_time ?? false;
  const pickedPlatforms = useMemo(() => [...new Set(pickedAccounts.map((a) => a.platform))], [pickedAccounts]);
  // An owner's own upload costs AI credits for each platform on a plan without it (owner, 2026-12-05).
  const uploadCost = uploadPostCost(preset.data, pickedPlatforms);
  const [creditsRefusal, setCreditsRefusal] = useState<string | null>(null);
  const whenDate = new Date(when);
  const whenInvalid = later && (Number.isNaN(whenDate.getTime()) || whenDate.getTime() < openedAt);

  const toggle = (a: PublishAccount, on: boolean) => {
    if (!on) {
      setPicked(picked.filter((id) => id !== a.id));
      return;
    }
    if (a.platform !== "tiktok") {
      setPicked([...picked, a.id]);
      return;
    }
    // Picking another TikTok account replaces the first and starts its choices over.
    setTikTokDraft(emptyTikTokDraft);
    setTikTokConsent(false);
    setPicked([...picked.filter((id) => list.find((x) => x.id === id)?.platform !== "tiktok"), a.id]);
  };

  const submit = () => {
    setError(null);
    setCreditsRefusal(null);
    const ytOptions: YouTubePostOptions | undefined =
      youtube && (playlistIds.length > 0 || (newPlaylistOn && newPlaylist.trim()))
        ? { playlist_ids: playlistIds, new_playlist: newPlaylistOn ? newPlaylist.trim() : undefined }
        : undefined;
    schedule.mutate(
      {
        ...(ytOptions ? { youtube: ytOptions } : {}),
        asset_id: assetId,
        connected_account_ids: picked,
        caption: caption.trim(),
        scheduled_at: later ? whenDate.toISOString() : undefined,
        best_time: bestTime || undefined,
        made_for_kids: youtube && kids,
        allow_comments: comments,
        ai_generated: ai,
        ...(tiktokAccount && creator.data
          ? { tiktok: tiktokOptions(tiktok, creator.data), tiktok_consent: tiktokConsent }
          : {}),
      },
      {
        onSuccess: () => {
          setPicked(null);
          onOpenChange(false);
        },
        onError: (e) =>
          isCreditsExhausted(e) ? setCreditsRefusal(creditsExhaustedMessage(e)) : setError(apiErrorMessage(e, "Could not schedule the post")),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Wide on a desktop so the destinations sit two to a row; full width (less the gutter) on a phone. */}
      <DialogContent className="sm:max-w-2xl lg:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{photo ? "Post this poster" : "Post this video"}</DialogTitle>
          <DialogDescription>It goes to your own pages and channels.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Where to post</legend>
            {accounts.isLoading && <p className="text-sm text-muted-foreground">Loading your accounts...</p>}
            {accounts.isError && <p className="text-sm text-destructive">{apiErrorMessage(accounts.error, "Could not load your accounts")}</p>}
            {accounts.isSuccess && list.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No page or channel is connected yet.{" "}
                <Link href={`/${orgSlug}/settings/integrations`} className="font-medium text-primary hover:underline">
                  Connect one
                </Link>
              </p>
            )}
            <PostPlanChannels posts={preset.data?.posts} />
            {preset.data?.skipped.map((s) => (
              <p key={s.display_name} className="text-xs text-muted-foreground">{s.display_name} cannot take it: {s.reason}.</p>
            ))}
            <div className="grid gap-2 sm:grid-cols-2">
            {list.map((a) => {
              // A poster goes to Facebook and Instagram only; video platforms say so instead of hiding.
              const videoOnly = photo && (a.platform === "youtube" || a.platform === "tiktok");
              const blocked = !a.enabled || a.needs_reconnect || videoOnly;
              return (
                <label
                  key={a.id}
                  className={cn(
                    "flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2 transition-colors",
                    blocked ? "cursor-not-allowed border-border opacity-60" : "cursor-pointer hover:border-primary/50",
                    picked.includes(a.id) ? "border-primary bg-primary/5" : "border-border",
                  )}
                >
                  <Checkbox
                    checked={picked.includes(a.id)}
                    disabled={blocked}
                    onCheckedChange={(on) => toggle(a, on === true)}
                    aria-label={`${PLATFORM_LABEL[a.platform]}: ${a.display_name}`}
                  />
                  <DestinationAvatar account={a} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{a.display_name || PLATFORM_LABEL[a.platform]}</span>
                    <PlatformTag platform={a.platform} />
                  </span>
                  {videoOnly ? (
                    <span className="text-xs text-muted-foreground">Videos only. Make it move to post here.</span>
                  ) : !a.enabled ? (
                    <ToneBadge tone="neutral">Not switched on yet</ToneBadge>
                  ) : a.needs_reconnect ? (
                    <ToneBadge tone="warning">Reconnect</ToneBadge>
                  ) : reconnectToDeleteHint(a) ? (
                    <span className="text-xs text-muted-foreground">{reconnectToDeleteHint(a)}</span>
                  ) : null}
                </label>
              );
            })}
            </div>
          </fieldset>

          <Field
            label="Caption"
            htmlFor="publish-caption"
            hint={`${caption.length} of ${CAPTION_LIMIT}. The first line is the YouTube title. Caption links cannot be tapped on Instagram, TikTok, YouTube Shorts or Facebook Reels, so each platform's post gets its own short link with a "Link in bio" line.`}
            error={caption.length > CAPTION_LIMIT ? `Keep it under ${CAPTION_LIMIT} characters` : null}
          >
            <Textarea id="publish-caption" rows={4} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </Field>
          {extras?.hashtags && extras.hashtags.length > 0 && (
            <p className="-mt-2 text-xs text-muted-foreground">
              Each platform&apos;s post ends with as many of these as it rewards (Instagram and TikTok 5, YouTube 3, Facebook 2): {extras.hashtags.join(" ")}
            </p>
          )}
          {extras?.series_label && seriesAt && (
            <p className="text-xs text-muted-foreground">
              {extras.series_label} of a teaser series, planned for {bestFmt.format(seriesAt)}. Post the series in order so each ad points to the next.
            </p>
          )}

          {ytAccount && (
            <fieldset className="space-y-2 rounded-lg border border-border px-3 py-2">
              <legend className="px-1 text-sm font-medium">YouTube playlists</legend>
              {playlists.isLoading && <p className="text-xs text-muted-foreground">Loading your playlists...</p>}
              {playlists.isError && <p className="text-xs text-destructive">{apiErrorMessage(playlists.error, "Could not load your playlists")}</p>}
              {playlists.data && playlists.data.length > 0 && (
                <div className="grid max-h-40 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {playlists.data.map((p) => {
                    const on = playlistIds.includes(p.id);
                    return (
                      <label key={p.id} className="flex items-center gap-2 text-sm">
                        <Checkbox checked={on} disabled={!on && playlistRoom <= 0}
                          onCheckedChange={(v) => setPlaylistIds(v === true ? [...playlistIds, p.id] : playlistIds.filter((x) => x !== p.id))} />
                        <span className="min-w-0 truncate">{p.title}</span>
                        <span className="text-xs text-muted-foreground">{p.items}</span>
                      </label>
                    );
                  })}
                </div>
              )}
              {playlists.data && playlists.data.length === 0 && <p className="text-xs text-muted-foreground">Your channel has no playlists yet.</p>}
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={newPlaylistOn} disabled={!newPlaylistOn && playlistRoom <= 0} onCheckedChange={(v) => setNewPlaylistOn(v === true)} />
                Add to a new playlist
              </label>
              {newPlaylistOn && (
                <Input aria-label="New playlist name" value={newPlaylist} maxLength={150} placeholder="Playlist name" onChange={(e) => setNewPlaylist(e.target.value)} />
              )}
              <p className="text-xs text-muted-foreground">The video goes into these once YouTube has it. Up to 5 playlists.</p>
            </fieldset>
          )}

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={later} onCheckedChange={(on) => setLater(on === true)} />
              Schedule for later
            </label>
            {later && (
              <Field label="Post at" htmlFor="publish-when" error={whenInvalid ? "Pick a time in the future" : null}>
                <Input id="publish-when" type="datetime-local" value={when} min={toLocalInput(new Date(openedAt))} onChange={(e) => setWhen(e.target.value)} />
              </Field>
            )}
            {pickedPlatforms.length > 0 && (
              <div className="space-y-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox className="mt-0.5" checked={bestTime} onCheckedChange={(on) => setBestTime(on === true)} />
                  <span>
                    Post at each platform&apos;s best time
                    <span className="block text-xs text-muted-foreground">
                      Each post waits for its platform&apos;s next best window{later ? " after the time above" : ""}
                      {plan.data ? `, in ${plan.data.timezone}` : ""}.
                    </span>
                  </span>
                </label>
                {plan.data && (
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {pickedPlatforms.map((p) => {
                      const info = plan.data.platforms[p];
                      if (!info) return null;
                      const next = new Date(info.next_best_time);
                      return (
                        <li key={p} className="flex flex-wrap items-center gap-x-2">
                          <span className="font-medium text-foreground">{PLATFORM_LABEL[p]}</span>
                          <span>next best time {bestFmt.format(next)}</span>
                          {later && (
                            <button type="button" className="text-primary hover:underline" onClick={() => setWhen(toLocalInput(next))}>
                              Use it
                            </button>
                          )}
                          <span className="basis-full">{info.windows.map(windowLabel).join("; ")}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-2 text-sm">
              <Checkbox className="mt-0.5" checked={comments} onCheckedChange={(on) => setComments(on === true)} />
              <span>
                Allow comments
                <span className="block text-xs text-muted-foreground">
                  {tiktokAccount
                    ? "For Facebook, Instagram and YouTube. TikTok has its own Comment box below."
                    : "People can comment on the post. Untick to turn comments off."}
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 text-sm">
              <Checkbox className="mt-0.5" checked={ai} onCheckedChange={(on) => setAITick(on === true)} />
              <span>
                Made with AI
                <span className="block text-xs text-muted-foreground">
                  Turns on each platform&apos;s own AI label for this post. Meta, TikTok and YouTube ask for it on realistic AI video.
                </span>
              </span>
            </label>

            {youtube && (
              <label className="flex items-start gap-2 text-sm">
                <Checkbox className="mt-0.5" checked={kids} onCheckedChange={(on) => setKids(on === true)} />
                <span>
                  Made for kids (YouTube)
                  <span className="block text-xs text-muted-foreground">
                    Kids videos have comments and notifications turned off by YouTube. Tick it only if children are the audience.
                  </span>
                </span>
              </label>
            )}
          </div>

          {tiktokAccount && (
            <TikTokPostOptions
              info={creator.data}
              loading={creator.isLoading}
              error={creator.isError ? apiErrorMessage(creator.error, "Could not load your TikTok account") : null}
              draft={tiktok}
              onChange={setTikTokDraft}
              consent={tiktokConsent}
              onConsent={setTikTokConsent}
            />
          )}

          {tiktokBlock && !creator.isLoading && !creator.isError && (
            <p className="text-xs text-muted-foreground">{tiktokBlock}</p>
          )}

          {uploadCost.line && (
            <p className="text-sm text-muted-foreground" data-testid="upload-post-cost">
              {uploadCost.line}
            </p>
          )}
          {(uploadCost.short || creditsRefusal) && (
            <div className="space-y-1">
              <BuyCreditsBadge message={creditsRefusal ?? "You need more AI credits to post this upload."} />
              <p className="text-xs text-muted-foreground">
                Or{" "}
                <a href={billingHref()} className="font-medium text-primary hover:underline">
                  choose a plan that includes posting
                </a>{" "}
                and post your uploads free.
              </p>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={schedule.isPending}>
            Cancel
          </Button>
          <Button
            onClick={submit}
            disabled={schedule.isPending || picked.length === 0 || whenInvalid || caption.length > CAPTION_LIMIT || !!tiktokBlock || uploadCost.short}
          >
            {schedule.isPending ? "Working..." : later || bestTime ? "Schedule" : "Post now"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
