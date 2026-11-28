import { renderMarkdown } from './markdown.js';
import './toolpath.js';                     // window.Toolpath: the light preview's drawing
import { fmtTime, money as moneyOf } from './making.js';
import { baseOf, getJSON, linker, pageRail, slugOf } from './links.js';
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
// one colour a piece in the 3D view and its list (the brand's cobalt first)
const PALETTE = ['#7D8CFF', '#2EC8B6', '#F2B24A', '#B48CF2', '#F06565',
                 '#46D08F', '#7FE0FF', '#A3AFFF', '#F08FB0', '#9FD36B'];
// the stage's own tokens (styles.css :root: the 3D view stays dark on a light page)
const tok = (n, d) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;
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
    h('span', { class: 'gBadge ' + (g.proof === 'printed' ? 'ok' : 'muted'),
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
const colorOf = new Map();                // design key -> palette colour
function renderPieces(g) {
  let ci = 0;
  for (const p of g.pieces) if (!p.test) colorOf.set(p.key, PALETTE[ci++ % PALETTE.length]);
  const real = g.pieces.filter(p => !p.test);
  const shared = new Set(mainLines(real));
  $('gPiecesSub').textContent = g.overview.kind === 'lineup'
    ? 'Each option is a complete design — print the one you like.'
    : `Print ${g.pieces.some(p => p.test) ? 'the test piece first, then ' : ''}` +
      `${real.length === 1 ? 'the piece' : 'every piece'}` +
      (g.overview.kind === 'assembly' ? ' — they assemble into the finished piece above.' : '.');
  $('gPieces').replaceChildren(...g.pieces.map((p, i) => {
    const img = h('img', { alt: '', loading: 'lazy',
      src: 'data/thumb/file/' + encodeURIComponent(p.print.replace(/\.stl$/, '')) + '.png' });
    img.onerror = () => { img.remove(); };
    const stat = (k, v) => h('span', { class: 'gPs' }, h('b', { text: v }), ' ' + k);
    const li = h('li', { class: 'gPiece' + (p.test ? ' test' : ''), 'data-key': p.key },
      h('a', { class: 'gPieceLink', href: workshopUrl(p),
               title: STATIC ? 'Download this print file' : 'Open this piece in the workshop' },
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
            p.copies > 1 ? h('span', { class: 'gCopies', text: `× ${p.copies}` }) : null))),
      // the website: the files themselves, said in words (the card downloads the STL)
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

function highlight(key, fromScene) {
  hotKey = key;
  for (const m of meshes) {
    const on = key && m.userData.key === key;
    m.material.emissive.set(on ? 0x2a2a2a : 0x000000);
    m.material.opacity = key && !on ? 0.35 : 1;
    m.material.transparent = !!(key && !on);
  }
  for (const li of document.querySelectorAll('.gPiece'))
    li.classList.toggle('hot', !!key && li.dataset.key === key);
  const tag = $('gTag');
  const m = meshes.find(x => x.userData.key === key);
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
  camera = new THREE.PerspectiveCamera(32, 1, 1, 20000);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x20242c, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(1, -1.4, 1.8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb8ff, 0.6);
  rim.position.set(-1.5, 1.2, 0.6);
  scene.add(rim);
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
  if (!$('gStage').classList.contains('light')) {   // the light preview stands in itself
    poster.src = 'data/thumb/' + slugOf(project) + '.png';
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
    const mat = new THREE.MeshStandardMaterial({
      color: colorOf.get(it.key) || tok('--model', '#92A9CC'), roughness: 0.5, metalness: 0.05,
      side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat);
    m.applyMatrix4(new THREE.Matrix4().set(...it.matrix));
    m.userData = { key: it.key, label: it.label };
    scene.add(m);
    meshes.push(m);
  }
  const box = new THREE.Box3();
  for (const m of meshes) box.expandByObject(m);
  if (box.isEmpty()) { $('gStage').hidden = true; return; }
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const r = Math.max(s.x, s.y, s.z);
  // a soft floor disc under the piece
  const floor = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9, 64),
    new THREE.MeshBasicMaterial({ color: tok('--stage-bg', '#0B0D17'), transparent: true, opacity: 0.6 }));
  floor.position.set(c.x, c.y, box.min.z - 0.5);
  scene.add(floor);
  controls.target.copy(c);
  // wall pieces (thin in depth) face you; everything else in a 3/4 view
  const flat = s.y < 0.15 * Math.max(s.x, s.z);
  camera.position.set(c.x + r * (flat ? 0.35 : 1.0), c.y - r * (flat ? 2.1 : 1.45),
                      c.z + r * (flat ? 0.25 : 0.85));
  camera.up.set(0, 0, 1);
  camera.near = r / 100; camera.far = r * 40;
  controls.update();

  const size = () => {
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(canvas);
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
    if (p) location.href = workshopUrl(p);
  });
  // Drawn on demand (perf, 2026-10-19): the page drew every frame for as
  // long as it was open - 360 draw calls a second on an idle guide. Now a
  // frame is drawn when something changed (a drag, the damping settling, a
  // hover, a resize) and while the piece turns: one slow turn to show
  // itself (SPIN_MS), only while the view is on screen, then it holds still.
  const SPIN_MS = 12000;
  let raf = 0, needs = true, onScreen = true;
  let spinEnd = 0;                               // by the clock, whatever the frame rate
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
    if (controls.autoRotate && (performance.now() > spinEnd || !onScreen)) controls.autoRotate = false;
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
  new ResizeObserver(draw).observe(canvas);
  new IntersectionObserver(es => {
    onScreen = es.some(e => e.isIntersecting);
    if (onScreen) draw();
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

// The website's guide opens on a light preview: the piece drawn as its print
// layers (data/layers/<slug>.json, a few dozen KB cut from the same overview
// as its picture), still until the visitor's first sign of life, then it
// prints itself once and holds still. "Open in 3D" loads the real view.
async function lightStage(g) {
  const st = $('gStage');
  st.classList.add('light');
  const sketch = h('canvas', { class: 'gSketch', 'aria-hidden': 'true' });
  st.prepend(sketch);
  const open = h('button', { class: 'gOpen3d', type: 'button', text: 'Open in 3D' });
  st.append(open);
  $('gHint').textContent = 'drawn from its print files';
  const tp = new window.Toolpath(sketch, { tilt: 22, fit: .82, spin: .2, fps: 24 });
  open.onclick = async () => {
    open.disabled = true;
    open.textContent = 'Opening 3D…';
    try {
      await initScene(g);
      tp.turning = false;
      sketch.remove();
      open.remove();
      st.classList.remove('light');
      $('gHint').textContent = 'drag to turn · hover a piece';
    } catch (e) {
      console.warn('guide 3D:', e);
      open.disabled = false;
      open.textContent = 'Open in 3D';
    }
  };
  try {
    tp.model = await window.Toolpath.load('data/layers/' + slugOf(project) + '.json');
  } catch (e) {
    return;                                 // the button still opens the real view
  }
  tp.progress = 1; tp.angle = -.55; tp.draw();
  if (window.Toolpath.reduce) return;
  const evs = ['pointermove', 'scroll', 'touchstart', 'keydown'];
  const wake = async () => {
    evs.forEach(t => removeEventListener(t, wake));
    if (!sketch.isConnected) return;
    tp.progress = 0; tp.turning = true;
    await tp.to('progress', 1, 2400, k => k);
    setTimeout(() => { tp.turning = false; }, 2500);
  };
  evs.forEach(t => addEventListener(t, wake, { passive: true }));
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
  document.body.classList.add('loaded');
  if (STATIC) lightStage(g);
  else initScene(g).catch(e => { console.warn('guide 3D:', e); $('gStage').hidden = true; });
}

main();
