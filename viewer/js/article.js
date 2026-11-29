import { $, el } from './dom.js';
import { renderMarkdown, urlBreaks } from './markdown.js';
import { keepTogether, baseOf, getJSON, linker, pageRail } from './links.js';
import { siteChrome } from './sitebar.js';

// One library article (viewer/article.html?a=<slug>) or one source document
// (?ref=<slug>): the markdown with the house numbers already filled in by
// src/library.py, a contents rail, the sources it names, and the way on to
// the next article. Links to other .md files become links to their pages.

const qs = new URLSearchParams(location.search);
const kind = qs.get('ref') ? 'ref' : qs.get('audit') ? 'audit' : 'article';
const slug = (qs.get('ref') || qs.get('audit') || qs.get('a') || '').toLowerCase();
const KIND = { ref: ['Source document', 'Sources'],
               audit: ['Product review', 'How it scored against the product bar'],
               article: ['Know-how', 'Know-how'] }[kind];

function fail(msg) {
  $('aTitle').textContent = 'This page could not be loaded';
  $('aSummary').textContent = msg;
}

function renderSources(a) {
  if (!a.sources.length) return;
  // a label with a web address in it breaks after the address's punctuation
  const words = text => {
    const span = document.createElement('span');
    span.innerHTML = urlBreaks(text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
    return span;
  };
  $('aSrcList').replaceChildren(...a.sources.map(s => el('li', {},
    s.url ? el('a', { href: s.url, text: s.label,
                      target: /^https?:/.test(s.url) ? '_blank' : null,
                      rel: /^https?:/.test(s.url) ? 'noopener' : null })
          : words(s.label))));
  $('aNote').textContent = 'Numbers here are the ones Model & Print designs with, for a ' +
    'Bambu Lab P2S and a 0.4 mm nozzle. Treat them as starting values until a ' +
    'test piece confirms them on your printer.';
  $('aSources').hidden = false;
}

async function renderNav() {
  let lib;
  try { lib = await getJSON('data/library.json'); } catch (e) { return; }
  pageRail(lib.static);
  const i = lib.articles.findIndex(x => x.slug === slug);
  if (i < 0) return;
  const link = (a, cls, label) => a ? el('a', { class: cls, href: 'article.html?a=' + a.slug },
    el('span', { class: 'aNavK', text: label }), el('span', { class: 'aNavT', text: a.title })) : null;
  const kids = [link(lib.articles[i - 1], 'prev', 'Before this'),
                link(lib.articles[i + 1], 'next', 'Read next')].filter(Boolean);
  if (kids.length) { $('aNav').replaceChildren(...kids); $('aNav').hidden = false; }
}

async function main() {
  if (!/^[a-z0-9-]+$/.test(slug)) return fail('No article was named.');
  let a;
  try {
    a = await getJSON(`data/${kind}/${slug}.json`);
  } catch (e) {
    return fail(e.message === 'not found' ? 'There is no page by that name.' : e.message);
  }
  document.title = `${a.title} · Model & Print Library`;
  if (a.static) siteChrome();
  // the newcomer's guides are a shelf of their own, not research notes
  const [k0, k1] = a.group === 'start' ? ['Start here', 'Start here'] : KIND;
  $('aKind').textContent = k0;
  $('aCrumb').textContent = k1;
  $('aTitle').textContent = a.title;
  $('aSummary').textContent = a.summary;
  $('aSummary').hidden = !a.summary;
  $('aTags').replaceChildren(...a.tags.map(t => el('span', { class: 'lMark', text: t })));
  const { html, toc } = renderMarkdown(a.md, baseOf(a.path), { link: linker(a.path, a.links) });
  const doc = $('aDoc');
  doc.innerHTML = html;                     // renderMarkdown escapes every source char
  const first = doc.querySelector('h1');
  if (first && first === doc.firstElementChild) first.remove();   // = the page title
  const heads = toc.filter(t => t.level === 2);
  if (heads.length) $('aToc').replaceChildren(el('div', { class: 'gTocH', text: 'On this page' }),
    ...heads.map(t => el('a', { href: '#' + t.id, text: t.text })));
  else $('aToc').hidden = true;
  renderSources(a);
  // "loaded" means the whole page is there, the next-article links included:
  // they come from a second fetch, and marking the page loaded before it
  // returned made "is there a way on?" a race (it is caught inside renderNav
  // if that fetch fails, so the page still loads)
  if (kind === 'article') await renderNav();
  $('aMain').removeAttribute('aria-busy');
  keepTogether(document.body);
  document.body.classList.add('loaded');
  if (location.hash) {
    const t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (t) t.scrollIntoView();
  }
}

main();
