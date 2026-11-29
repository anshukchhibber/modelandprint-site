// The model look: how a printed piece is shown, ONE way everywhere - the
// pictures made at build time (src/model_pictures.py drives this file in a
// headless browser), a guide's live 3D view (guide.js), the workshop's stage
// (viewer3d.js) and the concept board's cards (cardview.js) use the same
// material, light, studio reflections, soft ground shadow and framing, so a
// model looks the same wherever it is met. Only the stage around it differs:
// the website's paper (CSS, behind a transparent canvas) or the app's night
// studio (viewer3d.js). Its colours are settings - the --look-* values at the
// top of viewer/styles.css (Sanzo Wada's combination no. 344,
// docs/brand/website) - so tests/test_app_palette.py finds no colour here.

export const LOOKS = {
  // Lyons-blue parts on a warm paper sweep: the owner's pick of three
  // (paper studio, night stage, blue sweep), 2026-11-28
  paper: {
    label: 'Paper studio',
    rough: .5, metal: 0, clear: .25, clearRough: .55,
    shadow: .3, key: 2.0, fill: .55, envStrength: .9, exposure: 1.0,
  },
};
export const DEFAULT_LOOK = 'paper';
const TONES = 5;

// a setting's value, as the page's stylesheet has it
function setting(name) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (!v) throw new Error('the model look needs its settings (' + name + ' in viewer/styles.css)');
  return v;
}

// The look with its colours read from the settings (once a page).
export function lookOf(name) {
  const look = LOOKS[name] || LOOKS[DEFAULT_LOOK];
  if (!look.tones) {
    look.tones = Array.from({ length: TONES }, (_, i) => setting('--look-tone-' + (i + 1)));
    look.env = { wall: setting('--look-env-wall'), panel: setting('--look-env-panel') };
    look.keyColor = setting('--look-key');
    look.sky = setting('--look-sky');
    look.ground = setting('--look-ground');
    look.shade = setting('--look-shade');
  }
  return look;
}

// The renderer's side of the look: colour, tone mapping, soft shadows.
export function setRenderer(THREE, renderer, lookName) {
  const look = lookOf(lookName);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return look;
}

// A soft studio to reflect: a dim room with three bright panels (a key
// softbox, a fill and a top light), pre-filtered once into an environment.
export function studio(THREE, renderer, scene, lookName) {
  const look = lookOf(lookName);
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10),
    new THREE.MeshBasicMaterial({ color: look.env.wall, side: THREE.BackSide })));
  const panel = (w, h, pos, power) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(look.env.panel).multiplyScalar(power) }));
    m.position.set(...pos); m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel(3.2, 2.4, [-3.4, -2.6, 3.2], 3.2);   // key softbox, front left, high
  panel(2.4, 2.4, [3.6, -1.2, 1.4], 1.4);    // fill, right
  panel(4.5, 4.5, [0, 0, 4.9], 2.0);          // top light
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(room, .04).texture;
  pmrem.dispose();
  scene.environment = tex;
  scene.environmentIntensity = look.envStrength;
  return tex;
}

// The lights: a key from the front left, high, that casts the soft shadow,
// and a sky/ground fill. place(box) puts the key where it stands for those
// pieces (the stage calls it for every model it shows).
export function lights(THREE, scene, lookName) {
  const look = lookOf(lookName);
  const key = new THREE.DirectionalLight(look.keyColor, look.key);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6; key.shadow.blurSamples = 16;
  const fill = new THREE.HemisphereLight(look.sky, look.ground, look.fill);
  fill.position.set(0, 0, 1);
  scene.add(key, key.target, fill);
  const place = box => {
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y, s.z) || 1;
    key.position.set(c.x - r * 1.1, c.y - r * 1.5, c.z + r * 2.4);
    key.target.position.copy(c);
    key.target.updateMatrixWorld();
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -r * 1.2; sc.right = sc.top = r * 1.2; sc.near = r * .2; sc.far = r * 6;
    sc.updateProjectionMatrix();
    key.shadow.bias = -0.0004; key.shadow.normalBias = r * .004;
  };
  return { key, fill, place };
}

