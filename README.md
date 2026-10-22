# Algolia PLP POC — Diamonds Factory

Proof of concept for running the Diamonds Factory product listing page (PLP) on Algolia, with
**natural-language search** and **dynamic faceting** on the full product feed (~48.6k variant records,
1,664 designs).

It is a standalone Next.js page, separate from the Storyblok site, so the live PLP is untouched.

## How it works

```
algolia_feed ──(npm run setup:feed)──▶ algolia_feed_poc ◀──(search-only key)── Next.js PLP page
 (read-only)       enrich + settings      + 2 sort replicas
                   + rules + synonyms
```

1. `scripts/setup-feed-index.mjs` reads the product feed index `algolia_feed` (**never modified**),
   enriches every record, and writes the POC index `algolia_feed_poc` with settings, sort replicas,
   rules and synonyms.
2. The page queries Algolia directly from the browser with the **search-only** key.
   Algolia does search, filtering, facet counts, sorting and pagination.

### Data model

Each feed record is one **variant** (design × metal × stone). The PLP shows **one card per design**
(`distinct` on `design`). The setup script adds:

| Field | Meaning |
|---|---|
| `design` | Design code (from `item_group_id`), used for distinct |
| `title` | Clean product name (SEO suffix removed) |
| `shape`, `stoneType`, `metalColour`, `metalKarat`, `carat` | Variant values (carat parsed from highlights/description) |
| `shapes`, `stoneTypes`, `metalColours`, `metalKarats` | **Design-level** values across all variants — used for facets so counts equal designs |
| `fromPrice` | Lowest sale price across the design — price filter, sort and "From £x" |
| `onSale`, `discountPercent` | From `price` / `sale_price` |

## Features

- **Natural-language search**
  - Index rules turn words into filters: shape, stone, metal colour, karat, category
    (`{facet:…}` patterns) plus everyday phrases ("lab grown", "mens", "for her", "necklace", …)
  - Synonyms (teardrop → pear, single stone → solitaire, …), English stop words / plurals,
    filler words optional ("princess **cut** platinum")
  - Price and carat phrases on Enter: "under £1500", "between 1000 and 2k", "1 carat"
    (`lib/query-parser.js`); "9ct/18ct" is treated as gold karat, not diamond weight
  - The page shows what was understood ("Understood from your search: shape, metal colour")
- **Dynamic faceting**
  - Which filters show, and their order, come from Algolia (`renderingContent` + `DynamicWidgets`)
  - A rule per category changes them, e.g. Wedding Ring → Gender, Metal, Karat, Stone;
    Engagement Ring → Shape, Stone, Metal, Karat
  - Editable in the Algolia dashboard (Rules / Facet display) without a deploy
- Category tree, facet counts per design, price and carat ranges, filter chips, clear all, URL state
- Sort: recommended, price low→high / high→low (virtual replicas)
- Cards show the variant matching the selected filters, with metal swatches for the whole design

## Tech stack

| Package | Role |
|---|---|
| `next`, `react` | The PLP page (App Router) |
| `algoliasearch` (v5) | Algolia JS client — write calls in scripts, `lite` client in the browser |
| `react-instantsearch` (v7) | Search UI hooks/widgets (refinements, hierarchical menu, range, sort, DynamicWidgets) |
| `dotenv` | Loads `.env` for scripts |

## Folder structure

```
├── .env.example               # Copy to .env and fill in
├── next.config.mjs            # Exposes only the search-only key to the browser
├── scripts/
│   ├── setup-feed-index.mjs   # algolia_feed → algolia_feed_poc (records, settings, rules, synonyms)
│   ├── index-plp.mjs          # Earlier 5-record POC: PLP API → plp_products
│   └── sku-codes.mjs          # SKU/PDP code dictionary (en/de), used by index-plp.mjs
├── lib/
│   ├── plp-config.js          # Facets, ranges, sort options, labels
│   └── query-parser.js        # Price / carat phrases → range filters
└── app/
    ├── page.jsx               # InstantSearch setup, smart search box, results, sort
    └── components/
        ├── Filters.jsx        # Category tree, dynamic facet panels, ranges, chips
        └── ProductCard.jsx    # Design card
```

## Getting started

Requires Node.js 20+.

```bash
npm install
cp .env.example .env          # then fill in the keys (see below)
npm run setup:feed            # build algolia_feed_poc (~6 min for 48k records)
npm run dev                   # http://localhost:3005
```

- `npm run setup:feed -- --settings-only` re-applies settings, rules and synonyms without re-uploading records
- `npm run setup:feed -- --dry-run` prints a couple of enriched records without writing anything

### Environment variables

| Variable | Used by | Notes |
|---|---|---|
| `FEED_APP_ID` | script + page | "My First Application" |
| `FEED_SEARCH_API_KEY` | page | Search-only key, safe in the browser |
| `FEED_WRITE_API_KEY` | script | **Server-side only** |
| `FEED_INDEX_NAME` | script | Source feed index (`algolia_feed`), read-only |
| `FEED_POC_INDEX_NAME` | script + page | POC index (`algolia_feed_poc`) |
| `ALGOLIA_*`, `PLP_*` | `index-plp.mjs` | Earlier 5-record POC (application "algolia-plp-poc") |

`.env` is git-ignored — never commit keys.

> `npm run setup:feed` re-applies settings and rules from the script, overwriting dashboard edits.

## Known limitations

- Design-level facets: "Natural Diamond + Rose Gold" matches designs that offer both, not
  necessarily as one variant
- Carat is approximate for ~9k records (taken from the description) and missing for ~4k
- "Most Recommended" uses sale/discount only — no sales or popularity data in the feed
- Rules match the words in the query; truly semantic queries ("something for our anniversary")
  need Algolia NeuralSearch (plan-dependent)
- The POC index is a copy: it doesn't pick up feed changes until `npm run setup:feed` runs again

## Earlier POC (PLP API, 5 records)

`npm run index` builds `plp_products` from the PLP API (`scripts/index-plp.mjs`). Known PLP API data
issues it reports: stone type code `00` conflicts between the PLP filters and the SKU code list,
missing colour/cut grade codes, empty `availableValues` for shape/stone type, non-unique slugs.

## Next steps

- NeuralSearch (if the plan includes it) for meaning-based queries
- Popularity / sales data for "Most Recommended"
- Keep the index in sync with the feed (scheduled job or webhook)
- Integrate into the Storyblok PLP with server-side rendering (`react-instantsearch-nextjs`)
