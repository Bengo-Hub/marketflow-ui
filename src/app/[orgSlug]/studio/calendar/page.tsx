"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarClock, CalendarDays, ExternalLink, MessageSquare, MoreHorizontal, Pencil, RotateCcw, Timer, Trash2, X } from "lucide-react";
import type { DataTableColumn } from "@bengo-hub/shared-ui-lib/data-table";
import { useDebouncedSearch } from "@bengo-hub/shared-ui-lib/search";
import { DeleteFromPlatform } from "@/components/studio/delete-from-platform";
import { FinishInTikTok } from "@/components/studio/finish-in-tiktok";
import { PlatformTag } from "@/components/studio/destination-avatar";
import { PostingPlanCard } from "@/components/studio/posting-plan-card";
import { toLocalInput } from "@/components/studio/publish-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  CapsuleTabs,
  ConfirmDialog,
  EmptyState,
  CaptionField,
  Field,
  ListFilterBar,
  ListSearchInput,
  ListSelectFilter,
  ListTable,
  PageHeader,
  ToneBadge,
  type Tone,
} from "@/components/ui-kit";
import { useMyAccess } from "@/hooks/use-access";
import {
  useBestTimes,
  useCancelPost,
  useDeletePostRecord,
  useDeletePostRecords,
  useMovePost,
  useNotForKids,
  usePublishAccounts,
  usePublishJobsTable,
  useRetryPost,
  useUpdatePost,
} from "@/hooks/use-publishing";
import { isRestricted } from "@/lib/access/role-access";
import { apiErrorMessage } from "@/lib/api/errors";
import { PLATFORM_LABEL, jobStatusLabel, windowLabel, type JobStatus, type Platform, type PublishJob } from "@/lib/api/publishing";
import {
  RANGE_OPTIONS,
  STATUS_CHIPS,
  canDeleteRecord,
  chipCount,
  deleteRecordText,
  jobActions,
  rangeWindow,
  totalCount,
  type CalendarRange,
} from "@/lib/studio/calendar-table";
import { cn } from "@/lib/utils";

const bestTimeFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("en-KE", { weekday: "short", day: "numeric", month: "short" });
const longDayFmt = new Intl.DateTimeFormat("en-KE", { weekday: "long", day: "numeric", month: "long" });
const timeFmt = new Intl.DateTimeFormat("en-KE", { timeStyle: "short" });
const PAGE_SIZE = 20;
const PLATFORMS: Platform[] = ["facebook", "instagram", "tiktok", "youtube"];

const TONE: Record<JobStatus, Tone> = {
  pending: "info",
  uploading: "warning",
  processing: "warning",
  published: "success",
  failed: "danger",
  cancelled: "neutral",
  deleted_on_platform: "neutral",
};

type View = "posts" | "plan";

export default function PublishingCalendarPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // The tab lives in the URL (?tab=plan), so a link can open the posting plan directly.
  const view: View = params.get("tab") === "plan" ? "plan" : "posts";
  const setView = (v: View) => router.replace(v === "plan" ? `${pathname}?tab=plan` : pathname, { scroll: false });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<CalendarDays />}
        title="Posting calendar"
        description="Every video going to your pages and channels, how each post went, and when you post best."
        actions={
          <Link href={`/${orgSlug}/studio`} className={buttonVariants({ variant: "outline" })}>
            Back to Studio
          </Link>
        }
      />

      <CapsuleTabs
        label="Calendar sections"
        value={view}
        onChange={setView}
        options={[
          { value: "posts" as const, label: "Posts" },
          { value: "plan" as const, label: "Posting plan" },
        ]}
      />

      {view === "posts" ? <PostsTable /> : <PostingPlanCard />}
    </div>
  );
}

