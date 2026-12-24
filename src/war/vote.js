import { MAP } from './maps/index.js';
import { ERA } from './era.js';

// Where to fight next. When a round ends everybody votes: every player has a vote, and every squad of bots has one, which its leader
// casts. The squad of a player votes with its player, whose vote counts three times: there are many more bots than people. A map is a page of its own, so going to another one loads it: who you were is left in a
// note for the next page (`leave` and `note`), and friends are sent the same address by the host.

/** What can be voted for. `q` is the address of the map. */
export const CHOICES = [
  { id: 'old-town', era: 'old', q: '', name: 'Old Town', when: '1944' }, { id: 'cape-anvil', era: 'old', q: '?map=cape-anvil', name: 'Cape Anvil', when: '1944' }, { id: 'fjord', era: 'old', q: '?map=fjord', name: 'Operation Fjord', when: '1944' }, { id: 'one-day', era: 'old', q: '?map=one-day', name: 'One Day', when: '1944' }, { id: 'hollow-mountain', era: 'old', q: '?map=hollow-mountain', name: 'The Hollow Mountain', when: '1944' },
  { id: 'port-meridian', era: 'modern', q: '?era=modern', name: 'Port Meridian', when: 'Today' }, { id: 'amber-coast', era: 'modern', q: '?map=amber-coast', name: 'Amber Coast', when: 'Today' }, { id: 'dustline', era: 'modern', q: '?map=dustline', name: 'Dustline', when: 'Today' }, { id: 'drowned-town', era: 'modern', q: '?map=drowned-town', name: 'The Drowned Town', when: 'Today' }, { id: 'iron-island', era: 'modern', q: '?map=iron-island', name: 'Iron Island', when: 'Today' },
];
export const HERE = CHOICES.findIndex((c) => c.id === MAP.id && c.era === ERA);
const KEY = 'nml.next', LAST = 2.6, PEOPLE = 3, make = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }, text = (e, t) => { if (e.txt !== t) e.textContent = e.txt = t; };
const BASE = import.meta.env?.BASE_URL || '/';

/** The note for the next page. It is read once, and an old one counts for nothing. */
export const leave = (what) => { try { sessionStorage.setItem(KEY, JSON.stringify({ ...what, at: Date.now() })); } catch { /* private window: they choose again */ } };
export const note = () => { try { const n = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY); return n && Date.now() - n.at < 180000 ? n : null; } catch { return null; } };

