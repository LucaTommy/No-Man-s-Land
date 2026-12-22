import { V, clamp, clamp01, rand, pick } from '../math.js';
import { terrain } from '../ground.js';
import { RIGHT, UPWARD } from '../player.js';
import { launcherOf } from './guns.js';
import { WATER } from './land.js';
import { charge } from './arms.js';
import { MAP } from './maps/index.js';
import { KINDS } from './motor.js';
import { guided } from './missile.js';

// What you see, hear and feel of vehicles: flashes, dust, shake, engines. The rules are in motor.js, the looks in garage.js.

const RAD = Math.PI / 180, SMOKE = () => 5 + ((Math.random() * 3) | 0);
const spread = (d, deg) => { const k = Math.tan(deg * RAD); d.x += rand(-k, k); d.y += rand(-k, k) * 0.6; d.z += rand(-k, k); return d.normalize(); };

/** `G`: { match, world, fx, audio, hud, me, garage, mount(s, v, on) }. */
/** How you fly: with the mouse, or with A and D. Kept between games. */
const FLY = { keys: (() => { try { return localStorage.getItem('nml-fly') === 'keys'; } catch { return false; } })() };      // only for whoever sits at this computer; a guest has their own

export function events(G) {
  const { match, world, fx, audio, hud, me } = G, shot = (v, D, from) => { const n = (D.id === v.K.cannon || D.id === 'chin30') && own(audio, v.K, 'cannon', null), at = mine(v) ? null : from; if (n) audio.play(n, { at }); else audio.shot(D.id, at); if (D.id === 'navy380') audio.play('explosion_low', { at, vol: 0.8, rate: 0.8 }); }, near = (v) => !v.far, mine = (v) => !!hud.me && hud.me.ride === v, as = (s) => (s?.human ? G.of(s)?.f : null) || s, ours = (v, fn) => { for (const s of v.crew) if (s?.human) { const p = G.of(s); if (p) fn(p, s); } }, quake = (p, k) => { const d = Math.hypot(p.x - me.pos.x, p.z - me.pos.z); if (!Number.isFinite(d) || !Number.isFinite(k)) return; fx.shake = Math.min(1.3, fx.shake + (k * 9) / (d + 8)); };
  return {
    ...sky(G, { near, mine, as, quake, ours }), ...guided(G, { mine, as, quake, ours }),
    arrive: (v) => G.garage?.of(v).clean(),
    ride: (s, v, on) => { G.mount(s, v, on); if (near(v)) audio.play(on ? 'vehicle_in' : 'vehicle_out', { at: s === hud.me ? null : v.pos }); },
    cannon: (v, s, from, d, D, aim) => {
      if (!near(v)) return; world.fly(as(s), from, from, d, D, aim, v); fx.muzzle(from, d, D, v.vel); shot(v, D, from); quake(from, mine(v) ? 0.55 * D.kick : D.light ? 0.05 : 0.4); if (D.light) return; const P = fx.P, y = terrain.at(from.x, from.z);
      for (let i = 0; i < 14; i++) P.add({ p: from.clone().addScaledVector(d, rand(0, 0.6)), v: d.clone().multiplyScalar(rand(2, 11)).add(V(rand(-1.2, 1.2), rand(-0.2, 1.2), rand(-1.2, 1.2))), life: rand(0.7, 1.9), size: [0.3, rand(1, 2)], col: [0.62, 0.59, 0.55], alpha: 0.3, spr: SMOKE(), drag: 3.2, spin: rand(-1, 1), fadeIn: 0.05 });
      for (let i = 0; i < 20; i++) { const a = rand(6.28), q = V(from.x + Math.cos(a) * 0.8, y + 0.15, from.z + Math.sin(a) * 0.8); P.add({ p: q, v: V(Math.cos(a) * rand(2, 5), rand(0.2, 0.8), Math.sin(a) * rand(2, 5)), life: rand(0.8, 1.8), size: [0.4, rand(1.2, 2.2)], col: [0.5, 0.44, 0.35], alpha: 0.2, spr: SMOKE(), drag: 2.8, spin: rand(-0.6, 0.6), fadeIn: 0.1 }); }
    },
    round: (v, s, from, d, D, at) => { if (!near(v) || !Number.isFinite(from.x + d.x + d.y)) return; if (D.lob && at) D = { ...D, speed: charge(clamp(Math.hypot(at.x - from.x, at.z - from.z), ...D.range)) }; if (D.arc && at) { const h = Math.hypot(d.x, d.z) || 1, l = Math.hypot(at.x - from.x, at.z - from.z); d.y += (9.8 * l / (2 * D.speed * D.speed)) * h; d.normalize(); }      // a naval gun lobs its shell
    spread(d, (D.spread || 0.5) * (s.human ? 0.8 : 1.15) + (v.K.air ? 0 : Math.abs(v.v) * 0.05)); world.fly(as(s), from, from, d, D, at, v); fx.muzzle(from, d, D, v.vel); shot(v, D, from); if (D.heavy && v.K.boat) { quake(from, mine(v) ? 0.5 * D.kick : 0.35); for (let i = 0; i < 9; i++) fx.P.add({ p: from.clone().addScaledVector(d, rand(0, 4)), v: d.clone().multiplyScalar(rand(3, 9)).add(V(rand(-1, 1), rand(0.5, 2), rand(-1, 1))), life: rand(1.6, 3.2), size: [1.2, rand(3.5, 5.5)], col: [0.42, 0.4, 0.38], alpha: 0.42, spr: 5 + ((Math.random() * 3) | 0), drag: 1.2, spin: rand(-0.3, 0.3) }); } if (mine(v) && v.K.orbit && D.kick > 0.3) quake(from, 0.6 * D.kick); if (mine(v) && s === hud.me) fx.shake = Math.min(0.45, fx.shake + 0.03); },
    rocket: (s, v) => { const R = launcherOf(s).arm, from = V().copy(s.chest), to = v.chest.clone(), l = from.distanceTo(to), k = l * (0.02 + 0.035 * (1 - s.skill)); to.addScaledVector(v.vel, (l / R.speed) * 0.8).add(V(rand(-k, k), rand(-k, k) * 0.3, rand(-k, k))); const d = to.clone().sub(from).normalize(); from.addScaledVector(d, 0.7); world.fly(s, from, from, d, R, to); fx.muzzle(from, d, R, s.vel); fx.backblast(from.clone().addScaledVector(d, -1.4), d.clone().negate()); audio.shot(R.id, from); },
    veil: (v) => {
      if (!near(v)) return; audio.play('smoke_pop', { at: mine(v) ? null : v.pos, near: 0.5 }); fx.shake = Math.min(1, fx.shake + (mine(v) ? 0.15 : 0));
      for (let i = 0; i < 8; i++) { const a = v.yaw + v.ty + (i / 7) * 6.28, d = i < 7 ? 10 : 0.1, x = v.pos.x - Math.sin(a) * d, z = v.pos.z - Math.cos(a) * d, c = { x, y: terrain.at(x, z) + 1.6, z, r: 2.4, max: i < 7 ? 10.5 : 12.5, t: 20, acc: 0, thick: 2, rise: 1.8 }; world.clouds.push(c); world.solids.smokes.push(c); for (let k = 0; k < 4; k++) fx.P.add({ p: V(v.pos.x, v.pos.y + 2, v.pos.z), v: V((x - v.pos.x) * rand(1, 2), rand(1.5, 4), (z - v.pos.z) * rand(1, 2)), life: rand(0.5, 1), size: [0.25, 1.3], col: [0.72, 0.71, 0.69], alpha: 0.4, spr: SMOKE(), fadeIn: 0.1, drag: 1.5 }); }
    },
    loaded: (v) => ours(v, (p) => p.audio.play('tank_loaded')),
    crush: (v, P, K, how, k = 0) => {
      if (how === 'boom') world.explode(V(P.x, P.y + 0.8, P.z), { r: 3.4, dmg: 90, by: v.crew?.[0] || null, id: 'frag' });       // rammed hard enough, the tank goes up
      if (!near(v)) return; if (how === 'ram') { audio.play(P.mass < 0.3 ? 'wall_crack' : 'impact_metal', { at: P, vol: Math.min(1, 0.25 + k / 14) }); if (mine(v) && k > 5) fx.shake = Math.min(0.6, fx.shake + k * 0.015); return; }
      if (P.tree) { for (let i = 0; i < 10; i++) fx.P.add({ p: V(P.x + rand(-1, 1), P.y + rand(1.5, 4), P.z + rand(-1, 1)), v: V(rand(-1.5, 1.5), rand(-0.5, 1), rand(-1.5, 1.5)), life: rand(0.9, 2), size: [0.08, 0.06], col: [0.2, 0.26, 0.08], spr: 18, drag: 1.5, g: 2, floor: true }); } else world.shatter(P, K, v.pos); audio.play('tank_crush', { at: P, vol: 0.8 }); if (mine(v)) fx.shake = Math.min(0.5, fx.shake + 0.1); },
    knock: (v, into) => { if (near(v)) audio.play('impact_metal', { at: v.pos }); if (mine(v)) fx.shake = Math.min(0.7, fx.shake + into * 0.04); },
    run: (s, v, quick) => { const by = v.driver; if (s.f) { if (s.f.dead) return; const d = V(v.vel.x, 0.4, v.vel.z).normalize(); s.f.cause = { id: v.K.id, zone: 'blast' }; s.f.hurt(v.K.tank ? 999 : quick * 22, d, s.f.chest.clone(), by ? as(by) : null, { at: v.pos.clone(), power: 3 + quick * 0.5 }); if (!s.f?.dead) s.f?.knock(d, 0.5); } else match.hurt(s, v.K.tank ? 250 : quick * 22, by, { id: v.K.id, zone: 'blast' }); if (near(v)) audio.play('impact_body', { at: s.pos }); },
    dent: (v, n, by) => { if (n < 1) return; const p = by?.pos || v.pos, d = V(v.pos.x - p.x, 0, v.pos.z - p.z); if (d.lengthSq() > 1) { d.normalize(); ours(v, (o) => o.hud.hurt(d, n / 6)); } if (mine(v)) fx.shake = Math.min(1, fx.shake + n / 400); },
    stock: (v) => ours(v, (p) => { p.hud.note('Ammunition filled up'); p.audio.play('mag_in'); }),
    wreck: (v, by, cause, foe) => {
      if (foe) G.of(by)?.hud.note(`${v.K.name} destroyed`, v.K.tank ? '+300' : '+100', 3); if (!near(v)) return; G.garage?.of(v)?.blow(); const p = v.pos.clone(); p.y += 0.9;
      fx.after(0.06, () => world.explode(p, { r: v.K.tank ? 7 : 5, dmg: v.K.tank ? 210 : 150, by: null, id: v.K.tank ? 'tank' : v.K.id })); if (v.K.tank) for (const t of [0.5, 1.1, 1.9]) fx.after(t + rand(0.3), () => { for (let i = 0; i < 16; i++) fx.P.add({ p: p.clone().setY(p.y + 1), v: V(rand(-2, 2), rand(3, 9), rand(-2, 2)), life: rand(0.4, 0.9), size: [rand(0.5, 1.1), 0.3], col: pick([[2.4, 0.9, 0.16], [1.5, 0.42, 0.05]]), spr: pick([8, 9]), add: 0.4, drag: 1.5 }); audio.play('impact_metal', { at: p, near: 0.5 }); });
    },
  };
}

