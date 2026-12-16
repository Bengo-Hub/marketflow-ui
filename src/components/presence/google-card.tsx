"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { GlassPanel } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { presenceApi, type GoogleHoliday, type GoogleOptimisation, type HolidayChoice, type HolidayInput } from "@/lib/api/presence";

const KEY = ["presence", "google"];

const CHOICE_TEXT: Record<HolidayChoice, string> = { closed: "Closed", usual: "Usual hours", hours: "Holiday hours set" };

function holidayDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** The Google Business Profile against Google's own advice, and what MarketFlow may do by itself. */
export function GoogleCard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: presenceApi.google, staleTime: 30_000 });
  const done = (r: GoogleOptimisation) => {
    qc.setQueryData(KEY, (v: typeof q.data) => (v ? { ...v, result: r } : v));
    if (r.error) toast.error(r.error);
  };
  const check = useMutation({
    mutationFn: presenceApi.checkGoogle,
    onSuccess: done,
    onError: (e) => toast.error(apiErrorMessage(e, "Could not check the Business Profile.")),
  });
  const holiday = useMutation({
    mutationFn: presenceApi.setHoliday,
    onSuccess: done,
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the holiday hours.")),
  });
  const weekly = useMutation({
    mutationFn: presenceApi.setWeeklyPost,
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not change the weekly update.")),
  });

  const v = q.data;
  if (!v?.available) return null;
  const r = v.result;
  const todo = r?.items.filter((i) => !i.done) ?? [];
  const waiting = r?.holidays.filter((h) => !h.choice) ?? [];
  const decided = r?.holidays.filter((h) => h.choice) ?? [];

  return (
    <GlassPanel title="Google Business Profile" description="How complete the profile is against Google's own advice. Checked every day.">
      <div className="space-y-5 px-5 pb-5 pt-2 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          {r && !r.error && (
            <p>
              <span className="text-2xl font-semibold tabular-nums">{r.score}</span>
              <span className="text-muted-foreground"> out of 100</span>
            </p>
          )}
          {v.can_manage && (
            <Button size="sm" variant="outline" disabled={check.isPending} onClick={() => check.mutate(false)}>
              {check.isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Check now
            </Button>
          )}
          {r?.maps_url && (
            <a href={r.maps_url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
              See it on Google Maps
            </a>
          )}
        </div>

        {!r && <p className="text-muted-foreground">Not checked yet.</p>}
        {r?.error && <p className="text-destructive">{r.error}</p>}
        {r?.google_changed && <p>Google changed something on the profile. Review the suggestion in Google Business Profile.</p>}
        {r?.pending && <p className="text-muted-foreground">Google is still reviewing a recent change.</p>}

        {r && r.items.length > 0 && (
          <ul className="space-y-2">
            {[...todo, ...r.items.filter((i) => i.done)].map((i) => (
              <li key={i.key} className="flex items-start gap-2">
                {i.done ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-label="Done" />
                ) : (
                  <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="To do" />
                )}
                <div>
                  <p className={i.done ? "text-muted-foreground" : "font-medium"}>{i.label}</p>
                  {i.advice && <p className="text-muted-foreground">{i.advice}</p>}
                  {i.key === "services" && r.new_services.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span>{r.new_services.join(", ")}</span>
                      {v.can_manage && (
                        <Button size="sm" variant="outline" disabled={check.isPending} onClick={() => check.mutate(true)}>
                          Add as services
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {waiting.length > 0 && (
          <div className="space-y-3">
            <p className="font-medium">Are you open on these days?</p>
            {waiting.map((h) => (
              <HolidayRow key={h.date} h={h} disabled={!v.can_manage || holiday.isPending} onSave={holiday.mutate} />
            ))}
          </div>
        )}
        {decided.length > 0 && (
          <p className="text-muted-foreground">
            {decided.map((h) => `${h.name}, ${holidayDate(h.date)}: ${h.choice ? CHOICE_TEXT[h.choice] : ""}`).join(". ")}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-4">
          <Switch
            checked={v.weekly_post}
            disabled={!v.can_manage || weekly.isPending}
            onCheckedChange={(on) => weekly.mutate(on)}
            aria-label="Write and post one update a week"
          />
          <div>
            <p>Write and post one update a week</p>
            <p className="text-muted-foreground">
              Written from your offers, what people searched for and the coming holidays. It goes out without waiting for you.
            </p>
          </div>
          {v.weekly_post && !v.weekly_post_plan && <p className="text-muted-foreground">Your plan does not include posts yet.</p>}
          {r?.last_post_error && <p className="w-full text-destructive">The last update was not posted: {r.last_post_error}</p>}
        </div>
      </div>
    </GlassPanel>
  );
}

function HolidayRow({ h, disabled, onSave }: { h: GoogleHoliday; disabled: boolean; onSave: (v: HolidayInput) => void }) {
  const [hours, setHours] = useState<{ open: string; close: string } | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="min-w-48">
        {h.name}, {holidayDate(h.date)}
      </span>
      {hours ? (
        <>
          <Input
            type="time"
            className="w-32"
            aria-label={`Opening time on ${h.name}`}
            value={hours.open}
            onChange={(e) => setHours({ ...hours, open: e.target.value })}
          />
          <Input
            type="time"
            className="w-32"
            aria-label={`Closing time on ${h.name}`}
            value={hours.close}
            onChange={(e) => setHours({ ...hours, close: e.target.value })}
          />
          <Button size="sm" disabled={disabled || !hours.open || !hours.close} onClick={() => onSave({ date: h.date, choice: "hours", ...hours })}>
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setHours(null)}>
            Cancel
          </Button>
        </>
      ) : (
        <>
          <Button size="sm" variant="outline" disabled={disabled} onClick={() => onSave({ date: h.date, choice: "closed" })}>
            Closed
          </Button>
          <Button size="sm" variant="outline" disabled={disabled} onClick={() => onSave({ date: h.date, choice: "usual" })}>
            Usual hours
          </Button>
          <Button size="sm" variant="outline" disabled={disabled} onClick={() => setHours({ open: "09:00", close: "13:00" })}>
            Other hours
          </Button>
        </>
      )}
    </div>
  );
}
