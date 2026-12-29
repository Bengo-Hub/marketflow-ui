"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CalendarCheck, CalendarClock, ChevronLeft, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import {
  SlotTakenError, createBooking, getAvailability, getBookingDays, getBookingOptions, type BookingOptions, type Slot,
} from "@/lib/api/public";
import { cn } from "@/lib/utils";
import { currentAttribution } from "@/lib/visit-attribution";
import { PHONE_HINT, PHONE_PATTERN, contactProblem } from "@/lib/contact";

/** A date as YYYY-MM-DD in the visitor's own timezone (toISOString would give the UTC date). */
function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Dates are YYYY-MM-DD; read them at local noon so no time zone shifts the day. */
const asDate = (s: string) => new Date(`${s}T12:00:00`);

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });

/** Days shown per page of the date grid (four weeks). */
const PAGE_DAYS = 28;
const MAX_NOTE = 300;

const noSubscribe = () => () => {};
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "";
const serverZone = () => "";
const inBrowser = () => true;
const onServer = () => false;
const browserSearch = () => window.location.search;
const serverSearch = () => "";

/**
 * The calendar could not be reached (a 503 while the booking service restarts, a dropped
 * connection): a calm message with a retry, and WhatsApp when the business has it, in place
 * of a grid of greyed days that never fills in.
 */
