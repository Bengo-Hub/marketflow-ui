"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { accessApi } from "@/lib/api/access";
import { canPublish, isAdmin, isRestricted, provisionalAccess, type MyAccess } from "@/lib/access/role-access";
import { useAuthStore } from "@/store/auth-store";

/** The caller's MarketFlow role in this organisation (GET /api/v1/me/access). */
export function useMyAccess() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const signedIn = useAuthStore((s) => s.status === "authenticated");
  return useQuery({
    queryKey: ["my-access", orgSlug],
    queryFn: accessApi.me,
    enabled: !!orgSlug && signedIn,
    staleTime: 60_000,
    retry: 1,
  });
}

/**
 * The access menus, child links and page parts are shaped with: the API's answer, or while it
 * loads the reviewer's allow-list for an account whose sign-in roles say it is the reviewer.
 */
export function useNavAccess(): MyAccess | undefined {
  const { data, isLoading } = useMyAccess();
  const roles = useAuthStore((s) => s.user?.roles);
  return provisionalAccess(data, roles, isLoading) ?? undefined;
}

/** True for a role that works from an allow-list (the Meta App Review account). */
export function useIsRestricted(): boolean {
  const { data } = useMyAccess();
  return isRestricted(data);
}

/** An admin of this organisation or the platform owner (permanent deletes, settings). */
export function useIsAdmin(): boolean {
  const platformOwner = useAuthStore((s) => s.user?.isPlatformOwner ?? false);
  const { data } = useMyAccess();
  return platformOwner || isAdmin(data);
}

/** Known not to be an admin, so admin-only controls are off. Unknown yet: leave them, the API decides. */
export function useAdminLocked(): boolean {
  const { isSuccess } = useMyAccess();
  const admin = useIsAdmin();
  return isSuccess && !admin;
}

/** May post an approved ad and boost it. Unknown yet: show it and let the API decide. */
export function useCanPublish(): boolean {
  const platformOwner = useAuthStore((s) => s.user?.isPlatformOwner ?? false);
  const access = useMyAccess();
  if (platformOwner) return true;
  if (!access.data) return !access.isSuccess;
  return canPublish(access.data);
}
