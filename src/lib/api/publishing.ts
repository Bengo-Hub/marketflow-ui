import { apiClient } from "./client";

/**
 * Organic publishing (Sprint 16): an approved video posted to the business's own Facebook Page,
 * Instagram, YouTube channel and TikTok, now or on a schedule. Contract:
 * marketflow/docs/sprint-plans/sprint-16-organic-publishing.md.
 */

const base = "/api/v1/publishing";

/** google_business: an approved poster as a Business Profile update, through ordering (Phase 6). */
export type Platform = "facebook" | "instagram" | "youtube" | "tiktok" | "google_business";
export type JobStatus = "pending" | "uploading" | "processing" | "published" | "failed" | "cancelled" | "deleted_on_platform";

export interface PublishAccount {
  id: string;
  platform: Platform;
  display_name: string;
  /** The platform's switch is on (its app review has passed). */
  enabled: boolean;
  /** A permission is missing; the account has to be connected again. */
  needs_reconnect: boolean;
  /**
   * The account can post but was connected before MarketFlow asked to delete posts; reconnecting
   * grants it (owner 2026-11-14).
   */
  needs_reconnect_to_delete?: boolean;
  /** The account's own picture (Page picture, channel thumbnail, avatar), as on Settings > Integrations. */
  picture_url?: string;
}

/**
 * Each platform's official logo (Simple Icons slug and brand colour, read through
 * ProviderLogo the way Settings > Integrations shows them).
 */
export const PLATFORM_LOGO: Record<Platform, { slug: string; color: string; brand: string }> = {
  facebook: { slug: "facebook", color: "0866FF", brand: "#0866FF" },
  instagram: { slug: "instagram", color: "FF0069", brand: "#FF0069" },
  youtube: { slug: "youtube", color: "FF0000", brand: "#FF0000" },
  tiktok: { slug: "tiktok", color: "000000", brand: "#000000" },
  google_business: { slug: "google", color: "4285F4", brand: "#4285F4" },
};

export interface PublishJob {
  id: string;
  asset_id: string;
  connected_account_id: string;
  platform: Platform;
  caption: string;
  planned_at: string;
  status: JobStatus;
  permalink?: string;
  error?: string;
  attempts: number;
  published_at?: string;
  /**
   * A published post the platform's API lets MarketFlow delete, with the account's current
   * permissions (owner 2026-11-14). When false on a published post, the reason and the
   * platform's own steps say how to delete it there.
   */
  can_delete_on_platform?: boolean;
  /** Waiting for its 9:16 copy to finish encoding before the upload starts (no try used). */
  preparing?: boolean;
  /** TikTok put the video in the Inbox of the person's app; they press Post there. */
  waiting_in_tiktok?: boolean;
  delete_unavailable_reason?: string;
  delete_steps?: string[];
  delete_help_url?: string;
  deleted_at?: string;
  deleted_by?: string;
  /** YouTube only: the audience the video was posted with (or last changed to). */
  made_for_kids?: boolean;
}

export interface ScheduleInput {
  asset_id: string;
  connected_account_ids: string[];
  caption: string;
  /** Omit to post now. */
  scheduled_at?: string;
  /** Moves each platform's post to its next best-time window at or after scheduled_at (or now). */
  best_time?: boolean;
  made_for_kids: boolean;
  /** Comments on the post; omitted keeps them on (owner, 2026-11-29). TikTok uses its own choice. */
  allow_comments?: boolean;
  /** Each platform's own AI label on this post; omitted follows the business's setting. */
  ai_generated?: boolean;
  /** Required when a TikTok account is picked. */
  tiktok?: TikTokOptions;
  /** The person agreed to TikTok's Music Usage Confirmation (and Branded Content Policy). */
  tiktok_consent?: boolean;
}

export type TikTokPrivacy = "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "FOLLOWER_OF_CREATOR" | "SELF_ONLY";

export interface TikTokOptions {
  privacy_level: TikTokPrivacy;
  allow_comment: boolean;
  allow_duet: boolean;
  allow_stitch: boolean;
  /** Promotes the business's own brand ("Your brand"). */
  brand_organic: boolean;
  /** A paid partnership for a third party ("Branded content"); never private. */
  brand_content: boolean;
}

