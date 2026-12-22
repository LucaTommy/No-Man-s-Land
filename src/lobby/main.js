import '@fontsource/barlow-condensed/300.css'; import '@fontsource/barlow-condensed/400.css'; import '@fontsource/barlow-condensed/500.css'; import '@fontsource/barlow-condensed/600.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { say } from '../lang.js';
import { Pace } from '../fit.js';
import { FILE, NAMES, PARTS, SHIPS, chosen } from '../hub.js';
import { face, mine, orders } from '../honours.js';
import { duty } from '../war/honour.js';
import { Input } from '../input.js';
import { Picture } from '../picture.js';
import { levelOf, rankOf, titleOf, total } from '../rank.js';
import { MAPS, choose } from '../hub.js';
import { inside, outfit, waiting } from '../crates.js';
import { finish } from '../mastery.js';
import { bands, paintOver, signs } from '../war/coat.js';
import { settings } from '../settings.js';
import { Heap, V, air, clamp, solid, unpack } from '../stage/kit.js';
import { Camp, HOME, PARADE, RANKS, STATIONS, ground } from './camp.js';
import { Muster, before } from '../net/muster.js';
import { legal } from '../net/room.js';
import { PAGES, STOPS, h } from './pages.js';
import { Crew } from './people.js';
import { chart, dossier, newsreel, papers, photos, pictures } from './pics.js';
import { Hush } from './sound.js';
import { clicks } from '../clicks.js';

// The lobby. One picture of a headquarters (camp.js); the eye moves to what you choose, and the page (pages.js) is laid exactly over it.

const $ = (s) => document.querySelector(s), body = document.body, STILL = matchMedia('(prefers-reduced-motion: reduce)'), RAD = Math.PI / 180, cv = $('#view');
const bar = (k) => $('#wait i').style.setProperty('--k', k);

