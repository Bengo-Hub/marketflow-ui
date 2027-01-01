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
  localStorage.clear();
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
    { ask: "Book a call", intent: "book_call", form: "Book a call" },
    { ask: "Book a call", intent: "escalate", form: "Book a call" },
    { ask: "Please call me tomorrow", form: "Book a call" },
    { ask: "Can I talk to a person?", intent: "escalate", form: "Send a Message" },
    { ask: "Send us a message", form: "Send a Message" },
    { ask: "My order arrived broken, can I talk to someone?", intent: "escalate", form: "Get help" },
    { ask: "I want to join", form: "Join the business" },
    { ask: "Nataka kujiunga", form: "Join the business" },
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

});

// Owner, 1 January 2027: "I'm Herine Health & Glow" makes no sense, a person speaks for the business.
describe("chat widget introduction", () => {
  const amani = { tenant: "demo-aloe", "widget-title": "Amani Health & Glow", subtitle: "Amani Health & Glow" };
  const hello = (s: ShadowRoot) => [s.querySelector(".greeting")!.textContent, s.querySelector(".welcome-title")!.textContent];

  it("introduces the person the page names, and shows the business once", async () => {
    const shadow = loadWidget({ ...amani, speaker: "Amani", "speaker-line": "Amani from Health & Glow" });
    expect(hello(shadow)).toEqual(["Hi! I'm Amani from Health & Glow. How can I help?", "Hello! I'm Amani from Health & Glow"]);
    expect(shadow.querySelector(".hdr-name")!.textContent).toBe("Amani Health & Glow");
    expect(shadow.querySelector(".hdr-sub")!.textContent).toBe("Online");
    expect((shadow.getElementById("vera-input") as HTMLInputElement).placeholder).toBe("Ask Amani anything…");
    expect(shadow.querySelector("[aria-label='Chat with Amani Health & Glow']")).not.toBeNull();
    const said = await ask(shadow, "Hi, I'm Vera from Amani Health & Glow. Our Aloe Vera Gel is in stock at Amani Health & Glow.");
    expect(said.textContent).toContain("I'm Amani from Health & Glow. Our Aloe Vera Gel is in stock at Amani Health & Glow.");
  });

  it("takes the person from the server on a site that names none", async () => {
    stubConfig({ name: "The Corner Cafe", assistant: { name: "Zuri", line: "Zuri from The Corner Cafe" } });
    const shadow = loadWidget({ tenant: "corner-cafe", "widget-title": "Corner" });
    expect(hello(shadow)[1]).toBe("Hello! I'm Vera from Corner");
    await vi.waitFor(() => expect(hello(shadow)[1]).toBe("Hello! I'm Zuri from The Corner Cafe"));
    expect(hello(shadow)[0]).toBe("Hi! I'm Zuri from The Corner Cafe. How can I help?");
  });

  it("is Vera from the business when nobody is named", async () => {
    const shadow = loadWidget({ tenant: "corner-cafe", "widget-title": "Corner Cafe" });
    expect(hello(shadow)[0]).toBe("Hi! I'm Vera from Corner Cafe. How can I help?");
    const said = await ask(shadow, "I am Vera from Corner Cafe. We open at 8.");
    expect(said.textContent).toContain("I am Vera from Corner Cafe. We open at 8.");
  });

  it("stays Vera for Codevertex and for the signed-in team", () => {
    expect(hello(loadWidget({ tenant: "codevertex", mode: "platform" }))[0]).toBe("Hi! I'm Vera from Codevertex Africa. How can I help?");
    delete (window as unknown as { __veraLoaded?: boolean }).__veraLoaded;
    document.body.innerHTML = "";
    expect(hello(loadWidget({ tenant: "corner-cafe", "user-id": "u1", speaker: "Zuri", "speaker-line": "Zuri from Corner" }))[0])
      .toBe("Hi! I'm Vera. How can I help?");
  });

  it("shows the introduction as text, never as markup, and only for the name it gives", () => {
    const shadow = loadWidget({ ...amani, speaker: "Amani", "speaker-line": "Amani from <img src=x onerror=alert(1)>" });
    expect(shadow.querySelector(".welcome-title img")).toBeNull();
    delete (window as unknown as { __veraLoaded?: boolean }).__veraLoaded;
    document.body.innerHTML = "";
    expect(hello(loadWidget({ ...amani, speaker: "Amani", "speaker-line": "Somebody else" }))[1]).toBe("Hello! I'm Vera from Amani Health & Glow");
  });
});

