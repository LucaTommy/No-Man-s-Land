import { levelOf, total } from './rank.js';
import { days } from './honours.js';
import { HELMETS, checked, shown } from './mastery.js';

// Crates and what is in them. A crate shows three things, you take one, the others go back. Everything changes how something looks and nothing
// else. The rules are in docs/rewards-plan.md, how each thing is painted is in war/coat.js, its picture is in public/crates.webp.
const KEY = 'war-crates', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, write = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* private window: nothing is kept */ } };
export const GRADES = ['Common', 'Rare', 'Special'], CHANCE = [70, 25, 5], SURE = 5;
export const KINDS = { gun: 'Guns', tank: 'Tanks and cars', plane: 'Planes and helicopters', ship: 'Ships', sign: 'Signs and numbers', cloth: 'Uniforms', helmet: 'Helmets', silk: 'Parachutes', smoke: 'Smoke' };
/** What one of them is called on a card. */
export const ONE = { gun: 'Gun finish', tank: 'Tank and car paint', plane: 'Aircraft paint', ship: 'Ship paint', sign: 'Sign for your vehicle', cloth: 'Uniform', helmet: 'Helmet', silk: 'Parachute', smoke: 'Smoke colour' };
/** Finishes for something you have already: they come when a grade has run out. */
export const FINISH = { worn: 'Worn', polished: 'Polished', numbered: 'Numbered' }, finishes = (k) => (k === 'tank' || k === 'plane' ? ['worn', 'polished', 'numbered'] : k === 'gun' || k === 'ship' ? ['worn', 'polished'] : []);

