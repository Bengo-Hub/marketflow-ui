"use client";

import { DeleteVersionButton, RestoreVersionButton } from "@/components/studio/delete-version-button";
import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Plus, Clapperboard, Coins, Film, LoaderCircle, Pencil, Play, RefreshCw, Rocket, RotateCcw, Send, Share2, Trash2, TriangleAlert } from "lucide-react";
import { BuyCreditsBadge } from "@/components/billing/buy-credits-badge";
import { AddCreditsButton } from "@/components/billing/add-credits";
import { Button } from "@/components/ui/button";
import { MAX_SCENES, addScene, canMoveScene, canRemoveScene, moveScene, removeScene } from "@/lib/studio/scene-list";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, GlassPanel, ToneBadge } from "@/components/ui-kit";
import { DeleteForeverDialog, DiscardDialog } from "@/components/studio/discard-dialog";
import { ChangeSceneDialog } from "@/components/studio/change-scene-dialog";
import { CorrectionNote } from "@/components/studio/correction-note";
import { VideoBudget } from "@/components/studio/video-budget";
import { storedBudget } from "@/lib/studio/video-budget";
import { RenderSteps, renderSteps } from "@/components/studio/render-steps";
import { FacePicker } from "@/components/studio/face-picker";
import { MusicMoodPicker } from "@/components/studio/music-mood-picker";
import { SoundPanel } from "@/components/studio/sound-panel";
import { moodFor } from "@/lib/studio/music-mood";
import { BoostDialog } from "@/components/studio/boost-dialog";
import { RunAdsDialog } from "@/components/studio/run-ads-dialog";
import { BrandImagesRequired } from "@/components/media/brand-images-required";
import { PublishDialog } from "@/components/studio/publish-dialog";
import { ShareVideoDialog } from "@/components/studio/video-shares";
import { useApprove } from "@/hooks/use-creative";
import { useCanPublish, useIsAdmin, useIsRestricted } from "@/hooks/use-access";
import { useSubscription } from "@/hooks/use-subscription";
import {
  useApprovePlan,
  useApproveStoryboard,
  useMakeStoryboard,
  useRecomposeEndCard,
  useRedrawActor,
  useResetSettings,
  useRenderVideoAd,
  useRetryVideoAd,
  useReviseVideoAd,
  useHookVariant,
  useSaveScript,
  useVideoAdQuote,
} from "@/hooks/use-video-ads";
import { kes } from "@/lib/api/billing";
import { aspectClass, IN_PROGRESS, mainAsset, posterFrame, STATUS_LABEL, type CreativeVersion } from "@/lib/api/creative";
import {
  frameLabel,
  SHOT_LABEL,
  VIDEO_KINDS,
  videoLengthSeconds,
  videoParts,
  type EndCard,
  type HookScore,
  type SceneChangeEntry,
  type ScriptScene,
  type Shot,
  type Speaker,
  type VideoAdQuote,
  type VideoScript,
} from "@/lib/api/video-ads";
import { adWords } from "@/lib/studio/post-caption";
import { openWithHook, opensWith, rankedHooks } from "@/lib/studio/hook-swap";
import { adLandingUrl } from "@/lib/urls";
import { useTenantProfile } from "@/hooks/use-tenant-profile";
import { quoteErrorText } from "@/lib/studio/quote-error";

const SHOTS: Shot[] = ["presenter", "product_clip", "product_scene", "b_roll", "owner_footage", "end_card"];
const PRESENTER_LIMIT = 200;
/** Who reads a line of a casual ad; "Main voice" keeps the ad's single voice for it. */
const SPEAKERS: { value: Speaker; label: string }[] = [
  { value: "female", label: "Woman" },
  { value: "male", label: "Man" },
  { value: "", label: "Main voice" },
];

