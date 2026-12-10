import { MAX_REPLY, type InboxItem } from "@/lib/api/inbox";

const NAMES: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", youtube: "YouTube", tiktok: "TikTok" };

/** The channel's name for an inbox item ("Facebook" when the API sent none). */
export function channelName(platform: string | undefined): string {
  return NAMES[platform ?? ""] ?? "Facebook";
}

/** "TikTok comment", "Instagram message" and so on. */
export function channelLabel(item: Pick<InboxItem, "platform" | "kind">): string {
  return `${channelName(item.platform)} ${item.kind === "dm" ? "message" : "comment"}`;
}

/** TikTok takes replies of at most 150 characters; the others take MAX_REPLY. */
export const TIKTOK_MAX_REPLY = 150;

export function maxReplyFor(item: Pick<InboxItem, "platform">): number {
  return item.platform === "tiktok" ? TIKTOK_MAX_REPLY : MAX_REPLY;
}
