"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Compass, Handshake, ImageIcon, Plus, Repeat, Upload } from "lucide-react";
import type { DataTableColumn } from "@bengo-hub/shared-ui-lib/data-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDebouncedSearch } from "@bengo-hub/shared-ui-lib/search";
import {
  CapsuleTabs,
  EmptyState,
  ErrorState,
  ListDateRange,
  ListFilterBar,
  ListSearchInput,
  ListSelectFilter,
  ListTable,
  PageHeader,
  ToneBadge,
} from "@/components/ui-kit";
import { NewAdForm } from "@/components/studio/new-ad-form";
import { UploadVideoForm } from "@/components/studio/upload-video-form";
import { RequestVideoDialog, ShareApprovals, SharedByYou, SharedWithYou } from "@/components/studio/video-shares";
import { useBriefs } from "@/hooks/use-creative";
import { useIsAdmin, useIsRestricted } from "@/hooks/use-access";
import { apiErrorMessage } from "@/lib/api/errors";
import { OBJECTIVES, type CreativeBrief } from "@/lib/api/creative";

const PAGE = 20;

/** The Studio's lists: the business's own ads (all, current, archived), then videos shared with it and its own shares. */
type StudioTab = "all" | "active" | "archived" | "shared" | "given";
const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "sw", label: "Swahili" },
  { value: "mix", label: "English + Swahili" },
];
const SOURCES = [
  { value: "promotion", label: "Promotion" },
  { value: "catalogue", label: "Catalogue" },
  { value: "typed", label: "Typed in" },
];
const dateFmt = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium" });