/** The same for planes. */
function sky(G, { near, mine, as, quake, ours }) {
  const { world, fx, audio } = G;
  return {
    heavy: (v, s, from, d, D, aim) => { const T = D.seek && v.lock; if (D.seek) ours(v, (p) => p.hud.note(T ? `Locked on ${T.K.name}` : 'No lock', T ? 'The missile follows it' : 'Aim at a vehicle or fly at a plane', 1.4)); if (T) { T.threat = v.M.now; ours(T, (p) => { p.hud.note('Missile coming', T.K.air ? `Press ${T.K.bomb || T.K.load?.bomb ? 'V' : 'G'} for flares` : T.K.tank ? 'Press G for smoke' : 'Get out of the way', 2.2); p.audio.play('missle_locked_on'); }); } if (!near(v)) return; if (T) { world.fly(as(s), from, from, d, D, aim, v); world.bullets[world.bullets.length - 1].seek = T; fx.muzzle(from, d, D, v.vel); fx.backblast(from.clone().addScaledVector(d, -1.6), d.clone().negate()); audio.play(rocketOf(v, D), { at: mine(v) ? null : from }); return; } spread(d, D.rocket ? 0.7 : 0.25); world.fly(as(s), from, from, d, D, aim, v); fx.muzzle(from, d, D, v.vel); if (D.rocket) fx.backblast(from.clone().addScaledVector(d, -1.6), d.clone().negate()); audio.play(D.rocket ? rocketOf(v, D) : 'bk37_shot', { at: mine(v) ? null : from }); if (mine(v)) fx.shake = Math.min(0.7, fx.shake + (D.rocket ? 0.12 : 0.3)); },
    bomb: (v, s, p, D) => { world.drop(as(s), p, v.vel, D, v.aim); if (near(v)) audio.play('bomb_whistle', { at: mine(v) ? null : p, near: 0.4 }); },
    roll: (v) => { if (mine(v)) audio.play('plane_roll'); },
    flares: (v) => { if (!near(v)) return; for (let i = 0; i < 10; i++) fx.P.add({ p: v.pos.clone().add(V(rand(-1, 1), -1, rand(-1, 1))), v: v.vel.clone().multiplyScalar(0.3).add(V(rand(-10, 10), rand(-6, 2), rand(-10, 10))), life: rand(1.6, 2.6), size: [0.7, 0.35], col: [7, 3.4, 1.1], alpha: 1, add: 1, drag: 0.8, spr: 18 }); audio.play('latch', { at: mine(v) ? null : v.pos }); },
    ready: (v, D) => { const p = !D.roll && G.of(v.driver); if (p) { p.hud.note(`${D.name} ready`, '', 1.2); p.audio.play('latch'); } },
    leaving: (v) => { ours(v, (p) => p.hud.banner('The AC-130 is leaving', 'You jump. W, A, S and D steer the parachute', 4)); },
    eject: (v, s) => { ours(v, () => {}); G.of(s)?.hud.note('Ejected', 'W, A, S and D steer the parachute', 3); if (!near(v)) return; audio.play('rocket_flare', { at: G.of(s) ? null : v.pos }); fx.P.add({ p: v.pos.clone(), life: 0.2, size: [1.6, 3], col: [6, 3.4, 1.2], spr: 18, add: 1 }); for (let i = 0; i < 14; i++) fx.P.add({ p: v.pos.clone(), v: v.vel.clone().multiplyScalar(0.3).add({ x: rand(-1.5, 1.5), y: rand(1, 9), z: rand(-1.5, 1.5) }), life: rand(0.8, 2), size: [0.5, rand(1.6, 2.8)], col: [0.75, 0.74, 0.72], alpha: 0.45, spr: 5 + ((Math.random() * 3) | 0), drag: 1.4 }); },
    down: (v, by, cause, foe) => { if (foe) G.of(by)?.hud.note(`${v.K.name} shot down`, v.K.job === 'bomber' ? '+300' : '+200', 3); if (foe && by) for (const p of G.people()) p.hud.feed(by, { name: v.K.name, team: v.home }, cause || {}); ours(v, (p) => { p.hud.banner('You are going down', v.K.eject ? 'The seat throws you out' : 'Press E to jump', 4); p.audio.play('plane_hit'); }); if (!near(v)) return; audio.play('plane_fall', { at: v.pos, near: 0.3 }); const p = v.pos.clone(); fx.P.add({ p, life: 0.14, size: [2.5, 4.5], col: [6, 3, 0.9], spr: 18, add: 1 }); for (let i = 0; i < 16; i++) fx.P.add({ p: p.clone(), v: v.vel.clone().multiplyScalar(0.5).add(V(rand(-7, 7), rand(-4, 7), rand(-7, 7))), life: rand(0.5, 1.5), size: [rand(0.06, 0.22), 0.05], col: pick([[0.1, 0.1, 0.1], [3, 1.2, 0.2]]), spr: 18, g: 8 }); },
    crash: (v) => { if (!near(v)) return; G.garage?.of(v).blow(); const p = v.pos.clone(); p.y += 0.8; quake(p, 1.4); world.explode(p, { r: 8, dmg: 190, by: null, id: 'plane' }); for (let i = 0; i < 22; i++) fx.P.add({ p: p.clone(), v: V(v.vel.x * 0.25 + rand(-5, 5), rand(4, 12), v.vel.z * 0.25 + rand(-5, 5)), life: rand(0.5, 1.2), size: [rand(0.7, 1.5), 0.3], col: pick([[2.4, 0.9, 0.16], [1.5, 0.42, 0.05]]), spr: pick([8, 9]), add: 0.4, drag: 1.2 }); },
    launch: (v, from) => { if (!near(v)) return; audio.play('torpedo_launch', { at: mine(v) ? null : from }); for (let i = 0; i < 10; i++) fx.P.add({ p: from.clone().setY(from.y + 0.3), v: V(rand(-1.5, 1.5), rand(1, 3), rand(-1.5, 1.5)), life: rand(0.5, 1), size: [0.3, 1.4], col: [0.8, 0.84, 0.84], alpha: 0.35, spr: SMOKE(), g: 5, drag: 1 }); if (mine(v)) G.hud.note('Torpedo away', `${v.torps.ammo + v.torps.left} left`, 1.4); },
    wake: (o, dt) => { if (G.world.motors && Math.hypot(o.p.x - G.me.pos.x, o.p.z - G.me.pos.z) > 220) return; o.foam += dt * 26; while (o.foam > 1) { o.foam--; fx.P.add({ p: V(o.p.x - o.d.x * rand(0.5, 2) + rand(-0.3, 0.3), o.p.y + 0.35, o.p.z - o.d.z * rand(0.5, 2) + rand(-0.3, 0.3)), v: V(rand(-0.3, 0.3), rand(0.2, 0.6), rand(-0.3, 0.3)), life: rand(1.6, 3), size: [0.35, rand(0.9, 1.5)], col: [0.85, 0.88, 0.87], alpha: 0.28, spr: SMOKE(), drag: 1.2 }); } },
    torpedo: (o, hit) => { const p = o.p.clone(); p.y = Math.max(p.y, -0.4); world.explode(p, { r: hit ? 8 : 6, dmg: hit ? 160 : 120, by: o.by, id: 'torpedo' }); if (hit && o.by?.human) G.of(o.by)?.hud.note(`Torpedo hit: ${hit.K.name}`, hit.live ? '' : '+300', 2.4); if (Math.hypot(p.x - G.me.pos.x, p.z - G.me.pos.z) > 260) return; audio.play('torpedo_hit', { at: p }); quake(p, hit ? 2.2 : 1.2);
      for (let i = 0; i < 70; i++) { const a = rand(6.28), r = rand(0, 2.2); fx.P.add({ p: V(p.x + Math.cos(a) * r, -0.4, p.z + Math.sin(a) * r), v: V(Math.cos(a) * rand(0.5, 3), rand(9, 22) * (1 - r / 3.2), Math.sin(a) * rand(0.5, 3)), life: rand(1.4, 2.8), size: [0.6, rand(2.4, 4.2)], col: [0.86, 0.9, 0.9], alpha: 0.42, spr: SMOKE(), g: 9.5, drag: 0.5, fadeIn: 0.04 }); } },
    stay: (s, v) => { const p = G.of(s); if (p && G.match.now - (v.toldT ?? -9) > 2) { v.toldT = G.match.now; p.hud.note('Too far from land', 'Bring her alongside a beach, a pier or the battleship', 2); } },
    touch: (v) => { ours(v, (p) => { p.hud.note(v.K.jet ? 'Touchdown' : 'On the ground', v.K.jet ? 'Hold S to brake. Standing on the runway repairs and rearms it. E to get out, W to take off' : 'E to get out. W, A, S, D or L to take off', v.K.jet ? 5 : 3); p.audio.play('latch'); }); if (near(v)) audio.play('footstep_dirt', { at: v.pos }); },
    off: (v) => ours(v, (p) => p.hud.note('Airborne', '', 1.4)),
    landed: (s) => { const p = G.of(s); if (p) { p.hud.note('Back on the ground', '', 1.6); p.audio.play('footstep_dirt'); } },
  };
}

