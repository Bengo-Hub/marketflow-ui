import { apiClient } from "./client";
import { API_URL } from "@/lib/urls";

/** How far the consent check has got (marketflow-api consentreconfirm.Progress). */
export interface ConsentProgress {
  queued: number;
  sent: number;
  yes: number;
  no: number;
  failed: number;
  no_channel: number;
}

/** The Settings card's read (consentreconfirm.Preview). */
export interface ConsentPreview {
  enabled: boolean;
  eligible: number;
  by_email: number;
  by_whatsapp: number;
  unreachable: number;
  daily_cap: number;
  link_days: number;
  progress: ConsentProgress;
  subject: string;
  email_body: string;
  whatsapp_text: string;
  can_start: boolean;
}

export interface ConsentStart {
  run_id: string;
  queued: number;
  by_email: number;
  by_whatsapp: number;
}

export const consentReconfirmApi = {
  preview: () => apiClient.get<ConsentPreview>("/api/v1/contacts/consent-reconfirm").then((r) => r.data),
  start: () => apiClient.post<ConsentStart>("/api/v1/contacts/consent-reconfirm/start").then((r) => r.data),
};

/** What a person's consent link shows (public, no sign-in). */
export interface ConsentRequest {
  business: string;
  first_name?: string;
  channel: string;
  answered: boolean;
  answer?: "yes" | "no";
  expires_at?: string;
}

const enc = encodeURIComponent;

/** Reads a consent link; null when it is not valid (expired, forged or never sent). */
export async function getConsentRequest(token: string): Promise<ConsentRequest | null> {
  try {
    const r = await fetch(`${API_URL}/api/v1/public/consent/${enc(token)}`, { cache: "no-store" });
    return r.ok ? ((await r.json()) as ConsentRequest) : null;
  } catch {
    return null;
  }
}

/** Records the person's choice once; a second answer is an error with the reason. */
export async function answerConsentRequest(token: string, answer: "yes" | "no"): Promise<ConsentRequest> {
  const r = await fetch(`${API_URL}/api/v1/public/consent/${enc(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answer }),
  });
  const body = (await r.json().catch(() => null)) as (ConsentRequest & { error?: string; message?: string }) | null;
  if (!r.ok || !body) throw new Error(body?.message || body?.error || "Could not record your choice. Try again.");
  return body;
}

/** The progress line under the Start button. */
export function consentProgressText(p: ConsentProgress): string {
  const asked = p.queued + p.sent + p.yes + p.no + p.failed;
  if (asked === 0) return "Nobody has been asked yet.";
  const parts = [`${p.yes} said yes`, `${p.no} said no`, `${p.sent} have not answered yet`];
  if (p.queued > 0) parts.push(`${p.queued} still to send`);
  if (p.failed > 0) parts.push(`${p.failed} could not be sent`);
  return `${asked} asked: ${parts.join(", ")}.`;
}