// The last word of a line: 'old' or 'modern' only comes out of that crate, without one it is in both. Everything can be worn in both eras.
// a, b: colours. p: how they lie (war/coat.js). m: metal, r: rough.
const L = {
  gun: [
    [0, 'g-grey', 'Field Grey', { a: '#5f6b68' }, 'old'], [0, 'g-olive', 'Olive Drab', { a: '#5d6136' }], [0, 'g-sand', 'Desert Sand', { a: '#b3945f' }], [0, 'g-white', 'Winter White', { a: '#d8dad6' }], [0, 'g-black', 'Coal Black', { a: '#25272a' }], [0, 'g-earth', 'Earth Brown', { a: '#6b4a2f' }],
    [0, 'g-stone', 'Stone Grey', { a: '#8b8a82' }], [0, 'g-moss', 'Moss', { a: '#4b6a3a' }], [0, 'g-navy', 'Navy Grey', { a: '#4a6078' }], [0, 'g-clay', 'Red Clay', { a: '#8a4a34' }], [0, 'g-pine', 'Pine Green', { a: '#2c4a38' }], [0, 'g-khaki', 'Khaki', { a: '#8f7d50' }],
    [1, 'g-walnut', 'Walnut and Steel', { a: '#70767c', b: '#5c3018', p: 'stock', m: 0.55, r: 0.4 }, 'old'], [1, 'g-oak', 'Oak and Blue Steel', { a: '#39506e', b: '#a06a34', p: 'stock', m: 0.55, r: 0.38 }, 'old'], [1, 'g-wrapw', 'White Wrap', { a: '#4c4f4c', b: '#dcdad0', p: 'wrap' }], [1, 'g-wraps', 'Sand Wrap', { a: '#56482f', b: '#c2a670', p: 'wrap' }],
    [1, 'g-wash', 'Whitewash', { a: '#4a4f45', b: '#dfe0dc', p: 'wash' }], [1, 'g-two', 'Two Greens', { a: '#33502f', b: '#7f8a4c', p: 'stock' }], [1, 'g-dune', 'Dune', { a: '#c4a46c', b: '#6d5233', p: 'stock' }], [1, 'g-ember', 'Black and Rust', { a: '#26272a', b: '#9a4422', p: 'stock' }],
    [2, 'g-steel', 'Polished Steel', { a: '#b9bec4', m: 0.95, r: 0.2 }], [2, 'g-brass', 'Brass and Ebony', { a: '#c08f3c', b: '#221a15', p: 'stock', m: 0.8, r: 0.26 }, 'old'], [2, 'g-cherry', 'Cherry and Nickel', { a: '#b7b2a8', b: '#7a2318', p: 'stock', m: 0.85, r: 0.24 }, 'old'], [2, 'g-night', 'Midnight and Brass', { a: '#1d2c4a', b: '#c4984a', p: 'wrap', m: 0.6, r: 0.3 }],
    [0, 'g-urban', 'Urban Grey', { a: '#7c8288' }, 'modern'], [0, 'g-coyote', 'Coyote', { a: '#957148' }, 'modern'], [0, 'g-ranger', 'Ranger Green', { a: '#5a6248' }, 'modern'], [0, 'g-gunmetal', 'Gunmetal', { a: '#3c434a', m: 0.5, r: 0.45 }, 'modern'],
    [0, 'g-storm', 'Storm Blue', { a: '#3f566c' }, 'modern'], [0, 'g-mud', 'Dried Mud', { a: '#7a6850' }], [1, 'g-pixelg', 'Woodland Blocks', { a: '#6d7549', b: '#2c3a26', p: 'digital' }, 'modern'], [1, 'g-pixeld', 'Desert Blocks', { a: '#c9ab78', b: '#7d5f3c', p: 'digital' }, 'modern'],
    [1, 'g-pixelc', 'City Blocks', { a: '#b4b8ba', b: '#3b4147', p: 'digital' }, 'modern'], [1, 'g-splint', 'Splinter Grey', { a: '#8f979a', b: '#363d42', p: 'splinter' }, 'modern'], [1, 'g-splintg', 'Splinter Green', { a: '#83885a', b: '#3a4a2f', p: 'splinter' }], [1, 'g-tiger', 'Jungle Stripes', { a: '#74763f', b: '#23281a', p: 'tiger' }, 'modern'],
    [1, 'g-tan2', 'Black and Tan', { a: '#2a2b2d', b: '#b1905e', p: 'stock' }, 'modern'], [1, 'g-frost', 'Frost Stripes', { a: '#e0e4e6', b: '#7d8d99', p: 'tiger' }], [1, 'g-birch', 'Birch and Iron', { a: '#4a4f54', b: '#cdb489', p: 'stock', m: 0.5, r: 0.42 }, 'old'], [1, 'g-green2', 'Green Wrap', { a: '#3a3d38', b: '#6f7f4a', p: 'wrap' }],
    [2, 'g-titan', 'Titanium', { a: '#8f959c', m: 0.9, r: 0.28 }, 'modern'], [2, 'g-redline', 'Black with Red Bands', { a: '#1f2124', b: '#b0301f', p: 'wrap', m: 0.4, r: 0.4 }, 'modern'], [2, 'g-bronze', 'Dark Bronze', { a: '#7a5630', m: 0.85, r: 0.3 }], [2, 'g-bluesteel', 'Blued Steel', { a: '#27405f', m: 0.9, r: 0.22 }],
    [2, 'g-ivory', 'Ivory and Gunmetal', { a: '#3a3f45', b: '#e6dfcc', p: 'stock', m: 0.7, r: 0.3 }, 'modern'],
  ],
  tank: [
    [0, 't-grey', 'Field Grey', { a: '#5c6668' }, 'old'], [0, 't-yellow', 'Dark Yellow', { a: '#a48a4f' }, 'old'], [0, 't-olive', 'Olive Drab', { a: '#565a34' }], [0, 't-forest', 'Forest Green', { a: '#31503a' }], [0, 't-sand', 'Desert Sand', { a: '#c0a271' }], [0, 't-slate', 'Slate Blue', { a: '#4c5f75' }], [0, 't-primer', 'Red Primer', { a: '#7d3a29' }, 'old'],
    [1, 't-wash', 'Winter Whitewash', { a: '#54594a', b: '#e2e3df', p: 'wash' }], [1, 't-bands', 'Green Bands', { a: '#a99159', b: '#41583a', p: 'bands' }, 'old'], [1, 't-brown', 'Brown Bands', { a: '#5f6a42', b: '#5b3b27', p: 'bands' }, 'old'], [1, 't-patch', 'Dune Patches', { a: '#c5a873', b: '#7a5c3a', p: 'patches' }], [1, 't-harbour', 'Harbour Grey', { a: '#8f979b', b: '#454e56', p: 'patches' }],
    [2, 't-night', 'Night Watch', { a: '#24272b', b: '#d8d2c0', p: 'line' }], [2, 't-first', 'First Over the Line', { a: '#46603f', b: '#ddd8c6', p: 'line' }],
    [0, 't-coyote', 'Coyote', { a: '#9a7a50' }, 'modern'], [0, 't-urban', 'Urban Grey', { a: '#83898d' }, 'modern'], [0, 't-arctic', 'Arctic White', { a: '#dcdfdf' }], [0, 't-deep', 'Deep Green', { a: '#2c4233' }, 'modern'],
    [1, 't-pixelg', 'Woodland Blocks', { a: '#6d7549', b: '#2c3a26', p: 'digital' }, 'modern'], [1, 't-pixeld', 'Desert Blocks', { a: '#c9ab78', b: '#80623f', p: 'digital' }, 'modern'], [1, 't-pixelc', 'City Blocks', { a: '#aeb3b6', b: '#444b52', p: 'digital' }, 'modern'], [1, 't-splint', 'Splinter Green', { a: '#8d8f62', b: '#3b4a30', p: 'splinter' }],
    [1, 't-splints', 'Splinter Sand', { a: '#cfb483', b: '#86643f', p: 'splinter' }, 'modern'], [1, 't-ambush', 'Ambush', { a: '#a8915a', b: '#4b3a26', p: 'tiger' }, 'old'], [1, 't-tiger', 'Jungle Stripes', { a: '#74763f', b: '#262c1c', p: 'tiger' }, 'modern'], [2, 't-shadow', 'Shadow Splinter', { a: '#3a3f44', b: '#17191c', p: 'splinter' }, 'modern'],
    [2, 't-spear', 'Spearhead', { a: '#5a5f45', b: '#c0a040', p: 'line' }, 'modern'], [2, 't-iron', 'Bare Iron', { a: '#8b8f92', m: 0.8, r: 0.34 }],
  ],
  plane: [
    [0, 'p-light', 'Light Grey', { a: '#9aa2a6' }], [0, 'p-sea', 'Sea Blue', { a: '#38597a' }], [0, 'p-olive', 'Olive', { a: '#5c6338' }], [0, 'p-tan', 'Desert Tan', { a: '#bb9b69' }], [0, 'p-green', 'Dark Green', { a: '#2f4a38' }],
    [1, 'p-stripes', 'Channel Stripes', { a: '#5f6850', b: '#1d1e20', p: 'stripes' }, 'old'], [1, 'p-nose', 'Yellow Nose', { a: '#6c7a80', b: '#d3a126', p: 'nose' }, 'old'], [1, 'p-snow', 'Snow', { a: '#7d8a92', b: '#e4e6e4', p: 'wash' }],
    [2, 'p-bare', 'Bare Metal', { a: '#c3c8cc', m: 0.85, r: 0.26 }, 'old'], [2, 'p-tail', 'Red Tail', { a: '#b4b9bc', b: '#a8291c', p: 'tail', m: 0.6, r: 0.34 }, 'old'],
    [0, 'p-ghost', 'Ghost Grey', { a: '#aeb6bb' }, 'modern'], [0, 'p-black', 'Night Black', { a: '#34383d' }, 'modern'], [0, 'p-sky', 'Sky Blue', { a: '#7fa0b8' }], [1, 'p-two', 'Two Greys', { a: '#5d6b77', b: '#b7c2c9', p: 'belly' }, 'modern'],
    [1, 'p-sand2', 'Sand and Sky', { a: '#b5966a', b: '#9db4c2', p: 'belly' }], [1, 'p-splint', 'Splinter Blue', { a: '#8fa3b2', b: '#3c5570', p: 'splinter' }, 'modern'], [1, 'p-pixel', 'Sky Blocks', { a: '#a9b7c1', b: '#5a7186', p: 'digital' }, 'modern'], [1, 'p-sea2', 'Sea Splinter', { a: '#6f98a4', b: '#28505f', p: 'splinter' }, 'modern'],
    [1, 'p-tips', 'White Wing Tips', { a: '#4d5a4a', b: '#e4e3da', p: 'tips' }, 'old'], [1, 'p-tiger', 'Jungle Stripes', { a: '#74763f', b: '#262c1c', p: 'tiger' }, 'modern'], [2, 'p-agg', 'Red Tips', { a: '#34383d', b: '#b0301f', p: 'tips' }, 'modern'], [2, 'p-copper', 'Copper Skin', { a: '#a86a45', m: 0.8, r: 0.3 }],
    [2, 'p-dawn', 'Dawn Patrol', { a: '#2b3a55', b: '#d08a4a', p: 'belly' }],
  ],
  ship: [[0, 's-grey', 'Harbour Grey', { a: '#9aa3a8' }], [0, 's-blue', 'Deep Blue', { a: '#3a5672' }], [1, 's-dazzle', 'Dazzle', { a: '#d3d6d4', b: '#2b3742', p: 'dazzle' }, 'old'], [2, 's-white', 'Black Hull, White Decks', { a: '#23272c', b: '#dedbd0', p: 'split' }, 'old'],
    [0, 's-haze', 'Haze Grey', { a: '#87929a' }, 'modern'], [0, 's-green', 'Coastal Green', { a: '#5c7263' }], [1, 's-blocks', 'Coast Blocks', { a: '#a8b4bb', b: '#4c606e', p: 'digital' }, 'modern'], [1, 's-splint', 'Northern Splinter', { a: '#cfd5d7', b: '#4d5d68', p: 'splinter' }],
    [2, 's-shadow', 'Shadow Hull', { a: '#22262b', b: '#5d6a74', p: 'splinter' }, 'modern'],
  ],
  sign: [[0, 'i-7', 'Number 7', { t: '7' }], [0, 'i-113', 'Number 113', { t: '113' }], [0, 'i-chevron', 'White Chevron', { t: 'chevron' }], [0, 'i-bolt', 'Lightning', { t: 'bolt' }], [0, 'i-clover', 'Four-leaf Clover', { t: 'clover' }], [1, 'i-shoe', 'Horseshoe', { t: 'shoe' }], [1, 'i-spade', 'Ace of Spades', { t: 'spade' }, 'old'], [1, 'i-swallow', 'Swallow', { t: 'swallow' }, 'old'], [2, 'i-compass', 'Compass Star', { t: 'compass' }], [2, 'i-shark', 'Shark Mouth', { t: 'shark' }],
    [0, 'i-04', 'Number 04', { t: '04' }], [0, 'i-66', 'Number 66', { t: '66' }], [0, 'i-302', 'Number 302', { t: '302' }], [0, 'i-anchor', 'Anchor', { t: 'anchor' }],
    [1, 'i-hazard', 'Hazard Stripes', { t: 'hazard' }, 'modern'], [1, 'i-aim', 'Crosshair', { t: 'aim' }, 'modern'], [1, 'i-dice', 'Pair of Dice', { t: 'dice' }], [1, 'i-paw', 'Wolf Track', { t: 'paw' }],
    [2, 'i-skull', 'Skull', { t: 'skull' }], [2, 'i-wings', 'Silver Wings', { t: 'wings' }],
  ],
  cloth: [[0, 'c-grey', 'Field Grey', { a: '#66706e' }, 'old'], [0, 'c-khaki', 'Khaki', { a: '#94794c' }], [0, 'c-olive', 'Olive', { a: '#5d6438' }], [0, 'c-slate', 'Slate Blue', { a: '#4d6480' }], [0, 'c-sand', 'Sand', { a: '#c0a679' }], [1, 'c-white', 'Winter White', { a: '#d9dcda' }], [1, 'c-night', 'Midnight', { a: '#29344a' }], [2, 'c-red', 'Old Guard Red', { a: '#8c2f26' }, 'old'],
    [0, 'c-coyote', 'Coyote', { a: '#957148' }, 'modern'], [0, 'c-urban', 'Urban Grey', { a: '#7b8186' }, 'modern'], [0, 'c-forest', 'Forest Green', { a: '#3a5540' }], [1, 'c-black', 'Night Black', { a: '#2a2c30' }, 'modern'],
    [1, 'c-navy', 'Navy Blue', { a: '#2f4a68' }], [2, 'c-amber', 'Amber', { a: '#a8702c' }],
  ],
  helmet: [[0, 'h-white', 'Whitewashed Helmet', { a: '#dfe0da' }], [0, 'h-sand', 'Sand Helmet', { a: '#c2a36b' }], [1, 'h-band', 'White Band', { a: '#4c5648', b: '#e8e4d6', p: 'band' }, 'old'], [2, 'h-red', 'Black with Red Band', { a: '#222326', b: '#b23322', p: 'band' }],
    [0, 'h-coyote', 'Coyote Helmet', { a: '#957148' }, 'modern'], [0, 'h-black', 'Black Helmet', { a: '#26282c' }, 'modern'], [1, 'h-blocks', 'City Blocks Helmet', { a: '#aeb3b6', b: '#3f464d', p: 'digital' }, 'modern'], [1, 'h-green', 'Splinter Helmet', { a: '#83885a', b: '#3a4a2f', p: 'splinter' }],
    [2, 'h-steel', 'Bare Steel Helmet', { a: '#aeb4ba', m: 0.9, r: 0.25 }],
  ],
  silk: [[0, 'k-green', 'Green Silk', { a: '#53683f' }], [1, 'k-red', 'Red Silk', { a: '#a03325' }], [2, 'k-night', 'Midnight Silk', { a: '#26375c' }],
    [0, 'k-sand', 'Sand Silk', { a: '#b0946a' }], [1, 'k-orange', 'Orange Silk', { a: '#c2672a' }, 'modern'], [2, 'k-black', 'Black Silk', { a: '#26282c' }, 'modern'],
  ],
  smoke: [[0, 'm-green', 'Green Smoke', { a: '#7d9a68' }], [1, 'm-red', 'Brick Red Smoke', { a: '#a8584a' }], [2, 'm-blue', 'Blue Smoke', { a: '#6586b4' }],
    [0, 'm-yellow', 'Yellow Smoke', { a: '#c0a24a' }], [1, 'm-orange', 'Orange Smoke', { a: '#c27a3e' }, 'modern'], [2, 'm-violet', 'Violet Smoke', { a: '#84679c' }, 'modern'],
  ],
};
export const ITEMS = Object.entries(L).flatMap(([kind, list]) => list.map(([grade, id, name, look, era]) => ({ id, kind, grade, name, look, era: era || null }))), item = (id) => ITEMS.find((i) => i.id === id);
export const ROWS = Math.ceil(ITEMS.length / 10);
/** Where its picture stands in public/crates.webp: a style for an element. */
export const picture = (id) => { const i = ITEMS.findIndex((o) => o.id === id); return `background-image:url(crates.webp);background-size:1000% ${ROWS * 100}%;background-position:${((i % 10) / 9) * 100}% ${(Math.floor(i / 10) / (ROWS - 1)) * 100}%`; };

