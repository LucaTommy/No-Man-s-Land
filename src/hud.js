import * as THREE from 'three';
import { V, clamp, clamp01 } from './math.js';
import { THROWABLES, CHARGE } from './combat.js';
import { PLATE } from './fighter.js';
import { MiniMap } from './minimap.js';

const $ = (s) => document.querySelector(s);
const make = (cls, parent, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.append(d); return d; };

export class HUD {
  constructor(guns) {
    this.el = Object.fromEntries(['cross', 'hit', 'ammo', 'mag', 'rack', 'nums', 'tags', 'blocked', 'hp', 'bag', 'won', 'left', 'wonbar', 'goal', 'feed', 'marks', 'note', 'use', 'banner', 'sub', 'hurt', 'white', 'slow', 'think'].map((k) => [k, $(`#${k}`)]));
    this.el.plates = $('#plates'); this.el.spare = document.createElement('b'); this.el.plateKey = document.createElement('kbd'); this.el.plateKey.textContent = 'X'; this.el.name = $('#w-name'); this.el.cls = $('#w-cls'); this.el.hpbar = $('#hpbar i'); this.ticks = [...this.el.cross.querySelectorAll('i')]; this.nums = []; this.slots = []; this.tags = new Map(); this.dirs = [];
    this.setGuns(guns); this.numbers = true; this.marks = new Map(); this.rows = []; this.noteT = 0; this.url = {};
    this.bag = Object.entries(THROWABLES).map(([k, T]) => [k, make('item', this.el.bag, `<img alt="${T.name}"><b></b>`)]); make('key', this.el.bag, 'G'); this.boom = make('item', this.el.bag, `<img alt="${CHARGE.name}"><b></b>`); make('key', this.el.bag, 'H');
    this.rackT = 0; this.hitT = 0; this.bannerT = 0; this.whiteT = 0; this.v = V();
  }
  setGuns(guns) { this.el.rack.replaceChildren(); this.slots = guns.map((g, i) => { const d = make('slot', this.el.rack, `<kbd>${g.def.melee ? (i < 10 ? `${i + 1} V` : 'V') : '1234567890-='[i]}</kbd>`); d.append(g.icon); return d; }); this.el.rack.classList.toggle('few', guns.length < 7); }
  /** `guns` is every gun and knife there is, for the list of who killed whom. */
  setItemIcons(urls, guns) { for (const [k, el] of this.bag) el.querySelector('img').src = urls[k]; this.boom.querySelector('img').src = urls.charge; for (const k in urls) this.url[k] = urls[k]; for (const g of guns) this.url[g.def.id] = g.icon.toDataURL(); this.url.barrel = this.url.frag; }
  setIcon(g) { this.url[g.def.id] = g.icon.toDataURL(); }
  setMap(arena) { this.map = new MiniMap($('#map'), arena); }
  /** Who killed whom, top right. */
  feed(by, who, cause, ours) {
    const d = make(`row ${ours ? 'ours' : ''} ${cause?.zone === 'head' ? 'head' : ''}`, this.el.feed); const a = document.createElement('b'), b = document.createElement('b'), i = document.createElement('img'); a.textContent = by || ''; b.textContent = who; i.alt = ''; i.src = this.url[cause?.id] || this.url.frag; i.className = cause?.id in THROWABLES || cause?.id === 'barrel' || cause?.id === 'charge' ? 'small' : ''; d.append(a, i, b);
    this.rows.push({ d, t: 7 }); if (this.rows.length > 5) this.rows.shift().d.remove();
  }
  note(text, sub = '', time = 2) { this.el.note.textContent = text; const s = document.createElement('small'); s.textContent = sub; this.el.note.append(s); this.noteT = time; }
  /** A marker that sticks to a place in the world and waits at the edge of the screen when that place is out of view. */
  mark(id, p, cls, text, dist = true) { this.want.push({ id, p, cls, text, dist }); }
  drawMarks(me, cam, w, h) {
    const on = new Set(); for (const m of this.want) {
      on.add(m.id); let e = this.marks.get(m.id); if (!e) { e = make('mark', this.el.marks, '<i><b></b></i><small></small>'); e.b = e.querySelector('b'); e.s = e.querySelector('small'); this.marks.set(m.id, e); }
      if (e.cls !== m.cls) e.className = `mark ${(e.cls = m.cls)}`; if (e.txt !== m.text) e.b.textContent = e.txt = m.text; const d = m.dist ? `${Math.round(Math.hypot(m.p.x - me.x, m.p.z - me.z))} m` : ''; if (e.dst !== d) e.s.textContent = e.dst = d;
      const q = this.px(m.p, cam, w, h); let x = clamp(q.x, 44, w - 44), y = clamp(q.y, 92, h - 48);
      if (q.off) { if (x > w - 380) y = clamp(y, 186, h - 300); if (x < 240 && y > h - 250) y = h - 250; }                      // clear of the kill list, the map and your gear
      e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    } for (const [id, e] of this.marks) if (!on.has(id)) { e.remove(); this.marks.delete(id); }
  }
  weapon(f) { const D = f.def; this.el.name.textContent = D.name; this.el.cls.textContent = D.cls; this.slots.forEach((s, i) => s.classList.toggle('on', i === f.idx)); this.rackT = 2.6; }
  banner(text, sub = '', time = 2.4) { this.el.banner.textContent = text; this.el.sub.textContent = sub; this.bannerT = time; }
  stun(s) { this.whiteT = Math.min(1, s / 2.4); }
  hurt(dir, n) { const d = make('dir', this.el.hurt); this.dirs.push({ d, a: Math.atan2(-dir.x, -dir.z), t: 0.9 }); if (this.dirs.length > 5) this.dirs.shift().d.remove(); d.style.setProperty('--s', clamp(0.6 + n / 30, 0.6, 1.4)); }

