import * as THREE from 'three';
import './pixel-fonts.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Hero, EXPRESSIONS, GEAR_IDS, TWO_HANDED_MOVES, toonMat, blobShadow, loadHeroSprites } from './character.js';

// Hero sprite viewer: every animation, expression and direction of the pixel-art hero,
// standing in the same kind of 3D scene the game uses.
const app = document.getElementById('app');
const ui = document.getElementById('demo-ui');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
app.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7ec8f0);
scene.fog = new THREE.Fog(0x7ec8f0, 22, 46);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 3;
controls.maxDistance = 30;
controls.maxPolarAngle = Math.PI * 0.49;
const CAMS = {
  Close: [[2.4, 2.0, 5.6], [0.5, 1.0, 0]],
  'Battle cam': [[2.5, 8.6, 12.5], [1.0, -1.6, -3.6]],
  Front: [[6.5, 1.6, 0.6], [0, 1.0, 0]],
};
function setCam(name) {
  camera.position.set(...CAMS[name][0]);
  controls.target.set(...CAMS[name][1]);
}
setCam('Close');

scene.add(new THREE.HemisphereLight(0xffffff, 0x6a8a5a, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(3, 6, 5);
scene.add(sun);

// little island to stand on
const ground = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.4, 0.6, 40), toonMat(0x7bd36a));
ground.position.y = -0.3;
scene.add(ground);
const dirt = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 2.5, 2, 40), toonMat(0x9a6a45));
dirt.position.y = -1.6;
scene.add(dirt);

const hero = new Hero();
hero.root.rotation.y = Math.PI / 2; // facing the dummy, side-on to the camera
scene.add(hero.root);
window.hero = hero; // handy in the console
window.demoView = { camera, controls, scene };

// training dummy: it wobbles and flashes at the exact moment onImpact fires
const dummy = new THREE.Group();
dummy.position.set(1.9, 0, 0);
dummy.scale.setScalar(0.8);
const dummyMat = toonMat(0xd9b06a, { emissive: 0x000000 });
const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.0, 10), toonMat(0x8a5a34));
post.position.y = 0.5;
const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.5, 4, 12), dummyMat);
bag.position.y = 1.15;
const dummyTop = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), dummyMat);
dummyTop.position.y = 1.85;
dummy.add(post, bag, dummyTop, blobShadow(1.2));
scene.add(dummy);
let dummyHit = 0;
const target = new THREE.Vector3(0, 1.0, 1.9);

// --- UI ---------------------------------------------------------------------
const readout = document.getElementById('demo-readout');
const row = (id) => document.getElementById(id);
function button(parent, label, fn) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => fn(b);
  parent.appendChild(b);
  return b;
}
function radio(parent, names, initial, pick) {
  const all = {};
  for (const name of names) {
    all[name] = button(parent, name, () => {
      pick(name);
      for (const k in all) all[k].classList.toggle('on', k === name);
    });
  }
  all[initial].classList.add('on');
  return all;
}

const exprButtons = radio(row('expr'), Object.keys(EXPRESSIONS), 'neutral', (name) => hero.setExpression(name));
const DIRS = { auto: null, front: 'S', side: 'E', 'back 3/4': 'NE', back: 'N', 'back 3/4 (left)': 'NW', 'side (left)': 'W' };
radio(row('dirs'), Object.keys(DIRS), 'auto', (name) => { hero.dirOverride = DIRS[name]; });
const weaponButtons = radio(row('weapons'), ['sword', 'katana', 'axe', 'spear', 'bow', 'none'], 'sword', (name) => hero.setWeapon(name === 'none' ? null : name));

// gear: every piece toggles on its own
const GEAR_LABELS = { plate: 'Iron Skin', cloak: 'Sandstorm Cloak', furscarf: 'Thermal Scarf', pauldrons: 'Spiked Pauldrons' };
const worn = new Set();
for (const id of GEAR_IDS) {
  button(row('gear'), GEAR_LABELS[id] || id, (b) => {
    worn.has(id) ? worn.delete(id) : worn.add(id);
    b.classList.toggle('on', worn.has(id));
    hero.setGear([...worn]);
  });
}

function attack(kind) {
  const t0 = performance.now();
  const ok = hero.attack(kind, target, () => {
    dummyHit = 1;
    readout.textContent = `${kind}: impact after ${Math.round(performance.now() - t0)} ms`;
  });
  if (!ok) readout.textContent = `${kind}: busy`;
}

