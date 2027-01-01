import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * public/sw.js kept every script for ever until 2027-01-01, so a returning visitor never got a newer
 * chat window (/widget/chat.js). The worker runs here on a small stand-in of its browser.
 */
const source = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");
const origin = "https://app.example";

type Entry = { url: string; res: Response };

class FakeCache {
  entries: Entry[] = [];
  async match(r: { url: string }) {
    return this.entries.find((e) => e.url === r.url)?.res.clone();
  }
  async put(r: { url: string }, res: Response) {
    this.entries = [...this.entries.filter((e) => e.url !== r.url), { url: r.url, res }];
  }
  async keys() {
    return this.entries.map((e) => ({ url: e.url }));
  }
  async delete(r: { url: string }) {
    this.entries = this.entries.filter((e) => e.url !== r.url);
  }
}

let stores: Map<string, FakeCache>;
let listeners: Record<string, (e: unknown) => void>;
const net = vi.fn();

beforeEach(() => {
  stores = new Map();
  listeners = {};
  net.mockReset();
  const caches = {
    open: async (k: string) => stores.get(k) ?? stores.set(k, new FakeCache()).get(k)!,
    keys: async () => [...stores.keys()],
    delete: async (k: string) => stores.delete(k),
  };
  const self = {
    addEventListener: (name: string, fn: (e: unknown) => void) => (listeners[name] = fn),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
    location: { origin },
  };
  new Function("self", "caches", "fetch", source)(self, caches, net);
});

/** One request through the worker: its answer, once the work behind it is done. */
async function ask(path: string) {
  let answer: Promise<Response> | undefined;
  const behind: Promise<unknown>[] = [];
  listeners.fetch({
    request: { method: "GET", mode: "no-cors", url: origin + path },
    respondWith: (p: Promise<Response>) => (answer = p),
    waitUntil: (p: Promise<unknown>) => behind.push(p),
  });
  const text = await (await answer)?.text();
  for (let i = 0; i < behind.length; i++) await behind[i];
  return text;
}

const says = (...words: string[]) => words.forEach((w) => net.mockResolvedValueOnce(new Response(w)));

describe("the service worker", () => {
  it("gives a returning visitor the newest chat window, and the copy without a network", async () => {
    says("old", "new");
    expect(await ask("/widget/chat.js")).toBe("old");
    expect(await ask("/widget/chat.js")).toBe("new");
    expect(net).toHaveBeenLastCalledWith(expect.objectContaining({ url: `${origin}/widget/chat.js` }), { cache: "no-cache" });
    net.mockRejectedValueOnce(new Error("offline"));
    expect(await ask("/widget/chat.js")).toBe("new");
  });

  it("keeps files with a hash in their name", async () => {
    says("chunk");
    expect(await ask("/_next/static/chunks/a1b2.js")).toBe("chunk");
    expect(await ask("/_next/static/chunks/a1b2.js")).toBe("chunk");
    expect(net).toHaveBeenCalledTimes(1);
  });

  it("shows a picture at once and has the newer one the next time", async () => {
    says("first", "second", "third");
    expect(await ask("/images/logo.png")).toBe("first");
    expect(await ask("/images/logo.png")).toBe("first");
    expect(await ask("/images/logo.png")).toBe("second");
  });

  it("does not keep an error, and leaves the API alone", async () => {
    net.mockResolvedValueOnce(new Response("gone", { status: 404 }));
    await ask("/_next/static/x.js");
    says("there");
    expect(await ask("/_next/static/x.js")).toBe("there");
    expect(await ask("/api/v1/leads")).toBeUndefined();
  });

  it("drops what an older version kept", async () => {
    stores.set("cv-offline-sw-v1-assets", new FakeCache());
    let done: Promise<unknown> | undefined;
    listeners.activate({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
    expect([...stores.keys()]).not.toContain("cv-offline-sw-v1-assets");
  });
});
