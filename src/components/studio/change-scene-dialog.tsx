"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui-kit";
import { BuyCreditsBadge } from "@/components/billing/buy-credits-badge";
import { assetCandidatesKey } from "@/components/studio/asset-picker";
import { useChangeScene, useSceneChangeQuote } from "@/hooks/use-video-ads";
import { useSubscription } from "@/hooks/use-subscription";
import { assetCandidatesApi, isClip, tileLabel, type AssetCandidate } from "@/lib/api/asset-candidates";
import { apiErrorMessage } from "@/lib/api/errors";
import type { SceneChangeResult } from "@/lib/api/video-ads";

/** The most picker tiles the dialog shows. */
const MAX_TILES = 12;

/** The tiles a scene can be made from: the platform's shared resources first, then the brief's own. */
export function changeTiles(shared: AssetCandidate[] | undefined, own: AssetCandidate[] | undefined): AssetCandidate[] {
  const seen = new Set<string>();
  const out: AssetCandidate[] = [];
  for (const c of [...(shared ?? []), ...(own ?? [])]) {
    if (!c.url || seen.has(c.url)) continue;
    seen.add(c.url);
    out.push(c);
  }
  return out.slice(0, MAX_TILES);
}

/** The cost line: credits for a business, the provider's USD for the platform. */
export function changeCostText(q: Pick<SceneChangeResult, "credits" | "cost_usd" | "stage">, showUSD: boolean): string {
  const what = q.stage === "video" ? "the new picture and this scene's clip; the other scenes are reused" : "the new picture";
  if (showUSD && typeof q.cost_usd === "number") return `About USD ${q.cost_usd.toFixed(2)} at provider prices, for ${what}.`;
  if (q.credits <= 0) return `Free: ${what}.`;
  return `${q.credits} ${q.credits === 1 ? "credit" : "credits"}, for ${what}.`;
}

/**
 * Change this scene (owner, 2026-12-05): the owner says what the scene should show instead and,
 * if they like, picks a picture or clip; the cost comes first, then they confirm. On the storyboard
 * the scene's picture is drawn again; on a finished video the scene is remade and the video put
 * together again, every other scene reused.
 */
export function ChangeSceneDialog({
  briefId,
  versionId,
  sceneId,
  sceneNo,
  visual,
  finished,
  open,
  onOpenChange,
}: {
  briefId: string;
  versionId: string;
  sceneId: string;
  sceneNo: number;
  visual?: string;
  /** The video is made: the change makes a new version of it. */
  finished: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [words, setWords] = useState("");
  const [picked, setPicked] = useState<AssetCandidate | undefined>(undefined);
  const quote = useSceneChangeQuote();
  const change = useChangeScene(briefId);
  const { isPlatformOwner, isSubscriptionExempt } = useSubscription();
  const showUSD = !!(isPlatformOwner || isSubscriptionExempt);
  const assets = useQuery({ queryKey: assetCandidatesKey(briefId), queryFn: () => assetCandidatesApi.list(briefId), enabled: open, staleTime: 60_000, retry: 1 });
  const tiles = changeTiles(assets.data?.shared, assets.data?.candidates);
  const body = { id: versionId, sceneId, change: words.trim(), asset_url: picked?.url, asset_kind: picked && isClip(picked) ? ("clip" as const) : undefined };
  const q = quote.data;
  const ready = words.trim() !== "" || !!picked;
  const reset = () => {
    quote.reset();
    change.reset();
  };
  const error = quote.error ? apiErrorMessage(quote.error, "Could not work out the cost") : change.error ? apiErrorMessage(change.error, "Could not change the scene") : "";

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Change scene {sceneNo}</DialogTitle>
          <DialogDescription>
            {finished
              ? "Say what this scene should show instead. The scene is made again and the video is put together again; every other scene stays as it is."
              : "Say what this scene should show instead. Only this scene's picture is drawn again."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {visual && <p className="text-sm text-muted-foreground">Now: {visual}</p>}
          <Field label="What should this scene show?" htmlFor={`change-${versionId}-${sceneId}`} hint="For example: the bride pays at the gift counter, her phone the right way up with the payment on its screen.">
            <Textarea
              id={`change-${versionId}-${sceneId}`}
              rows={3}
              maxLength={400}
              value={words}
              onChange={(e) => {
                setWords(e.target.value);
                quote.reset();
              }}
            />
          </Field>
          {tiles.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Or make it from a picture or clip (optional)</p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" role="radiogroup" aria-label="Picture or clip for the scene">
                {tiles.map((c) => {
                  const on = picked?.url === c.url;
                  return (
                    <button
                      key={c.url}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setPicked(on ? undefined : c);
                        quote.reset();
                      }}
                      className={`overflow-hidden rounded-lg border text-left ${on ? "border-primary ring-2 ring-primary" : "hover:border-foreground/40"}`}
                    >
                      {isClip(c) ? (
                        <video src={c.url} muted playsInline preload="metadata" className="aspect-square w-full bg-muted object-cover" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.url} alt={c.from || tileLabel(c)} className="aspect-square w-full bg-muted object-cover" />
                      )}
                      <span className="block truncate px-1 py-0.5 text-[11px] text-muted-foreground">{tileLabel(c)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {q && (
            <div className="rounded-lg border p-2 text-sm">
              <p>
                <span className="font-medium">New scene:</span> {q.visual}
              </p>
              <p className="mt-1">{changeCostText(q, showUSD)}</p>
              {q.joined && (
                <p className="mt-1 text-muted-foreground">
                  This change joins the changes you already made to this video; they are made together in one new version.
                </p>
              )}
              {!q.enough && !showUSD && (
                <p className="mt-1 flex flex-wrap items-center gap-2 text-destructive">
                  Not enough AI credits for this change. <BuyCreditsBadge />
                </p>
              )}
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          {!q ? (
            <Button disabled={!ready || quote.isPending} onClick={() => quote.mutate(body)}>
              {quote.isPending ? "Working out the cost..." : "See the cost"}
            </Button>
          ) : (
            <Button
              disabled={change.isPending || (!q.enough && !showUSD)}
              onClick={() =>
                change.mutate(
                  { ...body, visual: q.visual },
                  {
                    onSuccess: () => {
                      reset();
                      setWords("");
                      setPicked(undefined);
                      onOpenChange(false);
                    },
                  },
                )
              }
            >
              {change.isPending ? "Starting..." : showUSD || q.credits <= 0 ? "Change the scene" : `Change it for ${q.credits} ${q.credits === 1 ? "credit" : "credits"}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
