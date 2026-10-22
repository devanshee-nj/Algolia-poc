'use client';

import { useState } from 'react';
import { Highlight } from 'react-instantsearch';
import { formatPrice } from '@/lib/plp-config';

export default function ProductCard({ hit }) {
  const [hovered, setHovered] = useState(false);
  const [liked, setLiked] = useState(false);
  const badge = hit.badges?.[0] ?? (hit.onSale ? 'Sale' : null);
  const image = hovered && hit.image?.hover ? hit.image.hover : hit.image?.thumbnail ?? hit.image?.medium;
  const spec = hit.defaultSpec ?? {};
  const specLine = [spec.carat && `${spec.carat} ct`, spec.shape, spec.metal].filter(Boolean).join(' · ');

  return (
    <article className="card">
      <div className="card-media" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
        {badge && <span className="badge">{badge}</span>}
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
        {image && <img src={image} alt={hit.image?.altText ?? hit.name} loading="lazy" />}
      </div>

      <div className="card-info">
        <div>
          <a className="card-name" href={hit.url}>
            <Highlight attribute="name" hit={hit} />
          </a>
          {specLine && <p className="card-spec">{specLine}</p>}
        </div>
        <div className="card-price">
          From <strong>{formatPrice(hit.salePrice, hit.currency)}</strong>
          {hit.onSale && <s className="card-list-price">{formatPrice(hit.listPrice, hit.currency)}</s>}
        </div>
      </div>

      {hit.metalSwatches?.length > 0 && (
        <ul className="card-swatches">
          {hit.metalSwatches.map((m) => (
            <li key={m.name} title={m.name}>
              <span className="swatch" style={{ background: m.swatch }} />
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