// --- the bar at the bottom, the pages, going there and back -----------------------------------------------------------------------------------
let at = null, pages = {}, camp = null, crew = null, hot = null, hushed = null, gone = false; const links = new Map(), nav = $('#stops'), stage = $('#stage');
const app = {
  /** Alone you go at once. In a room the host takes everybody along, and a guest is shown the room. */
  deploy() { if (gone) return; if (room.at === 'out') app.leave(chosen()); else if (room.in && room.host) room.start(); else go('friends'); },
  room: null,
  leave(m, to = '') { if (gone) return; gone = true; hushed?.leave(); const o = $('#off'); o.style.backgroundImage = `url(load/${m.id}.jpg)`; body.classList.add('off'); setTimeout(() => { location.href = m.url + to; }, 950); },
  chose(m) { room.chose(m.id); where(); hushed?.play('lobby_map'); if (camp && camp.era !== m.era) era(m.era); }, go: (k) => go(k), show: (id, kind) => park(id, kind), lid: (on) => { if (camp) camp.opened = on; }, sound: (k) => hushed?.play(k), worn: () => where(), turn: (e) => { if (chosen().era !== e) app.chose((choose(MAPS.find((m) => m.era === e)), chosen())); }, settings: () => settings({ input: new Input(cv), picture, keys: [] }),
};
/** The room with your friends. Whatever changes in it is seen on the page, in the headquarters and on the button. */
const room = (app.room = new Muster({
  changed: () => { where(); if (at === 'friends') pages.friends.draw(); gather(); if (at === 'friends' && camp?.key && room.in !== lined) fly(); lined = room.in; },
  came: () => hushed?.play('lobby_phone_ring'), left: () => hushed?.play('ui_back'), map: (id) => { const m = MAPS.find((x) => x.id === id); if (m) { choose(m); if (camp && camp.era !== m.era) era(m.era); } },
  start: (o) => { const m = MAPS.find((x) => x.id === o.map); if (!m) return; try { sessionStorage.setItem('nml.next', JSON.stringify({ ...(o.host ? { host: { code: o.code, key: o.key } } : { guest: true }), name: o.name, cls: 'assault', ...(o.squad >= 0 ? { team: o.team, squad: o.squad } : {}), at: Date.now() })); } catch { /* private window: they are asked again */ } app.leave(m, o.host ? '' : `#${o.code}`); },
})); let lined = false;
function where() { const n = waiting() + (inside() ? 1 : 0), b = links.get('crates'), c = $('#crate'); if (b) { b.querySelector('small')?.remove(); if (n) b.append(h('small', String(n))); } c.hidden = !n; c.replaceChildren(h('b', n === 1 ? 'A crate is waiting for you' : `${n} crates are waiting for you`), h('span', 'Open it')); const m = room.host || !room.map ? chosen() : MAPS.find((x) => x.id === room.map) || chosen(), L2 = links.get('friends'); if (L2) { L2.querySelector('small')?.remove(); if (room.in) L2.append(h('small', String(room.people.length))); } $('#deploy b').textContent = room.at === 'out' ? 'Deploy' : room.host ? 'Start the battle' : 'Your room'; $('#deploy img').src = `maps/${m.id}.jpg`; $('#deploy span').textContent = `${m.name}, ${NAMES[m.era]}`; const L = levelOf(total()); $('#rank b').textContent = rankOf(L.level); $('#rank span').textContent = `Level ${L.level}`; $('#rank i').style.setProperty('--k', L.need ? L.have / L.need : 1); $('#chest').replaceChildren(...mine().filter((q) => q.n).sort((a, b) => b.grade - a.grade || b.n - a.n).slice(0, 6).map((q) => { const e = h('u'); e.style.cssText = face(q.id, q.grade); return e; })); $('#today').replaceChildren(h('b', 'Orders of the day'), ...orders().map((q) => duty(q))); }
for (const [k, t] of STOPS) { const b = h('button', null, h('span', t)); b.type = 'button'; b.onclick = () => go(at === k ? null : k); b.onpointerenter = () => hover(k); b.onpointerleave = () => hover(null); b.onfocus = () => { if (b.matches(':focus-visible')) hover(k); }; b.onblur = () => hover(null); links.set(k, b); nav.append(b); }
$('#deploy').onclick = () => app.deploy(); $('#back').onclick = () => go(null); $('#rank').onclick = $('#chest').onclick = () => go('records'); $('#today').onclick = () => go('board'); $('#crate').onclick = () => go('crates');
function hover(k) { hot = at ? null : k; for (const [id, b] of links) b.classList.toggle('hot', id === hot); }
function go(k, quiet) {
  if (k === at || gone) return; const was = at; at = k; hover(null); if (!quiet) hushed?.station(k); body.classList.toggle('in', !!k); for (const [id, b] of links) if (id === k) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); $('#back').hidden = $('#title').hidden = !k; $('#logo').hidden = !!k; body.dataset.at = k || '';
  if (was) { pages[was].box.hidden = true; if (was === 'guns') park(null); pages[was].close?.(); }
  if (k) { const p = pages[k] || (pages[k] = page(k)); $('#title').textContent = STOPS.find(([id]) => id === k)[1]; p.box.hidden = false; p.box.scrollTop = 0; p.open?.(); if (!STILL.matches) p.box.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: 1050 }); (p.first?.() || $('#back')).focus({ preventScroll: true }); } else links.get(was)?.focus({ preventScroll: true });
  camp?.key && fly(); try { history.replaceState(null, '', k ? `#${k}` : location.pathname + location.search); } catch { /* a page from a file */ }
}
function page(k) { const p = PAGES[k](app), box = h('section.page'); box.classList.add(`p-${k}`); box.setAttribute('aria-label', STOPS.find(([id]) => id === k)[1]); box.append(p.root); stage.append(box); return { ...p, box }; }
addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.repeat && !at && document.activeElement === body && camp?.key) { app.deploy(); return; }
  if (e.key === 'Escape') { if (at) { e.preventDefault(); go(null); } return; } const D = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!D || e.altKey || e.ctrlKey || e.metaKey || (e.target.matches?.('input') && D[0])) return;
  const all = [...document.querySelectorAll('button, a[href], input')].filter((b) => b.offsetParent && !b.closest('[hidden]')), a = document.activeElement; e.preventDefault(); if (at === 'news' && D[0] && !a?.closest?.('#bar')) { pages.news.turn(D[0]); return; } if (!all.includes(a)) { (all.find((b) => b.id === 'deploy') || all[0])?.focus(); return; }
  // The nearest button in that direction.
  const m = (b) => { const r = b.getBoundingClientRect(); return r; }, A = m(a); let best = null, least = 1e9; for (const b of all) { if (b === a) continue; const B = m(b), go = D[0] ? (D[0] > 0 ? B.left - A.right : A.left - B.right) : D[1] > 0 ? B.top - A.bottom : A.top - B.bottom, off = D[0] ? Math.max(0, B.top - A.bottom, A.top - B.bottom) + Math.abs(B.top + B.height / 2 - A.top - A.height / 2) * 0.2 : Math.max(0, B.left - A.right, A.left - B.right) + Math.abs(B.left - A.left) * 0.2; if (go < -6) continue; const d = go + off * 3; if (d < least) { least = d; best = b; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
});

