"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, LoaderCircle, RefreshCw, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RemedySteps } from "@/components/campaigns/remedy";
import { ErrorState, Field, GlassPanel, ToneBadge } from "@/components/ui-kit";
import { adsSetupApi, groupItems, isMarketFlowsTurn, summary, type SetupAccount, type SetupAuto, type SetupItem, type SetupStatus } from "@/lib/api/ads-setup";
import { apiErrorMessage } from "@/lib/api/errors";

const PLATFORM: Record<string, string> = { google: "Google Ads", meta: "Meta", tiktok: "TikTok" };

const BADGE: Record<SetupStatus, { tone: "success" | "danger" | "warning" | "info" | "neutral"; label: string }> = {
  ok: { tone: "success", label: "Done" },
  action: { tone: "danger", label: "Fix this" },
  warning: { tone: "warning", label: "Improve" },
  info: { tone: "info", label: "Good to know" },
  unknown: { tone: "neutral", label: "Check yourself" },
};

/** The badge of a check MarketFlow is on by itself. */
const TURN: Partial<Record<SetupAuto["state"], string>> = { applying: "Setting up", retry: "Tries again", daily: "Daily check" };

/** While a fix is being made the account is asked again every few seconds, for three minutes. */
const ASK_EVERY = 5_000;
const ASK_TIMES = 36;

const dateOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Nairobi" });

/** A link to one of MarketFlow's own pages stays in this tab. */
const inApp = (url: string) => url.startsWith("/");

/** One connected ad account's checklist. */
export function AccountChecklist({ account }: { account: SetupAccount }) {
  const qc = useQueryClient();
  const key = ["ads-setup", account.connected_account_id];
  const [open, setOpen] = useState<SetupItem | null>(null);
  const q = useQuery({ queryKey: key, queryFn: () => adsSetupApi.checklist(account.connected_account_id), staleTime: 60_000, retry: false });
  const refresh = useMutation({
    mutationFn: () => adsSetupApi.checklist(account.connected_account_id, true),
    onSuccess: (d) => qc.setQueryData(key, d),
    onError: (e) => toast.error(apiErrorMessage(e, "The account could not be read. Try again shortly.")),
  });
  const tick = useMutation({
    mutationFn: (v: { item: string; done: boolean }) => adsSetupApi.confirm(account.connected_account_id, v.item, v.done),
    onSuccess: (d) => qc.setQueryData(key, d),
    onError: (e) => toast.error(apiErrorMessage(e, "This could not be saved. Try again shortly.")),
  });
  const { applying, checked_at } = q.data ?? {};
  const ask = q.refetch;
  useEffect(() => {
    if (!applying) return;
    let times = 0;
    const timer = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (++times > ASK_TIMES) clearInterval(timer);
      else void ask();
    }, ASK_EVERY);
    return () => clearInterval(timer);
  }, [applying, checked_at, ask]);
  // Back from the platform's own page (terms, WhatsApp number, billing): read the account again,
  // so a step the owner just did does not still show as open.
  const away = useRef(false);
  const again = refresh.mutate;
  useEffect(() => {
    const back = () => {
      if (!away.current || document.visibilityState !== "visible") return;
      away.current = false;
      again();
    };
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, [again]);
  const total = q.data?.items.length ?? 0;
  const done = q.data?.items.filter((i) => i.status === "ok" || i.status === "info").length ?? 0;

  return (
    <GlassPanel
      title={`${PLATFORM[account.platform] ?? account.platform}: ${account.name}`}
      description={q.data ? summary(q.data.items) : undefined}
      actions={
        <Button variant="outline" size="sm" onClick={() => refresh.mutate()} disabled={refresh.isPending || q.isLoading}>
          <RefreshCw className={refresh.isPending ? "animate-spin" : undefined} /> {refresh.isPending ? "Checking…" : "Check again"}
        </Button>
      }
    >
      {q.isLoading && <p className="text-sm text-muted-foreground" role="status">Reading the account…</p>}
      {q.isError && (
        <ErrorState message={apiErrorMessage(q.error, "The account could not be read. Try again shortly.")} onRetry={() => void q.refetch()} />
      )}
      {q.data && (
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <progress className="h-2 flex-1 accent-primary" value={done} max={total} aria-label="Checks done" />
            <span className="text-sm tabular-nums text-muted-foreground">{done} of {total}</span>
          </div>
          {groupItems(q.data.items).map((g) => {
            const cards = (
              <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                {g.items.map((it) => (
                  <ItemCard
                    key={it.key}
                    item={it}
                    canFix={q.data.can_fix}
                    busy={tick.isPending}
                    onFix={() => setOpen(it)}
                    onTick={(done) => tick.mutate({ item: it.key, done })}
                    onLeave={() => (away.current = true)}
                  />
                ))}
              </ul>
            );
            return g.key === "ok" || g.key === "info" ? (
              <details key={g.key}>
                <summary className="cursor-pointer text-sm font-semibold">{g.title} ({g.items.length})</summary>
                <div className="pt-3">{cards}</div>
              </details>
            ) : (
              <section key={g.key} className="space-y-3">
                <h3 className="text-sm font-semibold">{g.title} ({g.items.length})</h3>
                {cards}
              </section>
            );
          })}
        </div>
      )}
      {open?.fix && <FixDialog key={open.key} accountID={account.connected_account_id} item={open} onClose={() => setOpen(null)} />}
    </GlassPanel>
  );
}

