// Mock of the external pricing service (POC only): SKU in, live price out.
//
// Real life: the pricing service owns the catalogue (every design's metal, carat, stone… options and their
// costs); gold rates change daily and stone prices every 3 hours. The mock simulates that with:
//   • a price book: the SKUs in the Algolia index and their indexed list price, loaded once (read-only browse).
//     The real service has its own catalogue; the index's prices came from it, so this keeps the numbers realistic.
//   • a gold factor per day (±3%) and a stone factor per 3-hour window (±5%), applied to the metal / stone part
//   • upgrades the index doesn't hold as SKUs: larger carats (caratMin → caratMax) and higher karats (9K → 18K)
// Same window -> same prices; they change when it rolls over.
import { algoliasearch } from 'algoliasearch';

const STONE_WINDOW_HOURS = 3;

// Deterministic number in [0, 1) for a string (FNV-1a)
function hash01(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 2 ** 32;
}

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export function rateWindows(at = new Date()) {
  const day = dayKey(at);
  const startHour = Math.floor(at.getUTCHours() / STONE_WINDOW_HOURS) * STONE_WINDOW_HOURS;
  const stoneFrom = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate(), startHour));
  const stoneTo = new Date(stoneFrom.getTime() + STONE_WINDOW_HOURS * 3600e3);
  return {
    goldDate: day,
    goldFactor: 1 + (hash01(`gold:${day}`) - 0.5) * 0.06, // ±3% per day
    stoneWindow: { from: stoneFrom.toISOString(), to: stoneTo.toISOString() },
    stoneFactor: 1 + (hash01(`stone:${stoneFrom.toISOString()}`) - 0.5) * 0.1, // ±5% per 3-hour window
    validUntil: stoneTo.toISOString(),
  };
}

// ---------- Price book (loaded once per server process) ----------

let bookPromise;
function priceBook() {
  bookPromise ??= (async () => {
    const client = algoliasearch(process.env.FEED_APP_ID, process.env.FEED_SEARCH_API_KEY);
    const book = new Map();
    await client.browseObjects({
      indexName: process.env.PIM_INDEX_NAME,
      browseParams: {
        hitsPerPage: 1000,
        attributesToRetrieve: ['skuByMetal', 'price', 'stoneType', 'shape', 'caratMin', 'caratMax', 'metalKarat'],
      },
      aggregator: ({ hits }) => {
        for (const h of hits) {
          for (const [key, sku] of Object.entries(h.skuByMetal ?? {})) {
            const shown = h.price?.byMetal?.[key]?.shown ?? h.price?.from?.shown;
            if (book.has(sku) || shown == null) continue;
            const { stoneType = [], shape = [], caratMin, caratMax, metalKarat = [] } = h;
            book.set(sku, { shown, stoneType, shape, caratMin, caratMax, metalKarat });
          }
        }
      },
    });
    return book;
  })().catch((err) => {
    bookPromise = undefined; // retry on the next call
    throw err;
  });
  return bookPromise;
}

// ---------- Pricing ----------

// How much of the price is metal vs stone
function metalShare({ stoneType = [], shape = [] }) {
  if (!stoneType.length || shape.includes('No Stone')) return 1;
  if (stoneType.some((s) => /diamond/i.test(s))) return 0.3;
  return 0.5; // gemstones
}

// £ per carat^1.5 of a larger stone (mock)
function stonePerCt({ stoneType = [] }) {
  if (stoneType.some((s) => /lab/i.test(s))) return 900;
  if (stoneType.some((s) => /diamond/i.test(s))) return 3200;
  return 1000;
}

const KARAT_COST = { '9K': 1, '10K': 1.1, '14K': 1.35, '18K': 1.7, Platinum: 2.1, 950: 2.1 };
const EPS = 0.001;

function priceOne(entry, rates, carats) {
  const share = metalShare(entry);
  const metalPart = entry.shown * share * rates.goldFactor;
  const stonePart = entry.shown * (1 - share) * rates.stoneFactor;
  const base = metalPart + stonePart; // the SKU itself, at today's rates

  // Carat upgrades: from the design's smallest carat (the SKU) to its largest, or to the ticked carats
  let fromCarat = null;
  let toCarat = null;
  let fromExtra = 0;
  let toExtra = 0;
  if (entry.caratMin != null && entry.caratMax != null) {
    const inRange = carats.filter((c) => c >= entry.caratMin - EPS && c <= entry.caratMax + EPS);
    [fromCarat, toCarat] = inRange.length ? [inRange[0], inRange[inRange.length - 1]] : [entry.caratMin, entry.caratMax];
    const cost = (ct) => stonePerCt(entry) * ct ** 1.5 * rates.stoneFactor;
    fromExtra = cost(fromCarat) - cost(entry.caratMin);
    toExtra = cost(toCarat) - cost(entry.caratMin);
  }
  // Karat upgrade: the SKU is the cheapest karat; the dearest one the design is sold in
  const topKarat = Math.max(1, ...entry.metalKarat.map((k) => KARAT_COST[k] ?? 1));
  const karatExtra = metalPart * (topKarat - 1);

  return {
    from: { shown: Math.round(base + fromExtra), carat: fromCarat },
    to: { shown: Math.round(base + toExtra + karatExtra), carat: toCarat },
  };
}

/**
 * skus: record SKUs (skuByMetal values); carats: ticked carats (optional, e.g. [0.5, 1])
 * -> { prices: { [sku]: { from: { shown, carat }, to: { shown, carat } } }, unknown: [sku…], rates }
 * from = cheapest option (the SKU, or the smallest ticked carat); to = dearest (largest carat, highest karat)
 */
export async function priceSkus(skus, { at = new Date(), carats = [] } = {}) {
  const rates = rateWindows(at);
  const book = await priceBook();
  const ticked = [...new Set(carats.map(Number))].filter(Number.isFinite).sort((a, b) => a - b);
  const prices = {};
  const unknown = [];
  for (const sku of new Set(skus)) {
    const entry = book.get(sku);
    if (entry) prices[sku] = priceOne(entry, rates, ticked);
    else unknown.push(sku);
  }
  return { prices, unknown, rates };
}