function PostsTable() {
  const [range, setRange] = useState<CalendarRange>("upcoming");
  const [status, setStatus] = useState("");
  const [platform, setPlatform] = useState("");
  const [account, setAccount] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const search = useDebouncedSearch({ onTermChange: () => setPage(1) });
  const restricted = isRestricted(useMyAccess().data);
  const accounts = usePublishAccounts();
  const bulkDelete = useDeletePostRecords();

  // The window is fixed per range choice, so the query key stays stable between renders.
  const win = useMemo(() => rangeWindow(range), [range]);
  const jobs = usePublishJobsTable({
    ...win,
    page,
    limit: PAGE_SIZE,
    q: search.term,
    status,
    platform,
    account_id: account,
  });
  const rows = jobs.data?.data ?? [];
  const counts = jobs.data?.counts;
  const accountsById = useMemo(() => new Map((accounts.data ?? []).map((a) => [a.id, a])), [accounts.data]);
  const accountOptions = (accounts.data ?? [])
    .filter((a) => !platform || a.platform === platform)
    .map((a) => ({ value: a.id, label: `${a.display_name} (${PLATFORM_LABEL[a.platform]})` }));

  const reset = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
    setSelected(new Set());
  };
  const hasFilters = !!(search.term || status || platform || account);
  const clear = () => {
    search.clear();
    setStatus("");
    setPlatform("");
    setAccount("");
    setPage(1);
    setSelected(new Set());
  };
  const selectedRows = rows.filter((r) => selected.has(r.id));

  const columns: DataTableColumn<PublishJob>[] = [
    {
      key: "planned_at",
      header: range === "upcoming" ? "Goes out" : "Posted for",
      primary: true,
      accessor: (j) => j.planned_at,
      render: (j) => (
        <span className="whitespace-nowrap">
          <span className="block font-medium text-foreground">{dayFmt.format(new Date(j.planned_at))}</span>
          <span className="text-xs text-muted-foreground tabular">{timeFmt.format(new Date(j.planned_at))}</span>
        </span>
      ),
    },
    {
      key: "destination",
      header: "Where",
      accessor: (j) => `${PLATFORM_LABEL[j.platform]} ${accountsById.get(j.connected_account_id)?.display_name ?? ""}`,
      render: (j) => (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-sm font-medium">{accountsById.get(j.connected_account_id)?.display_name ?? "Disconnected account"}</span>
          <PlatformTag platform={j.platform} />
        </span>
      ),
    },
    {
      key: "caption",
      header: "Caption",
      accessor: (j) => j.caption,
      cellClassName: "max-w-md",
      render: (j) => (
        <span className="line-clamp-2 text-sm text-muted-foreground" title={j.caption}>
          {j.caption || "No caption"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      mobileAction: true,
      accessor: jobStatusLabel,
      render: (j) => <ToneBadge tone={TONE[j.status]}>{jobStatusLabel(j)}</ToneBadge>,
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      exportable: false,
      render: (j) => <JobActions job={j} restricted={restricted} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <CapsuleTabs label="Which posts to show" value={range} onChange={reset(setRange)} options={RANGE_OPTIONS} />
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {jobs.isLoading ? "Loading..." : `${(jobs.data?.total ?? 0).toLocaleString()} ${hasFilters ? "matching" : "posts"}`}
        </p>
      </div>

      {/* Status summary: each chip filters the table; counts follow the other filters. */}
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
        <StatusChip active={!status} label="All" count={totalCount(counts)} onClick={() => reset(setStatus)("")} />
        {STATUS_CHIPS.map((c) => {
          const n = chipCount(counts, c.statuses);
          if (n === 0 && status !== c.value) return null;
          return <StatusChip key={c.value} active={status === c.value} label={c.label} count={n} tone={TONE[c.statuses[0]]} onClick={() => reset(setStatus)(status === c.value ? "" : c.value)} />;
        })}
      </div>

      <ListFilterBar active={hasFilters} onClear={clear}>
        <ListSearchInput search={search} label="Search captions" placeholder="Search captions" />
        <ListSelectFilter
          options={PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABEL[p] }))}
          value={platform}
          onChange={(v) => {
            reset(setPlatform)(v);
            setAccount("");
          }}
          placeholder="Any platform"
        />
        <ListSelectFilter options={accountOptions} value={account} onChange={reset(setAccount)} placeholder="Any account" />
      </ListFilterBar>

      <ListTable<PublishJob>
        columns={columns}
        rows={rows}
        rowKey={(j) => j.id}
        loading={jobs.isLoading}
        error={jobs.isError}
        onRetry={() => void jobs.refetch()}
        storageKey="mf-calendar-columns"
        selectable={!restricted}
        selected={selected}
        onSelectedChange={setSelected}
        isRowSelectable={canDeleteRecord}
        bulkActions={[
          { key: "delete", label: "Delete", icon: <Trash2 className="h-4 w-4" />, variant: "destructive", onClick: () => setBulkConfirm(true) },
        ]}
        renderExpanded={(j) => <JobDetails job={j} />}
        emptyState={
          <EmptyState
            icon={<CalendarDays />}
            title={hasFilters ? "No posts match these filters" : range === "upcoming" ? "Nothing scheduled" : "Nothing posted in this period"}
            description={hasFilters ? "Clear the filters to see every post." : "Approve a video in the Studio, then press Post to send it to your pages."}
          />
        }
        paging={{
          page,
          limit: PAGE_SIZE,
          total: jobs.data?.total ?? 0,
          onPage: (p) => {
            setPage(p);
            setSelected(new Set());
          },
        }}
      />

      <ConfirmDialog
        open={bulkConfirm}
        onOpenChange={setBulkConfirm}
        title={`Delete ${selectedRows.length} post${selectedRows.length === 1 ? "" : "s"}?`}
        description={deleteRecordText(selectedRows.length, selectedRows.some((r) => r.status === "published"), selectedRows.some((r) => r.status === "published" && r.platform === "tiktok"))}
        confirmLabel="Delete for good"
        pending={bulkDelete.isPending}
        onConfirm={() =>
          bulkDelete.mutate(
            selectedRows.map((r) => r.id),
            {
              onSuccess: () => {
                setBulkConfirm(false);
                setSelected(new Set());
              },
            },
          )
        }
      />
    </div>
  );
}

