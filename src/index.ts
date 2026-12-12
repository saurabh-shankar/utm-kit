export interface UtmParams {
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
  id?: string;
  source_platform?: string;
  creative_format?: string;
  marketing_tactic?: string;
}

export type UtmKey = keyof UtmParams;

export const UTM_KEYS: readonly UtmKey[] = [
  "source",
  "medium",
  "campaign",
  "term",
  "content",
  "id",
  "source_platform",
  "creative_format",
  "marketing_tactic",
];

/** Click IDs that ad platforms append to landing URLs. */
export const CLICK_ID_PARAMS: readonly string[] = [
  "fbclid",
  "gclid",
  "gbraid",
  "wbraid",
  "dclid",
  "msclkid",
  "ttclid",
  "twclid",
  "li_fat_id",
  "igshid",
  "srsltid",
  "_gl",
];

export interface NormalizeOptions {
  /** Lower-case values. Default true. */
  lowercase?: boolean;
  /** Replace runs of whitespace with this. Default "_". Pass null to keep spaces. */
  separator?: string | null;
}

export interface BuildOptions {
  /** Clean values with normalizeUtmValue. Default true. */
  normalize?: boolean | NormalizeOptions;
  /** Remove click IDs (fbclid, gclid…) already on the URL. Default false. */
  stripClickIds?: boolean;
}

export type UtmIssueCode =
  | "MISSING_SOURCE"
  | "MISSING_MEDIUM"
  | "MISSING_CAMPAIGN"
  | "UPPERCASE"
  | "WHITESPACE"
  | "UNRESOLVED_MACRO_SYNTAX";

export interface UtmIssue {
  code: UtmIssueCode;
  key?: UtmKey;
  message: string;
}

/**
 * Ad-platform dynamic macros: Meta uses {{campaign.name}}, Google Ads uses {campaignid}.
 * These are left exactly as written — never lower-cased, re-spaced or URL-encoded —
 * so the platform can substitute them.
 */
const MACRO = /\{\{[^{}]+\}\}|\{[^{}]+\}/g;

function splitMacros(value: string): { text: string; macro: boolean }[] {
  const parts: { text: string; macro: boolean }[] = [];
  let last = 0;
  for (const m of value.matchAll(MACRO)) {
    if (m.index! > last) parts.push({ text: value.slice(last, m.index), macro: false });
    parts.push({ text: m[0], macro: true });
    last = m.index! + m[0].length;
  }
  if (last < value.length) parts.push({ text: value.slice(last), macro: false });
  return parts;
}

/** True when the value contains a platform macro such as {{ad.name}} or {keyword}. */
export function hasMacro(value: string): boolean {
  return new RegExp(MACRO.source).test(value);
}

/** Trim, lower-case and replace spaces in a UTM value, leaving macros untouched. */
export function normalizeUtmValue(value: string, options: NormalizeOptions = {}): string {
  const { lowercase = true, separator = "_" } = options;
  return splitMacros(value.trim())
    .map(({ text, macro }) => {
      if (macro) return text;
      let out = lowercase ? text.toLowerCase() : text;
      if (separator !== null) out = out.replace(/\s+/g, separator);
      return out;
    })
    .join("");
}

function encodeValue(value: string): string {
  return splitMacros(value)
    .map(({ text, macro }) => (macro ? text : encodeURIComponent(text)))
    .join("");
}

function splitUrl(url: string): { base: string; query: string; hash: string } {
  const hashAt = url.indexOf("#");
  const hash = hashAt >= 0 ? url.slice(hashAt) : "";
  const beforeHash = hashAt >= 0 ? url.slice(0, hashAt) : url;
  const queryAt = beforeHash.indexOf("?");
  return {
    base: queryAt >= 0 ? beforeHash.slice(0, queryAt) : beforeHash,
    query: queryAt >= 0 ? beforeHash.slice(queryAt + 1) : "",
    hash,
  };
}

function queryPairs(query: string): string[] {
  return query ? query.split("&").filter(Boolean) : [];
}

function pairKey(pair: string): string {
  const eq = pair.indexOf("=");
  const raw = eq >= 0 ? pair.slice(0, eq) : pair;
  try {
    return decodeURIComponent(raw.replace(/\+/g, " ")).toLowerCase();
  } catch {
    return raw.toLowerCase();
  }
}

function decodeValue(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return raw;
  }
}

/**
 * Add UTM parameters to a URL. Existing utm_* parameters are replaced; other
 * query parameters and the #hash are kept in place. Works on relative URLs too.
 */
