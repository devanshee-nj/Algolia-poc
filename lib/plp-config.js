// PLP configuration for the PIM product index (ALLPRODUCTS_PIM_INDEX): one record per product code.
// The index is used as-is (nothing is configured in Algolia from this repo), so facet order and
// query understanding live here and in lib/query-parser.js.
export const INDEX_NAME = process.env.NEXT_PUBLIC_ALGOLIA_INDEX_NAME;

export const SITE_URL = 'https://www.diamondsfactory.co.uk';
// Record urls are relative ("/design/...")
export const productUrl = (hit) => (hit.url?.startsWith('/') ? `${SITE_URL}${hit.url}` : hit.url);

// The index ranks by asc(priceFrom). Its replicas (products_en_price_asc/_desc, _carat_asc,
// _discount_desc) have no customRanking yet, so they don't sort; add them here once they do.
export const SORT_OPTIONS = [{ value: INDEX_NAME, label: 'Recommended' }];

// Products without a price aren't shown
export const BASE_FILTERS = 'priceFrom > 0';

export const CATEGORY_ATTRIBUTES = ['categories.lvl0', 'categories.lvl1', 'categories.lvl2'];

// Metal colour facet values -> label and swatch. The two-tone codes are best guesses (data issue).
export const METAL_COLOURS = {
  White: { label: 'White', swatch: '#e9edf0' },
  Yellow: { label: 'Yellow', swatch: '#f7d465' },
  Rose: { label: 'Rose', swatch: '#f3c3ab' },
  Rw: { label: 'Rose & White', swatch: 'linear-gradient(135deg, #f3c3ab 50%, #e9edf0 50%)' },
  Yw: { label: 'Yellow & White', swatch: 'linear-gradient(135deg, #f7d465 50%, #e9edf0 50%)' },
  Ww: { label: 'White Two-Tone', swatch: 'linear-gradient(135deg, #e9edf0 50%, #c9ced2 50%)' },
  Ysl: { label: 'Yellow & Silver', swatch: 'linear-gradient(135deg, #f7d465 50%, #c0c0c0 50%)' },
};
const metalLabels = Object.fromEntries(Object.entries(METAL_COLOURS).map(([value, { label }]) => [value, label]));

// Combined values ("Oval, Pear", "Natural Ruby & Natural Diamond") are hidden from the facet lists
const hideCombined = (items) => items.filter((item) => !/,| & /.test(item.value));

// Every facet the PLP can show. Which ones render, and in what order, comes from FACET_ORDER.
export const REFINEMENT_FILTERS = [
  { attribute: 'stoneTypes', title: 'Stone', transformItems: hideCombined },
  { attribute: 'shapes', title: 'Shape', transformItems: hideCombined },
  { attribute: 'metalColours', title: 'Metal', swatch: true, labels: metalLabels },
  { attribute: 'metalKarats', title: 'Karat' },
  { attribute: 'settings', title: 'Setting' },
  { attribute: 'ringStyles', title: 'Ring Style' },
  { attribute: 'bandStyles', title: 'Band Style' },
  { attribute: 'earringStyles', title: 'Earring Style' },
  { attribute: 'widths', title: 'Width' },
  { attribute: 'lengthsInches', title: 'Length (Inches)' },
  { attribute: 'clarity', title: 'Clarity' },
  { attribute: 'colourGrades', title: 'Colour' },
  { attribute: 'cutGrades', title: 'Cut' },
  { attribute: 'certificates', title: 'Certificate' },
  { attribute: 'gemstoneQuality', title: 'Gemstone Quality' },
  { attribute: 'hasOffer', title: 'Offers', labels: { true: 'On offer', false: 'Full price' } },
];

// Facet order per top-level category (categories.lvl0). Used unless the index sends its own order
// (Facet display / renderingContent in the dashboard). The first four are always there so filters
// understood from a search always have a widget to apply to.
const NLP_FACETS = ['stoneTypes', 'shapes', 'metalColours', 'metalKarats'];
export const FACET_ORDER = {
  default: [...NLP_FACETS, 'settings', 'hasOffer'],
  'Engagement Rings': ['shapes', 'stoneTypes', 'metalColours', 'metalKarats', 'settings', 'clarity', 'colourGrades', 'certificates', 'hasOffer'],
  'Wedding Rings': ['metalColours', 'metalKarats', 'bandStyles', 'widths', 'stoneTypes', 'shapes', 'hasOffer'],
  'Diamond Rings': ['ringStyles', 'stoneTypes', 'shapes', 'metalColours', 'metalKarats', 'settings', 'clarity', 'hasOffer'],
  Gemstones: ['stoneTypes', 'gemstoneQuality', 'shapes', 'metalColours', 'metalKarats', 'settings', 'hasOffer'],
  'Diamond Earrings': ['earringStyles', 'stoneTypes', 'shapes', 'metalColours', 'metalKarats', 'settings', 'hasOffer'],
  Pendants: ['stoneTypes', 'shapes', 'metalColours', 'metalKarats', 'lengthsInches', 'hasOffer'],
  Bracelets: ['stoneTypes', 'metalColours', 'metalKarats', 'shapes', 'lengthsInches', 'hasOffer'],
};

export const PRICE_FILTER = { attribute: 'priceFrom', title: 'Price', prefix: '£', step: 50 };
// Carat matches products whose range overlaps the input: caratMax >= min and caratMin <= max
export const CARAT_FILTER = { title: 'Carat', suffix: 'ct', step: 0.05, minAttribute: 'caratMax', maxAttribute: 'caratMin' };

export const ATTRIBUTE_LABELS = {
  'categories.lvl0': 'Category',
  ...Object.fromEntries(REFINEMENT_FILTERS.map((f) => [f.attribute, f.title])),
  priceFrom: 'Price',
  caratMin: 'Carat',
  caratMax: 'Carat',
};

export const VALUE_LABELS = Object.fromEntries(
  REFINEMENT_FILTERS.filter((f) => f.labels).map((f) => [f.attribute, f.labels])
);

export function formatPrice(amount, currency = 'GBP') {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}