export class Vote {
  /** `pick(i)`: you voted. */
  constructor(match, pick) {
    Object.assign(this, { match, pick }); this.on = false; this.votes = new Map(); this.plan = []; this.mine = -1; this.t = 0; this.box = document.querySelector('#vote'); this.cur = document.querySelector('#votecur');
    this.cards = CHOICES.map((c, i) => { const b = make('button', 'card', `<kbd>${i + 1}</kbd><span class="n"><b></b><small></small></span><strong></strong><span class="pips"></span><em></em>`); b.type = 'button'; b.dataset.map = i; b.style.backgroundImage = `linear-gradient(90deg, rgba(25,22,20,.9) 12%, rgba(25,22,20,.35) 70%), url(${BASE}maps/${c.id}.jpg)`; b.onclick = () => this.choose(i); text(b.querySelector('b'), c.name); text(b.querySelector('small'), i === HERE ? `${c.when}, once more` : c.when); return b; }); document.querySelector('#vote-cards').replaceChildren(...this.cards);
  }
  /** A round is over. The host decides when the leaders of the bots vote, and what for. */
  open(mine = true) {
    this.on = true; this.mine = -1; this.votes.clear(); this.plan = []; this.won = null; if (!mine) return; const taste = CHOICES.map((c, i) => (0.8 + Math.random() * 0.6) * (i === HERE ? 0.5 : 1));      // every evening the war likes another place, and rarely the same one again
    for (const t of [0, 1]) for (const q of this.match.squads[t]) { const w = taste.map((k) => k * (0.3 + Math.random())); this.plan.push({ q, t: 1.2 + Math.random() * 13, i: w.indexOf(Math.max(...w)) }); }
  }
  close() { this.on = false; this.plan = []; this.box.hidden = true; }
  /** One vote; another one by the same person replaces it. */
  cast(key, name, team, i, human = false) { if (!this.on || this.won !== null || !CHOICES[i]) return; this.votes.set(key, { name, team, i, human }); this.t = 0; }
  choose(i) { if (!this.on || this.won !== null || !CHOICES[i]) return; this.mine = i; this.t = 0; this.pick(i); }
  count(i) { let n = 0; for (const v of this.votes.values()) if (v.i === i) n += v.human ? PEOPLE : 1; return n; }
  /** Most votes. A tie goes to what a player wanted, then to the luck of the draw. */
  winner() { const n = CHOICES.map((c, i) => this.count(i)), top = Math.max(...n); if (!top) return HERE < 0 ? 0 : HERE; const L = n.flatMap((k, i) => (k === top ? [i] : [])), P = L.filter((i) => [...this.votes.values()].some((v) => v.human && v.i === i)), from = P.length ? P : L; return from[(Math.random() * from.length) | 0]; }
  /** For the friends who watch from their own computers. */
  pack() { return this.on ? { v: [...this.votes.values()].map((v) => [v.name === 'You' ? 'Player 1' : v.name, v.team, v.i, v.human ? 1 : 0]), w: this.won } : null; }
  hear(m) { if (!m) { if (this.on) this.close(); return; } if (!this.on) this.open(false); this.won = m.w; this.votes.clear(); m.v.forEach(([name, team, i, h], k) => CHOICES[i] && this.votes.set(k, { name: String(name).slice(0, 20), team, i, human: !!h })); }
  /** Who decides: the bots' votes come in one after another, and shortly before the end the count stands. */
  run(dt) { const O = this.match.over; if (!this.on || !O) return; for (const p of this.plan) if (p.t > 0 && (p.t -= dt) <= 0 && !p.q.men.some((s) => s.human)) this.cast(`q${p.q.men[0].team}-${p.q.i}`, p.q.leader?.name || p.q.men[0].name, p.q.men[0].team, p.i); if (O.t < LAST && this.won === null) { this.won = this.winner(); this.t = 0; } }
  /** In the fight the mouse belongs to the game: the numbers vote, and so does a click with the game's own pointer. */
  play(input) {
    if (!this.on) return; if (input.slot >= 0 && input.slot < CHOICES.length) { this.choose(input.slot); input.slot = -1; } const own = input.locked; this.cur.style.display = own ? 'block' : 'none'; if (own) this.cur.style.transform = `translate(${input.x}px,${input.y}px)`;
    const c = document.elementFromPoint(input.x, input.y)?.closest?.('#vote .card'); for (const b of this.cards) b.classList.toggle('over', own && b === c); if (c && (input.tap || input.fire)) { if (input.tap && input.button === 0) this.choose(+c.dataset.map); input.tap = input.fire = false; }
  }
  draw(dt, show, team = 0) {
    const O = this.match.over, on = this.on && show && !!O; if (this.box.hidden === on) { this.box.hidden = !on; document.body.classList.toggle('voting', on); } if (!on || (this.t -= dt) > 0) return; this.t = 0.2; const n = CHOICES.map((c, i) => this.count(i)), top = Math.max(1, ...n), W = this.won;
    text(document.querySelector('#vote-h'), W === null ? 'Where do we fight next?' : W === HERE ? `${CHOICES[W].name} it is, once more` : `Next: ${CHOICES[W].name}`); text(document.querySelector('#vote-t'), W === null ? `Press 1 to ${CHOICES.length} or click, your vote counts three times. ${Math.max(0, Math.ceil(O.t - LAST))} seconds left` : W === HERE ? 'The next round is about to start' : 'Loading the map');
    this.cards.forEach((b, i) => { const L = [...this.votes.values()].filter((v) => v.i === i); text(b.querySelector('strong'), String(n[i])); b.style.setProperty('--k', n[i] / top); b.classList.toggle('mine', i === this.mine); b.classList.toggle('lead', W === null ? n[i] === top : i === W); b.classList.toggle('out', W !== null && i !== W); const key = L.map((v) => v.team + (v.human ? v.name : '')).join(); if (b.key === key) return; b.key = key; b.querySelector('.pips').replaceChildren(...L.flatMap((v) => Array.from({ length: v.human ? PEOPLE : 1 }, () => make('i', `${v.team === team ? 'us' : 'them'}${v.human ? ' man' : ''}`)))); text(b.querySelector('em'), L.filter((v) => v.human).map((v) => v.name).join(', ')); });
  }
}
