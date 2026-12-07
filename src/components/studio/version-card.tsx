"use client";

import { useState } from "react";
import { Check, Clock, Copy, Download, Film, MoreVertical, PenLine, RefreshCw, Repeat2, Rocket, Send, Share2, Trash2, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CapsuleTabs, Field, ToneBadge, humanize, type Tone } from "@/components/ui-kit";
import { DeleteForeverDialog, DiscardDialog } from "@/components/studio/discard-dialog";
import { BuyCreditsBadge, useAiCreditsOut } from "@/components/billing/buy-credits-badge";
import { DeleteVersionButton, RestoreVersionButton } from "@/components/studio/delete-version-button";
import { useApprove, useExtend, useMotion, useRevise, useDownloadAsset } from "@/hooks/use-creative";
import { useCanPublish, useIsRestricted } from "@/hooks/use-access";
import { PublishDialog } from "@/components/studio/publish-dialog";
import { BoostDialog } from "@/components/studio/boost-dialog";
import { RunAdsDialog } from "@/components/studio/run-ads-dialog";
import { RedrawDialog, canRedraw } from "@/components/studio/redraw-dialog";
import { adWords } from "@/lib/studio/post-caption";
import { apiErrorMessage } from "@/lib/api/errors";
import { creativeApi, expiresAt, IN_PROGRESS, mainAsset, posterFrame, STATUS_LABEL, type CreativeVersion, type Tier, type VersionStatus } from "@/lib/api/creative";
import { uploadDeletedAfterPost } from "@/lib/studio/upload-post";
import { API_URL } from "@/lib/urls";
import { cn } from "@/lib/utils";

const TONE: Record<VersionStatus, Tone> = {
  queued: "warning",
  rendering: "warning",
  ready: "info",
  script_ready: "info",
  failed: "danger",
  approved: "success",
  rejected: "neutral",
  superseded: "neutral",
};

const ASPECT: Record<string, string> = { "1080x1080": "aspect-square", "1080x1350": "aspect-[4/5]", "1080x1920": "aspect-[9/16]" };
const when = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short" });

type Open = "revise" | "motion" | "share" | "discard" | "post" | "redraw" | "runads" | "boost" | "forever" | null;

