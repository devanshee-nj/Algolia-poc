// MOCK external pricing API (stands in for the real pricing service).
//
// POST {
//   skus:    ['CLRN00640v1.0_MS00MT1400MFCT00ST0900SF00CF', …],   // SKUs from the Algolia records (skuByMetal)
//   carats?: [0.5, 1],                                            // ticked carats, if any
//   at?:     ISO date                                             // preview another gold day / stone window
// }
// -> { prices: { [sku]: { from: { shown, carat }, to: { shown, carat } } }, unknown: [sku…], rates }
//   from = cheapest option of that SKU's design (or at the smallest ticked carat), to = dearest option.
//   `shown` is the list price; the discount (offPct) stays on the Algolia record.
import { priceSkus } from '@/lib/mock-pricing';

const LATENCY_MS = 120; // pretend it's a network service

export async function POST(request) {
  const { skus = [], carats = [], at } = await request.json();
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
  const result = await priceSkus(skus, { at: at ? new Date(at) : new Date(), carats });
  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