export function buildUtmUrl(url: string, params: UtmParams, options: BuildOptions = {}): string {
  const { normalize = true, stripClickIds = false } = options;
  const normOpts = typeof normalize === "object" ? normalize : {};
  const { base, query, hash } = splitUrl(url.trim());

  const drop = new Set<string>();
  for (const key of UTM_KEYS) if (params[key] !== undefined) drop.add(`utm_${key}`);
  if (stripClickIds) for (const id of CLICK_ID_PARAMS) drop.add(id);

  const kept = queryPairs(query).filter((p) => !drop.has(pairKey(p)));
  const added: string[] = [];
  for (const key of UTM_KEYS) {
    const value = params[key];
    if (value === undefined) continue;
    const clean = normalize ? normalizeUtmValue(value, normOpts) : value;
    if (clean === "") continue;
    added.push(`utm_${key}=${encodeValue(clean)}`);
  }

  const all = [...kept, ...added];
  return base + (all.length ? `?${all.join("&")}` : "") + hash;
}

/** Read the UTM parameters from a URL or query string. */
export function parseUtm(urlOrQuery: string): UtmParams {
  const { query } = urlOrQuery.includes("?")
    ? splitUrl(urlOrQuery)
    : { query: urlOrQuery.replace(/^\?/, "").split("#")[0]! };
  const out: UtmParams = {};
  for (const pair of queryPairs(query)) {
    const key = pairKey(pair);
    if (!key.startsWith("utm_")) continue;
    const name = key.slice(4) as UtmKey;
    if (!UTM_KEYS.includes(name) || out[name] !== undefined) continue;
    const eq = pair.indexOf("=");
    out[name] = eq >= 0 ? decodeValue(pair.slice(eq + 1)) : "";
  }
  return out;
}

export interface StripOptions {
  /** Also remove click IDs such as fbclid and gclid. Default true. */
  clickIds?: boolean;
  /** Parameter names to keep even if they would be removed. */
  keep?: string[];
}

/** Remove UTM parameters (and by default click IDs) from a URL, e.g. to get a clean canonical. */
export function stripUtm(url: string, options: StripOptions = {}): string {
  const { clickIds = true, keep = [] } = options;
  const keepSet = new Set(keep.map((k) => k.toLowerCase()));
  const clickSet = new Set(CLICK_ID_PARAMS);
  const { base, query, hash } = splitUrl(url.trim());
  const kept = queryPairs(query).filter((p) => {
    const key = pairKey(p);
    if (keepSet.has(key)) return true;
    if (key.startsWith("utm_")) return false;
    if (clickIds && clickSet.has(key)) return false;
    return true;
  });
  return base + (kept.length ? `?${kept.join("&")}` : "") + hash;
}

/** Check UTM values against common naming rules. Returns an empty list when all is well. */
export function validateUtm(params: UtmParams): UtmIssue[] {
  const issues: UtmIssue[] = [];
  const required: [UtmKey, UtmIssueCode][] = [
    ["source", "MISSING_SOURCE"],
    ["medium", "MISSING_MEDIUM"],
    ["campaign", "MISSING_CAMPAIGN"],
  ];
  for (const [key, code] of required) {
    if (!params[key]?.trim()) issues.push({ code, key, message: `utm_${key} is required` });
  }
  for (const key of UTM_KEYS) {
    const value = params[key];
    if (!value) continue;
    const plain = splitMacros(value)
      .filter((p) => !p.macro)
      .map((p) => p.text)
      .join("");
    if (plain !== plain.toLowerCase()) {
      issues.push({
        code: "UPPERCASE",
        key,
        message: `utm_${key} has capitals; analytics tools treat "Facebook" and "facebook" as different sources`,
      });
    }
    if (/\s/.test(plain)) {
      issues.push({ code: "WHITESPACE", key, message: `utm_${key} contains spaces` });
    }
    if (/[{}]/.test(plain)) {
      issues.push({
        code: "UNRESOLVED_MACRO_SYNTAX",
        key,
        message: `utm_${key} has a stray "{" or "}" — check the macro is written correctly`,
      });
    }
  }
  return issues;
}

/** Ready-made parameter sets using each ad platform's dynamic macros. */
export const presets = {
  /** Meta (Facebook + Instagram) ads — paste the result into the ad's URL parameters field. */
  meta(overrides: UtmParams = {}): UtmParams {
    return {
      source: "{{site_source_name}}",
      medium: "paid_social",
      campaign: "{{campaign.name}}",
      term: "{{adset.name}}",
      content: "{{ad.name}}",
      id: "{{campaign.id}}",
      ...overrides,
    };
  },
  /** Google Ads ValueTrack — use in the tracking template or final URL suffix. */
  google(overrides: UtmParams = {}): UtmParams {
    return {
      source: "google",
      medium: "cpc",
      campaign: "{campaignid}",
      term: "{keyword}",
      content: "{creative}",
      id: "{campaignid}",
      ...overrides,
    };
  },
};

/** Turn UTM params into a query string without a leading "?" — handy for Meta's URL parameters field or a Google final URL suffix. */
export function toUtmQuery(params: UtmParams, options: Pick<BuildOptions, "normalize"> = {}): string {
  return buildUtmUrl("", params, options).replace(/^\?/, "");
}
