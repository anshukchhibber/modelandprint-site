import { $, el, phOnError } from './dom.js';
import { fmtTime } from './making.js';
import { keepTogether, getJSON, pageRail } from './links.js';
import { copySheet } from './copysheet.js';
import { siteChrome } from './sitebar.js';

// The library's front page (viewer/library.html): every project as a card
// with its REAL print numbers and how far it has been proven, the know-how
// articles in reading order, the source documents, and one search box over
// all of it. Everything comes from two relative files - data/library.json
// and (on the first search) data/search.json - so the page works the same
// served by src/serve.py and exported by src/export_site.py.

let LIB = null, INDEX = null, CAT = '';

// ---- cards ------------------------------------------------------------------
const grams = v => `${Math.round(v)} g`;

function takes(p) {
  const n = p.pieces;
  const what = p.kind === 'lineup' ? `${n} option${n === 1 ? '' : 's'}`
    : `${n} piece${n === 1 ? '' : 's'}`;
  const bits = [what];
  if (p.g != null) bits.push(grams(p.g));
  else if (p.g_range) bits.push(p.g_range[0] === p.g_range[1] ? grams(p.g_range[0])
    : `${Math.round(p.g_range[0])}–${Math.round(p.g_range[1])} g`);
  if (p.sec != null) bits.push(fmtTime(p.sec));
  else if (p.sec_range) bits.push(p.sec_range[0] === p.sec_range[1] ? fmtTime(p.sec_range[0])
    : `${fmtTime(p.sec_range[0])} – ${fmtTime(p.sec_range[1])}`);
  return bits;                               // each one stays on one line
}

// how far a project has been proven, in words: a green check says it prints,
// only a print says it works
function proof(p) {
  // on another person's copy, proven means proven HERE: their own print
  if (p.proof === 'printed') return ['ok', p.proof_mine ? 'print-proven · your print' : 'print-proven'];
  if (p.status === 'pending') return ['muted', 'check pending'];
  // the website names a real print, never the lack of one (2026-11-29)
  if (LIB.static) return p.status === 'supports' ? ['muted', 'needs supports'] : null;
  return ['muted', p.status === 'supports' ? 'needs supports · not printed yet'
    : 'not printed yet'];
}

function projectCard(p) {
  const card = projectLink(p);
  // served only: a copy is made by the server, the static export has none
  if (LIB.static) return card;
  return el('div', { class: 'lCardWrap', dataset: { cat: p.category } }, card,
    el('button', { type: 'button', class: 'lCopy', text: 'Start from one like this',
      'aria-label': 'Start from ' + p.name + ' like this', onclick: () => copyOne(p.name) }));
}

async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.ok === false) throw new Error(j.error || j.message || 'HTTP ' + res.status);
  return j;
}

// the same sheet and words as Home's; then the copy opens in the workshop
function copyOne(proj) {
  copySheet(proj, {
    dry: () => post('/api/copy', { project: proj, name: '', dry_run: true }),
    make: name => post('/api/copy', { project: proj, name }),
    fail: msg => { $('lCounts').textContent = msg; },
    done: r => { location.href = 'index.html?project=' + encodeURIComponent(r.name); } });
}

function projectLink(p) {
  const img = phOnError(el('img', { alt: '', loading: 'lazy',
    src: `data/pic/card/${p.slug}.webp` }));
  const [cls, words] = proof(p) || [];
  return el('a', { class: 'lCard', href: p.url, title: p.blurb || null,
                   dataset: { cat: p.category } },
    el('div', { class: 'lCardImg' }, img),
    el('div', { class: 'lCardBody' },
      el('span', { class: 'lCat', text: p.category }),
      el('span', { class: 'lName', text: p.name }),
      el('span', { class: 'lBlurb', text: p.tagline || p.blurb }),
      el('span', { class: 'lTakes' }, takes(p).map(t => el('span', { class: 'lTake', text: t }))),
      el('span', { class: 'lMarks' },
        words ? el('span', { class: 'lMark ' + cls, text: words }) : null,
        p.hold ? el('span', { class: 'lMark warn',
          text: `${p.hold} piece${p.hold === 1 ? '' : 's'} not for use yet`,
          title: 'They print, but as modelled they cannot do their job. The guide says why.' }) : null,
        p.test ? el('span', { class: 'lMark info', text: 'test piece' }) : null,
        p.buy ? el('span', { class: 'lMark', text: `${p.buy} to buy` }) : null,
        p.audit && !p.audit.rebuilt
          ? el('span', { class: 'lMark warn', text: `review ${p.audit.score} of 21`,
                         title: `Product review: ${p.audit.verdict}` }) : null)));
}

