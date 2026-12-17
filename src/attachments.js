import * as THREE from 'three';
import { VERTICAL } from './weapons.js';

// Parts you can put on a gun. Each one gives something and costs something, and a gun takes one of each slot.
// fit() returns the numbers that change; the gun's own data is never touched, since the enemy uses the same guns.
const less = (v, k) => Math.round(v * k);
export const SLOT_NAMES = { muzzle: 'Muzzle', optic: 'Sight', under: 'Under the barrel', mag: 'Magazine' };
export const ATTACHMENTS = {
  suppressor: { slot: 'muzzle', name: 'Suppressor', good: 'Shots no longer give you away', bad: '10% less damage, shorter range', fit: (D) => ({ quiet: true, noise: less(D.noise || 45, 0.3), flash: D.flash * 0.2, dmg: less(D.dmg, 0.9), falloff: less(D.falloff || 25, 0.8) }) },
  reddot: { slot: 'optic', name: 'Red dot', good: 'Tighter aim, gun comes up faster', bad: 'Narrower view while aiming', fit: () => ({ aimed: 0.65, quick: 1.3, aimHalf: 0.64 }) },
  scope: { slot: 'optic', name: 'Combat scope', good: 'See and hit further while aiming', bad: 'Much narrower view, slower to aim', fit: () => ({ aimed: 0.45, quick: 0.7, aimHalf: 0.46, aimReach: 42, lean: 0.8 }) },
  grip: { slot: 'under', name: 'Foregrip', good: '30% less kick', bad: 'Slower to aim', fit: (D) => ({ kick: 0.7, bloom: D.bloom * 0.75, slowAim: 0.82 }) },
  bipod: { slot: 'under', name: 'Bipod', good: 'Rock steady while crouched and still', bad: 'You move 7% slower', fit: (D) => ({ bipod: true, move: (D.move || 1) * 0.93 }) },
  bigmag: { slot: 'mag', name: 'Large magazine', good: 'Half as many rounds again', bad: 'Reloads take 20% longer', fit: (D) => ({ mag: Math.ceil(D.mag * 1.5), reloadPace: 1 / 1.2 }) },
};

// Where each part sits, in gun space: [x, y, z], on a moving part where it needs one. suppressor and bigmag: size.
const MOUNTS = {
  rifle_m4a1_sopmod: { suppressor: 1, reddot: { at: [0, 0.089, 0.03] }, scope: { at: [0, 0.089, 0.012] }, grip: { at: [0, 0.026, -0.15] }, bipod: { at: [0, 0.028, -0.09] }, bigmag: 1.32 },
  rifle_ak47_akm: { suppressor: 1, reddot: { at: [0, 0.078, 0.06] }, scope: { at: [0, 0.078, 0.085] }, grip: { at: [0, 0.01, -0.145] }, bipod: { at: [0, 0.009, -0.08] }, bigmag: 1.3 },
  smg_hk_mp5a3: { suppressor: 0.86, reddot: { at: [0.004, 0.087, 0.01] }, scope: { at: [0.004, 0.087, -0.02] }, grip: { at: [0.004, 0.038, -0.165] }, bigmag: 1.35 },
  lmg_m249_saw: { suppressor: 1.1, reddot: { at: [0, 0.105, 0.06], on: 'Top_Cover' }, scope: { at: [0, 0.105, 0.06], on: 'Top_Cover' } },
  sg_remington_870_tact: { suppressor: 1.1, reddot: { at: [0, 0.094, 0.02] }, grip: { at: [0, 0.034, -0.16], on: 'Pump' } },
  pistol_m1911a1: { suppressor: 0.62, bigmag: 1.35 },
  pistol_desert_eagle_50: { reddot: { at: [0, 0.073, 0.02], on: 'Slide', size: 0.8 }, bigmag: 1.3 },
  sniper_ai_awm: { suppressor: 1.15, bigmag: 1.35 },
};

/** Which parts this gun takes, by slot: { muzzle: ['suppressor'], optic: ['reddot', 'scope'], ... } */
export function options(id) { const out = {}; for (const k in MOUNTS[id] || {}) (out[ATTACHMENTS[k].slot] ||= []).push(k); return out; }
/** Keeps only choices that exist and fit: { gunId: { slot: part } }. */
export function cleanFits(o) {
  const out = {}; for (const id in MOUNTS) { const opt = options(id), f = {}; for (const s in opt) if (opt[s].includes(o?.[id]?.[s])) f[s] = o[id][s]; if (Object.keys(f).length) out[id] = f; } return out;
}
/** The gun's data with everything on it counted in. */
export function fitted(base, fit = {}) {
  const D = { ...base, base }, M = MOUNTS[base.id] || {}; for (const s in fit) Object.assign(D, ATTACHMENTS[fit[s]].fit(D));
  if (D.kick) { const r = D.recoil; D.recoil = { back: r.back * D.kick, up: r.up * D.kick, side: r.side * D.kick, cam: r.cam * D.kick }; }
  if (fit.under === 'grip' && M.grip) { const [x, y, z] = M.grip.at, on = base.lhand.part; D.lhand = { ...VERTICAL, ...(on ? { part: on, at: [0, -0.07, 0] } : { at: [x, y - 0.04, z] }) }; }
  if (fit.under === 'bipod') D.lhand = { ...base.lhand, at: [base.lhand.at[0], base.lhand.at[1] - 0.018, base.lhand.at[2]] };
  return D;
}

/** Puts the models on. Can be called again with other choices: what was there before comes off first. */
export function dress(gun, fit, models) {
  const base = gun.def.base || gun.def, M = MOUNTS[base.id] || {}, P = gun.parts; for (const o of gun.extras || []) o.removeFromParent(); gun.extras = []; gun.longer = 0;
  gun.bare ||= { muzzle: gun.sockets.Muzzle.clone(), mag: base.magPart && P[base.magPart] ? { pos: P[base.magPart].pos.clone(), center: P[base.magPart].center.clone() } : null }; gun.sockets.Muzzle.copy(gun.bare.muzzle);
  if (gun.bare.mag) { const m = P[base.magPart]; m.node.scale.y = 1; m.pos.copy(gun.bare.mag.pos); m.center.copy(gun.bare.mag.center); m.node.position.copy(m.pos); }
  gun.def = fitted(base, fit);
  const add = (k, at, size, on) => {
    const o = models[k].clone(), p = on && P[on]; o.position.set(...at); if (p) o.position.sub(p.pos); o.scale.setScalar(size); (p ? p.node : gun.group.children[0]).add(o); gun.extras.push(o);
    o.traverse((m) => { if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.material.envMapIntensity = 2.1; if (/glass/i.test(m.material.name)) { m.material.transparent = true; m.castShadow = false; } });
  };
  for (const s in fit) {
    const k = fit[s], m = M[k];
    if (k === 'suppressor') { const z = gun.bare.muzzle.clone(); z.z += 0.022; add(k, z.toArray(), m); gun.longer = 0.285 * m - 0.022; gun.sockets.Muzzle.z -= gun.longer; }
    else if (k === 'bigmag') {                                                    // longer downwards: the top stays in the well
      const p = P[base.magPart], b = new THREE.Box3(); p.node.updateMatrixWorld(true); const inv = p.node.matrixWorld.clone().invert(); p.node.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld.clone().premultiply(inv))); } });
      p.node.scale.y = m; p.pos.y -= b.max.y * (m - 1); p.center.y = p.center.y * m; p.node.position.copy(p.pos);
    } else add(k, m.at, m.size || 1, m.on);
  }
  return gun;
}
