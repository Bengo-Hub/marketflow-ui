"use client";

import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useRefreshCredits } from "./use-billing";
import { apiErrorMessage } from "@/lib/api/errors";
import { planRefusal, refusalLine, upgradeHref } from "@/lib/api/plan-limits";
import { saveBlob } from "@/lib/download";
import type { TextCardWords } from "@/lib/studio/text-card";
import {
  creativeApi,
  IN_PROGRESS,
  type BriefInput,
  type BriefListQuery,
  type CreativeBrief,
  type MotionInput,
  type ReviseInput,
  type Tier,
  type PosterFormat,
  type VersionInput,
} from "@/lib/api/creative";
import { useAuthStore } from "@/store/auth-store";
import { useMyAccess } from "./use-access";
import { canDeleteFromPlatform } from "@/lib/access/role-access";

/** One page of the Studio list with its filters (status all, active or archived; search; goal; ...). */
export function useBriefs(query: BriefListQuery, enabled = true) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({
    queryKey: ["creative-briefs", orgSlug, query],
    queryFn: () => creativeApi.briefs(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/**
 * The brief with its versions. While a poster is being made it checks again every 4 seconds.
 * When a render finishes (fewer versions in progress than before) the credits reload, so the
 * ring and the billing page show the charge or refund at once.
 */
export function useBrief(id: string) {
  const query = useBriefQuery(id);
  const refreshCredits = useRefreshCredits();
  const busy = busyCount(query.data as CreativeBrief | undefined);
  const lastBusy = useRef(busy);
  useEffect(() => {
    if (busy < lastBusy.current) refreshCredits();
    lastBusy.current = busy;
  }, [busy, refreshCredits]);
  return query;
}

function busyCount(brief: CreativeBrief | undefined): number {
  return (brief?.edges?.versions ?? []).filter((v) => IN_PROGRESS.includes(v.status)).length;
}

function useBriefQuery(id: string) {
  return useQuery({
    queryKey: ["creative-brief", id],
    queryFn: () => creativeApi.brief(id),
    refetchInterval: (q) => {
      const versions = (q.state.data as CreativeBrief | undefined)?.edges?.versions ?? [];
      const busy = versions.filter((v) => IN_PROGRESS.includes(v.status));
      if (busy.length === 0) return false;
      // A video ad renders for minutes and pushes its steps to the API; every 10 seconds is
      // plenty. A poster is done in seconds. Stops when nothing is in progress or the tab is hidden.
      return busy.some((v) => v.kind === "video_ad" || v.kind === "video") ? 10_000 : 4000;
    },
  });
}

/** The catalogue (inventory, pos and website offerings); null leaves the query off. */
export function useOfferingSearch(q: string | null) {
  return useQuery({
    queryKey: ["creative-offerings", q],
    queryFn: () => creativeApi.offerings(q ?? ""),
    enabled: q !== null,
    staleTime: 60_000,
    retry: false,
  });
}

export function useCreativeQuote(tenantId: string | undefined, tier: Tier, format?: PosterFormat) {
  return useQuery({
    queryKey: ["creative-quote", tenantId, tier, format],
    queryFn: () => creativeApi.quote(tenantId!, tier, 1, format),
    enabled: !!tenantId,
    staleTime: 30_000,
    retry: false,
  });
}

/**
 * Whether the signed-in person may approve an ad: a platform owner, or a member of this
 * business with the admin or owner role (marketflow-api creative.ApprovalRoles). The API
 * checks again; this only hides a button that would answer 403.
 */
export function useCanApprove(): boolean {
  const platformOwner = useAuthStore((s) => s.user?.isPlatformOwner ?? false);
  // The caller's own role, not the team list: the app reviewer may not read the team.
  const access = useMyAccess();
  if (platformOwner) return true;
  if (!access.data) return !access.isSuccess; // unknown yet: show it and let the API decide
  return access.data.roles.some((r) => r === "marketflow_admin" || r === "fbo_owner");
}

/**
 * Delete from platform: admins (owner 2026-11-25), plus the Meta app reviewer, who must be able to
 * show instagram_manage_contents in App Review. The API checks the same roles.
 */
export function useCanDeleteFromPlatform(): boolean {
  const platformOwner = useAuthStore((s) => s.user?.isPlatformOwner ?? false);
  const access = useMyAccess();
  return platformOwner || canDeleteFromPlatform(access.data);
}

export function useCreateBrief() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: BriefInput) => creativeApi.createBrief(data),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["creative-briefs"] }),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not create the ad")),
  });
}

