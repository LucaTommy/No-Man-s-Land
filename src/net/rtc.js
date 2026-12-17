// A direct connection between two browsers (WebRTC). Two lanes: `sure` arrives always and in order, `fast` may lose something but never
// waits. Only the introduction is different from case to case: here it is another window of the same browser (BroadcastChannel). A friend
// far away needs a small service for that step, and nothing else changes.

const ICE = { iceServers: [] }, DOOR = 'no-mans-land';

/** What the game sees of a connection: send(data, sure), onmessage(data), onclose(). Objects travel as JSON, buffers as they are. */
class Pipe {
  constructor(pc) { this.pc = pc; this.open = false; this.onmessage = this.onclose = this.onopen = null; this.wait = []; pc.addEventListener('connectionstatechange', () => { if (['failed', 'closed'].includes(pc.connectionState)) this.end(); if (pc.connectionState === 'disconnected') { clearTimeout(this.gone); this.gone = setTimeout(() => pc.connectionState !== 'connected' && this.end(), 6000); } }); }
  lane(ch) {
    ch.binaryType = 'arraybuffer'; this[ch.label] = ch; ch.onmessage = (e) => { const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; if (this.onmessage) this.onmessage(d); else this.wait.push(d); };
    ch.onclose = () => this.end(); ch.onopen = () => { if (this.sure?.readyState === 'open' && this.fast?.readyState === 'open' && !this.open) { this.open = true; this.onopen?.(); } };
  }
  /** Whoever listens late still gets what came first. */
  listen(fn) { this.onmessage = fn; for (const d of this.wait.splice(0)) fn(d); }
  send(d, sure = true) { const ch = sure ? this.sure : this.fast; if (ch?.readyState !== 'open' || (!sure && ch.bufferedAmount > 60000)) return false; ch.send(d instanceof ArrayBuffer ? d : JSON.stringify(d)); return true; }
  end() { if (this.over) return; this.over = true; this.open = false; clearTimeout(this.gone); this.pc.close(); this.onclose?.(); }
}
/** All the ways to reach this browser, collected. */
const ready = (pc) => new Promise((r) => { if (pc.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 1500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); });

/** Opens the door: `knock(pipe)` is called for everybody who comes in. */
export function host(knock) {
  const door = new BroadcastChannel(DOOR); door.onmessage = async ({ data: m }) => {
    if (m.kind !== 'offer') return; const pc = new RTCPeerConnection(ICE), pipe = new Pipe(pc); pc.ondatachannel = (e) => pipe.lane(e.channel); pipe.onopen = () => knock(pipe); setTimeout(() => !pipe.open && pipe.end(), 15000);
    try { await pc.setRemoteDescription(m.offer); await pc.setLocalDescription(await pc.createAnswer()); await ready(pc); door.postMessage({ kind: 'answer', to: m.id, answer: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); } catch (e) { console.warn('no connection', e); pipe.end(); }
  }; return () => door.close();
}
/** Knocks until somebody opens. */
export function join(tell = () => {}) {
  return new Promise((done) => {
    const attempt = async () => {
      const id = Math.random().toString(36).slice(2), door = new BroadcastChannel(DOOR), pc = new RTCPeerConnection(ICE), pipe = new Pipe(pc); let got = false; pipe.lane(pc.createDataChannel('sure')); pipe.lane(pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }));
      const again = setTimeout(() => { if (pipe.open) return; door.close(); pipe.end(); tell(); attempt(); }, 6000); pipe.onopen = () => { clearTimeout(again); door.close(); done(pipe); };
      door.onmessage = ({ data: m }) => { if (m.kind === 'answer' && m.to === id && !got) { got = true; pc.setRemoteDescription(m.answer).catch(() => {}); } };
      await pc.setLocalDescription(await pc.createOffer()); await ready(pc); door.postMessage({ kind: 'offer', id, offer: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
    }; attempt();
  });
}
/** A clock that keeps going when the window is covered by another one, when drawing stops. */
export function ticker(fn) { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' }))); w.onmessage = fn; return () => w.terminate(); }
