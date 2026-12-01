"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toLocalInput } from "@/components/studio/publish-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { meetingsApi, type Meeting } from "@/lib/api/meetings";

/**
 * Moves a scheduled meeting to a new time with a reason (owner, 2026-12-01). The meeting's Google
 * Calendar invite moves too and Google emails the guest the new time, with the reason at the top
 * of the invite. When the calendar cannot follow, the toast says to tell the guest.
 */
export function RescheduleDialog({ meeting, onClose }: { meeting: Meeting; onClose: () => void }) {
  const qc = useQueryClient();
  // Start from the same time tomorrow, a common reschedule.
  const [when, setWhen] = useState(() => toLocalInput(new Date(Date.parse(meeting.scheduled_at) + 24 * 60 * 60 * 1000)));
  const [reason, setReason] = useState("");
  const [openedAt] = useState(() => Date.now());
  const move = useMutation({
    mutationFn: () => meetingsApi.reschedule(meeting.id, { start_at: new Date(when).toISOString(), reason: reason.trim() }),
    onSuccess: (m) => {
      void qc.invalidateQueries({ queryKey: ["meetings"] });
      void qc.invalidateQueries({ queryKey: ["attention"] });
      if (m.calendar_warning) toast.warning(m.calendar_warning);
      else toast.success("Meeting moved. Google Calendar sent the guest the new time.");
      onClose();
    },
  });
  const picked = Date.parse(when);
  const ok = picked > openedAt && reason.trim().length >= 3 && reason.trim().length <= 500;
  const who = meeting.attendee_name || meeting.attendee_email || "the guest";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reschedule the meeting with {who}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="New date and time" htmlFor="resched-when">
            <Input id="resched-when" type="datetime-local" value={when} min={toLocalInput(new Date(openedAt))} onChange={(e) => setWhen(e.target.value)} />
          </Field>
          <Field label="Reason" htmlFor="resched-reason" hint={`${who} sees this in the updated calendar invite.`}>
            <Textarea id="resched-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Something came up; can we talk tomorrow at the same time?" />
          </Field>
          {move.isError && (
            <p role="alert" className="text-sm text-destructive">
              {apiErrorMessage(move.error, "Could not move the meeting.")}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Keep the time</Button>
          <Button disabled={!ok || move.isPending} onClick={() => move.mutate()}>
            {move.isPending ? "Moving..." : "Move the meeting"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
