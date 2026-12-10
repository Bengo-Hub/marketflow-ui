"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Check, Eye, EyeOff, Inbox, Mail, MessageCircle, Reply, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { DataTableColumn } from "@bengo-hub/shared-ui-lib/data-table";
import {
  CapsuleTabs,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  ListDateRange,
  ListFilterBar,
  ListSelectFilter,
  ListTable,
  PageHeader,
  ToneBadge,
  type Tone,
} from "@/components/ui-kit";
import { AdminOnly } from "@/components/layout/admin-only";
import { AutoReplySettings } from "@/components/inbox/auto-reply-settings";
import { useInboxPage, useInboxDelete, useInboxHandled, useInboxHide, useInboxPrivateReply, useInboxPromote, useInboxReply } from "@/hooks/use-inbox";
import { useIsRestricted, useMyAccess } from "@/hooks/use-access";
import { canModerate } from "@/lib/inbox/moderation";
import { apiErrorMessage } from "@/lib/api/errors";
import { INTENT_LABEL, MAX_REPLY, type InboxFilter, type InboxItem } from "@/lib/api/inbox";

type Tab = "inbox" | "auto";

const when = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short" });

/** Who sent a threaded reply. */
const REPLY_BY: Record<string, string> = { person: "Your team", vera: "Vera (assistant)", auto_reply: "Automatic reply" };

function tone(it: InboxItem): Tone {
  if (it.intent_status === "flagged") return "danger";
  if (it.intent?.startsWith("buyer_")) return "success";
  if (it.intent === "complaint") return "warning";
  return "neutral";
}

const INTENT_OPTIONS = [
  { value: "buyer", label: "Every buyer question" },
  ...Object.entries(INTENT_LABEL).map(([value, label]) => ({ value, label })),
];
const CHANNEL_OPTIONS = [
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
];
const KIND_OPTIONS = [
  { value: "comment", label: "Comments" },
  { value: "dm", label: "Messages" },
];
const HANDLED_OPTIONS = [
  { value: "false", label: "Not handled" },
  { value: "true", label: "Handled" },
];

interface Filters {
  intent: string;
  platform: string;
  kind: string;
  handled: string;
  from: string;
  to: string;
}
// Opens with no filters, so every comment and message shows (owner, 2026-12-08); the owner narrows it.
const EMPTY: Filters = { intent: "", platform: "", kind: "", handled: "", from: "", to: "" };

export default function InboxPage() {
  const [tab, setTab] = useState<Tab>("inbox");
  // The app reviewer reads and replies: no automatic-reply settings.
  // Members see the settings read-only (AdminOnly), as before.
  const restricted = useIsRestricted();
  const showAuto = !restricted;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Inbox />}
        title="Inbox"
        description="Comments and messages on your Facebook Page and Instagram. People asking to buy are marked so you can answer them first."
      />
      {showAuto && (
        <CapsuleTabs
          label="Inbox sections"
          value={tab}
          onChange={setTab}
          options={[
            { value: "inbox" as const, label: "Inbox" },
            { value: "auto" as const, label: "Automatic replies" },
          ]}
        />
      )}
      {showAuto && tab === "auto" ? (
        <AdminOnly notice>
          <AutoReplySettings />
        </AdminOnly>
      ) : (
        <InboxTable />
      )}
    </div>
  );
}