export function useMakeLeadPage(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => creativeApi.makeLeadPage(id),
    onSuccess: () => {
      toast.success("Lead page ready. Posts and boosts for this ad now link to it.");
      void qc.invalidateQueries({ queryKey: ["creative-brief", id] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not make the lead page")),
  });
}

export function useUpdateBrief(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: BriefInput) => creativeApi.updateBrief(id, data),
    onSuccess: (_, data) => {
      toast.success(data.status === "archived" ? "Ad archived" : data.status === "active" ? "Ad restored" : "Ad saved");
      void qc.invalidateQueries({ queryKey: ["creative-brief", id] });
      void qc.invalidateQueries({ queryKey: ["creative-briefs"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the ad")),
  });
}

/** Every version action refreshes the brief, so its list shows the new state. */
function useVersionAction<A>(briefId: string, fn: (a: A) => Promise<unknown>, ok: string, fail: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast.success(ok);
      void qc.invalidateQueries({ queryKey: ["creative-brief", briefId] });
      void qc.invalidateQueries({ queryKey: ["creative-quote"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, fail)),
  });
}

export const useMakePoster = (briefId: string) =>
  useVersionAction(briefId, (d: VersionInput) => creativeApi.makePoster(briefId, d), "Poster started. It takes about a minute.", "Could not start the poster");
export const useMakeTextCard = (briefId: string) =>
  useVersionAction(briefId, (words: TextCardWords | undefined) => creativeApi.makeTextCard(briefId, words ?? {}),"Text card started. It is ready in a few seconds, free.", "Could not make the text card");
/** Approve keeps the files, so the plan's file limit can refuse it: show its hint and the plan page. */
export function useApprove(briefId: string) {
  const qc = useQueryClient();
  const router = useRouter();
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useMutation({
    mutationFn: creativeApi.approve,
    onSuccess: () => {
      toast.success("Approved. The files are kept.");
      void qc.invalidateQueries({ queryKey: ["creative-brief", briefId] });
      void qc.invalidateQueries({ queryKey: ["creative-quote"] });
      void qc.invalidateQueries({ queryKey: ["library-usage"] });
    },
    onError: (e) => {
      const r = planRefusal(e);
      if (r?.code === "limit_reached") {
        toast.error(refusalLine(r), { action: { label: "See plans", onClick: () => router.push(upgradeHref(orgSlug)) } });
        return;
      }
      toast.error(apiErrorMessage(e, "Could not approve"));
    },
  });
}
/** The team corrects an ad the compliance gate held back (components/compliance/review-window.tsx). */
export function useCorrect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: creativeApi.correct,
    onSuccess: (v) => {
      toast.success(
        v.kind === "poster"
          ? `Your team corrected the words. Version ${v.version_no} is ready in about a minute.`
          : `Your team corrected the script. Read version ${v.version_no}, then make the video.`,
      );
      void qc.invalidateQueries({ queryKey: ["creative-brief", v.brief_id] });
      void qc.invalidateQueries({ queryKey: ["creative-briefs"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Your team could not correct it")),
  });
}
export const useDiscard = (briefId: string) => useVersionAction(briefId, creativeApi.discard, "Discarded", "Could not discard");
/** Discard and delete forever: when it was the ad's last version the ad is gone too, so the list refreshes. */
export function useDiscardForever(briefId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: creativeApi.discardForever,
    onSuccess: (r) => {
      toast.success(r.brief_deleted ? "Deleted for good, with the ad it belonged to." : "Deleted for good.");
      void qc.invalidateQueries({ queryKey: ["creative-brief", briefId] });
      void qc.invalidateQueries({ queryKey: ["creative-briefs"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete it")),
  });
}

/** Deletes an archived ad for good (admins). */
export function useDeleteBrief() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: creativeApi.deleteBrief,
    onSuccess: () => {
      toast.success("The ad and all its files are deleted for good.");
      void qc.invalidateQueries({ queryKey: ["creative-briefs"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the ad")),
  });
}

export const useRestoreVersion = (briefId: string) =>
  useVersionAction(briefId, creativeApi.restoreVersion, "Restored", "Could not restore it");
export const useRedraw = (briefId: string) =>
  useVersionAction(briefId, creativeApi.redraw, "Making the poster again with our newest design rules. It takes about a minute.", "Could not redraw the poster");
export const useExtend = (briefId: string) => useVersionAction(briefId, creativeApi.extend, "Kept for 7 days", "Could not keep it longer");
export const useRevise = (briefId: string) =>
  useVersionAction(briefId, ({ id, data }: { id: string; data: ReviseInput }) => creativeApi.revise(id, data), "New words on the same picture, ready in a few seconds", "Could not change the words");
export const useMotion = (briefId: string) =>
  useVersionAction(briefId, ({ id, data }: { id: string; data: MotionInput }) => creativeApi.motion(id, data), "Motion poster started. It takes a few minutes.", "Could not start the motion poster");

/** Saves a Studio file to the device (the API serves it as an attachment; nothing opens in a tab). */
export function useDownloadAsset() {
  return useMutation({
    mutationFn: (assetId: string) => creativeApi.file(assetId),
    onSuccess: ({ blob, name }) => saveBlob(blob, name),
    onError: (e) => toast.error(apiErrorMessage(e, "The file could not be downloaded")),
  });
}

/**
 * Catalogue search for each name at once (one query per name, shared with useOfferingSearch's
 * cache), for names that may sit past the first page of the catalogue.
 */
export function useOfferingsNamed(names: string[]) {
  const results = useQueries({
    queries: names.map((q) => ({
      queryKey: ["creative-offerings", q],
      queryFn: () => creativeApi.offerings(q),
      staleTime: 60_000,
      retry: false,
    })),
  });
  return results.flatMap((r) => r.data ?? []);
}
