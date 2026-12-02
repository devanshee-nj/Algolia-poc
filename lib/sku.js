// SKU helpers. Every Algolia record has `skuByMetal` (white/yellow/rose): the SKU of that design in that colour,
// at its cheapest options, e.g. CLRN00640v1.0_MS00MT1400MFCT00ST0900SF00CF
//   _MS metal · MT band/size · MF · CT carat option · ST stone type + shape · SF clarity/colour… · CF
// Designs without a stone have an empty CT: …MFCTST99…
//
// Note: the CT code is an option number *per design*, not a global carat: CT00 is 0.20 ct on one design and
// 0.50 or 0.80 ct on others, gemstone pendants use CT12–CT20 with no carat values. So we never build SKUs by
// swapping codes; the record's SKU is sent as-is and the pricing service knows that design's options.

export function parseSku(sku) {
  const st = sku.match(/ST(\d{2})(\d{2})/);
  return {
    design: sku.split('_')[0],
    metal: sku.match(/_MS(\d{2})/)?.[1],
    carat: sku.match(/CT(\d{2})(?=ST)/)?.[1] ?? null,
    stone: st?.[1],
    shape: st?.[2],
  };
}

// SKU of a record in one metal colour (falls back to white, then any)
export function skuFor(record, metalKey) {
  const skus = record.skuByMetal ?? {};
  return skus[metalKey] ?? skus.white ?? Object.values(skus)[0] ?? null;
}
