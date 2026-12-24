import oldTown from './old-town.json';
import meridian from './port-meridian.json';
import cape from './cape-anvil.json';
import amber from './amber-coast.json';
import dustline from './dustline.json';
import fjord from './fjord.json';
import oneDay from './one-day.js';
import drownedTown from './drowned-town.js';
import hollow from './hollow-mountain.js';
import ironIsland from './iron-island.js';
import { MODERN } from '../era.js';

// Every battlefield is one file in this folder: where the places, roads, river and trenches are, and what stands there. README.md
// explains the fields. One map is loaded with the page; ?map=<id> in the address picks another one.

export const MAPS = { [oldTown.id]: oldTown, [meridian.id]: meridian, [cape.id]: cape, [amber.id]: amber, [dustline.id]: dustline, [fjord.id]: fjord, [oneDay.id]: oneDay, [drownedTown.id]: drownedTown, [hollow.id]: hollow, [ironIsland.id]: ironIsland };
let want = null; try { want = new URLSearchParams(globalThis.location?.search || '').get('map'); } catch { /* no address: the first map */ }
export const MAP = MAPS[want] || (MODERN ? meridian : oldTown);          // the modern war is fought in the city

/** Says what is wrong with a map file, in words, before anything is built from it. */
export function check(M, pieces) {
  const bad = [], ids = new Set(M.places.map((p) => p.id)), out = (x, z) => Math.abs(x) > M.size[0] / 2 || Math.abs(z) > M.size[1] / 2, kinds = ['house', 'piece', 'street', 'blocks', 'scatter', 'ring', 'mill'];
  if (M.size.some((s) => s % 64)) bad.push('the size must be a multiple of 64 m'); if (ids.size !== M.places.length) bad.push('two places share a letter'); if (M.bases.length !== 2) bad.push('there must be two headquarters');
  for (const p of [...M.places, ...M.bases]) if (out(p.x, p.z)) bad.push(`${p.name} is outside the map`); for (const r of M.roads) if (r.p.length < 2) bad.push('a road needs at least two points');
  M.build.forEach((s, i) => { const at = `step ${i + 1} (${s.do})`; if (!kinds.includes(s.do)) bad.push(`${at} is not something I can build`); if (!ids.has(s.by)) bad.push(`${at} belongs to a place that does not exist: ${s.by}`); const n = typeof s.names === 'string' ? M.sets[s.names] : s.names || (s.name ? [s.name] : []); if (!n) bad.push(`${at} uses a set that does not exist: ${s.names}`); else for (const k of n) if (!pieces[k]) bad.push(`${at}: there is no piece called ${k}`); });
  if (bad.length) throw new Error(`The map "${M.name}" cannot be built: ${bad.join('; ')}`);
}