  hit(pos, amount, zone, killed, plate = false) {
    const crit = zone === 'head'; this.hitT = 0.2; this.el.hit.className = killed ? 'floor' : crit ? 'crit' : ''; if (!this.numbers) return; amount = Math.round(amount);
    const last = this.nums[this.nums.length - 1];                              // pellets landing together read as one number
    if (last && last.t < 0.06 && last.n < 12) { last.amount += amount; last.n++; last.crit = last.crit || crit; last.el.textContent = last.amount; last.el.className = last.crit ? 'crit' : plate ? 'plate' : ''; return; }
    if (zone === 'fire') { const f = this.nums.find((n) => n.fire && n.t < 0.5 && n.p.distanceTo(pos) < 1.2); if (f) { f.amount += amount; f.t = 0.1; f.el.textContent = f.amount; return; } }
    const el = document.createElement('b'); el.textContent = amount; el.className = crit ? 'crit' : plate ? 'plate' : ''; this.el.nums.append(el); this.side = -(this.side || 1);
    this.nums.push({ el, p: pos.clone(), t: 0, amount, n: 1, crit, fire: zone === 'fire', x0: this.side * (10 + Math.random() * 18), dx: this.side * (12 + Math.random() * 18) });
  }

  /** World point to pixels; `z` > 0 when off screen. */
  px(p, cam, w, h) { const v = this.v.copy(p).project(cam); return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, off: Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.95 }; }

  update(dt, pl, game, cam, w, h, input) {
    const E = this.el, f = pl.f, cx = input.x, cy = input.y, perM = h / (2 * pl.dist * Math.tan((cam.fov * Math.PI) / 360));
    const reach = Math.hypot(pl.cursor.x - f.pos.x, pl.cursor.z - f.pos.z), gap = clamp(Math.tan((f.spreadDeg() * Math.PI) / 180) * reach * perM, 4, 120);
    E.cross.style.transform = E.hit.style.transform = `translate(${cx}px,${cy}px)`; E.cross.style.opacity = f.dead || pl.holding ? 0 : f.sprintW > 0.4 || f.swap ? 0.45 : 1; E.cross.classList.toggle('on', !!pl.target); E.cross.classList.toggle('blade', !!f.def.melee); this.lockBar ||= $('#lock'); const lk = pl.padOn ? pl.guide.lock : 0; this.lockBar.style.display = lk > 0.02 ? 'block' : 'none'; if (lk > 0.02) this.lockBar.style.transform = `scaleX(${lk.toFixed(2)})`;
    const [a, b, c, d] = this.ticks; a.style.transform = `translate(-50%,${-gap - 9}px)`; b.style.transform = `translate(-50%,${gap}px)`; c.style.transform = `translate(${-gap - 9}px,-50%)`; d.style.transform = `translate(${gap}px,-50%)`;
    this.hitT = Math.max(0, this.hitT - dt); E.hit.style.opacity = this.hitT / 0.2;
    if (pl.blockedAt && !f.sprinting) { const q = this.px(pl.blockedAt, cam, w, h); E.blocked.style.transform = `translate(${q.x}px,${q.y}px)`; E.blocked.style.opacity = 1; } else E.blocked.style.opacity = 0;

    const g0 = f.gun, knife = !!f.def.melee, last = g0.reserve <= f.def.mag; E.ammo.textContent = knife ? '' : g0.ammo; E.mag.textContent = knife ? '' : Number.isFinite(g0.reserve) ? g0.reserve : '∞'; E.ammo.classList.toggle('low', g0.ammo <= f.def.mag * 0.25); E.mag.classList.toggle('low', last); E.cls.textContent = f.reloading ? 'Reloading' : !knife && !g0.ammo && g0.reserve <= 0 ? 'Empty' : f.def.cls;
    const hp = clamp01(f.hp / f.max); E.hp.textContent = Math.ceil(f.hp); E.hpbar.style.transform = `scaleX(${hp})`; E.hp.classList.toggle('low', hp < 0.35); E.hurt.style.setProperty('--low', f.dead ? 1 : clamp01((0.45 - hp) * 2));
    if (this.slotsN !== f.slots) { this.slotsN = f.slots; E.plates.replaceChildren(...[...Array(f.slots)].map(() => document.createElement('i')), E.spare, E.plateKey); E.plates.hidden = !f.slots; }
    for (let i = 0; i < f.slots; i++) E.plates.children[i].style.setProperty('--k', clamp01(f.armour / PLATE - (f.slots - 1 - i))); E.spare.textContent = `+${f.plates}`; E.plateKey.style.opacity = f.plates && f.armour <= f.armourMax - PLATE * 0.5 && !f.plating ? 1 : 0; E.plates.classList.toggle('broke', f.world.time - f.broke < 0.35);
    for (const [k, el] of this.bag) { el.lastChild.textContent = pl.bag[k]; el.classList.toggle('on', k === pl.throwable); el.classList.toggle('none', !pl.bag[k]); }
    const armed = game.world.live.find((g) => g.type === 'charge' && g.by === f); this.boom.lastChild.textContent = pl.charges; this.boom.classList.toggle('none', !pl.charges && !armed); this.boom.classList.toggle('on', pl.sticking || !!armed);
    if (pl.sticking && !game.world.frame.visible) this.note('Stand next to a wall', '', 0.2); else if (pl.noWall > 0) this.note('No wall in reach', '', 0.2);
    // The bar: blue is what you have done of this wave, red is what is left of it.
    const left = game.squad.alive.length + game.queue.length, size = Math.max(1, game.size || left), fight = game.state === 'fight'; E.won.textContent = game.kills; E.left.textContent = left; E.wonbar.style.width = `${(fight ? 1 - left / size : 1) * 100}%`; E.goal.textContent = game.goal || '';
    this.rows = this.rows.filter((r) => { r.t -= dt; r.d.style.opacity = clamp01(r.t * 2); if (r.t > 0) return true; r.d.remove(); return false; }); this.noteT -= dt; E.note.style.opacity = clamp01(this.noteT * 3);
    this.want = []; const S = game.sight, at = (p, y) => V(p.x, y, p.z); if (game.supply && !game.supply.used) this.mark('supply', at(game.supply.at, 1.5), 'supply', '+'); for (const q of game.gates) if (q.hot) this.mark(`gate${q.name}`, at(q.p, 1.2), 'gate', q.name);
    for (const g of game.world.live) if (g.type === 'frag' && Math.hypot(g.p.x - f.pos.x, g.p.z - f.pos.z) < g.T.r + 2) this.mark(g, g.p, 'danger', '!', false);
    if (armed && armed.t > 99) this.mark(armed, V(armed.p.x, armed.p.y + 0.75, armed.p.z), 'charge', 'H'); for (const g of game.world.live) if (g.type === 'charge' && g.by !== f && Math.hypot(g.p.x - f.pos.x, g.p.z - f.pos.z) < 8) this.mark(g, g.p, 'danger', '!', false);        // you hear it beep through the wall
    for (const s of S.sounds) { const q = this.px(at(s, 0.5), cam, w, h); if (q.off && s.kind === 'shot') this.mark(s, at(s, 0.5), 'shot', '', false); } for (const s of S.sounds) if (s.text) this.mark(s, at(s, 1.7), 'voice', s.text, false);
    if (f.exposed > 0 && !f.dead && left) this.mark('eye', at(f.pos, 2.15), f.exposed > 0.5 ? 'eye' : 'eye out', '', false);                  // your last shot told them where you are
    this.drawMarks(f.pos, cam, w, h); const U = game.use || 0; E.use.style.opacity = game.near && !f.dead ? 1 : 0; E.use.style.setProperty('--k', U); this.map?.draw({ me: f, sight: S, fighters: game.world.fighters, pickups: game.world.pickups, live: game.world.live, gates: game.gates, supply: game.supply && !game.supply.used ? game.supply.at : null, think: game.think });
    this.rackT -= dt; E.rack.style.opacity = this.rackT > 0 ? 1 : 0.62; this.bannerT -= dt; E.banner.parentNode.style.opacity = clamp01(this.bannerT * 2.5);
    this.whiteT = Math.max(0, this.whiteT - dt * 0.8); E.white.style.opacity = this.whiteT * 0.8;
    const me = this.px(f.chest, cam, w, h);
    this.dirs = this.dirs.filter((o) => { o.t -= dt; if (o.t <= 0) { o.d.remove(); return false; } const sx = (Math.sin(o.a) - Math.cos(o.a)) * Math.SQRT1_2, sy = (Math.sin(o.a) + Math.cos(o.a)) * Math.SQRT1_2 * 0.77; o.d.style.transform = `translate(${me.x}px,${me.y}px) rotate(${Math.atan2(sy, sx)}rad)`; o.d.style.opacity = clamp01(o.t * 2); return true; });

    // Above every enemy: what they shout, how hurt they are, and (with Tab) what they are thinking.
    const seen = new Set(), P = V();
    for (const bot of game.squad.bots) {
      const g = bot.f; if (g.dead || !(g.shown || game.think)) continue; seen.add(g); let t = this.tags.get(g); if (!t) { t = make('tag', E.tags, '<q></q><em></em><s><i></i></s><u></u>'); this.tags.set(g, t); t.parts = t.children; }
      const q = this.px(P.copy(g.head).setY(g.head.y + 0.35), cam, w, h), [say, label, bar, arrow] = t.parts, hurt = g.hp < g.max || g.armour < g.armourMax;
      say.textContent = bot.text; say.style.opacity = !q.off && bot.textT > 0 ? clamp01(bot.textT * 4) : 0; label.textContent = q.off ? '' : game.think ? `${bot.kit.label}: ${bot.label}` : pl.target === g ? bot.kit.label : ''; bar.style.opacity = (hurt || (g.armour > 0 && pl.target === g)) && !q.off ? 1 : 0; bar.style.setProperty('--a', g.armourMax ? g.armour / g.armourMax : 0); bar.firstChild.style.transform = `scaleX(${clamp01(g.hp / g.max)})`;
      arrow.style.opacity = q.off ? 0.85 : 0; let x = q.x, y = q.y;
      if (q.off) { const dx = x - w / 2, dy = y - h / 2, k = Math.min((w / 2 - 26) / Math.abs(dx || 1), (h / 2 - 26) / Math.abs(dy || 1)); x = w / 2 + dx * k; y = h / 2 + dy * k; arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`; }
      t.style.transform = `translate(${x}px,${y}px)`;
    }
    for (const [g, t] of this.tags) if (!seen.has(g)) { t.remove(); this.tags.delete(g); }

    this.nums = this.nums.filter((n) => {
      n.t += dt; if (n.t > 0.85) { n.el.remove(); return false; } const q = this.px(n.p, cam, w, h), k = n.t / 0.85;
      n.el.style.transform = `translate(-50%,-50%) translate(${q.x + n.x0 + n.dx * k}px,${q.y - 24 - 46 * (1 - (1 - k) ** 2)}px) scale(${n.t < 0.08 ? 1.4 - n.t * 5 : 1})`; n.el.style.opacity = 1 - Math.max(0, k - 0.55) / 0.45; return true;
    });
  }
}

const shootTo = (renderer, rt, W, H, scene, cam) => {
  const px = new Uint8Array(W * H * 4); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); x.putImageData(im, 0, 0); return cv;
};
/** Side-on silhouettes for the weapon rack and the throwables, rendered from the real models. */
export function makeIcons(renderer, guns, items) {
  const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(); s.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff }); const out = {};
  const snap = (o, W, H) => {
    const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); o.visible = true; s.add(o); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(V()), z = b.getSize(V()), hw = Math.max((z.z / 2) * 1.06, (z.y / 2) * (W / H) * 1.1);
    cam.left = -hw; cam.right = hw; cam.top = (hw * H) / W; cam.bottom = -cam.top; cam.near = 0.1; cam.far = z.x + 4; cam.position.set(c.x + z.x / 2 + 2, c.y, c.z); cam.lookAt(c.x, c.y, c.z); cam.updateProjectionMatrix(); const cv = shootTo(renderer, rt, W, H, s, cam); s.remove(o); rt.dispose(); return cv;
  };
  /** Also used when something is screwed onto a gun later: the gun goes back exactly where it was. */
  const icon = (g) => { const o = g.group, up = o.parent, on = o.visible, p = o.position.clone(), q = o.quaternion.clone(); o.position.set(0, 0, 0); o.quaternion.identity(); g.icon = snap(o, 220, 72); o.position.copy(p); o.quaternion.copy(q); o.visible = on; up?.add(o); };
  for (const g of guns) icon(g);
  for (const k in THROWABLES) out[k] = snap(items[THROWABLES[k].model].clone(), 64, 88).toDataURL(); out.charge = snap(items.Charge.clone(), 64, 88).toDataURL();
  return { items: out, icon };
}
