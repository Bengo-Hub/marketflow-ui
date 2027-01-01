import type { Objective } from "@/lib/api/ads";

/**
 * What a Meta ad is for (marketflow-api adsmanager/goal.go). Leads is chosen from the start and
 * Sales takes over when Meta would refuse a form; a chat ad only counts messages, so it is never
 * the default (owner, 2026-12-28).
 */
export const AD_GOALS: { value: Objective; label: string; what: string }[] = [
  { value: "leads", label: "Leads", what: "People fill a short form with their name, phone and email." },
  { value: "sales", label: "Sales", what: "People write to your WhatsApp to order. Choose this to sell." },
  { value: "traffic", label: "Website visits", what: "People open your page or shop." },
  { value: "whatsapp", label: "WhatsApp chats", what: "People start a chat, to order or only to ask. Meta looks for people who write, not for buyers, and lists the ad as Engagement." },
];

/** What the ad's button does, so the last line of the text asks for the same thing. */
export const BUTTON_OPENS: Record<Objective, string> = {
  leads: "The button opens a form, so the last line should ask people to fill it in.",
  sales: "The button opens WhatsApp, so the last line should ask people to write to you there.",
  whatsapp: "The button opens WhatsApp, so the last line should ask people to write to you there.",
  traffic: "The button opens your link, so the last line should say what people find there.",
};

/** "Fill out our quick form", "jaza fomu", but not "in any form" or "in the form of a gel". */
const A_FORM = /\b(?:fill|complete|submit|jaza)\b[^.!?\n]{0,40}\b(?:form|fomu)\b|\b(?:our|this|the|quick|short)\s+(?:quick\s+|short\s+)?form\b(?!\s+of\b)/i;
const A_CHAT = /\bwhats\s?app\b/i;

/** What to change when the text asks for something the ad's button does not open; else undefined. */
export function asksForOther(goal: Objective, text: string): string | undefined {
  const form = A_FORM.test(text);
  if ((goal === "sales" || goal === "whatsapp") && form) {
    return "This text asks people to fill out a form, but the button opens WhatsApp. Ask them to write to you there, or choose Leads.";
  }
  if (goal === "leads" && !form && A_CHAT.test(text)) {
    return "This text sends people to WhatsApp, but the button opens a form. Ask them to fill it in, or choose Sales.";
  }
  return undefined;
}

export const goalLabel =(goal?: string): string => AD_GOALS.find((g) => g.value === goal)?.label ?? "";