/** TikTok creator_info for the publish dialog, read each time a TikTok account is picked. */
export interface TikTokCreatorInfo {
  nickname: string;
  username: string;
  avatar_url: string;
  privacy_level_options: TikTokPrivacy[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number;
  /** TikTok has not finished its check of MarketFlow: the video goes to the TikTok inbox, note says so. */
  unaudited?: boolean;
  note?: string;
}

export const TIKTOK_PRIVACY_LABEL: Record<TikTokPrivacy, string> = {
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Friends",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};

/** The calendar table query: numbered pages (shared pagination) with filters, newest first for the past. */
export interface JobTableQuery {
  from: string;
  to: string;
  page: number;
  limit: number;
  order: "asc" | "desc";
  q?: string;
  status?: string;
  platform?: string;
  account_id?: string;
}

export interface JobTablePage {
  data: PublishJob[];
  total: number;
  limit: number;
  page: number;
  hasMore: boolean;
  /** Posts in each status for the window and every filter but status. */
  counts: Partial<Record<JobStatus, number>>;
}

export interface JobPage {
  data: PublishJob[];
  next_cursor?: string;
  has_more: boolean;
}

/** What a finished video is posted with (marketflow-api publishing.PostPlan). */
/**
 * One channel a post goes to, with the rendition it gets (the original, the 9:16 copy linked to
 * the same ad, or a picture fitted to Instagram's frame) and the caption's length as that channel
 * counts it against its limit (0 or missing: no documented limit).
 */
export interface PlannedPost {
  connected_account_id: string;
  platform: Platform;
  display_name: string;
  at?: string;
  note?: string;
  rendition?: { kind: "original" | "vertical_copy" | "fitted"; width?: number; height?: number };
  text_length?: number;
  text_limit?: number;
}

export interface PostPlan {
  caption: string;
  ai_generated: boolean;
  best_time: boolean;
  timezone: string;
  posts: PlannedPost[];
  skipped: { display_name: string; reason: string }[];
  /** What posting the owner's own upload costs (only on an uploaded video or poster). */
  upload_post?: UploadPostQuote;
}

/**
 * What posting an owner's own uploaded video or poster costs (marketflow-api
 * publishing.UploadPostQuote): AI credits for each platform on a plan that does not include it.
 */
export interface UploadPostQuote {
  credits_per_platform: number;
  /** The plan includes posting uploads: nothing is charged. */
  included: boolean;
  /** The platforms still to be charged (one already posted to costs nothing again). */
  platforms: Platform[];
  credits: number;
  /** Spendable AI credits, -1 when there is no limit or it could not be read. */
  balance: number;
  enough: boolean;
  upgrade_path: string;
}

/**
 * The accounts the Post dialog starts with: the plan's, without TikTok, whose audience the person
 * must choose themselves (TikTok's posting guidelines).
 */
export function presetAccounts(plan: PostPlan | undefined): string[] {
  return (plan?.posts ?? []).filter((p) => p.platform !== "tiktok").map((p) => p.connected_account_id);
}

export const publishingApi = {
  postPlan: (versionId: string) => apiClient.get<PostPlan>(`${base}/post-plan`, { params: { version_id: versionId } }).then((r) => r.data),
  /** What posting an upload costs on the plan (without a version: the price before uploading). */
  uploadQuote: (params: { version_id?: string; platforms?: Platform[] } = {}) =>
    apiClient
      .get<UploadPostQuote>(`${base}/upload-quote`, {
        params: { version_id: params.version_id, platforms: params.platforms?.length ? params.platforms.join(",") : undefined },
      })
      .then((r) => r.data),
  accounts: () => apiClient.get<{ data: PublishAccount[] }>(`${base}/accounts`).then((r) => r.data.data),
  tiktokCreatorInfo: (accountId: string) =>
    apiClient.get<TikTokCreatorInfo>(`${base}/accounts/${accountId}/tiktok-creator-info`).then((r) => r.data),
  schedule: (data: ScheduleInput) => apiClient.post<{ data: PublishJob[] }>(`${base}/jobs`, data).then((r) => r.data.data),
  /** Starts the video's 9:16 copy in the background; preparing says whether one is needed. */
  prepare: (assetId: string) =>
    apiClient.post<{ preparing: boolean }>(`${base}/assets/${assetId}/prepare`).then((r) => r.data),
  list: (params: { from: string; to: string; status?: JobStatus; cursor?: string }) =>
    apiClient.get<JobPage>(`${base}/jobs`, { params: { ...params, limit: 50 } }).then((r) => r.data),
  /** The calendar table: one numbered page with its total. */
  table: (params: JobTableQuery) =>
    apiClient
      .get<JobTablePage>(`${base}/jobs`, { params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v !== undefined)) })
      .then((r) => r.data),
  /** A post that has not started gets a new caption. */
  update: (id: string, caption: string) => apiClient.patch<PublishJob>(`${base}/jobs/${id}`, { caption }).then((r) => r.data),
  /** Removes the post record for good (a post on the platform stays there). */
  remove: (id: string) => apiClient.delete(`${base}/jobs/${id}`).then(() => undefined),
  cancel: (id: string) => apiClient.post<PublishJob>(`${base}/jobs/${id}/cancel`).then((r) => r.data),
  retry: (id: string) => apiClient.post<PublishJob>(`${base}/jobs/${id}/retry`).then((r) => r.data),
  /** bestTime moves it to its platform's next best-time window at or after scheduledAt (server-side, the posting plan). */
  move: (id: string, scheduledAt: string, bestTime = false) =>
    apiClient.post<PublishJob>(`${base}/jobs/${id}/move`, { scheduled_at: scheduledAt, best_time: bestTime || undefined }).then((r) => r.data),
  /** Changes a posted YouTube video's "made for kids" setting on YouTube. */
  setAudience: (id: string, madeForKids: boolean) =>
    apiClient.post<PublishJob>(`${base}/jobs/${id}/audience`, { made_for_kids: madeForKids }).then((r) => r.data),
  /** Deletes a published post from its platform; repeating it answers the same job. */
  deleteFromPlatform: (id: string) => apiClient.post<PublishJob>(`${base}/jobs/${id}/delete-from-platform`).then((r) => r.data),
  /** The posting plan: best-time windows and cadence per platform (marketflow-api postingplan). */
  bestTimes: () => apiClient.get<BestTimes>(`${base}/best-times`).then((r) => r.data),
  /** Saves the business's own windows or cadence; a platform set to null goes back to the default. */
  saveBestTimes: (data: BestTimesUpdate) => apiClient.put<BestTimes>(`${base}/best-times`, data).then((r) => r.data),
};

