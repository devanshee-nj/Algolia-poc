// PLP options mirrored from the PLP API "filters" / "sort" blocks.
export const INDEX_NAME = process.env.NEXT_PUBLIC_ALGOLIA_INDEX_NAME;

export const PAGE_SCOPE = {
  language: 'en',
  categoryId: 'CATEGORY-0001',
  title: 'Engagement Rings',
  // Rule context: lets Algolia rules change facets per category
  ruleContext: 'engagement-rings',
};

export const SORT_OPTIONS = [
  { value: INDEX_NAME, label: 'Most Recommended' },
  { value: `${INDEX_NAME}_price_asc`, label: 'Price: Low to High' },
  { value: `${INDEX_NAME}_price_desc`, label: 'Price: High to Low' },
  { value: `${INDEX_NAME}_rating_desc`, label: 'Top Rated' },
];

export const REFINEMENT_FILTERS = [
  { attribute: 'style', title: 'Style' },
  { attribute: 'stoneType', title: 'Stone' },
  { attribute: 'shape', title: 'Shape' },
  { attribute: 'metal', title: 'Metal', swatch: true },
  { attribute: 'metalKarat', title: 'Karat' },
  { attribute: 'settingType', title: 'Setting Type' },
];

export const METAL_SWATCHES = {
  Platinum: '#D9D9D6',
  'Yellow Gold': '#E6C200',
  'White Gold': '#E5E4E2',
  'Rose Gold': '#B76E79',
};

export const PRICE_BUCKETS = [
  { label: 'All' },
  { label: 'Under £500', end: 500 },
  { label: '£500 - £1000', start: 500, end: 1000 },
  { label: '£1000 - £1500', start: 1000, end: 1500 },
  { label: '£1500 - £2000', start: 1500, end: 2000 },
  { label: '£2000 - £2500', start: 2000, end: 2500 },
  { label: '£2500+', start: 2500 },
];

// A product matches a carat preset when its carat range overlaps the preset.
export const CARAT_PRESETS = [
  { label: '0.20 - 3.00 ct', min: 0.2, max: 3 },
  { label: '3.50 - 10.00 ct', min: 3.5, max: 10 },
];

export function formatPrice(amount, currency = 'GBP') {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}
