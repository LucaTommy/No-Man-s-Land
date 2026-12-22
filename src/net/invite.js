import { host, join } from './rtc.js';
import { room, online, code, legal, show } from './room.js';
import { MAP } from '../war/maps/index.js';
import { clean } from './wire.js';

// What you see of playing together: the box with the link, and the question for a name.

const $ = (s) => document.querySelector(s), KEY = 'nml.name', load = () => { try { return clean(localStorage.getItem(KEY)); } catch { return ''; } }, save = (n) => { try { localStorage.setItem(KEY, n); } catch { /* private window */ } };
export { online };
/** The code in the address of this page, if somebody was invited. */
export const invited = () => legal((globalThis.location?.hash || '').slice(1).toUpperCase());

export class Invite {
  /** `come(pipe)`: somebody is in. `name(n)`: you changed your name. `people()`: who is here, as names. */
  constructor(come, name, people) {
    Object.assign(this, { come, name, people }); this.box = $('#invite'); const field = $('#my-name'); field.value = load(); name(field.value); field.oninput = () => { const n = clean(field.value); save(n); name(n); };
    for (const b of document.querySelectorAll('.ask')) { b.hidden = !online; b.onclick = () => this.show(); } $('#invite-close').onclick = () => this.hide(); $('#copy').onclick = () => this.copy(); $('#link').onfocus = (e) => e.target.select();
    for (const k of ['keydown', 'keyup']) this.box.addEventListener(k, (e) => { e.stopPropagation(); if (e.code === 'Escape' && k === 'keydown') this.hide(); });
  }
  /** On another map now: the same link opens the door again, quietly. */
  back(c, key) { Object.assign(this, { code: c, key }); this.open(); }
  show() { this.box.hidden = false; this.who(); this.open(); }
  async open() {
    if (this.door || this.busy) return; this.busy = true; const say = (t) => ($('#invite-say').textContent = t); say('Making a link'); $('#copy').disabled = true;
    try { const c = (this.code ||= code(MAP.id)); this.key ||= code() + code(); this.door = await room(c, true, this.key); host(this.door, this.come); $('#link').value = `${location.origin}${location.pathname}${location.search}#${c}`; $('#invite-code').textContent = show(c); $('#copy').disabled = false; say(/^(localhost|127\.)/.test(location.hostname) ? 'This copy of the game runs on your laptop, so the link only works here.' : 'Send it to your friends. Keep this window open: the war runs on your computer.'); } catch (e) { this.code = null; say(`${e.message}. Check your internet connection and try again.`); } this.busy = false;
  }
  hide() { this.box.hidden = true; }
  async copy() { const l = $('#link'), b = $('#copy'); try { await navigator.clipboard.writeText(l.value); b.textContent = 'Copied'; } catch { l.focus(); l.select(); b.textContent = 'Press Ctrl and C'; } setTimeout(() => (b.textContent = 'Copy link'), 2500); }
  who() { const p = this.people(); $('#invite-who').textContent = p.length ? `Here: ${p.join(', ')}` : 'Nobody has joined yet.'; }
}

/** Somebody opened a link: asks for a name, then knocks until there is an answer. `name`: they were in this war already and follow it to another map. */
export async function enter(c, status, name = null) {
  if (name !== null && online) { status.textContent = 'Waiting for your friend to open the battle'; const pipe = await join(() => room(c), 'host', 45); if (pipe) { status.textContent = 'Joining'; return { pipe, name }; } }
  const form = $('#hello'), field = $('#your-name'), go = $('#enter'); field.value = load(); form.hidden = false; status.textContent = 'You are invited to a war.'; field.focus();
  for (;;) {
    await new Promise((r) => { form.onsubmit = (e) => { e.preventDefault(); r(); }; }); const name = clean(field.value); save(name); go.disabled = true; status.textContent = 'Looking for your friend';
    const pipe = online ? await join(() => room(c), 'host', 3) : null; if (pipe) { form.hidden = true; status.textContent = 'Joining'; return { pipe, name }; }
    go.disabled = false; status.textContent = 'No answer. Your friend has to keep the game open. Some networks also do not let two computers talk directly.'; go.textContent = 'Try again';
  }
}
