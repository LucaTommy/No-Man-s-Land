// Experience, levels and ranks. The war adds to them at the end of a round (war/letter.js shows it), the lobby reads them. The numbers are
// explained in docs/rewards-plan.md. Rewards never make anybody stronger.
const KEY = 'war-xp', TOP = 50;

/** XP from this level to the next: quick at first, then a slowly rising curve. */
export const need = (n) => Math.round(400 + 60 * (n - 1) + 2.5 * Math.max(0, n - 10) ** 2);
/** Where so much experience puts you: { level, have, need }. At the top `need` is 0. */
export const levelOf = (xp) => { let n = 1, left = Math.max(0, xp | 0); while (n < TOP && left >= need(n)) left -= need(n++); return { level: n, have: n < TOP ? left : 0, need: n < TOP ? need(n) : 0 }; };

const RANKS = [[1, 'Recruit'], [3, 'Private'], [6, 'Private First Class'], [9, 'Corporal'], [12, 'Sergeant'], [15, 'Staff Sergeant'], [18, 'Master Sergeant'], [22, 'Second Lieutenant'], [26, 'First Lieutenant'], [30, 'Captain'], [34, 'Major'], [38, 'Lieutenant Colonel'], [42, 'Colonel'], [46, 'Brigadier General'], [48, 'Major General'], [50, 'General']];
export const rankOf = (level) => RANKS.findLast(([n]) => level >= n)[1];

/** The same in short, in front of a name. */
const SHORT = ['Rct.', 'Pvt.', 'Pfc.', 'Cpl.', 'Sgt.', 'SSgt.', 'MSgt.', '2nd Lt.', '1st Lt.', 'Capt.', 'Maj.', 'Lt. Col.', 'Col.', 'Brig. Gen.', 'Maj. Gen.', 'Gen.'];
export const titleOf = (level) => SHORT[RANKS.findLastIndex(([n]) => level >= n)] || '';
/** A level that came from another computer: 0 when there is none. */
export const checkedLevel = (n) => (Number.isFinite(n) ? Math.max(0, Math.min(TOP, Math.floor(n))) : 0);

export const total = () => { try { const n = JSON.parse(localStorage.getItem(KEY))?.xp; return Number.isFinite(n) && n > 0 ? n : 0; } catch { return 0; } };
export const earn = (xp) => { const was = total(), now = was + Math.max(0, Math.round(xp)); try { localStorage.setItem(KEY, JSON.stringify({ xp: now })); } catch { /* private window: nothing is kept */ } return { was, now }; };

/** What each deed is worth, how it is called in the letter, and the most it can bring in one round. */
export const WORTH = {
  take: [50, 'Places taken'], charge: [50, 'Charges set or defused'], job: [75, 'Squad jobs done'], hold: [0.5, 'Places defended', 150],
  kill: [10, 'Enemies taken out'], guard: [5, 'Stopped while defending'], assist: [5, 'Assists'], pin: [2, 'Enemies pinned down', 100],
  dent: [40, 'Damage to vehicles'], wreck: [40, 'Vehicles destroyed'], mend: [30, 'Vehicles repaired', 150], supply: [5, 'Soldiers resupplied', 100],
  heal: [10, 'Wounds treated', 150], revive: [25, 'Soldiers revived'], lift: [10, 'Soldiers brought to the front', 120], spot: [2, 'Enemies pointed out', 40],
};
const COUNTED = new Set(['take', 'charge', 'job', 'kill', 'guard', 'assist', 'pin', 'wreck', 'supply', 'revive', 'lift', 'spot']);      // the others are seconds or shares: no number in the letter
/** The lines of the letter, the biggest first: [name, how many or 0, XP]. `part`: how much of the round you were there; `won` is null for whoever leaves before the end. */
export const tally = (deeds, part, won) => {
  const L = Object.entries(WORTH).map(([k, [each, name, most = Infinity]]) => [name, COUNTED.has(k) ? Math.floor(deeds[k] || 0) : 0, Math.round(Math.min(most, (deeds[k] || 0) * each))]).filter((r) => r[2] > 0).sort((a, b) => b[2] - a[2]);
  if (won !== null) { L.unshift(['The battle fought', 0, Math.round(200 * Math.min(1, part * 1.1))]); if (won) L.splice(1, 0, ['The battle won', 0, 150]); } return L;
};
