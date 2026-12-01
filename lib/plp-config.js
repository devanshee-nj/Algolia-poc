// PLP configuration for the PIM product index v2 (ALLPRODUCTS_PIM_INDEX_V2).
//
// Record model: one record per variant = design group (product × stone) × shape × metal family
// (WH = white gold / platinum / silver, YE = yellow, RO = rose). The index shows one card per design
// group (distinct on designGroupId). Every record's price.from is the price of its own metal, so
// metal + price filters intersect on the same variant in Algolia, and the card shows that variant's price.
//
// The index is used as-is (nothing is configured in Algolia from this repo), so facet order and
// query understanding live here and in lib/query-parser.js.
export const INDEX_NAME = process.env.NEXT_PUBLIC_ALGOLIA_INDEX_NAME;

export const SITE_URL = 'https://www.diamondsfactory.co.uk';
// Record urls are relative ("/design/...")
export const productUrl = (hit) => (hit.url?.startsWith('/') ? `${SITE_URL}${hit.url}` : hit.url);

// The index ranks by desc(popularity), asc(price.from.sale). Its replicas (products_v2_en_price_asc/_desc,
// _carat_asc, _discount_desc) have no customRanking yet, so they don't sort; add them here once they do.
export const SORT_OPTIONS = [{ value: INDEX_NAME, label: 'Recommended' }];

// Facet counts on this index count variants, not designs (distinct is on designGroupId, and
// facetingAfterDistinct only counts each design's top variant). Neither matches the result count,
// so per-value counts are hidden; the total ("N designs") is exact.
export const SHOW_FACET_COUNTS = false;

export const CATEGORY_ATTRIBUTES = ['categories.lvl0', 'categories.lvl1', 'categories.lvl2'];

// Metal facet values -> swatch (filters)
export const METALS = {
  'White Gold': '#e9edf0',
  'Yellow Gold': '#f7d465',
  'Rose Gold': '#f3c3ab',
  Platinum: '#d9d9d6',
  Silver: '#c0c0c0',
  'Mixed metals': 'linear-gradient(135deg, #f7d465 33%, #e9edf0 33% 66%, #f3c3ab 66%)',
};
const byOrder = (order) => (a, b) => {
  const [i, j] = [order.indexOf(a.name), order.indexOf(b.name)];
  return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.name.localeCompare(b.name);
};
const metalOrder = byOrder(Object.keys(METALS));
const karatOrder = byOrder(['9K', '10K', '14K', '18K', '950', 'Silver']);

// Card swatch colour (metalSwatches[].colour) -> key in price.byMetal / imageByMetal.
// Two-tone codes (Ww, Yw, Rw) have no price or image of their own (data issue; labels are guesses).
export const SWATCH_KEYS = { White: 'white', Yellow: 'yellow', Rose: 'rose' };
export const SWATCH_LABELS = { White: 'White', Yellow: 'Yellow', Rose: 'Rose', Ww: 'White two-tone', Yw: 'Yellow & white', Rw: 'Rose & white' };

// The record's own metal family, from its metal list ("Rose Gold" -> rose; Platinum/Silver/White Gold -> white)
export function variantMetalKey(hit) {
  const metals = hit.metal ?? [];
  if (metals.includes('Rose Gold')) return 'rose';
  if (metals.includes('Yellow Gold')) return 'yellow';
  if (metals.includes('Mixed metals')) return 'mixed';
  return 'white';
}

// stoneType is filter-only on the index (Algolia returns no values for it), so the Stone panel lists
// these options itself, without counts. Combined values ("Natural Ruby & Natural Diamond") aren't listed.
export const STONE_TYPES = [
  'Natural Diamond', 'Lab Diamond', 'Natural Moissanite', 'Natural Blue Sapphire', 'Natural Emerald', 'Natural Ruby',
  'Natural Yellow Diamond', 'Natural Black Diamond', 'Natural Tanzanite', 'Natural Aquamarine', 'Natural Amethyst',
  'Natural Peridot', 'Natural Citrine', 'Natural Pink Tourmaline',
];

const hideNoStone = (items) => items.filter((item) => item.value !== 'No Stone');

// Every facet the PLP can show. Which ones render, and in what order, comes from FACET_ORDER.
export const REFINEMENT_FILTERS = [
  { attribute: 'stoneType', title: 'Stone', options: STONE_TYPES },
  { attribute: 'shape', title: 'Shape', transformItems: hideNoStone },
  { attribute: 'metal', title: 'Metal', swatches: METALS, sortBy: metalOrder },
  { attribute: 'metalKarat', title: 'Karat', sortBy: karatOrder, labels: { 950: 'Platinum 950' } },
  { attribute: 'jewelleryType', title: 'Type' },
  { attribute: 'settingType', title: 'Setting' },
  { attribute: 'profile', title: 'Band Profile' },
  { attribute: 'bandWidthMm', title: 'Band Width (mm)' },
  { attribute: 'depthMm', title: 'Band Depth (mm)' },
  { attribute: 'lengths', title: 'Length (inches)' },
  { attribute: 'price.badges', title: 'Offer' },
];

// Facet order per top-level category (categories.lvl0). Used unless the index sends its own order
// (Facet display / renderingContent in the dashboard). stoneType, shape, metal and metalKarat are in
// every list, so filters understood from a search always have a widget to apply to.
export const FACET_ORDER = {
  default: ['jewelleryType', 'stoneType', 'shape', 'metal', 'metalKarat', 'settingType', 'price.badges'],
  'Engagement Rings': ['shape', 'stoneType', 'metal', 'metalKarat', 'settingType', 'price.badges'],
  'Wedding Rings': ['metal', 'metalKarat', 'profile', 'bandWidthMm', 'depthMm', 'stoneType', 'shape', 'price.badges'],
  'Diamond Rings': ['stoneType', 'shape', 'metal', 'metalKarat', 'settingType', 'bandWidthMm', 'price.badges'],
  Gemstones: ['stoneType', 'jewelleryType', 'shape', 'metal', 'metalKarat', 'settingType', 'price.badges'],
  'Diamond Earrings': ['stoneType', 'shape', 'metal', 'metalKarat', 'settingType', 'price.badges'],
  Pendants: ['stoneType', 'shape', 'metal', 'metalKarat', 'jewelleryType', 'lengths', 'price.badges'],
  Bracelets: ['stoneType', 'metal', 'metalKarat', 'shape', 'lengths', 'price.badges'],
};

// Price filter on the variant's own price, so it intersects with the metal filter
export const PRICE_FILTER = { attribute: 'price.from.sale', title: 'Price', prefix: '£', step: 50 };
// Carat matches products whose range overlaps the input: caratMax >= min and caratMin <= max
export const CARAT_FILTER = { title: 'Carat', suffix: 'ct', step: 0.05, minAttribute: 'caratMax', maxAttribute: 'caratMin' };

export const ATTRIBUTE_LABELS = {
  'categories.lvl0': 'Category',
  ...Object.fromEntries(REFINEMENT_FILTERS.map((f) => [f.attribute, f.title])),
  'price.from.sale': 'Price',
  caratMin: 'Carat',
  caratMax: 'Carat',
};

export const VALUE_LABELS = Object.fromEntries(
  REFINEMENT_FILTERS.filter((f) => f.labels).map((f) => [f.attribute, f.labels])
);

export function formatPrice(amount, currency = 'GBP') {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}