/** Engines and tracks of the closest few. */
/** Which recording a rocket or missile gets: each modern aircraft and the Bastion have their own. The Bastion's six go as one volley. */
const rocketOf = (v, D) => { const K = v.K; if (K.jet) return 'jet_missle'; if (/hornet|ka52/.test(K.id)) return 'hornet_missle'; if (/wasp|blackhawk/.test(K.id)) return D.seek ? 'wasp_missle' : 'wasp_rocket'; if (/^sam/.test(D.id)) { const M = v.coax; return !M || M.ammo === M.mag - 1 ? (D.salvo ? 'aatank_6missles' : 'aatank_missle') : M.ammo === 0 ? 'aatank_reloading' : 'none'; } return 'air_rocket'; };
/** Guns whose recording is a whole burst: it plays as a loop while they keep firing, not once a round. */
const BURST = { gau25: 'jet_cannon', gau8: 'jet_cannon', chin30: 'hornet_cannon', mini: 'wasp_minigun' };
/** A vehicle's own recordings, by its model: `<name>_engine` or `_rotor` and `<name>_cannon`. Until one is there, `other` is heard. */
const VOICE = { Vickers: 'vickers', Bradley: 'bradley', Btr82: 'btr82', Su30: 'su30', Warthog: 'a10', Ka52: 'ka52', Ac130: 'ac130', Blackhawk: 'blackhawk', TigerVI: 'tiger', Panzer3: 'panzer3', Leichttraktor: 'leichttraktor', bismarck: 'bismarck', typexxi: 'typexxi' };
const own = (audio, K, what, other) => { const N = VOICE[K.model]; if (!N) return other; for (const w of what === 'cannon' ? ['cannon', 'gun'] : [what]) if (audio.mine[`${N}_${w}`]?.length) return `${N}_${w}`; return other; };
const burstOf = (audio, K) => (K.guns === 'gau8' ? own(audio, K, 'gau8', 'jet_cannon') : K.guns === 'mini' && audio.mine.m134_fire_loop?.length ? 'm134_fire_loop' : K.guns === 'chin30' && own(audio, K, 'cannon', null) ? null : BURST[K.guns]);      // a gun recorded shot by shot sounds with every round instead (shot)
/** What this map does not need to fetch: voices of vehicles that are not on it. */
export const unheard = () => { const Ks = [...(MAP.fleet || []), ...(MAP.squadron || [])].flat().map((k) => KINDS[k]).filter(Boolean), have = new Set(Ks.map((K) => VOICE[K.model])); if (Ks.some((K) => K.guns === 'mini')) have.add('m134'); if (have.size > 1) have.add('tracks'); if (Ks.some((K) => K.jet)) have.add('landing'); return (ev) => !have.has(ev.split('_')[0]); };
const engineOf = (K) => (K.jet ? 'jet_engine' : /hornet|ka52/.test(K.id) ? 'hornet_engine' : /wasp|blackhawk/.test(K.id) ? 'buzzard_engine' : K.job === 'bomber' ? 'bomber_engine' : 'plane_engine');
const flybyOf = (K) => (K.jet ? 'jet_flyby' : /hornet|ka52/.test(K.id) ? 'hornet_flyby' : /wasp|blackhawk/.test(K.id) ? 'wasp_fly_by' : null);
/** The small sounds of an aircraft: a minigun winding up and down, the afterburner, the landing gear. */
function extras(v, audio, d, me, gas, B, now) {
  if (B === 'm134_fire_loop' && d < 70) { const hot = now - (v.fired ?? -9) < 0.25; if (hot !== !!v.wound) { v.wound = hot; if (now - (v.wound_ ?? -9) > 0.8) audio.play(hot ? 'm134_spin_up' : 'm134_spin_down', { at: me ? null : v.pos }); v.wound_ = now; } }
  if (gas > 0 && own(audio, v.K, 'afterburner', null)) audio.loop((v.burner ||= {}), own(audio, v.K, 'afterburner'), { at: v.pos, d: me ? 9 : d * 0.42, vol: 1, rate: 1 });
  if (v.K.jet && !!v.gear !== !!v.gear_) { v.gear_ = !!v.gear; if (me && audio.mine.landing_gear_down) audio.play(v.gear ? 'landing_gear_down' : 'landing_gear_up'); }
}
export function engines(fleet, audio, at, you = null) {
  if (you?.lock && !you.s?.ride) audio.loop(you, you.f.lock ? 'locked_on' : 'looking_lock_on', { at, d: 0, vol: 0.7, rate: 1 });      // the launcher on your shoulder
  // The automatic guns of a warship are one long roar while they fire.
  for (const v of fleet.list) if (v.guards) for (const C of v.guards) if (fleet.match.now - C.hot < 0.12) { const d = Math.hypot(C.at.x - at.x, C.at.z - at.z); if (d < 320) audio.loop(C, audio.mine.ciws?.length ? 'ciws' : 'wasp_minigun', { at: C.at, d: d * 0.4, vol: 1, rate: 1 }); }
  for (const o of fleet.missiles.list) if (o.pilot && !o.dead) { const d = Math.hypot(o.p.x - at.x, o.p.z - at.z); if (d < 190) audio.loop(o, 'jet_engine', { at: o.p, d: d * 0.3, vol: 1.1, rate: 1.25 }); }      // the missile somebody flies
  const list = fleet.list.filter((v) => (v.K.air ? v.shown || v.state === 'fall' : v.live && !v.K.still) && v.driver).map((v) => [v, Math.hypot(v.pos.x - at.x, v.pos.z - at.z)]).filter((q) => q[1] < (q[0].K.air ? 190 : 95)).sort((a, b) => a[1] - b[1]).slice(0, 5);
  for (const [v, d] of list) { const K = v.K; if (K.air) { const on = v.I.gas > 0 ? 1 : v.I.gas < 0 ? -0.4 : 0, me_ = d < 2 || you?.s?.ride === v; v.rev_ = (v.rev_ ?? 0) + (on + Math.max(0, -v.vy) * 0.03 - (v.rev_ ?? 0)) * 0.06; audio.loop(v, own(audio, K, K.heli ? 'rotor' : 'engine', engineOf(K)), { at: v.pos, d: me_ ? 9 : d * 0.42, vol: 0.85 + 0.2 * v.rev_, rate: (K.job === 'fighter' ? 1.06 : 0.95) + 0.13 * v.rev_ }); const now = v.M.now, B = burstOf(audio, K); if (B && now - (v.fired ?? -9) < 0.16) audio.loop((v.snd ||= { gun: {}, lock: {} }).gun, B, { at: v.pos, d: me_ ? 4 : d * 0.4, vol: 1, rate: 1 });
      const by = flybyOf(K); if (by && !me_ && d < 46 && now > (v.byT ?? 0)) { v.byT = now + 7; audio.play(by, { at: v.pos }); }
      extras(v, audio, d, me_, on, B, now); if (me_ && K.load?.seek) { const T = v.find?.(); v.lookT = T ? (v.lookT || 0) + 1 / 60 : 0; if (T) audio.loop((v.snd ||= { gun: {}, lock: {} }).lock, v.lookT > 1 ? 'locked_on' : 'looking_lock_on', { at: v.pos, d: 0, vol: 0.7, rate: 1 }); }
      if (K.siren && v.vy < -7) audio.loop(v.box, 'stuka_siren', { at: v.pos, d: d * 0.4, vol: 0.9, rate: clamp(0.75 - v.vy * 0.017, 0.8, 1.25) }); continue; } const go = clamp01(Math.abs(v.v) / K.road), push = clamp01(Math.hypot(v.I.mx, v.I.mz)), turn = Math.abs(v.spin); v.rev_ = (v.rev_ ?? 0) + ((0.25 * push + 0.75 * go + (K.tank ? 0.25 * turn : 0)) - (v.rev_ ?? 0)) * 0.12; audio.loop(v, own(audio, K, 'engine', /bastion/.test(K.id) ? 'aatank' : K.tank ? 'tank_engine' : 'jeep_engine'), { at: v.pos, d, vol: 0.4 + 0.6 * v.rev_, rate: 0.82 + 0.5 * v.rev_ }); if (K.dive && v.dived && audio.mine.typexxi_sonar_ping && v.M.now > (v.ping || 0)) { v.ping = v.M.now + 8; if (d < 45) audio.play('typexxi_sonar_ping', { at: v.people.some((s) => s.human) ? null : v.pos }); } if (K.tank && !/^btr/.test(K.id)) audio.loop(v.box, own(audio, K, 'engine', null) && audio.mine.tracks_clank ? 'tracks_clank' : 'tank_tracks', { at: v.pos, d, vol: clamp01(go * 1.4 + turn * 0.6), rate: 0.7 + 0.5 * go }); }
  audio.sweep();
}

