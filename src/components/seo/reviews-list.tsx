"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ToneBadge } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { seoApi, type Review } from "@/lib/api/seo";

const STATUS = {
  none: { tone: "neutral", label: "No draft yet" },
  draft: { tone: "warning", label: "Draft waits for you" },
  sent: { tone: "success", label: "Replied" },
  on_google: { tone: "success", label: "Replied on Google" },
  failed: { tone: "danger", label: "Not sent" },
} as const;

function Stars({ n }: { n: number }) {
  return (
    <span className="flex gap-0.5" role="img" aria-label={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={i <= n ? "size-4 fill-warning text-warning" : "size-4 text-muted-foreground/40"} aria-hidden />
      ))}
    </span>
  );
}

function ReviewRow({ r, canReply }: { r: Review; canReply: boolean }) {
  const qc = useQueryClient();
  const [text, setText] = useState(r.reply.draft ?? r.reply.text ?? "");
  const done = () => void qc.invalidateQueries({ queryKey: ["seo", "reviews"] });
  const save = useMutation({ mutationFn: () => seoApi.saveDraft(r.id, text), onSuccess: () => { toast.success("Draft saved."); done(); },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the draft.")) });
  const send = useMutation({ mutationFn: () => seoApi.send(r.id, text), onSuccess: () => { toast.success("Reply sent to Google."); done(); },
    onError: (e) => { toast.error(apiErrorMessage(e, "Google did not take the reply just now.")); done(); } });
  const redraft = useMutation({ mutationFn: () => seoApi.redraft(r.id), onSuccess: (v) => { setText(v.reply.draft ?? ""); done(); },
    onError: (e) => toast.error(apiErrorMessage(e, "Vera could not write a reply just now.")) });
  const st = STATUS[r.reply.status];
  const busy = save.isPending || send.isPending || redraft.isPending;
  return (
    <li className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Stars n={r.stars} />
        <span className="font-medium">{r.author_name}</span>
        {r.created_at && <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString("en-KE")}</span>}
        <ToneBadge tone={st.tone}>{st.label}</ToneBadge>
        {r.follow_up_task_id && <ToneBadge tone="info">Follow-up open</ToneBadge>}
      </div>
      {r.text ? <p className="text-sm">{r.text}</p> : <p className="text-sm text-muted-foreground">A rating with no words.</p>}
      {r.reply.status === "on_google" ? (
        <p className="rounded-lg bg-muted/40 p-3 text-sm">{r.reply.text}</p>
      ) : canReply ? (
        <div className="space-y-2">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1000} aria-label={`Reply to ${r.author_name}`}
            placeholder="Write your reply, or ask Vera for a draft." />
          {r.reply.error && <p className="text-sm text-destructive">{r.reply.error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => send.mutate()} disabled={busy || !text.trim()}>
              {r.reply.status === "sent" ? "Send the change" : "Send"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => save.mutate()} disabled={busy || !text.trim() || r.reply.status === "sent"}>
              Save draft
            </Button>
            <Button size="sm" variant="ghost" onClick={() => redraft.mutate()} disabled={busy}>
              New draft from Vera
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** Google reviews with Vera's drafts. 4 and 5 stars may go out by themselves; 1 to 3 stars never do. */
export function ReviewsList({ enabled }: { enabled: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["seo", "reviews"], queryFn: seoApi.reviews, enabled });
  const auto = useMutation({
    mutationFn: (on: boolean) => seoApi.setAutoReply(on),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["seo", "reviews"] }),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not change this setting.")),
  });
  if (!enabled) return null;
  const d = q.data;
  return (
    <section className="space-y-3" aria-labelledby="reviews-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="reviews-title" className="text-lg font-semibold">Google reviews</h2>
        {d?.can_reply && (
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={d.auto_reply} onCheckedChange={(v) => auto.mutate(v)} disabled={auto.isPending} />
            Vera answers 4 and 5 star reviews by herself
          </label>
        )}
      </div>
      {d && !d.can_reply && (
        <p className="text-sm text-muted-foreground">Replies from MarketFlow come with the Growth plan. You can still reply on Google.</p>
      )}
      {d && d.data.length === 0 && (
        <EmptyState title="No reviews read yet" description="New Google reviews are read once a day after you use your Business Profile in MarketFlow." />
      )}
      <ul className="space-y-3">
        {d?.data.map((r) => <ReviewRow key={r.id} r={r} canReply={d.can_reply} />)}
      </ul>
    </section>
  );
}