interface ItemCardProps {
  item: SetupItem;
  canFix: boolean;
  busy: boolean;
  onFix: () => void;
  onTick: (done: boolean) => void;
  onLeave: () => void;
}

/** One check: what is wrong, what MarketFlow does about it, the numbered steps, and the buttons. */
function ItemCard({ item: it, canFix, busy, onFix, onTick, onLeave }: ItemCardProps) {
  const applying = it.auto?.state === "applying";
  const turn = isMarketFlowsTurn(it) && it.auto ? TURN[it.auto.state] : undefined;
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-medium">{it.title}</h4>
        {turn ? <ToneBadge tone="info">{turn}</ToneBadge> : <ToneBadge tone={BADGE[it.status]?.tone}>{BADGE[it.status]?.label ?? it.status}</ToneBadge>}
      </div>
      <p className="break-words text-sm text-muted-foreground">{it.detail}</p>
      {it.auto && (
        <p className="flex items-start gap-2 break-words text-sm" role={applying ? "status" : undefined}>
          {applying && <LoaderCircle className="mt-0.5 size-4 shrink-0 motion-safe:animate-spin" aria-hidden />}
          {it.auto.state === "done" && <Check className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span className="min-w-0">{it.auto.text}</span>
        </p>
      )}
      {it.confirmed_at && <p className="text-sm">Marked as done on {dateOf(it.confirmed_at)}.</p>}
      {it.points && it.points.length > 0 && (
        <ul className="list-disc space-y-0.5 break-words pl-5 text-sm text-muted-foreground">
          {it.points.map((p, i) => <li key={i}>{p}</li>)}
        </ul>
      )}
      {(it.steps?.length || it.links?.length) ? (
        <div className="text-sm">
          <RemedySteps steps={it.steps} links={it.links} onLeave={onLeave} />
        </div>
      ) : null}
      {it.support && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">For support</summary>
          <p className="break-words pt-1">{it.support}</p>
        </details>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {it.fix && canFix && !applying && (
          <Button size="sm" onClick={onFix}>
            <Wrench /> {it.fix.label}
          </Button>
        )}
        {it.fix && !canFix && !turn && <p className="text-xs text-muted-foreground">The account owner or an admin can fix this.</p>}
        {it.auto?.link && it.auto.link.url !== it.link?.url && <ItemLink link={it.auto.link} onLeave={onLeave} />}
        {it.link && !it.links?.length && <ItemLink link={it.link} onLeave={onLeave} />}
        {it.confirm && canFix && (it.status === "info" || it.confirmed_at) && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => onTick(!it.confirmed_at)}>
            {it.confirmed_at ? "Not done after all" : "I have done this"}
          </Button>
        )}
      </div>
    </li>
  );
}

