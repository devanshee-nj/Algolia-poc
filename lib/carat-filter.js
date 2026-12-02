// Carat checklist, like the production site: 0.20, 0.30, 0.40 … 3.00 (the CT00–CT14 codes).
//
// The index stores a carat RANGE per variant (caratMin–caratMax), not a list, so ticking "0.50" means
// "the product can be made with a 0.50 ct stone": caratMin <= 0.5 <= caratMax. Ticking several values
// means the range contains at least one of them. Algolia can't OR groups of ANDs, so this uses the
// equivalent form (values sorted s1 < … < sk):
//   caratMin <= sk AND caratMax >= s1 AND, for each neighbouring pair, (caratMin <= si OR caratMax >= si+1)
// i.e. the range reaches the selection, and doesn't fall in a gap between two ticked values.
//
// It goes in Algolia's `filters` parameter, so it combines (AND) with the facet and price filters.
import { SKU_CODES } from '../scripts/sku-codes.mjs';

export const CARAT_OPTIONS = Object.keys(SKU_CODES['FEATURE-CARAT'])
  .sort() // '00'…'14' (JS would list '10'…'14' first)
  .map((code) => ({ code: `CT${code}`, value: SKU_CODES['FEATURE-CARAT'][code].value }));

export const formatCarat = (value) => Number(value).toFixed(2);

const normalise = (values) => [...new Set(values.map(Number))].filter(Number.isFinite).sort((a, b) => a - b);

export function caratFilters(values) {
  const s = normalise(values);
  if (!s.length) return undefined;
  const clauses = [`caratMin <= ${s[s.length - 1]}`, `caratMax >= ${s[0]}`];
  for (let i = 0; i < s.length - 1; i++) clauses.push(`(caratMin <= ${s[i]} OR caratMax >= ${s[i + 1]})`);
  return clauses.join(' AND ');
}

// Ticked values back from a filters string built by caratFilters()
export function selectedFrom(filters) {
  if (!filters) return [];
  return normalise([...filters.matchAll(/carat(?:Min <=|Max >=) ([\d.]+)/g)].map((m) => m[1]));
}

// A carat typed in a search ("1 carat", "1.25ct") -> the nearest option
export function nearestCarat(value) {
  return CARAT_OPTIONS.reduce((best, o) => (Math.abs(o.value - value) < Math.abs(best.value - value) ? o : best)).value;
}

// InstantSearch connector: keeps the ticked carats in the UI state (and URL: ?…[carat][0]=0.5)
// and turns them into the `filters` parameter. Use with useConnector(connectCaratList).
export function connectCaratList(renderFn, unmountFn = () => {}) {
  return (widgetParams = {}) => ({
    $$type: 'df.caratList',

    init(initOptions) {
      renderFn({ ...this.getWidgetRenderState(initOptions), instantSearchInstance: initOptions.instantSearchInstance }, true);
    },
    render(renderOptions) {
      renderFn({ ...this.getWidgetRenderState(renderOptions), instantSearchInstance: renderOptions.instantSearchInstance }, false);
    },
    dispose({ state }) {
      unmountFn();
      return state.setQueryParameter('filters', undefined);
    },

    getRenderState(renderState, renderOptions) {
      return { ...renderState, caratList: this.getWidgetRenderState(renderOptions) };
    },
    getWidgetRenderState({ helper }) {
      const selected = selectedFrom(helper.state.filters);
      const update = (values) => helper.setQueryParameter('filters', caratFilters(values)).setPage(0).search();
      return {
        options: CARAT_OPTIONS.map((o) => ({ ...o, isRefined: selected.includes(o.value) })),
        selected,
        refine: (value) => update(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]),
        widgetParams,
      };
    },

    getWidgetUiState(uiState, { searchParameters }) {
      const { carat, ...rest } = uiState;
      const selected = selectedFrom(searchParameters.filters);
      return selected.length ? { ...rest, carat: selected } : rest;
    },
    getWidgetSearchParameters(searchParameters, { uiState }) {
      return searchParameters.setQueryParameter('filters', caratFilters(uiState.carat ?? []));
    },
  });
}