/** One video ad version: its script, storyboard, price, progress and the finished video. */
export function VideoAdCard({
  briefId,
  version,
  canApprove,
  archived,
  funnelSlug,
  otherVideos,
  seedCaption,
}: {
  briefId: string;
  version: CreativeVersion;
  /** Other approved videos of the brief, offered beside this one when boosting. */
  otherVideos?: { assetId: string; label: string }[];
  canApprove: boolean;
  archived: boolean;
  /** The ad's own lead page; posts and boosts link to it by default. */
  funnelSlug?: string;
  /** A team post's caption (metadata.post_seed), which the publish dialog starts from. */
  seedCaption?: string;
}) {
  const parts = videoParts(version);
  // The app reviewer does not write scripts, storyboards or renders.
  const restricted = useIsRestricted();
  const kindLabel = VIDEO_KINDS.find((k) => k.value === parts.kind)?.label ?? "Video";
  const busy = IN_PROGRESS.includes(version.status);
  const stageLabel = busy
    ? parts.stage === "storyboard"
      ? "Making the storyboard"
      : parts.stage === "render"
        ? "Making the video"
        : "Writing the script"
    : version.status === "script_ready"
      ? "Script to review"
      : STATUS_LABEL[version.status as keyof typeof STATUS_LABEL] ?? version.status;

  return (
    <GlassPanel
      title={
        <span className="flex flex-wrap items-center gap-2">
          <Film className="size-4" aria-hidden /> Video ad v{version.version_no}
          <ToneBadge>{kindLabel}</ToneBadge>
          <ToneBadge tone={version.status === "failed" ? "danger" : busy ? "warning" : "neutral"}>{stageLabel}</ToneBadge>
        </span>
      }
    >
      {busy && <Progress stage={parts.stage} />}
      <SceneChanges version={version} />
      <CorrectionNote version={version} />
      {parts.stage === "render" && (busy || version.status === "failed") && <RenderSteps steps={renderSteps(version.metadata)} />}
      {version.error && <p className="mb-3 text-sm text-destructive">{version.error}</p>}
      {version.status === "failed" && !archived && !restricted && (
        <RetryFailed briefId={briefId} versionId={version.id} stage={parts.stage} />
      )}
      {version.status === "script_ready" && !archived && !restricted && (
        // A script the team corrected in place opens again with its new words.
        <ScriptReview key={version.metadata?.correction ? "corrected" : "written"} briefId={briefId} version={version} />
      )}
      {canApprove && !version.approved_at && (
        <div className="flex justify-end">
          {!!version.metadata?.discarded_at && <RestoreVersionButton briefId={briefId} versionId={version.id} />}
          <DeleteVersionButton briefId={briefId} versionId={version.id} versionNo={version.version_no} />
        </div>
      )}
      {(version.status === "ready" || version.status === "approved") && (
        <Finished
          briefId={briefId}
          version={version}
          canApprove={canApprove}
          archived={archived}
          funnelSlug={funnelSlug}
          otherVideos={otherVideos}
          seedCaption={seedCaption}
        />
      )}
    </GlassPanel>
  );
}

/** Where this version's scene changes stand (owner, 2026-12-05: a change on hadia's video sat on a
 * version waiting for approval and looked lost): made, being made, or waiting for the owner. */
