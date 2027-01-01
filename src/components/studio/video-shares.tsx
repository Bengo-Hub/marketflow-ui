"use client";

import { useState } from "react";
import { Check, Copy, Handshake, Inbox, Send, Share2, X } from "lucide-react";
import { SearchableCombobox } from "@bengo-hub/shared-ui-lib/combobox";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useDebouncedSearch } from "@bengo-hub/shared-ui-lib/search";
import { CapsuleTabs, ConfirmDialog, EmptyState, ErrorState, Field, GlassPanel, ListSearchInput, Pager, ToneBadge } from "@/components/ui-kit";
import { PublishDialog } from "@/components/studio/publish-dialog";
import {
  useApproveShare,
  useDeclineShare,
  useOfferVideo,
  useRequestVideo,
  useRevokeShare,
  useShareableVideos,
  useShareCode,
  useVideoShares,
} from "@/hooks/use-video-shares";
import { useCanPublish, useIsAdmin } from "@/hooks/use-access";
import { apiErrorMessage } from "@/lib/api/errors";
import type { VideoShare } from "@/lib/api/video-shares";
import { groupShares, looksLikeShareCode, revokeLabel, sharedByLabel, shareStatusLabel, shareTone, untilLabel } from "@/lib/studio/video-shares";

const NOTE_LIMIT = 500;
const SHARE_PAGE = 20;

/**
 * Asks another business for one of its approved videos (owner, 2026-12-01). The business is named
 * by its username (the name in its public page link) or a share code it gave. Nothing is shared
 * until that business's admin approves.
 */
export function RequestVideoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [business, setBusiness] = useState("");
  const [note, setNote] = useState("");
  const send = useRequestVideo();
  const code = looksLikeShareCode(business);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request a video from another business</DialogTitle>
          <DialogDescription>
            Their admin approves or declines. Once approved, the video shows under Shared with you and you can post it on your own pages. You cannot change it, and they can stop sharing at any time.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!business.trim()) return;
            send.mutate({ business: business.trim(), note: note.trim() || undefined }, { onSuccess: () => onOpenChange(false) });
          }}
        >
          <Field
            label="Business username or share code"
            required
            htmlFor="share-business"
            hint={code ? "A share code names one video." : "The last part of their public page link. It has to be a business of a similar kind to yours. They pick the video when they approve."}
          >
            <Input id="share-business" value={business} autoComplete="off" onChange={(e) => setBusiness(e.target.value)} placeholder="their-username or VS-XXXX-XXXX" />
          </Field>
          <Field label="Note to them" htmlFor="share-note" hint={`${note.length}/${NOTE_LIMIT}. Say which video you want and where you will post it.`}>
            <Textarea id="share-note" rows={3} maxLength={NOTE_LIMIT} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {send.isError && <p className="text-sm text-destructive">{apiErrorMessage(send.error, "Could not send the request.")}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!business.trim() || send.isPending}>
              <Send /> {send.isPending ? "Sending..." : "Send request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The source's way to share one approved video: offer it to a named business, or make a share code. */
export function ShareVideoDialog({ open, onOpenChange, versionId }: { open: boolean; onOpenChange: (open: boolean) => void; versionId: string }) {
  const [mode, setMode] = useState<"offer" | "code">("offer");
  const [business, setBusiness] = useState("");
  const [note, setNote] = useState("");
  const offer = useOfferVideo();
  const code = useShareCode();
  const [copied, setCopied] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share this video with another business</DialogTitle>
          <DialogDescription>
            They can see and post this one video on their own pages. They cannot change it, boost it or see anything else of yours. You can stop sharing at any time; posts they already published stay.
          </DialogDescription>
        </DialogHeader>
        <CapsuleTabs
          label="How to share"
          value={mode}
          onChange={setMode}
          options={[
            { value: "offer" as const, label: "Send to a business" },
            { value: "code" as const, label: "Share code" },
          ]}
        />
        {mode === "offer" ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!business.trim()) return;
              offer.mutate({ versionId, business: business.trim(), note: note.trim() || undefined }, { onSuccess: () => onOpenChange(false) });
            }}
          >
            <Field label="Business username" required htmlFor="offer-business" hint="The last part of their public page link. It has to be a business of a similar kind to yours. Their admin accepts or declines.">
              <Input id="offer-business" value={business} autoComplete="off" onChange={(e) => setBusiness(e.target.value)} placeholder="their-username" />
            </Field>
            <Field label="Note to them" htmlFor="offer-note">
              <Textarea id="offer-note" rows={2} maxLength={NOTE_LIMIT} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            {offer.isError && <p className="text-sm text-destructive">{apiErrorMessage(offer.error, "Could not send the offer.")}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!business.trim() || offer.isPending}>
                <Send /> {offer.isPending ? "Sending..." : "Send offer"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Give the code to the business. They enter it under Request a video, and you still approve each request.
            </p>
            {code.data?.code ? (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/60 p-3">
                <span className="font-mono text-lg font-semibold tracking-wider">{code.data.code}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(code.data!.code!).then(() => setCopied(true));
                  }}
                >
                  {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
                </Button>
                <span className="text-xs text-muted-foreground">{untilLabel(code.data.expires_at)}</span>
              </div>
            ) : (
              <Button disabled={code.isPending} onClick={() => code.mutate(versionId)}>
                <Share2 /> {code.isPending ? "Making..." : "Make a share code"}
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** One request or offer to answer: Approve (picking the video when the request did not name one) or Decline. */
export function ShareApprovalCard({ share }: { share: VideoShare }) {
  const approve = useApproveShare();
  const decline = useDeclineShare();
  const admin = useIsAdmin();
  const videos = useShareableVideos(share.needs_video && admin);
  const [versionId, setVersionId] = useState("");
  const other = share.side === "source" ? share.target : share.source;
  const offer = share.direction === "offer";
  const busy = approve.isPending || decline.isPending;
  return (
    <GlassPanel
      title={offer ? `${other} offers you a video to post` : `${other} asks to post one of your videos`}
      description={offer ? "Accept to see it under Shared with you and post it on your own pages." : "They would see and post that one video only, until the share ends or you stop it."}
    >
      <div className="space-y-3">
        {share.note && <p className="rounded-xl bg-muted/60 p-3 text-sm">&ldquo;{share.note}&rdquo;</p>}
        {share.video && (
          <div className="flex flex-wrap items-center gap-3">
            <video src={share.video.url} controls playsInline preload="metadata" className="h-40 rounded-lg bg-black" aria-label={share.video.title} />
            <span className="text-sm font-medium">{share.video.title}</span>
          </div>
        )}
        {share.needs_video && (
          <Field label="Video to share" required hint="Only approved videos whose file is still kept are listed.">
            <SearchableCombobox
              options={(videos.data ?? []).map((v) => ({ value: v.version_id, label: v.title || "Video" }))}
              value={versionId}
              onChange={(v: string) => setVersionId(v)}
              placeholder={videos.isLoading ? "Loading your videos..." : "Choose a video"}
              emptyText="No approved video to share yet."
            />
          </Field>
        )}
        {!admin && <p className="text-sm text-muted-foreground">An admin of your business answers this.</p>}
        {admin && (
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy || (share.needs_video && !versionId)}
              onClick={() => approve.mutate({ id: share.id, versionId: share.needs_video ? versionId : undefined })}
            >
              <Check /> {offer ? "Accept" : "Approve"}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => decline.mutate(share.id)}>
              <X /> Decline
            </Button>
          </div>
        )}
      </div>
    </GlassPanel>
  );
}

