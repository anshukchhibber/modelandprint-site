// What a piece takes to make - ONE formatting path for the workshop header,
// the overview's hover card and the print guide, so they can never disagree
// (2026-10-03: the header showed "g PETG / g PLA" for every model, PLA-or-not,
// and read as a mixed-material Om). Pure functions: no app state.
const DENSITY = { PLA: 1.24, PETG: 1.27, TPU: 1.21 };   // g/cm^3

const fmtTime = s => {
  if (s == null) return '—';
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, '0')} m` : `${m} min`;
};

// A price says its currency before the number, in the mark that currency
// uses - "C$9.31", never a bare "$" that could be any dollar, and never the
// code "CAD 9.31", which a person outside Canada reads as the design program
// (polishm 10). The currency is the filament_price setting's "currency", which
// the server always sends with the prices (common.filament_prices); a code
// with no mark here stays as its code ("SEK 9.31"). Every price on every page
// goes through here.
const MARK = { CAD: 'C$', USD: 'US$', AUD: 'A$', NZD: 'NZ$', HKD: 'HK$', SGD: 'S$', MXN: 'MX$',
               EUR: '€', GBP: '£', JPY: '¥', INR: '₹' };
const money = (v, prices) => {
  if (v == null) return '—';
  const cur = String((prices || {}).currency || '').trim();
  if (!cur) return v.toFixed(2);
  const mark = MARK[cur.toUpperCase()];
  return mark ? `${mark}${v.toFixed(2)}` : `${cur} ${v.toFixed(2)}`;
};

function priceOf(grams, material, prices) {
  const p = prices || {};
  const perKg = p[material] ?? p.PLA;
  return perKg == null || grams == null ? null : grams / 1000 * perKg;
}

// the material a project prints in when a design doesn't say: its Slice
// preset's filament (e.g. "Bambu PETG Basic ..." -> PETG)
function materialOf(design, cfg) {
  if (design && DENSITY[design.material]) return design.material;
  const fil = ((cfg || {}).threemf || {}).filament || '';
  for (const k of Object.keys(DENSITY)) if (fil.toUpperCase().includes(k)) return k;
  return 'PLA';
}

// The weight of a piece that has not been sliced as it is: its design's
// last REAL slice, scaled by the change in solid volume (2026-10-29). The
// old fallback - a fixed 45 % of the solid, the gate's rough rule - read
// about half the slicer's grams on this catalogue's thick-walled parts (the
// jug: 175 g against 344), and showed a price beside it. basis: {g, cm3}
// from /api/slice_basis (cm3 = the volume of the file that was sliced).
// null when there is nothing real to scale: say "weight after slicing".
function scaledGrams(basis, cm3) {
  if (!basis || !(basis.g > 0) || !(basis.cm3 > 0) || !(cm3 > 0)) return null;
  return basis.g * cm3 / basis.cm3;
}

export { DENSITY, fmtTime, materialOf, money, priceOf, scaledGrams };