// --- how many -------------------------------------------------------------------------------------------------------------------------------
/** One for each level, and one for every three finished days of orders. */
const owed = (xp = total(), d = days()) => { const n = levelOf(xp).level; return n + Math.floor(d / 3); };
export const waiting = (xp) => { const o = read(); return full() ? 0 : Math.max(0, owed(xp) - (o.opened || 0)); };
/** You have everything there is. */
export const full = () => { const own = read().own || {}; return ITEMS.every((i) => own[i.id]); };
/** What brings the next one: the level, and how many days of orders. */
export const next = () => { const n = levelOf(total()).level; return { level: n < 50 ? n + 1 : 0, days: 3 - (days() % 3) }; };
export const SHARE = () => { const own = read().own || {}; return { have: ITEMS.filter((i) => own[i.id]).length, all: ITEMS.length }; };
/** Every item: { ...item, own, finishes: the ones you have }. */
export const collection = () => { const own = read().own || {}; return ITEMS.map((i) => ({ ...i, own: !!own[i.id], finishes: own[i.id] || [] })); };

// --- opening --------------------------------------------------------------------------------------------------------------------------------
/** Three places. `own`: { id: [finishes] }. `sure`: at least one is rare or better. `era`: which of the two crates. */
export function draw(own, sure, era = 'old', rnd = Math.random) {
  const roll = () => { const r = rnd() * 100; return r < CHANCE[0] ? 0 : r < CHANCE[0] + CHANCE[1] ? 1 : 2; }, G = [roll(), roll(), roll()], out = [], any = (list) => list[Math.floor(rnd() * list.length)]; if (sure && !G.some(Boolean)) G[Math.floor(rnd() * 3)] = rnd() * 30 < CHANCE[2] ? 2 : 1;
  for (const g of G) {
    const all = ITEMS.filter((i) => !own[i.id] && !out.some((o) => o.id === i.id)), here = all.filter((i) => !i.era || i.era === era), left = here.length ? here : all, fits = left.filter((i) => i.grade === g); if (fits.length) { out.push({ id: any(fits).id }); continue; }
    const better = ITEMS.filter((i) => i.grade === g && own[i.id]).flatMap((i) => finishes(i.kind).filter((f) => !own[i.id].includes(f)).map((f) => ({ id: i.id, fin: f }))).filter((q) => !out.some((o) => o.id === q.id)); if (better.length) out.push(any(better)); else if (left.length) out.push({ id: any(left).id });
  } return out;
}
/** Opens the next crate, or shows the one that is open already: closing the page does not change what is in it. */
export const open = (era) => { const o = read(); if (!o.now && waiting()) { o.now = draw((o.own ||= {}), (o.dry || 0) >= SURE, era); o.dry = o.now.some((p) => item(p.id).grade > 0) ? 0 : (o.dry || 0) + 1; o.opened = (o.opened || 0) + 1; write(o); } return o.now || null; };
export const inside = () => read().now || null;
export const take = (n) => { const o = read(), p = o.now?.[n]; if (!p) return null; const f = ((o.own ||= {})[p.id] ||= []); if (p.fin && !f.includes(p.fin)) f.push(p.fin); o.now = null; write(o); return { ...item(p.id), fin: p.fin || null }; };

