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
import { BASE_FILTERS, INDEX_NAME, SORT_OPTIONS } from '@/lib/plp-config';
import { parseQuery } from '@/lib/query-parser';

const searchClient = algoliasearch(
  process.env.NEXT_PUBLIC_ALGOLIA_APP_ID,
  process.env.NEXT_PUBLIC_ALGOLIA_SEARCH_API_KEY
);

// One card per product. Unpriced products are left out.
function SearchConfig() {
  return <Configure hitsPerPage={24} filters={BASE_FILTERS} />;
}

// Adds the values understood from a search to the ones already selected
function mergeRefinements(current = {}, parsed) {
  const merged = { ...current };
  for (const [attribute, values] of Object.entries(parsed)) {
    merged[attribute] = [...new Set([...(merged[attribute] ?? []), ...values])];
  }
  return merged;
}

// Plain typing searches as you type; on Enter, stone / shape / metal / karat / price / carat
// words become filters (lib/query-parser.js)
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
      refinementList: mergeRefinements(state.refinementList, parsed.refinementList),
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
      {understood.length > 0 && <p className="search-hint">Understood from your search: {understood.join(', ')}</p>}
    </form>
  );
}

function ResultSummary() {
  const { nbHits, processingTimeMS } = useStats();
  return (
    <p className="result-count">
      {nbHits.toLocaleString('en-GB')} products found <span className="muted">({processingTimeMS} ms)</span>
    </p>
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
            {SORT_OPTIONS.length > 1 && <SortBy items={SORT_OPTIONS} classNames={{ select: 'sort-select' }} />}
          </div>
          <Hits hitComponent={ProductCard} classNames={{ list: 'grid', item: 'grid-item' }} />
          <Pagination classNames={{ root: 'pagination', list: 'pagination-list', selectedItem: 'is-selected', disabledItem: 'is-disabled' }} />
        </section>
      </main>
    </InstantSearch>
  );
}