/** Every request and offer the business answers, at the top of the Studio (both sides). */
export function ShareApprovals() {
  const received = useVideoShares("received");
  const given = useVideoShares("given");
  const toAnswer = [...groupShares(received.data?.data ?? []).toAnswer, ...groupShares(given.data?.data ?? []).toAnswer];
  if (toAnswer.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {toAnswer.map((s) => (
        <ShareApprovalCard key={s.id} share={s} />
      ))}
    </div>
  );
}

/** A video shared with this business: read only, marked with its owner, ready to post. */
export function SharedVideoCard({ share }: { share: VideoShare }) {
  const [posting, setPosting] = useState(false);
  const canPublish = useCanPublish();
  const v = share.video;
  return (
    <GlassPanel
      title={v?.title || "Shared video"}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <ToneBadge tone="info">
            <Handshake aria-hidden /> {sharedByLabel(share)}
          </ToneBadge>
          <ToneBadge>Read only</ToneBadge>
          {untilLabel(share.expires_at) && <span className="text-xs">{untilLabel(share.expires_at)}</span>}
        </span>
      }
    >
      <div className="space-y-3">
        {v ? (
          <video controls playsInline preload="metadata" src={v.url} className="mx-auto max-h-[60vh] w-full rounded-xl bg-black" aria-label={v.title} />
        ) : (
          <p className="text-sm text-muted-foreground">The video file is no longer available.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {v && canPublish && (
            <Button onClick={() => setPosting(true)}>
              <Send /> Post
            </Button>
          )}
          <RevokeButton share={share} />
        </div>
      </div>
      {v && posting && (
        <PublishDialog
          open={posting}
          onOpenChange={setPosting}
          assetId={v.asset_id}
          versionId={v.version_id}
          defaultCaption={v.words}
          videoSeconds={v.duration_ms > 0 ? v.duration_ms / 1000 : 0}
        />
      )}
    </GlassPanel>
  );
}

/** Stop sharing, withdraw or close a code, for admins, after a confirmation. */
function RevokeButton({ share }: { share: VideoShare }) {
  const admin = useIsAdmin();
  const revoke = useRevokeShare();
  const [asking, setAsking] = useState(false);
  const label = revokeLabel(share);
  if (!admin || !label) return null;
  return (
    <>
      <Button variant="ghost" onClick={() => setAsking(true)}>
        <X /> {label}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`${label}?`}
        description={
          share.status === "active"
            ? "Posts that have not started are cancelled. Posts already published stay where they are."
            : "The other business is told."
        }
        confirmLabel={label}
        pending={revoke.isPending}
        onConfirm={() => revoke.mutate(share.id, { onSuccess: () => setAsking(false) })}
      />
    </>
  );
}