// The ground: a shadow catcher (transparent elsewhere: the stage shows
// through), plus a soft dark pool right under the pieces. shadow: how dark
// the shadow is on this stage (a dark stage needs more than paper).
export function floor(THREE, scene, lookName, shadow) {
  const look = lookOf(lookName);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.ShadowMaterial({ opacity: shadow == null ? look.shadow : shadow, transparent: true }));
  ground.receiveShadow = true;
  const blob = document.createElement('canvas');
  blob.width = blob.height = 128;
  const g = blob.getContext('2d'), grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  const ink = new THREE.Color(look.shade);
  const rgb = [ink.r, ink.g, ink.b].map(v => Math.round(v * 255)).join(',');
  grad.addColorStop(0, `rgba(${rgb},${look.shadow * .55})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blob), transparent: true, depthWrite: false }));
  ground.userData.lookFloor = pool.userData.lookFloor = true;
  scene.add(ground, pool);
  const place = box => {
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y, s.z) || 1;
    ground.scale.set(r * 8, r * 8, 1);
    ground.position.set(c.x, c.y, box.min.z - r * .002);
    pool.scale.set(s.x * 1.25 + r * .1, s.y * 1.25 + r * .1, 1);
    pool.position.set(c.x, c.y, box.min.z - r * .001);
  };
  return { ground, pool, place };
}

// The whole look around still pieces (a picture, a guide's 3D view):
// renderer, studio, lights and floor, placed for the pieces' bounds, on a
// transparent canvas (the page's own background shows through). The light
// and the pieces never move against each other there (only the camera
// turns): the shadow is worked out once, not every frame.
export function dress(THREE, renderer, scene, box, lookName) {
  const look = setRenderer(THREE, renderer, lookName);
  renderer.setClearColor(new THREE.Color(0, 0, 0), 0);
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  studio(THREE, renderer, scene, lookName);
  lights(THREE, scene, lookName).place(box);
  floor(THREE, scene, lookName).place(box);
  return look;
}

// The n-th piece's tone (the guide's list dots use it too).
export function tone(lookName, n) {
  const t = lookOf(lookName).tones;
  return t[((n % t.length) + t.length) % t.length];
}

// What every material of the look shares (the stage's painted variants -
// overhangs, colour bands - add their own colour to it).
export function surface(lookName) {
  const look = lookOf(lookName);
  return { roughness: look.rough, metalness: look.metal, clearcoat: look.clear,
           clearcoatRoughness: look.clearRough };
}

// The material of the n-th piece: one hue, a few tones, so parts read apart
// without changing the model's colour. extra: the stage's own options
// (clipping planes, ...).
export function material(THREE, lookName, n, extra) {
  return new THREE.MeshPhysicalMaterial({
    color: tone(lookName, n || 0), ...surface(lookName), side: THREE.DoubleSide, ...(extra || {}) });
}

// Where the camera stands: a 3/4 view from the front left, a little above;
// a thin wall piece faces you. Returns the target to orbit around.
export function frame(THREE, camera, box, aspect) {
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const r = Math.max(s.x, s.y, s.z);
  const flat = s.y < 0.15 * Math.max(s.x, s.z);
  const dir = new THREE.Vector3(flat ? 0.35 : 0.95, flat ? -2.1 : -1.45, flat ? 0.25 : 0.95).normalize();
  camera.up.set(0, 0, 1);
  camera.aspect = aspect || camera.aspect;
  // start where the bounding sphere fits, then fit what the camera really
  // sees: the box's corners on screen, centred, filling `fill` of the frame
  const rad = s.length() / 2, fov = camera.fov * Math.PI / 180;
  let dist = Math.max(rad / Math.sin(fov / 2), rad / Math.sin(Math.atan(Math.tan(fov / 2) * camera.aspect)));
  const target = c.clone(), fill = .84;
  camera.near = r / 100; camera.far = r * 40;
  const corners = [];
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y])
    for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z));
  const right = new THREE.Vector3(), up = new THREE.Vector3();
  for (let i = 0; i < 4; i++) {
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of corners) {
      const q = p.clone().project(camera);
      x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
    }
    // move sideways so the piece is centred, then nearer or farther to fill
    const half = Math.tan(fov / 2) * dist;
    right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
    target.addScaledVector(right, (x0 + x1) / 2 * half * camera.aspect)
          .addScaledVector(up, (y0 + y1) / 2 * half);
    dist *= Math.max((x1 - x0) / 2, (y1 - y0) / 2) / fill;
  }
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  return target;
}
