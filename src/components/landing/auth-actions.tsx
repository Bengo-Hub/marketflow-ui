"use client";

import { useEffect, type ReactNode } from "react";
import { SSO_AUTO_DONE_KEY, useAuthStore } from "@/store/auth-store";
import { savedWorkspaceHref, shouldProbeSso } from "@/lib/auth/landing";
import { ACCOUNTS_URL, AUTH_API_URL } from "@/lib/urls";
import { cn } from "@/lib/utils";

// A signed-in visitor is no longer redirected from the public pages (owner 2026-12-01): the
// header offers "Go to workspace" instead (account-cta.tsx). Only the SSO callback lands on the
// dashboard, which SsoHandoff below reaches for a visitor coming from the SSO site.

/**
 * Arriving from the accounts or SSO site (its app links, or a sign-in that ended on this home
 * page) with no MarketFlow session yet: one silent SSO check per tab signs the person in and
 * lands them on their dashboard, instead of showing the public page and a second Sign in press.
 * Renders nothing.
 */
export function SsoHandoff() {
  useEffect(() => {
    let signedIn = false;
    try {
      signedIn = savedWorkspaceHref(localStorage.getItem("marketflow-auth")) !== null;
    } catch {
      // storage blocked: treat as signed out
    }
    const ssoHosts = [AUTH_API_URL, ACCOUNTS_URL].flatMap((u) => {
      try {
        return [new URL(u).host];
      } catch {
        return [];
      }
    });
    const probe = shouldProbeSso({
      referrer: document.referrer,
      search: window.location.search,
      userAgent: navigator.userAgent,
      signedIn,
      alreadyTried: sessionStorage.getItem(SSO_AUTO_DONE_KEY) === "1",
      ssoHosts,
    });
    if (!probe) return;
    sessionStorage.setItem(SSO_AUTO_DONE_KEY, "1");
    void useAuthStore.getState().redirectToSSO(undefined, undefined, { silent: true });
  }, []);
  return null;
}

/**
 * Starts the SSO flow on the accounts site's sign-up page (prompt=create), so a new business
 * creates its account and organisation and comes back to MarketFlow's callback, then onboarding.
 * The old link went to accounts/register, a page that does not exist, with no way back.
 */
export function SignUpButton({ className, children = "Create your workspace" }: { className?: string; children?: ReactNode }) {
  return (
    <button type="button" onClick={() => useAuthStore.getState().redirectToSSO(undefined, undefined, { signup: true })} className={className}>
      {children}
    </button>
  );
}

export function SignInButton({ className, children = "Sign in" }: { className?: string; children?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => useAuthStore.getState().redirectToSSO(window.location.href)}
      className={cn(
        "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold text-foreground transition-colors hover:bg-accent",
        className,
      )}
    >
      {children}
    </button>
  );
}
