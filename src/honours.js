// Daily orders and medals: what they ask, and what you have. The war counts deeds (match.did in war/main.js); here they become something.
// Three orders a day, the same for everybody; whatever you did for one stays when the round ends. A medal is for something rare in one
// round, and turns from bronze into silver and gold when you do it again. Nothing here makes anybody stronger.
const KEY = 'war-honours', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, write = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* private window: nothing is kept */ } };
export const PAY = { order: 150, day: 200, medal: 100, again: 25 };

/** [id, what to do, deed, how many, only on this map]. One of each list a day: attack or hold, help others, and one that belongs to a map. */
const FIGHT = [['take', 'Take five places', 'take', 5], ['hold', 'Defend places for two minutes', 'hold', 120], ['kill', 'Take out fifteen enemies', 'kill', 15], ['wreck', 'Destroy two vehicles', 'wreck', 2], ['guard', 'Stop five enemies near a place you hold', 'guard', 5], ['win', 'Win a round', 'won', 1]];
const HELP = [['revive', 'Get three soldiers back on their feet', 'revive', 3], ['mend', 'Repair as much as a whole vehicle', 'mend', 1], ['lift', 'Bring four soldiers to the front', 'lift', 4], ['supply', 'Resupply five soldiers', 'supply', 5], ['job', 'Finish two squad jobs', 'job', 2], ['assist', 'Help to take out eight enemies', 'assist', 8]];
const PLACE = [['bridge', 'Blow up a bridge in Old Town', 'bridge', 1, 'old-town'], ['ship', 'Sink a ship at Cape Anvil', 'ship', 1, 'cape-anvil'], ['station', 'Drive the train into a station', 'station', 1, 'fjord'], ['zones', 'Take three hot zones in Port Meridian', 'take', 3, 'port-meridian'], ['charge', 'Plant or defuse a charge on Amber Coast', 'charge', 1, 'amber-coast'], ['tanks', 'Destroy two tanks at Dustline', 'tank', 2, 'dustline'], ['machine', 'Break or repair a machine in One Day', 'charge', 1, 'one-day'], ['hollow', 'Destroy the gun, blow up the flak or take a gate in The Hollow Mountain', 'charge', 1, 'hollow-mountain'], ['deck', 'Start the lifts, take a catapult or blow up a deck gun on Iron Island', 'charge', 1, 'iron-island'], ['water', 'Turn a wheel, bring in the barge or take a watchtower in The Drowned Town', 'charge', 1, 'drowned-town']];

/** Medals for one round: [id, name, how, test]. They count at 1, 5 and 20 times. */
const D = (k, n) => (d) => (d[k] || 0) >= n;
export const MEDALS = [
  ['spear', 'Spearhead', 'Help to take five places in one round', D('take', 5)], ['rock', 'The Rock', 'Defend places for two minutes in one round', D('hold', 120)],
  ['row', 'Untouchable', 'Take out ten enemies in one life', D('row', 10)], ['long', 'Long Shot', 'On foot, take out an enemy more than 70 metres away', D('far', 70)],
  ['tank', 'Tank Hunter', 'Destroy three tanks in one round', D('tank', 3)], ['air', 'Sky Sweeper', 'Bring down three aircraft in one round', D('plane', 3)],
  ['ship', 'Shipbreaker', 'Sink two ships in one round', D('ship', 2)], ['sap', 'Sapper', 'Blow up a bridge, or set or defuse two charges, in one round', (d) => d.bridge >= 1 || d.charge >= 2],
  ['angel', 'Guardian Angel', 'Get four soldiers back on their feet in one round', D('revive', 4)], ['oil', 'Oil and Steel', 'Repair as much as three whole vehicles in one round', D('mend', 3)],
  ['ferry', 'Ferryman', 'Bring eight soldiers to the front in one round', D('lift', 8)], ['odds', 'Against the Odds', 'Win a round after being far behind', (d) => d.won && d.behind],
  ['old-town', 'Old Town Cross', 'Win a round in Old Town'], ['cape-anvil', 'Anvil Star', 'Win a round at Cape Anvil'], ['fjord', 'Fjord Cross', 'Win a round in Operation Fjord'],
  ['port-meridian', 'Meridian Star', 'Win a round in Port Meridian'], ['amber-coast', 'Amber Cross', 'Win a round on Amber Coast'], ['dustline', 'Dustline Star', 'Win a round at Dustline'],
].map(([id, name, how, test]) => ({ id, name, how, test: test || ((d) => d.won && d.map === id), steps: test ? [1, 5, 20] : [1, 5, 15] }));
export const GRADES = ['', 'Bronze', 'Silver', 'Gold'], medal = (id) => MEDALS.find((m) => m.id === id);
/** 0 not earned, 1 bronze, 2 silver, 3 gold. */
export const grade = (m, n) => m.steps.filter((s) => n >= s).length;
export const mine = () => { const M = read().medals || {}; return MEDALS.map((m) => ({ ...m, n: M[m.id] || 0, grade: grade(m, M[m.id] || 0), next: m.steps.find((s) => s > (M[m.id] || 0)) || 0 })); };

