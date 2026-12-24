import { clamp, rand, pick } from '../math.js';
import { MAP } from './maps/index.js';

// The soldiers talk to each other. A talk is a few lines between two of them, and it always fits what is going on: a plan while they
// carry it out, words for a wounded friend, a quiet minute behind a wall. More important talks break into others, and a quiet one stops
// when the shooting starts. [0, ...] and [1, ...] say who speaks. {} is the person or the place it is about.
// Every line needs a translation: node tools/lang.mjs missing it

const TALKS = {
  // --- what Tactics is doing right now: the first one goes, the other one answers -------------------------------------------------
  point: [[[0, 'I will go ahead.']], [[0, 'Taking point.'], [1, 'Not too far this time.']], [[0, 'I will have a look in front.'], [1, 'If you hear shooting, that is us running after you.']], [[0, 'Give me ten steps, then follow.'], [1, 'Ten steps. Go.']]],
  watch: [[[0, 'I can see a lot from here. Covering you.']], [[0, 'I have you covered.'], [1, 'Good. Shout before you shoot past my ear.']], [[0, 'Setting up here, go on.'], [1, 'Watch the windows and the walls.']]],
  flank: [[[0, 'Going round them!'], [1, 'Go! I keep their heads down!']], [[0, 'Flanking, keep them busy!'], [1, 'They are looking at me. Hurry!']], [[0, 'They only watch the front. I go wide.'], [1, 'Do not shoot until you are behind them.']], [[0, 'We go wide!']]],
  raid: [[[0, 'We take {}, join us when you can!']], [[0, 'They left {} open. We go!'], [1, 'Right behind you.']], [[0, 'Two of us can take {}.'], [1, 'Two of us can also die there.'], [0, 'Then run faster.']]],
  look: [[[0, 'Checking over there.']], [[0, 'I will look around.'], [1, 'Stay where I can see you.']]],
  done: [[[0, '{} is ours!']], [[0, 'We have {}!'], [1, 'Now we have to keep it.']]],
  push: [[[0, 'I am going in, cover me!'], [1, 'Covering! Go, go!']], [[0, 'Pushing up!']], [[0, 'They are reloading. Now!'], [1, 'With you!']]],
  // --- the fight -----------------------------------------------------------------------------------------------------------------
  many: [[[0, 'How many are there?'], [1, 'Too many to count. Aim for the closest.']], [[0, 'They are all over the place!'], [1, 'Then you cannot miss. Pick one!']], [[0, 'Spread out! One grenade and we are all gone!'], [1, 'Moving away from you!']]],
  rocket: [[[0, 'Tank! Who still has a rocket?'], [1, 'Me. Keep its gun off me.']], [[0, 'That tank will roll over us!'], [1, 'Let it come. I want to see its back.']]],
  tank: [[[0, 'Tank! We have nothing against that.'], [1, 'Then stay behind something thick until it is gone.']], [[0, 'Do not shoot at it, it does not even feel that!'], [1, 'I feel better when I shoot!']]],
  pinned: [[[0, 'I cannot get my head up!'], [1, 'Stay down! I will draw their fire!']], [[0, 'We cannot stay here!'], [1, 'We cannot go anywhere either!']], [[0, 'Smoke! We need smoke here!'], [1, 'Wait until they reload, then run!']]],
  // --- somebody falls -------------------------------------------------------------------------------------------------------------
  lost: [[[0, '{} is gone.'], [1, 'Keep moving. That is what counts now.']], [[0, 'No! Not {}!'], [1, 'Look at me. We go on. Look at me!']], [[0, '{} was right next to me...'], [1, 'Do not think. Shoot.']], [[0, 'They got {}!'], [1, 'They will pay for it.']], [[0, '{}? Say something!'], [1, 'Leave it. We cannot help any more.']]],
  few: [[[0, 'Is anybody left?'], [1, 'Only us.'], [0, 'Then we do it alone.']], [[0, 'Where is everybody?'], [1, 'You do not want to know. Stay close to me.']]],
  wounded: [[[0, 'It hurts. It hurts so much.'], [1, 'I know. Keep talking to me.']], [[0, 'Leave me here. Go!'], [1, 'Shut up and give me your arm.']], [[0, 'Is it bad? Tell me the truth.'], [1, 'I have seen worse. Do not look down.']], [[0, 'I do not want to die here.'], [1, 'Nobody dies here. Not while I am working.']], [[0, 'I am cold...'], [1, 'Eyes open! You stay with me!']]],
  up: [[[0, 'I thought that was it.'], [1, 'So did I. Can you walk?'], [0, 'I can run.']], [[0, 'I owe you one.'], [1, 'You owe me three. I am counting.']], [[1, 'Back on your feet. You are not finished yet.'], [0, 'I never said I was.']]],
  thanks: [[[0, 'You came back for me. I will not forget that.']], [[0, 'I heard you coming. I knew you would.']], [[0, 'Thank you. Now give me my rifle.']], [[0, 'I saw the light and everything. Then I saw you.']]],
  saved: [[[0, 'You scared me. Do not do that again.']], [[0, 'Got you. Breathe. In and out.']], [[0, 'Not today. We still need you.']]],
  yours: [[[0, 'We need a medic! Hold on, hold on!'], [1, 'I see it! Cover the way!']], [[0, 'Stay awake! We are not leaving you!']], [[0, 'Get up! Please, get up!'], [1, 'Stop shouting and help!']]],
  again: [[[0, 'I thought we had lost you.'], [1, 'So did I.']], [[0, '{}! They told me you were dead!'], [1, 'They were nearly right.']], [[0, 'You look terrible.'], [1, 'You should see the other side.']]],
  // --- places and the battle ------------------------------------------------------------------------------------------------------
  took: [[[0, '{} is ours!'], [1, 'Dig in. They will want it back.']], [[0, 'That was the last of them.'], [1, 'It is never the last of them.']], [[0, 'We did it! We really did it!'], [1, 'Cheer later. Cover the road.']]],
  gone: [[[0, 'We lost {}!'], [1, 'Then we take it back.']], [[0, 'All that for nothing...'], [1, 'Not for nothing. Get up, we go again.']]],
  start: [[[0, 'Everybody ready?'], [1, 'No. But let us go anyway.']], [[0, 'Stay together and keep your heads down.'], [1, 'Which one first?']], [[0, 'If something happens to me...'], [1, 'Nothing happens to you. Move.']]],
  last: [[[0, 'Two minutes! Give it everything!'], [1, 'I gave everything an hour ago.'], [0, 'Then give it again!']], [[0, 'This is it. Now or never.'], [1, 'Now sounds better.']]],
  bravo: [[[0, 'Did you see that?'], [1, 'I saw it. I am glad we are on the same side.']], [[0, 'Leave some for us!']], [[0, 'Remind me never to make you angry.']]],
  hush: [[[0, 'Quiet! Get down!']], [[0, 'Later! They are here!']], [[0, 'Tell me afterwards!']]],
  // --- nothing happens for once -----------------------------------------------------------------------------------------------------
  calm: [
    [[0, 'Do you hear that?'], [1, 'I hear nothing.'], [0, 'Exactly. I do not like it.']], [[0, 'What will you do when this is over?'], [1, 'Sleep. For a week.'], [0, 'And then?'], [1, 'Sleep again.']],
    [[0, 'My sister wrote to me.'], [1, 'What does she say?'], [0, 'That I should wear something warm.']], [[0, 'Are you afraid?'], [1, 'All the time.'], [0, 'Good. I thought it was only me.']],
    [[0, 'I counted my rounds twice.'], [1, 'And?'], [0, 'Still not enough.']], [[0, 'Do you still know what day it is?'], [1, 'The same as yesterday.']],
    [[0, 'I had a dog at home.'], [1, 'You still have a dog at home.'], [0, 'Yes. You are right. I still do.']], [[0, 'The food was better in the last war.'], [1, 'You were not in the last war.'], [0, 'My father told me about the food.']],
    [[0, 'If I do not make it, take my letter with you.'], [1, 'Take it yourself. I am not a postman.']], [[0, 'I saw one of them today. No older than my brother.'], [1, 'Do not think about it.'], [0, 'I think about nothing else.']],
    [[0, 'You snore, did you know that?'], [1, 'That was the artillery.']], [[0, 'Do you believe we will win this?'], [1, 'I believe in the next wall. Then in the one after that.']],
    [[0, 'I learned to swim last summer.'], [1, 'And that helps us here?'], [0, 'It helps me when I think of it.']], [[0, 'Give me something to drink.'], [1, 'You still owe me the last one.']],
  ],
  ahead: [[[0, 'We are winning, I think.'], [1, 'Do not say that out loud.']], [[0, 'They are falling back.'], [1, 'Or they want us to think so.']]],
  behind: [[[0, 'We are losing this, are we not?'], [1, 'Ask me again in ten minutes.']], [[0, 'How much longer can we hold?'], [1, 'As long as we have to.']]],
};
const PLACE = {
  'iron-island': [[[0, 'How do you park a ship like this?'], [1, 'You wait for a storm.']], [[0, 'Is that lift coming down or going up?'], [1, 'Stand on it and you will know.']], [[0, 'I always wanted to see the sea.'], [1, 'Not from a catapult, I hope.']]],
  'hollow-mountain': [[[0, 'Who digs a tunnel through a whole mountain?'], [1, 'Somebody who hates stairs.']], [[0, 'You can see the whole valley from here.'], [1, 'And the whole valley can see you.']], [[0, 'Did you hear that? Inside the rock.'], [1, 'That is the gun. It is loading.']]],
  'drowned-town': [[[0, 'I just swam past somebody\'s bedroom.'], [1, 'Next time, knock.']], [[0, 'Is there water in your boots?'], [1, 'There is a lake in my boots.']], [[0, 'Imagine the bells ringing under there.'], [1, 'I would rather not.']]],
  fjord: [[[0, 'I cannot feel my fingers.'], [1, 'Then you will not feel it when you miss.']], [[0, 'Does it ever stop snowing here?'], [1, 'In summer. For an afternoon.']]],
  dustline: [[[0, 'There is sand in my rifle.'], [1, 'There is sand in my teeth.']], [[0, 'I would give a month of pay for some shade.'], [1, 'You will have shade when the gunship comes.']]],
  'amber-coast': [[[0, 'So much sea, and nothing to drink.'], [1, 'Drink your own water. Slowly.']], [[0, 'Those wells have been burning for days.'], [1, 'Good. At least we see where we are going.']]],
  'port-meridian': [[[0, 'Too many windows in this town.'], [1, 'Do not count them. Watch them.']], [[0, 'People lived here a week ago.'], [1, 'They will live here again.']]],
  'old-town': [[[0, 'My village has a church just like that one.'], [1, 'I hope yours still has its roof.']], [[0, 'Somebody left a table laid in there.'], [1, 'Leave it. They may come back.']]],
  'cape-anvil': [[[0, 'I was sick the whole way over.'], [1, 'We know. We were in the same boat.']], [[0, 'Listen to the waves.'], [1, 'I only hear the guns behind them.']]],
};
/** How urgent it is, and how long the squad says nothing of the same kind afterwards. */
const RANK = { point: [1, 28], watch: [1, 28], look: [1, 28], hush: [5, 5], yours: [4, 12], lost: [4, 16], wounded: [4, 10], up: [4, 8], thanks: [4, 5], saved: [4, 5], few: [3, 70], rocket: [3, 45], tank: [3, 45], pinned: [3, 40], many: [3, 45], last: [3, 200], took: [3, 25], gone: [3, 40], bravo: [2, 40], start: [2, 200], again: [1, 30], calm: [0, 0], ahead: [0, 0], behind: [0, 0] };
/** How it sounds: the first and the second speaker. In a quiet talk a question sounds like one, and a very short answer is only a grunt. */
const TONE = { point: ['calm', 'yes'], watch: ['calm', 'yes'], look: ['calm', 'yes'], flank: ['order', 'shout'], raid: ['order', 'yes'], done: ['cheer', 'calm'], push: ['shout', 'shout'], many: ['warn', 'order'], rocket: ['warn', 'order'], tank: ['warn', 'order'], pinned: ['shout', 'shout'], lost: ['shock', 'comfort'], few: ['shock', 'calm'], wounded: ['weak', 'comfort'], up: ['calm', 'laugh'], thanks: ['calm'], saved: ['comfort'], yours: ['shout', 'shout'], again: ['laugh', 'laugh'], took: ['cheer', 'order'], gone: ['shock', 'order'], last: ['order', 'shout'], bravo: ['laugh', 'laugh'], hush: ['hush'] };
const QUIET = /^(point|watch|look|few|up|start|calm|ahead|behind)$/, sound = (kind, w, text) => (QUIET.test(kind) && text.endsWith('?') ? 'ask' : QUIET.test(kind) && text.length < 12 ? 'yes' : TONE[kind]?.[w] || 'calm');
/** The same for a single line that belongs to no talk. */
export const toneOf = (s, text) => (s.state === 'down' ? 'pain' : /grenade|shells|incoming|sniper|long shot|tank|artillery|aircraft|man down|they got|engine/i.test(text) ? 'warn' : text.endsWith('!') ? 'shout' : text.endsWith('?') ? 'ask' : text.length < 22 ? 'yes' : 'calm');
const far = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z), here = (s) => s.alive || s.state === 'down';