// --- the picture -------------------------------------------------------------------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const picture = new Picture(renderer), pace = new Pace(0.6), cam = new THREE.PerspectiveCamera(36, 1, 0.1, 700); let W = 1, H = 1, was = 0;
const size = () => { W = innerWidth; H = innerHeight; const most = Math.min(devicePixelRatio, Math.sqrt((picture.level.pixels) / (W * H)), 2) * pace.value; renderer.setPixelRatio(most); renderer.setSize(W, H, false); was = pace.value; const half = Math.max(Math.tan(19.5 * RAD), 0.6 / (W / H)); cam.fov = (Math.atan(half) / RAD) * 2; cam.aspect = W / H; cam.updateProjectionMatrix(); if (camp?.key) aim(true); }; picture.changed = size; addEventListener('resize', size);

const view = { p: HOME.eye.clone(), q: new THREE.Quaternion() }, from = { p: V(), q: new THREE.Quaternion() }, to = { p: V(), q: new THREE.Quaternion() }, M = new THREE.Matrix4(), UP = V(0, 1, 0); let k = 1, dur = 1.15, sway = 1; const mouse = { x: 0, y: 0, a: 0, b: 0, in: false };
/** Where the eye has to be for a station: straight in front of its surface, so near that the page just fits on it. */
function target(id) {
  const S = id === 'friends' && room.in ? PARADE : STATIONS[id], tan = Math.tan((cam.fov / 2) * RAD); if (!id) { M.lookAt(HOME.eye, HOME.to, UP); return { p: HOME.eye.clone(), q: new THREE.Quaternion().setFromRotationMatrix(M) }; }
  if (S.s) { const r = pages[id].sheet.getBoundingClientRect(), n = S.s.n.clone().normalize(), right = V(0, 1, 0).cross(n).normalize(), up = n.clone().cross(right), narrow = W < 760, w = narrow ? W * 0.9 : r.width, hh = narrow ? H * 0.5 : r.height, s = Math.max((w * 1.0) / S.s.w, hh / S.s.h), d = H / (2 * tan * s), dx = narrow ? 0 : (r.left + r.width / 2 - W / 2) / s, dy = narrow ? 0 : (r.top + r.height / 2 - H / 2) / s; M.makeBasis(right, up, n); return { p: S.s.c.clone().addScaledVector(n, d).addScaledVector(right, -dx).addScaledVector(up, dy), q: new THREE.Quaternion().setFromRotationMatrix(M) }; }
  M.lookAt(S.eye, W < 760 ? S.to.clone().setY(S.to.y - S.eye.distanceTo(S.to) * tan * (id === 'guns' ? 0.52 : 0.1)) : S.to, UP); const q = new THREE.Quaternion().setFromRotationMatrix(M), d = S.eye.distanceTo(S.to), side = W < 760 || id === 'crates' ? 0 : id === 'guns' ? 0.02 : S === PARADE ? 0.52 : 0.3, right = V(1, 0, 0).applyQuaternion(q); return { p: S.eye.clone().addScaledVector(right, side * d * tan * cam.aspect), q };
}
function aim(now) { const t = target(at); to.p.copy(t.p); to.q.copy(t.q); if (now && k >= 1) { view.p.copy(to.p); view.q.copy(to.q); } }
function fly() { from.p.copy(view.p); from.q.copy(view.q); aim(); dur = STILL.matches ? 0.001 : 0.75 + Math.min(0.6, from.p.distanceTo(to.p) * 0.045); k = 0; }

