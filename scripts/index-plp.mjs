// Pulls products from the PLP API, turns them into Algolia records and pushes them.
// Usage: npm run index            (add --dry-run to only print the records)
import 'dotenv/config';
import { algoliasearch } from 'algoliasearch';
import { SKU_CODES, decode } from './sku-codes.mjs';

const {
  ALGOLIA_APP_ID,
  ALGOLIA_ADMIN_API_KEY,
  ALGOLIA_INDEX_NAME,
  PLP_API_URL,
  PLP_API_TOKEN,
  PLP_LANGUAGE = 'en',
  PLP_CATEGORIES = '',
} = process.env;

const DRY_RUN = process.argv.includes('--dry-run');

// PLP feature id -> attribute name in the Algolia record.
// fallbackToDefault: when availableValues is empty, use the product's defaultSelection.
const FEATURE_ATTRIBUTES = {
  'FEATURE-STYLE': { attribute: 'style' },
  'FEATURE-STONETYPE': { attribute: 'stoneType', fallbackToDefault: true },
  'FEATURE-SHAPE': { attribute: 'shape', fallbackToDefault: true },
  'FEATURE-SETTINGTYPE': { attribute: 'settingType' },
};

const DEFAULT_SWATCHES = {
  'White Gold': '#E5E4E2',
  'Yellow Gold': '#E6C200',
  'Rose Gold': '#B76E79',
  Platinum: '#D9D9D6',
};

const normalize = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

export const REPLICAS = {
  price_asc: `${ALGOLIA_INDEX_NAME}_price_asc`,
  price_desc: `${ALGOLIA_INDEX_NAME}_price_desc`,
  rating_desc: `${ALGOLIA_INDEX_NAME}_rating_desc`,
};

function required(name, value) {
  if (!value) throw new Error(`Missing ${name} in .env`);
  return value;
}

async function fetchPlp(categoryId, subCategoryId) {
  const url = new URL(`${PLP_API_URL.replace(/\/$/, '')}/${PLP_LANGUAGE}`);
  url.searchParams.set('categoryId', categoryId);
  if (subCategoryId) url.searchParams.set('subCategoryId', subCategoryId);

  const res = await fetch(url, {
    headers: PLP_API_TOKEN ? { Authorization: `Bearer ${PLP_API_TOKEN}` } : {},
  });
  if (!res.ok) throw new Error(`PLP API ${res.status} for ${url}`);
  const body = await res.json();
  return body.data.plp;
}

// featureId -> { valueCode -> value definition } from the filters block.
// Also reports codes where the PLP filters disagree with the SKU code list.
function buildValueLookup(filters, warnings) {
  const lookup = {};
  for (const filter of filters) {
    if (!filter.values) continue;
    lookup[filter.featureId] = Object.fromEntries(filter.values.map((v) => [v.valueCode, v]));
    for (const value of filter.values) {
      const sku = SKU_CODES[filter.featureId]?.[value.valueCode];
      if (sku && normalize(sku.en) !== normalize(value.valueName)) {
        warnings.add(`${filter.featureId} ${value.valueCode}: PLP filter says "${value.valueName}", SKU list says "${sku.en}" (using SKU list)`);
      }
    }
  }
  return lookup;
}

// SKU code list first, then the PLP filter definition; null when neither knows the code
function resolve(featureId, code, lookup) {
  const sku = decode(featureId, code, PLP_LANGUAGE);
  if (sku) return sku;
  const plp = lookup[featureId]?.[code];
  return plp ? { name: plp.displayName, swatch: plp.swatch } : null;
}

