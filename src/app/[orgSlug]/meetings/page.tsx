"use client";

import { useMemo, useState } from "react";
import { CalendarClock, CalendarDays, CalendarOff, Check, ExternalLink, Plus, RotateCcw, Trash2, UserX, Video, X } from "lucide-react";
import type { DataTableColumn, SortState } from "@bengo-hub/shared-ui-lib/data-table";
import { useDebouncedSearch } from "@bengo-hub/shared-ui-lib/search";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  CapsuleTabs,
  ConfirmDialog,
  EmptyState,
  Field,
  ListDateRange,
  ListFilterBar,
  ListSearchInput,
  ListSelectFilter,
  ListTable,
  PageHeader,
  StatusBadge,
  humanize,
} from "@/components/ui-kit";
import { ExistingCustomerBadge } from "@/components/crm/existing-customer-badge";
import { RescheduleDialog } from "@/components/meetings/reschedule-dialog";
import { BlockTimeDialog, TimeBlocks } from "@/components/meetings/time-blocks";
import { useAdminLocked } from "@/hooks/use-access";
import { useDeleteMeeting, useMeetings, useSaveMeeting } from "@/hooks/use-meetings";
import { MEETING_STATUSES, MEETING_TYPES, type Meeting, type MeetingFilters, type MeetingInput, type MeetingView } from "@/lib/api/meetings";
import { LIST_PAGE_SIZE } from "@/lib/api/types";

