"use client";

import { useEffect, useRef } from "react";
import { useAuthStore } from "@/store/auth-store";

/** Sends the visitor to SSO once on load: ?signup=1 opens sign-up, anything else sign-in. */
export function StartSignIn() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const signup = new URLSearchParams(window.location.search).get("signup") === "1";
    void useAuthStore.getState().redirectToSSO(undefined, undefined, signup ? { signup: true } : undefined);
  }, []);
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status" aria-label="Opening sign-in">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
    </div>
  );
}
