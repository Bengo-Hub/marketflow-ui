/** One redirect chain through every TikTok product (marketflow-api TikTokConnectAll). */
export const TIKTOK_ALL_AUTHORIZE_PATH = "/api/v1/integrations/tiktok-all/authorize";

/** The chain's order on the API: ads first, then posting, then comments. */
export const TIKTOK_CHAIN = ["tiktok_ads", "tiktok", "tiktok_accounts"] as const;

/**
 * The TikTok cards the one button would still connect, in chain order. Empty when fewer
 * than two are left, because one card's own Connect button already does that in one step.
 */
export function tiktokStepsLeft(
  cards: { id: string; name: string; comingSoon?: boolean }[],
  connected: (id: string) => boolean,
): { id: string; name: string }[] {
  const left = TIKTOK_CHAIN.map((id) => cards.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => !!c && !c.comingSoon && !connected(c.id))
    .map((c) => ({ id: c.id, name: c.name }));
  return left.length >= 2 ? left : [];
}

/** "A, B and C" for the button's hint. */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
