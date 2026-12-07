"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { SSOCallbackError } from "@bengo-hub/shared-ui-lib/auth";
import { hasVerifier, type UserProfile } from "@/lib/auth/pkce";
import { SILENT_PROBE_KEY, SSO_AUTO_DONE_KEY, useAuthStore } from "@/store/auth-store";
import { useOutletFilterStore } from "@/store/outlet-filter";
import { landingAfterSignIn, returnsToWorkspace } from "@/lib/auth/landing";

/**
 * Outlet fields a profile may carry beyond UserProfile, in either spelling. All optional, so a
 * profile without them reads as no outlet.
 */
interface OutletClaims {
  outlet_id?: string;
  outletId?: string;
  is_hq_user?: boolean;
  isHqUser?: boolean;
  outlet_code?: string;
  outlet_use_case?: string;
}

function CallbackHandler() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const hasStarted = useRef(false);
  const [exchangeError, setExchangeError] = useState<string | null>(null);

  // SSO error redirects (?error=...) carry no code — surface them instead of
  // spinning forever on "Signing you in...".
  const oauthError = searchParams.get("error");
  const oauthErrorDescription = searchParams.get("error_description");

  // The home page's silent check found no SSO session: back to the home page, no error.
  const silentMiss = oauthError === "login_required" && typeof window !== "undefined" && sessionStorage.getItem(SILENT_PROBE_KEY) === "1";

  useEffect(() => {
    if (silentMiss) {
      sessionStorage.removeItem(SILENT_PROBE_KEY);
      router.replace("/");
      return;
    }
    const code = searchParams.get("code");
    if (!code || hasStarted.current) return;
    hasStarted.current = true;
    sessionStorage.removeItem(SILENT_PROBE_KEY);

    const callbackUrl = `${window.location.origin}/auth/callback`;
    const store = useAuthStore.getState();
    // The sign-in started in another tab or on another address, so this tab has no verifier and
    // the code cannot be used. The SSO session is live, so one fresh sign-in finishes at once.
    if (!hasVerifier() && sessionStorage.getItem(SSO_AUTO_DONE_KEY) !== "1") {
      sessionStorage.setItem(SSO_AUTO_DONE_KEY, "1");
      void store.redirectToSSO();
      return;
    }

    store.handleSSOCallback(code, callbackUrl).then(() => {
      const after = useAuthStore.getState();
      // Never fall through to the home page on a failed sign-in: that looked signed out and the
      // person had to press Sign in again. Show what failed, with a retry.
      if (after.status === "error") {
        setExchangeError(after.error || "Sign-in failed. Please try again.");
        return;
      }
      if (!after.user) {
        setExchangeError("You are signed in, but your account did not load. Please try again.");
        return;
      }
      const returnTo = sessionStorage.getItem("sso_return_to");
      sessionStorage.removeItem("sso_return_to");
      const user = after.user;

      // Auto-preselect outlet from JWT claims for non-platform, non-HQ users.
      if (user && !user.isPlatformOwner) {
        const storedOutlet = localStorage.getItem("marketflow-selected-outlet-id");
        if (!storedOutlet) {
          const claims = user as UserProfile & OutletClaims;
          const jwtOutletId = claims.outlet_id || claims.outletId;
          const isHqUser = claims.is_hq_user || claims.isHqUser;
          if (jwtOutletId && !isHqUser) {
            useOutletFilterStore.getState().selectOutlet({
              id: jwtOutletId,
              code: claims.outlet_code ?? '',
              name: claims.outlet_code ?? '',
              useCase: claims.outlet_use_case,
            });
            localStorage.setItem("marketflow-selected-outlet-id", jwtOutletId);
          }
        }
      }

      // The stored return URL was captured BEFORE the SSO hop. If the user
      // switched organisation mid-login (accounts org picker), its slug is
      // stale — re-point the first path segment at the signed-in tenant.
      // Cross-origin values are dropped.
      const safeReturnTo = (() => {
        if (!returnTo) return null;
        try {
          const url = returnTo.startsWith("http")
            ? new URL(returnTo)
            : new URL(returnTo, window.location.origin);
          if (url.origin !== window.location.origin) return null;
          // A sign-in started on a public page (the landing page, pricing, join) ends on the
          // dashboard, not back on that page (owner 2026-11-30).
          if (!returnsToWorkspace(url.pathname)) return null;
          const segments = url.pathname.split("/");
          const slug = user?.preferredSlug || user?.tenantSlug || "";
          if (
            slug &&
            segments[1] &&
            segments[1] !== slug &&
            !["platform", "auth"].includes(segments[1]) &&
            !user?.isPlatformOwner
          ) {
            segments[1] = slug;
          }
          return segments.join("/") + url.search + url.hash;
        } catch {
          return null;
        }
      })();

      if (safeReturnTo) {
        router.replace(safeReturnTo);
        return;
      }
      // Everyone lands on their organisation's dashboard (owner 2026-11-30), platform owners
      // too: the sidebar's "Platform console" group opens the console.
      router.replace(landingAfterSignIn(user));
    }).catch((err: unknown) => {
      setExchangeError(err instanceof Error ? err.message : "Token exchange failed");
    });
  }, [searchParams, router, silentMiss]);

  if ((oauthError && !silentMiss) || exchangeError) {
    return (
      <SSOCallbackError
        error={oauthError || "auth_error"}
        errorDescription={oauthErrorDescription || exchangeError}
        onRetry={() => useAuthStore.getState().redirectToSSO()}
      />
    );
  }

  return (
    <div className="flex h-screen items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4" />
        <p className="text-muted-foreground">Signing you in...</p>
      </div>
    </div>
  );
}

export default function SSOCallbackPage() {
  return (
    <Suspense fallback={
      <div className="flex h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    }>
      <CallbackHandler />
    </Suspense>
  );
}