// Pointing at things.
const ray = new THREE.Raycaster(), P2 = new THREE.Vector2(); let moved = false, over = null, down = null;
cv.addEventListener('pointermove', (e) => { mouse.a = (e.clientX / W) * 2 - 1; mouse.b = (e.clientY / H) * 2 - 1; moved = mouse.in = true; if (down && at === 'guns') { spin += (e.clientX - down) * 0.011; down = e.clientX; turning = 4; } }); cv.addEventListener('pointerleave', () => { mouse.in = false; if (over) { over = null; hover(null); } }); cv.addEventListener('pointerdown', (e) => { down = e.clientX || 1; if (at === 'guns') cv.setPointerCapture?.(e.pointerId); }); addEventListener('pointerup', () => { down = null; });
const under = () => { P2.set(mouse.a, -mouse.b); ray.setFromCamera(P2, cam); return ray.intersectObjects(camp.hits, false)[0]?.object.userData.id || null; }; cv.addEventListener('click', () => { if (!at && camp?.key && k >= 1) { const id = under(); if (id) go(id); } }); addEventListener('contextmenu', (e) => e.preventDefault());
const tag = $('#tag'), tp = V(); function point(dt) {
  if (moved && !at && k >= 1) { moved = false; const id = mouse.in ? under() : null; if (id !== over) { over = id; hover(id); } cv.style.cursor = id ? 'pointer' : ''; } else if (at) { over = null; cv.style.cursor = at === 'guns' ? 'grab' : ''; }
  for (const id in camp.hi) { const v = camp.hi[id]; v.value += ((id === hot ? 0.5 : id === at && id === 'set' ? 0.3 : id === at && id === 'friends' ? 0.55 : 0) - v.value) * Math.min(1, dt * 10); } if (hot && !at) { tp.copy(STATIONS[hot].tip).project(cam); tag.textContent = STOPS.find(([id]) => id === hot)[1]; tag.style.transform = `translate(${clamp((tp.x * 0.5 + 0.5) * W, 90, W - 90)}px, ${clamp((0.5 - tp.y * 0.5) * H, 90, H - 190)}px) translate(-50%, -100%)`; tag.classList.add('on'); } else tag.classList.remove('on');
  for (const id in camp.plates) { const m = camp.plates[id].material, w = at === id && W >= 760 ? 0 : 1; m.transparent = true; m.opacity += (w - m.opacity) * Math.min(1, dt * (w ? 5 : 3.4)); camp.plates[id].visible = m.opacity > 0.01; }
}

