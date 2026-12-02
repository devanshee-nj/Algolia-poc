// Search proxy: storefront -> this route -> Algolia -> pricing API (by SKU) -> storefront.
// The Algolia index is never changed.
//
//   Storefront ──POST requests──▶ /api/search
//                                    │ 1. Algolia (one round trip): the page's query (24 cards)
//                                    │      + 1 extra query: the SKU of every matching design (up to 1,000)
//                                    │ 2. take the SKUs from the records (skuByMetal)
//                                    │      card   → its SKU in each metal colour (own colour + swatch previews)
//                                    │      design → the SKU of the variant Algolia matched
//                                    │ 3. pricing API: POST { skus, carats } → per SKU { from, to } live list prices
//                                    │ 4. merge: card prices replaced, Price filter range (min from – max to) added
//   Storefront ◀──── one response ───┘
//
// The response is the normal Algolia response with:
//   • hits re-priced (price.from, price.byMetal; indexedPrice kept; livePrice = { sku, carat, goldDate, stoneWindow })
//   • results[0].userData: [{ livePriceRange: { from, to, designs, skus, partial } }] → shown in the Price filter
//
// Filtering and sorting still use the *indexed* price; live prices only change what is shown.
import { algoliasearch } from 'algoliasearch';
import { selectedFrom } from '@/lib/carat-filter';
import { variantMetalKey } from '@/lib/plp-config';
import { skuFor } from '@/lib/sku';

const client = algoliasearch(process.env.FEED_APP_ID, process.env.FEED_SEARCH_API_KEY);
// Algolia returns at most 1,000 hits per query (paginationLimitedTo)
const MAX_DESIGNS = 1000;

async function callPricing(request, body) {
  const url = process.env.PRICING_API_URL || new URL('/api/pricing', request.url).toString();
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Pricing API ${res.status}`);
  return res.json();
}

// Same search and filters as the page's main query, but only what pricing needs from every matching design
function designQuery(main) {
  return {
    indexName: main.indexName,
    params: {
      ...main.params,
      page: 0,
      hitsPerPage: MAX_DESIGNS,
      attributesToRetrieve: ['skuByMetal', 'metal', 'price.from.offPct'],
      attributesToHighlight: [],
      attributesToSnippet: [],
      facets: [],
      analytics: false,
      clickAnalytics: false,
    },
  };
}

// Live list price + the record's own discount -> { shown, sale, offPct }
function withDiscount(live, indexed) {
  if (live?.shown == null) return null;
  const offPct = indexed?.offPct ?? 0;
  return { ...indexed, shown: live.shown, sale: Math.round(live.shown * (1 - offPct / 100)), offPct };
}

export async function POST(request) {
  const { requests, priceAt } = await request.json();

  // 1. The page's queries + the design query, in one round trip to Algolia
  const { results: all } = await client.search([...requests, designQuery(requests[0])]);
  const results = all.slice(0, requests.length);
  const designHits = all[all.length - 1].hits ?? [];
  const hits = results.flatMap((r) => r.hits ?? []);

  // 2. SKUs from the records
  const cards = hits.map((hit) => ({
    hit,
    sku: skuFor(hit, variantMetalKey(hit)),
    byMetal: Object.fromEntries(Object.keys(hit.skuByMetal ?? {}).map((k) => [k, hit.skuByMetal[k]])),
  }));
  const designs = designHits.map((d) => ({ d, sku: skuFor(d, variantMetalKey(d)) })).filter((x) => x.sku);
  const skus = [...new Set([...cards.flatMap((c) => [c.sku, ...Object.values(c.byMetal)]), ...designs.map((x) => x.sku)].filter(Boolean))];
  if (!skus.length) return Response.json({ results });

  try {
    // 3. Pricing API (ticked carats change which carat "from" / "to" are priced at)
    const carats = selectedFrom(requests[0].params?.filters);
    const { prices, rates } = await callPricing(request, { skus, carats, at: priceAt });

    // 4a. Live price on each card: its own SKU, and the other colours' SKUs for the swatch preview
    for (const { hit, sku, byMetal } of cards) {
      const live = prices[sku];
      const from = withDiscount(live?.from, hit.price?.from);
      if (!from) continue;
      const liveByMetal = Object.fromEntries(
        Object.entries(byMetal)
          .map(([k, s]) => [k, withDiscount(prices[s]?.from, hit.price.byMetal?.[k] ?? hit.price.from)])
          .filter(([, p]) => p)
      );
      hit.indexedPrice = hit.price.from;
      hit.price = { ...hit.price, from, byMetal: { ...hit.price.byMetal, ...liveByMetal } };
      hit.livePrice = { sku, carat: live.from.carat, goldDate: rates.goldDate, stoneWindow: rates.stoneWindow };
    }

    // 4b. Lowest fromPrice and highest toPrice across all matching designs → Price filter
    const ranges = designs
      .map(({ d, sku }) => ({
        from: withDiscount(prices[sku]?.from, d.price?.from)?.sale,
        to: withDiscount(prices[sku]?.to, d.price?.from)?.sale,
      }))
      .filter((r) => Number.isFinite(r.from) && Number.isFinite(r.to));
    if (ranges.length) {
      const main = results[0];
      main.userData = [
        ...(main.userData ?? []),
        {
          livePriceRange: {
            from: Math.min(...ranges.map((r) => r.from)),
            to: Math.max(...ranges.map((r) => r.to)),
            designs: ranges.length,
            skus: skus.length,
            // More than 1,000 matching designs: the range covers the first 1,000 only
            partial: main.nbHits > MAX_DESIGNS,
            goldDate: rates.goldDate,
            stoneWindow: rates.stoneWindow,
          },
        },
      ];
    }
  } catch (err) {
    // Pricing down: fall back to the indexed prices rather than failing the search
    console.error('Live pricing failed, using indexed prices:', err.message);
  }

  return Response.json({ results });
}
