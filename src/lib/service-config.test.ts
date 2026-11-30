import { describe, expect, it } from "vitest";
import type { ServiceConfig } from "@/lib/api/admin";
import {
  CONFIG_SECTIONS,
  OTHER_SECTION_ID,
  filterGroups,
  groupSettings,
  labelFromKey,
  matchesSearch,
  sectionFor,
  type KnownSetting,
} from "./service-config-sections";
import {
  currencyFromKey,
  formatDuration,
  formatValue,
  prettyJson,
  splitList,
  summarizeJson,
  toggleBool,
  validateValue,
  valueKind,
} from "./service-config-values";

function row(key: string, value: string, extra: Partial<ServiceConfig> = {}): ServiceConfig {
  return {
    id: key,
    config_key: key,
    config_value: value,
    config_type: "string",
    is_secret: false,
    is_override: false,
    created_at: "",
    updated_at: "",
    ...extra,
  };
}

describe("sectionFor", () => {
  it("picks the longest matching prefix", () => {
    expect(sectionFor("ads.min_daily_budget.google").id).toBe("ad-budgets");
    expect(sectionFor("ads.auto_optimise.interval").id).toBe("ads-setup");
    expect(sectionFor("ads_setup.pixel_quiet").id).toBe("ads-setup");
    expect(sectionFor("google_ads.conversion_upload_api").id).toBe("ads-setup");
    expect(sectionFor("run_ads.days").id).toBe("run-ads");
    expect(sectionFor("endpoint_scan_status.auth-api").id).toBe("endpoint-discovery");
    expect(sectionFor("seed.campaign_template.flp").id).toBe("seed");
  });

  it("sends secrets to Secrets and unknown keys to Other", () => {
    expect(sectionFor("encryption_key").id).toBe("secrets");
    expect(sectionFor("lead_response.api_token", true).id).toBe("secrets");
    expect(sectionFor("brand_new.thing").id).toBe(OTHER_SECTION_ID);
  });

  it("has unique section ids and marks the service-written sections as system", () => {
    const ids = CONFIG_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(CONFIG_SECTIONS.filter((s) => s.system).map((s) => s.id)).toEqual(["learning", "endpoint-discovery", "seed"]);
  });
});

describe("labelFromKey", () => {
  it("drops the family and reads the rest", () => {
    expect(labelFromKey("run_ads.rule_of_thumb_kes")).toBe("Rule of thumb KES");
    expect(labelFromKey("ads.min_daily_budget.google")).toBe("Min daily budget (Google)");
    expect(labelFromKey("ads.auto_optimise.google_assets")).toBe("Auto optimise (Google assets)");
    expect(labelFromKey("run_ads.tiktok_min_daily_usd")).toBe("TikTok min daily USD");
    expect(labelFromKey("encryption_key")).toBe("Encryption key");
  });
});

describe("groupSettings", () => {
  const known: KnownSetting[] = [{ key: "creative.logo_every_scene", label: "Logo on every video scene", hint: "Small logo.", fallback: "true" }];

  it("groups rows, adds known settings without a row and puts system sections last", () => {
    const groups = groupSettings(
      [
        row("seed.campaign_template.flp", "done"),
        row("run_ads.days", "7"),
        row("run_ads.currency", "KES"),
        row("odd.key", "x"),
        row("encryption_key", "abc", { is_secret: true }),
      ],
      known,
    );
    expect(groups.map((g) => g.section.id)).toEqual(["run-ads", "creative", "secrets", OTHER_SECTION_ID, "seed"]);
    expect(groups[0].items.map((i) => i.key)).toEqual(["run_ads.currency", "run_ads.days"]);
    const builtin = groups[1].items[0];
    expect(builtin).toMatchObject({ label: "Logo on every video scene", source: "builtin", value: "true", kind: "bool" });
    expect(groups[2].items[0].kind).toBe("secret");
  });

  it("marks tenant overrides and counts them per section", () => {
    const groups = groupSettings([row("run_ads.days", "10", { is_override: true }), row("run_ads.tier", "basic")]);
    expect(groups[0].overrides).toBe(1);
    expect(groups[0].items.find((i) => i.key === "run_ads.days")?.source).toBe("override");
    expect(groups[0].items.find((i) => i.key === "run_ads.tier")?.source).toBe("platform");
  });

  it("uses a known setting's label and hint over the stored description", () => {
    const [g] = groupSettings([row("creative.logo_every_scene", "false", { description: "old" })], known);
    expect(g.items[0]).toMatchObject({ label: "Logo on every video scene", description: "Small logo.", source: "platform" });
  });
});

