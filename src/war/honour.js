import { GRADES, Watch, face, orders } from '../honours.js';
import { NAMES as STEPS, Watch as Learn } from '../mastery.js';

// Orders of the day and medals while you fight: a card at the side when something is done, and the three orders on the map, behind Tab and in the menu.
const el = (t, c, text) => { const e = document.createElement(t); if (c) e.className = c; if (text != null) e.textContent = text; return e; }, two = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** How far an order is, in a few signs. */
export const far = (q) => (q.goal > 60 ? `${two(q.n)} / ${two(q.goal)}` : q.goal === 1 ? (q.done ? '1 / 1' : q.n > 0 ? `${Math.floor(q.n * 100)}%` : '0 / 1') : `${Math.floor(q.n + 1e-6)} / ${q.goal}`);
/** One order as a row: a box to tick, what to do, how far. */
export const duty = (q, tag = 'div') => { const r = el(tag, `duty${q.done ? ' did' : ''}`), i = el('i'); i.style.setProperty('--k', q.n / q.goal); r.append(el('s'), el('span', '', q.text), el('b', '', far(q)), i); return r; };

export class Honours {
  constructor({ audio, deeds, named }) {
    Object.assign(this, { audio, deeds, named }); this.watch = new Watch(); this.learn = new Learn(); this.queue = []; this.t = 0; this.next = 0; this.card = document.querySelector('#honour');
    this.lists = ['#land .day', '#board .day', '#pause .day'].map((s) => document.querySelector(s)); this.seen = '';
  }
  /** `on`: you are in the fight. `over`: the round has ended, everything is counted already. */
  update(dt, on, over) {
    if ((this.next -= dt) < 0) { this.next = 0.4; const d = over ? null : this.deeds(); if (d) this.queue.push(...this.watch.look(d), ...this.learn.look(d.m)); this.list(d); if (this.queue.length > 4) this.queue = this.queue.filter((q) => q.kind !== 'step'); }
    if (this.t > 0 && (this.t -= dt) <= 0) this.card.className = ''; if (this.t > -0.35) { if (this.t <= 0) this.t -= dt; return; } if (on && !over && this.queue.length) this.show(this.queue.shift());
  }
  show(q) {
    const c = this.card, w = el('div', 'words'); c.replaceChildren();
    if (q.kind === 'medal') { const m = el('div', 'pin'); m.style.cssText = face(q.id, q.grade); w.append(el('small', '', q.up ? GRADES[q.grade] : 'Medal'), el('b', '', q.name), el('p', '', q.how)); c.append(m, w); this.audio.play('medal'); }
    else if (q.kind === 'mastery') { const p = el('div', 'steps'); for (let i = 1; i <= 5; i++) p.append(el('i', i <= q.step ? 'on' : '')); w.append(el('small', '', 'Mastery'), el('b', '', this.named(q.id)), p, el('p', '', q.step === 5 ? 'Master. The gold version is yours' : STEPS[q.step])); c.append(w); this.audio.play(q.step === 5 ? 'medal' : 'order_done'); }
    else { w.append(el('small', '', q.kind === 'order' ? 'Order carried out' : 'Order of the day'), duty(q)); c.append(w); if (q.kind === 'order') this.audio.play('order_done'); }
    void c.offsetWidth; c.className = `on ${q.kind}${q.step === 5 ? ' gold' : ''}`; this.t = q.kind === 'medal' || q.kind === 'mastery' ? 5.5 : q.kind === 'order' ? 4.5 : 2.6;
  }
  list(d) { const L = this.lists.filter((e) => e.offsetParent); if (!L.length) return; const O = orders(d), k = JSON.stringify(O.map((q) => [q.id, far(q)])); for (const e of L) { if (e.k === k) continue; e.k = k; e.replaceChildren(el('h2', '', 'Orders of the day'), ...O.map((q) => duty(q))); } }
}
