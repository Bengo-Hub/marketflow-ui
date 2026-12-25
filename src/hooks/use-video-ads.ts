"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { isBrandImagesRequired } from "@/lib/api/brand-images";
import { apiErrorMessage } from "@/lib/api/errors";
import { videoAdsApi, type EndCard, type SoundChoice, type VideoAdInput, type VideoScript } from "@/lib/api/video-ads";

/** The voices and deliveries a video ad can use; they change rarely. */
export function useVoices() {
  return useQuery({ queryKey: ["creative-voices"], queryFn: videoAdsApi.voices, staleTime: 10 * 60_000, retry: 1 });
}

/** The ad templates for the new video ad form (from marketflow-ai's template library). */
export function useAdTemplates() {
  return useQuery({ queryKey: ["creative-ad-templates"], queryFn: videoAdsApi.adTemplates, staleTime: 15 * 60_000, retry: 1 });
}

/** The business's default video size, so the form shows what is made when left alone. */
export function useVideoDefaults(objective?: string) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({ queryKey: ["creative-video-defaults", orgSlug, objective ?? ""], queryFn: () => videoAdsApi.videoDefaults(objective), staleTime: 15 * 60_000, retry: 1 });
}

/** The live price of rendering a script now (the scene cache counted) and the balance. */
export function useVideoAdQuote(versionId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["video-ad-quote", versionId],
    queryFn: () => videoAdsApi.quote(versionId),
    enabled,
    staleTime: 30_000,
    retry: false,
  });
}

/** Every action refreshes the brief, so its versions show the new state, and the quote. */
function useAction<A>(briefId: string, fn: (a: A) => Promise<unknown>, ok: string, fail: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast.success(ok);
      void qc.invalidateQueries({ queryKey: ["creative-brief", briefId] });
      void qc.invalidateQueries({ queryKey: ["video-ad-quote"] });
    },
    // Missing brand images are shown as a prompt with a link on the form (BrandImagesRequired).
    onError: (e) => {
      if (!isBrandImagesRequired(e)) toast.error(apiErrorMessage(e, fail));
    },
  });
}

export const useCreateVideoAd = (briefId: string) =>
  useAction(briefId, (d: VideoAdInput) => videoAdsApi.create(briefId, d), "Writing the script. It takes about a minute.", "Could not start the video ad");
export const useSaveScript = (briefId: string) =>
  useAction(
    briefId,
    ({ id, script, endCard }: { id: string; script?: VideoScript; endCard?: EndCard }) => videoAdsApi.saveScript(id, { script, end_card: endCard }),
    "Script saved",
    "Could not save the script",
  );
/** The Sound panel's switches, saved on their own: the script and an approved plan stay as they are. */
export const useSaveSound = (briefId: string) =>
  useAction(briefId, ({ id, sound }: { id: string; sound: SoundChoice }) => videoAdsApi.saveScript(id, { sound }), "Sound saved", "Could not save the sound");
export const useMakeStoryboard = (briefId: string) =>
  useAction(briefId, videoAdsApi.storyboard, "Making the storyboard. It takes about a minute.", "Could not start the storyboard");
export const useApproveStoryboard = (briefId: string) =>
  useAction(briefId, videoAdsApi.approveStoryboard, "Storyboard approved", "Could not approve the storyboard");
export const useRedrawActor = (briefId: string) =>
  useAction(briefId, videoAdsApi.redrawActor, "Drawing a new presenter. It takes about a minute.", "Could not redraw the presenter");
export const useRecomposeEndCard = (briefId: string) =>
  useAction(briefId, videoAdsApi.recomposeEndCard, "End card preview updated", "Could not update the end card preview");
export const useResetSettings = (briefId: string) =>
  useAction(
    briefId,
    videoAdsApi.resetSettings,
    "Scenes placed again. Only the scenes that moved are drawn again.",
    "Could not place the scenes again",
  );
export const useApprovePlan = (briefId: string) =>
  useAction(briefId, videoAdsApi.approvePlan, "Generation plan approved", "Could not approve the plan");
/** A new budget is a new plan: the quote is read again and the plan is approved again. */
export const useVideoBudget = (briefId: string) =>
  useAction(briefId, videoAdsApi.setBudget, "Budget changed. Check the new plan, then approve it.", "Could not change this video's budget");
export const useRenderVideoAd = (briefId: string) =>
  useAction(briefId, videoAdsApi.render, "Video started. A presenter ad takes about 5 to 10 minutes.", "Could not start the video");
export const useRetryVideoAd = (briefId: string) =>
  useAction(briefId, videoAdsApi.retry, "Trying again. This page updates by itself.", "Could not try again");
/** The cost of a scene change (nothing is made or charged). */
export function useSceneChangeQuote() {
  return useMutation({ mutationFn: (a: Parameters<typeof videoAdsApi.changeScene>[0]) => videoAdsApi.changeScene({ ...a, confirm: false }) });
}
/** Makes a scene change the owner saw the cost of. */
export const useChangeScene = (briefId: string) =>
  useAction(
    briefId,
    (a: Parameters<typeof videoAdsApi.changeScene>[0]) => videoAdsApi.changeScene({ ...a, confirm: true }),
    "Changing the scene. The new picture is ready in about a minute.",
    "Could not change the scene",
  );
export const useReviseVideoAd =(briefId: string) =>
  useAction(briefId, videoAdsApi.revision, "A copy of the script is ready to change. Unchanged scenes are reused.", "Could not start the change");
/** Makes hook B of a finished video, for a paid A/B test of two hooks. */
export const useHookVariant = (briefId: string) =>
  useAction(briefId, videoAdsApi.hookVariant, "Hook B is ready to review. Only the opening is made again.", "Could not make hook B");
/** Makes a story series or episode cover poster. */
export const useStoryCover = (briefId: string) =>
  useAction(briefId, videoAdsApi.storyCover, "The cover is being made. It shows up with your posters in about a minute.", "Could not make the cover");
