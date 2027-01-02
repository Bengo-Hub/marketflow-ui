/**
 * Why a marketing team action cannot run from where the owner is, and where to fix it (item 38:
 * no dead buttons). Every reason is plain words; every fix is a link the owner can press.
 * addCredits fixes open the shared Add credits dialog; href is the billing page behind it.
 */
export interface Blocked {
  why: string;
  fix?: { href: string; label: string; addCredits?: boolean };
}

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
      return { why: "You need AI credits for this.", fix: { href: `/${ctx.orgSlug}/settings/billing`, label: "Buy AI credits", addCredits: true } };
    case "connect":
      return { why: "Connect a page or channel first.", fix: { href: `/${ctx.orgSlug}/settings/integrations`, label: "Go to Connected accounts" } };
    default:
      return { why: "This is done in the Studio.", fix: studio };
  }
}