const dayFmt = new Intl.DateTimeFormat("en-KE", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-KE", { hour: "numeric", minute: "2-digit" });

function BookDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const save = useSaveMeeting();
  const [f, setF] = useState<Omit<MeetingInput, "scheduled_at"> & { date: string; time: string }>({ date: "", time: "10:00", duration_minutes: 30, meeting_type: "product_demo" });
  // Captured when the dialog mounts; good enough to flag a time that has already passed.
  const [openedAt] = useState(() => Date.now());
  const when = f.date && f.time ? new Date(`${f.date}T${f.time}:00`) : null;
  const past = when ? when.getTime() < openedAt : false;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Book a meeting</DialogTitle></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" required htmlFor="mt-d" error={past ? "That time has passed" : null}><Input id="mt-d" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Time" required htmlFor="mt-t"><Input id="mt-t" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-medium">Type</p>
            <CapsuleTabs label="Meeting type" value={f.meeting_type ?? "product_demo"} onChange={(v) => setF({ ...f, meeting_type: v })} options={MEETING_TYPES.map((t) => ({ value: t, label: humanize(t) }))} />
          </div>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-medium">Length</p>
            <CapsuleTabs label="Length" value={String(f.duration_minutes)} onChange={(v) => setF({ ...f, duration_minutes: Number(v) })} options={[15, 30, 45, 60].map((n) => ({ value: String(n), label: `${n} min` }))} />
          </div>
          <Field label="With" htmlFor="mt-n"><Input id="mt-n" value={f.attendee_name ?? ""} onChange={(e) => setF({ ...f, attendee_name: e.target.value })} /></Field>
          <Field label="Their email" htmlFor="mt-e" hint="They get the calendar invite."><Input id="mt-e" type="email" value={f.attendee_email ?? ""} onChange={(e) => setF({ ...f, attendee_email: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2" htmlFor="mt-notes"><Textarea id="mt-notes" rows={3} value={f.notes ?? ""} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!when || past || save.isPending}
            onClick={() =>
              when &&
              save.mutate(
                {
                  data: {
                    scheduled_at: when.toISOString(),
                    duration_minutes: f.duration_minutes,
                    meeting_type: f.meeting_type,
                    attendee_name: f.attendee_name || undefined,
                    attendee_email: f.attendee_email || undefined,
                    notes: f.notes || undefined,
                  },
                },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          >
            {save.isPending ? "Booking..." : "Book meeting"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function MeetingsPage() {
  const [view, setView] = useState<MeetingView>("upcoming");
  const [status, setStatus] = useState("");
  const [meetingType, setMeetingType] = useState("");
  const [booker, setBooker] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);
  const [booking, setBooking] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const search = useDebouncedSearch({ onTermChange: () => setPage(1) });
  const filters: MeetingFilters = useMemo(
    () => ({ q: search.term, status, meeting_type: meetingType, booker: booker as MeetingFilters["booker"], from, to }),
    [search.term, status, meetingType, booker, from, to],
  );
  const list = useMeetings(view, filters, page, sort?.key === "scheduled_at" ? sort.dir : undefined);
  const save = useSaveMeeting();
  const del = useDeleteMeeting();
  // Deleting is an admin's (marketflow-api rbac recordDelete); cancel and restore are anyone's.
  const locked = useAdminLocked();
  const [confirm, setConfirm] = useState<{ kind: "cancel" | "delete"; m: Meeting } | null>(null);
  const [moving, setMoving] = useState<Meeting | null>(null);
  const rows = list.data?.data ?? [];
  const total = list.data?.total ?? 0;
  const who = (m: Meeting) => m.attendee_name || m.attendee_email || "the guest";
  const hasFilters = !!(search.term || status || meetingType || booker || from || to);
  const reset = () => {
    setStatus("");
    setMeetingType("");
    setBooker("");
    setFrom("");
    setTo("");
    search.clear();
    setPage(1);
  };
  const set = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setPage(1);
  };
  // Held and No-show belong to a meeting whose time has come; Cancel and Restore to one still ahead.
  // Captured on mount like the tasks page; a label boundary, not a live clock.
  const [now] = useState(() => Date.now());
  const isPast = (m: Meeting) => Date.parse(m.scheduled_at) <= now;

  const columns: DataTableColumn<Meeting>[] = [
    {
      key: "scheduled_at",
      header: "When",
      sortable: true,
      accessor: (m) => m.scheduled_at,
      render: (m) => (
        <span className="whitespace-nowrap">
          <span className="block font-semibold tabular">{timeFmt.format(new Date(m.scheduled_at))}</span>
          <span className="block text-xs text-muted-foreground">{dayFmt.format(new Date(m.scheduled_at))}, {m.duration_minutes} min</span>
        </span>
      ),
    },
    {
      key: "meeting",
      header: "Meeting",
      primary: true,
      accessor: (m) => `${m.metadata?.booking_reason?.label || humanize(m.meeting_type)}${m.attendee_name ? ` with ${m.attendee_name}` : ""}`,
      render: (m) => (
        <span className="block min-w-0 max-w-md">
          <span className="block font-medium">{m.metadata?.booking_reason?.label || humanize(m.meeting_type)}{m.attendee_name ? ` with ${m.attendee_name}` : ""}</span>
          <ExistingCustomerBadge meta={m.metadata} className="mt-1" />
          {m.attendee_email && <span className="block truncate text-xs text-muted-foreground">{m.attendee_email}</span>}
          {m.notes && <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{m.notes}</span>}
          {m.metadata?.booking_notes && <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">&ldquo;{m.metadata.booking_notes}&rdquo;</span>}
        </span>
      ),
    },
    { key: "status", header: "Status", mobileAction: true, accessor: (m) => m.status, render: (m) => <StatusBadge status={m.status} /> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      exportable: false,
      render: (m) => (
        <span className="inline-flex flex-wrap items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
          {/* Join only while the meeting is on; a cancelled event's link is dead in Google too. */}
          {m.status === "scheduled" && m.meeting_url && <a href={m.meeting_url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground"><Video className="h-4 w-4" /> Join</a>}
          {m.status !== "cancelled" && m.google_event_link && <a href={m.google_event_link} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-sm hover:bg-muted"><ExternalLink className="h-4 w-4" /> Calendar</a>}
          {m.status === "scheduled" && isPast(m) && (
            <>
              <Button size="sm" variant="outline" onClick={() => save.mutate({ id: m.id, data: { status: "completed" } })}><Check /> Held</Button>
              <Button size="sm" variant="outline" onClick={() => save.mutate({ id: m.id, data: { status: "no_show" } })}><UserX /> No-show</Button>
            </>
          )}
          {m.status === "scheduled" && (
            <Button size="sm" variant="outline" onClick={() => setMoving(m)}><CalendarClock /> Reschedule</Button>
          )}
          {m.status === "scheduled" && !isPast(m) && (
            <Button size="sm" variant="ghost" onClick={() => setConfirm({ kind: "cancel", m })}><X /> Cancel</Button>
          )}
          {m.status === "cancelled" && !isPast(m) && (
            <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate({ id: m.id, data: { status: "scheduled" } })}><RotateCcw /> Restore</Button>
          )}
          {!locked && (
            <Button size="sm" variant="ghost" aria-label="Delete meeting" title="Delete meeting" onClick={() => setConfirm({ kind: "delete", m })}><Trash2 /></Button>
          )}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<CalendarDays />}
        title="Meetings"
        description={list.isLoading ? "Calls booked from your page, your chat and by you." : `${total.toLocaleString()} ${hasFilters ? "matching" : view === "all" ? "in total" : view}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setBlocking(true)}><CalendarOff /> Block time</Button>
            <Button onClick={() => setBooking(true)}><Plus /> Book a meeting</Button>
          </div>
        }
      />
      <div className="space-y-3">
        <CapsuleTabs
          label="Which meetings"
          value={view}
          onChange={(v) => { setView(v); setSort(null); setPage(1); }}
          options={[{ value: "upcoming", label: "Upcoming" }, { value: "past", label: "Past" }, { value: "all", label: "All" }]}
        />
        <ListFilterBar active={hasFilters} onClear={reset}>
          <ListSearchInput search={search} label="Search meetings" placeholder="Search guest name or email" />
          <ListSelectFilter options={MEETING_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} value={status} onChange={set(setStatus)} placeholder="Any status" />
          <ListSelectFilter options={MEETING_TYPES.map((t) => ({ value: t, label: humanize(t) }))} value={meetingType} onChange={set(setMeetingType)} placeholder="Any type" />
          <ListSelectFilter options={[{ value: "existing", label: "Existing customers" }, { value: "new", label: "New leads" }]} value={booker} onChange={set(setBooker)} placeholder="Anyone" />
          <ListDateRange from={from} to={to} onFrom={set(setFrom)} onTo={set(setTo)} />
        </ListFilterBar>
      </div>

      <ListTable<Meeting>
        columns={columns}
        rows={rows}
        rowKey={(m) => m.id}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => void list.refetch()}
        storageKey="mf-meetings-columns"
        sort={sort}
        onSortChange={(s) => { setSort(s); setPage(1); }}
        paging={{ page, limit: list.data?.limit || LIST_PAGE_SIZE, total, onPage: setPage }}
        emptyState={
          hasFilters ? (
            <EmptyState icon={<CalendarDays />} title="No meetings match these filters" description="Change or clear the filters." action={<Button variant="outline" onClick={reset}>Clear filters</Button>} />
          ) : (
            <EmptyState
              icon={<CalendarDays />}
              title={view === "upcoming" ? "Nothing booked yet" : view === "past" ? "No past meetings" : "No meetings yet"}
              description="Visitors book from your public page once Google Calendar is connected in Settings, Connected accounts."
            />
          )
        }
      />

      <TimeBlocks onAdd={() => setBlocking(true)} />

      {booking && <BookDialog open onOpenChange={setBooking} />}
      {blocking && <BlockTimeDialog open onOpenChange={setBlocking} />}
      {moving && <RescheduleDialog meeting={moving} onClose={() => setMoving(null)} />}
      {confirm && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirm(null)}
          title={confirm.kind === "cancel" ? "Cancel this meeting?" : "Delete this meeting?"}
          description={
            confirm.kind === "cancel"
              ? `The event is cancelled in Google Calendar and ${who(confirm.m)} gets a cancellation email. You can restore it later.`
              : confirm.m.status === "scheduled" && !isPast(confirm.m)
                ? `The meeting and its Google Calendar event are removed for good, and ${who(confirm.m)} gets a cancellation email. This cannot be undone.`
                : "The meeting and its Google Calendar event are removed for good. This cannot be undone."
          }
          confirmLabel={confirm.kind === "cancel" ? "Cancel meeting" : "Delete meeting"}
          pending={save.isPending || del.isPending}
          onConfirm={() => {
            const { kind, m } = confirm;
            const done = { onSettled: () => setConfirm(null) };
            if (kind === "cancel") save.mutate({ id: m.id, data: { status: "cancelled" } }, done);
            else del.mutate(m.id, done);
          }}
        />
      )}
    </div>
  );
}
