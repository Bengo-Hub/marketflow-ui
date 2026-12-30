// Loads the public embeddable widget (public/widget/chat.js) into jsdom and checks that values
// from the embedding page and from answers cannot inject markup, styles or remote images.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const source = readFileSync(resolve(process.cwd(), "public/widget/chat.js"), "utf8");

function loadWidget(data: Record<string, string>): ShadowRoot {
  const script = document.createElement("script");
  for (const [k, v] of Object.entries(data)) script.setAttribute(`data-${k}`, v);
  document.body.appendChild(script);
  Object.defineProperty(document, "currentScript", { value: script, configurable: true });
  new Function(source)();
  const host = document.getElementById("vera-root");
  if (!host?.shadowRoot) throw new Error("widget did not mount");
  return host.shadowRoot;
}

async function ask(shadow: ShadowRoot, answer: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ "Content-Type": "application/json" }),
      body: null,
      json: async () => ({ response: answer }),
    })),
  );
  const input = shadow.getElementById("vera-input") as HTMLInputElement;
  input.value = "What do you sell?";
  shadow.getElementById("vera-form")!.dispatchEvent(new Event("submit", { cancelable: true }));
  await vi.waitFor(() => expect(shadow.querySelector(".msg.bot")).not.toBeNull());
  return shadow.querySelector(".msg.bot") as HTMLElement;
}

beforeEach(() => {
  delete (window as unknown as { __veraLoaded?: boolean }).__veraLoaded;
  document.body.innerHTML = "";
  sessionStorage.clear();
  // The widget reads its config at load; no test reaches the network.
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })));
});

