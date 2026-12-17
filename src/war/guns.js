// The guns, classes and names of the two armies. Gun space and the meaning of every field: see ../weapons.js.
// speed: metres a second, slower than life so you can see a bullet go. reach: how far away a bot likes to use it.

import { ROCKET } from './arms.js';

const UNDER = { F: [0.72, 0.18, -0.68], P: [0.12, 1, 0.05], grip: 0.75 }, SUPPORT = { F: [0.12, -0.28, -0.95], P: [1, 0.1, 0.1], grip: 0.8 };
const FIRE = { F: [0.06, 0.06, -1], P: [-1, 0.02, -0.05], grip: 1 }, WRIST = { F: [-0.05, -0.32, -1], P: [-0.9, -0.35, 0], grip: 0.9 };
const PISTOL_HOLD = { hip: [-0.15, -0.05, -0.49], ads: [-0.165, 0.045, -0.57], blade: 0.12, two: true };
const rifle = (ref) => ({ ref, hip: [-0.05, -0.03, -0.1], ads: [-0.065, 0.03, -0.11], blade: 0.74 });
const PULL = { F: [0.5, -0.1, -0.85], P: [0.3, -0.95, 0] };

export const GUNS = [
  {
    id: 'ww2_thompson_m1928', spare: 150, noise: 70, speed: 200, reach: 22, move: 1.02, falloff: 18, name: 'Drum Sub 28', cls: 'Submachine gun', mode: 'auto', rpm: 700, mag: 50, dmg: 23, spread: 0.75, bloom: 0.15,
    hold: rifle([0, -0.02, 0.36]), rhand: { at: [0, -0.02, 0.072], ...FIRE }, lhand: { at: [0, -0.012, -0.235], ...UNDER },
    recoil: { back: 0.02, up: 1.7, side: 0.8, cam: 0.4 }, flash: 0.8, shell: ['brass', 0.62],
    mech: { part: 'Bolt', travel: 0.05 }, reload: 'ar', reloadPace: 0.82, magPart: 'Drum_Mag', magOut: [-0.16, -0.03, 0.02], chargePart: 'Bolt', charge: 0.06, chargeHand: { off: [0, 0.04, -0.07], ...PULL },
  },
  {
    id: 'ww2_mp40', spare: 160, noise: 70, speed: 200, reach: 24, move: 1.05, falloff: 20, name: 'Sub 40', cls: 'Submachine gun', mode: 'auto', rpm: 540, mag: 32, dmg: 27, spread: 0.6, bloom: 0.13,
    hold: rifle([0, 0.0, 0.425]), rhand: { at: [0, -0.012, 0.1], ...FIRE }, lhand: { at: [0, 0.03, -0.12], ...UNDER },
    recoil: { back: 0.018, up: 1.4, side: 0.6, cam: 0.36 }, flash: 0.75, shell: ['brass', 0.62],
    mech: { part: 'Bolt', travel: 0.05 }, reload: 'ar', reloadPace: 0.95, magPart: 'Magazine', magOut: [0, -0.18, 0], chargePart: 'Bolt', charge: 0.06, chargeHand: { off: [-0.035, 0, -0.06], ...PULL },
  },
  {
    id: 'ww2_m1_garand', spare: 80, noise: 90, speed: 290, reach: 45, falloff: 60, name: 'Semi Rifle M1', cls: 'Semi-automatic rifle', mode: 'semi', rpm: 270, mag: 8, dmg: 46, spread: 0.2, bloom: 0.55,
    hold: rifle([0, -0.045, 0.43]), rhand: { at: [0, -0.02, 0.175], ...WRIST }, lhand: { at: [0, 0.008, -0.19], ...UNDER },
    recoil: { back: 0.042, up: 4.4, side: 1, cam: 1.2 }, flash: 1, shell: ['brass', 0.95],
    mech: { part: 'Bolt', travel: 0.08, lock: true }, reload: 'clip', magPart: 'EnBloc_Clip', magOut: [0, 0.11, 0.01], boltAt: [0.04, 0.0, 0.0],
  },
  {
    id: 'ww2_gewehr_43', spare: 80, noise: 90, speed: 290, reach: 45, falloff: 60, name: 'Semi Rifle 43', cls: 'Semi-automatic rifle', mode: 'semi', rpm: 240, mag: 10, dmg: 45, spread: 0.22, bloom: 0.6,
    hold: rifle([0.006, -0.04, 0.54]), rhand: { at: [0.006, 0.0, 0.275], ...WRIST }, lhand: { at: [0.006, 0.012, -0.09], ...UNDER },
    recoil: { back: 0.044, up: 4.8, side: 1.1, cam: 1.25 }, flash: 1, shell: ['brass', 0.95],
    mech: { part: 'Bolt', travel: 0.08 }, reload: 'ak', magPart: 'Magazine', magOut: [0, -0.12, -0.05], magOutRot: [-0.6, 0, 0], chargePart: 'Bolt', charge: 0.08, chargeHand: { off: [-0.03, 0.0, 0.0], ...PULL },
  },
  {
    id: 'ww2_browning_bar', spare: 180, noise: 95, speed: 270, reach: 50, move: 0.93, falloff: 50, name: 'Auto Rifle 18', cls: 'Light machine gun', mode: 'auto', rpm: 480, mag: 20, dmg: 34, spread: 0.45, bloom: 0.24, bipod: true,
    hold: rifle([0, -0.02, 0.585]), rhand: { at: [0, 0.0, 0.31], ...WRIST }, lhand: { at: [0, 0.004, -0.09], ...UNDER },
    recoil: { back: 0.032, up: 2.4, side: 1, cam: 0.7 }, flash: 1.1, shell: ['brass', 0.95],
    mech: { part: 'Charging_Handle', travel: 0 }, reload: 'ar', reloadPace: 0.85, magPart: 'Magazine', magOut: [0, -0.16, 0.02], chargePart: 'Charging_Handle', charge: 0.07, chargeHand: { off: [-0.02, 0, 0], ...PULL },
  },
  {
    id: 'lmg_mg42', heavy: true, spare: 250, noise: 100, speed: 270, reach: 55, move: 0.86, falloff: 50, name: 'Belt Gun 42', cls: 'Machine gun', mode: 'auto', rpm: 1050, mag: 50, dmg: 22, spread: 0.85, bloom: 0.13, bipod: true,
    hold: { ...rifle([0.05, 0.02, 0.585]), hip: [-0.05, -0.05, -0.06] }, rhand: { at: [0.05, -0.045, 0.22], ...FIRE }, lhand: { at: [0.05, -0.005, -0.06], ...UNDER },
    recoil: { back: 0.02, up: 1.3, side: 1.1, cam: 0.42 }, flash: 1.15, shell: ['brass', 0.9],
    mech: { part: 'Charging_Handle', travel: 0 }, reload: 'belt', reloadPace: 1.05, magPart: 'Ammo_Drum', magOut: [-0.16, -0.05, 0],
  },
  {
    id: 'ww2_kar98k', spare: 45, noise: 100, speed: 340, reach: 80, move: 0.98, name: 'Bolt Rifle 98', cls: 'Bolt-action rifle', mode: 'semi', rpm: 50, mag: 5, dmg: 96, spread: 0.03, hipSpread: 2.2, bloom: 0, scope: true,
    hold: rifle([0, -0.045, 0.44]), rhand: { at: [0, -0.01, 0.17], ...WRIST }, lhand: { at: [0, 0.012, -0.2], ...UNDER },
    recoil: { back: 0.06, up: 6, side: 1, cam: 2.4 }, flash: 1.3, shell: ['brass', 1],
    mech: {}, cycle: 'bolt', cycleSnd: [0.42, 0.72], reload: 'stripper', clipOnly: true, magPart: 'Stripper_Clip', magOut: [0, 0.1, 0], boltAt: [0.04, -0.03, 0.055],
  },
  {
    id: 'ww2_lee_enfield_no4', spare: 50, noise: 100, speed: 340, reach: 80, move: 0.98, name: 'Bolt Rifle Mk4', cls: 'Bolt-action rifle', mode: 'semi', rpm: 56, mag: 10, dmg: 88, spread: 0.04, hipSpread: 2.2, bloom: 0, scope: true,
    hold: rifle([0, -0.045, 0.445]), rhand: { at: [0, -0.012, 0.18], ...WRIST }, lhand: { at: [0, 0.012, -0.2], ...UNDER },
    recoil: { back: 0.056, up: 5.6, side: 1, cam: 2.2 }, flash: 1.3, shell: ['brass', 1],
    mech: {}, cycle: 'bolt', cycleSnd: [0.42, 0.72], reload: 'boltmag', magPart: 'Magazine', magOut: [0, -0.12, 0], boltAt: [0.04, -0.03, 0.05],
  },
  {
    id: 'pistol_m1911a1', spare: 35, noise: 60, speed: 170, reach: 14, move: 1.06, falloff: 13, name: 'Pistol M11', cls: 'Pistol', mode: 'semi', rpm: 400, mag: 7, dmg: 38, spread: 0.45, bloom: 0.5,
    hold: { ref: [0, -0.02, 0.058], ...PISTOL_HOLD }, rhand: { at: [0, -0.016, 0.052], ...FIRE }, lhand: { at: [-0.018, -0.034, 0.038], ...SUPPORT },
    recoil: { back: 0.03, up: 6.5, side: 1.6, cam: 0.75 }, flash: 0.6, shell: ['brass', 0.6],
    mech: { part: 'Slide', travel: 0.045, lock: true }, hammer: 0.9, reload: 'pistol', magPart: 'Magazine', magOut: [0, -0.12, 0.03], chargePart: 'Slide', charge: 0.045, chargeHand: { off: [-0.004, 0.02, 0.06], F: [0.85, -0.2, -0.45], P: [0.15, -1, 0] },
  },
  {
    id: 'hist_walther_p38', spare: 40, noise: 60, speed: 170, reach: 14, move: 1.06, falloff: 13, name: 'Pistol P8', cls: 'Pistol', mode: 'semi', rpm: 420, mag: 8, dmg: 34, spread: 0.42, bloom: 0.45,
    hold: { ref: [0, -0.02, 0.07], ...PISTOL_HOLD }, rhand: { at: [0, -0.016, 0.064], ...FIRE }, lhand: { at: [-0.018, -0.034, 0.05], ...SUPPORT },
    recoil: { back: 0.028, up: 5.8, side: 1.4, cam: 0.7 }, flash: 0.6, shell: ['brass', 0.6],
    mech: { part: 'Slide', travel: 0.042, lock: true }, hammer: 0.9, reload: 'pistol', magPart: 'Magazine', magOut: [0, -0.12, 0.03], chargePart: 'Slide', charge: 0.042, chargeHand: { off: [-0.004, 0.02, 0.06], F: [0.85, -0.2, -0.45], P: [0.15, -1, 0] },
  },
];
/** Against tanks. One shot, then a new one from the back. */
const TUBE = { rocket: true, shell: null, spare: 2, noise: 100, cls: 'Rocket', mode: 'semi', rpm: 60, mag: 1, spread: 0.25, bloom: 0, projectile: true, mech: {}, reload: 'rocket', magPart: 'Warhead', flash: 1.6, recoil: { back: 0.05, up: 3, side: 1, cam: 2.4 } };
export const LAUNCHERS = [
  { ...TUBE, id: 'lnch_panzerfaust_60', name: 'Fist Rocket', move: 0.98, dmg: 430, arm: ROCKET[0], hold: { ref: [0, 0, 0.42], hip: [-0.02, 0.1, 0], ads: [-0.03, 0.12, 0], blade: 0.35 }, rhand: { at: [0, -0.027, 0.059], ...FIRE }, lhand: { at: [0, -0.028, -0.107], ...UNDER }, magOut: [-0.03, -0.02, -0.3] },
  { ...TUBE, id: 'lnch_bazooka', name: 'Tube Rocket', move: 0.93, dmg: 390, arm: ROCKET[1], hold: { ref: [0, 0, 0.3], hip: [-0.02, 0.1, 0], ads: [-0.03, 0.12, 0], blade: 0.35 }, rhand: { at: [0, -0.1, -0.06], ...FIRE }, lhand: { at: [0, -0.1, -0.2], ...UNDER }, magOut: [-0.05, -0.03, -0.3] },
];
export const ALL = [...GUNS, ...LAUNCHERS];
export const gunOfId = (id) => ALL.find((g) => g.id === id);