function articleCard(a, i) {
  return el('a', { class: 'lCard lArt', href: 'article.html?a=' + a.slug },
    el('div', { class: 'lCardBody' },
      el('span', { class: 'lCat', text: String(i + 1).padStart(2, '0') }),
      el('span', { class: 'lName', text: a.title }),
      el('span', { class: 'lBlurb', text: a.summary }),
      el('span', { class: 'lMarks' },
        a.tags.slice(0, 4).map(t => el('span', { class: 'lMark', text: t })))));
}

function showCategory(cat) {
  CAT = cat;
  for (const b of $('lChips').children)
    b.setAttribute('aria-pressed', String((b.dataset.cat || '') === cat));
  for (const c of $('lProjects').children) c.hidden = !!cat && c.dataset.cat !== cat;   // a card, or its wrapper
}

function renderShelves() {
  const start = LIB.reference.filter(x => x.group === 'start');
  const sources = LIB.reference.filter(x => x.group !== 'start');
  const n = LIB.projects.length, a = LIB.articles.length, r = sources.length;
  $('lCounts').textContent = `${n} projects · ${a} articles · ${r} source documents`;
  const chip = (label, cat, count) => el('button', { type: 'button', class: 'chip',
    'aria-pressed': 'false', dataset: { cat }, onclick: () => showCategory(cat) },
    label, el('span', { class: 'lChipN', text: String(count) }));
  $('lChips').replaceChildren(chip('All', '', n), ...LIB.categories.map(c =>
    chip(c, c, LIB.projects.filter(p => p.category === c).length)));
  const order = c => { const i = LIB.categories.indexOf(c); return i < 0 ? 99 : i; };
  $('lProjects').replaceChildren(...[...LIB.projects]
    .sort((x, y) => order(x.category) - order(y.category)).map(projectCard));
  $('lArticles').replaceChildren(...LIB.articles.map(articleCard));
  const refItem = x => el('li', {},
    el('a', { href: 'article.html?ref=' + x.slug, text: x.title }),
    x.summary ? el('span', { class: 'lRefSum', text: x.summary }) : null);
  $('lStart').replaceChildren(...start.map(refItem));
  $('lStart').closest('section').hidden = !start.length;
  $('lRefs').replaceChildren(...sources.filter(x => x.slug !== 'contributing').map(refItem));
  const con = LIB.reference.find(x => x.slug === 'contributing');
  if (con) { $('lConA').href = 'article.html?ref=contributing'; $('lConLink').hidden = false; }
  showCategory('');
  if (LIB.static) { $('lOpen').remove(); $('lQueue').remove(); siteChrome(); }   // no workshop (or print queue) behind the website
  pageRail(LIB.static);
}

// ---- search --------------------------------------------------------------------
// ~110 documents split at their headings: scanned in the browser, no search
// library. Every word of the question must appear somewhere in the entry;
// a hit in the title or a heading outranks one in the text.
const KIND = { project: 'Project', article: 'Know-how', reference: 'Source' };

async function loadIndex() {
  if (!INDEX) {
    const d = await getJSON('data/search.json');
    INDEX = d.docs.map(x => ({ ...x, lt: x.t.toLowerCase(), ls: x.s.toLowerCase(),
      lg: (x.g || []).join(' ').toLowerCase(), lx: x.x.toLowerCase() }));
  }
  return INDEX;
}

// "magnets" must find "magnet", "hinged" find "hinge": a word also matches
// its stem (a plural or -ing / -ed ending cut off), never the other way round
function stems(w) {
  const out = [w];
  const cut = (suf, add = '') => { if (w.length > suf.length + 2 && w.endsWith(suf)) out.push(w.slice(0, -suf.length) + add); };
  cut('ies', 'y'); cut('es'); cut('s'); cut('ing'); cut('ing', 'e'); cut('ed'); cut('ed', 'e');
  return [...new Set(out)];
}
const hasAny = (hay, w) => stems(w).some(v => hay.includes(v));
const firstAt = (hay, w, from = 0) => {
  let best = -1;
  for (const v of stems(w)) { const i = hay.indexOf(v, from); if (i >= 0 && (best < 0 || i < best)) best = i; }
  return best;
};

