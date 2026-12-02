'use client';

import { useMemo, useState } from 'react';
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
import { INDEX_NAME, SORT_OPTIONS } from '@/lib/plp-config';
import { parseQuery } from '@/lib/query-parser';

// Demo: "?priceAt=2026-12-01T15:00:00Z" previews prices for another gold day / stone window
const priceAt = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('priceAt') : null;

// Searches go through our own API route, which asks Algolia and then puts live prices into the hits
// (app/api/search/route.js). The browser never calls Algolia or the pricing service directly.
const searchClient = {
  async search(requests) {
    const res = await fetch('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests, priceAt }),
    });
    if (!res.ok) throw new Error(`Search failed (${res.status})`);
    return res.json();
  },
};

// One card per design group (distinct on designGroupId is set on the index).
// While typing (before Enter), words like "white gold" or "oval" are sent as optionalFilters: they don't
// remove results, but they rank the matching variant first, so the card shows the white gold / oval version.
// Without this every variant matches the text equally (descriptions list all metals) and the card shows any of them.
function SearchConfig() {
  const { indexUiState } = useInstantSearch();
  const query = indexUiState.query ?? '';
  const optionalFilters = useMemo(
    () =>
      Object.entries(parseQuery(query).refinementList).flatMap(([attribute, values]) =>
        values.map((value) => `${attribute}:${value}`)
      ),
    [query]
  );
  return <Configure hitsPerPage={24} optionalFilters={optionalFilters} />;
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
      ...(parsed.carat.length && { carat: [...new Set([...(state.carat ?? []), ...parsed.carat])] }),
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
      {nbHits.toLocaleString('en-GB')} designs found <span className="muted">({processingTimeMS} ms)</span>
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
