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

- The page queries Algolia through its own `/api/search` route (search-only key, server-side), which also adds
  live prices (see "Live pricing" below). Algolia does search, filtering, ranking, distinct and pagination.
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

## Live pricing (POC, mock pricing API)

Gold prices change daily and stone prices every 3 hours, so the prices in the index go stale.
The page doesn't call Algolia directly any more: it goes through a small proxy that adds live prices.

Pricing is **by SKU**: every Algolia record carries its SKU per metal colour (`skuByMetal`, e.g.
`CLRN00640v1.0_MS00MT1400MFCT00ST0900SF00CF`), and that SKU is what the pricing API is asked for.

```
Storefront ──▶ /api/search ──1──▶ Algolia: page query (24 cards) + SKUs of all matching designs (≤ 1,000)
                    │
                    ├──2──▶ SKUs taken from the records (skuByMetal)
                    ├──3──▶ pricing API  POST { skus, carats } → per SKU { from, to } live list price
                    └──4──▶ merge: card prices replaced + Price filter range → one response to the storefront
```

| File | Role |
|---|---|
| `app/api/search/route.js` | Proxy: runs the search on Algolia (server-side key), takes the SKUs from the records, prices them, writes live prices into the hits and the Price filter range. Falls back to indexed prices if pricing fails |
| `app/api/pricing/route.js` | **Mock** external pricing API (`POST { skus, carats?, at? }`), ~120 ms latency. Set `PRICING_API_URL` to use a real one |
| `lib/mock-pricing.js` | Mock service: price book (the index's SKUs and list prices, loaded once, read-only), gold factor per day (±3%), stone factor per 3-hour window (±5%), carat and karat upgrades |
| `lib/sku.js` | SKU helpers (`skuFor(record, metal)`, `parseSku`) |
| `app/page.jsx` | Custom `searchClient` that calls `/api/search`. The Algolia keys are not exposed to the browser |

- **Card price:** the SKU of the card's own metal colour (and the other colours' SKUs for the swatch preview), at
  today's rates. Discounts (`offPct`) stay on the Algolia record; the pricing API returns list prices.
- **Price filter range (fromPrice – toPrice):** the proxy also asks Algolia for the SKU of every matching design
  (one extra light query, up to 1,000 designs). Per SKU the API returns `from` (that SKU, i.e. the design's
  cheapest options, or the smallest ticked carat) and `to` (the dearest: largest carat, highest karat). The Price
  panel shows the lowest `from` and highest `to` across all matching designs (`results[0].userData.livePriceRange`).
  Without filters the filter's minimum equals the cheapest card.
- **CT codes are per design, not global:** `CT00` is 0.20 ct on one design and 0.50 / 0.80 ct on others, and gemstone
  pendants use CT12–CT20 with no carat values. So the proxy never builds SKUs by swapping codes; it sends the
  record's SKU plus the ticked carats, and the pricing service (which knows each design's options) prices them.
- The card shows "● Live price". Its tooltip gives the SKU priced, the carat, the gold date, the stone window and
  the price in the index.
- First search after a server start takes ~5 s longer: the mock loads its price book (17.5k records).
- `?priceAt=2026-12-01T13:00:00Z` on the page URL previews another time window (demo only).
- **Limit:** filtering, sorting and the price range still use the **indexed** price, so a card can show a live price just
  outside the selected range. In production, a scheduled job (daily for gold, every 3 h for stones) would push the new
  prices into Algolia with `partialUpdateObjects` (price fields only, 17k records). Then the index and the live price
  stay within one window of each other. The proxy covers the gap in between.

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
- **Carat checklist** like the production site: 0.20, 0.30 … 3.00 (SKU codes CT00–CT14, `lib/carat-filter.js`).
  The index has a carat range per product, so ticking 0.50 shows products whose `caratMin`–`caratMax` includes
  0.5 ct; ticking several shows products that offer any of them. "1 carat" in the search box ticks 1.00.
- Category tree (3 levels), price range, filter chips, clear all, URL state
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
