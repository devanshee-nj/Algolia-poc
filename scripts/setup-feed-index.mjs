// Builds the POC index from the full product feed (~48k variant records).
// Reads FEED_INDEX_NAME (never modified), enriches each record, and writes FEED_POC_INDEX_NAME
// with settings, sort replicas, dynamic-facet rules, natural-language rules and synonyms.
// Usage: npm run setup:feed   (--dry-run: print a few enriched records; --settings-only: skip records)
import 'dotenv/config';
import { algoliasearch } from 'algoliasearch';

const {
  FEED_APP_ID,
  FEED_WRITE_API_KEY,
  FEED_INDEX_NAME = 'algolia_feed',
  FEED_POC_INDEX_NAME = 'algolia_feed_poc',
} = process.env;

const DRY_RUN = process.argv.includes('--dry-run');
const SETTINGS_ONLY = process.argv.includes('--settings-only'); // skip re-uploading records
const SOURCE = FEED_INDEX_NAME;
const TARGET = FEED_POC_INDEX_NAME;
const REPLICAS = { price_asc: `${TARGET}_price_asc`, price_desc: `${TARGET}_price_desc` };

if (!FEED_APP_ID || !FEED_WRITE_API_KEY) throw new Error('Missing FEED_APP_ID / FEED_WRITE_API_KEY in .env');
if (SOURCE === TARGET) throw new Error('Refusing to write into the source feed index');

const client = algoliasearch(FEED_APP_ID, FEED_WRITE_API_KEY);

// Fields from the Google Shopping feed that the PLP doesn't need
const DROP_FIELDS = [
  'shipping', 'mobile_link', 'included_destination', 'identifier_exists', 'condition',
  'age_group', 'google_product_category', 'custom_label_0', 'custom_label_1', 'custom_label_2',
  'color', 'brand', 'availability',
];

// ---------- Enrichment ----------

function parseHighlights(highlights = []) {
  const out = {};
  for (const h of highlights) {
    const i = h.indexOf(':');
    if (i > 0) out[h.slice(0, i).trim()] = h.slice(i + 1).trim();
  }
  return out;
}

// "9K White Gold" -> { metal, colours: ['White Gold'], karat: '9K' }
function parseMetal(material = '') {
  const metal = material.replace(/\((\d+)\)/, ' ($1)').replace(/\s+/g, ' ').trim();
  if (/platinum/i.test(material)) return { metal, colours: ['Platinum'], karat: 'Platinum' };
  if (/silver/i.test(material)) return { metal, colours: ['Silver'], karat: 'Silver' };
  const karat = material.match(/(\d+)\s*k/i)?.[1];
  const colours = [...material.matchAll(/(white|yellow|rose)\s+gold/gi)].map(
    (m) => `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} Gold`
  );
  return { metal, colours: [...new Set(colours)], karat: karat ? `${karat}K` : null };
}

function parseCarat(text) {
  const value = text?.match(/(\d+(?:\.\d+)?)\s*ct/i)?.[1];
  return value ? Number(value) : null;
}

function enrich(record) {
  const hl = parseHighlights(record.highlights);
  const { metal, colours, karat } = parseMetal(record.material);
  const lvl0 = record.categories_hierarchical?.lvl0;
  const lvl1 = record.categories_hierarchical?.lvl1;
  const price = record.price;
  const salePrice = record.sale_price ?? price;

  const out = { ...record };
  for (const field of DROP_FIELDS) delete out[field];

  return {
    ...out,
    title: record.name.split(' | ')[0].trim(),
    design: record.item_group_id?.split('_')[0] ?? record.objectID,
    category: lvl0 ?? null,
    subCategory: lvl1 ? lvl1.split(' > ').pop() : null,
    stoneType: record.custom_label_3 ?? hl['Diamond Type'] ?? null,
    shape: record.pattern ? record.pattern.split(/\s*&\s*/) : [],
    metal,
    metalColour: colours,
    metalKarat: karat,
    // Highlights first; otherwise the first "x ct.wt." in the description (centre stone, approximate)
    carat: parseCarat(hl.Carat) ?? parseCarat(record.description),
    caratApprox: hl.Carat ? /approx/i.test(hl.Carat) : true,
    price,
    sale_price: salePrice,
    onSale: salePrice < price,
    discountPercent: salePrice < price ? Math.round((1 - salePrice / price) * 100) : 0,
  };
}