/** Answers the widget's config read with cfg (null: the read fails). */
function stubConfig(cfg: Record<string, unknown> | null) {
  const fetchMock = vi.fn(async () => {
    if (cfg === null) throw new TypeError("network down");
    return { ok: true, status: 200, json: async () => cfg };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("chat widget white label", () => {
  it("hides Powered by Codevertex when the plan includes white label", async () => {
    const fetchMock = stubConfig({ white_label: true });
    const shadow = loadWidget({ tenant: "acme-shop" });
    const badge = shadow.querySelector(".powered") as HTMLElement;
    expect(badge.hidden).toBe(true); // never flashed while the answer is on its way
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain("/api/v1/public/widget-config?tenant=acme-shop");
    await new Promise((r) => setTimeout(r, 0));
    expect(badge.hidden).toBe(true);
  });

  it("shows the badge when the plan has no white label", async () => {
    stubConfig({ white_label: false });
    const shadow = loadWidget({ tenant: "cafe" });
    const badge = shadow.querySelector(".powered") as HTMLElement;
    await vi.waitFor(() => expect(badge.hidden).toBe(false));
    expect(badge.textContent).toContain("Powered by");
  });

  it("shows the badge when the config cannot be read", async () => {
    stubConfig(null);
    const shadow = loadWidget({ tenant: "cafe" });
    const badge = shadow.querySelector(".powered") as HTMLElement;
    await vi.waitFor(() => expect(badge.hidden).toBe(false));
  });

  it("ignores a white_label value that is not exactly true", async () => {
    stubConfig({ white_label: "yes" });
    const shadow = loadWidget({ tenant: "cafe" });
    const badge = shadow.querySelector(".powered") as HTMLElement;
    await vi.waitFor(() => expect(badge.hidden).toBe(false));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("chat widget", () => {
  it("shows the tenant name as text, never as markup", () => {
    const shadow = loadWidget({ tenant: "cafe", subtitle: '<img src=x onerror="alert(1)">Cafe & Co' });
    const sub = shadow.querySelector(".hdr-sub")!;
    expect(sub.querySelector("img")).toBeNull();
    expect(sub.textContent).toContain('<img src=x onerror="alert(1)">Cafe & Co');
    const welcome = shadow.querySelector(".welcome-sub")!;
    expect(welcome.querySelector("img")).toBeNull();
  });

  it("escapes the widget title in the cafe subtitle", () => {
    const shadow = loadWidget({ "business-type": "cafe", "widget-title": "<b>Loft</b>" });
    const sub = shadow.querySelector(".hdr-sub")!;
    expect(sub.querySelector("b")).toBeNull();
    expect(sub.textContent).toContain("<b>Loft</b>");
  });

  it("only accepts hex colours", () => {
    const shadow = loadWidget({ "primary-color": "red;}*{visibility:hidden}", "accent-color": "#7C3AED" });
    const css = shadow.querySelector("style")!.textContent || "";
    expect(css).not.toContain("visibility:hidden");
    expect(css).toContain("#EC4899");
    expect(css).toContain("#7C3AED");
  });

  it("drops a javascript: call link and strips the WhatsApp number to digits", () => {
    const shadow = loadWidget({ "call-url": "javascript:alert(1)", whatsapp: '254712345678"><b>x' });
    const hrefs = Array.from(shadow.querySelectorAll("a")).map((a) => a.getAttribute("href") || "");
    expect(hrefs.some((h) => h.startsWith("javascript"))).toBe(false);
    expect(hrefs).toContain("https://wa.me/254712345678");
  });

  it("loads answer images only from allowed hosts", async () => {
    const shadow = loadWidget({ tenant: "cafe" });
    const bubble = await ask(
      shadow,
      [
        "![menu](https://media.codevertexafrica.com/menu.png)",
        "![api](https://marketflowai.codevertexafrica.com/files/a.png)",
        `![local](${window.location.origin}/logo.png)`,
        "![tracker](https://evil.example/pixel.png?u=1)",
      ].join("\n\n"),
    );
    const srcs = Array.from(bubble.querySelectorAll("img")).map((i) => i.getAttribute("src"));
    expect(srcs).toEqual([
      "https://media.codevertexafrica.com/menu.png",
      "https://marketflowai.codevertexafrica.com/files/a.png",
      `${window.location.origin}/logo.png`,
    ]);
    expect(bubble.innerHTML).not.toContain("evil.example");
    expect(bubble.querySelector(".img-off")?.textContent).toBe("tracker");
  });

  it("still escapes markup in answers", async () => {
    const shadow = loadWidget({ tenant: "cafe" });
    const bubble = await ask(shadow, '<img src=x onerror="alert(1)"> **bold**');
    expect(bubble.querySelector("img")).toBeNull();
    expect(bubble.querySelector("strong")?.textContent).toBe("bold");
  });
});

describe("chat widget opener", () => {
  it("opens from a button on the page marked data-vera-open", () => {
    const shadow = loadWidget({ tenant: "acme-shop" });
    const opener = document.createElement("button");
    opener.setAttribute("data-vera-open", "");
    opener.innerHTML = "<span>Chat with Acme AI</span>";
    document.body.appendChild(opener);
    expect(shadow.querySelector(".panel")?.classList.contains("open")).toBe(false);
    (opener.firstElementChild as HTMLElement).click();
    expect(shadow.querySelector(".panel")?.classList.contains("open")).toBe(true);
  });
});

describe("chat widget header contacts", () => {
  it("shows one animated call and WhatsApp button for a single number", () => {
    const shadow = loadWidget({ tenant: "cafe", whatsapp: "254712345678", phone: "+254712345678" });
    const wa = shadow.querySelector(".hdr-wa") as HTMLAnchorElement;
    const call = shadow.querySelector(".hdr-call") as HTMLAnchorElement;
    expect(wa.getAttribute("href")).toBe("https://wa.me/254712345678");
    expect(wa.querySelector(".wa-pop")).not.toBeNull();
    expect(call.getAttribute("href")).toBe("tel:+254712345678");
  });

  it("lists every number from the config when there are several", async () => {
    stubConfig({
      contacts: [
        { label: "Urban Loft", phone: "+254712345678", whatsapp: "+254712345678" },
        { label: "Westlands", phone: "+254700111222", whatsapp: "+254700111222" },
      ],
    });
    const shadow = loadWidget({ tenant: "urban-loft" });
    await vi.waitFor(() => expect(shadow.querySelector("button.hdr-call")).not.toBeNull());
    (shadow.querySelector("button.hdr-wa") as HTMLButtonElement).click();
    const sheet = shadow.getElementById("vera-csheet")!;
    expect(sheet.hidden).toBe(false);
    const hrefs = Array.from(sheet.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["tel:+254712345678", "https://wa.me/254712345678", "tel:+254700111222", "https://wa.me/254700111222"]);
  });
});

// Forms follow the visitor's own words and the server's intent, never words in the answer
// (7 December 2026: an existing registry owner asking for help was saved as a new lead because the
// answer said "contact" and "call").
async function askAs(shadow: ShadowRoot, question: string, answer: string, intent?: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ "Content-Type": "application/json" }),
      body: null,
      json: async () => (intent ? { result: { response: answer, intent } } : { response: answer }),
    })),
  );
  const input = shadow.getElementById("vera-input") as HTMLInputElement;
  input.value = question;
  shadow.getElementById("vera-form")!.dispatchEvent(new Event("submit", { cancelable: true }));
  await vi.waitFor(() => expect(shadow.querySelector(".msg.bot")).not.toBeNull());
}

describe("chat widget forms", () => {
  it("opens no lead form when only the answer mentions contacting or calling", async () => {
    const shadow = loadWidget({ tenant: "hadia" });
    await askAs(shadow, "How do I add gifts to my registry?", "Open your registry and tap Add a gift. You can also contact us or call our team.");
    expect(shadow.querySelector(".vera-form")).toBeNull();
  });

  it("offers help, not a lead form, to someone who cannot access their registry", async () => {
    const shadow = loadWidget({ tenant: "hadia" });
    await askAs(shadow, "I can't access my gift registry", "Sorry to hear that. Our team can help.");
    const form = shadow.querySelector(".vera-form");
    expect(form).not.toBeNull();
    expect(form!.textContent).toContain("Get help");
    expect(form!.textContent).not.toContain("Send a Message");
  });

  // 22 Dec 2026: "To apply for an attachment" opened the course form and the applicant became a lead.
  it("opens no form for someone asking for an attachment", async () => {
    const shadow = loadWidget({ tenant: "codevertex", "business-type": "codevertex" });
    await askAs(shadow, "To apply for an attachment", "Applications are closed right now.");
    expect(shadow.querySelector(".vera-form")).toBeNull();
  });

  it("opens no form when the server says the visitor is an applicant", async () => {
    const shadow = loadWidget({ tenant: "codevertex", "business-type": "codevertex" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ "Content-Type": "application/json" }),
        body: null,
        json: async () => ({ result: { response: "Got it, January works.", intent: "applicant" } }),
      })),
    );
    const input = shadow.getElementById("vera-input") as HTMLInputElement;
    input.value = "I want to enroll from January";
    shadow.getElementById("vera-form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(shadow.querySelector(".msg.bot")).not.toBeNull());
    expect(shadow.querySelector(".vera-form")).toBeNull();
  });

  it("sends the visitor's words and the chat with an enrollment lead", async () => {
    const shadow = loadWidget({ tenant: "codevertex", "business-type": "codevertex" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ "Content-Type": "application/json" }),
        body: null,
        json: async () => ({ session_id: "5b0c1f4e-7d1e-4c55-9a51-3f3f0d0b7a10", result: { response: "Sure, the CCNA class runs part time." } }),
      })),
    );
    const input = shadow.getElementById("vera-input") as HTMLInputElement;
    input.value = "Hi, we can enroll but for part time";
    shadow.getElementById("vera-form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(shadow.querySelector(".vera-form")).not.toBeNull());

    const form = shadow.querySelector(".vera-form")!;
    (form.querySelector("#vf-name") as HTMLInputElement).value = "David Otieno";
    (form.querySelector("#vf-email") as HTMLInputElement).value = "david@example.com";
    (form.querySelector("#vf-phone") as HTMLInputElement).value = "0712 345 678";
    const posted = vi.fn<(url: string, init?: RequestInit) => Promise<unknown>>(async () => ({ ok: true, status: 201, json: async () => ({ id: "lead-1" }) }));
    vi.stubGlobal("fetch", posted);
    (form.querySelector(".vf-submit") as HTMLButtonElement).click();
    await vi.waitFor(() => expect(posted).toHaveBeenCalled());
    const [url, init] = posted.mock.calls[0];
    expect(url).toContain("/api/v1/public/leads");
    const body = JSON.parse(String(init?.body));
    expect(body.message).toBe("Hi, we can enroll but for part time");
    expect(body.session_id).toBe("5b0c1f4e-7d1e-4c55-9a51-3f3f0d0b7a10");
  });

  it("still offers the message form when the visitor asks to talk to someone", async () => {
    const shadow = loadWidget({ tenant: "acme-shop" });
    await askAs(shadow, "Can I talk to someone about prices?", "Sure.");
    expect(shadow.querySelector(".vera-form")?.textContent).toContain("Send a Message");
  });
});