// --- the vehicle on the planks --------------------------------------------------------------------------------------------------------------------------
const loader = new GLTFLoader(), files = {}, ready = new Map(); let want = null, spin = 0, turning = 0, matV = null;
async function park(id, kind) {
  want = id; if (!camp?.key) return; if (!id) { camp.park(null); return; } const spec = PARTS[id] || SHIPS[id]; $('#stage').dataset.busy = ''; if (!spec) { camp.park(null); return; }
  const wears = outfit(chosen().era), old = `${id} ${JSON.stringify(wears)}`; let g = ready.get(old); if (!g) { try { const f = await (files[spec[0]] ||= loader.loadAsync(`models/${FILE[spec[0]] || spec[0]}.glb`)); g = build(id, spec, f, kind); ready.set(old, g); if (ready.size > 24) ready.delete(ready.keys().next().value); } catch { delete files[spec[0]]; if (want === id) camp.park(null); return; } } if (want !== id) return; spin = 2.62; camp.park(g); warm = 6;
}
/** What you wear from the crates, on the vehicle you look at. */
function colours(all, kind, sea, id, barrel) {
  const W = outfit(chosen().era), air = /[PJH]/.test(kind), it = finish(W, id, W[kind === 'B' ? 'ship' : air ? 'plane' : 'tank']), b = new THREE.Box3().setFromObject(all), s = b.getSize(V()), long = Math.max(0.5, (sea ? s.x : s.z) / 2); let big = null; if (kind === 'S') return;
  all.traverse((o) => { if (!o.isMesh) return; if (!big || o.geometry.attributes.position.count > big.geometry.attributes.position.count) big = o; if (it?.look) { const C = o.geometry.attributes.color; let l = 0, n = 0; if (C) for (let i = 0; i < C.count; i += 5) { const r = C.getX(i), g = C.getY(i), q = C.getZ(i), m = Math.max(r, g, q); if (m > 0.05 && m < 0.65) { l += r * 0.3 + g * 0.59 + q * 0.11; n++; } } paintOver(o.material, it, n ? l / n : sea ? 0.3 : 0.1, long, sea); } });
  if (W.sign && big && kind !== 'B') { const o = big, g = o.matrix.clone(); if (g.equals(new THREE.Matrix4())) signs(o, W.sign.look.t, { air }); }
  if (it?.rings && big && kind !== 'B') { if (barrel) all.add(bands(barrel, it.rings)); else if (big.matrix.equals(new THREE.Matrix4())) signs(big, `|${it.rings}`, { air, back: 1 }); }
}
function build(id, spec, f, kind) {
  const g = new THREE.Group(); if (spec[0].startsWith('ships/')) g.add((spec[1] ? f.scene.getObjectByName(spec[1]) : f.scene).clone()); else for (const o of f.scene.children) if (o.name.startsWith(`${spec[1]}_`) && !/Link|Rocket|Chute/.test(o.name) && (!spec[2] || /Hull$/.test(o.name))) g.add(o.clone());
  // All that has a plain colour becomes one mesh; what has a picture on it stays as it is. The barrel is measured before that, for its rings.
  g.updateMatrixWorld(true); const tube = [], end = V(); if (kind === 'T') g.traverse((o) => { if (!o.isMesh || !(/_Gun(_|$)/.test(o.name) || /_Gun$/.test(o.parent.name))) return; const A = o.geometry.attributes.position; for (let i = 0; i < A.count; i++) tube.push(...end.fromBufferAttribute(A, i).applyMatrix4(o.matrixWorld)); }); const barrel = tube.length ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(tube, 3)) : null; const heap = new Heap({}), keep = []; g.traverse((o) => { if (!o.isMesh) return; const m = o.material, G = o.geometry; if (m.map || G.attributes.color || (m.transparent && m.opacity < 1)) { keep.push(o); return; } const P = new Float32Array(G.attributes.position.count * 3); for (let i = 0; i < P.length / 3; i++) for (let c = 0; c < 3; c++) P[i * 3 + c] = G.attributes.position.getComponent(i, c); heap.list.push({ p: { P, I: G.index ? G.index.array : Uint32Array.from({ length: P.length / 3 }, (_, i) => i) }, m: o.matrixWorld.clone(), tint: m.color.toArray(), base: -99, dark: 0 }); });
  const all = new THREE.Group(); for (const o of keep) { const m = o.material, n = new THREE.Mesh(o.geometry, air(new THREE.MeshLambertMaterial({ color: m.color, map: m.map, vertexColors: !!o.geometry.attributes.color, flatShading: !m.map, side: THREE.DoubleSide, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest }), camp.hi.guns)); n.applyMatrix4(o.matrixWorld); n.castShadow = n.receiveShadow = true; all.add(n); } if (heap.list.length) { const n = heap.mesh(solid({}, camp.hi.guns)); n.matrixAutoUpdate = true; all.add(n); } g.clear(); g.add(all); colours(all, kind, spec[0].startsWith('ships/'), id, barrel);
  const b = new THREE.Box3().setFromObject(g), s = b.getSize(V()), c = b.getCenter(V()), big = kind === 'B', most = big ? 7.2 : /[PJH]/.test(kind) ? 7.4 : 6.6, r = Math.min(1, most / Math.max(s.x, s.z)), p = new THREE.Group(); g.position.set(-c.x, -b.min.y, -c.z); p.add(g); p.scale.setScalar(r); const out = new THREE.Group(); out.add(p); if (big) { p.position.y = 0.62; const w = air(new THREE.MeshLambertMaterial({ color: '#4d3828', flatShading: true })); for (const z of [-0.3, 0, 0.3]) { const t = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.7, s.x * r * 0.8), 0.62, 0.22), w); t.position.set(0, 0.31, z * s.z * r); t.castShadow = true; out.add(t); } } return out;
}