export class Talk {
  constructor(war) { this.war = war; this.squads = new Map(); this.used = new Map(); }
  get now() { return this.war.match.now; }
  of(q) { let Q = this.squads.get(q); if (!Q) this.squads.set(q, (Q = { on: null, wait: {}, any: 0, calm: this.now + rand(14, 26), lost: new Map(), heat: this.now, t: rand(0.5), kept: new Set(), round: this.war.match.round })); return Q; }
  /** People in a squad of yours who can answer: close to you, on foot, and not people themselves. */
  men(q, r = 34) { const L = q.leader; return L ? q.men.filter((s) => s.alive && !s.human && !s.ride && s.f && far(s, L) < r) : []; }
  /** The least used talk of a kind, so nobody says the same thing twice in a row. */
  choose(kind, two) { let L = kind === 'calm' ? [...TALKS.calm, ...(PLACE[MAP.id] || (MAP.op ? PLACE['old-town'] : [])), ...(PLACE[MAP.id] || [])] : TALKS[kind]; if (!two) L = L.filter((t) => t.every(([w]) => w === 0)); if (!L.length) return null; const n = (t) => this.used.get(t) || 0, least = Math.min(...L.map(n)), t = pick(L.filter((o) => n(o) === least)); this.used.set(t, least + 1); return t; }