let moveMode = 0, turning = false, charging = -1;
const MOVE_LABELS = ['Walk / Run', 'Walking', 'Running'];
const actions = {
  Slash: ['q', () => attack('slash')],
  Thrust: ['w', () => attack('thrust')],
  Overhead: ['e', () => { if (charging < 0) charging = 0; }],
  Spin: ['r', () => attack('spin')],
  Guard: ['g', (b) => { const on = !b.classList.contains('on'); hero.guard(on); b.classList.toggle('on', on); }],
  Parry: ['f', () => hero.parry()],
  'Dodge L': ['a', () => hero.dodge(-1)],
  'Dodge R': ['d', () => hero.dodge(1)],
  Hurt: ['h', () => hero.hurt()],
  Celebrate: ['c', () => hero.celebrate()],
  'K.O.': ['k', () => { const t0 = performance.now(); hero.ko().then(() => { readout.textContent = `K.O.: down after ${Math.round(performance.now() - t0)} ms`; }); }],
  Reset: ['x', () => { hero.reset(); readout.textContent = ''; }],
  [MOVE_LABELS[0]]: ['m', (b) => { moveMode = (moveMode + 1) % 3; b.textContent = MOVE_LABELS[moveMode]; b.classList.toggle('on', moveMode > 0); }],
  Talk: ['', (b) => { hero.talking = !hero.talking; b.classList.toggle('on', hero.talking); }],
  Turn: ['t', (b) => { turning = !turning; b.classList.toggle('on', turning); }],
};
const keys = {};
for (const [label, [key, fn]] of Object.entries(actions)) {
  const b = button(row('actions'), label, fn);
  if (key) keys[key] = () => fn(b);
}
// the two-handed weapons' own moves: a button each (it picks the weapon too). Held moves (brace,
// draw, aim) stay until the next action; "Stop" lets go.
for (const kind of Object.keys(TWO_HANDED_MOVES)) {
  button(row('two'), kind.replace('_', ' '), () => {
    const id = kind.split('_')[0];
    if (hero.weaponId !== id) weaponButtons[id].click();
    attack(kind);
  });
}
button(row('two'), 'Stop', () => hero.stopAction());

addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (keys[k]) keys[k]();
  const names = Object.keys(EXPRESSIONS);
  if (k >= '1' && k <= String(names.length)) exprButtons[names[+k - 1]].click();
});

// --- right panel: current frame, view sliders, the sheet -----------------------
const panel = document.getElementById('view-panel');
document.getElementById('view-toggle').onclick = () => panel.classList.toggle('show');
const zoom = document.getElementById('frame-zoom');
const zctx = zoom.getContext('2d');
const frameName = document.getElementById('frame-name');
let speed = 1;
const sliders = {
  Size: [0.5, 2, 0.05, 1, (v) => { hero.spriteScale = v; }],
  'Lean to camera': [0, 1, 0.05, hero.tilt, (v) => { hero.tilt = v; }],
  Speed: [0.1, 1.5, 0.05, 1, (v) => { speed = v; }],
};
for (const [label, [min, max, step, value, set]] of Object.entries(sliders)) {
  const l = document.createElement('label');
  const v = document.createElement('span');
  v.className = 'v';
  const inp = Object.assign(document.createElement('input'), { type: 'range', min, max, step, value });
  inp.oninput = () => { set(+inp.value); v.textContent = (+inp.value).toFixed(2); };
  v.textContent = (+value).toFixed(2);
  l.append(label, v, inp);
  document.getElementById('sliders').appendChild(l);
}
radio(row('cams'), Object.keys(CAMS), 'Close', setCam);
loadHeroSprites().then((atlas) => { if (atlas) document.getElementById('sheet').src = atlas.img.src; });

// --- loop -------------------------------------------------------------------
function resize() {
  const w = app.clientWidth, h = app.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.7 ? 50 : 40;
  const desktop = matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1)').matches;
  // keep the hero clear of the button panel at the bottom (portrait only)
  const below = desktop ? 0 : Math.min(ui.offsetHeight, h * 0.6);
  camera.setViewOffset(w, h, 0, below * 0.45, w, h);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let shown = '';
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05) * speed;
  // overhead: wind up for 0.6 s, hold a moment at full charge, then cleave
  if (charging >= 0) {
    charging += dt;
    hero.setCharge(charging / 0.6);
    if (charging > 0.9) { charging = -1; attack('overhead'); }
  }
  if (turning) hero.root.rotation.y += dt * 1.2;
  hero.update(dt, moveMode === 1 ? 0.4 : moveMode === 2 ? 1 : 0);

  if (dummyHit > 0) dummyHit = Math.max(0, dummyHit - dt * 3.5);
  dummy.rotation.z = Math.sin(dummyHit * dummyHit * 9) * 0.22 * dummyHit;
  dummyMat.emissive.setScalar(Math.max(0, dummyHit - 0.7) * 2);

  controls.update();
  renderer.render(scene, camera);

  // mirror the composed frame into the panel
  const key = hero._drawn;
  if (key !== shown) {
    shown = key;
    zctx.clearRect(0, 0, 64, 56);
    zctx.drawImage(hero.canvas, 0, 0);
    frameName.textContent = `${hero.frameDir || hero.dir}_${hero.frame}`;
  }
});
