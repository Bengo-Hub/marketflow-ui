import type { CreativeBrief } from "@/lib/api/creative";

/**
 * What the owner chose when the ad was made, read back where the ad is made (owner, 2026-12-04:
 * "the images selected, the tactics, layout, etc" must shape the finished poster and video).
 * The brief keeps the chosen Creative Plan option (metadata.plan) and the owner's own words from
 * the Studio box (metadata.request); the poster and video forms start from them.
 */

/** The media output the brief's plan chose: the chosen option's, else the Marketing Manager quote's recommended one. */
export function planMedia(meta: Record<string, unknown> | undefined): string | undefined {
  const plan = meta?.plan as { option?: { tier?: unknown }; recommended?: { tier?: unknown } } | undefined;
  if (!plan || typeof plan !== "object") return undefined;
  const tier = plan.option ? plan.option.tier : plan.recommended?.tier;
  return typeof tier === "string" && tier ? tier : undefined;
}

/** True when the plan is a video ad (template or presenter), so the brief opens on the video form. */
export function planIsVideo(meta: Record<string, unknown> | undefined): boolean {
  const t = planMedia(meta) ?? "";
  return t.startsWith("template_video") || t.startsWith("presenter");
}

/** The poster quality the plan chose. */
export function planPosterTier(meta: Record<string, unknown> | undefined): "standard" | "premium" | undefined {
  const t = planMedia(meta);
  if (t === "poster_premium") return "premium";
  if (t === "poster") return "standard";
  return undefined;
}

/** True when the plan chose a presenter ad. */
export function planIsPresenter(meta: Record<string, unknown> | undefined): boolean {
  return (planMedia(meta) ?? "").startsWith("presenter");
}

/** The owner's own words from the Studio box, as the brief keeps them. */
export function briefRequest(meta: Record<string, unknown> | undefined): string {
  const r = meta?.request;
  return typeof r === "string" ? r.trim() : "";
}

const MAX_HEADLINE = 40;

/**
 * A poster headline from an offering name: the part before a bracket, colon or dash, then at most
 * 40 characters cut on a word. "Gift list plus cash funds (honeymoon, ...) with a target" gives
 * "Gift list plus cash funds"; a long name drawn whole shrank the type and crowded the picture.
 */
export function shortHeadline(name: string): string {
  const full = name.trim().replace(/\s+/g, " ");
  const head = full.split(/\s*[(:|]\s*|\s+[-–—]\s+/)[0].trim() || full;
  if (head.length <= MAX_HEADLINE) return head;
  const cut = head.slice(0, MAX_HEADLINE + 1);
  const space = cut.lastIndexOf(" ");
  return (space > 10 ? cut.slice(0, space) : head.slice(0, MAX_HEADLINE)).replace(/[\s,;.]+$/, "");
}

/**
 * The poster's picture line before the owner edits it: the owner's own words when the brief has
 * them, the offering and what it is about (said once), and for a service people using it in a
 * real local setting instead of a product photo on a plain background.
 */
export function posterPromptDefault(brief: CreativeBrief): string {
  const o = brief.offering ?? {};
  const name = (o.name ?? "").trim();
  const desc = (o.description ?? "").trim();
  const about = name && desc && !desc.toLowerCase().startsWith(name.toLowerCase()) ? `${name}: ${desc}` : name || desc;
  const request = briefRequest(brief.metadata);
  const named = !!request && !!name && request.toLowerCase().includes(name.toLowerCase());
  const lines = [request, named ? "" : about].filter(Boolean);
  if (lines.length === 0) return "";
  const look =
    o.type === "SERVICE"
      ? "Real local people using it in the moment it is for, in an everyday setting, natural light."
      : "A clean, bright product photo on a simple background.";
  return `${lines.map((l) => l.replace(/[.\s]+$/, "")).join(". ")}. ${look}`.slice(0, 2000);
}