function InboxTable() {
  const [f, setF] = useState<Filters>(EMPTY);
  // Keyset paging: cursors[i] opens page i + 1 (page 1 has none).
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [page, setPage] = useState(1);
  const set = (patch: Partial<Filters>) => {
    setF((cur) => ({ ...cur, ...patch }));
    setCursors([undefined]);
    setPage(1);
  };
  const filter = useMemo<InboxFilter>(
    () => ({
      intent: f.intent || undefined,
      platform: (f.platform || undefined) as InboxFilter["platform"],
      kind: (f.kind || undefined) as InboxFilter["kind"],
      handled: f.handled === "" ? undefined : f.handled === "true",
      from: f.from || undefined,
      to: f.to || undefined,
    }),
    [f],
  );
  const inbox = useInboxPage(filter, cursors[page - 1]);
  const rows = inbox.data?.data ?? [];
  const known = inbox.data?.has_more ? page + 1 : page;
  const goTo = (p: number) => {
    if (p > page && !inbox.data?.next_cursor) return;
    if (p > page && inbox.data?.next_cursor) {
      const next = inbox.data.next_cursor;
      setCursors((c) => {
        const copy = c.slice(0, page);
        copy[page] = next;
        return copy;
      });
    }
    // Forward goes one page at a time: only the next page's cursor is known.
    if (p > page) setPage(page + 1);
    else if (p >= 1) setPage(p);
  };
  const active = JSON.stringify(f) !== JSON.stringify(EMPTY);

  const columns: DataTableColumn<InboxItem>[] = [
    {
      key: "sender",
      header: "From",
      primary: true,
      accessor: (it) => it.sender_name || "Someone",
      render: (it) => <span className="font-medium">{it.sender_name || "Someone"}</span>,
    },
    {
      key: "text",
      header: "Message",
      accessor: (it) => it.text,
      render: (it) => <span className="line-clamp-2 max-w-md text-sm">{it.text}</span>,
    },
    {
      key: "channel",
      header: "Channel",
      hideBelow: "md",
      accessor: (it) => `${it.platform === "instagram" ? "Instagram" : "Facebook"} ${it.kind === "dm" ? "message" : "comment"}`,
    },
    {
      key: "intent",
      header: "Intent",
      accessor: (it) => (it.intent ? (INTENT_LABEL[it.intent] ?? it.intent) : ""),
      render: (it) => (it.intent ? <ToneBadge tone={tone(it)}>{INTENT_LABEL[it.intent] ?? it.intent}</ToneBadge> : null),
    },
    {
      key: "status",
      header: "Status",
      accessor: (it) => (it.deleted_at ? "Deleted" : it.handled_at ? "Handled" : it.replied_at ? "Replied" : "Open"),
      render: (it) => (
        <span className="flex flex-wrap gap-1">
          {it.replied_at && <ToneBadge tone="info">Replied</ToneBadge>}
          {it.handled_at && <ToneBadge tone="neutral">Handled</ToneBadge>}
          {it.hidden && !it.deleted_at && <ToneBadge tone="warning">Hidden</ToneBadge>}
          {it.deleted_at && <ToneBadge tone="danger">Deleted</ToneBadge>}
          {!it.replied_at && !it.handled_at && !it.deleted_at && <ToneBadge tone="primary">Open</ToneBadge>}
        </span>
      ),
    },
    {
      key: "at",
      header: "Arrived",
      accessor: (it) => it.at,
      render: (it) => <span className="tabular text-muted-foreground">{when.format(new Date(it.at))}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <ListFilterBar active={active} onClear={() => set(EMPTY)}>
        <ListSelectFilter options={INTENT_OPTIONS} value={f.intent} onChange={(v) => set({ intent: v })} placeholder="Any intent" />
        <ListSelectFilter options={CHANNEL_OPTIONS} value={f.platform} onChange={(v) => set({ platform: v })} placeholder="Any channel" />
        <ListSelectFilter options={KIND_OPTIONS} value={f.kind} onChange={(v) => set({ kind: v })} placeholder="Comments and messages" />
        <ListSelectFilter options={HANDLED_OPTIONS} value={f.handled} onChange={(v) => set({ handled: v })} placeholder="Handled or not" />
        <ListDateRange from={f.from} to={f.to} onFrom={(v) => set({ from: v })} onTo={(v) => set({ to: v })} />
      </ListFilterBar>
      <ListTable<InboxItem>
        columns={columns}
        rows={rows}
        rowKey={(it) => it.id}
        loading={inbox.isLoading}
        error={inbox.isError}
        onRetry={() => void inbox.refetch()}
        storageKey="mf.inbox.columns"
        exportFileName="inbox"
        renderExpanded={(it) => <Row item={it} />}
        emptyState={
          inbox.isError ? (
            <ErrorState message={apiErrorMessage(inbox.error, "Could not load the inbox.")} onRetry={() => void inbox.refetch()} />
          ) : (
            <EmptyState
              icon={<MessageCircle />}
              title={f.intent === "buyer" && f.handled === "false" ? "No buyers waiting" : "Nothing here"}
              description="New comments and messages show here within a minute of arriving, once your Page and Instagram are connected. Clear the filters to see everything."
            />
          )
        }
        page={page}
        totalPages={Math.max(known, cursors.length)}
        onPageChange={goTo}
      />
    </div>
  );
}

/** The actions under an opened row: reply, private message, add to leads, handled, moderation. */
function Row({ item: it }: { item: InboxItem }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const reply = useInboxReply();
  const handled = useInboxHandled();
  const promote = useInboxPromote();
  // The app reviewer replies only: adding to leads and marking handled are closed to it.
  const restricted = useIsRestricted();
  // Hide, unhide and delete: Facebook and Instagram comments, for members, admins and the reviewer.
  const { data: access } = useMyAccess();
  const moderate = canModerate(it, access);
  const hide = useInboxHide();
  const remove = useInboxDelete();
  const privateReply = useInboxPrivateReply();
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Which reply box is open: a public reply (or a DM answer), or the comment's private message.
  const [mode, setMode] = useState<"public" | "private" | null>(null);
  const [text, setText] = useState("");
  const toggle = (m: "public" | "private") => setMode((cur) => (cur === m ? null : m));
  const sending = mode === "private" ? privateReply : reply;
  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{it.sender_name || "Someone"}</span>
        <span className="text-xs text-muted-foreground">
          {it.platform === "instagram" ? "Instagram" : "Facebook"} {it.kind === "dm" ? "message" : "comment"}, {when.format(new Date(it.at))}
        </span>
        {it.intent && <ToneBadge tone={tone(it)}>{INTENT_LABEL[it.intent] ?? it.intent}</ToneBadge>}
        {it.replied_at && <ToneBadge tone="info">Replied</ToneBadge>}
        {it.handled_at && <ToneBadge tone="neutral">Handled</ToneBadge>}
        {it.hidden && !it.deleted_at && <ToneBadge tone="warning">Hidden</ToneBadge>}
        {it.deleted_at && <ToneBadge tone="danger">Deleted</ToneBadge>}
      </div>
      <p className="whitespace-pre-line text-sm">{it.text}</p>
      {it.replies && it.replies.length > 0 && (
        <ol aria-label="Replies" className="ml-3 space-y-2 border-l-2 border-primary/30 pl-4">
          {it.replies.map((r, i) => (
            <li key={`${r.at}-${i}`} className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{REPLY_BY[r.by] ?? "Your team"}</span>
                {r.private && <ToneBadge tone="neutral">Private message</ToneBadge>}
                <span>{when.format(new Date(r.at))}</span>
              </div>
              <p className="whitespace-pre-line text-sm">{r.text}</p>
            </li>
          ))}
        </ol>
      )}
      {it.intent_status === "flagged" && (
        <p className="text-xs text-destructive">This looks like an attempt to trick an automatic reply. Nothing was sent.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {it.can_reply ? (
          <Button size="sm" variant="outline" onClick={() => toggle("public")}>
            <Reply /> {it.kind === "comment" ? "Reply publicly" : "Reply"}
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">{it.reply_window}</span>
        )}
        {it.can_private_reply ? (
          <Button size="sm" variant="outline" onClick={() => toggle("private")}>
            <Mail /> Message privately
          </Button>
        ) : (
          it.kind === "comment" &&
          it.private_reply_window && <span className="text-xs text-muted-foreground">{it.private_reply_window}</span>
        )}
        {it.lead_id ? (
          <Link href={`/${orgSlug}/leads/${it.lead_id}`} className="text-sm font-medium text-primary hover:underline">
            Open lead
          </Link>
        ) : (
          !restricted && (
            <Button size="sm" variant="ghost" disabled={promote.isPending} onClick={() => promote.mutate(it.id)}>
              <UserPlus /> Add to leads
            </Button>
          )
        )}
        {!it.handled_at && !restricted && (
          <Button size="sm" variant="ghost" disabled={handled.isPending} onClick={() => handled.mutate(it.id)}>
            <Check /> Mark handled
          </Button>
        )}
        {moderate && (
          <>
            <Button size="sm" variant="ghost" disabled={hide.isPending} onClick={() => hide.mutate({ id: it.id, hidden: !it.hidden })}>
              {it.hidden ? <Eye /> : <EyeOff />} {it.hidden ? "Unhide" : "Hide"}
            </Button>
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 /> Delete
            </Button>
          </>
        )}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this comment?"
        description={`It is removed from your ${it.platform === "instagram" ? "Instagram post" : "Facebook post"} for everyone. This cannot be undone; it stays here marked as deleted.`}
        confirmLabel="Delete"
        variant="danger"
        pending={remove.isPending}
        onConfirm={() => remove.mutate(it.id, { onSuccess: () => setConfirmDelete(false) })}
      />
      {mode && (
        <div className="space-y-2">
          {mode === "private" && (
            <p className="text-xs text-muted-foreground">
              Goes to their {it.platform === "instagram" ? "Instagram" : "Messenger"} inbox. You can send one private message per comment; more once they answer.
            </p>
          )}
          <Textarea
            rows={3}
            value={text}
            maxLength={MAX_REPLY}
            aria-label={`${mode === "private" ? "Private message" : "Reply"} to ${it.sender_name || "this person"}`}
            placeholder={mode === "private" ? "Your private message" : it.kind === "dm" ? "Your message" : "Your public reply under the comment"}
            onChange={(e) => setText(e.target.value)}
          />
          <Button
            size="sm"
            disabled={sending.isPending || !text.trim()}
            onClick={() =>
              sending.mutate(
                { id: it.id, text: text.trim() },
                {
                  onSuccess: () => {
                    setText("");
                    setMode(null);
                  },
                },
              )
            }
          >
            {sending.isPending ? "Sending..." : "Send"}
          </Button>
        </div>
      )}
    </div>
  );
}