// Design-level values (union across all variants of a design). The PLP shows one card per design,
// so facets and price filters use these: counts then equal the number of designs you get on click.
// Variant-level fields (shape, stoneType, metalColour…) stay for the card and for picking the
// variant shown on the card.
const COLOUR_ORDER = ['Platinum', 'White Gold', 'Yellow Gold', 'Rose Gold', 'Silver'];

function addDesignValues(records) {
  const byDesign = new Map();
  for (const r of records) {
    const d = byDesign.get(r.design) ?? {
      stoneTypes: new Set(), shapes: new Set(), metalColours: new Set(), metalKarats: new Set(), minPrice: Infinity,
    };
    if (r.stoneType) d.stoneTypes.add(r.stoneType);
    r.shape.forEach((s) => d.shapes.add(s));
    r.metalColour.forEach((c) => d.metalColours.add(c));
    if (r.metalKarat) d.metalKarats.add(r.metalKarat);
    d.minPrice = Math.min(d.minPrice, r.sale_price);
    byDesign.set(r.design, d);
  }
  for (const r of records) {
    const d = byDesign.get(r.design);
    r.stoneTypes = [...d.stoneTypes];
    r.shapes = [...d.shapes];
    r.metalColours = COLOUR_ORDER.filter((c) => d.metalColours.has(c));
    r.metalKarats = [...d.metalKarats];
    r.fromPrice = d.minPrice;
  }
  return byDesign.size;
}

// ---------- Index configuration ----------

const FACETS = ['shapes', 'stoneTypes', 'metalColours', 'metalKarats', 'gender'];
// Design-level facet -> variant-level attribute (filterOnly, used to pick the variant shown)
const VARIANT_OF = { shapes: 'shape', stoneTypes: 'stoneType', metalColours: 'metalColour', metalKarats: 'metalKarat' };
const VARIANT_FILTERS = Object.values(VARIANT_OF);

const VALUE_ORDER = {
  metalColours: { order: COLOUR_ORDER, sortRemainingBy: 'count' },
  metalKarats: { order: ['9K', '14K', '18K', 'Platinum', 'Silver'], sortRemainingBy: 'alpha' },
  stoneTypes: { order: ['Natural Diamond', 'Lab-Created Diamond', 'Moissanite'], sortRemainingBy: 'count' },
};

const facetOrdering = (order) => ({ facetOrdering: { facets: { order }, values: VALUE_ORDER } });

const settings = {
  searchableAttributes: [
    'title',
    'unordered(category),unordered(subCategory),unordered(categories)',
    'unordered(stoneType)',
    'unordered(shape)',
    'unordered(metal),unordered(metalColour)',
    'unordered(highlights)',
    'design,item_group_id,objectID',
    'unordered(description)',
  ],
  attributesForFaceting: [
    'categories_hierarchical.lvl0',
    'categories_hierarchical.lvl1',
    'category',
    ...FACETS,
    'onSale',
    'filterOnly(design)',
    ...VARIANT_FILTERS.map((a) => `filterOnly(${a})`),
  ],
  // One card per design; the page also sends facetingAfterDistinct so counts are per design
  attributeForDistinct: 'design',
  distinct: true,
  customRanking: ['desc(onSale)', 'desc(discountPercent)'],
  indexLanguages: ['en'],
  queryLanguages: ['en'],
  ignorePlurals: ['en'],
  removeStopWords: ['en'],
  // Filler words in natural-language queries shouldn't be required to match
  optionalWords: ['cut', 'shape', 'shaped', 'style', 'with', 'jewellery', 'jewelry', 'piece'],
  removeWordsIfNoResults: 'allOptional',
  // Default dynamic facets (no category chosen)
  renderingContent: facetOrdering(['stoneTypes', 'shapes', 'metalColours', 'metalKarats', 'gender']),
  replicas: Object.values(REPLICAS).map((name) => `virtual(${name})`),
};

