import { renderMarkdown } from './markdown.js';
import { DEFAULT_LOOK, dress, frame as frameCamera, material, tone } from './modellook.js';
import { fmtTime, money as moneyOf } from './making.js';
import { keepTogether, baseOf, getJSON, linker, pageRail, slugOf } from './links.js';
import { siteChrome } from './sitebar.js';

// The visual print guide (viewer/guide.html?project=X): the finished piece in
// 3D (every part its own colour), what it takes to make, every piece in print
// order with REAL slicer numbers, the Slice preset, and the written guide.
// One file (data/guide/<slug>.json) feeds it all - nothing is re-derived
// here, and every URL is relative, so the page works the same served by
// src/serve.py and exported by src/export_site.py (where STATIC is true and
// there is no workshop to open).
const $ = id => document.getElementById(id);
let project = new URLSearchParams(location.search).get('project') || '';
let CUR = '', STATIC = false;

function h(tag, props, ...kids) {           // text always as text nodes
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false)
    e.append(c instanceof Node ? c : String(c));
  return e;
}

const money = v => moneyOf(v, { currency: CUR });
const inch = mm => (mm / 25.4).toFixed(1);
const workshopUrl = p => STATIC
  ? (p ? '../stl/' + encodeURIComponent(p.print) : 'library.html')
  : './?' + new URLSearchParams(
    p ? { project, group: p.group, version: p.version } : { project });

