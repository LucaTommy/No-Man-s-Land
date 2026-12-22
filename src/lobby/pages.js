import { KINDS, MAPS, NAMES, NEWS, V, choose, chosen, records } from '../hub.js';
import { levelOf, rankOf, total } from '../rank.js';
import { GRADES, PAY, face, mine, orders as today } from '../honours.js';
import { duty } from '../war/honour.js';
import * as box from '../crates.js';
import { BATTLES, PAYS, PLANNED, SLIDES } from './data.js';

// What you read at each station. It lies exactly over the thing it belongs to (the camera moves so that it fits, see main.js), and it is ordinary
// text: sharp at every size, it can be chosen with the keyboard and read aloud.
export const h = (spec, text, ...kids) => { const [tag, ...cls] = spec.split('.'), e = document.createElement(tag); if (cls.length) e.className = cls.join(' '); if (text != null) e.textContent = text; for (const k of kids.flat()) if (k) e.append(k); return e; };
const press = (b, fn) => { b.type = 'button'; b.onclick = fn; return b; }, img = (src, alt = '') => Object.assign(h('img'), { src, alt, draggable: false });
/** A few buttons of which one is on. */
const pick = (name, list, now, fn) => { const d = h('div.pick'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', name); d.append(...list.map(([k, t]) => { const b = press(h('button', t), () => { for (const o of d.children) o.setAttribute('aria-pressed', String(o === b)); fn(k); }); b.setAttribute('aria-pressed', String(k === now)); return b; })); return d; };

/** `app`: { deploy(), chose(map), go(station), show(vehicle id) }. Each page gives back { root, sheet, open?() }: sheet is what the camera fits. */
export const PAGES = {
  // Six photographs on the map, and the orders for the one you point at.
  map: (app) => {
    const cards = new Map(), order = h('div.orders'), sheet = h('div.sheet.table'), fill = (m) => {
      const B = BATTLES[m.id]; order.replaceChildren(h('small.stamp', B.place), h('h3', m.name), h('p', m.text), h('h4', B.rule[0]), h('ol', null, B.rule[1].map((s) => h('li', s))), h('p.has', null, ...B.has.flatMap((n, i) => [i ? ' · ' : '', h('span', n)])), press(h('button.go', null, h('b', 'Deploy'), h('span', m.name)), () => app.deploy()));
    };
    const mark = () => { const now = chosen(); for (const [id, b] of cards) b.setAttribute('aria-pressed', String(id === now.id)); fill(now); };
    const rows = ['old', 'modern'].map((e) => h('div.era', null, h('h3', NAMES[e]), h('div.photos', null, MAPS.filter((m) => m.era === e).map((m) => { const b = press(h('button.photo', null, img(`maps/${m.id}.jpg`), h('b', m.name), h('small', BATTLES[m.id].mark), today().some((q) => q.map === m.id && !q.done) ? h('em.here', 'Order of the day') : null), () => { choose(m); mark(); app.chose(m); }); b.ondblclick = () => app.deploy(); cards.set(m.id, b); return b; }))));
    sheet.append(h('div.eras', null, rows), order); mark(); return { root: sheet, sheet, open: mark, first: () => cards.get(chosen().id) };
  },
  // Orders for every battle, what pays, and what is planned.
  board: (app) => {
    const sheet = h('div.sheet.wall'), pays = h('div.paper.pays', null, h('h3', 'What pays'), h('p', 'Every round brings experience, whatever you do for your side. The strongest deeds:'), h('dl', null, PAYS.flatMap(([a, b]) => [h('dt', a), h('dd', `+${b}`)])), h('p', 'At the end a letter tells you what you earned.'));
    const orders = MAPS.map((m) => press(h('button.paper.order', null, h('small', NAMES[m.era]), h('h3', m.name), h('b', BATTLES[m.id].rule[0]), h('p', BATTLES[m.id].rule[1][0]), h('span.more', 'See it on the map')), () => { choose(m); app.chose(m); app.go('map'); }));
    const daily = h('div.paper.daily', null, h('h3', 'Orders of the day'), today().map((q) => { const r = duty(q, q.map ? 'button' : 'div'), m = q.map && MAPS.find((o) => o.id === q.map); return m ? press(r, () => { choose(m); app.chose(m); app.go('map'); }) : r; }), h('p', `${PAY.order} experience each, and ${PAY.day} more for all three. New ones every day.`));
    sheet.append(pays, h('div.six', null, orders), h('div.plans', null, daily, PLANNED.map(([t, x]) => h('div.paper.plan', null, h('i', 'Planned'), h('h3', t), h('p', x))))); return { root: sheet, sheet, first: () => orders[0] };
  },
  // The newsreel.
  news: () => {
    const sheet = h('div.sheet.screen-cloth'), pic = img(SLIDES[0]), date = h('small'), title = h('h3'), body = h('p'), count = h('span.count'), dots = NEWS.map(([, t], i) => { const b = press(h('button', ''), () => show(i)); b.setAttribute('aria-label', t); return b; }); let at = 0;
    const show = (i) => { at = (i + NEWS.length) % NEWS.length; const [d, t, x] = NEWS[at]; pic.src = SLIDES[at] || SLIDES[0]; date.textContent = d; title.textContent = t; body.textContent = x; count.textContent = `${at + 1} / ${NEWS.length}`; dots.forEach((b, k) => b.setAttribute('aria-current', String(k === at))); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) slide.animate?.([{ opacity: 0, filter: 'brightness(2.2) sepia(1)' }, { opacity: 1, filter: 'none' }], { duration: 420, easing: 'ease-out' }); }, slide = h('div.slide', null, pic, h('div.words', null, date, title, body)); slide.setAttribute('aria-live', 'polite');
    const prev = press(h('button.turn', '‹'), () => show(at - 1)), next = press(h('button.turn', '›'), () => show(at + 1)); prev.setAttribute('aria-label', 'Newer'); next.setAttribute('aria-label', 'Older'); sheet.append(slide, h('div.reel', null, prev, h('div.dots', null, dots), count, next)); show(0); return { root: sheet, sheet, first: () => next, turn: (n) => show(at + n) };
  },
  // Your file on the clerk's desk.
  records: () => {
    const sheet = h('div.sheet.file'), about = h('div.about'), tell = (m) => { about.replaceChildren(h('b', m.name), h('p', m.how), h('p', m.n ? (m.next ? `Earned: ${m.n}. ${GRADES[m.grade + 1]} at ${m.next}` : `Earned: ${m.n}`) : 'Not earned yet')); }, row = (a, b) => [h('dt', a), h('dd', String(b))], open = () => {
      const R = records(), M = mine(), xp = total(), L = levelOf(xp), bar = h('div.bar'); bar.style.setProperty('--k', L.need ? L.have / L.need : 1); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', `${L.have} / ${L.need || L.have}`); let next = L.level; while (next < 50 && rankOf(next) === rankOf(L.level)) next++;
      sheet.replaceChildren(h('div.leaf', null, h('small.stamp', 'Service record'), h('h3', rankOf(L.level)), h('p.level', null, h('b', `Level ${L.level}`)), bar, h('p', L.need ? `${L.need - L.have} more for level ${L.level + 1}` : 'The highest rank there is'), L.need ? h('p', `Next rank at level ${next}`, h('b', rankOf(next))) : null, h('dl', null, [row('Rounds played', R.rounds || 0), row('Rounds won', R.wins || 0), row('Kills', R.kills || 0), row('Deaths', R.deaths || 0), row('Most kills in a round', R.bestKills || 0), row('Best score in a round', R.bestScore || 0)].flat()), R.rounds ? null : h('p.foot', 'Nothing yet. Finish a round of war and it is written here.')), h('div.leaf.honours', null, h('h3', 'Medals', h('small', `${M.filter((m) => m.n).length} / ${M.length}`)), h('div.medals', null, M.map((m) => { const b = press(h(`button.medal${m.n ? '' : '.none'}`), () => tell(m)), i = h('i'); i.style.cssText = face(m.id, m.grade || 1); b.append(i); if (m.n > 1) b.append(h('span', `× ${m.n}`)); b.setAttribute('aria-label', m.name); b.onpointerenter = b.onfocus = () => tell(m); return b; })), about)); tell(M.filter((m) => m.n).sort((a, b) => b.grade - a.grade)[0] || M[0]);
    }; open(); return { root: sheet, sheet, open };
  },
  // The crate in the yard, and everything you have taken out of one.
  crates: (app) => {
    const root = h('div.depot'), era = () => chosen().era, face = (id, tag = 'i') => { const e = h(`${tag}.shot`); e.style.cssText = box.picture(id); return e; }, stage = h('div.lot'), shelf = h('div.shelf'); let view = 'crate', got = null, fresh = false, look = null, on = null, kind = 'gun';
    const kinds = Object.entries(box.KINDS), named = (p) => `${box.GRADES[p.grade]}${p.fin ? ` · ${box.FINISH[p.fin]}` : ''}`, put = (id, k, fin = null) => { box.wear(era(), k, id, fin); app.worn(); };
    const wearing = (i) => box.outfit(era())[i.kind]?.id === i.id, words = (n) => (n === 1 ? '1 crate is waiting for you' : `${n} crates are waiting for you`);
    const crate = () => {
      const now = box.inside(), n = box.waiting(), kids = []; app.lid(!!now || !!got);
      if (now) kids.push(h('p.say', 'Take one. The other two go back.'), h('div.three', null, now.map((p, i) => { const q = box.item(p.id), b = press(h(`button.card.g${q.grade}`, null, face(q.id), h('small', box.ONE[q.kind]), h('b', q.name), h('span', p.fin ? box.FINISH[p.fin] : box.GRADES[q.grade]), p.fin ? h('p', 'A new finish for something you have') : null, h('em', 'Take it')), () => { got = box.take(i); app.sound('page'); app.worn(); draw(); stage.querySelector('button')?.focus(); }); if (fresh) b.style.animationDelay = `${0.55 + i * 0.16}s`; b.classList.toggle('rise', fresh); return b; })));
      else if (got) { const q = got, is = wearing(q) && (!q.fin || box.outfit(era())[q.kind].fin === q.fin); kids.push(h('div.three', null, h(`div.card.g${q.grade}.mine`, null, face(q.id), h('small', box.ONE[q.kind]), h('b', q.name), h('span', named(q)))), h('p.say', is ? 'You wear it in your next battle.' : 'It is yours now.'), h('div.do', null, is ? null : press(h('button.go', era() === 'old' ? 'Put it on, 1944' : 'Put it on, today'), () => { put(q.id, q.kind, q.fin); app.sound('latch'); draw(); }), n ? press(h('button.soft', n === 1 ? 'Next crate' : `Next crate, ${n} left`), () => { got = null; app.lid(false); draw(); }) : null, press(h('button.soft', 'My collection'), () => { kind = q.kind; look = q.id; view = 'all'; draw(); }))); }
      else if (n) kids.push(h('h3', words(n)), h('p.say', 'Each one holds three things. You choose one of them.'), h('div.do', null, press(h('button.go', 'Open the crate'), () => { fresh = true; box.open(); app.sound('crate'); draw(); fresh = false; app.worn(); stage.querySelector('button')?.focus(); })), h('p.odds', null, ...box.GRADES.flatMap((g, i) => [i ? ' · ' : '', h('span', g), ` ${box.CHANCE[i]}%`])), h('p.odds', 'After five crates with only common things, the next one holds something better.'));
      else { const x = box.next(); kids.push(h('h3', box.full() ? 'You have everything there is' : 'No crate is waiting'), h('p.say', box.full() ? 'More will come.' : x.level ? `The next one comes at level ${x.level}.` : 'You have reached the last level.'), box.full() ? null : h('p.say', x.days === 1 ? 'Or finish all three orders on one more day.' : `Or finish all three orders on ${x.days} more days.`), h('div.do', null, press(h('button.go', 'My collection'), () => { view = 'all'; draw(); }))); }
      stage.replaceChildren(...kids.filter(Boolean));
    };
    const all = () => {
      app.lid(false); const L = box.collection(), rows = L.filter((i) => i.kind === kind), W = box.outfit(era()); if (!rows.some((i) => i.id === look)) look = W[kind]?.id || rows.find((i) => i.own)?.id || rows[0].id; const i = rows.find((q) => q.id === look), w = W[kind], is = w?.id === i.id;
      const list = h('div.rows', null, kinds.map(([k, t]) => { const S = L.filter((q) => q.kind === k), b = press(h('button', null, h('span', t), h('small', `${S.filter((q) => q.own).length} / ${S.length}`)), () => { kind = k; draw(); }); b.setAttribute('aria-pressed', String(k === kind)); return b; }));
      const grid = h('div.tiles', null, rows.map((q) => { const b = press(h(`button.tile.g${q.grade}${q.own ? '' : '.none'}`, null, face(q.id), h('b', q.name), W[kind]?.id === q.id ? h('em', 'On') : null), () => { look = q.id; draw(); shelf.querySelector('.tiles [aria-pressed=true]')?.focus({ preventScroll: true }); }); b.setAttribute('aria-pressed', String(q.id === look)); return b; }));
      const fins = i.own && i.finishes.length ? pick('Finish', [['', 'As new'], ...i.finishes.map((f) => [f, box.FINISH[f]])], is ? w.fin || '' : '', (f) => { put(i.id, i.kind, f || null); draw(); }) : null;
      const side = h('div.about', null, face(i.id), h('small', `${box.ONE[i.kind]} · ${box.GRADES[i.grade]}`), h('h3', i.name), i.own ? press(h(is ? 'button.soft' : 'button.go', is ? 'Take it off' : 'Put it on'), () => { put(is ? null : i.id, i.kind); app.sound('latch'); draw(); }) : h('p', 'Not found yet'), fins, h('p', { gun: 'On every gun you carry.', tank: 'On the tank or car you drive.', plane: 'On the aircraft you fly.', ship: 'On the ship you steer.', sign: 'On both sides of what you drive or fly.', cloth: 'On your soldier.', helmet: 'On your soldier.', silk: 'When you jump.', smoke: 'Your grenades and your tank.' }[i.kind]));
      shelf.replaceChildren(list, grid, side);
    };
    const share = h('p.count'), eras = h('div'), tabs = h('div'), draw = () => { const s = box.SHARE(); share.textContent = `${s.have} / ${s.all}`; stage.hidden = view !== 'crate'; shelf.hidden = view === 'crate'; eras.hidden = view === 'crate'; tabs.replaceChildren(pick('Crates', [['crate', 'Crate'], ['all', 'My collection']], view, (k) => { view = k; draw(); })); eras.replaceChildren(pick('Era', [['old', '1944'], ['modern', 'Today']], era(), (k) => { app.turn(k); draw(); })); root.classList.toggle('full', view !== 'crate'); (view === 'crate' ? crate : all)(); }; void on;
    root.append(h('div.top', null, tabs, share, eras), stage, shelf); return { root, sheet: null, open: () => { got = null; view = 'crate'; draw(); }, close: () => app.lid(false), first: () => stage.querySelector('button') };
  },
  // The motor pool: the list at the side, the machine itself in the yard.
  guns: (app) => {
    let show = chosen().era, id = null; const list = h('div.rows'), card = h('div.spec'), root = h('div.pool'), look = (v) => { id = v[0]; for (const b of list.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.v === id)); const [, name, era, kind, hp, speed, seats, guns, about] = v, S = (t, n, most, word) => h('div.stat', null, h('span', t), Object.assign(h('i'), { style: `--k:${Math.min(1, n / most)}` }), h('b', word)); card.replaceChildren(h('small.stamp', NAMES[era]), h('h3', name), h('p', about || ''), S('Health', hp ** 0.5, 96, String(hp)), speed ? S('Speed', speed, 260, `${speed} km/h`) : '', S('Seats', seats, 8, String(seats)), guns ? h('p.arms', guns) : ''); app.show(id, kind); };
    const draw = () => { const rows = V.filter((v) => show === 'all' || v[2] === show); list.replaceChildren(...Object.entries(KINDS).flatMap(([k, t]) => { const L = rows.filter((v) => v[3] === k); return L.length ? [h('h4', t), ...L.map((v) => Object.assign(press(h('button', v[1]), () => look(v)), { v: v[0] }))] : []; })); list.scrollTop = 0; look(rows.find((v) => v[0] === id) || rows[0]); };
    const tabs = pick('Era', [['old', '1944'], ['modern', 'Today'], ['all', 'All']], show, (k) => { show = k; draw(); }); root.append(h('div.garage', null, h('p', 'Climb in with E. Drag to turn it around.'), tabs, list), card); let was = null;
    return { root, sheet: null, open: () => { const e = chosen().era; if (was !== e) { was = show = e; [...tabs.children].forEach((b, i) => b.setAttribute('aria-pressed', String(['old', 'modern', 'all'][i] === e))); id = null; } draw(); }, first: () => list.querySelector('[aria-pressed=true]') };
  },
  set: (app) => { const root = h('div.radio'), box = h('div.dial'); const a = h('a', 'Credits'); a.href = 'credits.html'; root.append(box, h('p.credits', null, a)); let made = false; return { root, sheet: null, open: () => { if (!made) { made = true; box.append(app.settings()); } }, first: () => box.querySelector('[aria-selected=true]') }; },
};
export const STOPS = [['map', 'War room'], ['guns', 'Vehicles'], ['board', 'Missions'], ['crates', 'Crates'], ['records', 'Records'], ['news', 'News'], ['set', 'Settings']];
