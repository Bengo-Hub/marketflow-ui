import type { Objective } from "@/lib/api/ads";

/**
 * What a Meta ad is for (marketflow-api adsmanager/goal.go). Leads is chosen from the start and
 * Sales takes over when Meta would refuse a form; a chat ad only counts messages, so it is never
 * the default (owner, 2026-12-28).
 */
export const AD_GOALS: { value: Objective; label: string; what: string }[] = [
  { value: "leads", label: "Leads", what: "People fill a short form with their name, phone and email." },
  { value: "sales", label: "Sales", what: "People message your WhatsApp to order." },
  { value: "traffic", label: "Website visits", what: "People open your page or shop." },
  { value: "whatsapp", label: "WhatsApp chats", what: "People start a chat. Meta looks for people who write, not for buyers." },
];

export const goalLabel = (goal?: string): string => AD_GOALS.find((g) => g.value === goal)?.label ?? "";