// ---- hero, tiles, badges -----------------------------------------------------
function renderIntro(g) {
  document.title = `${project} — print guide · Model & Print`;
  $('gCat').textContent = g.category || '';
  $('gTitle').textContent = project;
  $('gBlurb').textContent = g.blurb;
  $('gCopied').hidden = !g.copied_from;
  $('gCopied').textContent = g.copied_from ? 'Copied from ' + g.copied_from : '';
  $('gOpen').href = workshopUrl();
  $('gBack').href = workshopUrl();
  if (STATIC) {                             // an exported page: no workshop behind it
    $('gOpen').hidden = true;
    $('gBack').textContent = '← Library';
    $('gLib').hidden = true;
    siteChrome();
    // what the files below are set up with (there is no Print button here)
    $('gSettingsSec').querySelector('.gSecSub').textContent =
      'The settings Model & Print prints this with, on a Bambu Lab P2S. Where a piece has a Bambu Studio file, the file carries them.';
  }
  const real = g.pieces.filter(p => !p.test);
  const st = real.map(p => p.status);
  const ready = st.length && st.every(s => s === 'ready');
  const support = st.some(s => s === 'supports');
  const held = real.filter(p => p.hold).length;
  $('gBadges').replaceChildren(...[
    h('span', { class: 'gBadge ' + (ready ? 'ok' : support ? 'warn' : 'muted'),
      text: ready ? '✓ every piece verified print-ready'
          : support ? '△ some pieces need supports' : 'verification pending' }),
    // the website names a real print, never the lack of one (the maintainer,
    // 2026-11-29: "low credibility everything marked as not printed")
    STATIC && g.proof !== 'printed' ? null : h('span', { class: 'gBadge ' + (g.proof === 'printed' ? 'ok' : 'muted'),
      title: g.proof === 'printed' ? 'A real print of this has been recorded as good'
        : 'The checks say it prints. Nobody has recorded a real print of it yet.',
      text: g.proof === 'printed' ? (g.proof_mine ? 'print-proven · your print' : 'print-proven')
        : 'not printed yet' }),
    // a tick is about the print: a piece can pass it and still not work
    held ? h('span', { class: 'gBadge warn',
      title: 'These print, but as modelled they cannot do their job. Each one says why.',
      text: `${held} piece${held === 1 ? '' : 's'} not for use yet` }) : null,
    g.pieces.some(p => p.test)
      ? h('span', { class: 'gBadge info', text: '★ test piece first — a few grams' }) : null,
    g.audit ? h('a', { class: 'gBadge ' + (g.audit.rebuilt ? 'muted' : 'warn'), href: g.audit.url,
      title: 'How this project scored against the product bar, and what the review found',
      // plain words (EF): the review's own verdict word is the reviewers' shorthand
      text: `reviewed as a product: ${g.audit.score} of 21 points` }) : null,
    // what came of it, a chip of its own: a badge is one line, and on a phone the whole
    // sentence ran 75 px past the screen (landing 12)
    g.audit && (g.audit.rebuilt || g.audit.verdict === 'redesign' || g.audit.fixed)
      ? h('span', { class: 'gBadge ' + (g.audit.rebuilt ? 'muted' : 'warn'), 'data-review': '1',
          text: g.audit.rebuilt ? 'remade since'
            : [g.audit.verdict === 'redesign' ? 'needs a redesign' : '',
               g.audit.fixed ? 'small fixes made' : ''].filter(Boolean).join(', ') }) : null,
    h('span', { class: 'gBadge muted', text: { assembly: 'assembles into one piece',
      kit: 'a kit — print them all', lineup: 'options — pick one',
      single: 'one piece' }[g.overview.kind] })].filter(Boolean));
  const [x, y, z] = g.overview.size;
  const tiles = [];
  const t = g.totals;
  if (g.overview.kind === 'lineup') {
    const gs = real.map(p => p.g).filter(v => v != null);
    const ss = real.map(p => p.sec).filter(v => v != null);
    tiles.push(['Options', `${real.length}`, 'pick the one you like'],
               ['Print time', ss.length ? `${fmtTime(Math.min(...ss))}–${fmtTime(Math.max(...ss))}` : '—', 'per option'],
               ['Filament', gs.length ? `${Math.min(...gs).toFixed(0)}–${Math.max(...gs).toFixed(0)} g` : '—', real[0] ? real[0].material : '']);
  } else {
    // an extra (the maze's other plates) is listed, never counted
    const extra = g.not_counted || [];
    const counted = real.filter(p => !extra.includes(p.key));
    const mats = [...new Set(counted.map(p => p.material))].join(' + ');
    const kg = [...new Set(counted.map(p => (g.per_kg || {})[p.material]).filter(v => v != null))];
    const basis = kg.length ? `filament at ${CUR} ${Math.min(...kg)}${kg.length > 1 ? '–' + Math.max(...kg) : ''} a kg`
                            : 'filament at your price';
    const extras = real.length - counted.length;
    tiles.push(['Print time', t ? fmtTime(t.sec) : '—', 'all pieces, back to back'],
               ['Filament', t ? `${t.g.toFixed(0)} g` : '—', mats],
               ['Cost', t ? money(t.cost) : '—', basis],
               ['Pieces', t ? `${t.pieces}` : `${counted.length}`,
                (g.overview.kind === 'kit' ? 'in the kit' : 'to assemble') + (extras ? ` · +${extras} extra` : '')]);
  }
  // a lineup is pick-one: the size is one option's, never the row's (EF, L3: the jug read 801 mm)
  const one = g.overview.kind === 'lineup' && g.overview.each;
  const [sx, sy, sz] = one ? g.overview.each : [x, y, z];
  tiles.push(['Size', `${one ? 'about ' : ''}${sx.toFixed(0)} × ${sy.toFixed(0)} × ${sz.toFixed(0)} mm`,
              (one ? 'each option · ' : '') + `${inch(sx)}″ × ${inch(sy)}″ × ${inch(sz)}″`]);
  $('gTiles').replaceChildren(...tiles.map(([k, v, s]) => h('div', { class: 'gTile' },
    h('span', { class: 'gTk', text: k }), h('span', { class: 'gTv', text: v }),
    h('span', { class: 'gTs', text: s }))));
  // the material and why: once per reason the real pieces print with (a
  // piece with its own reason says it on its own row)
  const lines = mainLines(real);
  $('gMats').replaceChildren(...lines.map(l => {
    const [m, ...rest] = l.split(': ');
    return h('li', {}, h('b', { text: m + ': ' }), rest.join(': '));
  }));
}

