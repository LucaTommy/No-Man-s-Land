// What the player chose for sound, pointer and screen: one place for the Depot and the war, kept for the next visit.
const KEY = 'nml-set', FIRST = { volume: 0.8, ambience: 0.8, music: 0.8, mouse: 1, touch: 1, help: 'full', shake: 1, numbers: true, size: 1, tint: 'white', gore: 'some' }, SPAN = { volume: [0, 1], ambience: [0, 1], music: [0, 1], mouse: [0.3, 2.5], touch: [0.4, 2.5], shake: [0, 1], size: [0.7, 2] };
export const TINTS = { white: '#ffffff', yellow: '#ffe14a', green: '#6dff6a', cyan: '#4ff0ff', pink: '#ff7ae0' };
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } };
export const prefs = { ...FIRST };
const take = (o) => { for (const k in SPAN) if (Number.isFinite(o?.[k])) prefs[k] = Math.min(SPAN[k][1], Math.max(SPAN[k][0], o[k])); if (typeof o?.numbers === 'boolean') prefs.numbers = o.numbers; if (['full', 'little'].includes(o?.help)) prefs.help = o.help; if (TINTS[o?.tint]) prefs.tint = o.tint; if (['off', 'some', 'full'].includes(o?.gore)) prefs.gore = o.gore; };
const show = () => { const s = document.documentElement.style; s.setProperty('--ck', prefs.size); s.setProperty('--cc', TINTS[prefs.tint]); };
take(read(KEY) || read('depot-save')?.set); show();                // the first time: what was chosen in the Depot before
/** Changes something. Whoever uses it hears a 'prefs' event. */
export const setPref = (o) => { take(o); show(); try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private window: until the tab closes */ } dispatchEvent(new Event('prefs')); };
export const resetPrefs = () => setPref(FIRST);
