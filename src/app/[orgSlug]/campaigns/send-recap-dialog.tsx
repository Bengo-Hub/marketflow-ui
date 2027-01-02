"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarRange } from "lucide-react";
import { SearchableCombobox } from "@bengo-hub/shared-ui-lib/combobox";
import { useTenantBranding } from "@bengo-hub/shared-ui-lib/tenant";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui-kit";
import { campaignsApi } from "@/lib/api/campaigns";
import { customerRecapApi, defaultRecapTexts } from "@/lib/api/customer-recap";
import { apiErrorMessage } from "@/lib/api/errors";
import { segmentsApi } from "@/lib/api/segments";
import { rows } from "@/lib/api/types";

type Segment = { id: string; name: string; member_count?: number };
type Channel = "sms" | "email" | "whatsapp";

const CHANNEL_LABELS: Record<Channel, string> = { sms: "SMS", email: "Email", whatsapp: "WhatsApp" };

const ALL = "__all__";

/**
 * Sends each customer a link to their own Year in Review with the business. Without a campaign
 * (the season banner) it first makes one, "Year in Review {year}", so the send has its record
 * and its results like any campaign. The send waits for approval in Notifications, Broadcasts,
 * and goes only to customers who agreed to hear from the business.
 */
export function SendRecapDialog({
  year,
  campaignId,
  open,
  onOpenChange,
}: {
  year: number;
  campaignId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { tenant } = useTenantBranding();
  const qc = useQueryClient();
  const defaults = defaultRecapTexts(year);
  const [segmentId, setSegmentId] = useState(ALL);
  // WhatsApp is never on by default: it spends WhatsApp credits and needs the approved template.
  const [channels, setChannels] = useState<Record<Channel, boolean>>({ sms: true, email: true, whatsapp: false });
  const [sms, setSms] = useState(defaults.sms);
  const [subject, setSubject] = useState(defaults.emailSubject);
  const [body, setBody] = useState(defaults.emailBody);

  const segments = useQuery({
    queryKey: ["segments", "picker"],
    queryFn: () => segmentsApi.list().then((r) => rows<Segment>(r.data)),
    enabled: open,
    staleTime: 60_000,
  });

  // The channels marketflow-api offers now (WhatsApp once its template is approved).
  const options = useQuery({
    queryKey: ["campaigns", "year-in-review", "options"],
    queryFn: () => customerRecapApi.options(),
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const offered: Channel[] = (options.data?.channels ?? ["sms", "email"]).filter((c): c is Channel => c in CHANNEL_LABELS);
  const picked = offered.filter((c) => channels[c]);
  const smsMissingLink = picked.includes("sms") && !sms.includes("{link}");
  const emailMissingLink = picked.includes("email") && !body.includes("{link}");
  const canSend = picked.length > 0 && !smsMissingLink && !emailMissingLink && (!picked.includes("email") || !!subject.trim());

  const send = useMutation({
    mutationFn: async () => {
      if (!tenant?.id) throw new Error("Your workspace is still loading. Try again in a moment.");
      const id =
        campaignId ??
        (await campaignsApi.create({ name: `Year in Review ${year}`, campaign_type: "re_engagement", platform: "manual", channel: picked[0] })).id;
      return customerRecapApi.send(tenant.id, id, {
        segment_id: segmentId === ALL ? undefined : segmentId,
        year,
        channels: picked,
        sms: picked.includes("sms") ? sms.trim() : undefined,
        email_subject: picked.includes("email") ? subject.trim() : undefined,
        email_body: picked.includes("email") ? body.trim() : undefined,
      });
    },
    onSuccess: () => {
      toast.success("Send created. Approve it in Notifications, Broadcasts, and your customers get their links.");
      void qc.invalidateQueries({ queryKey: ["campaigns"] });
      onOpenChange(false);
    },
    onError: (e) => toast.error(apiErrorMessage(e, (e as Error)?.message || "Could not create the Year in Review send")),
  });

  const toggle = (c: Channel, on: boolean) => setChannels((s) => ({ ...s, [c]: on }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Send your customers their {year}</DialogTitle>
          <DialogDescription>
            Each customer who bought from you in {year} gets a link to their own page: what they came back for, their busiest month and
            more. Only customers who agreed to hear from you get it, and the send waits for your approval in Notifications, Broadcasts.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSend && !send.isPending) send.mutate();
          }}
        >
          <Field label="Send to">
            <SearchableCombobox
              options={[
                { value: ALL, label: "All my customers with a year to show" },
                ...(segments.data ?? []).map((s) => ({
                  value: s.id,
                  label: typeof s.member_count === "number" ? `${s.name} (${s.member_count.toLocaleString()})` : s.name,
                })),
              ]}
              value={segmentId}
              onChange={(v: string) => setSegmentId(v || ALL)}
              placeholder={segments.isLoading ? "Loading your groups..." : "Choose who gets it"}
            />
          </Field>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Send by</legend>
            <div className="flex flex-wrap gap-5">
              {offered.map((c) => (
                <label key={c} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={channels[c]} onCheckedChange={(on) => toggle(c, on === true)} />
                  {CHANNEL_LABELS[c]}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {offered.includes("whatsapp")
                ? "WhatsApp sends the approved Year in Review message with a See your year button, from your own WhatsApp number. It uses WhatsApp credits."
                : "WhatsApp follows once its message template is approved."}
            </p>
          </fieldset>

          {picked.includes("sms") && (
            <Field
              label="SMS"
              htmlFor="recap-sms"
              error={smsMissingLink ? "Keep {link} in the text: it is each customer's own page." : undefined}
              hint="{first_name} and {business_name} are filled in for each customer; {link} is their page."
            >
              <Textarea id="recap-sms" rows={3} value={sms} onChange={(e) => setSms(e.target.value)} />
            </Field>
          )}
          {picked.includes("email") && (
            <>
              <Field label="Email subject" htmlFor="recap-subject" required>
                <Input id="recap-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
              </Field>
              <Field
                label="Email"
                htmlFor="recap-body"
                error={emailMissingLink ? "Keep {link} in the email: it is each customer's own page." : undefined}
              >
                <Textarea id="recap-body" rows={7} value={body} onChange={(e) => setBody(e.target.value)} />
              </Field>
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSend || send.isPending}>
              <CalendarRange />
              {send.isPending ? "Creating..." : "Create send"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
