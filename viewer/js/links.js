// Links between the library's pages. A markdown document links to another
// FILE (`../docs/fit-lab.md`, `fits.md#crush-ribs`); the reader wants that
// file's PAGE. data/library.json (and every article / guide payload) carries
// the map {repo-relative .md path: page URL}; this resolves a link against
// the document it sits in and looks it up. Pure: no app state.

// a project's name -> its data file name (src/library.py `slug` is the twin)
const slugOf = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '') || 'x';

// 'knowledge/fits.md' + '../docs/fit-lab.md' -> 'docs/fit-lab.md'
function resolveRepo(docPath, target) {
  if (target.startsWith('/')) return target.replace(/^\/+/, '');
  const parts = docPath.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

// -> the `opts.link` hook for renderMarkdown(src, base, opts)
function linker(docPath, links) {
  return target => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) return null;
    const [path, hash] = target.split('#');
    if (!/\.md$/i.test(path)) return null;
    const page = (links || {})[resolveRepo(docPath, path)];
    return page ? page + (hash ? '#' + hash : '') : null;
  };
}

// where a document's relative images live, seen from viewer/
const baseOf = docPath => '../' + docPath.replace(/[^/]+$/, '');

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.status === 404 ? 'not found' : 'HTTP ' + res.status);
  return res.json();
}

export { keepTogether, pageRail, baseOf, getJSON, linker, resolveRepo, slugOf };

// Words a line must not part (the site review, 2026-11-28: "14 / kg",
// "(grades / 1-2)", "License / 1.1", "Rack + lid (print / two)"). They are
// wrapped in a no-wrap span (.nb, guide.css): the text itself is not
// touched - a copy, a search and every test read the words as written.
// Run once a page has drawn its text; code and preformatted text are left alone.
const UNIT = '(?:mm|cm|km|m|kg|g|ml|L|V|W|A|Hz|N|h|min|ms|s|°C|°|%|ft|lb|oz|px)';
const TOGETHER = [
  // a number and its unit, a quantity in two units ("14 kg", "4 h 02 m")
  new RegExp('\\d+(?:[.,]\\d+)? ' + UNIT + '(?: \\d+(?:[.,]\\d+)? ' + UNIT + ')*(?=$|[^\\p{L}\\p{N}])', 'gu'),
  // a short number closing a phrase, with its word ("License 1.1", "grades 1-2)")
  /\p{L}+ \d[\d.,–-]*\)?(?=$|[,;:.!?)])/gu,
  // a short bracketed bit, with what it speaks of ("Size (mm)", "mm (0.35)")
  /[\p{L}\p{N}]+ \([^()\s]{1,8}\)/gu,
];
// ... and never inside a flex or grid box: there each piece of a split text is
// an item of its own and the space between them is dropped ("Download
// themodel (STL)", the site review 2026-11-29)
const boxy = el => /flex|grid/.test(getComputedStyle(el).display);
const skip = n => !n.parentElement || !!n.parentElement.closest('code, pre, script, style, textarea, .nb')
  || boxy(n.parentElement);

// wrap [a, b) of text node n in a no-wrap span
function nowrap(n, a, b) {
  const mid = a > 0 ? n.splitText(a) : n;
  if (b - a < mid.textContent.length) mid.splitText(b - a);
  const span = document.createElement('span');
  span.className = 'nb';
  mid.replaceWith(span);
  span.append(mid);
}

function keepTogether(root) {
  root = root || document.body;
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (tw.nextNode()) texts.push(tw.currentNode);
  for (const n of texts) {
    if (skip(n)) continue;
    const t = n.textContent, spans = [];
    for (const re of TOGETHER) for (const m of t.matchAll(re)) spans.push([m.index, m.index + m[0].length]);
    spans.sort((x, y) => x[0] - y[0]);
    const merged = [];
    for (const s of spans) {
      const l = merged[merged.length - 1];
      if (l && s[0] <= l[1]) l[1] = Math.max(l[1], s[1]); else merged.push([...s]);
    }
    for (const [a, b] of merged.reverse()) nowrap(n, a, b);    // from the end: earlier offsets hold
  }
  // a short label (a cell, a name, a badge: 80 letters or fewer) never leaves
  // a short last word (3 letters or fewer) alone on its last line: it is kept
  // with the word before it ("pressed in", "(print two)"), and with the one
  // before a lone sign ("stand + lid", "on / off")
  const bare = w => w.replace(/[^\p{L}\p{N}]/gu, '');
  for (const el of root.querySelectorAll('*')) {
    if (el.closest('code, pre, script, style, textarea, .nb')) continue;
    const text = (el.textContent || '').trim();
    if (!text || text.length > 80 || getComputedStyle(el).display === 'inline') continue;
    const t2 = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let last = null;
    while (t2.nextNode()) if (t2.currentNode.textContent.trim()) last = t2.currentNode;
    if (!last || skip(last)) continue;
    const s = last.textContent, m = /(\S+)\s*$/.exec(s);
    if (!m || !bare(m[1]).length || bare(m[1]).length > 3) continue;
    // the words before it in the same text: one, or two when that one is a sign
    const head = s.slice(0, m.index).replace(/\s+$/, '');
    const w1 = /(\S+)$/.exec(head);
    if (!w1) continue;
    let start = w1.index;
    if (!bare(w1[1])) {
      const w2 = /(\S+)\s+$/.exec(head.slice(0, w1.index));
      if (w2) start = w2.index;
    }
    nowrap(last, start, m.index + m[1].length);
  }
}

// The app's rail on the library pages it serves (v10 L1): the same five
// places as links, the Library marked. The static export has no app behind
// it, so it gets no rail (isStatic). Relative links only: ./ is the app.
const RAIL_HTML = '<a class="rMark" href="./" aria-label="Model &amp; Print, Home" title="Model &amp; Print - Home"><img src="favicon.svg" width="30" height="30" alt=""></a><a class="ri rNew" data-rail="new" href="./#new"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>New</span></a><a class="ri" data-rail="home" href="./"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/></svg><span>Home</span></a><a class="ri" data-rail="projects" href="./#projects"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg><span>Projects</span></a><a class="ri" data-rail="library" href="library.html"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4v16H5zM10 4h4v16h-4zM15.5 4.5l3.5 1-4 15-3.5-1z"/></svg><span>Library</span></a><span class="rSp" aria-hidden="true"></span><a class="ri" data-rail="settings" href="./#settings"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/></svg><span>Settings</span></a>';
function pageRail(isStatic) {
  if (isStatic || document.getElementById('rail')) return;
  const nav = document.createElement('nav');
  nav.id = 'rail';
  nav.setAttribute('aria-label', 'Where to go');
  nav.innerHTML = RAIL_HTML;
  const lib = nav.querySelector('[data-rail=library]');
  lib.classList.add('on');
  lib.setAttribute('aria-current', 'page');
  document.body.prepend(nav);
  document.body.classList.add('railed');
}
