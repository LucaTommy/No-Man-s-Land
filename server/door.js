import { DurableObject } from 'cloudflare:workers';

// The meeting point (Cloudflare Worker). Every link has a code, every code is a room. The host waits in it; a friend comes in and leaves one
// message, how to reach them, and gets one back. From then on the two computers talk directly and the friend leaves the room. Nothing is
// stored, and the war itself never passes through here.
//
//   /room/CODE?role=host&key=SECRET     the same key may come back after a lost connection, another one may not take the room
//   /room/CODE?role=guest
//   messages: { to, kind: 'offer' | 'answer', what }  ->  { from, kind, what }, and { kind: 'open' | 'nobody' | 'taken' } from the room itself

const HOME = /^https:\/\/tommi\.ink$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, MANY = 12, BIG = 20000, TALK = 12;

export default {
  async fetch(req, env) {
    const u = new URL(req.url), m = u.pathname.match(/^\/room\/([A-Z2-9]{8})$/); if (!m) return new Response('No Man’s Land: the meeting point is open.', { status: u.pathname === '/' ? 200 : 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('This door is for the game.', { status: 426 }); if (!HOME.test(req.headers.get('Origin') || '')) return new Response('Not from here.', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }      // answered without waking the room up
  get host() { return this.ctx.getWebSockets('host').find((w) => w.readyState === 1); }
  fetch(req) {
    const q = new URL(req.url).searchParams, isHost = q.get('role') === 'host', key = (q.get('key') || '').slice(0, 64), [theirs, ws] = Object.values(new WebSocketPair()), id = isHost ? 'host' : crypto.randomUUID(), old = this.host, say = (kind, close) => { ws.send(JSON.stringify({ kind })); if (close) ws.close(4000, kind); };
    const no = isHost ? old && (!key || old.deserializeAttachment().key !== key) && 'taken' : !old ? 'nobody' : this.ctx.getWebSockets('guest').length >= MANY ? 'nobody' : ''; if (no) { ws.accept(); say(no, true); return new Response(null, { status: 101, webSocket: theirs }); }
    if (isHost && old) old.close(4001, 'replaced'); this.ctx.acceptWebSocket(ws, [isHost ? 'host' : 'guest', id]); ws.serializeAttachment({ id, key, said: 0 }); say('open'); return new Response(null, { status: 101, webSocket: theirs });
  }
  /** Guests only reach the host, the host only answers guests. */
  webSocketMessage(ws, text) {
    const me = ws.deserializeAttachment(); if (typeof text !== 'string' || text.length > BIG) { ws.close(1009, 'too big'); return; } if (me.id !== 'host') { if (++me.said > TALK) { ws.close(1008, 'too much'); return; } ws.serializeAttachment(me); }
    let m; try { m = JSON.parse(text); } catch { return; } if (m?.kind !== (me.id === 'host' ? 'answer' : 'offer')) return; const to = me.id === 'host' ? this.ctx.getWebSockets(String(m.to)).find((w) => w.readyState === 1 && w !== ws) : this.host;
    if (to) to.send(JSON.stringify({ from: me.id, kind: m.kind, what: m.what })); else if (me.id !== 'host') ws.send('{"kind":"nobody"}');
  }
  webSocketClose(ws) { try { ws.close(); } catch { /* gone already */ } }
}