export function VersionCard({
  briefId,
  version: v,
  canApprove,
  archived,
  onRemake,
  seedCaption,
}: {
  briefId: string;
  version: CreativeVersion;
  canApprove: boolean;
  archived: boolean;
  onRemake: () => void;
  /** A team post's own caption (metadata.post_seed), which the publish dialog starts from. */
  seedCaption?: string;
}) {
  const [open, setOpen] = useState<Open>(null);
  const canPublish = useCanPublish();
  const approve = useApprove(briefId);
  const download = useDownloadAsset();
  const extend = useExtend(briefId);
  // The app reviewer only looks at posters: no discard, edits, new posters, share links or extensions.
  const reviewer = useIsRestricted();
  const asset = mainAsset(v);
  const busy = IN_PROGRESS.includes(v.status);
  const finished = v.status === "ready" || v.status === "approved";
  const isPoster = v.kind === "poster";
  // A motion poster ("Make it move") is a video, so it posts like a video ad (owner, 2026-12-03).
  const isMotion = v.kind === "video";
  // An upload deleted after posting has nothing left to post or download.
  const postable = (isPoster || isMotion) && !uploadDeletedAfterPost(v);
  const expires = expiresAt(v);
  const restricted = v.metadata?.restricted_categories ?? [];
  const extended = !!v.metadata?.extended_at;
  const editable = !archived && isPoster && (finished || v.status === "superseded");
  const redrawable = canRedraw(v, archived, canApprove);

  return (
    <article className="glass flex min-w-0 flex-col overflow-hidden rounded-[1.25rem]">
      <div className={cn("relative w-full bg-muted", ASPECT[v.format] ?? "aspect-[4/5]", v.format === "1080x1920" && "max-h-[32rem]")}>
        {uploadDeletedAfterPost(v) ? (
          // An owner's upload is deleted once it is posted (owner, 2026-12-05): no broken player.
          <div className="flex size-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
            <Check className="size-5 text-primary" aria-hidden />
            Posted; your upload was deleted after posting.
          </div>
        ) : asset && finished ? (
          v.kind === "video" ? (
            <video src={asset.url} poster={posterFrame(v)} controls playsInline loop preload="metadata" className="size-full object-contain" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={asset.url} alt={v.copy?.headline || `Poster version ${v.version_no}`} className="size-full object-contain" loading="lazy" />
          )
        ) : asset && !busy ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={asset.url} alt="" className="size-full object-contain opacity-50" loading="lazy" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
            {busy ? (
              <>
                <span className="size-6 animate-spin rounded-full border-2 border-primary/30 border-t-primary motion-reduce:animate-none" aria-hidden />
                {/* An uploaded video is only made ready for social media (no AI, no credits); it is not a motion poster. */}
                {v.metadata?.source === "upload"
                  ? "Preparing your video for social media. This takes a minute or two."
                  : v.kind === "video"
                    ? "Making the motion poster. This takes a few minutes."
                    : "Making the poster. About a minute."}
              </>
            ) : v.status === "failed" ? (
              <>
                <TriangleAlert className="size-5 text-destructive" />
                {v.error || "This poster could not be made."}
              </>
            ) : (
              "The files of this version are gone."
            )}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-sm font-semibold">Version {v.version_no}</span>
          {v.kind === "video" && <ToneBadge tone="primary">Motion</ToneBadge>}
          {v.metadata?.text_card && <ToneBadge>Text card</ToneBadge>}
          {v.tier === "premium" && <ToneBadge>Premium</ToneBadge>}
          <ToneBadge tone={TONE[v.status]} className="ml-auto">
            {STATUS_LABEL[v.status] ?? humanize(v.status)}
          </ToneBadge>
        </div>

        {v.copy?.headline && <p className="line-clamp-2 text-sm text-foreground">{v.copy.headline}</p>}

        {restricted.length > 0 && (
          <p className="flex gap-2 rounded-xl bg-warning/10 px-3 py-2 text-xs text-warning">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
            Mentions {restricted.map(humanize).join(", ").toLowerCase()}. Ad platforms review these closely; check the words before you approve.
          </p>
        )}

        <p className="text-xs text-muted-foreground">
          {v.status === "approved" && v.approved_at
            ? `Approved ${when.format(new Date(v.approved_at))}. ${expires ? "" : "Kept."}`
            : null}
          {/* An approved video is removed 48 hours after it is posted or downloaded (owner, 2026-11-10). */}
          {v.status === "approved" && expires ? (
            <span className="font-medium text-warning">Used, so it will be removed {when.format(new Date(expires))}: download a copy to keep it.</span>
          ) : null}
          {v.status !== "approved" && expires ? `Files kept until ${when.format(new Date(expires))}.` : null}
          {v.credits > 0 && ` ${v.credits} credits.`}
          {v.metadata?.recompose && " Words changed, no charge."}
        </p>

        <div className="mt-auto flex flex-wrap items-center gap-2">
          {v.status === "ready" && canApprove && !archived && (
            // The publish dialog opens straight after approving (item 38: the journey moves on).
            <Button
              size="sm"
              disabled={approve.isPending}
              onClick={() => approve.mutate(v.id, { onSuccess: () => postable && canPublish && asset && setOpen("post") })}
            >
              <Check /> Approve
            </Button>
          )}
          {v.status === "approved" && postable && asset && canPublish && !archived && (
            <Button size="sm" onClick={() => setOpen("post")}>
              <Send /> Post
            </Button>
          )}
          {/* An approved video of the owner's own (an upload or a motion poster) runs as an ad like a
              made video (owner, 2026-12-05): the same Run ads and Meta boost paths. */}
          {v.status === "approved" && isMotion && postable && asset && canPublish && !archived && (
            <Button size="sm" variant="outline" onClick={() => setOpen("runads")}>
              <Rocket /> Run ads
            </Button>
          )}
          {v.status === "approved" && isMotion && postable && asset && canPublish && !archived && (
            <Button size="sm" variant="ghost" onClick={() => setOpen("boost")}>
              Boost on Meta only
            </Button>
          )}
          {(v.status === "ready" || v.status === "failed") && !archived && !reviewer && (
            <Button size="sm" variant="outline" onClick={() => setOpen("discard")}>
              <X /> Discard
            </Button>
          )}
          {canApprove && !v.approved_at && !reviewer && !!v.metadata?.discarded_at && <RestoreVersionButton briefId={briefId} versionId={v.id} />}
          {canApprove && !v.approved_at && !reviewer && <DeleteVersionButton briefId={briefId} versionId={v.id} versionNo={v.version_no} />}
          {/* An approved poster is deleted for good like a video (owner, 2026-12-07). */}
          {canApprove && !!v.approved_at && (isPoster || isMotion) && !busy && !reviewer && (
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setOpen("forever")}>
              <Trash2 /> Delete for good
            </Button>
          )}
          {asset && finished && !uploadDeletedAfterPost(v) && (
            // The API serves the file as an attachment and records the download (an approved video then
            // starts its removal countdown), so the file is saved and no tab opens.
            <Button size="sm" variant="ghost" disabled={download.isPending} onClick={() => download.mutate(asset.id)}>
              <Download /> {download.isPending ? "Downloading..." : "Download"}
            </Button>
          )}
          {(finished || editable || redrawable) && !reviewer && (
            <DropdownMenu>
              <DropdownMenuTrigger aria-label={`More for version ${v.version_no}`} className="ml-auto inline-flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent">
                <MoreVertical className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {editable && (
                  <DropdownMenuItem onClick={() => setOpen("revise")}>
                    <PenLine /> Change the words
                  </DropdownMenuItem>
                )}
                {editable && (
                  <DropdownMenuItem onClick={() => setOpen("motion")}>
                    <Film /> Make it move
                  </DropdownMenuItem>
                )}
                {isPoster && !archived && (
                  <DropdownMenuItem onClick={onRemake}>
                    <Repeat2 /> New poster like this
                  </DropdownMenuItem>
                )}
                {redrawable && (
                  <DropdownMenuItem onClick={() => setOpen("redraw")}>
                    <RefreshCw /> Redraw with latest
                  </DropdownMenuItem>
                )}
                {finished && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setOpen("share")}>
                      <Share2 /> Share for review
                    </DropdownMenuItem>
                  </>
                )}
                {v.status === "ready" && !extended && !archived && (
                  <DropdownMenuItem disabled={extend.isPending} onClick={() => extend.mutate(v.id)}>
                    <Clock /> Keep for 7 days
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {open === "post" && asset && (
        <PublishDialog
          open
          onOpenChange={(o) => !o && setOpen(null)}
          assetId={asset.id}
          versionId={v.id}
          photo={!isMotion}
          defaultCaption={adWords(v.copy as Record<string, unknown> | undefined)}
          seedCaption={seedCaption}
        />
      )}

      {open === "runads" && <RunAdsDialog open onOpenChange={(o) => !o && setOpen(null)} versionId={v.id} />}
      {open === "boost" && asset && (
        <BoostDialog
          open
          onOpenChange={(o) => !o && setOpen(null)}
          assetId={asset.id}
          versionId={v.id}
          defaultText={adWords(v.copy as Record<string, unknown> | undefined)}
        />
      )}

      {redrawable && <RedrawDialog briefId={briefId} versionId={v.id} motion={isMotion} open={open === "redraw"} onOpenChange={(o) => !o && setOpen(null)} />}

      <DeleteForeverDialog
        open={open === "forever"}
        onOpenChange={(o) => !o && setOpen(null)}
        briefId={briefId}
        versionId={v.id}
        what={isMotion ? "moving poster" : "poster"}
      />

      <DiscardDialog
        open={open === "discard"}
        onOpenChange={(o) => !o && setOpen(null)}
        briefId={briefId}
        versionId={v.id}
        what={`version ${v.version_no}`}
        canDeleteForever={canApprove}
      />

      <Dialog open={open === "revise"} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change the words</DialogTitle>
          </DialogHeader>
          {open === "revise" && <ReviseForm briefId={briefId} version={v} onDone={() => setOpen(null)} />}
        </DialogContent>
      </Dialog>

      <Dialog open={open === "motion"} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Make it move</DialogTitle>
          </DialogHeader>
          {open === "motion" && <MotionForm briefId={briefId} version={v} onDone={() => setOpen(null)} />}
        </DialogContent>
      </Dialog>

      <Dialog open={open === "share"} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Share for review</DialogTitle>
          </DialogHeader>
          {open === "share" && <ShareForm version={v} onDone={() => setOpen(null)} />}
        </DialogContent>
      </Dialog>
    </article>
  );
}

function ReviseForm({ briefId, version: v, onDone }: { briefId: string; version: CreativeVersion; onDone: () => void }) {
  const revise = useRevise(briefId);
  const [words, setWords] = useState({
    headline: v.copy?.headline ?? "",
    subline: v.copy?.subline ?? "",
    price: v.copy?.price ?? "",
    cta: v.copy?.cta ?? "",
  });
  const set = (k: keyof typeof words) => (e: React.ChangeEvent<HTMLInputElement>) => setWords((w) => ({ ...w, [k]: e.target.value }));
  return (
    <>
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Same picture, new words. Free, and ready in a few seconds as a new version.</p>
        <Field label="Headline" htmlFor="rv-h"><Input id="rv-h" value={words.headline} maxLength={200} onChange={set("headline")} /></Field>
        <Field label="Second line" htmlFor="rv-s"><Input id="rv-s" value={words.subline} maxLength={200} onChange={set("subline")} /></Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Price" htmlFor="rv-p"><Input id="rv-p" value={words.price} maxLength={200} onChange={set("price")} /></Field>
          <Field label="Button text" htmlFor="rv-c"><Input id="rv-c" value={words.cta} maxLength={200} onChange={set("cta")} /></Field>
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button
          disabled={revise.isPending}
          onClick={() => revise.mutate({ id: v.id, data: Object.fromEntries(Object.entries(words).map(([k, s]) => [k, s.trim()])) }, { onSuccess: onDone })}
        >
          {revise.isPending ? "Saving..." : "Make new version"}
        </Button>
      </DialogFooter>
    </>
  );
}

function MotionForm({ briefId, version: v, onDone }: { briefId: string; version: CreativeVersion; onDone: () => void }) {
  const motion = useMotion(briefId);
  const [prompt, setPrompt] = useState("");
  const [seconds, setSeconds] = useState("5");
  const [tier, setTier] = useState<Tier>("standard");
  const credits = useAiCreditsOut();
  return (
    <>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">A short clip of version {v.version_no} for Reels, Stories and Status. It takes a few minutes and uses AI credits.</p>
        {credits.out && <BuyCreditsBadge />}
        <Field label="Movement" htmlFor="mo-p" hint="Optional. For example: slow push in, steam rising from the cup.">
          <Textarea id="mo-p" rows={2} value={prompt} maxLength={500} onChange={(e) => setPrompt(e.target.value)} />
        </Field>
        <Field label="Length">
          <CapsuleTabs label="Length in seconds" value={seconds} onChange={setSeconds} options={["4", "5", "8", "10"].map((s) => ({ value: s, label: `${s} s` }))} />
        </Field>
        <Field label="Quality">
          <CapsuleTabs label="Quality" value={tier} onChange={setTier} options={[{ value: "standard", label: "Standard" }, { value: "premium", label: "Premium" }]} />
        </Field>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button disabled={motion.isPending || credits.out} onClick={() => motion.mutate({ id: v.id, data: { prompt: prompt.trim() || undefined, seconds: Number(seconds), tier } }, { onSuccess: onDone })}>
          {motion.isPending ? "Starting..." : "Make motion poster"}
        </Button>
      </DialogFooter>
    </>
  );
}

const LIFETIMES = [
  { value: "24", label: "1 day" },
  { value: "72", label: "3 days" },
  { value: "168", label: "7 days" },
];

function ShareForm({ version: v, onDone }: { version: CreativeVersion; onDone: () => void }) {
  const [hours, setHours] = useState("72");
  const link = useMutation({
    mutationFn: () => creativeApi.reviewLink(v.id, Number(hours)),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not make the link")),
  });
  const revoke = useMutation({
    mutationFn: () => creativeApi.revokeReviewLinks(v.id),
    onSuccess: () => {
      toast.success("Review links turned off");
      link.reset();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not turn the links off")),
  });
  const url = link.data ? `${API_URL}${link.data.path}` : "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Copy failed. Select the link and copy it.");
    }
  };
  return (
    <>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Anyone with the link can see this version without signing in, until it expires or you turn it off.</p>
        <Field label="Link works for">
          <CapsuleTabs label="Link lifetime" value={hours} onChange={(h) => { setHours(h); link.reset(); }} options={LIFETIMES} />
        </Field>
        {url && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <Input readOnly value={url} aria-label="Review link" onFocus={(e) => e.target.select()} />
              <Button variant="outline" size="icon" aria-label="Copy link" onClick={copy}><Copy /></Button>
            </div>
            <p className="text-xs text-muted-foreground">Expires {when.format(new Date(link.data!.expires_at))}.</p>
          </div>
        )}
      </div>
      <DialogFooter className="sm:justify-between">
        <Button variant="ghost" disabled={revoke.isPending} onClick={() => revoke.mutate()}>Turn off all links</Button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onDone}>Close</Button>
          {!url && <Button disabled={link.isPending} onClick={() => link.mutate()}>{link.isPending ? "Making..." : "Make link"}</Button>}
        </div>
      </DialogFooter>
    </>
  );
}
