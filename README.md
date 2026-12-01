# Algolia PLP POC — Diamonds Factory

Proof of concept for running the Diamonds Factory product listing page (PLP) on Algolia, with
**natural-language search** and **dynamic faceting** on the PIM product index v2
(`ALLPRODUCTS_PIM_INDEX_V2`, 17.5k variant records → 2,877 designs).

It is a standalone Next.js page, separate from the Storyblok site, so the live PLP is untouched.

## How it works

```
ALLPRODUCTS_PIM_INDEX_V2 ◀──(search-only key)── Next.js PLP page
 (used as-is, read-only)                          facet order per category  (lib/plp-config.js)
                                                  query understanding       (lib/query-parser.js)
```

- The page queries Algolia directly from the browser with the **search-only** key. Algolia does
  search, filtering, ranking, distinct and pagination.
- **Nothing is configured in Algolia from this repo.** The index's own settings are used as-is, so the
  parts the index doesn't provide (facet order per category, query understanding) live in the frontend.

### Data model and price intersection

Each record is a **variant**: design group (`designGroupId` = product × stone) × shape × metal family
(`…_WH` white gold / platinum / silver, `…_YE` yellow, `…_RO` rose, `…_MX` mixed).
The index has `distinct` on `designGroupId`, so the PLP shows **one card per design group** (2,877).

**Every record's `price.from.sale` is the price of its own metal.** So filters intersect on the same
variant in Algolia: "Rose Gold + under £300" only matches designs whose *rose* variant costs ≤ £300.
`distinct` then returns that variant, and the card shows its price and image. Without filters the cheapest
variant is returned (ranking `asc(price.from.sale)`), so the card's "From £x" is the lowest price.

| Field | Use on the PLP |
|---|---|
| `name`, `url` (relative), `image.url` | Card title, link (prefixed with the site URL), image of this variant |
| `price.from` (`sale`, `shown`, `offPct`) | This variant's price, was-price, % off; price filter (`price.from.sale`) |
| `price.byMetal`, `imageByMetal` (`white`/`yellow`/`rose`) | Swatch hover: preview another metal's price and image |
| `metal`, `metalKarat`, `shape`, `stoneType` | This variant's values; filters |
| `caratMin`/`caratMax` | Spec line; carat filter (range overlap) |
| `categories.lvl0/1/2` | Category tree |
| `jewelleryType`, `settingType`, `profile`, `bandWidthMm`, `depthMm`, `lengths`, `price.badges` | More facets |

## Features

- **Natural-language search** (on Enter, `lib/query-parser.js`)
  - Stone ("lab grown", "natural", "ruby", "sapphire"…), shape ("oval", "teardrop", "emerald cut"…),
    metal ("rose gold", "platinum", "silver"), karat ("18k", "9ct") become filters
  - "emerald cut" → shape; plain "emerald" → stone
  - Price and carat phrases: "under £1500", "between 1000 and 2k", "1 carat" (products whose carat range
    includes it). Price intersects with the metal, as above
  - The page shows what was understood. Plain typing (no Enter) is a normal text search
- **Dynamic faceting**: which filters show and in what order depends on the selected category
  (`FACET_ORDER` in `lib/plp-config.js`, e.g. Wedding Rings → Metal, Karat, Band Profile, Band Width…).
  If the index gets a Facet display order in the Algolia dashboard, that order is used instead.
- Category tree (3 levels), price and carat ranges, filter chips, clear all, URL state
- Card: the variant matching the filters (price + image), swatches that preview other metals' price and image

## Tech stack

| Package | Role |
|---|---|
| `next`, `react` | The PLP page (App Router) |
| `algoliasearch` (v5) | Algolia JS client — `lite` client in the browser |
| `react-instantsearch` (v7) | Search UI hooks/widgets (refinements, hierarchical menu, range) |
| `dotenv` | Loads `.env` for scripts |

## Folder structure

```
├── .env.example               # Copy to .env and fill in
├── next.config.mjs            # Exposes only the search-only key + index name to the browser
├── lib/
│   ├── plp-config.js          # Facets, facet order per category, metals, stone list, labels, site URL
│   └── query-parser.js        # Search words → filters (stone, shape, metal, karat, price, carat)
├── app/
│   ├── page.jsx               # InstantSearch setup, smart search box, results
│   └── components/
│       ├── Filters.jsx        # Category tree, facet panels, price/carat ranges, chips
│       └── ProductCard.jsx    # Design card
└── scripts/                   # Earlier POCs (not used by the page)
```

## Getting started

Requires Node.js 20+.

```bash
npm install
cp .env.example .env          # then fill in the keys (see below)
npm run dev                   # http://localhost:3005
```

### Environment variables

| Variable | Used by | Notes |
|---|---|---|
| `FEED_APP_ID` | page | "My First Application" |
| `FEED_SEARCH_API_KEY` | page | Search-only key, safe in the browser |
| `PIM_INDEX_NAME` | page | `ALLPRODUCTS_PIM_INDEX_V2` |
| `FEED_WRITE_API_KEY`, `FEED_INDEX_NAME`, `FEED_POC_INDEX_NAME` | `setup-feed-index.mjs` | Earlier feed POC only |
| `ALGOLIA_*`, `PLP_*` | `index-plp.mjs` | Earlier 5-record POC only |

`.env` is git-ignored — never commit keys.

## Known limitations (index / data)

- **Facet counts are hidden.** With distinct on `designGroupId`, Algolia counts variants (Rose Gold 5,817)
  or, with `facetingAfterDistinct`, only each design's top variant (Rose Gold missing). Neither equals the
  number of designs (2,810). The total "N designs" is exact. Set `SHOW_FACET_COUNTS` in `lib/plp-config.js` to show them anyway.
- **`stoneType` is filter-only** on the index, so the Stone panel lists a fixed set of stones (no counts).
  Combined values ("Natural Ruby & Natural Diamond") aren't in the list.
- **Prices are per metal colour, not per karat/metal**: Platinum, Silver and White Gold share the `white`
  price, and 9K–18K share one price. A "Platinum under £500" filter uses that shared price.
- **Sorting is off**: the replicas (`products_v2_en_price_asc/_desc`, `_carat_asc`, `_discount_desc`) have no
  customRanking. Once they do, add them to `SORT_OPTIONS`.
- Swatch codes `Ww`, `Yw`, `Rw` (two-tone) have no price or image of their own; labels are guesses
- Inconsistent `settingType` values ("Split prong" / "Split Prong", "Prong  Setting")
- `popularity` is always 0
- Query understanding only knows the words in `lib/query-parser.js`; meaning-based queries
  need Algolia NeuralSearch (plan-dependent)

## Next steps

- Make `stoneType` facetable (`searchable(stoneType)` instead of `filterOnly`) and configure the sort replicas
- Move facet order to the dashboard (Facet display) and query understanding to Algolia rules, if the
  index owner agrees
- Integrate into the Storyblok PLP with server-side rendering (`react-instantsearch-nextjs`)
