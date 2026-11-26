# Algolia PLP POC — Diamonds Factory

Proof of concept for running the Diamonds Factory product listing page (PLP) on Algolia, with
**natural-language search** and **dynamic faceting** on the PIM product index
(`ALLPRODUCTS_PIM_INDEX`, ~3.1k products, 1,678 collections).

It is a standalone Next.js page, separate from the Storyblok site, so the live PLP is untouched.

## How it works

```
ALLPRODUCTS_PIM_INDEX ◀──(search-only key)── Next.js PLP page
 (used as-is, read-only)                       facet order per category  (lib/plp-config.js)
                                               query understanding       (lib/query-parser.js)
```

- The page queries Algolia directly from the browser with the **search-only** key. Algolia does
  search, filtering, facet counts, ranking and pagination.
- **Nothing is configured in Algolia from this repo.** The index's own settings are used as-is, so the
  parts the index doesn't provide (facet order per category, query understanding) live in the frontend.

### Data model

One record per **product code** (e.g. `CLRN640_02`), so one card per record. Products in the same
collection (`collectionNumber`) differ by stone (ruby / sapphire / emerald…), and each has its own URL and price.

| Field | Use on the PLP |
|---|---|
| `name`, `url` (relative), `image`, `images` | Card title, link (prefixed with the site URL), image, hover image |
| `metalSwatches[]` (`colour`, `swatch`, `image`) | Card swatches; selecting/hovering a colour shows that colour's image |
| `priceFrom`, `priceWas`, `offPct`, `badges` | "From £x", struck-through price, offer badge; price filter |
| `caratMin`/`caratMax` or `stoneMmMin`/`stoneMmMax` (`sizeUnit`) | Spec line; carat filter (range overlap) |
| `categories.lvl0/1/2` | Category tree |
| `stoneTypes`, `shapes`, `metalColours`, `metalKarats`, `settings`, `ringStyles`, `bandStyles`, `earringStyles`, `widths`, `lengthsInches`, `clarity`, `colourGrades`, `cutGrades`, `certificates`, `gemstoneQuality`, `hasOffer` | Facets |

Products without a price (~170) are hidden (`filters: priceFrom > 0`).

## Features

- **Natural-language search** (on Enter, `lib/query-parser.js`)
  - Stone ("lab grown", "natural", "ruby", "sapphire"…), shape ("oval", "teardrop", "emerald cut"…),
    metal colour ("rose gold"), karat ("18k", "9ct", "platinum", "silver") become filters
  - "emerald cut" → shape; plain "emerald" → stone
  - Price and carat phrases: "under £1500", "between 1000 and 2k", "1 carat" (products whose carat range
    includes it). "9ct/18ct" is treated as gold karat
  - The page shows what was understood. Plain typing (no Enter) is a normal text search
- **Dynamic faceting**: which filters show and in what order depends on the selected category
  (`FACET_ORDER` in `lib/plp-config.js`, e.g. Wedding Rings → Metal, Karat, Band Style, Width…;
  Gemstones → Stone, Gemstone Quality…). If the index gets a Facet display order in the Algolia dashboard,
  that order is used instead.
- Category tree (3 levels), facet counts, price and carat ranges, filter chips, clear all, URL state
- Card: colour swatches that switch the image, offer badge, from/was price, carat or mm range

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
│   ├── plp-config.js          # Facets, facet order per category, metal colours, labels, site URL
│   └── query-parser.js        # Search words → filters (stone, shape, metal, karat, price, carat)
├── app/
│   ├── page.jsx               # InstantSearch setup, smart search box, results
│   └── components/
│       ├── Filters.jsx        # Category tree, facet panels, price/carat ranges, chips
│       └── ProductCard.jsx    # Product card
└── scripts/                   # Earlier POCs (not used by the page)
    ├── setup-feed-index.mjs   # algolia_feed → algolia_feed_poc
    ├── index-plp.mjs          # PLP API → plp_products
    └── sku-codes.mjs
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
| `PIM_INDEX_NAME` | page | `ALLPRODUCTS_PIM_INDEX` |
| `FEED_WRITE_API_KEY`, `FEED_INDEX_NAME`, `FEED_POC_INDEX_NAME` | `setup-feed-index.mjs` | Earlier feed POC only |
| `ALGOLIA_*`, `PLP_*` | `index-plp.mjs` | Earlier 5-record POC only |

`.env` is git-ignored — never commit keys.

## Known limitations (index / data)

- **Sorting is off**: the replicas (`products_en_price_asc/_desc`, `_carat_asc`, `_discount_desc`) have no
  customRanking, so they don't sort. Once they do, add them to `SORT_OPTIONS` in `lib/plp-config.js`.
  The default ranking is `asc(priceFrom)`.
- Combined facet values ("Oval, Pear", "Natural Ruby & Natural Diamond") are hidden from the Shape/Stone lists
- `metalColours` has two-tone codes (`Rw`, `Yw`, `Ww`, `Ysl`) — labels are guesses; Platinum/Silver
  only exist as karats, not colours
- No gender field (men's/women's only via category, e.g. "Wedding Rings > Men's Wedding Rings")
- Inconsistent `settings` values ("Split prong" / "Split Prong", "Prong  Setting")
- ~100 products have no image; `popularity` is always 0
- Query understanding only knows the words in `lib/query-parser.js`; meaning-based queries
  ("something for our anniversary") need Algolia NeuralSearch (plan-dependent)

## Next steps

- Configure the sort replicas, then re-enable sorting
- Move facet order to the dashboard (Facet display) and query understanding to Algolia rules, if the
  index owner agrees
- Integrate into the Storyblok PLP with server-side rendering (`react-instantsearch-nextjs`)