function toRecord(product, plp, lookup, report) {
  const { category } = plp;
  const price = product.priceFrom ?? {};
  const listPrice = price.listPrice ?? null;
  const salePrice = price.salePrice ?? listPrice;

  const record = {
    objectID: product.baseProductCode,
    name: product.name,
    designRef: product.designRef,
    designNumber: product.designNumber,
    baseProductCode: product.baseProductCode,
    sku: product.sku,
    slug: product.slug,
    url: `/${category.slug}/${product.slug}`,
    ornamentType: product.ornamentType,
    language: product.language,
    categoryIds: [category.categoryId],
    category: product.category,
    subCategory: [product.subCategory],
    categories: {
      lvl0: [product.category],
      lvl1: [`${product.category} > ${product.subCategory}`],
    },
    image: product.image,
    currency: price.currency,
    listPrice,
    salePrice,
    discountPercent: listPrice && salePrice < listPrice ? Math.round((1 - salePrice / listPrice) * 100) : 0,
    onSale: Boolean(listPrice && salePrice < listPrice),
    promotion: price.promotion ?? null,
    badges: product.badges ?? [],
    customisable: product.customisable,
    rating: product.rating ?? 0,
    ratingCount: product.ratingCount ?? 0,
    caratMin: product.availableValues?.['FEATURE-CARAT']?.min ?? null,
    caratMax: product.availableValues?.['FEATURE-CARAT']?.max ?? null,
    defaultSelection: product.defaultSelection ?? {},
  };

  const resolveOrReport = (featureId, code) => {
    const value = resolve(featureId, code, lookup);
    if (!value) (report.unknownCodes[featureId] ??= new Set()).add(code);
    return value;
  };
  const uniq = (list) => [...new Set(list)];

  // Codes -> display names, so Algolia facets show readable values
  for (const [featureId, { attribute, fallbackToDefault }] of Object.entries(FEATURE_ATTRIBUTES)) {
    let codes = product.availableValues?.[featureId] ?? [];
    if (!codes.length && fallbackToDefault && record.defaultSelection[featureId]) {
      codes = [record.defaultSelection[featureId]];
      report.fallbacks[attribute] = (report.fallbacks[attribute] ?? 0) + 1;
    }
    record[attribute] = uniq(codes.map((code) => resolveOrReport(featureId, code)?.name).filter(Boolean));
  }

  // Metal: 16 codes collapse into colour (the site's swatch filter) + karat
  const metals = (product.availableValues?.['FEATURE-METAL'] ?? [])
    .map((code) => resolveOrReport('FEATURE-METAL', code))
    .filter(Boolean);
  const swatchFor = (colour) =>
    Object.values(lookup['FEATURE-METAL'] ?? {}).find((m) => m.displayName === colour)?.swatch ?? DEFAULT_SWATCHES[colour];
  record.metal = uniq(metals.map((m) => m.colour));
  record.metalKarat = uniq(metals.map((m) => m.karat));
  record.metalVariants = metals.map((m) => m.name);
  record.metalSwatches = record.metal.map((colour) => ({ name: colour, swatch: swatchFor(colour) }));

  // Readable default configuration (what the "From" price is for)
  record.defaultSpec = Object.fromEntries(
    Object.entries(record.defaultSelection)
      .map(([featureId, code]) => [featureId.replace('FEATURE-', '').toLowerCase(), resolveOrReport(featureId, code)?.name])
      .filter(([, name]) => name)
  );
  record.defaultCarat = decode('FEATURE-CARAT', record.defaultSelection['FEATURE-CARAT'])?.value ?? null;

  return record;
}

// Same product in several categories -> one record listing all of them
function mergeRecord(existing, incoming) {
  for (const key of ['categoryIds', 'subCategory']) {
    existing[key] = [...new Set([...existing[key], ...incoming[key]])];
  }
  for (const lvl of ['lvl0', 'lvl1']) {
    existing.categories[lvl] = [...new Set([...existing.categories[lvl], ...incoming.categories[lvl]])];
  }
  return existing;
}

const settings = {
  searchableAttributes: [
    'name',
    'designRef,baseProductCode,sku,designNumber',
    'unordered(category)',
    'unordered(subCategory)',
    'unordered(style)',
    'unordered(shape)',
    'unordered(metal)',
    'unordered(metalVariants)',
    'unordered(stoneType)',
  ],
  attributesForFaceting: [
    'categories.lvl0',
    'categories.lvl1',
    'style',
    'stoneType',
    'shape',
    'metal',
    'metalKarat',
    'settingType',
    'onSale',
    'filterOnly(categoryIds)',
    'filterOnly(language)',
  ],
  customRanking: ['desc(rating)', 'desc(ratingCount)'],
  // Dynamic facets: which filters the PLP shows and in what order (editable in the dashboard)
  renderingContent: {
    facetOrdering: {
      facets: { order: ['metal', 'metalKarat', 'shape', 'stoneType', 'style', 'settingType'] },
      values: {
        metal: { order: ['Platinum', 'Yellow Gold', 'White Gold', 'Rose Gold'], sortRemainingBy: 'count' },
        metalKarat: { order: ['9K', '10K', '14K', '18K', 'Platinum'], sortRemainingBy: 'alpha' },
      },
    },
  },
  replicas: Object.values(REPLICAS),
};