// --- people ------------------------------------------------------------------------------------------------------------------------------------------------
const men = {}; async function crowd(e) {
  const f = await (men[e] ||= loader.loadAsync(`models/soldiers${e === 'modern' ? '_modern' : ''}.glb`)); crew?.clear(); crew = new Crew(f); crew.floor = ground; const g = (x, z, up = 0) => V(x, ground(x, z) + up, z), R = camp.root, add = (kind, x, z, yaw, pose, o) => crew.add(R, kind, g(x, z, o?.up || 0), yaw, pose, o), T = STATIONS.map.s.c;
  add(0, T.x - 1.95, T.z + 0.15, 1.5, 'lean', { look: 0.2 }).busy = 0; add(1, T.x + 0.55, T.z - 1.15, -0.45, 'folded'); add(1, T.x + 1.72, T.z - 0.62, -1.0, 'belt');
  add(1, -3.75, -5.42, Math.PI - 0.1, 'sit', { up: -0.05 }); add(0, -2.85, -5.5, Math.PI - 0.16, 'sit', { up: -0.05 }); add(1, -1.6, -6.05, Math.PI + 0.12, 'sit', { up: -0.05 }); add(0, -4.95, -6.9, Math.PI - 0.35, 'folded'); add(0, -5.25, -4.75, 1.7, 'warm', { up: -0.03 }); add(1, -4.7, -6.05, 0.3, 'belt');
  const fix = add(0, 0.95, -9.0, 1.45, 'fix'), boss = add(1, 5.6, -8.3, -2.2, 'folded'); fix.busy = 5; crew.near = [fix.g, boss.g]; add(1, 0.6, -14.45, Math.PI + 0.15, 'glass', { look: 0.5 }); add(0, 2.3, -14.6, Math.PI - 0.3, 'guard'); add(0, -9.6, -13.6, Math.PI + 0.2, 'glass'); add(1, -7.5, -14.1, -2.2, 'point');
  add(0, 0, 0, 0, 'stand', { walk: [[-0.75, -2], [-0.1, -7.5], [0.0, -13], [-0.5, -13], [-0.4, -7.5], [-1.1, -2]] }).d = 8; add(1, 0, 0, 0, 'stand', { walk: [[-7.2, -9.8], [6, -13.4], [9.4, -11.7], [6, -13.9], [-7, -10.8]] }).d = 4;
}

// --- your room: everybody in it stands here, in the uniform of the side they chose, with their name above them -----------------------------------
const line = [], names = $('#names'), np = V();
function gather() {
  if (!crew || !camp?.key) return; const P = room.in ? room.people : []; crew.men.filter((m) => m.walk).slice(0, 1).forEach((m) => { m.g.visible = !P.length; });
  for (let i = 0; i < Math.max(P.length, line.length); i++) { const p = P[i], old = line[i], id = p && `${p.team}`; if (old && (old.id !== id || old.crew !== crew)) { if (old.crew === crew) crew.remove(old.man); old.man = null; } if (!p) { old.tag.remove(); continue; } const o = (line[i] = old || { tag: h('div', null, h('small'), h('b'), h('span')) }); if (!o.man) { const [x, z] = RANKS[i]; o.man = crew.add(camp.root, crew.side(p.team), V(x, ground(x, z), z), 0.06 * (i % 3 - 1), ['belt', 'folded', 'guard', 'stand'][i % 4], { look: 0.25 }); o.id = id; o.crew = crew; } if (!o.tag.isConnected) { o.tag.translate = false; names.append(o.tag); } o.tag.firstChild.textContent = p.level ? say(titleOf(p.level)) : ''; o.tag.children[1].textContent = p.name; o.tag.lastChild.textContent = p.ready ? '✓' : ''; o.tag.classList.toggle('me', !!p.me); }
  line.length = P.length; warm = 8;
}
function tags() { const on = line.length && !gone && (!at || at === 'friends'); names.hidden = !on; if (!on) return; for (let i = 0; i < line.length; i++) { const o = line[i]; np.copy(o.man.g.position); np.y += i < 3 ? 1.95 : i < 7 ? 2.3 : 2.65; np.project(cam); o.tag.style.transform = `translate(${(np.x * 0.5 + 0.5) * W}px, ${(0.5 - np.y * 0.5) * H}px) translate(-50%, -100%)`; o.tag.style.opacity = np.z < 1 ? 1 : 0; } }

// --- another era ----------------------------------------------------------------------------------------------------------------------------------------------
let pics = null, busy = null; async function era(e) { if (busy) { busy = e; return; } busy = e; const o = $('#blink'); if (!STILL.matches) { o.classList.add('on'); await new Promise((r) => setTimeout(r, 260)); } do { e = busy; camp.build(e, pics); await crowd(e).catch(() => null); hushed?.place(e); } while (busy !== e); busy = null; warm = 8; gather(); if (want) park(want); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); o.classList.remove('on'); }