  /** Starts a talk between `a` and `b` (or `a` alone). False when something more important is being said. */
  begin(q, kind, a, b, { m, f } = {}) {
    const Q = this.of(q), [rank, rest] = RANK[kind] || [2, 0]; if (!a || (Q.on && Q.on.rank >= rank) || (Q.wait[kind] || 0) > this.now) return false; const L = this.choose(kind, !!b); if (!L) return false;
    Q.wait[kind] = this.now + rest; Q.on = { L, i: 0, t: 0, who: [a, b], rank, kind, fill: (x) => x.replace('{}', (m || f)?.name || '') }; this.step(Q, 0); return true;
  }
  step(Q, dt) {
    const T = Q.on; if (!T || (T.t -= dt) > 0) return; if (T.i >= T.L.length) { Q.on = null; Q.any = this.now; return; }
    const [w, text] = T.L[T.i], s = T.who[w]; if (!s || !(s.alive || (T.kind === 'wounded' && w === 0 && here(s))) || (T.i && far(T.who[0], s) > 45)) { Q.on = null; return; }
    const words = T.fill(text), secs = clamp(1.1 + words.length * 0.045, 1.7, 4.2); T.i++; T.t = secs + (T.rank ? 0.1 : 0.7); this.war.say(s, words, secs + 0.5, sound(T.kind, w, text));
  }
  /** What Tactics has decided, said by the one who does it. */
  plan(s, kind, f) { const Q = this.of(s.squad); if (Q.on && (Q.on.rank > 2 || /point|watch|look/.test(kind))) return; if (Q.on) Q.on = null; const b = this.men(s.squad).filter((o) => o !== s).sort((x, y) => far(x, s) - far(y, s))[0]; this.begin(s.squad, kind, s, b, { f }); }

