'use client';

import { useEffect, useState } from 'react';
import {
  useClearRefinements,
  useConnector,
  useCurrentRefinements,
  useHierarchicalMenu,
  useInstantSearch,
  useRange,
  useRefinementList,
} from 'react-instantsearch';
import {
  ATTRIBUTE_LABELS,
  CATEGORY_ATTRIBUTES,
  FACET_ORDER,
  PRICE_FILTER,
  REFINEMENT_FILTERS,
  SHOW_FACET_COUNTS,
  VALUE_LABELS,
  formatPrice,
} from '@/lib/plp-config';
import { connectCaratList, formatCarat } from '@/lib/carat-filter';

const FILTERS_BY_ATTRIBUTE = Object.fromEntries(REFINEMENT_FILTERS.map((f) => [f.attribute, f]));

function Panel({ title, activeCount = 0, children }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="panel">
      <button type="button" className="panel-header" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>
          {title}
          {activeCount > 0 && <span className="panel-count">{activeCount}</span>}
        </span>
        <span className={`chevron ${open ? 'up' : ''}`} aria-hidden />
      </button>
      {open && <div className="panel-body">{children}</div>}
    </section>
  );
}

function CategoryList({ items, refine, depth = 0 }) {
  return (
    <ul className={`option-list ${depth ? 'nested' : ''}`}>
      {items.map((item) => (
        <li key={item.value}>
          <button
            type="button"
            className={`category-link ${item.isRefined ? 'is-active' : ''}`}
            onClick={() => refine(item.value)}
          >
            <span className="option-label">{item.label}</span>
            {SHOW_FACET_COUNTS && <span className="option-count">{item.count}</span>}
          </button>
          {item.data && <CategoryList items={item.data} refine={refine} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  );
}

function CategoryPanel() {
  const { items, refine } = useHierarchicalMenu({ attributes: CATEGORY_ATTRIBUTES, limit: 20, sortBy: ['count:desc'] });
  if (!items.length) return null;
  return (
    <Panel title="Category" activeCount={items.some((i) => i.isRefined) ? 1 : 0}>
      <CategoryList items={items} refine={refine} />
    </Panel>
  );
}

function OptionList({ items, refine, swatches, labels }) {
  return (
    <ul className="option-list">
      {items.map((item) => (
        <li key={item.value}>
          <label className="option">
            <input type="checkbox" checked={item.isRefined} onChange={() => refine(item.value)} />
            {swatches && <span className="swatch" style={{ background: swatches[item.value] ?? '#ccc' }} />}
            <span className="option-label">{labels[item.label] ?? item.label}</span>
            {SHOW_FACET_COUNTS && item.count != null && <span className="option-count">{item.count}</span>}
          </label>
        </li>
      ))}
    </ul>
  );
}

// Values come from the index's facet counts. sortBy fixes the value order where one is given.
function RefinementPanel({ attribute, title, swatches, labels = {}, transformItems, sortBy, options }) {
  const { items, refine, canToggleShowMore, isShowingMore, toggleShowMore } = useRefinementList({
    attribute,
    transformItems,
    ...(sortBy && { sortBy }),
    limit: 6,
    showMore: true,
    showMoreLimit: 40,
  });
  // Filter-only attributes return no values: list the given options instead
  const { indexUiState } = useInstantSearch();
  const [showAll, setShowAll] = useState(false);
  if (options) {
    const selected = indexUiState.refinementList?.[attribute] ?? [];
    const all = options.map((value) => ({ value, label: value, isRefined: selected.includes(value) }));
    const shown = showAll ? all : all.slice(0, 6);
    return (
      <Panel title={title} activeCount={selected.length}>
        <OptionList items={shown} refine={refine} labels={labels} />
        {all.length > 6 && (
          <button type="button" className="link-button" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'View Less' : 'View More'}
          </button>
        )}
      </Panel>
    );
  }
  if (!items.length) return null;

  return (
    <Panel title={title} activeCount={items.filter((i) => i.isRefined).length}>
      <OptionList items={items} refine={refine} swatches={swatches} labels={labels} />
      {canToggleShowMore && (
        <button type="button" className="link-button" onClick={toggleShowMore}>
          {isShowingMore ? 'View Less' : 'View More'}
        </button>
      )}
    </Panel>
  );
}

// liveRange (Price only): lowest fromPrice / highest toPrice of all matching designs' SKUs, from the pricing API
function RangePanel({ attribute, title, prefix = '', suffix = '', step, liveRange }) {
  const { start, range: indexRange, canRefine, refine } = useRange({ attribute });
  const range = liveRange ? { min: liveRange.from, max: liveRange.to } : indexRange;
  const [min, max] = [Number.isFinite(start[0]) ? start[0] : '', Number.isFinite(start[1]) ? start[1] : ''];
  const [values, setValues] = useState({ min, max });
  useEffect(() => setValues({ min, max }), [min, max]);
  if (!canRefine) return null;

  const apply = (e) => {
    e.preventDefault();
    refine([values.min === '' ? undefined : Number(values.min), values.max === '' ? undefined : Number(values.max)]);
  };

  return (
    <Panel title={title} activeCount={min !== '' || max !== '' ? 1 : 0}>
      {liveRange && (
        <p
          className="range-live"
          title={`Lowest fromPrice and highest toPrice (largest carat, highest karat) across ${liveRange.designs} matching designs, ${liveRange.skus} SKUs priced\n(pricing API: gold ${liveRange.goldDate}, stones from ${new Date(liveRange.stoneWindow.from).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })})`}
        >
          {formatPrice(liveRange.from)} – {formatPrice(liveRange.to)}
          <span className="muted">
            {' '}
            · {liveRange.designs.toLocaleString('en-GB')} designs{liveRange.partial ? ' (first 1,000)' : ''} · live
          </span>
        </p>
      )}
      <form className="range-form" onSubmit={apply}>
        {['min', 'max'].map((key) => (
          <label key={key} className="range-input">
            {prefix && <span>{prefix}</span>}
            <input
              type="number"
              step={step}
              min={0}
              placeholder={String(key === 'min' ? range.min : range.max)}
              value={values[key]}
              onChange={(e) => setValues({ ...values, [key]: e.target.value })}
              aria-label={`${title} ${key}`}
            />
            {suffix && <span>{suffix}</span>}
          </label>
        ))}
        <button type="submit" className="range-apply">Go</button>
      </form>
    </Panel>
  );
}

function chipLabel(attribute, refinement) {
  const name = ATTRIBUTE_LABELS[attribute] ?? attribute;
  if (refinement.type === 'numeric') return `${name} ${refinement.operator} ${refinement.value}`;
  if (refinement.type === 'hierarchical') return refinement.label.split(' > ').pop();
  return VALUE_LABELS[attribute]?.[refinement.label] ?? refinement.label;
}

function ActiveFilters() {
  const { items, refine } = useCurrentRefinements();
  const { refine: clearRefinements, canRefine: hasRefinements } = useClearRefinements();
  // Carat isn't a standard refinement (it's a `filters` string), so its chips and clearing are handled here
  const { indexUiState, setIndexUiState } = useInstantSearch();
  const carats = indexUiState.carat ?? [];
  const setCarats = (values) =>
    setIndexUiState(({ carat, ...state }) => ({ ...state, page: 1, ...(values.length && { carat: values }) }));

  const chips = [
    ...items.flatMap((item) =>
      item.refinements.map((r) => ({
        key: `${item.attribute}-${r.label}-${r.operator ?? ''}`,
        text: chipLabel(item.attribute, r),
        remove: () => refine(r),
      }))
    ),
    ...carats.map((value) => ({
      key: `carat-${value}`,
      text: `${formatCarat(value)} ct`,
      remove: () => setCarats(carats.filter((v) => v !== value)),
    })),
  ];
  const canRefine = hasRefinements || carats.length > 0;
  const clearAll = () => {
    clearRefinements();
    setCarats([]);
  };

  return (
    <>
      <div className="filters-heading">
        <h2>
          <span className="filters-icon" aria-hidden>⚟</span> Filters
        </h2>
        {canRefine && (
          <button type="button" className="clear-all" onClick={clearAll}>
            Clear all
          </button>
        )}
      </div>
      {chips.length > 0 && (
        <div className="chips">
          {chips.map((chip) => (
            <button type="button" key={chip.key} className="chip" onClick={chip.remove}>
              {chip.text} <span aria-hidden>×</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

// Carat checklist (0.20, 0.30 … 3.00), like the production site. See lib/carat-filter.js.
// No counts: the index has a carat range per product, not one value to count.
function CaratPanel() {
  const { options = [], selected = [], refine } = useConnector(connectCaratList, {});
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? options : options.slice(0, 6);

  return (
    <Panel title="Carat" activeCount={selected.length}>
      <ul className="option-list">
        {shown.map((o) => (
          <li key={o.code}>
            <label className="option" title={o.code}>
              <input type="checkbox" checked={o.isRefined} onChange={() => refine(o.value)} />
              <span className="option-label">{formatCarat(o.value)}</span>
            </label>
          </li>
        ))}
      </ul>
      {options.length > 6 && (
        <button type="button" className="link-button" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'View Less' : 'View More'}
        </button>
      )}
    </Panel>
  );
}

// Which facets show, and in what order: the index's own order (Facet display in the dashboard) if it
// has one, otherwise FACET_ORDER for the selected top-level category
function FacetPanels() {
  const { indexUiState, results } = useInstantSearch();
  const category = indexUiState.hierarchicalMenu?.['categories.lvl0']?.[0]?.split(' > ')[0];
  const indexOrder = results?.renderingContent?.facetOrdering?.facets?.order;
  const order = indexOrder?.length ? indexOrder : FACET_ORDER[category] ?? FACET_ORDER.default;

  return order
    .filter((attribute) => FILTERS_BY_ATTRIBUTE[attribute])
    .map((attribute) => <RefinementPanel key={attribute} {...FILTERS_BY_ATTRIBUTE[attribute]} />);
}

// Live price range added to the response by /api/search (results.userData)
function PricePanel() {
  const { results } = useInstantSearch();
  const liveRange = results?.userData?.find((d) => d.livePriceRange)?.livePriceRange;
  return <RangePanel {...PRICE_FILTER} liveRange={liveRange} />;
}

export default function Filters() {
  return (
    <aside className="filters">
      <ActiveFilters />
      <CategoryPanel />
      <FacetPanels />
      <PricePanel />
      <CaratPanel />
    </aside>
  );
}