// 29 and 30 Dec 2026, a Forever business's page: visitors who pressed "Book a call" got the help
// ticket form, "learn" opened the join form, and nobody became a lead.
describe("chat widget forms on a Forever business's page", () => {
  const page = { tenant: "demo-aloe", "business-type": "flp" };
  const cases: { ask: string; intent?: string; form: string | null }[] = [
    { ask: "Book a call", intent: "book_call", form: "Book a Call" },
    { ask: "Book a call", intent: "escalate", form: "Book a Call" },
    { ask: "Please call me tomorrow", form: "Book a Call" },
    { ask: "Can I talk to a person?", intent: "escalate", form: "Send a Message" },
    { ask: "Send us a message", form: "Send a Message" },
    { ask: "My order arrived broken, can I talk to someone?", intent: "escalate", form: "Get help" },
    { ask: "I want to join", form: "Join the Business" },
    { ask: "Nataka kujiunga", form: "Join the Business" },
    { ask: "How do I learn more about the aloe gel?", form: null },
    { ask: "How does the business work?", intent: "business_opp", form: null },
    { ask: "gshsj hdhd", intent: "unclear", form: null },
  ];
  for (const c of cases) {
    it(`"${c.ask}"${c.intent ? ` (${c.intent})` : ""} opens ${c.form ?? "no form"}`, async () => {
      const shadow = loadWidget(page);
      await askAs(shadow, c.ask, "Sure.", c.intent);
      const form = shadow.querySelector(".vera-form");
      if (c.form === null) expect(form).toBeNull();
      else expect(form?.textContent).toContain(c.form);
    });
  }

  it("fills in the phone number the visitor already typed", async () => {
    const shadow = loadWidget(page);
    await askAs(shadow, "Call me on 0712 345 678 please", "Sure.", "book_call");
    expect((shadow.querySelector("#vf-phone") as HTMLInputElement).value).toBe("0712 345 678");
  });

  it("says the business's name once when the assistant carries that name", async () => {
    const shadow = loadWidget({ ...page, "widget-title": "Amani Aloe" });
    await askAs(shadow, "Hi", "Hi, I am Vera from Amani Aloe. Our Aloe Vera Gel is in stock.");
    const said = shadow.querySelector(".msg.bot")!.textContent;
    expect(said).toContain("I am Amani Aloe. Our Aloe Vera Gel");
  });
});
