"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { savedWorkspaceHref } from "@/lib/auth/landing";
import { SignInButton, SignUpButton } from "./auth-actions";

const AUTH_STORAGE_KEY = "marketflow-auth";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readHref(): string | null {
  try {
    return savedWorkspaceHref(localStorage.getItem(AUTH_STORAGE_KEY));
  } catch {
    return null;
  }
}

/**
 * The signed-in visitor's workspace link, read from the saved session in the browser (another
 * tab signing in or out updates it). undefined while not known: the server render and hydration,
 * so the page never waits on it.
 */
export function useWorkspaceHref(): string | null | undefined {
  return useSyncExternalStore(subscribe, readHref, () => undefined);
}

/**
 * The header's account actions. A signed-in visitor stays on the page and gets "Go to workspace"
 * (owner 2026-12-01); everyone else gets Sign in and Create your workspace. Until the browser has
 * read the session, an invisible block of the same size holds the place, so neither set flashes.
 */
export function HeaderAccountActions({ signUpClassName }: { signUpClassName: string }) {
  const href = useWorkspaceHref();
  if (href === undefined) return <span aria-hidden className="inline-block h-11 w-24 sm:w-64" />;
  if (href) {
    return (
      <Link href={href} className={signUpClassName}>
        Go to workspace
      </Link>
    );
  }
  return (
    <>
      <SignInButton />
      <SignUpButton className={signUpClassName}>
        <span className="sm:hidden">Start</span>
        <span className="hidden sm:inline">Create your workspace</span>
      </SignUpButton>
    </>
  );
}

/** A page call to action: sign-up for visitors, the workspace for someone already signed in. */
export function WorkspaceCta({ className, children }: { className: string; children: ReactNode }) {
  const href = useWorkspaceHref();
  if (href) {
    return (
      <Link href={href} className={className}>
        Go to your workspace
      </Link>
    );
  }
  return <SignUpButton className={className}>{children}</SignUpButton>;
}