// the advice lines most of the real pieces share (one per material)
function mainLines(real) {
  const count = new Map();
  for (const p of real) if (p.material_line && !p.material_warning)
    count.set(p.material_line, (count.get(p.material_line) || 0) + 1);
  const best = new Map();                       // material -> its commonest line
  for (const [l, n] of count) {
    const m = l.split(':')[0];
    if (!best.has(m) || n > count.get(best.get(m))) best.set(m, l);
  }
  return [...best.values()];
}

// ---- pieces in print order -------------------------------------------------------
// design key -> its tone of the model look, in the order the pictures use:
// the overview's pieces first, then the rest (a list dot = the piece in 3D)
const colorOf = new Map(), keyOrder = [];
function renderPieces(g) {
  for (const it of g.overview.items) if (!keyOrder.includes(it.key)) keyOrder.push(it.key);
  for (const p of g.pieces) if (!p.test && !keyOrder.includes(p.key)) keyOrder.push(p.key);
  keyOrder.forEach((k, i) => colorOf.set(k, tone(DEFAULT_LOOK, i)));
  const real = g.pieces.filter(p => !p.test);
  const shared = new Set(mainLines(real));
  $('gPiecesSub').textContent = g.overview.kind === 'lineup'
    ? 'Each option is a complete design — print the one you like.'
    : `Print ${g.pieces.some(p => p.test) ? 'the test piece first, then ' : ''}` +
      `${real.length === 1 ? 'the piece' : 'every piece'}` +
      (g.overview.kind === 'assembly' ? ' — they assemble into the finished piece above.' : '.');
  $('gPieces').replaceChildren(...g.pieces.map((p, i) => {
    const img = h('img', { alt: '', loading: 'lazy',
      src: 'data/pic/file/' + encodeURIComponent(p.print.replace(/\.stl$/, '')) + '.webp' });
    img.onerror = () => { img.remove(); };
    const stat = (k, v) => h('span', { class: 'gPs' }, h('b', { text: v }), ' ' + k);
    // the website: the card shows THIS piece in the 3D view at the top (the
    // downloads are the labelled links under it); the app: it opens the piece
    const link = h('a', { class: 'gPieceLink', href: STATIC ? '#gStage' : workshopUrl(p),
                          title: STATIC ? 'Show this piece in 3D' : 'Open this piece in the workshop' },
        h('div', { class: 'gPieceImg' }, img,
          h('span', { class: 'gStep', text: p.test ? 'print first' : `${i + 1 - g.pieces.filter(q => q.test).length}` })),
        h('div', { class: 'gPieceBody' },
          h('div', { class: 'gPieceHead' },
            p.test ? null : h('span', { class: 'gSwatch', style: `background:${colorOf.get(p.key)}` }),
            h('span', { class: 'gPieceName', text: p.label }),
            p.status === 'ready' ? h('span', { class: 'gOk', title: 'verified print-ready', text: '✓' })
              : p.status === 'supports' ? h('span', { class: 'gWarn', title: 'needs supports', text: '△' }) : null),
          p.hold ? h('p', { class: 'gHold', title: p.hold, text: 'Not for use yet' }) : null,
          p.thin ? h('p', { class: 'gThin', text: p.thin }) : null,
          p.blurb ? h('p', { class: 'gPieceBlurb', text: p.blurb }) : null,
          p.colours ? h('p', { class: 'gColours', text: p.colours }) : null,
          p.colour_rows ? h('ul', { class: 'gColourRows', 'aria-label': 'Colours and their filament' },
            ...p.colour_rows.map(r => h('li', {},
              h('span', { class: 'gCSw', style: `background:${r.hex}` }),
              h('span', { text: `${r.colour} — the ${r.part} · ${r.filament}` +
                (r.grams == null ? '' : ` · ${r.grams} g`) })))) : null,
          p.material_warning ? h('p', { class: 'gMatWarn', text: p.material_warning })
            : p.material_line && !shared.has(p.material_line)
              ? h('p', { class: 'gMat', text: p.material_line }) : null,
          p.slice ? h('p', { class: 'gOwn', text: 'Its own print settings: ' +
            [p.slice.filament, p.slice.process].filter(Boolean).join(' · ') }) : null,
          p.proof ? h('p', { class: 'gProof ' + (p.proof.current ? p.proof.result : 'old'),
            text: `${p.proof.mine ? 'your print' : 'printed'} ${p.proof.date}: ${p.proof.words}` +
                  (p.proof.current ? '' : ' (an earlier version)') }) : null,
          h('div', { class: 'gPieceStats' },
            stat('', fmtTime(p.sec)), stat(p.material, p.g != null ? `${p.g.toFixed(0)} g` : '—'),
            stat('', money(p.cost)),
            p.copies > 1 ? h('span', { class: 'gCopies', text: `× ${p.copies}` }) : null)));
    if (STATIC) link.addEventListener('click', e => { e.preventDefault(); showPiece(p.key); });
    const li = h('li', { class: 'gPiece' + (p.test ? ' test' : ''), 'data-key': p.key }, link,
      // the website: the files themselves, said in words - the only downloads
      STATIC ? h('p', { class: 'gDl' },
        h('a', { href: '../stl/' + encodeURIComponent(p.print), download: '',
                 text: 'Download the model (STL)' }),
        p.ready ? h('a', { href: '../ready-to-print/' + encodeURIComponent(p.ready), download: '',
                           text: 'Bambu Studio file (3MF)' }) : null) : null);
    li.addEventListener('pointerenter', () => highlight(p.key, false));
    li.addEventListener('pointerleave', () => highlight(null, false));
    li.addEventListener('focusin', () => highlight(p.key, false));
    li.addEventListener('focusout', () => highlight(null, false));
    return li;
  }));
}

