'use client';

import { useState } from 'react';
import { liteClient as algoliasearch } from 'algoliasearch/lite';
import {
  Configure,
  Hits,
  InstantSearch,
  Pagination,
  SortBy,
  useInstantSearch,
  useSearchBox,
  useStats,
} from 'react-instantsearch';
import Filters from './components/Filters';
import ProductCard from './components/ProductCard';
import { INDEX_NAME, SORT_OPTIONS, VARIANT_ATTRIBUTE, categoryContext } from '@/lib/plp-config';
import { parseQuery } from '@/lib/query-parser';

const searchClient = algoliasearch(
  process.env.NEXT_PUBLIC_ALGOLIA_APP_ID,
  process.env.NEXT_PUBLIC_ALGOLIA_SEARCH_API_KEY
);

// Labels for the natural-language rules on the index (see scripts/setup-feed-index.mjs)
const RULE_LABELS = {
  'nlp-facet-shapes': 'shape',
  'nlp-facet-stoneTypes': 'stone',
  'nlp-facet-metalColours': 'metal colour',
  'nlp-facet-metalKarats': 'karat',
  'nlp-facet-category': 'category',
};
const ruleLabel = (id) =>
  RULE_LABELS[id] ?? (id.startsWith('nlp-phrase-') ? `"${id.replace('nlp-phrase-', '').replace(/-/g, ' ')}"` : null);

// Per-search params that depend on what the shopper has selected
function SearchConfig() {
  const { indexUiState } = useInstantSearch();
  const category = indexUiState.hierarchicalMenu?.['categories_hierarchical.lvl0']?.[0];

  // Show the variant matching the selected filters on each design card
  const optionalFilters = Object.entries(indexUiState.refinementList ?? {}).flatMap(([attribute, values]) =>
    VARIANT_ATTRIBUTE[attribute] ? values.map((v) => `${VARIANT_ATTRIBUTE[attribute]}:${v}`) : []
  );

  return (
    <Configure
      hitsPerPage={24}
      facetingAfterDistinct
      getRankingInfo
      optionalFilters={optionalFilters}
      // Dynamic facets per category (rules on the index)
      ruleContexts={category ? [categoryContext(category)] : []}
    />
  );
}

// Plain typing searches as you type; on Enter, price/carat phrases become filters
function SmartSearchBox() {
  const { query, refine } = useSearchBox();
  const { setIndexUiState } = useInstantSearch();
  const [value, setValue] = useState(query);
  const [understood, setUnderstood] = useState([]);

  const onSubmit = (e) => {
    e.preventDefault();
    const parsed = parseQuery(value);
    setUnderstood(parsed.understood);
    if (!parsed.understood.length) return refine(value);
    setValue(parsed.query);
    setIndexUiState((state) => ({
      ...state,
      query: parsed.query,
      page: 1,
      range: { ...state.range, ...parsed.range },
    }));
  };

  return (
    <form className="search" onSubmit={onSubmit} role="search">
      <input
        className="search-input"
        type="search"
        value={value}
        placeholder='Try "oval lab grown ring in rose gold under £1500"'
        onChange={(e) => {
          setValue(e.target.value);
          setUnderstood([]);
          refine(e.target.value);
        }}
        aria-label="Search jewellery"
      />
      {understood.length > 0 && <p className="search-hint">Applied as filters: {understood.join(', ')}</p>}
    </form>
  );
}

function ResultSummary() {
  const { nbHits, processingTimeMS } = useStats();
  const { results } = useInstantSearch();
  const detected = [...new Set((results?.appliedRules ?? []).map((r) => ruleLabel(r.objectID)).filter(Boolean))];

  return (
    <div>
      <p className="result-count">
        {nbHits.toLocaleString('en-GB')} designs found <span className="muted">({processingTimeMS} ms)</span>
      </p>
      {detected.length > 0 && <p className="search-hint">Understood from your search: {detected.join(', ')}</p>}
    </div>
  );
}

export default function PlpPage() {
  return (
    <InstantSearch searchClient={searchClient} indexName={INDEX_NAME} routing future={{ preserveSharedStateOnUnmount: true }}>
      <SearchConfig />
      <main className="plp">
        <Filters />

        <section className="results">
          <SmartSearchBox />
          <div className="results-toolbar">
            <ResultSummary />
            <SortBy items={SORT_OPTIONS} classNames={{ select: 'sort-select' }} />
          </div>
          <Hits hitComponent={ProductCard} classNames={{ list: 'grid', item: 'grid-item' }} />
          <Pagination classNames={{ root: 'pagination', list: 'pagination-list', selectedItem: 'is-selected', disabledItem: 'is-disabled' }} />
        </section>
      </main>
    </InstantSearch>
  );
}