/** The pointer over open water lies on the surface, not on the sea floor the ray reaches under it. */
export function onSea(p, cam) { if (p.y >= WATER) return; if (!cam) { p.y = WATER; return; } const c = cam.position, k = (WATER - c.y) / (p.y - c.y || -1); if (k > 0 && k < 1) p.set(c.x + (p.x - c.x) * k, WATER, c.z + (p.z - c.z) * k); }
const held = (input, a, b) => (input.held(a) || input.held(b) ? 1 : 0);
/** Nobody falls out of a plane by accident: the first press only asks. */
function leave(v, s, war, p) { const now = war.match.now; if (v.K.chute) return true; if (v.K.air && v.live && !v.down && !(now - (p.jumpT ?? -9) < 2)) { p.jumpT = now; war.of(s)?.hud.note('Press E again to jump', '', 1.6); return true; } p.jumpT = -9; v.out(s); return true; }

/** Your hands on a vehicle: called by the player in place of walking. */
export function steer(player, input, war, calling = false) {
  const s = player.s, v = s.ride, K = v.K, S = K.seats[s.seat], I = v.I, w = v.mounts[s.seat]; if (input.hit('KeyE') && leave(v, s, war, player)) return; if (!calling && input.slot >= 0 && !player.spy?.modes) v.swap(s, input.slot); if (s.ride !== v) return;
  // On the gunship: she flies herself. Left button fires, 1, 2 and 3 are the guns, the right button says what to circle.
  if (K.orbit) { if (v.commander === s) I.circle = (input.aim && !input.pad) || input.held('KeyF') || (input.tap && input.button === 2) ? (v.ring_ ||= V()).copy(player.cursor) : null; if (player.camera) { if (player.spy?.ship !== v) player.spy = { ship: v, eye: V(), reach: 0, rim: [130, 330], zoom: 0.4 }; const E = player.spy.eye; if (war.world.ghost) E.lerp(v.pos.clone().add(V(-Math.cos(v.yaw) * K.orbit, 0, Math.sin(v.yaw) * K.orbit)), E.x || E.z ? 0.03 : 1); else E.copy(v.center); } }      // somebody else's war: only the plane is known here, the middle follows from it
  if (K.chute) { const r = held(input, 'KeyD', 'ArrowRight') - held(input, 'KeyA', 'ArrowLeft'), u = held(input, 'KeyW', 'ArrowUp') - held(input, 'KeyS', 'ArrowDown'), l = Math.hypot(r, u) || 1; I.mx = (RIGHT.x * r + UPWARD.x * u) / l; I.mz = (RIGHT.z * r + UPWARD.z * u) / l; }
  if (K.heli && S.role === 'drive') {
    // W, A, S, D move it across the screen, it turns to the pointer. Shift is faster, Space or C goes low, G throws flares, L lands.
    if (input.hit('KeyL')) { const r = v.land(); war.of(s)?.hud.note(...{ land: ['Landing', 'L again to stay in the air'], none: ['No flat ground here', 'Try an open place: a field, a road, a square'], stop: ['Staying up', ''], up: ['Taking off', ''] }[r], 2.2); }
    const r = held(input, 'KeyD', 'ArrowRight') - held(input, 'KeyA', 'ArrowLeft'), u = held(input, 'KeyW', 'ArrowUp') - held(input, 'KeyS', 'ArrowDown'), p = player.sky, dx = p.x - v.pos.x, dz = p.z - v.pos.z; I.mx = RIGHT.x * r + UPWARD.x * u; I.mz = RIGHT.z * r + UPWARD.z * u; I.way = Math.hypot(dx, dz) > 3 ? Math.atan2(-dx, -dz) : v.yaw; I.wheel = 0;
    I.gas = held(input, 'ShiftLeft', 'ShiftRight'); I.low = input.held('KeyC') || (input.held('Space') && !input.pad); I.fire = player.shoot || (input.tap && input.button === 0); I.mg = (input.aim && !input.pad) || (input.tap && input.button === 2) || input.held('KeyF'); I.drop = input.held('KeyG'); I.flare = input.held('KeyV'); v.aim.copy(player.cursor); if (!player.mark) onSea(v.aim, player.camera); v.eye = player.mark; if (input.hit('KeyR')) v.gun.reload(); return;
  }
  if (K.air && S.role === 'drive') {
    // One way to fly at a time. Mouse (the first): the plane flies to the pointer. Keys: A and D turn, the pointer only aims the guns. B swaps.
    // Either way W or Shift is full power, S throttles back, Space or C goes low.
    const fly = (player.fly ||= { keys: !!player.camera && FLY.keys, told: null }); if (input.hit('KeyB')) { fly.keys = !fly.keys; if (player.camera) try { localStorage.setItem('nml-fly', fly.keys ? 'keys' : 'mouse'); } catch { /* private window: for this game only */ } fly.told = null; }
    if (fly.told !== v) { fly.told = v; war.hud?.note(fly.keys ? 'Flying with the keys' : 'Flying with the mouse', fly.keys ? 'A and D turn, the mouse aims the guns. B: fly with the mouse' : 'The plane follows the pointer. B: fly with A and D', 3.5); }
    // L: wheels out, to land on a runway. Once down, A and D steer it as well.
    if (K.jet && input.hit('KeyL')) { const r = v.land?.() || 'none'; war.of(s)?.hud.note(...{ gear: ['Landing gear out', 'Fly to the Runway marker, line up with the strip and hold S to slow down. L again to stay up'], none: ['No runway on this map', 'Jets can land on Amber Coast'], stop: ['Landing gear in', 'Staying up'], roll: ['On the ground', 'Hold W to take off'] }[r], r === 'gear' ? 5 : 2.2); }
    const p = player.sky, dx = p.x - v.pos.x, dz = p.z - v.pos.z, t = v.down ? held(input, 'KeyA', 'ArrowLeft') - held(input, 'KeyD', 'ArrowRight') : 0; if (fly.keys || t) { I.way = v.yaw; I.wheel = held(input, 'KeyA', 'ArrowLeft') - held(input, 'KeyD', 'ArrowRight'); } else { I.way = Math.hypot(dx, dz) > 11 ? Math.atan2(-dx, -dz) : v.yaw; I.wheel = 0; } I.gas = held(input, 'ShiftLeft', 'ShiftRight') || held(input, 'KeyW', 'ArrowUp') ? 1 : held(input, 'KeyS', 'ArrowDown') ? -1 : 0;
    I.low = input.held('KeyC') || (input.held('Space') && !input.pad); I.fire = player.shoot || (input.tap && input.button === 0); I.mg = (input.aim && !input.pad) || (input.tap && input.button === 2) || input.held('KeyF'); I.drop = input.held('KeyG'); I.flare = input.held('KeyV'); v.aim.copy(player.cursor); if (!player.mark) onSea(v.aim, player.camera); v.eye = player.mark; if (input.hit('KeyR')) v.gun.reload(); return;
  }
  if (K.boat && S.role === 'drive') {
    // W ahead, S astern, A and D the rudder, Space stops her. Left button: the main guns at the pointer. Right button or F: a torpedo. C dives.
    const r = held(input, 'KeyD', 'ArrowRight') - held(input, 'KeyA', 'ArrowLeft'); I.hand = true; I.gas = held(input, 'KeyW', 'ArrowUp') - held(input, 'KeyS', 'ArrowDown'); I.wheel = -r; I.stop = input.held('Space') && !input.pad; I.guns = input.fire || (input.tap && input.button === 0); I.fire = (input.aim && !input.pad) || input.held('KeyF') || (input.tap && input.button === 2); I.fix = input.held('KeyR'); if (I.fix) { I.gas = I.wheel = 0; I.stop = true; }      // the hands are busy with the hole: she stops and is repaired
    if (K.dive && input.hit('KeyC')) { I.dive = !I.dive; war.hud?.note(I.dive ? 'Diving' : 'Surfacing', I.dive ? 'Guns and planes cannot see you. Torpedoes still fire' : 'The deck gun works again', 2.2); } v.aim.copy(player.cursor); onSea(v.aim, player.camera);
    if (v.vls) { const t = (input.aim && !input.pad) || (input.tap && input.button === 2); I.missile = t; I.fire = !!v.torps && input.held('KeyF'); if (!v.torps && input.held('KeyF')) I.missile = true; I.mark = v.fleet.missiles.find(s.team, v.aim, v.pos, v.vls.D, 34, player.mark); } if (player.spy) I.guns = I.fire = I.missile = false; return;      // in the target view mortar.js has the trigger
  }
  if (S.role === 'drive') {
    const r = (input.held('KeyD') || input.held('ArrowRight') ? 1 : 0) - (input.held('KeyA') || input.held('ArrowLeft') ? 1 : 0), u = (input.held('KeyW') || input.held('ArrowUp') ? 1 : 0) - (input.held('KeyS') || input.held('ArrowDown') ? 1 : 0); I.hand = true; I.gas = u; I.wheel = -r; I.stop = input.held('Space') && !input.pad; I.fwd = false; I.face = null; I.fix = input.held('KeyR'); if (I.fix) I.gas = I.wheel = 0; I.mx = -Math.sin(v.yaw) * I.gas; I.mz = -Math.cos(v.yaw) * I.gas;
    if (K.tank) { if (input.hit('KeyG')) v.veil(); I.mg = (input.aim && !input.pad) || input.held('KeyF'); I.fire = input.fire || (input.tap && input.button === 0); v.aim.copy(player.cursor); if (K.swim) onSea(v.aim, player.camera); if (!player.target && !player.mark && !I.mg && v.aim.y > WATER) v.aim.y = player.ground.y + 0.3; if (v.coax?.D.guided) I.mark = v.fleet.missiles.find(s.team, v.aim, v.pos, v.coax.D, 20, player.mark); }
  } else { const D = v.arms[s.seat]?.D; w.at.copy(player.cursor); if (K.boat) onSea(w.at, player.camera); if (D?.mode === 'semi') { if (input.tap && input.button === 0) w.fire = true; } else w.fire = player.shoot; if (input.hit('KeyR')) v.arms[s.seat]?.reload(); }
}