// ---- the shopping list: bought parts, decided by PrintCraft -------------------------
function renderHardware(g) {
  const hw = g.hardware;
  if (!hw || !hw.items.length) { $('gBuySec').hidden = true; return; }
  $('gBuy').replaceChildren(...hw.items.map(it =>
    h('li', { class: 'gBuyItem' + (it.optional ? ' opt' : '') },
      h('div', { class: 'gBuyHead' },
        h('span', { class: 'gBuyName', text: it.item }),
        it.qty ? h('span', { class: 'gBuyQty', text: it.qty }) : null,
        it.optional ? h('span', { class: 'gBuyOpt', text: 'optional' }) : null),
      it.spec ? h('p', { class: 'gBuySpec', text: it.spec }) : null,
      it.why ? h('p', { class: 'gBuyWhy', text: it.why }) : null)));
  $('gSafety').replaceChildren(...(hw.safety || []).map(t => h('li', { text: t })));
  $('gSafety').hidden = !(hw.safety || []).length;
  $('gBuySec').hidden = false;
}

// ---- made from references (Stage 3): each number, met or not, measured -------------
function renderRefs(g) {
  const R = g.reference;
  if (!R) { $('gRefsSec').hidden = true; return; }
  const mark = ok => h('span', { class: 'gReqMark ' + (ok ? 'ok' : 'bad'),
    text: ok ? 'Met' : 'Not met' });
  $('gReqs').replaceChildren(
    ...(R.problems || []).map(p => h('li', { class: 'gReq bad' }, mark(false),
      h('span', { class: 'gReqWhat', text: p }))),
    ...(R.requirements || []).map(q => h('li', { class: 'gReq' + (q.ok ? '' : ' bad') },
      h('div', { class: 'gReqHead' }, mark(q.ok), h('span', { class: 'gReqWhat', text: q.what })),
      h('p', { class: 'gReqNum', text: q.number + (q.source ? ' - ' + q.source : '')
                                     + (q.of ? ' (' + q.of + ')' : '') }),
      h('p', { class: 'gReqWords', text: q.words }))),
    ...(R.unmeasured || []).map(u => h('li', { class: 'gReq unmeasured' },
      h('div', { class: 'gReqHead' }, h('span', { class: 'gReqMark bad', text: 'Not measured' }),
        h('span', { class: 'gReqWhat', text: u.what })),
      h('p', { class: 'gReqWords', text: 'No part of this model shows that yet (' + u.why
                                         + '). Ask the AI to measure it.' }))));
  $('gLikes').replaceChildren(...(R.like || []).map(l => h('li', { class: 'gLike',
    text: `Made to look like ${l.name || 'your reference'}${l.what ? ' - ' + l.what : ''}: `
          + 'compared by eye, not measured.' })));
  $('gMadeFrom').replaceChildren(...(R.refs || []).map(r => h('li', { class: 'gFrom' },
    h('span', { class: 'gFromName', text: r.name || r.kind || 'a reference' }),
    r.job ? h('span', { class: 'gFromJob', text: r.job }) : null,
    r.from ? h('span', { class: 'gFromSrc', text: r.from }) : null,
    r.licence ? h('span', { class: 'gFromLic', text: r.licence }) : null)));
  $('gRefsSec').hidden = false;
}