function SceneChanges({ version }: { version: CreativeVersion }) {
  const list = (version.metadata?.scene_changes as SceneChangeEntry[] | undefined) ?? [];
  if (!list.length) return null;
  const made = version.status === "ready" || version.status === "approved";
  const busy = IN_PROGRESS.includes(version.status);
  const state = made
    ? "made"
    : busy
      ? "being made"
      : version.status === "failed"
        ? "not made: try again below"
        : version.metadata?.change_render
          ? "waiting for its new picture"
          : "waiting for you to approve the plan below";
  return (
    <div className="mb-3 rounded-xl border p-3 text-sm">
      <p className="font-medium">Scene changes in this version</p>
      <ul className="mt-1 space-y-1 text-muted-foreground">
        {list.map((c, i) => (
          <li key={`${c.scene_id}-${c.at ?? i}`} className="flex flex-wrap gap-x-2">
            <span className="font-medium text-foreground">Scene {c.scene_id.replace(/^s/, "")}</span>
            <span className="min-w-0 flex-1 truncate" title={c.change}>
              {c.change || "a new picture or clip"}
            </span>
            <ToneBadge tone={made ? "success" : version.status === "failed" ? "danger" : "warning"}>{state}</ToneBadge>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One Try again for a failed video ad, whatever step failed (marketflow-api RetryVideoAd): a
 * failed script is written again with the same choices, a storyboard that could not start is drawn
 * again from the same script, a failed render runs again with the same
 * approved script, storyboard and plan. The failed try was not charged. */
function RetryFailed({ briefId, versionId, stage }: { briefId: string; versionId: string; stage: string }) {
  const retry = useRetryVideoAd(briefId);
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <Button disabled={retry.isPending} onClick={() => retry.mutate(versionId)}>
        <RotateCcw className="size-4" aria-hidden /> {retry.isPending ? "Starting..." : "Try again"}
      </Button>
      <span className="text-sm text-muted-foreground">
        Nothing was charged for the failed try.{" "}
        {stage === "render"
          ? "The same approved plan is used."
          : stage === "storyboard"
            ? "The storyboard is drawn again from the same script."
            : "The script is written again with the same choices."}
      </span>
    </div>
  );
}

/** The hook variants with their scores before render; "Use this hook" makes one the opening. */
function HookScores({ scores, opening, onUse }: { scores: HookScore[]; opening: string; onUse: (hook: string) => void }) {
  const list = rankedHooks(scores);
  if (list.length === 0) return null;
  const guessed = list.some((h) => h.source !== "model");
  return (
    <div className="rounded-xl border p-3 text-sm">
      <p className="mb-1 font-medium">Hooks, best first</p>
      <p className="mb-2 text-xs text-muted-foreground">
        Scored on stopping the scroll in 2 seconds, curiosity, clarity and honesty.
        {guessed ? " The scoring model was busy, so these are quick estimates." : ""}
      </p>
      <ul className="space-y-2">
        {list.map((h, i) => {
          const current = opensWith(opening, h.hook);
          return (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <ToneBadge tone={h.honesty < 0.5 ? "danger" : "neutral"}>{Math.round(h.score * 100)}</ToneBadge>
              <span className="min-w-0 flex-1">{h.hook}</span>
              {current ? (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Check className="size-3.5" aria-hidden /> Opening
                </span>
              ) : (
                <Button type="button" size="sm" variant="outline" onClick={() => onUse(h.hook)}>
                  Use this hook
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Progress({ stage }: { stage: string }) {
  const text =
    stage === "render"
      ? "Voicing each scene, making the presenter and product scenes, then putting it together. A presenter ad takes about 5 to 10 minutes; this page updates by itself."
      : stage === "storyboard"
        ? "Drawing the presenter and one picture per scene. About a minute."
        : "The script is being written and checked. About a minute.";
  return (
    <p role="status" className="mb-3 flex gap-2 text-sm text-muted-foreground">
      <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden /> {text}
    </p>
  );
}

/** The script editor, the storyboard and the render button with its live price. */
function ScriptReview({ briefId, version }: { briefId: string; version: CreativeVersion }) {
  const parts = videoParts(version);
  const presenter = parts.kind !== "template";
  const [scenes, setScenes] = useState<ScriptScene[]>(parts.script?.scenes ?? []);
  const [card, setCard] = useState<EndCard>(parts.endCard);
  const [mood, setMood] = useState<string | undefined>(parts.script?.mood);
  const [dirty, setDirty] = useState(false);
  const save = useSaveScript(briefId);
  const board = useMakeStoryboard(briefId);
  const approveBoard = useApproveStoryboard(briefId);
  const redraw = useRedrawActor(briefId);
  const approvePlan = useApprovePlan(briefId);
  const recompose = useRecomposeEndCard(briefId);
  const placeAgain = useResetSettings(briefId);
  // The platform owner and subscription-exempt tenants pay no credits: they see the provider cost.
  const { isPlatformOwner, isSubscriptionExempt } = useSubscription();
  const showUSD = !!(isPlatformOwner || isSubscriptionExempt);
  const [newActor, setNewActor] = useState("");
  const [newFace, setNewFace] = useState<string | undefined>(undefined);
  const currentFace = typeof version.metadata?.face_id === "string" ? version.metadata.face_id : "";
  const render = useRenderVideoAd(briefId);
  const shape = aspectClass(version.format);
  const wide = version.format === "1920x1080";
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const approved = !!parts.storyboard?.approved_at;
  const quote = useVideoAdQuote(version.id, !dirty && (!presenter || approved));
  const shots = presenter ? SHOTS : SHOTS.filter((s) => s !== "presenter");

  // Scene order and removal (scene-list.ts): the end card stays last, at least two scenes stay.
  const reorder = (next: ScriptScene[]) => {
    if (next === scenes) return;
    setScenes(next);
    setDirty(true);
  };
  const change = (i: number, patch: Partial<ScriptScene>) => {
    setScenes((list) => list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
    setDirty(true);
  };
  // Casual (UGC) ads may be read by a man and a woman taking turns. Every presenter scene shows
  // the same actor, so a presenter line's voice changes them all together.
  const casual = parts.delivery === "ugc";
  const setSpeaker = (i: number, speaker: Speaker) => {
    setScenes((list) => {
      const presenterLine = list[i]?.shot === "presenter";
      return list.map((s, j) => (j === i || (presenterLine && s.shot === "presenter") ? { ...s, speaker } : s));
    });
    setDirty(true);
  };
  const script: VideoScript = { ...(parts.script ?? { scenes: [] }), scenes, mood };
  const stillFor = (id: string) => parts.storyboard?.stills.find((s) => s.scene_id === id);
  const q = quote.data;
  const [changing, setChanging] = useState<number | null>(null);
  const changingScene = changing === null ? undefined : scenes[changing];

  return (
    <div className="space-y-4">
      <BrandImagesRequired error={render.error ?? board.error} />
      {parts.findings.length > 0 && (
        <div className="rounded-xl border border-warning/40 p-3 text-sm">
          <p className="mb-1 flex items-center gap-2 font-medium">
            <TriangleAlert className="size-4 text-warning" aria-hidden /> Review notes
          </p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {parts.findings.map((f, i) => (
              <li key={i}>
                {f.issue}
                {f.fix ? `: ${f.fix}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      {parts.hookScores.length > 0 && scenes.length > 0 && (
        <HookScores
          scores={parts.hookScores}
          opening={scenes[0].voiceover}
          onUse={(hook) => change(0, { voiceover: openWithHook(scenes[0].voiceover, hook) })}
        />
      )}

      <ol className="space-y-3">
        {scenes.map((s, i) => {
          const still = stillFor(s.id);
          const over = s.shot === "presenter" && s.voiceover.length > PRESENTER_LIMIT;
          return (
            <li key={s.id || i} className="rounded-xl border p-3">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="flex shrink-0 flex-col gap-1.5">
                  {still?.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={still.url} alt={`Storyboard for scene ${i + 1}`} className={`${shape} ${wide ? "w-40" : "w-24"} shrink-0 rounded-lg object-contain bg-muted`} />
                  ) : (
                    <div className={`flex ${shape} ${wide ? "w-40" : "w-24"} shrink-0 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground`}>
                      {still?.source === "footage" ? "Your clip" : `Scene ${i + 1}`}
                    </div>
                  )}
                  {/* Change this scene (owner, 2026-12-05): only this scene's picture is drawn again. */}
                  {parts.storyboard && !dirty && s.shot !== "presenter" && (
                    <Button size="sm" variant="outline" onClick={() => setChanging(i)}>
                      <Pencil /> Change this scene
                    </Button>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Scene ${i + 1} shot`}>
                    {shots.map((shot) => (
                      <button
                        key={shot}
                        type="button"
                        role="radio"
                        aria-checked={s.shot === shot}
                        onClick={() => change(i, { shot })}
                        className={`min-h-9 rounded-full border px-3 text-xs ${s.shot === shot ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                      >
                        {SHOT_LABEL[shot]}
                      </button>
                    ))}
                  </div>
                  <Field label="Voice-over" htmlFor={`vo-${version.id}-${i}`} error={over ? `A presenter scene says at most ${PRESENTER_LIMIT} characters` : null}>
                    <Textarea id={`vo-${version.id}-${i}`} rows={2} value={s.voiceover} onChange={(e) => change(i, { voiceover: e.target.value })} />
                  </Field>
                  {casual && s.voiceover.trim() !== "" && (
                    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={`Scene ${i + 1} voice`}>
                      <span className="text-xs text-muted-foreground">Read by</span>
                      {SPEAKERS.map((sp) => (
                        <button
                          key={sp.value || "one"}
                          type="button"
                          role="radio"
                          aria-checked={(s.speaker ?? "") === sp.value}
                          onClick={() => setSpeaker(i, sp.value)}
                          className={`min-h-9 rounded-full border px-3 text-xs ${(s.speaker ?? "") === sp.value ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <Field label="On-screen caption" htmlFor={`cap-${version.id}-${i}`}>
                    <Input id={`cap-${version.id}-${i}`} maxLength={120} value={s.caption} onChange={(e) => change(i, { caption: e.target.value })} />
                  </Field>
                  {(presenter || s.visual) && (
                    <Field label="What is seen" htmlFor={`vis-${version.id}-${i}`}>
                      <Input id={`vis-${version.id}-${i}`} maxLength={300} value={s.visual ?? ""} onChange={(e) => change(i, { visual: e.target.value })} />
                    </Field>
                  )}
                  <Field label="Sound" htmlFor={`sfx-${version.id}-${i}`} hint="A short sound under this scene, for example a message ping. Leave empty for none.">
                    <Input id={`sfx-${version.id}-${i}`} maxLength={80} value={s.sfx ?? ""} onChange={(e) => change(i, { sfx: e.target.value })} />
                  </Field>
                  <div className="flex flex-wrap gap-1.5">
                    <Button type="button" size="sm" variant="ghost" disabled={!canMoveScene(scenes, i, -1)} onClick={() => reorder(moveScene(scenes, i, -1))} aria-label={`Move scene ${i + 1} up`}>
                      <ArrowUp /> Up
                    </Button>
                    <Button type="button" size="sm" variant="ghost" disabled={!canMoveScene(scenes, i, 1)} onClick={() => reorder(moveScene(scenes, i, 1))} aria-label={`Move scene ${i + 1} down`}>
                      <ArrowDown /> Down
                    </Button>
                    <Button type="button" size="sm" variant="ghost" disabled={!canRemoveScene(scenes, i)} onClick={() => reorder(removeScene(scenes, i))} aria-label={`Remove scene ${i + 1}`}>
                      <Trash2 /> Remove
                    </Button>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <Button type="button" size="sm" variant="outline" disabled={scenes.length >= MAX_SCENES} onClick={() => reorder(addScene(scenes, `s${Date.now()}`))}>
        <Plus /> Add a scene
      </Button>

      <SoundPanel briefId={briefId} version={version} quote={q} showUSD={showUSD}>
        <MusicMoodPicker
          value={mood}
          writers={parts.script?.mood}
          onChange={(choice) => {
            setMood(moodFor(choice, parts.script?.mood));
            setDirty(true);
          }}
        />
      </SoundPanel>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(["headline", "subline", "price", "cta"] as const).map((k) => (
          <Field
            key={k}
            label={{ headline: "End card headline", subline: "End card line", price: "Price shown on the end card (optional)", cta: "Call to action" }[k]}
            hint={k === "price" ? "The product's own price, filled from the offering when it has one. Leave it empty to show no price. This is not what the video costs to make." : undefined}
            htmlFor={`ec-${version.id}-${k}`}
          >
            <Input
              id={`ec-${version.id}-${k}`}
              maxLength={200}
              value={card[k] ?? ""}
              onChange={(e) => {
                setCard({ ...card, [k]: e.target.value });
                setDirty(true);
              }}
            />
          </Field>
        ))}
      </div>

      {dirty && (
        <Button
          variant="outline"
          disabled={save.isPending}
          onClick={() =>
            save.mutate(
              { id: version.id, script, endCard: card },
              {
                onSuccess: () => {
                  setDirty(false);
                  // The script is saved: the next step is the preview (the storyboard).
                  window.setTimeout(() => document.getElementById(`storyboard-${version.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
                },
              },
            )
          }
        >
          <Pencil /> {save.isPending ? "Saving..." : "Save changes"}
        </Button>
      )}

      {!dirty && (
        <div id={`storyboard-${version.id}`} className="space-y-2 rounded-xl border p-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Clapperboard className="size-4" aria-hidden /> Storyboard
          </p>
          {parts.storyboardError && <p className="text-sm text-destructive">{parts.storyboardError}</p>}
          {presenter && parts.storyboard?.actor?.url && (
            // The presenter preview: the face every presenter scene is lip-synced from.
            <figure className="flex flex-col gap-2 sm:flex-row sm:items-start">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={parts.storyboard.actor.url} alt="The presenter" className={`${shape} ${wide ? "w-56" : "w-28"} rounded-lg bg-muted object-contain`} />
              <figcaption className="text-sm text-muted-foreground">{parts.storyboard.actor.prompt}</figcaption>
            </figure>
          )}
          {!parts.storyboard ? (
            <>
              <p className="text-sm text-muted-foreground">
                Before any video is paid for, see {presenter ? "the presenter and " : ""}one picture per scene. About 1 credit, free when every scene uses your
                photos.
              </p>
              <Button variant="outline" disabled={board.isPending} onClick={() => board.mutate(version.id)}>
                {board.isPending ? "Starting..." : "Make the storyboard"}
              </Button>
            </>
          ) : approved ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Check className="size-4 text-success" aria-hidden /> Approved. The pictures are shown beside each scene.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <Button disabled={approveBoard.isPending} onClick={() => approveBoard.mutate(version.id)}>
                  <Check /> Approve the storyboard
                </Button>
                <Button variant="outline" disabled={board.isPending} onClick={() => board.mutate(version.id)}>
                  Make it again
                </Button>
              </div>
              {presenter && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <Field label="New presenter (optional description)" htmlFor={`actor-${version.id}`} hint="Leave empty to redraw from the same description.">
                    <Input id={`actor-${version.id}`} maxLength={300} value={newActor} onChange={(e) => setNewActor(e.target.value)} />
                  </Field>
                  <FacePicker value={newFace ?? currentFace} onChange={setNewFace} />
                  <Button
                    variant="outline"
                    disabled={redraw.isPending}
                    onClick={() => redraw.mutate({ id: version.id, actorPrompt: newActor.trim(), faceId: newFace })}
                  >
                    {redraw.isPending ? "Starting..." : "Draw a new presenter"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {!dirty && (!presenter || approved) && (
        <div className="space-y-2 rounded-xl border p-3" aria-live="polite">
          {quote.isLoading && <p className="text-sm text-muted-foreground">Working out the price...</p>}
          {quote.isError && <p className="text-sm text-destructive">{quoteErrorText(quote.error)}</p>}
          {q && (
            <>
              <p className="text-sm">
                {showUSD ? (
                  <span className="font-semibold">
                    About {usd(q.plan?.cost_usd ?? 0)} at provider prices{q.max_video_usd ? `, ceiling ${usd(q.max_video_usd)}` : ""}
                    {/* Platform staff also see what the business is charged (owner, 2026-12-04). */}
                    {q.credits_needed > 0 ? `. The business pays ${q.credits_needed} AI credits` : ""}
                  </span>
                ) : (
                  <span className="font-semibold">{q.credits_needed} credits</span>
                )}
                {!showUSD && q.balance >= 0 && <span className="text-muted-foreground"> of {q.balance} left</span>}
                {!!q.plan?.cached_scenes && <span className="text-muted-foreground">. {q.plan.cached_scenes} unchanged scenes are reused for free</span>}
              </p>
              {/* The charge is topped up to the real provider cost (owner, 2026-12-05): say so in the quote. */}
              <p className="text-xs text-muted-foreground">The price can rise a little if a backup provider or a quality redo is needed.</p>
              {!showUSD && q.plan?.enhanced && !!q.plain_credits && q.plain_credits < q.credits_needed && (
                <p className="text-xs text-muted-foreground">
                  This includes {q.credits_needed - q.plain_credits} credits for the moving scenes made from your photos and clips. With fewer
                  credits than that, they are shown as they are, for {q.plain_credits} credits.
                </p>
              )}
              <VideoBudget briefId={briefId} versionId={version.id} quote={q} budgetUSD={storedBudget(version.metadata)} showUSD={showUSD} />
              {!q.enough && (
                <BuyCreditsBadge
                  message={
                    q.suggested_bundle
                      ? `Not enough credits: ${q.shortfall} short. The ${q.suggested_bundle.units} credit bundle (${kes(q.suggested_bundle.price_kes)}) covers it.`
                      : `Not enough credits: ${q.shortfall} short. Top up, then come back here to render.`
                  }
                />
              )}
              <GenerationPlan
                quote={q}
                shape={shape}
                wide={wide}
                settings={Object.fromEntries(script.scenes.map((s) => [s.id, s.setting ?? ""]))}
                endCard={endCardPreview(version)}
                showUSD={showUSD}
              />
              {endCardPreview(version) && (
                <Button variant="ghost" size="sm" disabled={recompose.isPending} onClick={() => recompose.mutate(version.id)}>
                  <RefreshCw /> {recompose.isPending ? "Updating the end card..." : "Update the end card preview"}
                </Button>
              )}
              {!q.plan_approved && (
                <Button variant="ghost" size="sm" disabled={placeAgain.isPending} onClick={() => placeAgain.mutate(version.id)}>
                  <RefreshCw /> {placeAgain.isPending ? "Placing the scenes..." : "Place the scenes again from the address"}
                </Button>
              )}
              {q.plan_fingerprint && !q.plan_approved && (
                <Button
                  variant="outline"
                  disabled={approvePlan.isPending || (q.plan?.scenes ?? []).some((s) => s.frame === "generated" && !s.frame_url)}
                  onClick={() => approvePlan.mutate({ id: version.id, fingerprint: q.plan_fingerprint as string })}
                >
                  <Check /> {approvePlan.isPending ? "Approving..." : "Approve the generation plan"}
                </Button>
              )}
              {q.plan_approved && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Check className="size-4 text-success" aria-hidden /> Plan approved. Any change to the script or storyboard asks for it again.
                </p>
              )}
            </>
          )}
          {q && !q.enough ? (
            // Short of credits: the next step is a top-up, never a dead grey button.
            <AddCreditsButton service="ai_credits" size="default" className="w-full sm:w-auto">
              <Coins /> Top up credits to render ({q.shortfall} short)
            </AddCreditsButton>
          ) : (
            <Button className="w-full sm:w-auto" disabled={render.isPending || !q || !q.plan_approved} onClick={() => render.mutate(version.id)}
              title={q && !q.plan_approved ? "Approve the generation plan above first." : undefined}>
              <Play /> {render.isPending ? "Starting..." : q ? (showUSD ? `Render, about ${usd(q.plan?.cost_usd ?? 0)}` : `Render for ${q.credits_needed} credits`) : "Render"}
            </Button>
          )}
        </div>
      )}

      <Button variant="ghost" size="sm" onClick={() => setConfirmDiscard(true)}>
        <Trash2 /> Discard
      </Button>
      <DiscardDialog open={confirmDiscard} onOpenChange={setConfirmDiscard} briefId={briefId} versionId={version.id} what="script" />
      {changingScene && changing !== null && (
        <ChangeSceneDialog
          briefId={briefId}
          versionId={version.id}
          sceneId={changingScene.id}
          sceneNo={changing + 1}
          visual={changingScene.visual}
          finished={false}
          open
          onOpenChange={(o) => !o && setChanging(null)}
        />
      )}
    </div>
  );
}

/**
 * The generation plan: for every scene, the first frame and the exact prompts each provider will
 * receive. The owner approves it before the render; any change to the script or storyboard makes a
 * new plan.
 */
function GenerationPlan({
  quote,
  shape,
  wide,
  settings,
  endCard,
  showUSD,
}: {
  quote: VideoAdQuote;
  shape: string;
  wide: boolean;
  settings: Record<string, string>;
  endCard?: { scene_id: string; url: string };
  /** Platform staff see provider costs in USD; a business sees only its credits. */
  showUSD?: boolean;
}) {
  const scenes = quote.plan?.scenes ?? [];
  if (scenes.length === 0) return null;
  const cost = quote.plan?.cost_usd;
  const ceiling = quote.max_video_usd;
  const missing = scenes.some((s) => s.frame === "generated" && !s.frame_url);
  return (
    <details className="rounded-lg border p-2" open={!quote.plan_approved}>
      <summary className="cursor-pointer text-sm font-medium">Generation plan: what each scene is made from</summary>
      {missing && <p className="mt-2 text-sm text-destructive">Some scenes need a picture from the storyboard. Make the storyboard first.</p>}
      {quote.plan?.enhance_dropped ? (
        <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
          Moving scenes with people did not fit this video&apos;s cost limit, so your pictures are shown as they are. Make it shorter or use fewer
          scenes to get real scenes back.
        </p>
      ) : quote.plan?.plain_scenes?.length ? (
        <p className="mt-2 text-sm text-muted-foreground">
          To stay within this video&apos;s cost limit, {quote.plan.plain_scenes.length === 1 ? "one later scene is" : `${quote.plan.plain_scenes.length} later scenes are`} shown
          as a picture; the opening and the rest are real moving scenes.
        </p>
      ) : null}
      {showUSD && ceiling ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {typeof cost === "number" ? `Provider cost about ${usd(cost)}, ` : ""}within the {usd(ceiling)} ceiling per video. Nothing is made above it.
        </p>
      ) : null}
      <ol className="mt-2 space-y-2">
        {scenes.map((s, i) => (
          <li key={s.scene_id || i} className="flex flex-col gap-2 rounded-lg bg-muted/40 p-2 sm:flex-row">
            {s.frame_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.frame_url} alt={`First frame of scene ${i + 1}`} className={`${shape} ${wide ? "w-32" : "w-16"} shrink-0 rounded bg-muted object-contain`} />
            ) : (
              <div className={`${shape} ${wide ? "w-32" : "w-16"} shrink-0 rounded bg-muted`} />
            )}
            <div className="min-w-0 flex-1 space-y-1 text-xs">
              <p className="text-sm">
                Scene {i + 1}: {SHOT_LABEL[s.shot] ?? s.shot}. First frame: {frameLabel(s)}
                {s.cached ? ". Kept from the last version" : s.route ? `. ${s.route}${s.tier === "premium" ? " (premium)" : ""}` : ""}
              </p>
              {endCard && endCard.scene_id === s.scene_id && (
                <figure className="space-y-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={endCard.url} alt="The end card as it will render" className={`${shape} w-full max-w-md rounded border object-contain`} />
                  <figcaption className="text-muted-foreground">The end card as it will render: the words, your contacts and your logo are drawn by MarketFlow, never by the image model.</figcaption>
                </figure>
              )}
              {settings[s.scene_id] && (
                <p className="break-words text-muted-foreground">
                  <span className="font-medium text-foreground">Setting:</span> {settings[s.scene_id]}
                </p>
              )}
              {s.still_prompt && !s.cached && (
                <p className="break-words text-muted-foreground">
                  <span className="font-medium text-foreground">Picture prompt:</span> {s.still_prompt}
                </p>
              )}
              {s.prompt && (
                <p className="whitespace-pre-line break-words text-muted-foreground">
                  <span className="font-medium text-foreground">Video prompt:</span> {s.prompt}
                </p>
              )}
              {s.negative_prompt && (
                <p className="break-words text-muted-foreground">
                  <span className="font-medium text-foreground">Kept out:</span> {s.negative_prompt}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}

/** Which voices read a finished casual ad, and why one voice read it when two were written. */
function VoicesUsed({ version }: { version: CreativeVersion }) {
  const parts = videoParts(version);
  const { female, male } = parts.voicesUsed;
  if (!female && !male && !parts.twoVoiceNote) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {female && male ? `Read by two voices: ${female} and ${male}.` : null}
      {parts.twoVoiceNote ? ` ${parts.twoVoiceNote}` : null}
    </p>
  );
}

/**
 * A paid A/B of two hooks: hook B is this video opening on another scored hook, every other scene
 * reused. Running both in one boost lets the optimiser pause the loser.
 */
function HookB({ briefId, versionId, scores, opening }: { briefId: string; versionId: string; scores: HookScore[]; opening: string }) {
  const make = useHookVariant(briefId);
  const others = rankedHooks(scores).filter((h) => !opensWith(opening, h.hook) && h.honesty >= 0.5);
  if (others.length === 0) return null;
  return (
    <details className="rounded-xl border p-3">
      <summary className="cursor-pointer text-sm font-medium">Test another hook in paid ads</summary>
      <p className="mt-2 text-xs text-muted-foreground">
        Make hook B, then run both videos in one boost. The weaker one is paused once the results are clear, and the winner teaches your next scripts.
      </p>
      <ul className="mt-2 space-y-2 text-sm">
        {others.map((h, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <ToneBadge tone="neutral">{Math.round(h.score * 100)}</ToneBadge>
            <span className="min-w-0 flex-1">{h.hook}</span>
            <Button type="button" size="sm" variant="outline" disabled={make.isPending} onClick={() => make.mutate({ id: versionId, hook: h.hook })}>
              Make hook B
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The finished video: the player, approve, change scenes, discard. */
function Finished({
  briefId,
  version,
  canApprove,
  archived,
  funnelSlug,
  otherVideos,
  seedCaption,
}: {
  briefId: string;
  version: CreativeVersion;
  canApprove: boolean;
  archived: boolean;
  funnelSlug?: string;
  otherVideos?: { assetId: string; label: string }[];
  seedCaption?: string;
}) {
  const video = mainAsset(version);
  const approve = useApprove(briefId);
  const revise = useReviseVideoAd(briefId);
  const tenant = useTenantProfile();
  const flpSlug = tenant.data?.business_type === "flp" ? tenant.data.slug : null;
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [posting, setPosting] = useState(false);
  const [boosting, setBoosting] = useState(false);
  const [running, setRunning] = useState(false);
  const [sharing, setSharing] = useState(false);
  const admin = useIsAdmin();
  // The player's measured length, so the publish dialog can check TikTok's per-account limit.
  const [measured, setMeasured] = useState<number | undefined>(undefined);
  // Post and Boost: the approving roles and the app reviewer. Changing or discarding: not the reviewer.
  const canPublish = useCanPublish();
  const restricted = useIsRestricted();
  const ready = version.status === "ready";
  const caption = adWords(version.copy as Record<string, unknown> | undefined);
  const parts = videoParts(version);
  const scenes = parts.script?.scenes ?? [];
  const [changing, setChanging] = useState<number | null>(null);
  return (
    <div className="space-y-3">
      <BrandImagesRequired error={revise.error} />
      {video ? (
        <video
          controls
          playsInline
          preload="metadata"
          poster={posterFrame(version)}
          src={video.url}
          onLoadedMetadata={(e) => setMeasured(e.currentTarget.duration)}
          className="mx-auto max-h-[70vh] w-full rounded-xl bg-black"
          aria-label={`Video ad version ${version.version_no}`}
        />
      ) : (
        <p className="text-sm text-muted-foreground">The video file is no longer stored.</p>
      )}
      <VoicesUsed version={version} />
      {!archived && !restricted && scenes.length > 0 && (
        // Change this scene after the video is made (owner, 2026-12-05): the scene is remade and the
        // video put together again, every other scene reused.
        <details className="rounded-xl border p-3">
          <summary className="cursor-pointer text-sm font-medium">Change one scene</summary>
          <ol className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {scenes.map((s, i) => {
              const still = parts.storyboard?.stills.find((st) => st.scene_id === s.id);
              return (
                <li key={s.id || i} className="space-y-1">
                  {still?.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={still.url} alt={`Scene ${i + 1}`} className={`${aspectClass(version.format)} w-full rounded-lg bg-muted object-contain`} />
                  ) : (
                    <div className={`flex ${aspectClass(version.format)} w-full items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground`}>Scene {i + 1}</div>
                  )}
                  <p className="line-clamp-2 text-xs text-muted-foreground">{s.visual || s.caption}</p>
                  {s.shot !== "presenter" && (
                    <Button size="sm" variant="outline" className="w-full" onClick={() => setChanging(i)}>
                      <Pencil /> Change this scene
                    </Button>
                  )}
                </li>
              );
            })}
          </ol>
        </details>
      )}
      {!archived && !restricted && scenes.length > 0 && (
        <HookB briefId={briefId} versionId={version.id} scores={parts.hookScores} opening={scenes[0].voiceover || scenes[0].caption || ""} />
      )}
      {changing !== null && scenes[changing] && (
        <ChangeSceneDialog
          briefId={briefId}
          versionId={version.id}
          sceneId={scenes[changing].id}
          sceneNo={changing + 1}
          visual={scenes[changing].visual}
          finished
          open
          onOpenChange={(o) => !o && setChanging(null)}
        />
      )}
      {!archived && (
        <div className="flex flex-wrap gap-2">
          {ready && canApprove && (
            // The publish dialog opens straight after approving, prefilled with the connected pages
            // and the best time (item 38: the journey moves on by itself). Run ads stays one tap away.
            <Button disabled={approve.isPending} onClick={() => approve.mutate(version.id, {
                onSuccess: () => {
                  if (canPublish && video) setPosting(true);
                },
              })}>
              <Check /> Approve
            </Button>
          )}
          {version.status === "approved" && video && canPublish && (
            <Button onClick={() => setPosting(true)}>
              <Send /> Post
            </Button>
          )}
          {version.status === "approved" && video && canPublish && (
            <Button variant="outline" onClick={() => setRunning(true)}>
              <Rocket /> Run ads
            </Button>
          )}
          {/* The Meta-only boost keeps its extra choices (audience, objective, more videos). */}
          {version.status === "approved" && video && canPublish && (
            <Button variant="ghost" onClick={() => setBoosting(true)}>
              Boost on Meta only
            </Button>
          )}
          {/* Sharing with another business is an admin's (owner 2026-12-01): linked, never copied. */}
          {version.status === "approved" && video && admin && !restricted && (
            <Button variant="ghost" onClick={() => setSharing(true)}>
              <Share2 /> Share
            </Button>
          )}
          {!restricted && (
            <Button variant="outline" disabled={revise.isPending} onClick={() => revise.mutate(version.id)}>
              <Pencil /> Edit the script
            </Button>
          )}
          {ready && !restricted && (
            <Button variant="ghost" onClick={() => setConfirmDiscard(true)}>
              <Trash2 /> Discard
            </Button>
          )}
          {/* A posted video is deleted for good like a poster (owner, 2026-12-28); the calendar keeps its posts. */}
          {version.status === "approved" && canApprove && !restricted && (
            <Button variant="ghost" className="text-destructive" onClick={() => setDeleting(true)}>
              <Trash2 /> Delete for good
            </Button>
          )}
        </div>
      )}
      {video && posting && (
        <PublishDialog
          open={posting}
          onOpenChange={setPosting}
          assetId={video.id}
          versionId={version.id}
          defaultCaption={caption}
          seedCaption={seedCaption}
          videoSeconds={videoLengthSeconds(measured, videoParts(version).script)}
        />
      )}
      {video && boosting && (
        <BoostDialog
          open={boosting}
          onOpenChange={setBoosting}
          assetId={video.id}
          versionId={version.id}
          defaultText={caption}
          otherVideos={otherVideos}
          hooks={videoParts(version).script?.hooks}
          defaultLink={adLandingUrl({ flpSlug, funnelSlug, briefId, source: "facebook", medium: "paid" })}
        />
      )}
      {running && <RunAdsDialog open={running} onOpenChange={setRunning} versionId={version.id} />}
      {sharing && <ShareVideoDialog open={sharing} onOpenChange={setSharing} versionId={version.id} />}
      <DiscardDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        briefId={briefId}
        versionId={version.id}
        what="video"
        canDeleteForever={canApprove}
      />
      <DeleteForeverDialog open={deleting} onOpenChange={setDeleting} briefId={briefId} versionId={version.id} what="video" />
    </div>
  );
}

/** "USD 1.20" */
function usd(v: number): string {
  return `USD ${v.toFixed(2)}`;
}

/** The end card preview the storyboard composed (its still with the words, contacts and logo). */
function endCardPreview(version: CreativeVersion): { scene_id: string; url: string } | undefined {
  const sb = version.metadata?.storyboard as { end_card_preview?: { scene_id?: string; url?: string } } | undefined;
  const p = sb?.end_card_preview;
  return p?.url && p.scene_id ? { scene_id: p.scene_id, url: p.url } : undefined;
}
