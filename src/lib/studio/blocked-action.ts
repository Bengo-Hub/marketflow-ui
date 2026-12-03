import { billingHref } from "@/lib/urls";

/**
 * Why a marketing team action cannot run from where the owner is, and where to fix it (item 38:
 * no dead buttons). Every reason is plain words; every fix is a link the owner can press.
 */
export interface Blocked {
  why: string;
  fix?: { href: string; label: string };
}

// The same page the shared Buy AI credits badge opens (billing on the accounts site).
const buyCreditsHref = billingHref({ service: "ai_credits" });

export function blockedAction(key: string, ctx: { orgSlug: string; made?: boolean; hasPosts?: boolean }): Blocked {
  const studio = { href: `/${ctx.orgSlug}/studio`, label: "Open the Studio" };
  switch (key) {
    case "publish":
    case "boost":
      return ctx.made
        ? { why: "Post and boost from the Studio once the video is approved.", fix: studio }
        : { why: "Make the poster or video first; you post or boost it from the Studio after you approve it.", fix: studio };
    case "produce_media":
    case "storyboard":
    case "render":
      return {
        why: "Pictures and videos are made from an approved plan with a script. Approve the plan, or make one in the Studio.",
        fix: studio,
      };
    case "schedule":
      return ctx.hasPosts
        ? { why: "These posts are already drafts in the Studio.", fix: studio }
        : { why: "There are no posts to schedule in this answer. Ask the team for social posts." };
    case "buy_credits":
      return { why: "You need AI credits for this.", fix: { href: buyCreditsHref, label: "Buy AI credits" } };
    case "connect":
      return { why: "Connect a page or channel first.", fix: { href: `/${ctx.orgSlug}/settings/integrations`, label: "Go to Integrations" } };
    default:
      return { why: "This is done in the Studio.", fix: studio };
  }
}