let last = 0, warm = 10, T = 0; function loop(now) {
  requestAnimationFrame(loop); if (document.hidden || !picture.due(now)) return; const real = (now - last) / 1000 || 0, dt = Math.min(0.1, real); last = now; T += STILL.matches ? 0 : dt; if (real < 0.5) pace.note(real, picture.step); if (Math.abs(pace.value - was) > 0.001) size(); step(dt); renderer.render(camp.scene, cam);
}
function step(dt) {
  if (k < 1) { k = Math.min(1, k + dt / dur); const e = k * k * k * (k * (k * 6 - 15) + 10); view.p.lerpVectors(from.p, to.p, e); view.p.y += Math.sin(e * Math.PI) * Math.min(0.35, from.p.distanceTo(to.p) * 0.03); view.q.slerpQuaternions(from.q, to.q, e); }
  const calm = at ? 0 : 1; sway += (calm - sway) * Math.min(1, dt * 3); mouse.x += (mouse.a - mouse.x) * Math.min(1, dt * 2.2); mouse.y += (mouse.b - mouse.y) * Math.min(1, dt * 2.2); cam.position.copy(view.p); cam.quaternion.copy(view.q); if (!STILL.matches) { const s = sway * (gone ? 0.3 : 1); cam.rotateY((-mouse.x * 0.035 + Math.sin(T * 0.13) * 0.012 + lean.x) * s); cam.rotateX((-mouse.y * 0.014 + Math.sin(T * 0.21) * 0.004) * s); cam.position.x += (mouse.x * 0.16 + Math.sin(T * 0.17) * 0.07) * s; cam.position.y += Math.sin(T * 0.23) * 0.03 * s; if (gone) { push += dt; cam.translateZ(-push * push * 3); } }
  lean.x += ((hot && !over && !at ? clamp(-STATIONS[hot].tip.x * 0.014, -0.05, 0.05) : 0) - lean.x) * Math.min(1, dt * 2.5); cam.updateMatrixWorld(); if (crew?.near) for (const g of crew.near) g.visible = !camp.guest; if (camp.guest) { turning = Math.max(0, turning - dt); if (!STILL.matches && !turning && !down) spin += dt * 0.14; if (camp.guest.rotation.y !== spin) { camp.guest.rotation.y = spin; warm = Math.max(warm, 1); } } if (warm > 0) { warm--; camp.key.shadow.needsUpdate = true; }
  hushed?.hear(cam); camp.update(T, dt); crew?.update(T, dt); point(dt); tags();
}
const lean = { x: 0 }; let push = 0;

(async () => {
  where(); const e = chosen().era; bar(0.05); const [lib, P] = await Promise.all([unpack('models/stage/lobby.bin', (k) => bar(0.05 + k * 0.5)), pictures(), document.fonts.load('600 40px "Barlow Condensed"').catch(() => null)]); bar(0.62); pics = { map: photos(P), board: papers(P), news: newsreel(P), records: dossier() }; addEventListener('lang', () => { for (const k in pics) pics[k].redo(); });
  await new Promise((r) => setTimeout(r)); camp = new Camp(lib); camp.chart = chart(); camp.build(e, pics); size(); bar(0.8); await crowd(e).catch((x) => console.error(x)); bar(0.9); aim(true); step(0.016); await renderer.compileAsync(camp.scene, cam); renderer.render(camp.scene, cam); bar(1); hushed = new Hush(chosen().era); clicks((s) => hushed.play(s), '#deploy, #back, #stops');
  window.__lobby = { room, gather, hush: () => hushed, renderer, camp, go, cam, view, crew: () => crew, pace, picture }; const w = location.hash.slice(1); if (PAGES[w]) go(w, true); else if (called(w)) { /* a link from a friend */ } else back(); k = at ? 1 : k; aim(true); body.classList.add('ready'); requestAnimationFrame((t) => { last = t; loop(t); }); setTimeout(() => $('#wait').remove(), 1400);
})().catch((x) => { console.error(x); $('#wait').classList.add('bad'); $('#wait p').textContent = 'The picture of the headquarters did not load. You can still deploy.'; body.classList.add('ready', 'plain'); });
addEventListener('pagehide', () => { if (!room.host) room.pipe?.send({ k: 'bye' }); });
/** The address holds the code of a friend's room. */
function called(w) { const c = legal(w.toUpperCase()); if (!c) return false; go('friends', true); pages.friends.invite?.(c); return true; }
/** After a battle the room is there again: the host opens the same one, and the others find it. */
function back() { const o = before(); if (!o) return; if (o.host) room.open(o.name, chosen().id, o); else room.enter(o.code, o.name, { back: true, team: o.team }); go('friends', true); }
addEventListener('hashchange', () => { const w = location.hash.slice(1); if (w && called(w)) return; go(PAGES[w] ? w : null); }); document.addEventListener('visibilitychange', () => { last = performance.now(); }); addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
