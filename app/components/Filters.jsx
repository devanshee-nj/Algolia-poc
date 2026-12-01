'use client';

import { useEffect, useState } from 'react';
import {
  useClearRefinements,
  useCurrentRefinements,
  useHierarchicalMenu,
  useInstantSearch,
  useRange,
  useRefinementList,
} from 'react-instantsearch';
import {
  ATTRIBUTE_LABELS,
  CARAT_FILTER,
  CATEGORY_ATTRIBUTES,
  FACET_ORDER,
  PRICE_FILTER,
  REFINEMENT_FILTERS,
  SHOW_FACET_COUNTS,
  VALUE_LABELS,
} from '@/lib/plp-config';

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

function RangePanel({ attribute, title, prefix = '', suffix = '', step }) {
  const { start, range, canRefine, refine } = useRange({ attribute });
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
      <form className="range-form" onSubmit={apply}>
        {['min', 'max'].map((key) => (
          <label key={key} className="range-input">
            {prefix && <span>{prefix}</span>}
            <input
              type="number"
              step={step}
              min={range.min}
              max={range.max}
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
  const { refine: clearAll, canRefine } = useClearRefinements();
  const chips = items.flatMap((item) =>
    item.refinements.map((r) => ({ ...r, key: `${item.attribute}-${r.label}-${r.operator ?? ''}`, text: chipLabel(item.attribute, r) }))
  );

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
            <button type="button" key={chip.key} className="chip" onClick={() => refine(chip)}>
              {chip.text} <span aria-hidden>×</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

// Carat: products whose carat range overlaps the input (caratMax >= min, caratMin <= max)
function CaratPanel({ title, suffix, step, minAttribute, maxAttribute }) {
  const lower = useRange({ attribute: minAttribute });
  const upper = useRange({ attribute: maxAttribute });
  const min = Number.isFinite(lower.start[0]) ? lower.start[0] : '';
  const max = Number.isFinite(upper.start[1]) ? upper.start[1] : '';
  const [values, setValues] = useState({ min, max });
  useEffect(() => setValues({ min, max }), [min, max]);
  if (!lower.canRefine && !upper.canRefine) return null;

  const apply = (e) => {
    e.preventDefault();
    lower.refine([values.min === '' ? undefined : Number(values.min), undefined]);
    upper.refine([undefined, values.max === '' ? undefined : Number(values.max)]);
  };
  const placeholders = { min: upper.range.min, max: lower.range.max };

  return (
    <Panel title={title} activeCount={min !== '' || max !== '' ? 1 : 0}>
      <form className="range-form" onSubmit={apply}>
        {['min', 'max'].map((key) => (
          <label key={key} className="range-input">
            <input
              type="number"
              step={step}
              min={0}
              placeholder={String(placeholders[key] ?? '')}
              value={values[key]}
              onChange={(e) => setValues({ ...values, [key]: e.target.value })}
              aria-label={`${title} ${key}`}
            />
            <span>{suffix}</span>
          </label>
        ))}
        <button type="submit" className="range-apply">Go</button>
      </form>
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

export default function Filters() {
  return (
    <aside className="filters">
      <ActiveFilters />
      <CategoryPanel />
      <FacetPanels />
      <RangePanel {...PRICE_FILTER} />
      <CaratPanel {...CARAT_FILTER} />
    </aside>
  );
}
