import { host as stand, join } from './rtc.js';
import { room, code } from './room.js';
import { clean } from './wire.js';
import { checkedLevel, levelOf, total } from '../rank.js';

// The waiting room. Friends meet in the lobby of whoever opened it, before there is a battle: who is here, which side they want, who is ready.
// When the host starts, everybody goes to the same map with the same code, and the war (host.js) finds them there. Nothing here knows about pages
// or pictures: the lobby looks at `state` whenever `changed` is called.

export const SEATS = 8;                                         // people in one room, the host included, as many as in one war
const VER = 1, SQUAD = 5, KEY = 'nml.room';                     // VER goes up when these messages change
const keep = (v) => { try { if (v) sessionStorage.setItem(KEY, JSON.stringify(v)); else sessionStorage.removeItem(KEY); } catch { /* private window */ } };
/** The room this window was in before the battle, if any. */
export const before = () => { try { const v = JSON.parse(sessionStorage.getItem(KEY)); return v && /^[A-Z2-9]{8}$/.test(v.code) ? v : null; } catch { return null; } };

export class Muster {
  /** `on`: { changed(), came(name), left(name), start({ map, code, key, host, team, squad, name }), map(id) }. `door`: how to reach a room, another one in tests. */
  constructor(on, door = room) { Object.assign(this, { on, door }); this.reset(); }
  reset() { this.turn = (this.turn || 0) + 1; this.at = 'out'; this.host = false; this.code = ''; this.key = ''; this.map = ''; this.people = []; this.links = []; this.pipe = null; this.say = ''; this.fight = null; }
  /** out: no room. busy: on the way. in: here. */
  get in() { return this.at === 'in'; } get me() { return this.people.find((p) => p.me); } get ready() { return this.people.filter((p) => p.ready).length; }
  tell() { this.on.changed(); }

  // --- opening one ---------------------------------------------------------------------------------------------------------------------------
  async open(name, map, old = null) {
    this.close(false); const turn = this.turn; Object.assign(this, { at: 'busy', host: true, code: old?.code || code(map), key: old?.key || code() + code(), map, say: 'Opening the room' }); this.tell();
    try { const d = await this.door(this.code, true, this.key); if (turn !== this.turn) { d.close(); return; } this.gate = d; stand(d, (pipe) => this.come(pipe)); this.at = 'in'; this.say = ''; this.people = [{ name: clean(name) || 'Player 1', team: old?.team === 1 ? 1 : 0, ready: true, host: true, me: true, level: levelOf(total()).level }]; this.save(); }
    catch { if (turn !== this.turn) return; this.reset(); this.say = 'The room did not open. Check your internet connection and try again.'; }
    this.tell();
  }
  /** Two people with one name would be confusing. */
  free(n, but = null) { const L = this.people.filter((p) => p !== but).map((p) => p.name); if (n && !L.includes(n)) return n; for (let i = 2; ; i++) { const o = n ? `${n.slice(0, 13)} ${i}` : `Player ${i}`; if (!L.includes(o)) return o; } }
  come(pipe) {
    let p = null; const gone = () => { const i = this.people.indexOf(p); if (i < 0) return; this.people.splice(i, 1); this.links = this.links.filter((l) => l.p !== p); this.on.left(p.name); this.share(); };
    pipe.onclose = gone; pipe.listen((m) => {
      if (!this.in || !m) return;
      if (m.k === 'room' && !p) { if (m.ver !== VER) { pipe.send({ k: 'old' }); return; } if (this.people.length >= SEATS) { pipe.send({ k: 'full' }); return; } p = { name: this.free(clean(m.name)), team: m.team === 0 || m.team === 1 ? m.team : this.me.team, ready: false, level: checkedLevel(m.level) }; this.people.push(p); this.links.push({ p, pipe }); this.on.came(p.name); this.share(); return; }
      if (!p) return; if (m.k === 'me') { if (m.name !== undefined) p.name = this.free(clean(m.name), p); if (m.team === 0 || m.team === 1) p.team = m.team; if (m.ready !== undefined) p.ready = !!m.ready; this.share(); } else if (m.k === 'bye') { gone(); pipe.end(); }
    });
  }
  /** Everybody sees the same list. */
  share() { if (this.host) for (const { p, pipe } of this.links) pipe.send({ k: 'all', map: this.map, people: this.people.map((q) => [q.name, q.team, q.ready ? 1 : 0, q.host ? 1 : 0, q === p ? 1 : 0, q.level || 0]) }); this.tell(); }
  chose(map) { if (this.host && this.in && map !== this.map) { this.map = map; this.share(); } }
  /** The battle begins. People on one side share a squad, five in each; the others are told where to go, then the door here is closed so nobody knocks at the wrong one. */
  start() {
    if (!this.host || !this.in) return; const n = [0, 0], seat = (p) => ({ team: p.team, squad: Math.floor(n[p.team]++ / SQUAD) }), own = seat(this.me); for (const { p, pipe } of this.links) { pipe.onclose = null; pipe.send({ k: 'go', map: this.map, name: p.name, ...seat(p) }); }
    this.save(); this.gate?.close(); this.gate = null; this.at = 'busy'; this.on.start({ map: this.map, code: this.code, key: this.key, host: true, name: this.me.name, ...own });
  }

