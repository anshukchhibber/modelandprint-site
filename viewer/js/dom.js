// DOM helpers shared by every module: lookup, safe element builder,
// toasts, select filling, thumbnails with a placeholder fallback.
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

const $ = id => document.getElementById(id);

const inches = mm => (mm / 25.4).toFixed(2);
// A number as the sliders write it: to the hundredth, no padding zeros
// ("120.65", "30", "2.4"). toFixed(1) showed a 120.65 mm part as "120.7"
// and - through the STL's float32 - a 139.45 mm one as "139.4".
const num2 = v => String(Math.round(v * 100) / 100);

// Safe DOM builder: text always goes in as text nodes, never parsed HTML
// (customize.json help/labels and project names are AI-authored).
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else if (k.startsWith('on')) e[k] = v;
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false)
    e.append(c instanceof Node ? c : String(c));
  return e;
}

function toast(msg, kind) {
  const t = document.createElement('div');
  t.className = 'toast' + (kind ? ' ' + kind : '');
  t.textContent = msg;
  $('toasts').appendChild(t);
  fitToasts();
  setTimeout(() => t.remove(), 4200);
}

// A stack of toasts that would run onto the 3D toolbar under it drops its
// oldest, newest kept: a phone's stage has room for one or two (landing 12:
// two stacked toasts covered Iso..Inspect at 390 px). Measured, so it is
// asked again when the band above the toasts grows (toolbar.js placeToasts).
function fitToasts() {
  const box = $('toasts'), bar = $('toolbar');
  if (!box || !bar) return;
  const tb = bar.getBoundingClientRect();     // (fixed: offsetParent is always null)
  if (!tb.height) return;                     // hidden: nothing to run onto
  const top = tb.top;
  while (box.children.length > 1) {
    const r = box.getBoundingClientRect();
    if (!(r.top < top && r.bottom > top)) break;
    box.firstElementChild.remove();
  }
}

// Missing/failed thumbnails become a neutral cube tile (layout stays put).
// Its line is the quiet text colour, read from the settings when first needed.
let thumbPh = '';
const THUMB_PH = () => thumbPh || (thumbPh = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">' +
  '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9" ' +
  `fill="none" stroke="${cssVar('--tx3')}" stroke-width="1.3" stroke-linejoin="round"/></svg>`));

function phOnError(im) {
  // until the picture arrives a quiet placeholder stands in its box, never an
  // empty dark one (G3 row 16)
  if (!(im.complete && im.naturalWidth)) im.classList.add('thumbWait');
  im.addEventListener('load', () => im.classList.remove('thumbWait'), { once: true });
  im.onerror = () => {
    im.onerror = null;
    im.src = THUMB_PH();
    im.classList.remove('thumbWait');
    im.classList.add('ph');
  };
  return im;
}

function thumbImg(file) {
  const im = document.createElement('img');
  im.className = 'thumb';
  im.loading = 'lazy';
  im.alt = '';
  im.src = '/api/thumb?file=' + encodeURIComponent(file);
  return phOnError(im);
}

// a sketch/concept card's display letter: "sk_a" -> "A", "b" -> "B"
const cardLabel = id => String(id).replace(/^(sk|ch)_/i, '').toUpperCase();

// One name per card, whoever announced it - the stem of its scad, as the
// server's sweep names it (src/server/sandbox.py card_id, 2026-10-29): a
// reply called three new sketches d, e, f while their files were sk_d..sk_f,
// the sweep sent sk_d..sk_f too, and the board showed D E F twice.
// A card's file, asked for by its content stamp: a rebuild keeps the file
// names, and the browser keeps a picture it already has under the same address
function stamped(path, v) {
  return '../' + path + (v ? '?v=' + encodeURIComponent(v) : '');
}

function cardId(c) {
  const m = /([\w-]{1,60})\.scad$/.exec(String((c && c.scad) || '').replace(/\\/g, '/'));
  if (m) return m[1];
  const id = String((c && c.id) || '');
  return c && c.kind === 'sketch' && id && !/^sk_/i.test(id) ? 'sk_' + id : id;
}

// A project's whole-product thumbnail (src/overview.py, composed server-side).
// size 360 for a card: OpenSCAD draws no anti-aliasing, so a picture drawn
// larger and shown smaller is the smooth one (128 stretched to a Home card
// looked jagged)
function ovThumbImg(project, size) {
  const im = document.createElement('img');
  im.className = 'thumb';
  im.loading = 'lazy';
  im.alt = '';
  im.src = '/api/thumb?overview=' + encodeURIComponent(project) +
           (size ? '&size=' + size : '');
  return phOnError(im);
}

function deepCopy(o) { return JSON.parse(JSON.stringify(o)); }

function fillSelect(sel, names, pick) {
  sel.replaceChildren();
  for (const n of names) {
    const o = document.createElement('option');
    o.value = o.textContent = n;
    sel.appendChild(o);
  }
  if (pick && names.includes(pick)) sel.value = pick;
}

// Refill only when the option VALUES differ (two projects' selectors with
// the same count used to keep the previous project's options).
function syncOptions(sel, names, pick) {
  const have = [...sel.options].map(o => o.value);
  if (have.length !== names.length || have.some((v, i) => v !== names[i]))
    fillSelect(sel, names, pick);
}

const setPressed = (b, pressed) => {
  b.classList.toggle('on', pressed);
  b.setAttribute('aria-pressed', String(pressed));
};

export { $, stamped, cardId, cardLabel, cssVar, deepCopy, el, fillSelect, fitToasts, inches, num2, ovThumbImg, phOnError, setPressed, syncOptions, thumbImg, toast };
