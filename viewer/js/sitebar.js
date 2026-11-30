// The website's own frame around the library pages - only when a page's data
// says `static` (src/export_site.py: the site at modelandprint.com). The logo
// goes to the front page, the header's workshop button becomes "Get the
// app", and a footer links the site's own pages. Served by the app, the
// pages are unchanged. Every URL is relative (the site works from a sub-path).
export function siteChrome() {
  if (document.body.dataset.site) return;
  document.body.dataset.site = '1';
  const logo = document.querySelector('.gTop .gLogo');
  if (logo) logo.href = '../';
  const top = document.querySelector('.gTop');
  if (top) {
    const get = document.createElement('a');
    get.className = 'gOpen gGet';
    get.href = '../get-the-app.html';
    get.textContent = 'Get the app';
    top.append(get);
  }
  const foot = document.createElement('footer');
  foot.className = 'sFoot';
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Model & Print');
  for (const [href, text] of [['../', 'Model & Print'], ['library.html', 'Library'],
    ['../get-the-app.html', 'Get the app'],   // (the print queue is the app's, 2026-11-29)
    ['../licence.html', 'Licence'], ['../privacy.html', 'Privacy']]) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    nav.append(a);
  }
  const note = document.createElement('small');
  note.textContent = 'No cookies, no tracking.';
  foot.append(nav, note);
  document.body.append(foot);
}