/** "Shared with you": live shares to post, and requests or offers waiting on the other side. */
export function SharedWithYou({ onRequest }: { onRequest?: () => void }) {
  const [page, setPage] = useState(1);
  const search = useDebouncedSearch({ onTermChange: () => setPage(1) });
  const list = useVideoShares("received", "live", true, { page, limit: SHARE_PAGE, q: search.term || undefined });
  const g = groupShares(list.data?.data ?? []);
  if (list.isError) return <ErrorState message={apiErrorMessage(list.error, "Could not load the shared videos.")} onRetry={() => void list.refetch()} />;
  return (
    <div className="space-y-6">
      <ListSearchInput search={search} label="Search shared videos" placeholder="Business name or share code" />
      {list.isLoading ? (
        <div className="h-40 animate-pulse rounded-[1.25rem] bg-muted" />
      ) : g.live.length === 0 ? (
        <GlassPanel>
          {search.term ? (
            <EmptyState icon={<Inbox />} title="Nothing matches that search" description="Try another business name or share code." />
          ) : (
            <EmptyState
              icon={<Inbox />}
              title="No video is shared with you yet"
              description="Ask another business for one of its approved videos. Once their admin approves, it shows here ready to post."
              action={onRequest ? <Button onClick={onRequest}><Handshake /> Request a video</Button> : undefined}
            />
          )}
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {g.live.map((s) => (
            <SharedVideoCard key={s.id} share={s} />
          ))}
        </div>
      )}
      {g.waiting.length > 0 && <ShareRows title="Waiting for an answer" rows={g.waiting} />}
      <Pager page={page} limit={list.data?.limit || SHARE_PAGE} total={list.data?.total ?? 0} onPage={setPage} />
    </div>
  );
}

/** "Shared": the business's own videos shared with others, its requests waiting, and its share codes, with Revoke. */
export function SharedByYou() {
  const [state, setState] = useState<"live" | "past">("live");
  const [page, setPage] = useState(1);
  const search = useDebouncedSearch({ onTermChange: () => setPage(1) });
  const list = useVideoShares("given", state, true, { page, limit: SHARE_PAGE, q: search.term || undefined });
  const rows = (list.data?.data ?? []).filter((s) => !(state === "live" && s.status === "pending" && s.can_decide));
  if (list.isError) return <ErrorState message={apiErrorMessage(list.error, "Could not load your shares.")} onRetry={() => void list.refetch()} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <CapsuleTabs
          label="Show shares"
          value={state}
          onChange={(v) => {
            setState(v);
            setPage(1);
          }}
          options={[
            { value: "live" as const, label: "Current" },
            { value: "past" as const, label: "Ended" },
          ]}
        />
        <ListSearchInput search={search} label="Search your shares" placeholder="Business name or share code" />
      </div>
      {list.isLoading ? (
        <div className="h-24 animate-pulse rounded-[1.25rem] bg-muted" />
      ) : rows.length === 0 ? (
        <GlassPanel>
          {search.term ? (
            <EmptyState icon={<Share2 />} title="Nothing matches that search" description="Try another business name or share code." />
          ) : (
            <EmptyState
              icon={<Share2 />}
              title={state === "live" ? "None of your videos is shared" : "Nothing ended yet"}
              description="Open an approved video and choose Share to offer it to another business or make a share code."
            />
          )}
        </GlassPanel>
      ) : (
        <ShareRows rows={rows} />
      )}
      <Pager page={page} limit={list.data?.limit || SHARE_PAGE} total={list.data?.total ?? 0} onPage={setPage} />
    </div>
  );
}

function ShareRows({ title, rows }: { title?: string; rows: VideoShare[] }) {
  return (
    <GlassPanel title={title}>
      <ul className="divide-y">
        {rows.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 space-y-1">
              <p className="truncate font-medium">
                {s.video?.title || (s.needs_video ? "A video they will pick" : "Video")}
                {s.code && <span className="ml-2 font-mono text-sm text-muted-foreground">{s.code}</span>}
              </p>
              <p className="text-sm text-muted-foreground">
                {s.side === "source" ? (s.target ? `With ${s.target}` : "Share code, anyone you give it to can ask") : `From ${s.source}`}
                {s.status === "active" && untilLabel(s.expires_at) ? `. ${untilLabel(s.expires_at)}` : ""}
                {s.end_reason ? `. Ended because ${s.end_reason}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ToneBadge tone={shareTone(s.status)}>{shareStatusLabel(s)}</ToneBadge>
              <RevokeButton share={s} />
            </div>
          </li>
        ))}
      </ul>
    </GlassPanel>
  );
}
