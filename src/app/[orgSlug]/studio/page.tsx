"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Compass, Handshake, ImageIcon, Plus, Repeat, Upload } from "lucide-react";
import type { DataTableColumn } from "@bengo-hub/shared-ui-lib/data-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CapsuleTabs, EmptyState, ErrorState, ListTable, PageHeader, ToneBadge } from "@/components/ui-kit";
import { NewAdForm } from "@/components/studio/new-ad-form";
import { UploadVideoForm } from "@/components/studio/upload-video-form";
import { RequestVideoDialog, ShareApprovals, SharedByYou, SharedWithYou } from "@/components/studio/video-shares";
import { useBriefs } from "@/hooks/use-creative";
import { useIsAdmin, useIsRestricted } from "@/hooks/use-access";
import { apiErrorMessage } from "@/lib/api/errors";
import { OBJECTIVES, type CreativeBrief } from "@/lib/api/creative";

const PAGE = 20;

/** The Studio's lists: the business's own ads, then videos shared with it and its own shares. */
type StudioTab = "active" | "archived" | "shared" | "given";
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
  const list = useBriefs(sharing ? "active" : status, page, PAGE);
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
    { key: "language", header: "Language", hideBelow: "md", accessor: (b) => (b.language === "sw" ? "Swahili" : "English") },
    {
      key: "offering",
      header: "From",
      hideBelow: "lg",
      accessor: (b) => (b.offering?.type === "PROMOTION" ? "Promotion" : b.offering?.source ? "Catalogue" : "Typed in"),
      render: (b) =>
        b.offering?.type === "PROMOTION" ? <ToneBadge tone="warning">Promotion</ToneBadge> : <span className="text-muted-foreground">{b.offering?.source_id ? "Catalogue" : "Typed in"}</span>,
    },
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
                <Upload /> Upload a video
              </Button>
              {admin && (
                <Button variant="outline" onClick={() => setRequesting(true)}>
                  <Handshake /> Request a video from another business
                </Button>
              )}
              <Button onClick={() => setCreating(true)}>
                <Plus /> New ad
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

      {!sharing && list.isError && <ErrorState message={apiErrorMessage(list.error, "Could not load your ads.")} onRetry={() => void list.refetch()} />}
      {!sharing && <ListTable<CreativeBrief>
        columns={columns}
        rows={list.data?.data ?? []}
        rowKey={(b) => b.id}
        loading={list.isLoading}
        storageKey="mf-studio-columns"
        paging={{ page, limit: list.data?.limit || PAGE, total: list.data?.total ?? 0, onPage: setPage }}
        emptyState={
          status === "active" ? (
            <EmptyState
              icon={<ImageIcon />}
              title="No ads yet"
              description="Pick a product, service or promotion and Studio makes a poster you can post on WhatsApp, Facebook or Instagram."
              action={restricted ? undefined : <Button onClick={() => setCreating(true)}><Plus /> New ad</Button>}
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
            <DialogTitle>New ad</DialogTitle>
          </DialogHeader>
          {creating && <NewAdForm onDone={(id) => (id ? router.push(`/${orgSlug}/studio/${id}`) : setCreating(false))} />}
        </DialogContent>
      </Dialog>

      <Dialog open={uploading} onOpenChange={(o) => setUploading(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload a video</DialogTitle>
          </DialogHeader>
          {uploading && <UploadVideoForm onDone={(id) => (id ? router.push(`/${orgSlug}/studio/${id}`) : setUploading(false))} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
