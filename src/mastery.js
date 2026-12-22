// Mastery: every gun, every vehicle and two jobs on foot have five steps. Points come from the work the thing is made for, not only from kills.
// The host counts them in the war (match.did in war/main.js), here they are kept. The first four steps are seen as rings on the barrel or bars on
// the side, the fifth is a gold version that no crate holds. It only changes how things look.
const KEY = 'war-mastery', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, write = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* private window: nothing is kept */ } };
export const STEPS = [100, 400, 1000, 2200, 4000], NAMES = ['', 'Used to it', 'Skilled', 'Experienced', 'Expert', 'Master'], BONUS = 50, MOST = 500;
export const stepOf = (n) => STEPS.filter((s) => n >= s).length;

/** The guns: [id, name, era, what it is]. The vehicles are listed in hub.js. */
export const GUNS = [
  ['ww2_mp40', 'Sub 40', 'old', 'Submachine gun'], ['ww2_thompson_m1928', 'Drum Sub 28', 'old', 'Submachine gun'], ['ww2_gewehr_43', 'Semi Rifle 43', 'old', 'Semi-automatic rifle'], ['ww2_m1_garand', 'Semi Rifle M1', 'old', 'Semi-automatic rifle'],
  ['lmg_mg42', 'Belt Gun 42', 'old', 'Machine gun'], ['ww2_browning_bar', 'Auto Rifle 18', 'old', 'Light machine gun'], ['ww2_kar98k', 'Bolt Rifle 98', 'old', 'Bolt-action rifle'], ['ww2_lee_enfield_no4', 'Bolt Rifle Mk4', 'old', 'Bolt-action rifle'],
  ['hist_walther_p38', 'Pistol P8', 'old', 'Pistol'], ['lnch_panzerfaust_60', 'Fist Rocket', 'old', 'Rocket'], ['lnch_bazooka', 'Tube Rocket', 'old', 'Rocket'],
  ['rifle_ak47_akm', 'Rifle K47', 'modern', 'Assault rifle'], ['rifle_m4a1_sopmod', 'Carbine R4', 'modern', 'Assault rifle'], ['smg_hk_mp5a3', 'SMG M5', 'modern', 'Submachine gun'], ['lmg_m249_saw', 'Squad Gun', 'modern', 'Machine gun'], ['sniper_ai_awm', 'Long Rifle AW', 'modern', 'Sniper rifle'],
  ['rifle_scar_l_mk16', 'Rifle S16', 'modern', 'Assault rifle'], ['smg_kriss_vector', 'SMG V45', 'modern', 'Submachine gun'], ['lmg_pkm', 'Belt Gun PK', 'modern', 'Machine gun'], ['sniper_barrett_m82a1', 'Heavy Rifle .50', 'modern', 'Sniper rifle'],
  ['rifle_qbz192', 'Rifle Q19', 'modern', 'Assault rifle'], ['rifle_akb15', 'Rifle K15', 'modern', 'Assault rifle'], ['rifle_troy_par', 'Pump Rifle TR', 'modern', 'Pump-action rifle'], ['sniper_ba50', 'Bolt Rifle .50', 'modern', 'Sniper rifle'],
  ['pistol_m1911a1', 'Pistol M11', 'both', 'Pistol'], ['lnch_rpg7', 'Rocket Tube R7', 'modern', 'Rocket'], ['lnch_fim92_stinger', 'Homing Launcher', 'modern', 'Rocket'],
];
export const JOBS = [['medic', 'Medic', 'both', 'Healing and getting soldiers back on their feet'], ['support', 'Engineer', 'both', 'Repairs and ammunition for others']];
/** What pays, by kind: g gun, r rocket, t armed vehicle, l carrier, medic, support. */
export const PAYS = { g: 'Points for enemies taken out, assists, pinning them down and defending places.', r: 'Points for damage to vehicles and for destroying them.', t: 'Points for damage, for what you destroy, for enemies taken out and for defending places.', c: 'Points for every soldier you bring to a place, and for what you do on the way.', medic: 'Points for treating wounds and for getting soldiers back on their feet.', support: 'Points for repairs and for ammunition you give to others.' };
const EACH = { kill: 10, guard: 5, assist: 5, pin: 2, dent: 40, wreck: 30, hold: 0.3, lift: 15, near: 0.2 }, HAND = { heal: ['medic', 10], revive: ['medic', 25], mend: ['support', 30], supply: ['support', 5] };
const ground = new Set(GUNS.map((g) => g[0]));
/** A vehicle's name without its side: hornet_1 is a hornet. */
export const plain = (id) => String(id).replace(/_[01]$/, '');
/** Who gets how many points for a deed: [id, points] or null. `ride`: what you sit in, `held`: the gun in your hands, `cause`: what did it, if known. */
export const share = (what, n, ride, held, cause) => { const H = HAND[what]; if (H) return [H[0], H[1] * n]; const each = EACH[what]; if (!each) return null; let id = null; if (cause?.id && ground.has(cause.id)) id = cause.id; else if (ride) id = ride.rails ? null : plain(ride.id); else if (!cause && what !== 'hold' && what !== 'lift' && what !== 'near') id = ground.has(held) ? held : null; return id ? [id, each * n] : null; };