  // --- what happens ---------------------------------------------------------------------------------------------------------------
  crews() { return [...new Set(this.war.match.humans.map((h) => h.squad))]; }
  /** Somebody of the squad is dead for good. */
  passed(s) { const q = s.squad; if (s.human || !q.leader || far(s, q.leader) > 55) return; const Q = this.of(q), M = this.men(q); Q.lost.set(s, this.now); Q.calm = Math.max(Q.calm, this.now + 35); if (M.length === 2 && this.begin(q, 'few', ...M)) return; M.sort((a, b) => far(a, s) - far(b, s)); this.begin(q, 'lost', M[0], M[1], { m: s }); }
  fell(s) { const q = s.squad; if (!s.human) return; const M = this.men(q).sort((a, b) => far(a, s) - far(b, s)); this.begin(q, 'yours', M[0], M[1]); }
  risen(s, by) { const q = s.squad; if (!by || !by.squad || by.team !== s.team) return; if (s.human && by.human) return; if (s.human) this.begin(q, 'saved', by); else if (by.human) this.begin(by.squad, 'thanks', s); else if (q.leader && far(s, q.leader) < 34) this.begin(q, 'up', s, by); }
  flag(f, was) { for (const q of this.crews()) { const L = q.leader; if (!L || Math.hypot(L.pos.x - f.x, L.pos.z - f.z) > 45) continue; const M = this.men(q), a = pick(M), b = M.find((s) => s !== a); if (f.owner === q.team) this.begin(q, 'took', a, b, { f }); else if (was === q.team) this.begin(q, 'gone', a, b, { f }); } }

