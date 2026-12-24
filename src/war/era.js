// Which war is being fought: 'old' (1944: The Front) or 'modern' (No Man's Land today: cities, jets, thermal sights).
// war.html?era=modern starts the modern one, and so does a map that only exists today (?map=amber-coast). Everything that differs between the two asks this file.

let want = null, on = null; try { const q = new URLSearchParams(globalThis.location?.search || ''); want = q.get('era'); on = q.get('map'); } catch { /* no address: the old war */ }
export const ERA = want === 'modern' || ['amber-coast', 'dustline', 'drowned-town', 'iron-island'].includes(on) ? 'modern' : 'old';
export const MODERN = ERA === 'modern';
/** The address of this war, kept in links for friends so they land in the same one. */
export const ERA_QUERY = MODERN ? '?era=modern' : '';