function score(d, words) {
  let total = 0;
  for (const w of words) {
    let s = 0;
    if (hasAny(d.lt, w)) s += d.s ? 3 : 8;       // the page itself beats its sections
    if (hasAny(d.ls, w)) s += 6;
    if (hasAny(d.lg, w)) s += 4;
    const at = firstAt(d.lx, w);
    if (at >= 0) s += 1 + (firstAt(d.lx, w, at + 1) >= 0 ? 1 : 0);
    if (!s) return 0;
    total += s;
  }
  return total + ({ article: 1.5, project: 1, reference: 0 }[d.k] || 0);
}

// the text around the first matched word, with every matched word marked
function excerpt(d, words) {
  let at = -1;
  for (const w of words) { const i = firstAt(d.lx, w); if (i >= 0 && (at < 0 || i < at)) at = i; }
  const from = Math.max(0, at < 0 ? 0 : at - 70);
  const text = (from ? '… ' : '') + d.x.slice(from, from + 220).trim() +
    (from + 220 < d.x.length ? ' …' : '');
  const out = [], low = text.toLowerCase();
  let i = 0;
  while (i < text.length) {
    let best = -1, len = 0;
    for (const w of words) for (const v of stems(w)) {
      const j = low.indexOf(v, i);
      if (j >= 0 && (best < 0 || j < best || (j === best && v.length > len))) { best = j; len = v.length; }
    }
    if (best < 0) { out.push(text.slice(i)); break; }
    if (best > i) out.push(text.slice(i, best));
    out.push(el('mark', { text: text.slice(best, best + len) }));
    i = best + len;
  }
  return out;
}

let seq = 0;
async function search(q) {
  const words = [...new Set(q.toLowerCase().split(/[^a-z0-9.°]+/).filter(w => w.length > 1))];
  $('lClear').hidden = !q;
  if (!words.length) {
    $('lResults').hidden = true;
    $('lShelves').hidden = false;
    return;
  }
  const mine = ++seq;
  let idx;
  try { idx = await loadIndex(); } catch (e) {
    $('lResSub').textContent = 'The search index could not be loaded: ' + e.message;
    $('lHits').replaceChildren();
    $('lResults').hidden = false;
    return;
  }
  if (mine !== seq) return;                       // a newer keystroke won
  const hits = idx.map(d => [score(d, words), d]).filter(h => h[0] > 0)
    .sort((a, b) => b[0] - a[0]).slice(0, 40).map(h => h[1]);
  $('lResSub').textContent = hits.length
    ? `${hits.length === 40 ? 'The best 40' : hits.length} for “${q.trim()}”`
    : `Nothing for “${q.trim()}”. Try one plain word: magnet, hinge, PETG, overhang.`;
  $('lHits').replaceChildren(...hits.map(d =>
    el('li', { class: 'lHit' },
      el('a', { href: d.u },
        el('span', { class: 'lHitKind k-' + d.k, text: KIND[d.k] || d.k }),
        el('span', { class: 'lHitTitle' }, d.t,
          d.s ? el('span', { class: 'lHitSec', text: ' › ' + d.s }) : null),
        el('span', { class: 'lHitText' }, excerpt(d, words))))));
  $('lResults').hidden = false;
  $('lShelves').hidden = true;
}

function wireSearch() {
  const q = $('lQ');
  let timer = 0;
  const run = () => {
    const v = q.value;
    const u = new URL(location.href);
    if (v.trim()) u.searchParams.set('q', v.trim()); else u.searchParams.delete('q');
    history.replaceState(null, '', u);
    search(v);
  };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 120); });
  $('lSearch').addEventListener('submit', e => { e.preventDefault(); clearTimeout(timer); run(); });
  $('lClear').onclick = () => { q.value = ''; run(); q.focus(); };
  const first = new URLSearchParams(location.search).get('q');
  if (first) { q.value = first; search(first); }
}

async function main() {
  try {
    LIB = await getJSON('data/library.json');
  } catch (e) {
    $('lCounts').textContent = 'The library could not be loaded: ' + e.message;
    $('lMain').removeAttribute('aria-busy');
    return;
  }
  renderShelves();
  wireSearch();
  $('lMain').removeAttribute('aria-busy');
  keepTogether(document.body);
  document.body.classList.add('loaded');
  if (location.hash) {
    const t = document.getElementById(location.hash.slice(1));
    if (t) t.scrollIntoView();
  }
}

main();