  update(dt) {
    const { war } = this, M = war.match; if (M.over) { for (const Q of this.squads.values()) Q.on = null; return; }
    for (const q of this.crews()) {
      const Q = this.of(q), L = q.leader; if (Q.round !== M.round) { this.squads.delete(q); continue; } this.step(Q, dt); if ((Q.t -= dt) > 0 || !L?.alive) continue; Q.t = 0.5; const men = this.men(q); if (!men.length) continue;
      const a = pick(men), b = pick(men.filter((s) => s !== a && far(s, a) < 22)), foes = M.armies[1 - q.team].filter((e) => e.alive && far(e, L) < 60 && war.known(e)).length, hot = foes || men.some((s) => this.now - s.hot < 4) || this.now - L.hot < 4; if (hot) Q.heat = this.now;
      if (hot && Q.on?.rank === 0) { const s = Q.on.who[Q.on.i % 2] || a; Q.on = null; Q.calm = this.now + rand(30, 50); this.begin(q, 'hush', s.alive ? s : a); continue; }
      const hurt = q.men.find((s) => s.state === 'down' && !s.human && s.helper && !s.helper.human && s.helper.alive && far(s, s.helper) < 4 && far(s, L) < 40 && Q.told !== s); if (hurt && this.begin(q, 'wounded', hurt, hurt.helper)) { Q.told = hurt; continue; } if (Q.told && Q.told.state !== 'down') Q.told = null;
      const lies = !Q.on && q.men.find((s) => s.state === 'down' && !s.human && far(s, L) < 20); if (lies && Math.random() < 0.06) war.voice(lies, 'weak', 0.8);      // somebody lies there and waits
      if (Q.on || !b) continue;
      if (!Q.kept.has('start') && this.now - L.born > 6) { Q.kept.add('start'); if (!hot && this.now - L.born < 40 && this.begin(q, 'start', a, b)) continue; }
      if (!Q.kept.has('last') && M.time < 120 && M.time > 60) { Q.kept.add('last'); if (this.begin(q, 'last', a, b)) continue; }
      if (L.run >= 4 && Q.run !== L.run && L.run % 4 === 0) { Q.run = L.run; if (this.begin(q, 'bravo', a, b)) continue; } if (!L.run) Q.run = 0;
      if (hot && this.now - Q.any > 5) {
        const v = war.fleet.list.find((v) => v.live && v.K.tank && v.side === 1 - q.team && v.people.length && far(v, L) < 52); if (v) { const r = men.find((s) => s.rockets > 0), o = r && men.find((s) => s !== r); if (o ? this.begin(q, 'rocket', o, r) : !r && this.begin(q, 'tank', a, b)) continue; }
        const low = men.find((s) => s.f.suppress > 1), o = low && men.find((s) => s !== low); if (o && Math.random() < 0.5 && this.begin(q, 'pinned', low, o)) continue; if (foes > 4 && Math.random() < 0.3 && this.begin(q, 'many', a, b)) continue;
      }
      if (hot || this.now - Q.heat < 9) continue; const back = men.find((s) => Q.lost.has(s) && this.now - s.born < 60), o = back && men.find((s) => s !== back && far(s, back) < 24); if (o && Math.random() < 0.4) { Q.lost.delete(back); if (this.begin(q, 'again', o, back, { m: back })) continue; }
      if (this.now < Q.calm || this.now - Q.heat < 16) continue; Q.calm = this.now + rand(38, 70); const d = M.points[q.team] - M.points[1 - q.team], kind = Math.random() < 0.25 && Math.abs(d) > 40 ? (d > 0 ? 'ahead' : 'behind') : 'calm'; this.begin(q, kind, a, b);
    }
  }
}
