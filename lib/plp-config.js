// PLP configuration for the product feed POC index (algolia_feed_poc).
export const INDEX_NAME = process.env.NEXT_PUBLIC_ALGOLIA_INDEX_NAME;

export const SORT_OPTIONS = [
  { value: INDEX_NAME, label: 'Most Recommended' },
  { value: `${INDEX_NAME}_price_asc`, label: 'Price: Low to High' },
  { value: `${INDEX_NAME}_price_desc`, label: 'Price: High to Low' },
];

export const CATEGORY_ATTRIBUTES = ['categories_hierarchical.lvl0', 'categories_hierarchical.lvl1'];

// Design-level facets. Which of these show, and in what order, comes from Algolia (dynamic facets).
export const REFINEMENT_FILTERS = [
  { attribute: 'stoneTypes', title: 'Stone' },
  { attribute: 'shapes', title: 'Shape' },
  { attribute: 'metalColours', title: 'Metal', swatch: true },
  { attribute: 'metalKarats', title: 'Karat' },
  { attribute: 'gender', title: 'Gender', labels: { Female: 'Women', Male: 'Men' } },
];

export const RANGE_FILTERS = [
  { attribute: 'fromPrice', title: 'Price', prefix: '£', step: 50 },
  { attribute: 'carat', title: 'Carat', suffix: 'ct', step: 0.05 },
];

// Design-level facet -> variant-level attribute, used to show the variant matching the filters
export const VARIANT_ATTRIBUTE = {
  stoneTypes: 'stoneType',
  shapes: 'shape',
  metalColours: 'metalColour',
  metalKarats: 'metalKarat',
};

export const ATTRIBUTE_LABELS = {
  'categories_hierarchical.lvl0': 'Category',
  ...Object.fromEntries(REFINEMENT_FILTERS.map((f) => [f.attribute, f.title])),
  ...Object.fromEntries(RANGE_FILTERS.map((f) => [f.attribute, f.title])),
};

export const METAL_SWATCHES = {
  Platinum: '#D9D9D6',
  'White Gold': '#E5E4E2',
  'Yellow Gold': '#E6C200',
  'Rose Gold': '#B76E79',
  Silver: '#C0C0C0',
};

// Must match contextFor() in scripts/setup-feed-index.mjs
export const categoryContext = (category) => `category-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

export function formatPrice(amount, currency = 'GBP') {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}