function Unavailable({ onRetry, whatsappHref, inline = false }: { onRetry: () => void; whatsappHref?: string | null; inline?: boolean }) {
  return (
    <div role="status" className={cn("text-center", inline ? "rounded-xl border border-dashed border-border p-6" : "glass rounded-[1.25rem] p-8")}>
      <CalendarClock className="mx-auto h-9 w-9 text-primary" aria-hidden />
      <h3 className="mt-3 font-display text-lg font-semibold">The calendar is taking a short break</h3>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        We could not load the free times just now. This usually clears in a minute.
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-dark"
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          Try again
        </button>
        {whatsappHref && (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-xl border border-border px-5 text-sm font-semibold transition-colors hover:border-primary/50"
          >
            Message us on WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}

const field =
  "min-h-11 w-full rounded-xl border border-input bg-background/80 px-3 text-base outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/30";

/**
 * Books a call with the business (owner 2026-11-29): the visitor picks one of the business's own
 * booking reasons, then a day (days with no free time are greyed out), then a time, and says what
 * they would like to cover. The business's hours, closed dates, meetings, calendar and the gap
 * between meetings decide the free times (marketflow-api meetings/availability.go).
 */
export function BookingWidget({ tenantSlug, whatsappHref }: { tenantSlug: string; whatsappHref?: string | null }) {
  const [options, setOptions] = useState<BookingOptions | null>(null);
  // The booking options failing (a 503 while a service restarts, a dropped connection) shows a
  // friendly "try again" panel instead of a calendar that never fills in.
  const [optionsState, setOptionsState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [reason, setReason] = useState("");
  const [page, setPage] = useState(0);
  const [days, setDays] = useState<Set<string>>(new Set());
  const [daysState, setDaysState] = useState<"loading" | "ready" | "error">("loading");
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [selected, setSelected] = useState<Slot | null>(null);
  // A link can prefill the visitor's details (?name=&email=&phone=), e.g. from an email or the app
  // for a signed-in customer. Each field shows the prefill until the visitor edits it.
  const search = useSyncExternalStore(noSubscribe, browserSearch, serverSearch);
  const prefill = useMemo(() => {
    const q = new URLSearchParams(search);
    const pick = (k: string, max: number) => (q.get(k) ?? "").trim().slice(0, max);
    return { name: pick("name", 120), email: pick("email", 254), phone: pick("phone", 32) };
  }, [search]);
  const [nameIn, setName] = useState<string | null>(null);
  const [emailIn, setEmail] = useState<string | null>(null);
  const [phoneIn, setPhone] = useState<string | null>(null);
  const name = nameIn ?? prefill.name;
  const email = emailIn ?? prefill.email;
  const phone = phoneIn ?? prefill.phone;
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ meetingUrl?: string; at: string; label: string } | null>(null);

  useEffect(() => {
    let live = true;
    getBookingOptions(tenantSlug)
      .then((o) => {
        if (!live) return;
        setOptions(o);
        setOptionsState(o ? "ready" : "error");
        if (o?.reasons.length) setReason((r) => (r && o.reasons.some((x) => x.key === r) ? r : o.reasons[0].key));
      })
      .catch(() => {
        if (live) setOptionsState("error");
      });
    return () => {
      live = false;
    };
  }, [tenantSlug, attempt]);

  const maxDays = options?.max_days_ahead ?? 60;
  const pages = Math.max(1, Math.ceil(maxDays / PAGE_DAYS));
  const pageDates = useMemo(() => {
    const start = addDays(new Date(), page * PAGE_DAYS);
    return Array.from({ length: PAGE_DAYS }, (_, i) => ymd(addDays(start, i)));
  }, [page]);

  const loadDays = useCallback(async () => {
    setDaysState("loading");
    try {
      setDays(new Set(await getBookingDays(tenantSlug, pageDates[0], pageDates[pageDates.length - 1], reason || undefined)));
      setDaysState("ready");
    } catch {
      setDaysState("error");
    }
  }, [tenantSlug, pageDates, reason]);

  useEffect(() => {
    if (options) void loadDays();
  }, [options, loadDays]);

  const retryAll = () => {
    if (optionsState === "error") {
      setOptionsState("loading");
      setAttempt((n) => n + 1);
    } else void loadDays();
  };
  const unavailable = optionsState === "error" || daysState === "error";
  // The visitor's own zone, read only in the browser (the server renders without it).
  const visitorZone = useSyncExternalStore(noSubscribe, browserZone, serverZone);
  // Day names too: the server writes "Tue, Dec 29" where a Kenyan phone writes "Tue 29 Dec", and one
  // word that differs makes React draw the whole page again.
  const dayNames = useSyncExternalStore(noSubscribe, inBrowser, onServer);

  const loadSlots = useCallback(
    async (d: string) => {
      setState("loading");
      setSelected(null);
      try {
        setSlots((await getAvailability(tenantSlug, d, reason || undefined)).slots);
        setState("ready");
      } catch {
        setState("error");
      }
    },
    [tenantSlug, reason],
  );

  useEffect(() => {
    if (date) void loadSlots(date);
  }, [date, loadSlots]);

  const chosen = options?.reasons.find((r) => r.key === reason);

  async function onBook(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    // Email AND phone on every booking (owner, 2026-12-01); the API checks the same.
    const problem = contactProblem(email, phone);
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await createBooking(tenantSlug, {
        slot_start: selected.start, name, email: email.trim(), phone: phone.trim(), reason: reason || undefined, notes: note.trim() || undefined,
        // The page's utm_* tags and click ids go on the booking's lead.
        ...currentAttribution(),
      });
      setDone({ meetingUrl: res.meeting_url, at: selected.start, label: chosen?.label ?? "Your call" });
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof SlotTakenError && date) {
        void loadSlots(date);
        void loadDays();
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div role="status" className="glass rounded-[1.25rem] p-8 text-center">
        <CalendarCheck className="mx-auto h-10 w-10 text-success" />
        <h3 className="mt-3 font-display text-xl font-semibold">You are booked</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {done.label},{" "}
          {new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(done.at))}.
          The calendar invite is on its way to your email.
        </p>
        {done.meetingUrl && (
          <a href={done.meetingUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground">
            Open the meeting link
          </a>
        )}
      </div>
    );
  }

  if (unavailable && !options) return <Unavailable onRetry={retryAll} whatsappHref={whatsappHref} />;

  return (
    <div className="glass rounded-[1.25rem] p-5 sm:p-6">
      {options && options.reasons.length > 1 && (
        <fieldset className="mb-6">
          <legend className="mb-2 text-sm font-medium">What is the call about?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {options.reasons.map((r) => {
              const active = r.key === reason;
              return (
                <button
                  key={r.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setReason(r.key);
                    setDate(null);
                    setSelected(null);
                  }}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors",
                    active ? "border-primary bg-primary/10" : "border-border bg-background/70 hover:border-primary/50",
                  )}
                >
                  <span className="block text-sm font-semibold">{r.label}</span>
                  {r.description && <span className="mt-0.5 block text-xs text-muted-foreground">{r.description}</span>}
                  <span className="mt-1 block text-xs text-muted-foreground">{r.duration_minutes} min</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <fieldset>
        <div className="mb-2 flex items-center justify-between gap-2">
          <legend className="text-sm font-medium">
            Pick a day{chosen && options && options.reasons.length === 1 ? ` (${chosen.label}, ${chosen.duration_minutes} min)` : ""}
          </legend>
          <div className="flex gap-1">
            <button type="button" aria-label="Earlier days" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border disabled:opacity-40">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" aria-label="Later days" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border disabled:opacity-40">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        {unavailable ? (
          <Unavailable onRetry={retryAll} whatsappHref={whatsappHref} inline />
        ) : (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {pageDates.map((d) => {
            const open = days.has(d);
            const active = d === date;
            return (
              <button
                key={d}
                type="button"
                disabled={!open || daysState !== "ready"}
                aria-pressed={active}
                onClick={() => setDate(d)}
                className={cn(
                  "min-h-12 rounded-xl border px-1 text-xs font-medium transition-colors",
                  active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/70 hover:border-primary/50",
                  (!open || daysState !== "ready") && "cursor-not-allowed opacity-35 hover:border-border",
                )}
              >
                {dayNames ? dayFmt.format(asDate(d)) : "\u00a0"}
              </button>
            );
          })}
        </div>
        )}
        {daysState === "ready" && days.size === 0 && (
          <p className="mt-2 text-sm text-muted-foreground">No free days in these weeks. Try the next ones.</p>
        )}
        {!unavailable && visitorZone && (
          <p className="mt-2 text-xs text-muted-foreground">Times are shown in your time zone ({visitorZone}).</p>
        )}
      </fieldset>

      {date && (
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">Available times</legend>
          {state === "loading" && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" aria-hidden>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-11 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          )}
          {state === "error" && (
            <p className="text-sm text-muted-foreground">
              The times for this day did not load. This usually clears in a moment.{" "}
              <button type="button" onClick={() => void loadSlots(date)} className="font-semibold underline">Try again</button>
            </p>
          )}
          {state === "ready" && slots.length === 0 && <p className="text-sm text-muted-foreground">No free times on this day. Pick another day.</p>}
          {state === "ready" && slots.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {slots.map((s) => {
                const active = selected?.start === s.start;
                return (
                  <button
                    key={s.start}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelected(s)}
                    className={cn(
                      "min-h-11 rounded-xl border text-sm font-medium tabular transition-colors",
                      active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/70 hover:border-primary/50",
                    )}
                  >
                    {timeFmt.format(new Date(s.start))}
                  </button>
                );
              })}
            </div>
          )}
        </fieldset>
      )}

      {selected && (
        <form onSubmit={onBook} className="mt-6 grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Your name <span className="text-destructive">*</span></span>
            <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={field} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Email <span className="text-destructive">*</span></span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Phone <span className="text-destructive">*</span></span>
            <input type="tel" required autoComplete="tel" inputMode="tel" pattern={PHONE_PATTERN} title={PHONE_HINT}
              placeholder={PHONE_HINT} value={phone} onChange={(e) => setPhone(e.target.value)} className={field} />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">What would you like to cover? <span className="text-destructive">*</span></span>
            <textarea
              required
              rows={3}
              maxLength={MAX_NOTE}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={chosen?.description || "A sentence or two helps us prepare."}
              className={cn(field, "py-2")}
            />
            <span className="mt-1 block text-xs text-muted-foreground">{note.length} of {MAX_NOTE}</span>
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary-dark disabled:opacity-60 sm:col-span-2 sm:w-fit"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Booking..." : `Book ${timeFmt.format(new Date(selected.start))}`}
          </button>
        </form>
      )}
    </div>
  );
}
