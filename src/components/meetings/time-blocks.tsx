"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { CalendarOff, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { toLocalInput } from "@/components/studio/publish-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog, EmptyState, ErrorState, Field, GlassPanel } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { meetingsApi, type TimeBlock } from "@/lib/api/meetings";

const HOUR = 60 * 60 * 1000;

function useTimeBlocks() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return useQuery({
    queryKey: ["meeting-blocks", orgSlug],
    queryFn: () => meetingsApi.blocks(),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

/** "Mon 8 Dec, 09:30 to 11:00", or both dates when it runs past the day. */
export function blockRange(b: Pick<TimeBlock, "start_at" | "end_at">) {
  const s = new Date(b.start_at);
  const e = new Date(b.end_at);
  const day = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  return s.toDateString() === e.toDateString() ? `${day(s)}, ${time(s)} to ${time(e)}` : `${day(s)} ${time(s)} to ${day(e)} ${time(e)}`;
}

/**
 * Marks a stretch of time busy (owner, 2026-12-01): a site visit, a planned event, a school run.
 * Booking never offers it, on the public page or through the chat assistant. Meetings already booked in it stay booked and are named so they can be moved.
 */
export function BlockTimeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [openedAt] = useState(() => Date.now());
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [start, setStart] = useState(() => toLocalInput(new Date(Math.ceil((openedAt + HOUR) / HOUR) * HOUR)));
  const [end, setEnd] = useState(() => toLocalInput(new Date(Math.ceil((openedAt + HOUR) / HOUR) * HOUR + 2 * HOUR)));
  const add = useMutation({
    mutationFn: () =>
      meetingsApi.addBlock({ title: title.trim(), note: note.trim() || undefined, start_at: new Date(start).toISOString(), end_at: new Date(end).toISOString() }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["meeting-blocks"] });
      if (r.overlaps.length > 0) {
        const names = r.overlaps.map((m) => m.attendee_name || m.attendee_email || "a guest").join(", ");
        toast.warning(`Time blocked. ${r.overlaps.length === 1 ? "A meeting" : `${r.overlaps.length} meetings`} already booked in it stay booked (${names}); reschedule them if needed.`);
      } else toast.success("Time blocked. Booking will not offer it.");
      setTitle("");
      setNote("");
      onOpenChange(false);
    },
  });
  const s = Date.parse(start);
  const e = Date.parse(end);
  const tooLong = e - s > 14 * 24 * HOUR;
  const ok = title.trim().length > 0 && title.trim().length <= 120 && e > s && e > openedAt && !tooLong;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Block time</DialogTitle>
          <DialogDescription>Nobody can book you in this time, from your page or the chat assistant.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="What is it" htmlFor="blk-title">
            <Input id="blk-title" maxLength={120} value={title} onChange={(ev) => setTitle(ev.target.value)} placeholder="Site visit in Westlands" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="From" htmlFor="blk-start">
              <Input id="blk-start" type="datetime-local" value={start} onChange={(ev) => setStart(ev.target.value)} />
            </Field>
            <Field label="To" htmlFor="blk-end" hint={tooLong ? "At most 14 days. Use closed dates in Settings, Booking for leave." : undefined}>
              <Input id="blk-end" type="datetime-local" value={end} min={start} onChange={(ev) => setEnd(ev.target.value)} />
            </Field>
          </div>
          <Field label="Note (optional)" htmlFor="blk-note" hint="Only your team sees this.">
            <Textarea id="blk-note" rows={2} maxLength={500} value={note} onChange={(ev) => setNote(ev.target.value)} />
          </Field>
          {add.isError && (
            <p role="alert" className="text-sm text-destructive">
              {apiErrorMessage(add.error, "Could not block the time.")}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!ok || add.isPending} onClick={() => add.mutate()}>{add.isPending ? "Saving" : "Block time"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The business's upcoming busy times, soonest first, each removable. */
export function TimeBlocks({ onAdd }: { onAdd: () => void }) {
  const qc = useQueryClient();
  const list = useTimeBlocks();
  const [removing, setRemoving] = useState<TimeBlock | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => meetingsApi.removeBlock(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["meeting-blocks"] });
      toast.success("Block removed. That time can be booked again.");
      setRemoving(null);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not remove the block.")),
  });
  const rows = list.data?.data ?? [];

  return (
    <GlassPanel
      title="Busy times"
      description="Time you have set aside. Booking skips it, along with your meetings and your Google Calendar."
      actions={<Button size="sm" variant="outline" onClick={onAdd}><Plus /> Block time</Button>}
    >
      {list.isError ? (
        <ErrorState message={apiErrorMessage(list.error, "Could not load your busy times.")} onRetry={() => void list.refetch()} />
      ) : list.isLoading ? (
        <div className="h-16 animate-pulse rounded-xl bg-muted" />
      ) : rows.length === 0 ? (
        <EmptyState icon={<CalendarOff />} title="No busy times set" description="Block a time for a site visit or a planned event so nobody books you then." />
      ) : (
        <ul className="divide-y">
          {rows.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{b.title}</p>
                <p className="text-sm text-muted-foreground tabular">{blockRange(b)}</p>
                {b.note && <p className="text-sm text-muted-foreground">{b.note}</p>}
              </div>
              <Button size="sm" variant="ghost" aria-label={`Remove ${b.title}`} onClick={() => setRemoving(b)}>
                <Trash2 /> Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove "${removing?.title ?? ""}"?`}
        description="That time becomes bookable again."
        confirmLabel="Remove"
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </GlassPanel>
  );
}
