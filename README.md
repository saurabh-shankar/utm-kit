# utm-kit

Build, parse, clean and check UTM links. Keeps Meta and Google Ads macros like `{{campaign.name}}` and `{keyword}` intact. TypeScript, zero dependencies, works in Node and the browser.

```bash
npm install utm-kit
```

## Why

UTM data gets messy fast. `Facebook`, `facebook` and `fb` show up as three sources in GA4. `Diwali Sale` becomes `Diwali%20Sale` in one link and `diwali_sale` in another. And a normal URL builder encodes `{{ad.name}}` into `%7B%7Bad.name%7D%7D`, which Meta can no longer fill in. utm-kit applies one naming convention everywhere and leaves platform macros alone.

## Build a link

```ts
import { buildUtmUrl } from "utm-kit";

buildUtmUrl("https://shop.example.com/p/serum?ref=nav#reviews", {
  source: "Instagram",
  medium: "paid social",
  campaign: "Winter Glow",
});
// https://shop.example.com/p/serum?ref=nav&utm_source=instagram&utm_medium=paid_social&utm_campaign=winter_glow#reviews
```

- Values are trimmed, lower-cased and have spaces turned into `_` (configurable, or turn it off with `{ normalize: false }`).
- Existing `utm_*` values you set are replaced. Other query parameters and the `#hash` stay where they were.
- Pass `{ stripClickIds: true }` to drop any `fbclid`, `gclid` and similar already on the URL.

Supported keys: `source`, `medium`, `campaign`, `term`, `content`, `id`, `source_platform`, `creative_format`, `marketing_tactic`.

## Ad platform presets

```ts
import { presets, toUtmQuery } from "utm-kit";

// Paste into a Meta ad's "URL parameters" field
toUtmQuery(presets.meta());
// utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&utm_id={{campaign.id}}

// Google Ads final URL suffix, with your own campaign name
toUtmQuery(presets.google({ campaign: "Brand Search" }));
// utm_source=google&utm_medium=cpc&utm_campaign=brand_search&utm_term={keyword}&utm_content={creative}&utm_id={campaignid}
```

Pass any field to override a preset's default.

## Parse

```ts
import { parseUtm } from "utm-kit";

parseUtm("https://x.com/?utm_source=google&utm_medium=cpc&utm_campaign=diwali%20sale");
// { source: "google", medium: "cpc", campaign: "diwali sale" }
```

Accepts a full URL or just a query string. Keys are matched case-insensitively and the first value wins.

## Strip

```ts
import { stripUtm } from "utm-kit";

stripUtm("https://x.com/p?id=4&utm_source=a&gclid=zz&fbclid=yy#top");
// https://x.com/p?id=4#top
```

Useful for canonical URLs, share buttons and de-duplicating page paths. Options: `{ clickIds: false }` to keep click IDs, `{ keep: ["utm_id"] }` to keep named parameters.

## Check

```ts
import { validateUtm } from "utm-kit";

validateUtm({ source: "Facebook", campaign: "big sale" });
// [
//   { code: "MISSING_MEDIUM", key: "medium", ... },
//   { code: "UPPERCASE", key: "source", ... },
//   { code: "WHITESPACE", key: "campaign", ... }
// ]
```

Capitals inside macros aren't flagged. A stray `{` or `}` is flagged as `UNRESOLVED_MACRO_SYNTAX`, since it usually means a broken macro.

## Other exports

- `normalizeUtmValue(value, { lowercase, separator })` — the cleaning step on its own
- `hasMacro(value)` — whether a value contains a platform macro
- `UTM_KEYS`, `CLICK_ID_PARAMS` — the lists the functions use

## Contributing

```bash
npm install
npm test
npm run typecheck
npm run build
```

Issues and pull requests are welcome, especially presets for more ad platforms. Please add a test with any change.

## License

[MIT](LICENSE) © Saurabh Shankar
