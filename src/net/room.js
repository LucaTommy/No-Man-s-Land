// The door for friends far away. Two computers on the internet cannot find each other by themselves: both ask a small public service, the
// host under the code in its link. It passes on one message each way, how to reach the other one, and then the game runs directly between the
// two. It never sees the war, and nothing about the players except their network address. The language is the one of PeerServer (peerjs.com), which
// is open source: if theirs is ever gone, any copy of it will do.

const DOOR = import.meta.env?.VITE_DOOR || 'wss://0.peerjs.com/peerjs', STUN = import.meta.env?.VITE_STUN || 'stun:stun.cloudflare.com:3478', LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', NAME = 'no-mans-land-';

/** Is there a service to ask? Without one the game does not offer to invite anybody. */
export const online = !!DOOR && !!globalThis.RTCPeerConnection;
export const code = () => [...crypto.getRandomValues(new Uint8Array(8))].map((v) => LETTERS[v % LETTERS.length]).join('');
export const legal = (c) => (/^[A-Z2-9]{8}$/.test(c || '') ? c : '');
export const who = (c) => NAME + c;

/** Resolves when the service knows us. `keep`: come back by yourself when it hangs up. */
export function room(id, keep = false) {
  const token = Math.random().toString(36).slice(2), D = { id, ice: STUN ? [{ urls: STUN }] : [], onmessage: null, up: false, shut: false, ws: null, close() { D.shut = true; D.ws?.close(); }, send(to, kind, what) { if (D.up) D.ws.send(JSON.stringify({ type: kind.toUpperCase(), dst: to, payload: what })); } };
  return new Promise((done, fail) => {
    const dial = () => {
      const ws = (D.ws = new WebSocket(`${DOOR}?key=peerjs&id=${encodeURIComponent(id)}&token=${token}&version=1.5.4`)); let beat;
      ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === 'OPEN') { D.up = true; beat = setInterval(() => ws.readyState === 1 && ws.send('{"type":"HEARTBEAT"}'), 5000); done(D); } else if (m.type === 'ID-TAKEN' || m.type === 'ERROR' || m.type === 'INVALID-KEY') { D.shut = !D.up; ws.close(); fail(new Error('The meeting point said no')); } else if (m.type === 'OFFER' || m.type === 'ANSWER') D.onmessage?.(m.src, m.type.toLowerCase(), m.payload); else if (m.type === 'EXPIRE') D.onmessage?.(m.src, 'nobody'); };
      ws.onclose = () => { clearInterval(beat); D.up = false; fail(new Error('The meeting point does not answer')); if (keep && !D.shut) setTimeout(dial, 3000); };
    }; dial();
  });
}