function StatusChip({ active, label, count, tone, onClick }: { active: boolean; label: string; count: number; tone?: Tone; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-200",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        active ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-card text-foreground hover:bg-muted",
      )}
    >
      {tone && !active && <ToneDot tone={tone} />}
      {label}
      <span className={cn("rounded-full px-2 py-0.5 text-xs tabular", active ? "bg-primary-foreground/20" : "bg-muted text-muted-foreground")}>{count}</span>
    </button>
  );
}

const DOT: Record<Tone, string> = {
  info: "bg-sky-500",
  warning: "bg-amber-500",
  success: "bg-emerald-500",
  danger: "bg-red-500",
  neutral: "bg-slate-400",
  primary: "bg-primary",
};

function ToneDot({ tone }: { tone: Tone }) {
  return <span aria-hidden className={cn("h-2 w-2 rounded-full", DOT[tone])} />;
}

/** The expanded row: the whole caption, what went wrong, or when it was deleted. */
function JobDetails({ job: j }: { job: PublishJob }) {
  return (
    <div className="space-y-3 p-2 text-sm">
      {j.waiting_in_tiktok && <FinishInTikTok caption={j.caption} />}
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Caption</p>
        <p className="mt-1 whitespace-pre-wrap break-words">{j.caption || "No caption"}</p>
      </div>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-3">
        <Detail label="Planned for" value={`${longDayFmt.format(new Date(j.planned_at))}, ${timeFmt.format(new Date(j.planned_at))}`} />
        {j.published_at && <Detail label="Posted at" value={`${longDayFmt.format(new Date(j.published_at))}, ${timeFmt.format(new Date(j.published_at))}`} />}
        {j.attempts > 0 && <Detail label="Attempts" value={String(j.attempts)} />}
        {j.made_for_kids !== undefined && <Detail label="YouTube audience" value={j.made_for_kids ? "Made for kids (comments and notifications off)" : "Not made for kids"} />}
        {j.deleted_at && <Detail label={`Deleted from ${PLATFORM_LABEL[j.platform]}`} value={`${longDayFmt.format(new Date(j.deleted_at))}, ${timeFmt.format(new Date(j.deleted_at))}`} />}
      </dl>
      {j.status === "failed" && j.error && (
        <p role="status" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive">
          {j.error}
        </p>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

/** The row's actions: View and Delete from platform stay visible, the rest sit in the menu. */
function JobActions({ job: j, restricted }: { job: PublishJob; restricted: boolean }) {
  const cancel = useCancelPost();
  const retry = useRetryPost();
  const remove = useDeletePostRecord();
  const notForKids = useNotForKids();
  const [openedAt] = useState(() => Date.now());
  const [dialog, setDialog] = useState<"cancel" | "move" | "edit" | "delete" | null>(null);
  // The app reviewer opens the calendar only to delete a post from the platform (owner
  // 2026-11-14); the API refuses it the rest, so the menu stays hidden for it.
  const can = jobActions(j, openedAt);
  // YouTube turns comments and notifications off on a video made for kids (the Nov 30 posts).
  const kidsFix = j.platform === "youtube" && j.status === "published" && j.made_for_kids !== false;
  const menu = !restricted && (can.edit || can.move || can.retry || can.cancel || can.remove || kidsFix);

  return (
    <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      {j.status === "published" && j.permalink && (
        <a href={j.permalink} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ExternalLink /> View
        </a>
      )}
      <DeleteFromPlatform job={j} />
      {menu && (
        <DropdownMenu>
          <DropdownMenuTrigger className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "h-11 w-11")} aria-label="More actions">
            <MoreHorizontal className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {can.edit && (
              <DropdownMenuItem onClick={() => setDialog("edit")}>
                <Pencil className="mr-2 h-4 w-4" /> Edit caption
              </DropdownMenuItem>
            )}
            {can.move && (
              <DropdownMenuItem onClick={() => setDialog("move")}>
                <CalendarClock className="mr-2 h-4 w-4" /> Move
              </DropdownMenuItem>
            )}
            {can.retry && (
              <DropdownMenuItem disabled={retry.isPending} onClick={() => retry.mutate(j.id)}>
                <RotateCcw className="mr-2 h-4 w-4" /> Try again
              </DropdownMenuItem>
            )}
            {kidsFix && (
              <DropdownMenuItem disabled={notForKids.isPending} onClick={() => notForKids.mutate(j.id)}>
                <MessageSquare className="mr-2 h-4 w-4" /> Not made for kids (turn comments on)
              </DropdownMenuItem>
            )}
            {can.cancel && (
              <DropdownMenuItem onClick={() => setDialog("cancel")}>
                <X className="mr-2 h-4 w-4" /> {j.waiting_in_tiktok ? "Stop waiting" : "Cancel post"}
              </DropdownMenuItem>
            )}
            {can.remove && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive" onClick={() => setDialog("delete")}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete for good
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <ConfirmDialog
        open={dialog === "cancel"}
        onOpenChange={(o) => setDialog(o ? "cancel" : null)}
        title={j.waiting_in_tiktok ? "Stop waiting for this post?" : "Cancel this post?"}
        description={
          j.waiting_in_tiktok
            ? "MarketFlow stops waiting for it. The video stays in the Inbox of your TikTok app until you remove it there."
            : "It will not be posted. You can post the video again from the Studio."
        }
        confirmLabel={j.waiting_in_tiktok ? "Stop waiting" : "Cancel post"}
        pending={cancel.isPending}
        onConfirm={() => cancel.mutate(j.id, { onSuccess: () => setDialog(null) })}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(o) => setDialog(o ? "delete" : null)}
        title="Delete this post for good?"
        description={deleteRecordText(1, j.status === "published", j.status === "published" && j.platform === "tiktok")}
        confirmLabel="Delete for good"
        pending={remove.isPending}
        onConfirm={() => remove.mutate(j.id, { onSuccess: () => setDialog(null) })}
      />
      <Dialog open={dialog === "move"} onOpenChange={(o) => setDialog(o ? "move" : null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Move this post</DialogTitle>
          </DialogHeader>
          {dialog === "move" && <MoveForm job={j} onDone={() => setDialog(null)} />}
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "edit"} onOpenChange={(o) => setDialog(o ? "edit" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit the caption</DialogTitle>
          </DialogHeader>
          {dialog === "edit" && <EditForm job={j} onDone={() => setDialog(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const MAX_CAPTION = 5000;

function EditForm({ job: j, onDone }: { job: PublishJob; onDone: () => void }) {
  const update = useUpdatePost();
  const [caption, setCaption] = useState(j.caption);
  const tooLong = caption.length > MAX_CAPTION;
  return (
    <div className="space-y-4">
      <CaptionField id="edit-caption" label="Caption" hint={`Goes to ${PLATFORM_LABEL[j.platform]} as written.`} maxLength={MAX_CAPTION} minHeight="220px" value={caption} onChange={setCaption} />
      {update.isError && (
        <p role="alert" className="text-sm text-destructive">
          {apiErrorMessage(update.error, "Could not update the post.")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={update.isPending || tooLong || caption.trim() === j.caption.trim()} onClick={() => update.mutate({ id: j.id, caption }, { onSuccess: onDone })}>
          {update.isPending ? "Saving..." : "Save caption"}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function MoveForm({ job: j, onDone }: { job: PublishJob; onDone: () => void }) {
  const move = useMovePost();
  const plan = useBestTimes();
  const [when, setWhen] = useState(() => toLocalInput(new Date(j.planned_at)));
  const [openedAt] = useState(() => Date.now());
  const picked = new Date(when).getTime();
  const info = plan.data?.platforms[j.platform];
  return (
    <div className="space-y-4">
      <Field label="New date and time" htmlFor="move-when">
        <Input id="move-when" type="datetime-local" value={when} min={toLocalInput(new Date(openedAt))} onChange={(e) => setWhen(e.target.value)} />
      </Field>
      {info && (
        <div className="space-y-1 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
          <p>
            <span className="font-medium text-foreground">{PLATFORM_LABEL[j.platform]}</span> best times: {info.windows.map(windowLabel).join("; ")}
            {plan.data ? ` (${plan.data.timezone})` : ""}.
          </p>
          <button type="button" className="inline-flex min-h-11 items-center gap-1 text-primary hover:underline" onClick={() => setWhen(toLocalInput(new Date(info.next_best_time)))}>
            <Timer className="h-3.5 w-3.5" /> Use the next best time, {bestTimeFmt.format(new Date(info.next_best_time))}
          </button>
        </div>
      )}
      {move.isError && (
        <p role="alert" className="text-sm text-destructive">
          {apiErrorMessage(move.error, "Could not move the post.")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={move.isPending || !(picked > openedAt)}
          onClick={() => move.mutate({ id: j.id, scheduledAt: new Date(when).toISOString() }, { onSuccess: onDone })}
        >
          {move.isPending ? "Moving..." : "Move post"}
        </Button>
        {info && (
          <Button
            variant="outline"
            disabled={move.isPending}
            onClick={() =>
              move.mutate(
                { id: j.id, scheduledAt: new Date(picked > openedAt ? when : Date.now()).toISOString(), bestTime: true },
                { onSuccess: onDone },
              )
            }
          >
            Move to the best time after this
          </Button>
        )}
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
