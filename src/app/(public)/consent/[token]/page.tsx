"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AppCanvas } from "@/components/ui-kit";
import { answerConsentRequest, getConsentRequest, type ConsentRequest } from "@/lib/api/consent-reconfirm";

const day = new Intl.DateTimeFormat("en-KE", { dateStyle: "long" });

/**
 * A contact's consent check link (owner 2026-12-01). Opening the link only shows the question; the
 * answer takes a click, so an email scanner that opens links never answers for the person. The
 * signed, single use, expiring token is the authority; no sign-in is needed.
 */
export default function ConsentPage() {
  const { token } = useParams<{ token: string }>();
  const [req, setReq] = useState<ConsentRequest | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void getConsentRequest(token).then((r) => {
      if (live) setReq(r);
    });
    return () => {
      live = false;
    };
  }, [token]);

  const answer = async (a: "yes" | "no") => {
    setBusy(true);
    setError("");
    try {
      setReq(await answerConsentRequest(token, a));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record your choice. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const business = req?.business || "This business";
  return (
    <div className="app-surface relative min-h-dvh">
      <AppCanvas />
      <main className="mx-auto max-w-xl px-4 py-10 sm:py-14">
        <h1 className="font-display text-2xl font-semibold tracking-tight">Do you want to keep hearing from {req ? business : "us"}?</h1>
        {req === undefined && <p className="mt-4 text-sm text-muted-foreground">Loading...</p>}
        {req === null && (
          <p className="mt-4 text-sm text-muted-foreground">
            This link is not valid any more. It works once and only until the date in the message.
          </p>
        )}
        {req && (
          <div className="mt-6 space-y-4 rounded-xl border border-border bg-background/80 p-5 text-sm">
            {req.answered ? (
              <p role="status" className="font-medium">
                {req.answer === "yes"
                  ? `Thank you. ${business} will keep sending you news and offers. You can stop them at any time with the unsubscribe link in any message.`
                  : `Done. ${business} will send you no more marketing and will not use your details for ads.`}
              </p>
            ) : (
              <>
                <p>
                  {req.first_name ? `Hello ${req.first_name}, ` : ""}
                  {business} has your {req.channel === "whatsapp" ? "phone number" : "email address"} on its list for news and offers but has no
                  record of when you agreed to that. Kenya&apos;s Data Protection Act 2019 asks a business to be able to show that you agreed
                  before it sends you marketing or uses your details to show you its ads online.
                </p>
                <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                  <li>
                    <span className="font-medium text-foreground">Yes:</span> {business} keeps sending you news and offers and may use your
                    email address or phone number, in a scrambled form, to show you its ads (for example on Google).
                  </li>
                  <li>
                    <span className="font-medium text-foreground">No:</span> no more marketing from {business}, and your details are not used
                    for ads.
                  </li>
                  <li>If you do not answer, your details are not used for ads.</li>
                </ul>
                <p className="text-muted-foreground">
                  Messages about things you buy or book are not affected. You can change your mind at any time with the unsubscribe link in
                  any message.{req.expires_at ? ` This link works until ${day.format(new Date(req.expires_at))}.` : ""}
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button disabled={busy} onClick={() => void answer("yes")}>
                    Yes, keep me on the list
                  </Button>
                  <Button variant="outline" disabled={busy} onClick={() => void answer("no")}>
                    No, take me off
                  </Button>
                </div>
              </>
            )}
            {error && (
              <p role="alert" className="font-medium text-destructive">
                {error}
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
