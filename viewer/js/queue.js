import { $, el, phOnError } from './dom.js';
import { fmtTime } from './making.js';
import { keepTogether, getJSON, pageRail } from './links.js';
import { siteChrome } from './sitebar.js';

// The print queue (viewer/queue.html): every piece with what a print of it
// showed. Test pieces nobody has printed come first - smallest first within
// the catalogue's category order - then the results so far, then the full pieces.
// A result is recorded with one tap (POST /api/proof writes it next to the
// design in customize.json); the exported page has no server, so there the
// buttons are simply absent. Data: data/queue.json (src/library.py).

let Q = null, CAT = '', SHOWN = 24;

const order = c => { const i = Q.categories.indexOf(c); return i < 0 ? 99 : i; };
const byNeed = (a, b) => order(a.category) - order(b.category)
  || (a.g ?? 1e9) - (b.g ?? 1e9) || a.project.localeCompare(b.project);
const current = r => r.proof && r.proof.current;

const RESULTS = [['good', 'It worked'], ['partial', 'Close — needs a tweak'], ['bad', 'It did not work']];

function takes(r) {
  return [r.material, r.g != null ? `${Math.round(r.g)} g` : null,
          r.sec != null ? fmtTime(r.sec) : null].filter(Boolean);
}

async function record(r, result, note, li) {
  const say = li.querySelector('.qSay');
  say.textContent = 'Saving…';
  try {
    const res = await fetch('/api/proof', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: r.project, design: r.key, result, note }) });
    const d = await res.json();
    if (!d.ok) throw new Error(d.error || 'HTTP ' + res.status);
    r.proof = d.proof;
    render();
    const row = document.querySelector(`.qRow[data-id="${CSS.escape(r.project + '|' + r.key)}"]`);
    if (row) { row.classList.add('just'); row.scrollIntoView({ block: 'nearest' }); }
  } catch (e) {
    say.textContent = 'Not saved: ' + e.message;
  }
}

function recorder(r, li) {
  const note = el('input', { type: 'text', class: 'qNote', maxlength: '300',
    placeholder: 'Anything to note? (optional)', 'aria-label': 'A note about this print' });
  return el('div', { class: 'qRec' }, note,
    el('div', { class: 'qBtns' }, RESULTS.map(([k, label]) =>
      el('button', { type: 'button', class: 'qBtn ' + k, text: label,
        onclick: () => record(r, k, note.value, li) })),
      r.proof ? el('button', { type: 'button', class: 'qBtn clear', text: 'Remove this result',
        onclick: () => record(r, '', '', li) }) : null),
    el('span', { class: 'qSay', role: 'status' }));
}

function row(r) {
  const img = phOnError(el('img', { alt: '', loading: 'lazy',
    src: 'data/pic/file/' + encodeURIComponent(r.print.replace(/\.stl$/, '')) + '.webp' }));
  const p = r.proof;
  const li = el('li', { class: 'qRow' + (r.test ? ' test' : ''),
    dataset: { id: r.project + '|' + r.key, cat: r.category } });
  const head = el('div', { class: 'qHead' },
    el('a', { class: 'qName', href: r.url }, r.project,
      el('span', { class: 'qPiece', text: ' — ' + r.label })),
    el('span', { class: 'lTakes' }, takes(r).map(t => el('span', { class: 'lTake', text: t }))));
  const body = el('div', { class: 'qBody' }, head,
    r.hold ? el('p', { class: 'qResult hold' }, el('b', { text: 'Not for use yet: ' }), r.hold)
      : r.blurb ? el('p', { class: 'qBlurb', text: r.blurb }) : null,
    p ? el('p', { class: 'qResult ' + (p.current ? p.result : 'old') },
      el('b', { text: `${p.mine ? 'Your print, ' : 'Printed '}${p.date}${p.material ? ' in ' + p.material : ''}: ${p.words}` }),
      p.current ? null : ' — an earlier version of this piece; this one is not proven',
      p.note ? el('span', { class: 'qNoteText', text: ' “' + p.note + '”' }) : null) : null);
  li.append(el('div', { class: 'qImg' }, img), body);
  if (!Q.static && r.recordable) {
    const open = el('button', { type: 'button', class: 'qOpen', 'aria-expanded': 'false',
      text: p ? 'Change the result' : 'I printed this' });
    open.onclick = () => {
      const on = open.getAttribute('aria-expanded') === 'true';
      open.setAttribute('aria-expanded', String(!on));
      const old = li.querySelector('.qRec');
      if (old) old.remove();
      else { body.append(recorder(r, li)); li.querySelector('.qNote').focus(); }
    };
    body.append(open);
  }
  return li;
}

function render() {
  const rows = Q.rows.filter(r => !CAT || r.category === CAT);
  const tests = rows.filter(r => r.test && !current(r)).sort(byNeed);
  const done = rows.filter(r => r.proof).sort((a, b) => (b.proof.date || '').localeCompare(a.proof.date || ''));
  // pieces marked "not for use yet" go last: nobody should print them first
  const rest = rows.filter(r => !r.test && !r.proof).sort((a, b) => !!a.hold - !!b.hold || byNeed(a, b));
  const g = tests.reduce((s, r) => s + (r.g || 0), 0);
  const sec = tests.reduce((s, r) => s + (r.sec || 0), 0);
  $('qTestSub').textContent = tests.length
    ? `${tests.length} small prints, about ${Math.round(g)} g and ${fmtTime(sec)} in all. Smallest first.`
    : 'Every test piece here has a result.';
  $('qTests').replaceChildren(...tests.map(row));
  $('qDoneSub').textContent = done.length
    ? 'Newest first. A result counts only for the shape that was printed.'
    : 'Nothing recorded yet.';
  $('qDone').replaceChildren(...done.map(row));
  $('qRest').replaceChildren(...rest.slice(0, SHOWN).map(row));
  const more = $('qMore');
  more.hidden = rest.length <= SHOWN;
  more.textContent = `Show ${rest.length - SHOWN} more`;
  const all = Q.rows.filter(r => !r.test);
  const proven = all.filter(r => current(r) && r.proof.result === 'good').length;
  const tile = (k, v, s) => el('div', { class: 'gTile' }, el('span', { class: 'gTk', text: k }),
    el('span', { class: 'gTv', text: v }), el('span', { class: 'gTs', text: s }));
  $('qTiles').replaceChildren(
    tile('Print-proven', `${proven} of ${all.length}`, 'pieces with a good print recorded'),
    tile('Waiting', String(Q.rows.filter(r => r.test && !current(r)).length), 'test pieces not printed yet'),
    tile('Results', String(Q.rows.filter(r => r.proof).length), 'prints recorded so far'));
}

function chips() {
  const chip = (label, cat) => el('button', { type: 'button', class: 'chip',
    'aria-pressed': String(cat === CAT), dataset: { cat }, text: label,
    onclick: () => { CAT = cat; SHOWN = 24; chips(); render(); } });
  $('qChips').replaceChildren(chip('All', ''), ...Q.categories.map(c => chip(c, c)));
}

async function main() {
  try {
    Q = await getJSON('data/queue.json');
    pageRail(Q.static);
  } catch (e) {
    $('qTestSub').textContent = 'The queue could not be loaded: ' + e.message;
    return;
  }
  if (Q.static) siteChrome();
  $('qMore').onclick = () => { SHOWN += 48; render(); };
  chips();
  render();
  $('qMain').removeAttribute('aria-busy');
  keepTogether(document.body);
  document.body.classList.add('loaded');
}

main();
