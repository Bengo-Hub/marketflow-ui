"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Copy, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToneBadge } from "@/components/ui-kit";
import { useCorrect } from "@/hooks/use-creative";
import { CORRECTED, onComplianceQuestion, type ComplianceAnswer, type ComplianceFinding, type ComplianceQuestion } from "@/lib/api/compliance-review";

/** What each kind of finding means to the owner. */
const KIND: Record<string, string> = {
  banned: "A claim you never make",
  legal: "Against the rules",
  restricted: "May not be advertised",
  proof: "Needs proof",
  quality: "May mislead",
};

const MAX_REASON = 500;

function Finding({ f, honest }: { f: ComplianceFinding; honest?: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(honest ?? "");
      toast.success("Copied");
    } catch {
      toast.error("Could not copy. Select the text and copy it.");
    }
  };
  return (
    <li className="rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToneBadge tone={f.blocks ? "danger" : "warning"}>{KIND[f.class] ?? "Please check"}</ToneBadge>
        <span className="text-xs text-muted-foreground first-letter:uppercase">{f.line}</span>
      </div>
      {f.quote && <p className="mt-2 font-medium break-words">&ldquo;{f.quote}&rdquo;</p>}
      <p className="mt-1 text-muted-foreground">{f.reason}</p>
      {f.fix && <p className="mt-1">{f.fix}</p>}
      {honest && (
        <div className="mt-2 rounded-md bg-muted p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium">Honest wording</span>
            <Button type="button" variant="ghost" size="sm" onClick={copy}>
              <Copy aria-hidden /> Copy
            </Button>
          </div>
          <p className="whitespace-pre-wrap break-words">{honest}</p>
        </div>
      )}
    </li>
  );
}

function Question({ q, done }: { q: ComplianceQuestion; done: (a: ComplianceAnswer) => void }) {
  const [reason, setReason] = useState("");
  const id = useId();
  const { review } = q;
  const correct = useCorrect();
  const enough = reason.trim().length >= review.minReason;
  // One honest wording per line, shown with the first finding in it.
  const first = new Map<string, number>();
  review.findings.forEach((f, i) => {
    if (!first.has(f.line)) first.set(f.line, i);
  });
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <ShieldAlert className="size-5 text-amber-600" aria-hidden />
          {review.status === "blocked" ? "These words cannot go out yet" : "Please check these words first"}
        </DialogTitle>
        <DialogDescription>
          {review.status === "blocked"
            ? "Something in them is not allowed. Change it and try again. Nothing was sent or charged."
            : "MarketFlow could not confirm something in them. Nothing was sent or charged."}
        </DialogDescription>
      </DialogHeader>
      <ul className="space-y-2">
        {review.findings.map((f, i) => (
          <Finding key={`${f.line}-${i}`} f={f} honest={first.get(f.line) === i ? review.rewrite[f.line] : undefined} />
        ))}
      </ul>
      {review.correct && (
        <p className="text-muted-foreground">
          Your team can put the honest wording in for you, free. You see every line before and after, and nothing goes out until you approve it.
        </p>
      )}
      {review.mayOverride && (
        <div className="space-y-1.5">
          <Label htmlFor={id}>If the words are right, say why</Label>
          <Textarea
            id={id}
            value={reason}
            maxLength={MAX_REASON}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Example: we won this award in 2025, the certificate is in our office"
            rows={2}
          />
          <p className="text-xs text-muted-foreground">Your reason is kept in your activity log.</p>
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={() => done(null)}>
          Go back and edit
        </Button>
        {review.mayOverride && (
          <Button
            variant={q.honest || review.correct ? "outline" : "default"}
            disabled={!enough || correct.isPending}
            onClick={() => done(q.withReason(reason.trim()))}
          >
            Go on with this reason
          </Button>
        )}
        {review.correct && (
          <Button
            variant={q.honest ? "outline" : "default"}
            disabled={correct.isPending}
            onClick={() => correct.mutate(review.correct, { onSuccess: () => done(CORRECTED) })}
          >
            {correct.isPending ? "Correcting..." : "Let my team correct it"}
          </Button>
        )}
        {q.honest && <Button onClick={() => done(q.honest)}>Use the honest wording</Button>}
      </DialogFooter>
    </>
  );
}

/**
 * The one window for words the compliance gate holds back, wherever they were sent from. It shows what
 * was found and offers the honest wording, a reason, or going back to edit.
 */
export function ComplianceReviewWindow() {
  const [waiting, setWaiting] = useState<{ n: number; q: ComplianceQuestion }[]>([]);
  const count = useRef(0);
  useEffect(() => onComplianceQuestion((q) => setWaiting((all) => [...all, { n: count.current++, q }])), []);
  const now = waiting[0];
  const done = (a: ComplianceAnswer) => {
    now?.q.answer(a);
    setWaiting((all) => all.slice(1));
  };
  return (
    <Dialog open={!!now} onOpenChange={(open) => !open && done(null)}>
      <DialogContent>{now && <Question key={now.n} q={now.q} done={done} />}</DialogContent>
    </Dialog>
  );
}