// ---- the Slice preset -------------------------------------------------------------
function renderSettings(g) {
  const s = g.settings;
  if (!s) { $('gSettingsSec').hidden = true; return; }
  const rows = [['Printer', s.printer], ['Filament', s.filament], ['Process', s.process],
    ['Layer height', s.layer && `${s.layer} mm`], ['Walls', s.walls && `${s.walls} loops`],
    ['Infill', s.infill && `${s.infill}${s.pattern ? ' ' + s.pattern : ''}`],
    ['Supports', s.supports == null ? null : s.supports ? 'on' : 'off — support-free by design'],
    ['Nozzle / bed', s.nozzle_temp && `${s.nozzle_temp} °C / ${s.bed_temp} °C`]];
  $('gSettings').replaceChildren(...rows.filter(r => r[1]).map(([k, v]) =>
    h('div', { class: 'gSet' }, h('dt', { text: k }), h('dd', { text: v }))));
}

// ---- the written guide ----------------------------------------------------------
function renderDoc(g) {
  if (!g.doc_md) {
    $('gDoc').replaceChildren(h('p', { class: 'gNone', text: 'No written guide for this one yet.' }));
    return;
  }
  const { html, toc } = renderMarkdown(g.doc_md, baseOf(g.doc),
    { link: linker(g.doc, g.links) });
  const doc = $('gDoc');
  doc.innerHTML = html;                     // renderMarkdown escapes every source char
  const first = doc.querySelector('h1');
  if (first && first === doc.firstElementChild) first.remove();   // = the page title
  $('gToc').replaceChildren(h('div', { class: 'gTocH', text: 'On this page' }),
    ...toc.filter(t => t.level === 2).map(t =>
      h('a', { href: '#' + t.id, text: t.text })));
  if (!toc.some(t => t.level === 2)) $('gToc').hidden = true;
}

// ---- the finished piece in 3D ---------------------------------------------------
// The 3D library loads only when the 3D view is wanted: at once in the app,
// on "Open in 3D" on the website (lightStage below) - 1.3 MB of code and the
// print files are not fetched just to read a guide.
let THREE, OrbitControls, STLLoader, raycaster;
let scene, camera, renderer, controls, meshes = [], hotKey = null;
// the piece a click chose to show (the website): it stays lit after a hover
let chosen = null;
// the website's "open the 3D view" (lightStage): it loads on the first ask
let open3d = null;

