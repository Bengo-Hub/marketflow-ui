/**
 * One link into the Studio for every place media starts (item 38, owner 2026-12-03: a layman
 * never gets lost). The brief opens with the right tab ("make") and says where the owner came
 * from ("from"), so the page can tell them "Opened in the Studio from your team chat".
 */

export type StudioTab = "poster" | "video";
export type HandoffFrom = "team" | "templates" | "chat" | "whatsapp" | "autopilot" | "planner" | "form";

const FROM_LABEL: Record<HandoffFrom, string> = {
  team: "your marketing team",
  templates: "a template",
  chat: "your chat",
  whatsapp: "WhatsApp",
  autopilot: "the autopilot",
  planner: "the content planner",
  form: "the new ad form",
};

/**
 * The brief's Studio page. `path` may be the server's own studio_path ("/studio/<id>?make=video"),
 * which is kept as it is, with the owner's origin added.
 */
export function studioHref(orgSlug: string, briefOrPath: string, opts: { make?: StudioTab; from?: HandoffFrom } = {}): string {
  const raw = briefOrPath.startsWith("/studio/") ? briefOrPath : `/studio/${briefOrPath}`;
  const [path, query = ""] = raw.split("?");
  const q = new URLSearchParams(query);
  if (opts.make && !q.has("make")) q.set("make", opts.make);
  if (opts.from && !q.has("from")) q.set("from", opts.from);
  const s = q.toString();
  return `/${orgSlug}${path}${s ? `?${s}` : ""}`;
}

/** What a Studio link asked for; unknown values are ignored. */
export function readHandoff(params: { get(name: string): string | null } | null | undefined): { make?: StudioTab; from?: HandoffFrom } {
  const make = params?.get("make");
  const from = params?.get("from");
  return {
    make: make === "poster" || make === "video" ? make : undefined,
    from: from && from in FROM_LABEL ? (from as HandoffFrom) : undefined,
  };
}

/** "Opened in the Studio from your marketing team." */
export function handoffMessage(from: HandoffFrom): string {
  return `Opened in the Studio from ${FROM_LABEL[from]}. Follow the steps below; nothing is posted or paid for until you press.`;
}