export const points = () => read().pts || {};
/** The round is over for you: keeps the points. Gives what went up: [{ id, step, n }]. */
export const settle = (got) => { const o = read(), up = [], P = (o.pts ||= {}); for (const [id, n] of Object.entries(got || {})) { const was = P[id] || 0, now = (P[id] = Math.round((was + Math.min(MOST, Math.max(0, +n || 0))) * 10) / 10), s = stepOf(now); if (s > stepOf(was)) up.push({ id, step: s, n: now }); } write(o); return up; };
/** Where one stands: { n, step, from, to } and whether its gold version is worn. */
export const standing = (id) => { const o = read(), n = o.pts?.[id] || 0, step = stepOf(n); return { n: Math.floor(n), step, from: STEPS[step - 1] || 0, to: STEPS[step] || 0, gold: step === 5 && !o.off?.[id] }; };
export const gild = (id, on) => { const o = read(); (o.off ||= {})[id] = on ? 0 : 1; write(o); };
/** What others see: { id: step }. With the gold version put away, the four rings stay. */
export const shown = () => { const o = read(), out = {}; for (const [id, n] of Object.entries(o.pts || {})) { const s = stepOf(n); if (s) out[id] = s === 5 && o.off?.[id] ? 4 : s; } return Object.keys(out).length ? out : null; };
/** The same from somebody else's computer: only what can exist. */
export const checked = (m) => { const L = Object.entries(m && typeof m === 'object' ? m : {}).filter(([k, n]) => /^[a-z0-9_]{2,24}$/.test(k) && Number.isInteger(n) && n > 0 && n <= 5).slice(0, 90); return L.length ? Object.fromEntries(L) : null; };

// --- how it looks (war/coat.js paints it) ----------------------------------------------------------------------------------------------------
const GOLD = { g: { a: '#c0903c', b: '#33201a', p: 'metal', m: 0.92, r: 0.27 }, v: { a: '#a97f36', m: 0.8, r: 0.36 } };
export const HELMETS = { medic: { id: 'x-medic', kind: 'helmet', grade: 2, name: 'Medic', look: { a: '#dfe0da', b: '#c8942f', p: 'band' }, fin: null }, support: { id: 'x-support', kind: 'helmet', grade: 2, name: 'Engineer', look: { a: '#2b2d2c', b: '#c8942f', p: 'band' }, fin: null } };
const kept = new WeakMap();
/** What a gun or vehicle wears: `base` from the crates, with the rings of its step, or gold. The same answer is the same object. */
export const finish = (kit, id, base = null) => {
  id = plain(id); const n = kit?.m?.[id] || 0; if (!n) return base; let M = kept.get(kit); if (!M) kept.set(kit, (M = new Map())); const was = M.get(id); if (was && was.of === base) return was;
  const it = n === 5 ? { id: 'gold', kind: base?.kind, look: ground.has(id) ? GOLD.g : GOLD.v, fin: null, rings: 0, gold: true, of: base } : { ...(base || { id: 'plain', look: null, fin: null }), rings: n, of: base }; M.set(id, it); return it;
};

/** Tells during the battle when a step is reached. */
export class Watch {
  constructor() { this.at = null; }
  look(got) { const P = points(), out = [], now = {}; for (const [id, n] of Object.entries(got || {})) now[id] = stepOf((P[id] || 0) + Math.min(MOST, n)); if (this.at) for (const id in now) if (now[id] > (this.at[id] ?? stepOf(P[id] || 0)) && !this.told?.has(id + now[id])) { (this.told ||= new Set()).add(id + now[id]); out.push({ kind: 'mastery', id, step: now[id] }); } this.at = now; return out; }
}