describe("search", () => {
  const groups = groupSettings([
    row("run_ads.days", "7", { description: "How many days an ad runs" }),
    row("lead_response.alert_window", "2h", { is_override: true }),
    row("encryption_key", "supersecretvalue", { is_secret: true }),
  ]);
  const items = groups.flatMap((g) => g.items);

  it("matches keys, labels and descriptions with every word", () => {
    expect(matchesSearch(items.find((i) => i.key === "run_ads.days")!, "ad runs")).toBe(true);
    expect(matchesSearch(items.find((i) => i.key === "run_ads.days")!, "ad weeks")).toBe(false);
    expect(matchesSearch(items.find((i) => i.key === "lead_response.alert_window")!, "Alert window")).toBe(true);
  });

  it("never matches on a secret's value", () => {
    expect(matchesSearch(items.find((i) => i.key === "encryption_key")!, "supersecret")).toBe(false);
  });

  it("filters groups and drops empty ones, with an overrides-only switch", () => {
    expect(filterGroups(groups, "days").map((g) => g.section.id)).toEqual(["run-ads"]);
    expect(filterGroups(groups, "", true).map((g) => g.section.id)).toEqual(["lead-response"]);
    expect(filterGroups(groups, "").length).toBe(groups.length);
  });
});

describe("valueKind and formatValue", () => {
  it("reads the type from the text and key", () => {
    expect(valueKind("")).toBe("empty");
    expect(valueKind("abc", { secret: true })).toBe("secret");
    expect(valueKind("on")).toBe("bool");
    expect(valueKind("TRUE")).toBe("bool");
    expect(valueKind("7.5")).toBe("number");
    expect(valueKind("300", { key: "run_ads.rule_of_thumb_kes" })).toBe("money");
    expect(valueKind("1h30m")).toBe("duration");
    expect(valueKind("300ms")).toBe("duration");
    expect(valueKind('{"a":1}')).toBe("json");
    expect(valueKind("[1,2]")).toBe("json");
    expect(valueKind("google,meta,tiktok")).toBe("list");
    expect(valueKind("Reinsurance Plaza, Nairobi CBD")).toBe("text");
    expect(valueKind("https://ads.google.com/billing")).toBe("url");
    expect(valueKind("{not json", { type: "json" })).toBe("json");
  });

  it("formats each kind for display", () => {
    expect(formatValue("off", "bool")).toBe("Off");
    expect(formatValue("yes", "bool")).toBe("On");
    expect(formatValue("12500", "number")).toBe("12,500");
    expect(formatValue("300", "money", "run_ads.rule_of_thumb_kes")).toBe("300 KES");
    expect(formatValue("24h", "duration")).toBe("24 hours");
    expect(formatValue("", "empty")).toBe("Empty");
    expect(formatValue('{"a":1,"b":2}', "json")).toBe("Object, 2 fields");
  });

  it("reads durations, lists, JSON and currencies", () => {
    expect(formatDuration("1h30m")).toBe("1 hour 30 minutes");
    expect(formatDuration("300ms")).toBe("300 ms");
    expect(formatDuration("1d")).toBe("1 day");
    expect(splitList("a, b,,c")).toEqual(["a", "b", "c"]);
    expect(summarizeJson("[1]")).toBe("List, 1 item");
    expect(prettyJson('{"a":[1]}')).toBe('{\n  "a": [\n    1\n  ]\n}');
    expect(prettyJson("{bad")).toBe("{bad");
    expect(currencyFromKey("run_ads.tiktok_min_daily_usd")).toBe("USD");
    expect(currencyFromKey("ads.min_daily_budget.google")).toBeNull();
  });
});

describe("toggleBool and validateValue", () => {
  it("flips in the value's own words", () => {
    expect(toggleBool("true")).toBe("false");
    expect(toggleBool("Off")).toBe("on");
    expect(toggleBool("no")).toBe("yes");
  });

  it("checks values by kind and requires one", () => {
    expect(validateValue("  ", "text")).toMatch(/Enter a value/);
    expect(validateValue('{"a":', "json")).toMatch(/^Not valid JSON/);
    expect(validateValue('{"a":1}', "json")).toBeNull();
    expect(validateValue("ten", "number")).toMatch(/number/);
    expect(validateValue("maybe", "bool")).toMatch(/true or false/);
    expect(validateValue("2 days", "duration")).toMatch(/duration/);
    expect(validateValue("48h", "duration")).toBeNull();
  });
});
