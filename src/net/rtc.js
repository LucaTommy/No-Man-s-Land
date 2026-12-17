// A direct connection between two browsers (WebRTC). Two lanes: `sure` arrives always and in order, `fast` may lose something but never
// waits. Before that, the two have to hear of each other once. That is a "door": { id, send(to, kind, what), onmessage(from, kind, what),
// close() }. There are two kinds: another window of the same browser (below), and a room for friends far away (room.js).

/** What the game sees of a connection: send(data, sure), listen(fn), onclose(). Objects travel as JSON, buffers as they are. */
class Pipe {
  constructor(pc) { this.pc = pc; this.open = false; this.onmessage = this.onclose = this.onopen = null; this.wait = []; pc.addEventListener('connectionstatechange', () => { if (['failed', 'closed'].includes(pc.connectionState)) this.end(); if (pc.connectionState === 'disconnected') { clearTimeout(this.gone); this.gone = setTimeout(() => pc.connectionState !== 'connected' && this.end(), 6000); } }); }
  lane(ch) {
    if (ch.label !== 'sure' && ch.label !== 'fast') return; ch.binaryType = 'arraybuffer'; this[ch.label] = ch; ch.onmessage = (e) => { let d = e.data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return; } } if (this.onmessage) this.onmessage(d); else this.wait.push(d); };
    ch.onclose = () => this.end(); ch.onopen = () => { if (this.sure?.readyState === 'open' && this.fast?.readyState === 'open' && !this.open) { this.open = true; this.onopen?.(); } };
  }
  /** Whoever listens late still gets what came first. */
  listen(fn) { this.onmessage = fn; for (const d of this.wait.splice(0)) fn(d); }
  send(d, sure = true) { const ch = sure ? this.sure : this.fast; if (ch?.readyState !== 'open' || (!sure && ch.bufferedAmount > 60000)) return false; ch.send(d instanceof ArrayBuffer ? d : JSON.stringify(d)); return true; }
  end() { if (this.over) return; this.over = true; this.open = false; clearTimeout(this.gone); this.pc.close(); this.onclose?.(); }
}
/** All the ways to reach this browser, collected. */
const ready = (pc) => new Promise((r) => { if (pc.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); });
const plain = (d) => ({ type: d.type, sdp: d.sdp }), rnd = () => Math.random().toString(36).slice(2);

/** The door between windows of one browser. */
export function windows() {
  const c = new BroadcastChannel('no-mans-land'), D = { id: rnd(), ice: [], onmessage: null, send: (to, kind, what) => c.postMessage({ from: D.id, to, kind, what }), close: () => c.close() };
  c.onmessage = ({ data: m }) => { if (m.to === D.id || (m.to === '*' && m.from !== D.id)) D.onmessage?.(m.from, m.kind, m.what); }; return D;
}
/** Stands at a door: `come(pipe)` is called for everybody who comes in. */
export function host(door, come) {
  door.onmessage = async (from, kind, offer) => {
    if (kind !== 'offer') return; const pc = new RTCPeerConnection({ iceServers: door.ice }), pipe = new Pipe(pc); pc.ondatachannel = (e) => pipe.lane(e.channel); pipe.onopen = () => come(pipe); setTimeout(() => !pipe.open && pipe.end(), 20000);
    try { await pc.setRemoteDescription(offer); await pc.setLocalDescription(await pc.createAnswer()); await ready(pc); door.send(from, 'answer', plain(pc.localDescription)); } catch (e) { console.warn('no connection', e); pipe.end(); }
  };
}
/** Knocks at a door until somebody opens, or gives up after `tries`. `open()` makes the door, `to` is who should answer. */
export async function join(open, to = '*', tries = Infinity) {
  for (let i = 0; i < tries; i++) {
    const pipe = await new Promise((done) => {
      let door, over = false; const pc = new RTCPeerConnection(), pipe = new Pipe(pc), stop = (v) => { if (over) return; over = true; clearTimeout(t); pipe.onopen = null; if (!v) pipe.end(); setTimeout(() => door?.close(), 300); done(v); }, t = setTimeout(() => stop(null), 12000); pipe.onopen = () => stop(pipe);
      (async () => {
        door = await open(); if (over) { door.close(); return; } pc.setConfiguration({ iceServers: door.ice }); pipe.lane(pc.createDataChannel('sure')); pipe.lane(pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 })); let got = false;
        door.onmessage = (from, kind, what) => { if (kind === 'answer' && !got) { got = true; pc.setRemoteDescription(what).catch(() => stop(null)); } if (kind === 'nobody') setTimeout(() => stop(null), 1500); };
        await pc.setLocalDescription(await pc.createOffer()); await ready(pc); door.send(to, 'offer', plain(pc.localDescription));
      })().catch((e) => { console.warn(e); setTimeout(() => stop(null), 1500); });
    }); if (pipe) return pipe;
  } return null;
}
/** A clock that keeps going when the window is covered by another one, when drawing stops. */
export function ticker(fn) { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' }))); w.onmessage = fn; return () => w.terminate(); }