/** A page of MarketFlow opens in this tab, a platform's own page in a new one. */
function ItemLink({ link, onLeave }: { link: { label: string; url: string }; onLeave: () => void }) {
  const className = "inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium hover:bg-muted";
  if (inApp(link.url)) return <Link href={link.url} className={className}>{link.label}</Link>;
  return (
    <a href={link.url} target="_blank" rel="noopener noreferrer" className={className} onClick={onLeave}>
      {link.label} <ExternalLink className="size-3.5" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** Shows what a fix changes, lets the owner edit its texts, and runs it only on confirm. */
function FixDialog({ accountID, item, onClose }: { accountID: string; item: SetupItem; onClose: () => void }) {
  const qc = useQueryClient();
  const fix = item.fix!;
  const fields = fix.fields ?? [];
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, f.value])));
  const [error, setError] = useState("");
  const run = useMutation({
    mutationFn: () => adsSetupApi.fix(accountID, item.key, fix.token, values),
    onSuccess: (d) => {
      qc.setQueryData(["ads-setup", accountID], d);
      void qc.invalidateQueries({ queryKey: ["google-ads-accounts"] });
      const after = d.items.find((i) => i.key === item.key);
      if (after?.status === "ok") toast.success("Done");
      else toast.info("The change is saved. The platform may take a few minutes to show it.");
      onClose();
    },
    onError: (e) => {
      setError(apiErrorMessage(e, "The fix did not finish. Check again to see whether anything changed."));
      // The proposal may be out of date: the next open shows the account as it is now.
      void qc.invalidateQueries({ queryKey: ["ads-setup", accountID] });
    },
  });
  const missing = fields.some((f) => f.required && !values[f.key]?.trim());

  return (
    <Dialog open onOpenChange={(o) => !o && !run.isPending && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item.title}</DialogTitle>
          <DialogDescription>Nothing happens until you confirm. This is what will change:</DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {fix.changes.map((c) => <li key={c}>{c}</li>)}
        </ul>
        {fields.length > 0 && (
          <div className="space-y-3">
            {fields.filter((f) => !f.picture).map((f) => (
              <Field key={f.key} label={f.label} htmlFor={`fix-${f.key}`} required={f.required}>
                <Input
                  id={`fix-${f.key}`}
                  value={values[f.key] ?? ""}
                  maxLength={f.max || undefined}
                  disabled={run.isPending}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                />
              </Field>
            ))}
            {[...new Set(fields.filter((f) => f.picture).map((f) => f.label))].map((label) => (
              <fieldset key={label} disabled={run.isPending}>
                <legend className="pb-1 text-sm font-medium">{label}s</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {fields.filter((f) => f.picture && f.label === label).map((f, i) => (
                    <label key={f.key} className="flex cursor-pointer flex-col gap-1 rounded-lg border border-border p-1.5 text-xs has-[:checked]:border-primary">
                      {/* The middle of the picture at Google's shape, the same cut the server sends. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={f.picture!.url} alt="" loading="lazy" style={{ aspectRatio: f.picture!.ratio }} className="w-full rounded object-cover" />
                      <span className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          aria-label={`${label} ${i + 1}, ${f.picture!.source}`}
                          checked={values[f.key] === "yes"}
                          onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.checked ? "yes" : "" }))}
                        />
                        {f.picture!.source}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={run.isPending}>Cancel</Button>
          <Button onClick={() => { setError(""); run.mutate(); }} disabled={run.isPending || missing}>
            {run.isPending ? "Working…" : fix.label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
