# Algolia PLP POC — Diamonds Factory

Proof of concept for running the Diamonds Factory product listing page (PLP) on Algolia:
fast filtering, sorting, text search, dynamic facets and, next, natural-language / semantic search.

It is a standalone Next.js page, separate from the Storyblok site, so the live PLP is untouched.

## How it works

```
PLP API ──(npm run index)──▶ Algolia index ◀──(search-only key)── Next.js PLP page
```

1. `scripts/index-plp.mjs` reads products from the PLP API, decodes feature codes into readable
   values (using `scripts/sku-codes.mjs`), and pushes records + index settings + rules to Algolia.
2. The page queries Algolia directly from the browser with the **search-only** key.
   Algolia does filtering, facet counts, sorting, pagination and search.

## Tech stack

| Package | Role |
|---|---|
| `next`, `react` | The PLP page (App Router) |
| `algoliasearch` (v5) | Algolia JS client — admin/write calls in scripts, `lite` client in the browser |
| `react-instantsearch` (v7) | Search UI hooks/widgets (search box, refinements, sort, pagination, dynamic widgets) |
| `dotenv` | Loads `.env` for scripts |

## Folder structure

```
├── .env.example            # Copy to .env and fill in
├── next.config.mjs         # Exposes only the search-only key to the browser
├── scripts/
│   ├── index-plp.mjs       # PLP API → Algolia (records, settings, replicas, rules)
│   └── sku-codes.mjs       # SKU/PDP code dictionary (en/de)
├── lib/
│   └── plp-config.js       # Filters, sort options, price/carat buckets
└── app/
    ├── page.jsx            # InstantSearch setup, results grid, sort, search box
    └── components/
        ├── Filters.jsx     # Facet panels, chips, clear all (DynamicWidgets)
        └── ProductCard.jsx # Product card
```

## Getting started

Requires Node.js 20+.

```bash
npm install
cp .env.example .env      # then fill in the keys (see below)
npm run index             # push PLP data + settings to Algolia
npm run dev               # http://localhost:3005
```

Add `-- --dry-run` to `npm run index` to print the generated records without pushing.

### Environment variables

| Variable | Used by | Notes |
|---|---|---|
| `ALGOLIA_APP_ID` | script + page | Algolia application ID |
| `ALGOLIA_SEARCH_API_KEY` | page | Search-only key, safe in the browser |
| `ALGOLIA_ADMIN_API_KEY` | script | **Server-side only** |
| `ALGOLIA_INDEX_NAME` | script + page | e.g. `plp_products` |
| `PLP_API_URL`, `PLP_API_TOKEN` | script | Source PLP API |
| `PLP_LANGUAGE`, `PLP_CATEGORIES` | script | Which PLP pages to index (`categoryId:subCategoryId`, comma-separated) |
| `FEED_APP_ID`, `FEED_SEARCH_API_KEY`, `FEED_WRITE_API_KEY`, `FEED_INDEX_NAME` | upcoming | Full product feed index (~48k records); write key is server-side only |

`.env` is git-ignored — never commit keys.

## Features in the POC

- Facet filters with counts: Style, Stone, Shape, Metal (colour swatches), Karat, Setting Type
- Carat (range overlap) and price bucket filters
- Active filter chips + clear all, filter state kept in the URL
- Sort: recommended, price low→high / high→low, top rated (Algolia replicas)
- Keyword search with typo tolerance and highlighting
- **Dynamic facets:** which filters show, and their order, come from Algolia
  (`renderingContent` in index settings + a rule per category via `ruleContexts`),
  so merchandisers can change them in the dashboard without a deploy

> Note: `npm run index` re-applies settings and rules from the script, overwriting dashboard edits.

## Known data issues (PLP API)

- Stone type code `00` = "Lab-Created Diamond" in PLP filters but "Natural Diamond" in the SKU code list
- Colour `02` and cut grade codes missing from the code list
- `availableValues` for shape / stone type / setting type are empty (defaults are used instead)
- `slug` / `ornamentId` not unique — `baseProductCode` is used as `objectID`
- No data for "New In" / "Best Selling" sorts

The indexing script prints these as warnings on every run.

## Next steps

- Switch the page to the full product feed index (~48k variant records), working on a copy of it
- Natural-language search: query rules that turn words like "rose gold oval lab grown" into filters,
  synonyms, and NeuralSearch if the Algolia plan includes it
- Category-aware dynamic facets on the full catalogue
- Group variants into one card per design (`distinct` on `item_group_id`)
- Integrate into the Storyblok PLP with server-side rendering (`react-instantsearch-nextjs`)
