"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PenLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { GlassPanel } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { type BioLength, type Bios, presenceApi } from "@/lib/api/presence";

const LENGTHS: { key: BioLength; title: string; where: string }[] = [
  { key: "short", title: "Short bio", where: "TikTok bio and the Facebook Page description" },
  { key: "medium", title: "Medium bio", where: "Instagram bio" },
  { key: "long", title: "Long bio", where: "Google Business Profile, YouTube channel and the Facebook Page's additional information" },
];

function BioEditor({ length, bio, canManage }: { length: (typeof LENGTHS)[number]; bio: Bios[BioLength]; canManage: boolean }) {
  const qc = useQueryClient();
  // The card keys this editor by the stored text, so a new draft or approval starts it afresh.
  const [text, setText] = useState(bio.draft || bio.approved?.text || "");
  const approve = useMutation({
    mutationFn: () => presenceApi.approveBio(length.key, text),
    onSuccess: () => {
      toast.success(`${length.title} approved.`);
      void qc.invalidateQueries({ queryKey: ["presence"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not approve the bio.")),
  });
  const count = [...text].length;
  const unchanged = !!bio.approved && bio.approved.text === text.trim() && !bio.draft;
  return (
    <div className="space-y-2 border-b border-border/60 py-3 last:border-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{length.title}</span>
        <span className="text-xs text-muted-foreground">{length.where}</span>
      </div>
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={length.key === "long" ? 6 : 2} disabled={!canManage} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className={count > bio.limit ? "font-semibold text-destructive" : undefined}>
          {count} of {bio.limit} characters
          {bio.approved ? ` · version ${bio.approved.version} approved` : " · not approved yet"}
          {bio.draft ? " · new draft waiting for you" : ""}
        </span>
        {canManage && (
          <Button size="sm" disabled={!text.trim() || count > bio.limit || unchanged || approve.isPending} onClick={() => approve.mutate()}>
            {approve.isPending ? "Saving..." : "Approve"}
          </Button>
        )}
      </div>
    </div>
  );
}

/** The bios in three lengths: drafted under the marketing laws, used only once approved. */
export function BiosCard({ bios, canManage }: { bios: Bios; canManage: boolean }) {
  const qc = useQueryClient();
  const draft = useMutation({
    mutationFn: () => presenceApi.draftBios(),
    onSuccess: (r) => {
      if (r.warning) toast.warning(r.warning);
      else toast.success("New drafts are ready. Edit them if you like, then approve each one.");
      void qc.invalidateQueries({ queryKey: ["presence"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not write the drafts.")),
  });
  return (
    <GlassPanel
      title="Bios"
      description="One text per length, the same on every platform. A draft is used nowhere until you approve it."
      actions={
        canManage && (
          <Button size="sm" variant="outline" disabled={draft.isPending} onClick={() => draft.mutate()}>
            <PenLine className="h-3.5 w-3.5" aria-hidden />
            {draft.isPending ? "Writing..." : "Write drafts"}
          </Button>
        )
      }
    >
      <div className="px-5 pb-3">
        {LENGTHS.map((l) => (
          <BioEditor
            key={`${l.key}:${bios[l.key].draft ?? ""}:${bios[l.key].approved?.version ?? 0}`}
            length={l}
            bio={bios[l.key]}
            canManage={canManage}
          />
        ))}
      </div>
    </GlassPanel>
  );
}