// --- wearing --------------------------------------------------------------------------------------------------------------------------------
/** What you wear in an era: { kind: { ...item, fin } }. */
export const outfit = (era) => made({ ...read().worn?.[era], m: shown() });
/** The same from { kind: { id, fin } }, also when it comes from somebody else's computer: only things that exist. And back again, to send it. */
export const made = (W) => { const out = Object.fromEntries(Object.entries(W && typeof W === 'object' ? W : {}).map(([k, w]) => { const i = item(w?.id); return [k, i?.kind === k ? { ...i, fin: finishes(k).includes(w.fin) ? w.fin : null } : null]; }).filter((e) => e[1])), m = checked(W?.m); if (m) { out.m = m; const job = ['medic', 'support'].find((j) => m[j] === 5); if (job) out.helmet = HELMETS[job]; } return out; };      // m: mastery, seen as rings, gold and the helmet of a master
export const label = (kit) => Object.fromEntries(Object.entries(kit || {}).map(([k, w]) => [k, k === 'm' ? w : { id: w.id, fin: w.fin }]));
/** Puts something on, or takes it off with id null. */
export const wear = (era, kind, id, fin = null) => { const o = read(), own = o.own || {}; if (id && !own[id]) return; const W = ((o.worn ||= {})[era] ||= {}); if (id) W[kind] = { id, fin: own[id].includes(fin) ? fin : null }; else delete W[kind]; write(o); };
