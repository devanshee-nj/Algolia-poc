'use client';

import { useState } from 'react';
import { Highlight } from 'react-instantsearch';
import { SWATCH_KEYS, SWATCH_LABELS, formatPrice, productUrl, variantMetalKey } from '@/lib/plp-config';

const round = (n) => Number(n.toFixed(2));

// "0.2–2.5 ct", "1 ct"
function caratRange(hit) {
  const { caratMin: min, caratMax: max } = hit;
  if (min == null && max == null) return null;
  if (min == null || max == null || min === max) return `${round(min ?? max)} ct`;
  return `${round(min)}–${round(max)} ct`;
}

const time = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// Prices come from the pricing API (via /api/search); the tooltip shows what was used
function LivePriceNote({ hit }) {
  const { goldDate, stoneWindow, sku, carat } = hit.livePrice;
  const indexed = hit.indexedPrice?.sale;
  const title = [
    `SKU priced: ${sku}`,
    carat != null && `Carat: ${carat.toFixed(2)} ct`,
    `Gold rate: ${goldDate}`,
    `Stone rate: ${time(stoneWindow.from)}–${time(stoneWindow.to)}`,
    indexed != null && `Price in Algolia index: ${formatPrice(indexed, hit.price?.currency)}`,
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <span className="card-live" title={title}>
      ● Live price
    </span>
  );
}

// One card per design group. `hit` is the variant Algolia picked for it: the best match for the
// selected filters (metal, shape, stone, price…), so its price and image are the ones that match.
export default function ProductCard({ hit }) {
  const [previewKey, setPreviewKey] = useState(null);
  const [liked, setLiked] = useState(false);

  const ownKey = variantMetalKey(hit);
  const key = previewKey ?? ownKey;
  // Price: the hit's own price (intersected with the filters); while previewing another metal, that metal's price
  const price = (previewKey && hit.price?.byMetal?.[previewKey]) || hit.price?.from || {};
  const image = (previewKey && hit.imageByMetal?.[previewKey]) || hit.image?.url;
  const url = productUrl(hit);
  const badge = price.offPct > 0 ? `${price.offPct}% off` : null;
  const specLine = [caratRange(hit), hit.shape?.[0] !== 'No Stone' && hit.shape?.[0], hit.stoneType?.[0]]
    .filter(Boolean)
    .join(' · ');

  return (
    <article className="card">
      <a className="card-media" href={url} target="_blank" rel="noreferrer">
        {badge && <span className="badge">{badge}</span>}
        {image ? <img src={image} alt={hit.name} loading="lazy" /> : <span className="card-placeholder">No image</span>}
      </a>
      <button
        type="button"
        className={`wishlist ${liked ? 'liked' : ''}`}
        aria-label={liked ? 'Remove from wishlist' : 'Add to wishlist'}
        onClick={() => setLiked(!liked)}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
          <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" />
        </svg>
      </button>

      <div className="card-info">
        <div>
          <a className="card-name" href={url} target="_blank" rel="noreferrer">
            <Highlight attribute="name" hit={hit} />
          </a>
          {specLine && <p className="card-spec">{specLine}</p>}
          <p className="card-spec">{hit.metal?.join(' / ')}</p>
        </div>
        {price.sale != null && (
          <div className="card-price">
            {previewKey ? '' : 'From '}
            <strong>{formatPrice(price.sale, hit.price?.currency)}</strong>
            {price.shown > price.sale && <s className="card-list-price">{formatPrice(price.shown, hit.price?.currency)}</s>}
            {hit.livePrice && <LivePriceNote hit={hit} />}
          </div>
        )}
      </div>

      {hit.metalSwatches?.length > 0 && (
        <ul className="card-swatches" onMouseLeave={() => setPreviewKey(null)}>
          {hit.metalSwatches.map((s) => {
            const swatchKey = SWATCH_KEYS[s.colour];
            const preview = () => swatchKey && hit.price?.byMetal?.[swatchKey] && setPreviewKey(swatchKey);
            return (
              <li key={s.colour}>
                <button
                  type="button"
                  className={`swatch swatch-button ${swatchKey === key ? 'is-current' : ''}`}
                  style={{ background: s.swatch }}
                  title={SWATCH_LABELS[s.colour] ?? s.colour}
                  aria-label={`Show in ${SWATCH_LABELS[s.colour] ?? s.colour}`}
                  onMouseEnter={preview}
                  onFocus={preview}
                />
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
