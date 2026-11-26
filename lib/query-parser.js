// Understands a search typed in plain English and turns the parts it recognises into filters, e.g.
// "oval lab grown ring in rose gold under £1500" ->
//   { query: "ring in", refinementList: { shapes: ['Oval'], stoneTypes: ['Lab Diamond'], metalColours: ['Rose'] },
//     range: { priceFrom: ':1500' } }
// The PIM index has no query rules, so this runs in the browser. Values must match the index's facet values.

const NUM = '(\\d+(?:[.,]\\d+)?)\\s*(k)?';
const toNumber = (value, k) => Number(value.replace(',', '')) * (k ? 1000 : 1);

const PRICE_PATTERNS = [
  { re: new RegExp(`\\bbetween\\s+£?${NUM}\\s*(?:and|-|to)\\s*£?${NUM}`, 'i'), range: (m) => `${toNumber(m[1], m[2])}:${toNumber(m[3], m[4])}` },
  { re: new RegExp(`\\b(?:under|below|less than|max|up to)\\s+£?${NUM}`, 'i'), range: (m) => `:${toNumber(m[1], m[2])}` },
  { re: new RegExp(`\\b(?:over|above|more than|min|from)\\s+£?${NUM}`, 'i'), range: (m) => `${toNumber(m[1], m[2])}:` },
  { re: new RegExp(`£${NUM}\\s*(?:-|to)\\s*£?${NUM}`, 'i'), range: (m) => `${toNumber(m[1], m[2])}:${toNumber(m[3], m[4])}` },
];

// "1 carat", "1.5ct", "0.5 ct" -> products whose carat range includes the value
const CARAT_PATTERN = /\b(\d+(?:\.\d+)?)\s*(?:ct|carats?)\b/i;
// In the UK "9ct" / "18ct" means gold karat, not diamond weight (handled as karat below)
const MAX_CARAT = 6;

// Optional "cut" / "shape" / "shaped" after a shape word
const CUT = '(?:[\\s-]+(?:cut|shaped?))?';

// [pattern, facet, value]. Checked in order, so longer / more specific phrases come first.
const VOCABULARY = [
  // Karat before carat: "9ct gold" is a karat
  [/\b(9|10|14|18)\s*(?:k|kt|ct|carat)\b/i, 'metalKarats', (m) => `${m[1]}K`],
  [/\bplatinum\b/i, 'metalKarats', 'Platinum'],
  [/\b(?:sterling\s+)?silver\b/i, 'metalKarats', 'Silver'],

  [/\brose(?:\s+gold)?\b/i, 'metalColours', 'Rose'],
  [/\byellow\s+gold\b/i, 'metalColours', 'Yellow'],
  [/\bwhite\s+gold\b/i, 'metalColours', 'White'],

  // "emerald cut" is a shape; plain "emerald" is the stone (below)
  [/\bemerald[\s-]+(?:cut|shaped?)\b/i, 'shapes', 'Emerald'],

  [/\blab(?:oratory)?[\s-]*(?:grown|created|made)?\s+diamonds?\b|\blab[\s-]*(?:grown|created)\b/i, 'stoneTypes', 'Lab Diamond'],
  // Gemstones (an optional "natural" in front is part of the match)
  [/\b(?:natural\s+)?black\s+diamonds?\b/i, 'stoneTypes', 'Natural Black Diamond'],
  [/\b(?:natural\s+)?yellow\s+diamonds?\b/i, 'stoneTypes', 'Natural Yellow Diamond'],
  [/\b(?:natural\s+)?(?:blue\s+)?sapphires?\b/i, 'stoneTypes', 'Natural Blue Sapphire'],
  [/\b(?:natural\s+)?rub(?:y|ies)\b/i, 'stoneTypes', 'Natural Ruby'],
  [/\b(?:natural\s+)?emeralds?\b/i, 'stoneTypes', 'Natural Emerald'],
  [/\b(?:natural\s+)?tanzanites?\b/i, 'stoneTypes', 'Natural Tanzanite'],
  [/\b(?:natural\s+)?aquamarines?\b/i, 'stoneTypes', 'Natural Aquamarine'],
  [/\b(?:natural\s+)?amethysts?\b/i, 'stoneTypes', 'Natural Amethyst'],
  [/\b(?:natural\s+)?peridots?\b/i, 'stoneTypes', 'Natural Peridot'],
  [/\b(?:natural\s+)?citrines?\b/i, 'stoneTypes', 'Natural Citrine'],
  [/\b(?:natural\s+)?moissanites?\b/i, 'stoneTypes', 'Natural Moissanite'],
  [/\b(?:natural\s+)?pink\s+tourmalines?\b/i, 'stoneTypes', 'Natural Pink Tourmaline'],
  // Whatever "natural" / "mined" is left refers to diamonds
  [/\b(?:natural|mined|earth[\s-]*mined)\s+diamonds?\b|\b(?:natural|mined)\b/i, 'stoneTypes', 'Natural Diamond'],

  [new RegExp(`\\bround${CUT}\\b`, 'i'), 'shapes', 'Round'],
  [new RegExp(`\\bovals?${CUT}\\b`, 'i'), 'shapes', 'Oval'],
  [new RegExp(`\\b(?:pear|teardrop)${CUT}\\b`, 'i'), 'shapes', 'Pear'],
  [new RegExp(`\\bprincess${CUT}\\b`, 'i'), 'shapes', 'Princess'],
  [new RegExp(`\\bcushion${CUT}\\b`, 'i'), 'shapes', 'Cushion'],
  [new RegExp(`\\bradiant${CUT}\\b`, 'i'), 'shapes', 'Radiant'],
  [new RegExp(`\\basscher${CUT}\\b`, 'i'), 'shapes', 'Asscher'],
  [new RegExp(`\\bmarquise${CUT}\\b`, 'i'), 'shapes', 'Marquise'],
  [new RegExp(`\\bheart${CUT}\\b`, 'i'), 'shapes', 'Heart'],
  [new RegExp(`\\bbaguette${CUT}\\b`, 'i'), 'shapes', 'Baguette'],
];

const FILLER = /\b(?:in|with|for|a|an|the|and|of|made|set|gold|cut|shaped?)\b/gi;

export function parseQuery(input) {
  let query = ` ${input} `;
  const range = {};
  const refinementList = {};
  const understood = [];
  const take = (match) => {
    understood.push(match.trim());
    query = query.replace(match, ' ');
  };

  for (const { re, range: toRange } of PRICE_PATTERNS) {
    const m = query.match(re);
    if (m) {
      range.priceFrom = toRange(m);
      take(m[0]);
      break;
    }
  }

  for (const [re, facet, value] of VOCABULARY) {
    const m = query.match(re);
    if (!m) continue;
    const resolved = typeof value === 'function' ? value(m) : value;
    refinementList[facet] = [...new Set([...(refinementList[facet] ?? []), resolved])];
    take(m[0]);
  }

  const carat = query.match(CARAT_PATTERN);
  if (carat && Number(carat[1]) <= MAX_CARAT) {
    const value = Number(carat[1]);
    range.caratMax = `${Math.max(0, value - 0.05).toFixed(2)}:`;
    range.caratMin = `:${(value + 0.05).toFixed(2)}`;
    take(carat[0]);
  }

  // The index doesn't drop stop words, so connecting words left behind ("ring in") would still be required
  if (understood.length) query = query.replace(FILLER, ' ');

  return { query: query.replace(/\s+/g, ' ').trim(), range, refinementList, understood };
}
