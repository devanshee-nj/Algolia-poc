'use client';

import { useState } from 'react';
import { Highlight } from 'react-instantsearch';
import { METAL_SWATCHES, formatPrice } from '@/lib/plp-config';

// One card per design; `hit` is the variant Algolia picked to represent it
export default function ProductCard({ hit }) {
  const [hovered, setHovered] = useState(false);
  const [liked, setLiked] = useState(false);
  const hoverImage = hit.additional_images?.[0];
  const image = hovered && hoverImage ? hoverImage : hit.image;
  const specLine = [
    hit.carat && `${hit.caratApprox ? '~' : ''}${hit.carat} ct`,
    hit.shape?.join(' & '),
    hit.stoneType,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <article className="card">
      <a className="card-media" href={hit.url} target="_blank" rel="noreferrer" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
        {hit.onSale && <span className="badge">Sale −{hit.discountPercent}%</span>}
        {image && <img src={image} alt={hit.title} loading="lazy" />}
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
          <a className="card-name" href={hit.url} target="_blank" rel="noreferrer">
            <Highlight attribute="title" hit={hit} />
          </a>
          {specLine && <p className="card-spec">{specLine}</p>}
        </div>
        <div className="card-price">
          From <strong>{formatPrice(hit.fromPrice, hit.currency)}</strong>
        </div>
      </div>

      {hit.metalColours?.length > 0 && (
        <ul className="card-swatches">
          {hit.metalColours.map((colour) => (
            <li key={colour} title={colour}>
              <span
                className={`swatch ${hit.metalColour?.includes(colour) ? 'is-current' : ''}`}
                style={{ background: METAL_SWATCHES[colour] ?? '#ccc' }}
              />
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
