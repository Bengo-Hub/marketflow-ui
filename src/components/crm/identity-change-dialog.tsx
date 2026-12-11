"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui-kit";
import { contactsApi, type IdentityField } from "@/lib/api/contacts";
import { apiErrorMessage } from "@/lib/api/errors";

/**
 * Changes a customer's shared email or phone (persons phase 2, owner 11 December 2026). The
 * customer is the same person for every business that serves them, so a change needs a code sent
 * to the NEW email or phone: staff ask the customer for it and type it here.
 */
export function IdentityChangeDialog({ contactId, field, open, onOpenChange }: {
  contactId: string;
  field: IdentityField;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const label = field === "email" ? "email address" : "phone number";

  const reset = () => {
    setValue("");
    setCode("");
    setSent(false);
  };
  const close = (o: boolean) => {
    if (!o) reset();
    onOpenChange(o);
  };

  const start = useMutation({
    mutationFn: () => contactsApi.identityStart(contactId, field, value.trim()),
    onSuccess: () => {
      setSent(true);
      toast.success(field === "email" ? "Code sent to the new email" : "Code sent on WhatsApp to the new number");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not send the code")),
  });
  const confirm = useMutation({
    mutationFn: () => contactsApi.identityConfirm(contactId, field, value.trim(), code.trim()),
    onSuccess: () => {
      toast.success(field === "email" ? "Email changed" : "Phone number changed");
      void qc.invalidateQueries({ queryKey: ["contact-360", contactId] });
      void qc.invalidateQueries({ queryKey: ["contacts"] });
      close(false);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not confirm the code")),
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change the customer&apos;s {label}</DialogTitle>
          <DialogDescription>
            This customer&apos;s {label} is shared with every business that serves them. We send a code to the new {label};
            ask the customer to read it to you.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label={field === "email" ? "New email" : "New phone number"} htmlFor="idc-value">
            <Input
              id="idc-value"
              type={field === "email" ? "email" : "tel"}
              value={value}
              disabled={sent}
              autoComplete="off"
              onChange={(e) => setValue(e.target.value)}
            />
          </Field>
          {sent && (
            <Field label="Code from the customer" htmlFor="idc-code">
              <Input id="idc-code" inputMode="numeric" maxLength={6} autoComplete="one-time-code" value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </Field>
          )}
        </div>
        <DialogFooter>
          {sent && <Button variant="ghost" onClick={reset}>Use a different {label}</Button>}
          <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
          {!sent ? (
            <Button disabled={value.trim().length < 5 || start.isPending} onClick={() => start.mutate()}>
              {start.isPending ? "Sending..." : "Send code"}
            </Button>
          ) : (
            <Button disabled={code.length !== 6 || confirm.isPending} onClick={() => confirm.mutate()}>
              {confirm.isPending ? "Checking..." : "Confirm change"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
