import { describe, expect, it } from "vitest";
import {
  buildUtmUrl,
  hasMacro,
  normalizeUtmValue,
  parseUtm,
  presets,
  stripUtm,
  toUtmQuery,
  validateUtm,
} from "../src/index.js";

describe("normalizeUtmValue", () => {
  it("trims, lower-cases and replaces spaces", () => {
    expect(normalizeUtmValue("  Diwali Sale 2026 ")).toBe("diwali_sale_2026");
  });

  it("honours options", () => {
    expect(normalizeUtmValue("Diwali Sale", { separator: "-" })).toBe("diwali-sale");
    expect(normalizeUtmValue("Diwali Sale", { lowercase: false, separator: null })).toBe("Diwali Sale");
  });

  it("leaves macros alone", () => {
    expect(normalizeUtmValue("Retarget {{AdSet.Name}} Q4")).toBe("retarget_{{AdSet.Name}}_q4");
    expect(normalizeUtmValue("{KeyWord}")).toBe("{KeyWord}");
  });
});

describe("buildUtmUrl", () => {
  it("adds UTM parameters", () => {
    expect(
      buildUtmUrl("https://shop.example.com/p/serum", {
        source: "Instagram",
        medium: "paid social",
        campaign: "Winter Glow",
      }),
    ).toBe(
      "https://shop.example.com/p/serum?utm_source=instagram&utm_medium=paid_social&utm_campaign=winter_glow",
    );
  });

  it("keeps other params and the hash, and replaces existing UTMs", () => {
    expect(
      buildUtmUrl("https://x.com/a?ref=nav&utm_source=old#reviews", { source: "email", medium: "newsletter" }),
    ).toBe("https://x.com/a?ref=nav&utm_source=email&utm_medium=newsletter#reviews");
  });

  it("keeps existing UTMs that aren't being set", () => {
    expect(buildUtmUrl("/a?utm_campaign=keep", { source: "x" })).toBe("/a?utm_campaign=keep&utm_source=x");
  });

  it("encodes special characters but not macros", () => {
    expect(buildUtmUrl("https://x.com", { campaign: "50% off & more", content: "{{ad.name}}" })).toBe(
      "https://x.com?utm_campaign=50%25_off_%26_more&utm_content={{ad.name}}",
    );
  });

  it("can skip normalisation", () => {
    expect(buildUtmUrl("https://x.com", { source: "Big Day" }, { normalize: false })).toBe(
      "https://x.com?utm_source=Big%20Day",
    );
  });

  it("drops empty values", () => {
    expect(buildUtmUrl("https://x.com", { source: "a", term: "  " })).toBe("https://x.com?utm_source=a");
  });

  it("can strip click IDs", () => {
    expect(buildUtmUrl("https://x.com/?fbclid=abc&q=1", { source: "fb" }, { stripClickIds: true })).toBe(
      "https://x.com/?q=1&utm_source=fb",
    );
  });
});

describe("parseUtm", () => {
  it("reads UTMs from a URL", () => {
    expect(
      parseUtm("https://x.com/?utm_source=google&utm_medium=cpc&utm_campaign=diwali%20sale&q=1#top"),
    ).toEqual({ source: "google", medium: "cpc", campaign: "diwali sale" });
  });

  it("reads a bare query string, treats + as space, and takes the first duplicate", () => {
    expect(parseUtm("?UTM_Source=a+b&utm_source=second&utm_term")).toEqual({ source: "a b", term: "" });
  });

  it("ignores unknown utm_ keys", () => {
    expect(parseUtm("utm_foo=1&utm_id=9")).toEqual({ id: "9" });
  });

  it("round-trips with buildUtmUrl", () => {
    const params = { source: "meta", medium: "paid_social", campaign: "a&b=c" };
    expect(parseUtm(buildUtmUrl("https://x.com", params))).toEqual(params);
  });
});

describe("stripUtm", () => {
  it("removes UTMs and click IDs, keeping everything else", () => {
    expect(stripUtm("https://x.com/p?id=4&utm_source=a&gclid=zz&fbclid=yy#top")).toBe("https://x.com/p?id=4#top");
  });

  it("can keep click IDs or named params", () => {
    expect(stripUtm("https://x.com/?utm_source=a&gclid=z", { clickIds: false })).toBe("https://x.com/?gclid=z");
    expect(stripUtm("https://x.com/?utm_source=a&utm_id=1", { keep: ["utm_id"] })).toBe("https://x.com/?utm_id=1");
  });

  it("leaves a URL with no query alone", () => {
    expect(stripUtm("https://x.com/p")).toBe("https://x.com/p");
  });
});

describe("validateUtm", () => {
  it("passes clean params", () => {
    expect(validateUtm({ source: "google", medium: "cpc", campaign: "diwali_sale" })).toEqual([]);
  });

  it("flags missing, uppercase, spaces and stray braces", () => {
    const codes = validateUtm({ source: "Facebook", campaign: "big sale}" }).map((i) => i.code);
    expect(codes).toEqual(["MISSING_MEDIUM", "UPPERCASE", "WHITESPACE", "UNRESOLVED_MACRO_SYNTAX"]);
  });

  it("doesn't flag capitals inside macros", () => {
    expect(validateUtm(presets.meta())).toEqual([]);
  });
});

describe("presets and helpers", () => {
  it("builds a Meta URL parameters string", () => {
    expect(toUtmQuery(presets.meta({ medium: "paid_social" }))).toBe(
      "utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&utm_id={{campaign.id}}",
    );
  });

  it("lets Google presets be overridden", () => {
    const p = presets.google({ campaign: "Brand Search" });
    expect(toUtmQuery(p)).toContain("utm_campaign=brand_search");
    expect(toUtmQuery(p)).toContain("utm_term={keyword}");
  });

  it("detects macros", () => {
    expect(hasMacro("{{ad.name}}")).toBe(true);
    expect(hasMacro("{keyword}")).toBe(true);
    expect(hasMacro("plain")).toBe(false);
  });
});