/** What each class carries and does. `gear` is what the H key puts down. */
export const CLASSES = {
  assault: { name: 'Assault', gun: ['ww2_mp40', 'ww2_thompson_m1928'], frags: 4, smokes: 1, gear: null, about: 'Fast and close. Carries grenades, and rockets against tanks.' },
  medic: { name: 'Medic', gun: ['ww2_gewehr_43', 'ww2_m1_garand'], frags: 2, smokes: 3, gear: 'bandages', about: 'Gets fallen soldiers back on their feet. H drops a medical bag.' },
  support: { name: 'Support', gun: ['lmg_mg42', 'ww2_browning_bar'], frags: 2, smokes: 1, gear: 'ammo', about: 'Pins them down. H drops ammunition. Crouch and stand still for a steady gun.' },
  scout: { name: 'Scout', gun: ['ww2_kar98k', 'ww2_lee_enfield_no4'], frags: 2, smokes: 1, gear: 'flare', about: 'Kills from far away. H fires a flare that shows every enemy below it.' },
};
export const ORDER = Object.keys(CLASSES);

export const ARMIES = [
  { id: 'ge', name: 'Germany', of: 'German', skin: 'Soldier', side: 'hist_walther_p38', flag: ['#1b1b1b', '#c8102e', '#f2b632'], tracer: [4.6, 5.8, 1.7] },
  { id: 'us', name: 'United States', of: 'American', skin: 'Infantry', side: 'pistol_m1911a1', flag: 'us', tracer: [7.2, 3, 0.9] },
];
export const SQUADS = ['Apples', 'Butter', 'Charlie', 'Duff', 'Edward', 'Freddy', 'George', 'Harry'];
export const SIZE = 32, TEAM = 4;                           // soldiers in an army, in a squad
export const NAMES = [
  'Albrecht Bauer Becker Brandt Dietrich Engel Fischer Franke Fuchs Graf Haas Hartmann Hoffmann Jung Kaiser Keller Koch Krause Lange Lehmann Lorenz Maier Neumann Otto Peters Richter Roth Schubert Seidel Sommer Vogel Vogt Wagner Weber Winkler Wolf Ziegler Zimmermann'.split(' '),
  'Adams Baker Bennett Brooks Carter Collins Cooper Davis Dawson Ellis Evans Fisher Foster Grant Harris Hayes Hughes Jackson Kelly Lewis Mason Miller Morgan Murphy Nelson Parker Porter Reed Riley Russell Sawyer Sullivan Taylor Turner Walker Ward Wilson Young'.split(' '),
];
