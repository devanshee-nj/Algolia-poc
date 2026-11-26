'use client';

import { useState } from 'react';
import { Highlight, useInstantSearch } from 'react-instantsearch';
import { formatPrice, productUrl } from '@/lib/plp-config';

const round = (n) => Number(n.toFixed(2));

// "0.20–2.50 ct", "1 ct", "3–5 mm"
function sizeRange(hit) {
  const [min, max, unit] =
    hit.sizeUnit === 'mm' ? [hit.stoneMmMin, hit.stoneMmMax, 'mm'] : [hit.caratMin, hit.caratMax, 'ct'];
  if (min == null && max == null) return null;
  if (min == null || max == null || min === max) return `${round(min ?? max)} ${unit}`;
  return `${round(min)}–${round(max)} ${unit}`;
}

// One card per product
export default function ProductCard({ hit }) {
  const [hovered, setHovered] = useState(false);
  const [previewColour, setPreviewColour] = useState(null);
  const [liked, setLiked] = useState(false);
  const { indexUiState } = useInstantSearch();

  const swatches = hit.metalSwatches ?? [];
  const selectedColours = indexUiState.refinementList?.metalColours ?? [];
  // Colour shown: the swatch being previewed, else the first metal colour filtered on, else the default image
  const activeColour = previewColour ?? swatches.find((s) => selectedColours.includes(s.colour) && s.image)?.colour;
  const colourImage = swatches.find((s) => s.colour === activeColour)?.image;
  const hoverImage = hit.images?.[1];
  const image = colourImage ?? (hovered && hoverImage ? hoverImage : hit.image);

  const url = productUrl(hit);
  const onOffer = hit.offPct > 0;
  const specLine = [sizeRange(hit), hit.shapes?.[0], hit.stoneTypes?.[0]].filter(Boolean).join(' · ');

  return (
    <article className="card">
      <a
        className="card-media"
        href={url}
        target="_blank"
        rel="noreferrer"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {onOffer && hit.badges?.[0] && <span className="badge">{hit.badges[0]}</span>}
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
        </div>
        <div className="card-price">
          From <strong>{formatPrice(hit.priceFrom)}</strong>
          {hit.priceWas > hit.priceFrom && <s className="card-list-price">{formatPrice(hit.priceWas)}</s>}
        </div>
      </div>

      {swatches.length > 0 && (
        <ul className="card-swatches" onMouseLeave={() => setPreviewColour(null)}>
          {swatches.map((s) => (
            <li key={s.colour}>
              <button
                type="button"
                className={`swatch swatch-button ${s.colour === activeColour ? 'is-current' : ''}`}
                style={{ background: s.swatch }}
                title={s.colour}
                aria-label={`Show in ${s.colour}`}
                onMouseEnter={() => s.image && setPreviewColour(s.colour)}
                onFocus={() => s.image && setPreviewColour(s.colour)}
              />
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