  // --- going to one ---------------------------------------------------------------------------------------------------------------------------
  /** `back`: this window was in the room before, so it waits longer and does not run into a battle by itself. */
  async enter(c, name, { back = false, team = null } = {}) {
    this.close(false); const turn = this.turn; Object.assign(this, { at: 'busy', code: c, back, say: back ? 'Waiting for your friend to come back to the lobby' : 'Looking for your friend' }); this.tell(); let pipe = null;
    for (let i = 0; i < (back ? 60 : 3) && !pipe && turn === this.turn; i++) pipe = await join(() => this.door(c), 'host', 1); if (turn !== this.turn) { pipe?.end(); return; }
    if (!pipe) { this.fail('No answer. Your friend has to keep the game open. Some networks also do not let two computers talk directly.'); return; }
    this.pipe = pipe; const quiet = setTimeout(() => { if (turn === this.turn && this.at === 'busy' && !this.fight) this.fail('No answer. Your friend has to keep the game open. Some networks also do not let two computers talk directly.'); }, 8000);
    pipe.onclose = () => { if (turn !== this.turn) return; clearTimeout(quiet); const m = this.me; if (this.in || this.fight) this.enter(c, m?.name || name, { back: true, team: m?.team ?? team }); else this.fail('The connection is gone.'); };
    pipe.listen((m) => {
      if (turn !== this.turn || !m) return; if (m.k === 'old') this.fail('One of you has an older version of the game. Reload the page on both computers.'); else if (m.k === 'full') this.fail('That room is full: eight people are in it already.');
      else if (m.k === 'all' && Array.isArray(m.people)) { const was = this.people.map((p) => p.name), first = !this.in, map = String(m.map); this.at = 'in'; this.say = ''; this.people = m.people.slice(0, SEATS).map(([n, t, r, h, me, l]) => ({ name: clean(n), team: t ? 1 : 0, ready: !!r, host: !!h, me: !!me, level: checkedLevel(l) })); if (map !== this.map) { this.map = map; this.on.map(map); } if (!first) { const now = this.people.map((p) => p.name); if (now.length > was.length) this.on.came(now.at(-1)); else if (now.length < was.length) this.on.left(was.find((n) => !now.includes(n)) || ''); } this.save(); this.tell(); }
      else if (m.k === 'go') { this.save(); pipe.onclose = null; this.at = 'busy'; this.on.start({ map: String(m.map), code: c, host: false, name: clean(m.name), team: m.team ? 1 : 0, squad: Math.max(0, Math.min(6, m.squad | 0)) }); }
      else if (m.k === 'end') { keep(null); this.fail('Your friend has closed the room.'); }
      else if (m.k === 'war') { this.fight = { map: String(m.map), code: c, host: false, name: clean(name), ...(team === 0 || team === 1 ? { team, squad: 0 } : {}) }; this.map = this.fight.map; clearTimeout(quiet); keep({ code: c, host: false, team, name: clean(name) }); if (back) { this.say = 'The battle has started'; this.tell(); } else this.follow(); }
    });
    pipe.send({ k: 'room', ver: VER, name: clean(name), team, level: levelOf(total()).level });
  }
  /** Into a battle that is going on already. */
  follow() { const f = this.fight; if (!f) return; if (this.pipe) this.pipe.onclose = null; this.at = 'busy'; this.on.start(f); }
  fail(why) { this.close(false); this.say = why; this.tell(); }

  // --- you ----------------------------------------------------------------------------------------------------------------------------------------
  /** Your name, side, or whether you are ready. */
  set(what) { const p = this.me; if (!p || !this.in) return; if (this.host) { if (what.name !== undefined) p.name = this.free(clean(what.name), p); if (what.team !== undefined) p.team = what.team; this.save(); this.share(); } else this.pipe?.send({ k: 'me', ...what }); }
  save() { keep({ code: this.code, key: this.key, host: this.host, team: this.me?.team ?? null, name: this.me?.name || '' }); }
  close(forget = true) { for (const { pipe } of this.links) { pipe.onclose = null; pipe.send({ k: 'end' }); setTimeout(() => pipe.end(), 200); } this.gate?.close(); this.gate = null; const p = this.pipe; if (p) { p.onclose = null; p.send({ k: 'bye' }); setTimeout(() => p.end(), 200); } if (forget) keep(null); this.reset(); if (forget) this.tell(); }
}