/** A span of local time: days are "weekdays", "weekend", "daily" or a list like "mon,wed,fri". */
export interface PostingWindow {
  days: string;
  start: string;
  end: string;
}

export interface PostingCadence {
  count: number;
  per: "week" | "month";
}

export type PlanSource = "default" | "platform" | "tenant";

export interface BestTimesPlatform {
  windows: PostingWindow[];
  windows_source: PlanSource;
  cadence: PostingCadence;
  cadence_source: PlanSource;
  next_best_time: string;
  booked: { week: number; month: number };
  due: boolean;
}

export interface BestTimes {
  timezone: string;
  /** What a business that set nothing gets. */
  best_time_default?: boolean;
  platforms: Record<Platform, BestTimesPlatform>;
  defaults: { windows: Record<Platform, PostingWindow[]>; cadence: Record<Platform, PostingCadence> };
}

export interface BestTimesUpdate {
  windows?: Partial<Record<Platform, PostingWindow[] | null>>;
  cadence?: Partial<Record<Platform, PostingCadence | null>>;
}

const DAYS_LABEL: Record<string, string> = { weekdays: "Weekdays", weekend: "Weekends", daily: "Every day" };

/** "Weekdays 12:00 to 14:00". */
export function windowLabel(w: PostingWindow): string {
  const days = DAYS_LABEL[w.days] ?? w.days.split(",").map((d) => d.trim().slice(0, 1).toUpperCase() + d.trim().slice(1, 3)).join(", ");
  return `${days} ${w.start} to ${w.end}`;
}

/** "3 a week". */
export function cadenceLabel(c: PostingCadence): string {
  return c.count === 0 ? "No posts" : `${c.count} a ${c.per}`;
}

export const PLATFORM_LABEL: Record<Platform, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
  tiktok: "TikTok",
  google_business: "Google Business Profile",
};

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  pending: "Scheduled",
  uploading: "Uploading",
  processing: "Processing",
  published: "Posted",
  failed: "Failed",
  cancelled: "Cancelled",
  deleted_on_platform: "Deleted from platform",
};

/** The status as the calendar says it, with what it waits for. */
export function jobStatusLabel(j: Pick<PublishJob, "status" | "preparing" | "waiting_in_tiktok">): string {
  if (j.waiting_in_tiktok) return "Press Post in TikTok";
  if (j.preparing) return "Preparing 9:16 version";
  return JOB_STATUS_LABEL[j.status];
}

/** Caption limits the platforms document; the server checks them again before posting. */
export const CAPTION_LIMIT = 2200;