const dayOf = (t = new Date()) => Math.floor((t.getTime() - t.getTimezoneOffset() * 60000) / 864e5), stamp = () => dayOf(), row = ([id, text, deed, goal, map]) => ({ id, text, deed, goal, map: map || null });
const today = () => { const o = read(), d = stamp(); if (o.day !== d) { o.day = d; o.done = {}; o.paid = []; } return o; };
/** Today's three: { id, text, deed, goal, map, n, done }. `d`: the deeds of the round you are in. */
export const orders = (d = null) => { const o = today(), k = o.day; return [FIGHT[k % 6], HELP[(k * 5 + 2 + Math.floor(k / 6)) % 6], PLACE[(k * 5 + 1) % 6]].map(row).map((q) => { const paid = o.paid.includes(q.id), n = Math.min(q.goal, (o.done[q.id] || 0) + (d && (!q.map || q.map === d.map) ? d[q.deed] || 0 : 0)); return { ...q, n: paid ? q.goal : n, done: paid || n >= q.goal - 1e-6 }; }); };
export const days = () => read().days || 0;

/** The round is over for you: keeps it all. Gives the lines for the letter and the medals you won. */
export const settle = (d) => {
  const now = orders(d), o = today(), lines = [], won = [], had = o.paid.length; for (const q of now) { if (o.paid.includes(q.id)) continue; if (q.done) { o.paid.push(q.id); lines.push([`Order: ${q.text}`, 0, PAY.order]); } else o.done[q.id] = q.n; }
  if (had < 3 && o.paid.length >= 3) { o.days = (o.days || 0) + 1; lines.push(['All three orders of the day', 0, PAY.day]); } o.medals ||= {};
  for (const m of MEDALS) if (m.test(d)) { const n = (o.medals[m.id] = (o.medals[m.id] || 0) + 1), g = grade(m, n), up = g > grade(m, n - 1); won.push({ ...m, n, grade: g, up }); lines.push([`Medal: ${m.name}`, 0, up ? PAY.medal : PAY.again]); }
  write(o); return { lines, medals: won.sort((a, b) => b.up - a.up || b.grade - a.grade) };
};

/** Tells during the battle, once, when something is done or comes nearer: { kind: 'medal' | 'order' | 'step', ... }. */
export class Watch {
  constructor() { this.told = new Set(); this.at = {}; this.time = 0; }
  look(d) {
    if ((d.time || 0) < this.time - 5) this.told.clear(); this.time = d.time || 0; const out = [], M = read().medals || {};
    for (const q of orders(d)) { const k = `o-${q.id}-${stamp()}`, n = Math.floor(q.n + 1e-6), was = this.at[k]; this.at[k] = q.done ? q.goal : n; if (was === undefined) continue; if (q.done && was < q.goal) out.push({ kind: 'order', ...q }); else if (n > was && q.goal <= 8) out.push({ kind: 'step', ...q, n }); }
    for (const m of MEDALS) if (!this.told.has(m.id) && m.test(d)) { this.told.add(m.id); const n = (M[m.id] || 0) + 1; out.push({ kind: 'medal', ...m, n, grade: grade(m, n), up: grade(m, n) > grade(m, n - 1) }); } return out;
  }
}
/** Where a medal stands in the picture public/medals.webp: a style for an element. */
export const face = (id, g) => { const i = MEDALS.findIndex((m) => m.id === id); return `background-image:url(medals.webp);background-size:1800% 300%;background-position:${(i / 17) * 100}% ${(Math.max(0, g - 1) / 2) * 100}%`; };
