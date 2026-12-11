"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ErrorState, Field, GlassPanel, PageHeader } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { identityConflictsApi, type ConflictAction, type IdentityConflict } from "@/lib/api/contacts";

const when = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short" });
const PAGE = 50;

const ACTIONS: Record<ConflictAction, { label: string; body: string }> = {
  keep_phone_person: {
    label: "Keep the phone's customer",
    body: "The contact stays linked to the customer who owns the phone number. The flag is cleared.",
  },
  use_email_person: {
    label: "Move to the email's customer",
    body: "The contact is linked to the customer who owns the email instead. It fails if this business already has a contact for that customer.",
  },
};

function name(c: IdentityConflict) {
  return [c.first_name, c.last_name].filter(Boolean).join(" ") || "No name";
}

/**
 * Identity conflicts (persons phase 2, owner 11 December 2026): contacts whose phone belongs to
 * one customer and email to another. Resolving one crosses businesses, so only the platform owner
 * reviews them, with a reason that is kept on the contact.
 */
export default function PersonsConflictsPage() {
  const qc = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<{ row: IdentityConflict; action: ConflictAction } | null>(null);
  const [reason, setReason] = useState("");
  const q = useQuery({ queryKey: ["admin", "persons-conflicts", offset], queryFn: () => identityConflictsApi.list(offset, PAGE) });

  const resolve = useMutation({
    mutationFn: () => identityConflictsApi.resolve(picked!.row.contact_id, picked!.action, reason.trim()),
    onSuccess: () => {
      toast.success("Conflict resolved");
      setPicked(null);
      setReason("");
      void qc.invalidateQueries({ queryKey: ["admin", "persons-conflicts"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not resolve the conflict")),
  });

  const rows = q.data?.data ?? [];
  const total = q.data?.total ?? 0;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer conflicts"
        description="Contacts whose phone number belongs to one customer and whose email belongs to another. Decide which customer each contact is."
        icon={<UsersRound />}
      />
      <GlassPanel title={`${total.toLocaleString()} to review`}>
        {q.isLoading ? (
          <div className="h-24 animate-pulse rounded-xl bg-muted" />
        ) : q.isError ? (
          <ErrorState message={apiErrorMessage(q.error, "Could not load the conflicts.")} onRetry={() => void q.refetch()} />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No conflicts to review.</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.contact_id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{name(r)}</p>
                  <p className="text-muted-foreground">
                    Phone {r.phone || "none"}, email {r.email || "none"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Business {r.tenant_id.slice(0, 8)}{r.found_at ? `, found ${when.format(new Date(r.found_at))}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(ACTIONS) as ConflictAction[]).map((a) => (
                    <Button key={a} size="sm" variant="outline" onClick={() => setPicked({ row: r, action: a })}>
                      {ACTIONS[a].label}
                    </Button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
        {total > PAGE && (
          <div className="mt-4 flex justify-end gap-2">
            <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</Button>
            <Button size="sm" variant="outline" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</Button>
          </div>
        )}
      </GlassPanel>

      <Dialog open={!!picked} onOpenChange={(o) => { if (!o) { setPicked(null); setReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{picked ? ACTIONS[picked.action].label : ""}</DialogTitle>
            <DialogDescription>{picked ? `${name(picked.row)}: ${ACTIONS[picked.action].body}` : ""}</DialogDescription>
          </DialogHeader>
          <Field label="Reason" htmlFor="pc-reason">
            <Input id="pc-reason" value={reason} maxLength={500} placeholder="For example: the customer confirmed the number by phone"
              onChange={(e) => setReason(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPicked(null)}>Cancel</Button>
            <Button disabled={reason.trim().length < 5 || resolve.isPending} onClick={() => resolve.mutate()}>
              {resolve.isPending ? "Saving..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
