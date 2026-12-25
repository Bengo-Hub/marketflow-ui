// Messages for a connect that came back with `?<provider>=error&reason=<code>`
// (marketflow-api integrations failConnect).

const providerNames: Record<string, string> = {
  meta: "Facebook / Instagram",
  google: "Google Calendar",
  tiktok: "TikTok for Business",
  youtube: "YouTube",
  google_ads: "Google Ads",
  tiktok_creator: "TikTok",
  tiktok_accounts: "TikTok comments",
  search_console: "Google Search Console",
  google_business: "Google Business Profile",
};

const reasons: Record<string, (name: string) => string> = {
  cancelled: (n) => `${n} connection was cancelled before it finished. Connect again when you are ready.`,
  state_expired: (n) => `The ${n} connect link expired (it lasts 10 minutes). Click Connect to start again.`,
  bad_state: (n) => `The ${n} connect link was not valid. Click Connect to start again.`,
  no_pages: () =>
    "Facebook did not share any Page with MarketFlow. Click Connect, choose Edit settings, tick at least one Facebook Page (and its Instagram account), then finish.",
  oauth_not_configured: (n) => `${n} is not set up on MarketFlow yet. Please contact Codevertex support.`,
  no_refresh_token: (n) =>
    n === "TikTok"
      ? "TikTok did not finish the connection. Please connect again."
      : `${n} did not grant offline access. Remove MarketFlow from your Google account's third-party access, then connect again.`,
  missing_scope: (n) =>
    n === "TikTok"
      ? "TikTok needs every permission on its screen to post your videos. Click Connect and leave them all ticked."
      : n === "Google Ads"
      ? "MarketFlow needs the Google Ads permission ticked on Google's screen. Click Connect and leave every permission ticked."
      : n === "Google Search Console"
      ? "MarketFlow needs the Search Console permission ticked on Google's screen. Click Connect and leave it ticked."
      : n === "Google Business Profile"
      ? "MarketFlow needs the Business Profile permission ticked on Google's screen. Click Connect and leave it ticked."
      : `${n} needs both permissions on Google's screen: uploading videos, and managing the videos MarketFlow posts. Click Connect and leave both ticked.`,
  no_account: (n) =>
    n === "Google Business Profile"
      ? "That Google account manages no Business Profile location. Sign in with the Google account that manages your business on Google Maps, or create your profile first, then connect again."
      : n === "Google Search Console"
      ? "That Google account owns no verified site in Search Console. Add and verify your website in Search Console, or sign in with the Google account that did, then connect again."
      : n === "TikTok for Business"
      ? "TikTok shared no ads account with MarketFlow. If that TikTok for Business login has no ads account yet, create one (it is free and takes a few minutes). If it has one, connect again and tick the ads account on TikTok's page; an ads account in a Business Center shows there only when this login is an admin or operator of it."
      : "That Google account cannot reach a Google Ads account that runs ads. Create a Google Ads account on this Google account (it is free to open), or sign in with the Google account that already has one, then connect again.",
  account_not_enabled: () =>
    "Google Ads found your account but it is not set up yet. Finish the setup in Google Ads (confirm billing and submit your first campaign), wait a few minutes, then connect again. A cancelled account shows the same message.",
  account_read_failed: (n) =>
    n === "Google Search Console"
      ? "Google did not let MarketFlow read your Search Console sites. Please connect again in a few minutes; if it keeps failing, contact Codevertex support."
      : `${n} did not list your accounts just now. Please connect again in a few minutes.`,
  no_channel: () =>
    "That Google account has no YouTube channel yet. Create the channel on YouTube, or pick the Google account or brand account that owns it, then connect again.",
  channel_read_failed: () => "YouTube did not say which channel you picked. Please connect again in a few minutes.",
  gbp_api_disabled: () =>
    "A Google Business Profile API is switched off in MarketFlow's Google project. Nothing to do on your side; Codevertex is switching it on, so please connect again later.",
  gbp_not_approved: () =>
    "Google has not opened Business Profile access to MarketFlow yet. Nothing to do on your side; connect again once we let you know.",
  persist_failed: (n) => `${n} connected but MarketFlow could not save it. Please connect again; if it keeps failing, contact Codevertex support.`,
};

/** Text for a finished Business Profile connect; choose_location asks the business to pick one. */
export function googleBusinessConnectedText(status: string | null, account: string | null): string | null {
  if (status === "connected") {
    return `Google Business Profile connected${account ? `: ${account}` : ""}. Reviews, the profile score and posts now show in MarketFlow, and your review link is set for your customers.`;
  }
  if (status === "choose_location") {
    return "Google Business Profile connected. Your Google account manages more than one location: pick the one for this business below.";
  }
  return null;
}

/** Text for a failed connect, or null when the page did not come back with an error. */
export function connectErrorText(provider: string, reason: string | null): string | null {
  if (!reason) return null;
  const name = providerNames[provider] ?? provider;
  const msg = reasons[reason];
  return msg ? msg(name) : `${name} could not be connected. Please try again; if it keeps failing, contact Codevertex support.`;
}

/** Text for a finished Google Ads connect; conversions=off means that permission was left unticked. */
export function googleAdsConnectedText(account: string | null, conversions: string | null): string {
  const name = `Google Ads connected${account ? `: ${account}` : ""}.`;
  if (conversions === "off") {
    return `${name} Its results are on the Campaigns page. MarketFlow may not send your conversions to Google, because that permission was left unticked. To switch it on, connect again and leave every permission ticked.`;
  }
  return `${name} Its results are on the Campaigns page, where you can also send your leads back to it as conversions.`;
}

export const connectProviders =Object.keys(providerNames);

/** Where to set up the missing account, for the errors a layperson cannot fix inside MarketFlow. */
const helpLinks: Record<string, Record<string, { label: string; href: string }>> = {
  google_ads: {
    no_account: { label: "Create a Google Ads account", href: "https://ads.google.com/home/" },
    account_not_enabled: { label: "Open Google Ads", href: "https://ads.google.com/aw/overview" },
  },
  tiktok: { no_account: { label: "Create a TikTok ads account", href: "https://ads.tiktok.com/" } },
  youtube: { no_channel: { label: "Create a YouTube channel", href: "https://www.youtube.com/create_channel" } },
  search_console: { no_account: { label: "Open Search Console", href: "https://search.google.com/search-console" } },
  google_business: { no_account: { label: "Create your Business Profile", href: "https://business.google.com/create" } },
};

/** A sign-up link to show next to a failed connect, or null. */
export function connectErrorHelp(provider: string, reason: string | null): { label: string; href: string } | null {
  if (!reason) return null;
  return helpLinks[provider]?.[reason] ?? null;
}
