// The door for friends far away. Two computers on the internet cannot find each other by themselves: both go to a small meeting point of our
// own (server/door.js), in the room with the code of the link. It passes on one message each way, how to reach the other one, and then the game
// runs directly between the two. The meeting point never sees the war.

const DOOR = import.meta.env?.VITE_DOOR || 'wss://no-mans-land-door.tommi-ink.workers.dev', STUN = 'stun:stun.cloudflare.com:3478', LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Is there a meeting point? Without one the game does not offer to invite anybody. */
export const online = !!DOOR && !!globalThis.RTCPeerConnection;
const draw = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((v) => LETTERS[v % LETTERS.length]).join('');
/** Eight letters. The last one also says on which battlefield it began, so that whoever types it goes to the right place at once. */
const PLACES = ['old-town', 'cape-anvil', 'fjord', 'port-meridian', 'amber-coast', 'dustline', 'one-day', 'drowned-town', 'hollow-mountain', 'iron-island'];
export const code = (id) => { const i = PLACES.indexOf(id); return i < 0 ? draw(8) : draw(7) + LETTERS[i * 4 + Math.floor(Math.random() * 4)]; };
export const place = (c) => PLACES[Math.floor(LETTERS.indexOf(c[7]) / 4)] || PLACES[0];
/** How people read it, and what they type or paste: the code or the whole link. */
export const show = (c) => `${c.slice(0, 4)} ${c.slice(4)}`, typed = (t) => legal(String(t).split('#').pop().toUpperCase().replace(/[^A-Z0-9]/g, ''));
export const legal = (c) => (/^[A-Z2-9]{8}$/.test(c || '') ? c : '');

/** Resolves when we are in the room. `mine`: you are the host, and come back by yourself when the connection is lost. `key` says it is you who comes back. */
export function room(c, mine = false, key = draw(24)) {
  const D = { id: mine ? 'host' : 'guest', ice: [{ urls: STUN }], onmessage: null, up: false, shut: false, ws: null, close() { D.shut = true; D.ws?.close(); }, send(to, kind, what) { if (D.up) D.ws.send(JSON.stringify({ to, kind, what })); } };
  return new Promise((done, fail) => {
    const dial = () => {
      const ws = (D.ws = new WebSocket(`${DOOR}/room/${c}?role=${mine ? `host&key=${key}` : 'guest'}`)); let beat;
      ws.onmessage = (e) => { if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.kind === 'open') { D.up = true; beat = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000); done(D); } else if (m.kind === 'taken') { D.shut = true; fail(new Error('This link is in use')); } else if (m.kind === 'nobody') { fail(new Error('Nobody is there')); D.onmessage?.('', 'nobody'); } else D.onmessage?.(m.from, m.kind, m.what); };
      ws.onclose = () => { clearInterval(beat); D.up = false; fail(new Error('The meeting point does not answer')); if (mine && !D.shut) setTimeout(dial, 3000); };
    }; dial();
  });
}