function highlight(key, fromScene) {
  hotKey = key;
  const lit = key || chosen;
  for (const m of meshes) {
    const on = lit && m.userData.key === lit;
    m.material.emissive.set(on ? 0x2a2a2a : 0x000000);
    m.material.opacity = lit && !on ? 0.35 : 1;
    m.material.transparent = !!(lit && !on);
  }
  for (const li of document.querySelectorAll('.gPiece'))
    li.classList.toggle('hot', !!lit && li.dataset.key === lit);
  const tag = $('gTag');
  const m = meshes.find(x => x.userData.key === lit);
  tag.textContent = m ? m.userData.label : '';
  tag.classList.toggle('on', !!m);
  draw();                           // the tint changed: one frame
  if (fromScene && key) {
    const li = document.querySelector(`.gPiece[data-key="${CSS.escape(key)}"]`);
    if (li) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

async function initScene(g) {
  THREE = await import('three');
  ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
  ({ STLLoader } = await import('three/addons/loaders/STLLoader.js'));
  raycaster = new THREE.Raycaster();
  const canvas = $('gCanvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));   // a phone draws half the pixels of 2x
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 4 / 3, 1, 20000);   // the pictures' lens (modellook)
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // the slow turn starts on the visitor's first sign of life (a move, a
  // scroll, a touch, a key), not on its own: 3D drawn for 12 s at load kept
  // a phone busy and cost the page its speed score (PageSpeed, 2026-11-27)
  controls.autoRotate = false;
  controls.autoRotateSpeed = 0.6;
  controls.addEventListener('start', () => { controls.autoRotate = false; $('gHint').classList.add('off'); });

  // the piece's picture stands in while its print files download (the
  // watering jug's are 9 MB): the stage is never an empty box
  const poster = new Image();
  poster.className = 'gPoster'; poster.alt = ''; poster.decoding = 'async';
  if (!$('gStage').classList.contains('light')) {   // the website's stage shows it already
    poster.src = 'data/pic/' + slugOf(project) + '.webp';
    $('gStage').prepend(poster);
  }

  const loader = new STLLoader();
  const cache = new Map();
  await Promise.all([...new Set(g.overview.items.map(i => i.file))].map(async f => {
    cache.set(f, loader.parse(await stlBytes(f)));
  }).map(p => p.catch(() => null)));
  for (const it of g.overview.items) {
    const geo = cache.get(it.file);
    if (!geo) continue;
    const m = new THREE.Mesh(geo, material(THREE, DEFAULT_LOOK, Math.max(0, keyOrder.indexOf(it.key))));
    m.applyMatrix4(new THREE.Matrix4().set(...it.matrix));
    m.castShadow = true; m.receiveShadow = true;
    m.userData = { key: it.key, label: it.label };
    scene.add(m);
    meshes.push(m);
  }
  const box = new THREE.Box3();
  for (const m of meshes) box.expandByObject(m);
  if (box.isEmpty()) { $('gStage').hidden = true; return; }
  // the same studio, shadow and framing as the piece's picture
  dress(THREE, renderer, scene, box, DEFAULT_LOOK);
  controls.target.copy(frameCamera(THREE, camera, box, canvas.clientWidth / canvas.clientHeight || 4 / 3));
  controls.update();

  let sized = '';                                // the canvas size the view is drawn at
  const size = () => {
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    if (w + 'x' + hh === sized) return false;
    sized = w + 'x' + hh;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    camera.updateProjectionMatrix();
    return true;
  };
  size();

  canvas.addEventListener('pointermove', e => {
    const rect = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
    const hit = raycaster.intersectObjects(meshes, false)[0];
    const k = hit ? hit.object.userData.key : null;
    if (k !== hotKey) highlight(k, true);
    canvas.style.cursor = k ? 'pointer' : '';
  });
  canvas.addEventListener('pointerleave', () => highlight(null, false));
  canvas.addEventListener('click', () => {
    const p = hotKey && window.__guidePieces.find(x => x.key === hotKey);
    if (!p) return;
    if (STATIC) showPiece(p.key);                // the website: that piece, here
    else location.href = workshopUrl(p);         // the app: the piece in the workshop
  });
  // Drawn on demand (perf, 2026-10-19): the page drew every frame for as
  // long as it was open - 360 draw calls a second on an idle guide. Now a
  // frame is drawn when something changed (a drag, the damping settling, a
  // hover, a resize) and while the piece turns: one slow turn to show
  // itself (SPIN_MS), only while the view is on screen, then it holds still.
  // A glide (after a drag, or after the turn) also ends by the clock
  // (GLIDE_MS): damping alone eases out over ~120 frames - 2 s at 60 a
  // second, a minute where frames are slow - and the last of it, too small
  // to see, is applied at once.
  const SPIN_MS = 12000, GLIDE_MS = 1200;
  let raf = 0, needs = true, onScreen = true;
  let spinEnd = 0;                               // by the clock, whatever the frame rate
  let glideEnd = 0, held = false;
  controls.addEventListener('start', () => { held = true; glideEnd = 0; });
  controls.addEventListener('end', () => { held = false; glideEnd = performance.now() + GLIDE_MS; });
  if (!still) {
    const wake = () => {
      ['pointermove', 'scroll', 'touchstart', 'keydown'].forEach(t => removeEventListener(t, wake));
      if (spinEnd || controls.autoRotate === null) return;
      spinEnd = performance.now() + SPIN_MS;
      controls.autoRotate = true;
      draw();
    };
    ['pointermove', 'scroll', 'touchstart', 'keydown'].forEach(t => addEventListener(t, wake, { passive: true }));
  }
  const frame = () => {
    raf = 0;
    const now = performance.now();
    if (controls.autoRotate && (now > spinEnd || !onScreen)) {
      controls.autoRotate = false;
      glideEnd = now + GLIDE_MS;
    }
    if (glideEnd && !held && now > glideEnd) {
      glideEnd = 0;
      controls.enableDamping = false;            // what is left of the glide, at once
      controls.update();
      controls.enableDamping = true;
      needs = true;
    }
    const moved = controls.update();
    if (needs || moved || controls.autoRotate) {
      renderer.render(scene, camera);
      needs = false;
      if (poster.isConnected) poster.remove();
    }
    // ONE frame queued at a time: update() fires 'change' (-> draw) while
    // the camera moves, and two queued frames would double every frame
    if ((moved || controls.autoRotate) && !raf) raf = requestAnimationFrame(frame);
  };
  draw = () => { needs = true; if (!raf) raf = requestAnimationFrame(frame); };
  controls.addEventListener('change', draw);
  // a redraw only for a real change: each observer also reports once when
  // it starts, and those reports were two more frames at load (seconds of
  // work where frames are slow)
  new ResizeObserver(() => { if (size()) draw(); }).observe(canvas);
  new IntersectionObserver(es => {
    const was = onScreen;
    onScreen = es.some(e => e.isIntersecting);
    if (onScreen && !was) draw();
  }).observe(canvas);
  canvas.dataset.draws = '0';           // a mirror for tests: frames drawn so far
  const render0 = renderer.render.bind(renderer);
  renderer.render = (s, c) => { render0(s, c); canvas.dataset.draws = String(+canvas.dataset.draws + 1); };
  draw();
}

// The page's description (search results, link previews): the project's own
// first sentence once it is known; the HTML carries a plain one until then.
function describe(blurb) {
  const meta = document.querySelector('meta[name="description"]');
  const first = String(blurb || '').trim().split(/(?<=\.)\s/)[0].slice(0, 160);
  if (meta && first) meta.setAttribute('content', first);
}

// a redraw request (a hover tint, a resize); set once the scene exists
let draw = () => {};

// A print file's bytes for the 3D view. On the website each one also sits
// gzipped beside itself (src/export_site.py): GitHub Pages sends an STL as
// it is, and the browser unpacks the .gz in a third of the download.
async function stlBytes(f) {
  if (STATIC && window.DecompressionStream) {
    const res = await fetch('../stl/' + f + '.gz');
    if (res.ok) return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const res = await fetch('../stl/' + f);
  if (!res.ok) throw new Error(f + ': ' + res.status);
  return res.arrayBuffer();
}

// The website's guide opens on the piece's picture - made at build time in the
// same look as the 3D view (src/model_pictures.py), so opening the 3D changes
// nothing but that it turns - and a click on it (or "Open in 3D", or a piece's
// card) loads the real view: its code and print files are not fetched just to
// read a guide.
async function lightStage(g) {
  const st = $('gStage');
  st.classList.add('light');
  const shot = h('img', { class: 'gShot', alt: '', decoding: 'async',
                          src: 'data/pic/' + slugOf(project) + '.webp' });
  st.prepend(shot);
  const open = h('button', { class: 'gOpen3d', type: 'button', text: 'Open in 3D' });
  st.append(open);
  $('gHint').textContent = '';
  let opening = null;
  open3d = () => opening || (opening = (async () => {
    open.disabled = true;
    open.textContent = 'Opening 3D…';
    try {
      await initScene(g);
      shot.remove();
      open.remove();
      st.classList.remove('light');
      $('gHint').textContent = 'drag to turn · click a piece';
    } catch (e) {
      console.warn('guide 3D:', e);
      open.disabled = false;
      open.textContent = 'Open in 3D';
      opening = null;
      throw e;
    }
  })());
  open.onclick = () => open3d().catch(() => {});
  st.addEventListener('click', e => {
    if (st.classList.contains('light') && e.target !== open) open3d().catch(() => {});
  });
}

// The website: show one piece in the 3D view at the top - open it if it is
// not open yet, frame that piece, light it, and bring the view on screen.
async function showPiece(key) {
  if (open3d) {
    try { await open3d(); } catch (e) { return; }
  }
  if (!meshes.length) return;
  chosen = key;
  const box = new THREE.Box3();
  for (const m of meshes) if (m.userData.key === key) box.expandByObject(m);
  if (!box.isEmpty()) {
    controls.autoRotate = null;                  // a chosen piece holds still: no slow turn after
    controls.target.copy(frameCamera(THREE, camera, box, camera.aspect));
    controls.update();
  }
  highlight(null, false);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('gStage').scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
}

async function main() {
  if (!project) { $('gTitle').textContent = 'No project chosen'; return; }
  let g;
  try {
    g = await getJSON('data/guide/' + slugOf(project) + '.json');
    if (!g.ok) throw new Error(g.error || 'no guide');
  } catch (e) {
    $('gTitle').textContent = 'Could not load this guide';
    $('gBlurb').textContent = e.message;
    $('gMain').removeAttribute('aria-busy');
    return;
  }
  if (g.project) project = g.project;   // an old name (meta.was) opens its new home
  describe(g.blurb);
  CUR = g.currency || '';
  STATIC = !!g.static;
  pageRail(STATIC);
  window.__guidePieces = g.pieces;
  renderPieces(g);              // assigns the colours the 3D view uses
  renderIntro(g);
  renderHardware(g);
  renderRefs(g);
  renderSettings(g);
  renderDoc(g);
  if (g.brief_md) {
    const { html } = renderMarkdown(g.brief_md, baseOf(g.brief));
    $('gBrief').innerHTML = html;           // renderMarkdown escapes every source char
    const h1 = $('gBrief').querySelector('h1');
    if (h1) h1.remove();
    $('brief').hidden = false;
    if (location.hash === '#brief') $('brief').scrollIntoView();
  }
  $('gMain').removeAttribute('aria-busy');
  keepTogether(document.body);
  document.body.classList.add('loaded');
  if (STATIC) lightStage(g);
  else initScene(g).catch(e => { console.warn('guide 3D:', e); $('gStage').hidden = true; });
}

main();
