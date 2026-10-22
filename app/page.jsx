'use client';

import { useMemo, useState } from 'react';
import { liteClient as algoliasearch } from 'algoliasearch/lite';
import { Configure, Hits, InstantSearch, Pagination, SearchBox, SortBy, useStats } from 'react-instantsearch';
import Filters from './components/Filters';
import ProductCard from './components/ProductCard';
import { INDEX_NAME, PAGE_SCOPE, SORT_OPTIONS } from '@/lib/plp-config';

const searchClient = algoliasearch(
  process.env.NEXT_PUBLIC_ALGOLIA_APP_ID,
  process.env.NEXT_PUBLIC_ALGOLIA_SEARCH_API_KEY
);

function ResultCount() {
  const { nbHits, processingTimeMS } = useStats();
  return (
    <p className="result-count">
      {nbHits} {PAGE_SCOPE.title} were found <span className="muted">({processingTimeMS} ms)</span>
    </p>
  );
}

export default function PlpPage() {
  const [carat, setCarat] = useState(null);

  // Scope the page to its category/language, plus the carat overlap filter
  const filters = useMemo(() => {
    const parts = [`language:"${PAGE_SCOPE.language}"`, `categoryIds:"${PAGE_SCOPE.categoryId}"`];
    if (carat) parts.push(`caratMin <= ${carat.max} AND caratMax >= ${carat.min}`);
    return parts.join(' AND ');
  }, [carat]);

  return (
    <InstantSearch searchClient={searchClient} indexName={INDEX_NAME} routing future={{ preserveSharedStateOnUnmount: true }}>
      <Configure filters={filters} hitsPerPage={24} ruleContexts={[PAGE_SCOPE.ruleContext]} />
      <main className="plp">
        <Filters carat={carat} onCaratChange={setCarat} />

        <section className="results">
          <div className="results-toolbar">
            <ResultCount />
            <SortBy items={SORT_OPTIONS} classNames={{ select: 'sort-select' }} />
          </div>
          <SearchBox
            placeholder={`Search ${PAGE_SCOPE.title.toLowerCase()}…`}
            classNames={{ root: 'search', input: 'search-input', submit: 'search-submit', reset: 'search-reset', loadingIndicator: 'search-loading' }}
          />
          <Hits hitComponent={ProductCard} classNames={{ list: 'grid', item: 'grid-item' }} />
          <Pagination classNames={{ root: 'pagination', list: 'pagination-list', selectedItem: 'is-selected', disabledItem: 'is-disabled' }} />
        </section>
      </main>
    </InstantSearch>
  );
}