// Dynamic facets per category: the page sends the selected category as a rule context
const CATEGORY_FACETS = {
  'Engagement Ring': ['shapes', 'stoneTypes', 'metalColours', 'metalKarats', 'gender'],
  'Wedding Ring': ['gender', 'metalColours', 'metalKarats', 'stoneTypes'],
  'Diamond Ring': ['stoneTypes', 'shapes', 'metalColours', 'metalKarats'],
  Gemstone: ['stoneTypes', 'metalColours', 'shapes', 'metalKarats'],
  Earrings: ['stoneTypes', 'metalColours', 'shapes', 'metalKarats', 'gender'],
  Pendant: ['stoneTypes', 'metalColours', 'shapes', 'metalKarats'],
  Bracelet: ['metalColours', 'stoneTypes', 'metalKarats', 'shapes'],
};

const contextFor = (category) => `category-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

const facetRules = Object.entries(CATEGORY_FACETS).map(([category, order]) => ({
  objectID: `facets-${contextFor(category)}`,
  description: `Dynamic facets: ${category}`,
  conditions: [{ context: contextFor(category) }],
  consequence: { params: { renderingContent: facetOrdering(order) } },
}));

// Natural-language query understanding: words in the query that match a facet value
// become filters (e.g. "oval rose gold ring" -> shapes:Oval AND metalColours:Rose Gold)
const NLP_FACETS = ['shapes', 'stoneTypes', 'metalColours', 'metalKarats', 'category'];
const facetPatternRules = NLP_FACETS.map((facet) => ({
  objectID: `nlp-facet-${facet}`,
  description: `NLP: detect ${facet} values in the query and filter on them`,
  conditions: [{ anchoring: 'contains', pattern: `{facet:${facet}}`, alternatives: true }],
  consequence: { params: { automaticFacetFilters: [{ facet, disjunctive: true }] } },
}));

// Everyday phrases that don't match a facet value word-for-word
const PHRASES = [
  { phrase: 'lab grown', facet: 'stoneTypes', value: 'Lab-Created Diamond' },
  { phrase: 'lab created', facet: 'stoneTypes', value: 'Lab-Created Diamond' },
  { phrase: 'lab diamond', facet: 'stoneTypes', value: 'Lab-Created Diamond' },
  { phrase: 'natural', facet: 'stoneTypes', value: 'Natural Diamond' },
  { phrase: 'mined', facet: 'stoneTypes', value: 'Natural Diamond' },
  { phrase: 'sapphire', facet: 'stoneTypes', value: 'Blue Sapphire' },
  { phrase: 'pearl', facet: 'stoneTypes', value: 'Freshwater Pearl' },
  { phrase: 'mens', facet: 'gender', value: 'Male' },
  { phrase: "men's", facet: 'gender', value: 'Male' },
  { phrase: 'for him', facet: 'gender', value: 'Male' },
  { phrase: 'womens', facet: 'gender', value: 'Female' },
  { phrase: "women's", facet: 'gender', value: 'Female' },
  { phrase: 'for her', facet: 'gender', value: 'Female' },
  { phrase: 'engagement', facet: 'category', value: 'Engagement Ring' },
  { phrase: 'wedding band', facet: 'category', value: 'Wedding Ring' },
  { phrase: 'wedding', facet: 'category', value: 'Wedding Ring' },
  { phrase: 'earring', facet: 'category', value: 'Earrings' },
  { phrase: 'studs', facet: 'category', value: 'Earrings' },
  { phrase: 'necklace', facet: 'category', value: 'Pendant' },
  { phrase: 'pendant', facet: 'category', value: 'Pendant' },
  { phrase: 'bracelet', facet: 'category', value: 'Bracelet' },
];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const phraseRules = PHRASES.map(({ phrase, facet, value }) => ({
  objectID: `nlp-phrase-${slug(phrase)}`,
  description: `NLP: "${phrase}" -> ${facet}:${value}`,
  conditions: [{ anchoring: 'contains', pattern: phrase, alternatives: true }],
  consequence: {
    params: {
      filters: `${facet}:"${value}"`,
      // The phrase is removed from the query, so also prefer the matching variant for the card
      ...(VARIANT_OF[facet] && { optionalFilters: [`${VARIANT_OF[facet]}:${value}`] }),
      query: { edits: [{ type: 'remove', delete: phrase }] },
    },
  },
}));

const synonyms = [
  { objectID: 'syn-ring', type: 'synonym', synonyms: ['ring', 'rings', 'band', 'bands'] },
  { objectID: 'syn-solitaire', type: 'synonym', synonyms: ['solitaire', 'single stone'] },
  { objectID: 'syn-trilogy', type: 'synonym', synonyms: ['trilogy', 'three stone', '3 stone'] },
  { objectID: 'syn-eternity', type: 'synonym', synonyms: ['eternity', 'infinity'] },
  { objectID: 'syn-cushion', type: 'synonym', synonyms: ['cushion', 'pillow'] },
  { objectID: 'syn-pear', type: 'synonym', synonyms: ['pear', 'teardrop', 'drop'] },
  { objectID: 'syn-necklace', type: 'synonym', synonyms: ['necklace', 'pendant', 'chain'] },
  { objectID: 'syn-diamond', type: 'synonym', synonyms: ['diamond', 'diamonds', 'sparkly'] },
];

// ---------- Run ----------

async function main() {
  console.log(`Reading "${SOURCE}" (read-only)…`);
  const source = [];
  await client.browseObjects({
    indexName: SOURCE,
    browseParams: { attributesToRetrieve: ['*'] },
    aggregator: (res) => source.push(...res.hits),
  });

  const records = source.map(enrich);
  const designs = addDesignValues(records);
  console.log(`Enriched ${records.length} records (${designs} designs)`);
  console.log(`  missing carat: ${records.filter((r) => r.carat == null).length}, missing metal colour: ${records.filter((r) => !r.metalColour.length).length}`);

  if (DRY_RUN) {
    console.log(JSON.stringify(records.slice(0, 2), null, 2));
    return;
  }

  // Settings changes on 48k records can take minutes to apply
  const wait = (indexName, taskID) => client.waitForTask({ indexName, taskID, maxRetries: 1000 });

  console.log(`Writing "${TARGET}"…`);
  await wait(TARGET, (await client.setSettings({ indexName: TARGET, indexSettings: settings })).taskID);
  // Virtual replicas inherit the index-level settings (searchable/facet attributes, distinct attribute)
  // but not query-time ones such as distinct and renderingContent, so those are set explicitly
  const { replicas, attributeForDistinct, attributesForFaceting, searchableAttributes, indexLanguages, optionalWords, ...replicaBase } =
    settings;
  for (const [key, replica] of Object.entries(REPLICAS)) {
    const indexSettings = {
      ...replicaBase,
      customRanking: [key === 'price_asc' ? 'asc(fromPrice)' : 'desc(fromPrice)'],
      relevancyStrictness: 0,
    };
    await wait(replica, (await client.setSettings({ indexName: replica, indexSettings })).taskID);
  }

  const rules = [...facetRules, ...facetPatternRules, ...phraseRules];
  await wait(TARGET, (await client.saveRules({ indexName: TARGET, rules, forwardToReplicas: true, clearExistingRules: true })).taskID);
  await wait(TARGET, (await client.saveSynonyms({ indexName: TARGET, synonymHit: synonyms, forwardToReplicas: true, replaceExistingSynonyms: true })).taskID);

  if (SETTINGS_ONLY) {
    console.log(`Done (settings only): ${rules.length} rules, ${synonyms.length} synonyms`);
    return;
  }

  await wait(TARGET, (await client.clearObjects({ indexName: TARGET })).taskID);
  await client.saveObjects({ indexName: TARGET, objects: records, waitForTasks: true, batchSize: 1000 });

  console.log(`Done: ${records.length} records, ${rules.length} rules, ${synonyms.length} synonyms, replicas: ${Object.values(REPLICAS).join(', ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
