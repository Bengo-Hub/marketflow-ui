"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Film, Globe, ImagePlus, Loader2, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { BrandImagesPanel } from "@/components/media/brand-images-panel";
import { ClipUploadButton, InputSpaceNote } from "@/components/studio/clip-upload";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui-kit";
import {
  AI_POLL_MAX,
  AI_POLL_MS,
  aiPicturesNeeded,
  assetCandidatesApi,
  candidateId,
  clipLength,
  initialSelection,
  isClip,
  providerName,
  selectedClipUrls,
  selectedPhotoUrls,
  shownCandidates,
  SOURCE_LABELS,
  tickedClips,
  tileLabel,
  toggleSelection,
  withinLimits,
  type AssetCandidate,
  type AssetCandidates,
  type AssetNeedKind,
  type StockCredit,
} from "@/lib/api/asset-candidates";
import { apiErrorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

/** How often, and how many times, the picker looks for a clip being compressed. */
const CLIP_WATCH_MS = 15_000;
const CLIP_WATCH_MAX = 8;

export const assetCandidatesKey = (briefId: string) => ["creative-asset-candidates", briefId] as const;

/** What a finished picture job found and made, in one plain sentence. */
export function jobSummary(stock: number, made: number): string {
  const s = (n: number) => (n === 1 ? "" : "s");
  if (stock > 0 && made > 0) return `Found ${stock} free stock photo${s(stock)} and made ${made} picture${s(made)} with AI. They are ticked.`;
  if (stock > 0) return `Found ${stock} free stock photo${s(stock)}. ${stock === 1 ? "It is" : "They are"} ticked.`;
  return `${made} picture${s(made)} made with AI and ticked.`;
}

/**
 * The credit a stock photo's licence asks for, under its tile: "Photo: name on Pexels", each part
 * a link (Unsplash requires the photographer and Unsplash to be named and linked).
 */
export function StockCreditLine({ credit }: { credit: StockCredit }) {
  const where = providerName(credit.provider);
  const link = "underline underline-offset-2 hover:text-foreground";
  return (
    <p className="truncate text-[10px] leading-tight text-muted-foreground">
      Photo:{" "}
      {credit.photographer ? (
        credit.photographer_url ? (
          <a href={credit.photographer_url} target="_blank" rel="noopener noreferrer" className={link}>
            {credit.photographer}
          </a>
        ) : (
          credit.photographer
        )
      ) : (
        "unknown"
      )}{" "}
      on{" "}
      {credit.page_url ? (
        <a href={credit.page_url} target="_blank" rel="noopener noreferrer" className={link}>
          {where}
        </a>
      ) : (
        where
      )}
    </p>
  );
}

/**
 * The picture picker's state for one form: the gathered candidates, which are ticked (the best few
 * at first, so a business with a website, product photos or brand pictures needs no picture step),
 * and the links added by hand.
 */
export function useAssetPicker(briefId: string, max: number, maxClips = 0) {
  const list = useQuery({
    queryKey: assetCandidatesKey(briefId),
    queryFn: () => assetCandidatesApi.list(briefId),
    staleTime: 5 * 60_000,
    // Brand picture links expire after some minutes; the list is read again before they do.
    refetchInterval: 10 * 60_000,
  });
  // The owner's own choice is kept per ad, so a refresh never puts the default pictures back
  // (owner, 2026-12-03).
  const [chosen, setChosen] = useState<string[] | null>(() => readChoice(briefId));
  const [links, setLinks] = useState("");
  const [clipLinks, setClipLinks] = useState("");
  const selected = chosen ? keptChoice(list.data, chosen, max, maxClips) : initialSelection(list.data, max, maxClips);
  return {
    list,
    max,
    maxClips,
    selected,
    setSelected: (ids: string[]) => {
      setChosen(ids);
      saveChoice(briefId, ids);
    },
    links,
    setLinks,
    clipLinks,
    setClipLinks,
    /** True until the first list arrives (or fails), so a form waits for the preselected pictures. */
    loading: list.isLoading,
    photoUrls: selectedPhotoUrls(list.data, selected, links, max),
    /** The ticked clips, then clip links added by hand: a video ad's footage_urls. */
    clipUrls: selectedClipUrls(list.data, selected, clipLinks, maxClips),
    /** Ticks or unticks one candidate within its limit (pictures max, clips maxClips). */
    toggle: (ids: string[], id: string) => toggleSelection(ids, id, max, list.data, maxClips),
  };
}

export type AssetPickerState = ReturnType<typeof useAssetPicker>;

const choiceKey = (briefId: string) => `mf:studio-pictures:${briefId}`;

/** The pictures the owner ticked for this ad earlier, or null when they never changed the ticks. */
export function readChoice(briefId: string): string[] | null {
  if (typeof window === "undefined") return null;
  try {
    const v = JSON.parse(window.localStorage.getItem(choiceKey(briefId)) ?? "null");
    return Array.isArray(v) && v.every((x) => typeof x === "string") ? v : null;
  } catch {
    return null;
  }
}

function saveChoice(briefId: string, ids: string[]) {
  try {
    window.localStorage.setItem(choiceKey(briefId), JSON.stringify(ids));
  } catch {
    // storage full or blocked: the choice still holds until the page is left
  }
}

/**
 * A saved choice limited to candidates still offered (a removed one drops out), at most max
 * pictures and maxClips clips.
 */
export function keptChoice(list: AssetCandidates | undefined, chosen: string[], max: number, maxClips = 0): string[] {
  if (!list) return chosen.slice(0, max + maxClips);
  return withinLimits(list, chosen, max, maxClips);
}

/**
 * One tile of the picker, a picture or a video clip. A clip plays muted while pointed at or
 * focused and shows its length; the tile carries no source-specific wording (the label comes from
 * tileLabel), so every source of clips uses it.
 */
export function CandidateTile({
  c,
  on,
  disabled,
  onToggle,
}: {
  c: AssetCandidate;
  on: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const clip = isClip(c);
  const video = useRef<HTMLVideoElement>(null);
  const play = () => void video.current?.play().catch(() => undefined);
  const stop = () => video.current?.pause();
  const what = clip ? "clip" : "picture";
  const length = clip ? clipLength(c.duration_s) : "";
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? "Don't use" : "Use"} this ${what} (${c.from || SOURCE_LABELS[c.source]}${length ? `, ${length}` : ""})`}
      disabled={disabled}
      onClick={onToggle}
      onMouseEnter={clip ? play : undefined}
      onMouseLeave={clip ? stop : undefined}
      onFocus={clip ? play : undefined}
      onBlur={clip ? stop : undefined}
      className={cn(
        "relative aspect-square w-full overflow-hidden rounded-xl border-2 transition",
        on ? "border-primary" : "border-transparent opacity-60 hover:opacity-100",
        disabled && "cursor-not-allowed hover:opacity-60",
      )}
    >
      {clip ? (
        <video ref={video} src={c.url} muted loop playsInline preload="metadata" className="size-full bg-black object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={c.url} alt="" className="size-full object-cover" loading="lazy" />
      )}
      {clip && (
        <span className="absolute left-1 top-1 flex items-center gap-0.5 rounded bg-black/65 px-1 py-0.5 text-[10px] text-white">
          <Film className="size-3" aria-hidden />
          {length || "Clip"}
        </span>
      )}
      <span
        className={cn(
          "absolute inset-x-0 bottom-0 truncate px-1.5 py-0.5 text-left text-[10px] text-white",
          c.fits ? "bg-primary/85" : "bg-black/55",
        )}
        title={c.from || SOURCE_LABELS[c.source]}
      >
        {tileLabel(c)}
      </span>
      {on && (
        <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-3" />
        </span>
      )}
    </button>
  );
}

/**
 * One gallery for a poster's or video's pictures, filled for the owner: the offering's photos,
 * its page, the website and the brand pictures, ticked best first. "Find more pictures" reads the
 * website once more; "Upload from phone" adds brand pictures; links are an advanced option only.
 */
export function AssetPicker({
  briefId,
  state,
  label = "Pictures",
  kind = "poster",
}: {
  briefId: string;
  state: AssetPickerState;
  label?: string;
  /** Which ad the pictures are for; it decides how many pictures "Make pictures with AI" makes. */
  kind?: AssetNeedKind;
}) {
  const qc = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const data = state.list.data;
  const candidates = shownCandidates(data, state.maxClips);
  const clipsTicked = tickedClips(data, state.selected);
  const photosTicked = state.selected.length - clipsTicked;
  const job = data?.ai_job;
  const making = job?.status === "running";
  const need = aiPicturesNeeded(data, kind, state.selected, state.max);
  const nothingFits = !candidates.some((c) => c.fits);
  const [gaveUp, setGaveUp] = useState(false);
  const polls = useRef(0);
  const watched = useRef<string | null>(null);

  // Pictures the owner just added are ticked, as far as there is room.
  const tickNew = (before: AssetCandidates | undefined, after: AssetCandidates, onlyWhenEmpty: boolean) => {
    if (onlyWhenEmpty && state.selected.length > 0) return;
    const known = new Set((before?.candidates ?? []).map(candidateId));
    let next = state.selected;
    for (const c of after.candidates) {
      const id = candidateId(c);
      if (!known.has(id) && !next.includes(id)) next = toggleSelection(next, id, state.max, after, state.maxClips);
    }
    if (next.length === 0) next = initialSelection(after, state.max, state.maxClips);
    if (next !== state.selected) state.setSelected(next);
  };

  // An uploaded clip is ready once compressed (about a minute): the list is read again a bounded
  // number of times and the new clip is ticked when it appears.
  const watchClip = (tries: number) => {
    const before = qc.getQueryData<AssetCandidates>(assetCandidatesKey(briefId));
    window.setTimeout(async () => {
      const after = (await state.list.refetch()).data;
      const known = new Set((before?.candidates ?? []).map(candidateId));
      if (after && after.candidates.some((c) => isClip(c) && !known.has(candidateId(c)))) {
        tickNew(before, after, false);
        return;
      }
      if (tries < CLIP_WATCH_MAX) watchClip(tries + 1);
    }, CLIP_WATCH_MS);
  };

  const findMore = useMutation({
    mutationFn: () => assetCandidatesApi.findMore(briefId),
    onSuccess: (r) => {
      const before = qc.getQueryData<AssetCandidates>(assetCandidatesKey(briefId));
      qc.setQueryData(assetCandidatesKey(briefId), r);
      tickNew(before, r, true);
      const n = r.found ?? 0;
      if (n > 0) toast.success(`Found ${n} new picture${n === 1 ? "" : "s"}.`);
      else toast.info(r.notes?.at(-1) ?? "No new pictures were found.");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Pictures could not be fetched just now.")),
  });

  // When a picture job ends, its pictures are ticked (as far as there is room) and the owner told.
  const jobEnded = (after: AssetCandidates) => {
    const j = after.ai_job;
    if (!j) return;
    if (j.status === "done") {
      const made = new Set(j.image_ids ?? []);
      const stock = new Set(j.stock_ids ?? []);
      let next = state.selected;
      for (const c of after.candidates) {
        const id = candidateId(c);
        const mine = (c.brand_image_id && made.has(c.brand_image_id)) || (c.stock_id && stock.has(c.stock_id));
        if (mine && !next.includes(id)) next = toggleSelection(next, id, state.max, after, state.maxClips);
      }
      if (next !== state.selected) state.setSelected(next);
      toast.success(jobSummary(j.stock ?? 0, j.made));
      if (j.note) toast.info(j.note);
    } else {
      toast.error(j.note ?? "The pictures could not be made just now. Nothing was charged.");
    }
  };

  const generate = useMutation({
    mutationFn: () => assetCandidatesApi.generate(briefId, { for: kind, count: need }),
    onSuccess: (r) => {
      setGaveUp(false);
      qc.setQueryData(assetCandidatesKey(briefId), r);
      if (r.ai_job?.status !== "running") toast.info(r.notes?.at(-1) ?? "You already have enough pictures that fit this ad.");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Pictures could not be made just now. Nothing was charged.")),
  });

  // While pictures are being made, the list is read again every few seconds, a bounded number of
  // times; a request is never held open for the whole job.
  useEffect(() => {
    if (!making || !job) return;
    if (watched.current !== job.job_id) {
      watched.current = job.job_id;
      polls.current = 0;
    }
    if (polls.current >= AI_POLL_MAX) {
      setGaveUp(true);
      return;
    }
    const jobId = job.job_id;
    const t = setTimeout(async () => {
      polls.current += 1;
      try {
        const r = await qc.fetchQuery({ queryKey: assetCandidatesKey(briefId), queryFn: () => assetCandidatesApi.list(briefId), staleTime: 0 });
        if (r.ai_job?.job_id === jobId && r.ai_job.status !== "running") jobEnded(r);
      } catch {
        // the next read tries again, within the bound
      }
    }, AI_POLL_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [making, job?.job_id, data]);

  const closeUpload = async () => {
    setUploading(false);
    const before = qc.getQueryData<AssetCandidates>(assetCandidatesKey(briefId));
    const r = await qc.fetchQuery({ queryKey: assetCandidatesKey(briefId), queryFn: () => assetCandidatesApi.list(briefId), staleTime: 0 });
    tickNew(before, r, false);
  };

  return (
    <Field
      label={label}
      hint={`We gathered these from your product, your website and your brand pictures. Tap a picture to add or remove it, up to ${state.max}.`}
    >
      <div className="space-y-3">
        {state.list.isLoading ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Gathering your pictures">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="aspect-square rounded-xl" />
            ))}
          </div>
        ) : candidates.length > 0 ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label="Pictures to use">
            {candidates.map((c) => {
              const id = candidateId(c);
              const on = state.selected.includes(id);
              const full = !on && (isClip(c) ? clipsTicked >= state.maxClips : photosTicked >= state.max);
              return (
                <div key={id} className="space-y-0.5">
                  <CandidateTile c={c} on={on} disabled={full} onToggle={() => state.setSelected(state.toggle(state.selected, id))} />
                  {c.credit && <StockCreditLine credit={c.credit} />}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="rounded-xl bg-muted px-3 py-2.5 text-sm text-muted-foreground">
            {state.list.isError
              ? "Your pictures could not be gathered just now. Upload some from your phone, or try again."
              : "No pictures yet. Upload some from your phone, or press Find more pictures to bring them from your website."}
          </p>
        )}

        {(data?.notes ?? []).length > 0 && (
          <ul className="space-y-1 text-xs text-muted-foreground">
            {[...new Set(data?.notes)].map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}

        <p className="text-xs text-muted-foreground" aria-live="polite">
          {state.maxClips > 0 && candidates.some(isClip)
            ? `${photosTicked} of ${state.max} pictures and ${clipsTicked} of ${state.maxClips} clips chosen`
            : `${photosTicked} of ${state.max} chosen`}
        </p>

        {making && job && (
          <p className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm" role="status">
            <Loader2 className="size-4 shrink-0 animate-spin" />
            {gaveUp
              ? "This is taking longer than usual. Open this ad again in a few minutes to see the pictures."
              : data?.can_find_stock
                ? `Finding ${job.asked} picture${job.asked === 1 ? "" : "s"}: free stock photos first, then AI for the rest. This takes about a minute; they will appear here, ticked.`
                : `Making ${job.asked} picture${job.asked === 1 ? "" : "s"} with AI. This takes about a minute; they will appear here, ticked.`}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={findMore.isPending || (!!data && !data.can_find_more)}
            title={data && !data.can_find_more ? "Add your website or shop link in Settings first" : undefined}
            onClick={() => findMore.mutate()}
          >
            <Globe className="size-4" />
            {findMore.isPending ? "Looking..." : "Find more pictures"}
          </Button>
          {data?.can_make_with_ai && (
            <Button
              type="button"
              variant={nothingFits && need > 0 && !making ? "default" : "outline"}
              size="sm"
              data-highlight={nothingFits && need > 0 ? "true" : undefined}
              disabled={making || generate.isPending || need === 0}
              title={
                need === 0
                  ? "You already have enough pictures that fit this ad"
                  : data.can_find_stock
                    ? "Free stock photos first; AI makes the rest and uses AI credits"
                    : "Uses AI credits"
              }
              onClick={() => generate.mutate()}
            >
              {making || generate.isPending ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
              {making || generate.isPending
                ? data.can_find_stock
                  ? "Finding pictures..."
                  : "Making pictures..."
                : need === 0
                  ? "Enough pictures fit"
                  : data.can_find_stock
                    ? `Find ${need} picture${need === 1 ? "" : "s"} (stock, then AI)`
                    : `Make ${need} picture${need === 1 ? "" : "s"} with AI`}
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => setUploading(true)}>
            <Smartphone className="size-4" />
            Upload from phone
          </Button>
          {state.maxClips > 0 && <ClipUploadButton onUploaded={() => watchClip(0)} />}
        </div>
        <InputSpaceNote />

        <details className="rounded-xl border px-3 py-2 text-sm">
          <summary className="cursor-pointer text-muted-foreground">Add by link (advanced)</summary>
          <div className="mt-2 space-y-2">
            <Textarea
              aria-label="Picture links"
              rows={2}
              placeholder="https://... one per line"
              value={state.links}
              onChange={(e) => state.setLinks(e.target.value)}
            />
            {state.maxClips > 0 && (
              <Textarea
                aria-label="Video clip links"
                rows={2}
                placeholder={`Video clip links, one per line, up to ${state.maxClips}`}
                value={state.clipLinks}
                onChange={(e) => state.setClipLinks(e.target.value)}
              />
            )}
          </div>
        </details>
      </div>

      <Dialog open={uploading} onOpenChange={(o) => !o && void closeUpload()}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Upload from your phone</DialogTitle>
            <DialogDescription>Pictures you add here are kept as your brand pictures and ticked for this ad.</DialogDescription>
          </DialogHeader>
          <BrandImagesPanel />
          <Button type="button" onClick={() => void closeUpload()}>
            Done
          </Button>
        </DialogContent>
      </Dialog>
    </Field>
  );
}