// 31 December 2026: a visitor who asked for a price or a town got a question back ("what's your
// number?") and nothing to answer it with. The server names the next step (marketflow-ai
// internal/rag/closing.go) and the window opens it.
describe("chat widget next step", () => {
  const page = { tenant: "demo-aloe", "business-type": "flp" };
  const form = {
    key: "price_and_delivery", title: "Get the full price to your town", benefit: "I'll send you the total with the best courier.", button: "Send me the total",
    done: "Thank you! The total comes to you on {phone}.", ask: { name: "wants", label: "Which product, and your town", placeholder: "e.g. aloe gel, Kisumu" },
    value: "Toothgel, Kisumu", privacy: "https://example.com/privacy",
  };
  const video = { url: "https://www.youtube.com/watch?v=abcdefghijk", title: "See how it works" };

  // The window takes one message every two seconds: each question here comes five seconds later.
  const realNow = Date.now.bind(Date);
  let later = 0;
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Sends a question; the answer streams back with these events, as marketflow-ai sends them. */
  async function stream(shadow: ShadowRoot, question: string, answer: string, meta: Record<string, unknown>, late?: unknown) {
    const events = [{ type: "meta", data: { session_id: "5b0c1f4e-7d1e-4c55-9a51-3f3f0d0b7a10", ...meta } }, { type: "delta", content: answer }];
    const lines = [...events, ...(late === undefined ? [] : [{ type: "next", data: late }])].map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");
    const mock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response(`${lines}data: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream" } }));
    vi.stubGlobal("fetch", mock);
    later += 5000;
    vi.spyOn(Date, "now").mockImplementation(() => realNow() + later);
    const before = shadow.querySelectorAll(".msg.bot .msg-tools").length;
    (shadow.getElementById("vera-input") as HTMLInputElement).value = question;
    shadow.getElementById("vera-form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(shadow.querySelectorAll(".msg.bot .msg-tools").length).toBe(before + 1));
    await vi.waitFor(() => expect((shadow.querySelector("#vera-form button[type=submit]") as HTMLButtonElement).disabled).toBe(false));
    return JSON.parse(String(mock.mock.calls[0][1]?.body));
  }
  const fill = (shadow: ShadowRoot, values: Record<string, string>) => {
    for (const [k, v] of Object.entries(values)) (shadow.querySelector(`#vf-${k}`) as HTMLInputElement).value = v;
  };

  it("opens the form with what the visitor said and sends it with the step's name", async () => {
    const shadow = loadWidget(page);
    const sent = await stream(shadow, "How much is the toothgel to Kisumu?", "It is KES 1,372.", { intent: "product_qa", next: { topic: "buy", form } });
    expect(sent.no_form).toBeUndefined();
    const box = shadow.querySelector(".vera-form")!;
    expect(box.textContent).toContain(form.title);
    expect(box.textContent).toContain(form.benefit);
    expect(box.querySelector("label.vf-label")?.textContent).toBe(form.ask.label);
    expect((shadow.querySelector("#vf-ask") as HTMLInputElement).value).toBe("Toothgel, Kisumu");
    expect((shadow.querySelector("#vf-whatsapp_consent") as HTMLInputElement).checked).toBe(true);
    expect(box.querySelector(".vf-note")?.textContent).toContain("on WhatsApp too while the box is ticked");
    expect(box.querySelector(".vf-note a")?.getAttribute("href")).toBe(form.privacy);

    const posted = vi.fn<(url: string, init?: RequestInit) => Promise<unknown>>(async () => ({ ok: true, status: 201, json: async () => ({ id: "l" }) }));
    vi.stubGlobal("fetch", posted);
    fill(shadow, { name: "Jane Doe", email: "jane@example.com" });
    (box.querySelector(".vf-submit") as HTMLButtonElement).click();
    expect(box.textContent).toContain("Please fill in: Phone / WhatsApp"); // email and phone on every form
    expect(posted).not.toHaveBeenCalled();
    fill(shadow, { phone: "0712 345 678" });
    (box.querySelector(".vf-submit") as HTMLButtonElement).click();
    await vi.waitFor(() => expect(shadow.querySelector(".vera-form")).toBeNull());
    const body = JSON.parse(String(posted.mock.calls[0][1]?.body));
    expect(body).toMatchObject({ source: "vera_widget_next", answers: { step: "price_and_delivery", wants: "Toothgel, Kisumu" }, whatsapp_consent: true, whatsapp_preselected: true, session_id: "5b0c1f4e-7d1e-4c55-9a51-3f3f0d0b7a10" });
    const bubbles = shadow.querySelectorAll(".msg.bot");
    expect(bubbles[bubbles.length - 1].textContent).toContain("The total comes to you on 0712 345 678.");

    // Sent once: the server is told, and nothing opens by itself any more.
    const next = await stream(shadow, "And the lotion?", "It is KES 2,374.", { intent: "product_qa", next: { topic: "buy", form } });
    expect(next.no_form).toBe(true);
    expect(shadow.querySelector(".vera-form")).toBeNull();
  });

  it("does not bring a closed form back, but keeps the way open for someone who asks", async () => {
    const shadow = loadWidget(page);
    await stream(shadow, "How much is the toothgel?", "It is KES 1,372.", { intent: "product_qa", next: { topic: "buy", form } });
    (shadow.querySelector(".vera-form .vf-close") as HTMLButtonElement).click();
    expect((await stream(shadow, "ok, and the gelly?", "KES 2,374.", { intent: "product_qa", next: { topic: "buy", form } })).no_form).toBe(true);
    expect(shadow.querySelector(".vera-form")).toBeNull();
    await stream(shadow, "How do I join?", "Happy to have you.", { intent: "recruitment" });
    expect(shadow.querySelector(".vera-form")).toBeNull();
    const chip = [...shadow.querySelectorAll<HTMLButtonElement>("button.chip")].find((b) => b.textContent === "Join the business")!;
    chip.click();
    expect(shadow.querySelector(".vera-form")?.textContent).toContain("Join the business");
    (shadow.querySelector(".vera-form .vf-close") as HTMLButtonElement).click();
    await stream(shadow, "Please call me", "Of course.", { intent: "book_call" });
    expect(shadow.querySelector(".vera-form")?.textContent).toContain("Book a call");
  });

  it("offers a choice when the step has one", async () => {
    const shadow = loadWidget(page);
    const pick = { ...form, key: "match", ask: { name: "wants", label: "What would you like to look after?", options: ["Skin and face", "Hair and body"] }, value: "" };
    await stream(shadow, "which one is good?", "Tell me more.", { intent: "product_qa", next: { topic: "advice", form: pick } });
    const select = shadow.querySelector("#vf-ask") as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(["", "Skin and face", "Hair and body"]);
    expect(select.value).toBe("");
  });

  it("plays the video in the chat after a tap and links the booking page", async () => {
    const shadow = loadWidget(page);
    await stream(shadow, "How does the business work?", "You join under us.", {
      intent: "business_opp", next: { topic: "business", video, call: { title: "Talk to a business owner", label: "Book a call", url: "https://example.com/book/amani" } },
    });
    const card = shadow.querySelector(".vera-video")!;
    expect(card.querySelector("iframe")).toBeNull(); // no player before the tap
    expect(card.querySelector("img")?.getAttribute("src")).toBe("https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg");
    expect(card.querySelector(".vv-foot a")?.getAttribute("href")).toBe(video.url);
    const go = shadow.querySelector(".vera-call .vc-go")!;
    expect([go.textContent, go.getAttribute("href")]).toEqual(["Book a call", "https://example.com/book/amani"]);
    expect(shadow.querySelector(".vera-form")).toBeNull();
    (card.querySelector("button") as HTMLButtonElement).click();
    const frame = card.querySelector("iframe")!;
    expect(frame.src).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/abcdefghijk\?autoplay=1/);
    // Asked again: the video that plays stays, and there is one button, not two.
    await stream(shadow, "and how does it work again?", "Like this.", { intent: "business_opp", next: { topic: "business", video, call: { label: "Book a call", url: "https://example.com/book/amani" } } });
    expect(shadow.querySelector(".vera-video iframe")).toBe(frame);
    expect(shadow.querySelectorAll(".vera-video")).toHaveLength(1);
    expect(shadow.querySelectorAll(".vera-call")).toHaveLength(1);
  });

  it("opens the call form where the business has no booking page, and never frames an unknown site", async () => {
    const shadow = loadWidget({ tenant: "acme-shop" });
    await stream(shadow, "how does it work", "Simple.", { next: { topic: "business", video: { url: "https://videos.example.com/a", title: "Tour" }, call: { title: "Talk to us", label: "Book a call" } } });
    expect(shadow.querySelector(".vera-video")).toBeNull();
    expect([...shadow.querySelectorAll("a.chip")].some((a) => a.getAttribute("href") === "https://videos.example.com/a")).toBe(true);
    (shadow.querySelector(".vera-call .vc-go") as HTMLButtonElement).click();
    expect(shadow.querySelector(".vera-form")?.textContent).toContain("Talk to us");
    const other = loadWidgetAgain({ tenant: "acme-two" });
    await stream(other, "how does it work", "Simple.", { next: { topic: "business", video: { url: "javascript:alert(1)" }, call: { label: "Book a call", url: "javascript:alert(1)" } } });
    expect(other.querySelector(".vera-body, #vera-body")!.innerHTML).not.toContain("javascript:");
  });

  it("opens the form for a promise the finished answer made", async () => {
    const shadow = loadWidget({ tenant: "acme-shop" });
    const confirm = { key: "confirm", title: "Where should I send it?", benefit: "B", button: "Send it to me", done: "It comes to {phone}.", ask: { name: "wants", label: "Anything to add?", placeholder: "Optional" } };
    await stream(shadow, "Where can I park?", "I'll confirm that for you.", { intent: "general" }, { form: confirm });
    expect(shadow.querySelector(".vera-form")?.textContent).toContain("Where should I send it?");
  });

  it("shows no product code and no case credits", async () => {
    const shadow = loadWidget(page);
    await stream(shadow, "aloe lips", "Here it is.", { products: [{ name: "Aloe Lips", product_code: "022", cc_value: 0.02, price: "KES 563", buy_url: "https://shop.example.com/1" }, { product_code: "061", cc_value: 0.1 }] });
    const text = [...shadow.querySelectorAll(".card")].map((c) => c.textContent).join(" ");
    expect(text).toContain("KES 563");
    expect(text).not.toMatch(/\bCC\b|022|061/);
  });

  function loadWidgetAgain(data: Record<string, string>) {
    delete (window as unknown as { __veraLoaded?: boolean }).__veraLoaded;
    document.getElementById("vera-root")?.remove();
    return loadWidget(data);
  }
});