export default function StudioPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const router = useRouter();
  // A share email links here with ?shares=shared (shared with you) or ?shares=requests (yours).
  const search = useSearchParams();
  const fromLink = search.get("shares");
  const [status, setStatus] = useState<StudioTab>(fromLink === "shared" ? "shared" : fromLink === "requests" ? "given" : "active");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const sharing = status === "shared" || status === "given";
  // Filters run on the server (marketflow-api creative.BriefFilter); a change goes back to page 1.
  const [objective, setObjective] = useState("");
  const [language, setLanguage] = useState("");
  const [source, setSource] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const searchBox = useDebouncedSearch({ onTermChange: () => setPage(1) });
  const set = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setPage(1);
  };
  const hasFilters = !!(searchBox.term || objective || language || source || from || to);
  const clearFilters = () => {
    searchBox.clear();
    setObjective("");
    setLanguage("");
    setSource("");
    setFrom("");
    setTo("");
    setPage(1);
  };
  const list = useBriefs(
    {
      status: sharing ? "active" : status,
      page,
      limit: PAGE,
      q: searchBox.term,
      objective,
      language,
      source: source as "" | "promotion" | "catalogue" | "typed",
      from,
      to,
    },
    !sharing,
  );
  const restricted = useIsRestricted();
  // Asking another business for a video is an admin's (owner 2026-12-01); the API checks it too.
  const admin = useIsAdmin();

  const columns: DataTableColumn<CreativeBrief>[] = [
    {
      key: "title",
      header: "Ad",
      primary: true,
      accessor: (b) => b.title,
      render: (b) => (
        <Link href={`/${orgSlug}/studio/${b.id}`} className="block min-w-0 hover:text-primary">
          <span className="font-medium">{b.title}</span>
          {b.offering?.name && b.offering.name !== b.title && <span className="block truncate text-xs text-muted-foreground">{b.offering.name}</span>}
        </Link>
      ),
    },
    {
      key: "objective",
      header: "Goal",
      accessor: (b) => OBJECTIVES.find((o) => o.value === b.objective)?.label ?? b.objective,
      render: (b) => <ToneBadge>{OBJECTIVES.find((o) => o.value === b.objective)?.label ?? b.objective}</ToneBadge>,
    },
    { key: "language", header: "Language", hideBelow: "md", accessor: (b) => (b.language === "sw" ? "Swahili" : b.language === "mix" ? "English + Swahili" : "English") },
    {
      key: "offering",
      header: "From",
      hideBelow: "lg",
      accessor: (b) => (b.offering?.type === "PROMOTION" ? "Promotion" : b.offering?.source_id ? "Catalogue" : "Typed in"),
      render: (b) =>
        b.offering?.type === "PROMOTION" ? <ToneBadge tone="warning">Promotion</ToneBadge> : <span className="text-muted-foreground">{b.offering?.source_id ? "Catalogue" : "Typed in"}</span>,
    },
    // On the All tab an archived ad says so; the other tabs hold one status each.
    ...(status === "all"
      ? [
          {
            key: "status",
            header: "Status",
            accessor: (b: CreativeBrief) => (b.status === "archived" ? "Archived" : "Current"),
            render: (b: CreativeBrief) => <ToneBadge tone={b.status === "archived" ? "neutral" : "success"}>{b.status === "archived" ? "Archived" : "Current"}</ToneBadge>,
          } satisfies DataTableColumn<CreativeBrief>,
        ]
      : []),
    { key: "updated_at", header: "Updated", hideBelow: "md", accessor: (b) => b.updated_at, render: (b) => <span className="text-muted-foreground tabular">{dateFmt.format(new Date(b.updated_at))}</span> },
    {
      key: "open",
      header: <span className="sr-only">Open</span>,
      mobileAction: true,
      exportable: false,
      render: (b) => (
        <Button variant="ghost" size="sm" onClick={() => router.push(`/${orgSlug}/studio/${b.id}`)}>
          Open
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<ImageIcon />}
        title="Studio"
        description="Make posters for your products and promotions, review them, and keep the ones you approve."
        actions={
          // The app reviewer opens existing ads only: no research, autopilot, calendar or new ads.
          restricted ? undefined : (
            <>
              <Link href={`/${orgSlug}/studio/research`} className={buttonVariants({ variant: "outline" })}>
                <Compass /> Research
              </Link>
              <Link href={`/${orgSlug}/studio/autopilot`} className={buttonVariants({ variant: "outline" })}>
                <Repeat /> Autopilot
              </Link>
              <Link href={`/${orgSlug}/studio/calendar`} className={buttonVariants({ variant: "outline" })}>
                <CalendarDays /> Calendar
              </Link>
              <Button variant="outline" onClick={() => setUploading(true)}>
                <Upload /> Upload a video or poster
              </Button>
              {admin && (
                <Button variant="outline" onClick={() => setRequesting(true)}>
                  <Handshake /> Request a video from another business
                </Button>
              )}
              <Button onClick={() => setCreating(true)}>
                <Plus /> Create video or poster
              </Button>
            </>
          )
        }
      />

      <CapsuleTabs
        label="Show ads"
        value={status}
        onChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        options={[
          { value: "all", label: "All" },
          { value: "active", label: "Current" },
          { value: "archived", label: "Archived" },
          { value: "shared", label: "Shared with you" },
          // The reviewer only posts what is shared with the business; its own shares are the admins'.
          ...(restricted ? [] : [{ value: "given" as const, label: "Shared" }]),
        ]}
      />

      {/* Requests and offers to answer, from either side, come first. */}
      {!restricted && <ShareApprovals />}

      {status === "shared" && <SharedWithYou onRequest={admin ? () => setRequesting(true) : undefined} />}
      {status === "given" && <SharedByYou />}

      {!sharing && (
        <ListFilterBar active={hasFilters} onClear={clearFilters}>
          <ListSearchInput search={searchBox} label="Search ads" placeholder="Search ads or products" />
          <ListSelectFilter options={OBJECTIVES.map((o) => ({ value: o.value, label: o.label }))} value={objective} onChange={set(setObjective)} placeholder="Any goal" />
          <ListSelectFilter options={LANGUAGES} value={language} onChange={set(setLanguage)} placeholder="Any language" />
          <ListSelectFilter options={SOURCES} value={source} onChange={set(setSource)} placeholder="Any source" />
          <ListDateRange from={from} to={to} onFrom={set(setFrom)} onTo={set(setTo)} fromLabel="Updated from" toLabel="Updated to" />
        </ListFilterBar>
      )}

      {!sharing && list.isError && <ErrorState message={apiErrorMessage(list.error, "Could not load your ads.")} onRetry={() => void list.refetch()} />}
      {!sharing && <ListTable<CreativeBrief>
        columns={columns}
        rows={list.data?.data ?? []}
        rowKey={(b) => b.id}
        loading={list.isLoading}
        storageKey="mf-studio-columns"
        paging={{ page, limit: list.data?.limit || PAGE, total: list.data?.total ?? 0, onPage: setPage }}
        emptyState={
          hasFilters ? (
            <EmptyState icon={<ImageIcon />} title="No ads match these filters" description="Clear the filters to see every ad." />
          ) : status !== "archived" ? (
            <EmptyState
              icon={<ImageIcon />}
              title="No ads yet"
              description="Pick a product, service or promotion and Studio makes a poster you can post on WhatsApp, Facebook or Instagram."
              action={restricted ? undefined : <Button onClick={() => setCreating(true)}><Plus /> Create video or poster</Button>}
            />
          ) : (
            <EmptyState icon={<ImageIcon />} title="Nothing archived" description="Ads you archive show here, with their approved posters." />
          )
        }
      />}

      {requesting && <RequestVideoDialog open={requesting} onOpenChange={setRequesting} />}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a video or poster</DialogTitle>
          </DialogHeader>
          {creating && <NewAdForm onDone={(id) => (id ? router.push(`/${orgSlug}/studio/${id}`) : setCreating(false))} />}
        </DialogContent>
      </Dialog>

      <Dialog open={uploading} onOpenChange={(o) => setUploading(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload a video or poster</DialogTitle>
          </DialogHeader>
          {uploading && <UploadVideoForm onDone={(id) => (id ? router.push(`/${orgSlug}/studio/${id}`) : setUploading(false))} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