// Per-category facets: the PLP sends its category slug as a rule context
const RULES = [
  {
    objectID: 'facets-engagement-rings',
    description: 'Engagement Rings PLP: Style first, like the live site',
    conditions: [{ context: 'engagement-rings' }],
    consequence: {
      params: {
        renderingContent: {
          facetOrdering: {
            facets: { order: ['style', 'stoneType', 'shape', 'metal', 'metalKarat', 'settingType'] },
            values: settings.renderingContent.facetOrdering.values,
          },
        },
      },
    },
  },
];

const DEFAULT_RANKING = ['typo', 'geo', 'words', 'filters', 'proximity', 'attribute', 'exact', 'custom'];
const replicaRanking = {
  [REPLICAS.price_asc]: ['asc(salePrice)', ...DEFAULT_RANKING],
  [REPLICAS.price_desc]: ['desc(salePrice)', ...DEFAULT_RANKING],
  [REPLICAS.rating_desc]: ['desc(rating)', 'desc(ratingCount)', ...DEFAULT_RANKING],
};

async function main() {
  required('PLP_API_URL', PLP_API_URL);
  required('ALGOLIA_INDEX_NAME', ALGOLIA_INDEX_NAME);
  const pages = PLP_CATEGORIES.split(',').map((s) => s.trim()).filter(Boolean);
  if (!pages.length) throw new Error('PLP_CATEGORIES is empty');

  const records = new Map();
  const report = { unknownCodes: {}, fallbacks: {}, conflicts: new Set() };

  for (const page of pages) {
    const [categoryId, subCategoryId] = page.split(':');
    const plp = await fetchPlp(categoryId, subCategoryId);
    const lookup = buildValueLookup(plp.filters, report.conflicts);
    console.log(`Fetched ${plp.products.length} products from ${plp.category.slug}`);

    for (const product of plp.products) {
      const record = toRecord(product, plp, lookup, report);
      const existing = records.get(record.objectID);
      records.set(record.objectID, existing ? mergeRecord(existing, record) : record);
    }
  }

  for (const message of report.conflicts) console.warn(`! Code conflict - ${message}`);
  for (const [featureId, codes] of Object.entries(report.unknownCodes)) {
    console.warn(`! ${featureId}: unknown codes, skipped -> ${[...codes].sort().join(', ')}`);
  }
  for (const [attribute, count] of Object.entries(report.fallbacks)) {
    console.warn(`! ${attribute}: empty availableValues on ${count} product(s), used defaultSelection instead`);
  }

  const objects = [...records.values()];
  if (DRY_RUN) {
    console.log(JSON.stringify(objects, null, 2));
    return;
  }

  const client = algoliasearch(required('ALGOLIA_APP_ID', ALGOLIA_APP_ID), required('ALGOLIA_ADMIN_API_KEY', ALGOLIA_ADMIN_API_KEY));
  const indexName = ALGOLIA_INDEX_NAME;

  const { taskID: settingsTask } = await client.setSettings({ indexName, indexSettings: settings, forwardToReplicas: false });
  await client.waitForTask({ indexName, taskID: settingsTask });

  for (const [replica, ranking] of Object.entries(replicaRanking)) {
    const { taskID } = await client.setSettings({
      indexName: replica,
      indexSettings: { ...settings, replicas: undefined, ranking },
    });
    await client.waitForTask({ indexName: replica, taskID });
  }

  const { taskID: rulesTask } = await client.saveRules({ indexName, rules: RULES, forwardToReplicas: true });
  await client.waitForTask({ indexName, taskID: rulesTask });

  // Full refresh: clear, then push everything again
  const { taskID: clearTask } = await client.clearObjects({ indexName });
  await client.waitForTask({ indexName, taskID: clearTask });
  await client.saveObjects({ indexName, objects, waitForTasks: true });

  console.log(`Indexed ${objects.length} records into "${indexName}" (+ ${Object.keys(replicaRanking).length} sort replicas)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
