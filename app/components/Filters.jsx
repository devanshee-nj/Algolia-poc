'use client';

import { useState } from 'react';
import {
  DynamicWidgets,
  useClearRefinements,
  useCurrentRefinements,
  useNumericMenu,
  useRefinementList,
} from 'react-instantsearch';
import { CARAT_PRESETS, METAL_SWATCHES, PRICE_BUCKETS, REFINEMENT_FILTERS } from '@/lib/plp-config';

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

// No sortBy: value order comes from the index's facetOrdering (dynamic facets)
function RefinementPanel({ attribute, title, swatch }) {
  const { items, refine, canToggleShowMore, isShowingMore, toggleShowMore } = useRefinementList({
    attribute,
    limit: 6,
    showMore: true,
    showMoreLimit: 30,
  });
  // Hide facets that have no values in the current results (e.g. empty shape data)
  if (!items.length) return null;

  return (
    <Panel title={title} activeCount={items.filter((i) => i.isRefined).length}>
      <ul className="option-list">
        {items.map((item) => (
          <li key={item.value}>
            <label className="option">
              <input type="checkbox" checked={item.isRefined} onChange={() => refine(item.value)} />
              {swatch && <span className="swatch" style={{ background: METAL_SWATCHES[item.label] ?? '#ccc' }} />}
              <span className="option-label">{item.label}</span>
              <span className="option-count">{item.count}</span>
            </label>
          </li>
        ))}
      </ul>
      {canToggleShowMore && (
        <button type="button" className="link-button" onClick={toggleShowMore}>
          {isShowingMore ? 'View Less' : 'View More'}
        </button>
      )}
    </Panel>
  );
}

function PricePanel() {
  const { items, refine } = useNumericMenu({ attribute: 'salePrice', items: PRICE_BUCKETS });
  const active = items.find((i) => i.isRefined && i.label !== 'All');
  return (
    <Panel title="Price" activeCount={active ? 1 : 0}>
      <ul className="option-list">
        {items.map((item) => (
          <li key={item.label}>
            <label className="option">
              <input type="radio" name="price" checked={item.isRefined} onChange={() => refine(item.value)} />
              <span className="option-label">{item.label}</span>
            </label>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// Carat is a range per product (caratMin..caratMax), so it is applied as an overlap filter
// through <Configure filters> in the page rather than a standard widget.
function CaratPanel({ carat, onChange }) {
  return (
    <Panel title="Carat" activeCount={carat ? 1 : 0}>
      <ul className="option-list">
        {CARAT_PRESETS.map((preset) => (
          <li key={preset.label}>
            <label className="option">
              <input
                type="checkbox"
                checked={carat?.label === preset.label}
                onChange={() => onChange(carat?.label === preset.label ? null : preset)}
              />
              <span className="option-label">{preset.label}</span>
            </label>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function ActiveFilters({ carat, onClearCarat }) {
  const { items, refine } = useCurrentRefinements();
  const { refine: clearAll, canRefine } = useClearRefinements();
  const chips = items.flatMap((item) => item.refinements.map((r) => ({ ...r, key: `${item.attribute}-${r.label}` })));

  return (
    <>
      <div className="filters-heading">
        <h2>
          <span className="filters-icon" aria-hidden>⚟</span> Filters
        </h2>
        {(canRefine || carat) && (
          <button
            type="button"
            className="clear-all"
            onClick={() => {
              clearAll();
              onClearCarat();
            }}
          >
            Clear all
          </button>
        )}
      </div>
      {(chips.length > 0 || carat) && (
        <div className="chips">
          {chips.map((chip) => (
            <button type="button" key={chip.key} className="chip" onClick={() => refine(chip)}>
              {chip.attribute === 'salePrice' ? `Price ${chip.operator} ${chip.label}` : chip.label} <span aria-hidden>×</span>
            </button>
          ))}
          {carat && (
            <button type="button" className="chip" onClick={onClearCarat}>
              {carat.label} <span aria-hidden>×</span>
            </button>
          )}
        </div>
      )}
    </>
  );
}

export default function Filters({ carat, onCaratChange }) {
  return (
    <aside className="filters">
      <ActiveFilters carat={carat} onClearCarat={() => onCaratChange(null)} />
      {/* Algolia decides which of these render and in what order (index settings / rules) */}
      <DynamicWidgets facets={['*']}>
        {REFINEMENT_FILTERS.map((f) => (
          <RefinementPanel key={f.attribute} {...f} />
        ))}
      </DynamicWidgets>
      <CaratPanel carat={carat} onChange={onCaratChange} />
      <PricePanel />
    </aside>
  );
}
