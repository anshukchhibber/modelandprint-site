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

export { pageRail, baseOf, getJSON, linker, resolveRepo, slugOf };

// The app's rail on the library pages it serves (v10 L1): the same five
// places as links, the Library marked. The static export has no app behind
// it, so it gets no rail (isStatic). Relative links only: ./ is the app.
const RAIL_HTML = '<a class="rMark" href="./" aria-label="Model &amp; Print, Home" title="Model &amp; Print - Home"><svg viewBox="14 8 100 100" width="30" height="30" aria-hidden="true"><defs><linearGradient id="tprail" gradientUnits="userSpaceOnUse" x1="100" y1="100" x2="98" y2="60"><stop offset="0" stop-color="#5163F7"/><stop offset=".55" stop-color="#5163F7"/><stop offset="1" stop-color="#A3AFFF"/></linearGradient></defs><path d="M98 64C92 88 76 104 56 104C36 104 24 94 24 80C24 66 36 58 48 50C60 42 64 34 64 26C64 18 58 12 50 12C42 12 36 18 36 26C36 38 50 52 100 100" fill="none" stroke="url(#tprail)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><rect x="86.5" y="31" width="23" height="13.5" rx="2" fill="#E8EBF7"/><path d="M90.5 44.5H105.5L100.6 58.6Q98 60.4 95.4 58.6Z" fill="#E8EBF7"/></svg></a><a class="ri rNew" data-rail="new" href="./#new"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>New</span></a><a class="ri" data-rail="home" href="./"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/></svg><span>Home</span></a><a class="ri" data-rail="projects" href="./#projects"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg><span>Projects</span></a><a class="ri" data-rail="library" href="library.html"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4v16H5zM10 4h4v16h-4zM15.5 4.5l3.5 1-4 15-3.5-1z"/></svg><span>Library</span></a><span class="rSp" aria-hidden="true"></span><a class="ri" data-rail="settings" href="./#settings"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/></svg><span>Settings</span></a>';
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
