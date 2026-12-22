// The guns, classes and names of the two armies. Gun space and the meaning of every field: see ../weapons.js.
// speed: metres a second, slower than life so you can see a bullet go. reach: how far away a bot likes to use it.

import { ARMS, ROCKET } from './arms.js';
import { MODERN } from './era.js';
import { MAP } from './maps/index.js';
import { WEAPONS } from '../weapons.js';

const UNDER = { F: [0.72, 0.18, -0.68], P: [0.12, 1, 0.05], grip: 0.75 }, SUPPORT = { F: [0.12, -0.28, -0.95], P: [1, 0.1, 0.1], grip: 0.8 };
const FIRE = { F: [0.06, 0.06, -1], P: [-1, 0.02, -0.05], grip: 1 }, WRIST = { F: [-0.05, -0.32, -1], P: [-0.9, -0.35, 0], grip: 0.9 };
const PISTOL_HOLD = { hip: [-0.15, -0.05, -0.49], ads: [-0.165, 0.045, -0.57], blade: 0.12, two: true };
const rifle = (ref) => ({ ref, hip: [-0.05, -0.03, -0.1], ads: [-0.065, 0.03, -0.11], blade: 0.74 });
const PULL = { F: [0.5, -0.1, -0.85], P: [0.3, -0.95, 0] };

const OLD_GUNS = [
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
const OLD_LAUNCHERS = [
  { ...TUBE, id: 'lnch_panzerfaust_60', name: 'Fist Rocket', move: 0.98, dmg: 430, arm: ROCKET[0], hold: { ref: [0, 0, 0.42], hip: [-0.02, 0.1, 0], ads: [-0.03, 0.12, 0], blade: 0.35 }, rhand: { at: [0, -0.027, 0.059], ...FIRE }, lhand: { at: [0, -0.028, -0.107], ...UNDER }, magOut: [-0.03, -0.02, -0.3] },
  { ...TUBE, id: 'lnch_bazooka', name: 'Tube Rocket', move: 0.93, dmg: 390, arm: ROCKET[1], hold: { ref: [0, 0, 0.3], hip: [-0.02, 0.1, 0], ads: [-0.03, 0.12, 0], blade: 0.35 }, rhand: { at: [0, -0.1, -0.06], ...FIRE }, lhand: { at: [0, -0.1, -0.2], ...UNDER }, magOut: [-0.05, -0.03, -0.3] },
];

// Today's war: the same guns as the Depot, with the numbers of a battlefield. laser: a beam shows where it points (L turns yours off).
const DEPOT = Object.fromEntries(WEAPONS.map((w) => [w.id, w])), now = (id, o) => ({ ...DEPOT[id], laser: true, ...o });
const NEW_GUNS = [
  now('rifle_ak47_akm', { spare: 150, noise: 90, speed: 300, reach: 42, falloff: 45, name: 'Rifle K47', dmg: 33 }),
  now('rifle_m4a1_sopmod', { spare: 180, noise: 85, speed: 310, reach: 40, falloff: 42, name: 'Carbine R4', dmg: 27 }),
  now('smg_hk_mp5a3', { spare: 180, noise: 65, speed: 230, reach: 24, move: 1.06, falloff: 20, dmg: 22 }),
  now('sg_remington_870_tact', { spare: 36, noise: 85, speed: 210, reach: 12, falloff: 10, dmg: 15 }),
  now('lmg_m249_saw', { spare: 300, noise: 95, speed: 300, reach: 55, falloff: 50, dmg: 24, bipod: true }),
  now('sniper_ai_awm', { spare: 30, noise: 100, speed: 380, reach: 90, dmg: 150 }),
  now('pistol_desert_eagle_50', { spare: 28, noise: 70, speed: 190, reach: 16, falloff: 15, dmg: 58 }),
  now('pistol_m1911a1', { spare: 35, noise: 60, speed: 180, reach: 14, falloff: 13 }),
];
// Amber Coast has its own four: one for each class, carried by both armies.
const OVER = { off: [0.045, -0.005, 0], F: [0.75, 0.5, -0.4], P: [-0.3, 0.3, 0.9] };      // the left hand reaches over to a handle on the right side
const COAST_GUNS = [
  { ...now('rifle_m4a1_sopmod'), id: 'rifle_scar_l_mk16', spare: 180, noise: 88, speed: 320, reach: 48, falloff: 52, name: 'Rifle S16', rpm: 620, dmg: 33, spread: 0.28, bloom: 0.17,
    hold: rifle([0, 0.02, 0.415]), rhand: { at: [0, -0.053, 0.133], ...FIRE }, lhand: { at: [0, 0.006, -0.14], ...UNDER }, recoil: { back: 0.028, up: 1.9, side: 0.6, cam: 0.45 }, charge: 0.05, chargeHand: OVER },
  { ...now('rifle_m4a1_sopmod'), id: 'smg_kriss_vector', spare: 231, noise: 62, speed: 230, reach: 22, move: 1.08, falloff: 18, name: 'SMG V45', cls: 'Submachine gun', rpm: 1150, mag: 33, dmg: 20, spread: 0.55, bloom: 0.07,
    hold: { ...rifle([0.001, 0.035, 0.3]), hip: [-0.05, -0.035, -0.1], ads: [-0.065, 0.03, -0.1] }, rhand: { at: [0.001, -0.025, 0.01], ...FIRE }, lhand: { at: [0.001, -0.035, -0.2], ...UNDER }, recoil: { back: 0.01, up: 0.55, side: 0.35, cam: 0.16 }, flash: 0.55, shell: ['brass', 0.65], magOut: [0, -0.14, 0], charge: 0.03, chargeHand: OVER },
  { ...now('lmg_m249_saw'), id: 'lmg_pkm', spare: 300, noise: 98, speed: 320, reach: 60, falloff: 60, bipod: true, name: 'Belt Gun PK', rpm: 660, mag: 100, dmg: 33, spread: 0.6, bloom: 0.1,
    hold: { ...rifle([0, 0.015, 0.57]), hip: [-0.05, -0.05, -0.06] }, rhand: { at: [0, -0.052, 0.189], ...FIRE }, lhand: { at: [0, 0.006, -0.145], ...UNDER }, recoil: { back: 0.026, up: 1.5, side: 1, cam: 0.38 } },
  { ...now('sniper_ai_awm'), id: 'sniper_barrett_m82a1', spare: 40, noise: 130, speed: 420, reach: 100, move: 0.9, name: 'Heavy Rifle .50', rpm: 100, mag: 10, dmg: 165, spread: 0.03, hipSpread: 3.8,
    hold: rifle([0, 0.145, 0.68]), rhand: { at: [0, 0.078, 0.454], ...FIRE }, lhand: { at: [0, 0.135, -0.03], ...UNDER }, recoil: { back: 0.09, up: 7.5, side: 1.4, cam: 3.8 }, flash: 2, shell: ['brass', 1.6],
    mech: { part: 'Charging_Handle', travel: 0.06 }, cycle: undefined, cycleSnd: undefined, reload: 'ar', magOut: [0, -0.15, 0], chargePart: 'Charging_Handle', charge: 0.06, chargeHand: OVER },
];
// Dustline has rifles of its own: one for each army, a rifle worked by hand for the medics, and the heaviest one of all for the scouts.
const LINE_GUNS = [
  { ...now('rifle_ak47_akm'), id: 'rifle_akb15', spare: 150, noise: 92, speed: 305, reach: 44, falloff: 48, name: 'Rifle K15', rpm: 650, mag: 30, dmg: 34, spread: 0.32, bloom: 0.2,
    hold: rifle([0, 0.0, 0.385]), rhand: { at: [0, -0.052, 0.137], ...FIRE }, lhand: { at: [0, -0.006, -0.235], ...UNDER }, recoil: { back: 0.03, up: 2, side: 0.7, cam: 0.48 }, magOut: [0, -0.14, -0.07], chargeHand: OVER },
  { ...now('rifle_m4a1_sopmod'), id: 'rifle_qbz192', spare: 180, noise: 86, speed: 315, reach: 42, falloff: 42, name: 'Rifle Q19', rpm: 750, mag: 30, dmg: 29, spread: 0.3, bloom: 0.15,
    hold: rifle([0, 0.0, 0.4]), rhand: { at: [0, -0.06, 0.138], ...FIRE }, lhand: { at: [0, 0.004, -0.2], ...UNDER }, recoil: { back: 0.023, up: 1.5, side: 0.55, cam: 0.38 }, mech: { part: 'Bolt', travel: 0.07 }, magOut: [0, -0.15, -0.03], chargePart: 'Bolt', charge: 0.07, chargeHand: OVER },
  { ...now('rifle_m4a1_sopmod'), id: 'rifle_troy_par', spare: 60, noise: 90, speed: 340, reach: 50, falloff: 70, name: 'Pump Rifle TR', cls: 'Pump-action rifle', mode: 'semi', rpm: 88, mag: 10, dmg: 68, spread: 0.1, bloom: 0.1,
    hold: rifle([0, 0.02, 0.385]), rhand: { at: [0, -0.042, 0.126], ...FIRE }, lhand: { part: 'Pump', at: [0, -0.034, -0.08], ...UNDER }, recoil: { back: 0.045, up: 4, side: 0.9, cam: 1.3 }, flash: 1, shell: ['brass', 0.95],
    mech: {}, cycle: 'pump', cycleSnd: [0.2, 0.42], magOut: [0, -0.14, 0], chargePart: 'Pump', charge: 0.085, chargeHand: { off: [0, -0.034, -0.08], ...UNDER } },
  { ...now('sniper_ai_awm'), id: 'sniper_ba50', spare: 25, noise: 130, speed: 440, reach: 105, move: 0.88, name: 'Bolt Rifle .50', rpm: 44, mag: 5, dmg: 215, spread: 0.015, hipSpread: 3.8,
    hold: rifle([0, 0.02, 0.48]), rhand: { at: [0, -0.04, 0.13], ...FIRE }, lhand: { at: [0, 0.0, -0.3], ...UNDER }, recoil: { back: 0.09, up: 7.5, side: 1.3, cam: 3.8 }, flash: 2, shell: ['brass', 1.6],
    turned: 'Bolt', boltAt: [-0.06, -0.04, 0.09], magOut: [0, -0.15, 0] },
];
const LINE = MAP.id === 'dustline'; if (MAP.desert) NEW_GUNS.push(...(LINE ? [...COAST_GUNS.filter((g) => g.id === 'lmg_pkm'), ...LINE_GUNS] : COAST_GUNS));
const NEW_LAUNCHERS = [{ ...DEPOT.lnch_rpg7, spare: 2, noise: 100, cls: 'Rocket', dmg: 460, arm: ROCKET[0] },
  { ...TUBE, id: 'lnch_fim92_stinger', name: 'Homing Launcher', spare: 1, move: 0.92, dmg: 340, arm: ARMS.stinger, reloadPace: 0.85, magPart: 'Battery_Coolant', hold: { ref: [0, 0, 0.25], hip: [-0.02, 0.1, 0], ads: [-0.03, 0.12, 0], blade: 0.35 }, rhand: { at: [0.005, -0.1, -0.15], ...FIRE }, lhand: { at: [0.005, -0.045, -0.42], ...UNDER }, magOut: [-0.03, -0.14, -0.05] }];
export const GUNS = MODERN ? NEW_GUNS : OLD_GUNS, LAUNCHERS = MODERN ? NEW_LAUNCHERS : OLD_LAUNCHERS;
export const ALL = [...GUNS, ...LAUNCHERS];
/** Everybody has something against steel. Today the assault soldier has the heavy rocket and the others one that finds its own way; in 1944 each army has its own tube. */
export const launcherOf = (s) => (MODERN ? LAUNCHERS[s.cls === 'assault' ? 0 : 1] : LAUNCHERS[s.team]);
/** The most rounds somebody carries for a gun besides what is in it. */
export const most = (g, s) => (g.def.projectile ? CLASSES[s.cls].rockets - 1 : g.def.spare ?? Infinity);
export const gunOfId = (id) => ALL.find((g) => g.id === id);

/** What each class carries and does. `gear` is what the H key puts down. */
const OLD_CLASSES = {
  assault: { name: 'Assault', gun: ['ww2_mp40', 'ww2_thompson_m1928'], frags: 4, smokes: 1, rockets: 3, gear: null, about: 'Fast and close. Carries grenades and the most rockets.' },
  medic: { name: 'Medic', gun: ['ww2_gewehr_43', 'ww2_m1_garand'], frags: 2, smokes: 3, rockets: 2, gear: 'bandages', about: 'Gets fallen soldiers back on their feet. H drops a medical bag.' },
  support: { name: 'Support', gun: ['lmg_mg42', 'ww2_browning_bar'], frags: 2, smokes: 1, rockets: 2, gear: 'ammo', about: 'Pins them down. H drops ammunition. Crouch and stand still for a steady gun.' },
  scout: { name: 'Scout', gun: ['ww2_kar98k', 'ww2_lee_enfield_no4'], frags: 2, smokes: 1, rockets: 2, gear: 'flare', about: 'Kills from far away. H fires a flare that shows every enemy below it.' },
};
const NEW_CLASSES = {
  assault: { name: 'Assault', gun: ['rifle_ak47_akm', 'rifle_m4a1_sopmod'], frags: 4, smokes: 1, rockets: 3, gear: null, about: 'Rifle with a laser, grenades, and the heavy rocket: the best against tanks.' },
  medic: { name: 'Medic', gun: ['smg_hk_mp5a3', 'smg_hk_mp5a3'], frags: 2, smokes: 3, rockets: 2, gear: 'bandages', about: 'Quiet and fast. Gets fallen soldiers back on their feet. H drops a medical bag.' },
  support: { name: 'Support', gun: ['lmg_m249_saw', 'lmg_m249_saw'], frags: 2, smokes: 1, rockets: 2, gear: 'ammo', about: 'A hundred rounds a belt. H drops ammunition. Repairs vehicles.' },
  scout: { name: 'Scout', gun: ['sniper_ai_awm', 'sniper_ai_awm'], frags: 2, smokes: 1, rockets: 2, gear: 'flare', about: 'Kills from far away. H fires a flare that shows every enemy below it.' },
};
if (MAP.desert) for (const [k, id, about] of [['assault', 'rifle_scar_l_mk16', 'A hard-hitting rifle with a laser, grenades, and the heavy rocket: the best against tanks.'], ['medic', 'smg_kriss_vector', 'Very fast, up close. Gets fallen soldiers back on their feet. H drops a medical bag.'], ['support', 'lmg_pkm', 'A heavy belt-fed gun. H drops ammunition. Repairs vehicles.'], ['scout', 'sniper_barrett_m82a1', 'Ten rounds without working a bolt. H fires a flare that shows every enemy below it.']]) Object.assign(NEW_CLASSES[k], { gun: [id, id], about });
if (LINE) for (const [k, gun, about] of [['assault', ['rifle_akb15', 'rifle_qbz192'], 'Your army’s own rifle with a laser, grenades, and the heavy rocket: the best against tanks.'], ['medic', ['rifle_troy_par', 'rifle_troy_par'], 'A pump rifle: two hits, from far too. Gets fallen soldiers back on their feet. H drops a medical bag.'], ['scout', ['sniper_ba50', 'sniper_ba50'], 'The heaviest bullet there is, one at a time. H fires a flare that shows every enemy below it.']]) Object.assign(NEW_CLASSES[k], { gun, about });
for (const [k, C] of Object.entries(MODERN ? NEW_CLASSES : OLD_CLASSES)) if (k !== 'assault') C.about += MODERN ? ' Homing missiles against aircraft and tanks.' : ' Two rockets against tanks and planes.';
export const CLASSES = MODERN ? NEW_CLASSES : OLD_CLASSES;
export const ORDER = Object.keys(CLASSES);

const OLD_ARMIES = [
  { id: 'ge', name: 'Germany', of: 'German', skin: 'Soldier', side: 'hist_walther_p38', flag: ['#1b1b1b', '#c8102e', '#f2b632'], tracer: [4.6, 5.8, 1.7] },
  { id: 'us', name: 'United States', of: 'American', skin: 'Infantry', side: 'pistol_m1911a1', flag: 'us', tracer: [7.2, 3, 0.9] },
];
// Two made-up armies: no real country, flag or badge. The Pact wears black, the Coalition green.
const NEW_ARMIES = [
  { id: 'pact', name: 'Iron Pact', of: 'Pact', skin: 'Pact', side: 'pistol_desert_eagle_50', flag: ['#25272b', '#a3231f', '#25272b'], tracer: [7.4, 2.2, 1.2], laser: [1, 0.12, 0.08] },
  { id: 'coal', name: 'Coalition', of: 'Coalition', skin: 'Coalition', side: 'pistol_m1911a1', flag: ['#1f4f8a', '#e6e2d6', '#1f4f8a'], tracer: [3.4, 6.6, 2.4], laser: [0.2, 1, 0.25] },
];
export const ARMIES = MODERN ? NEW_ARMIES : OLD_ARMIES;
export const SQUADS = ['Apples', 'Butter', 'Charlie', 'Duff', 'Edward', 'Freddy', 'George'];
export const SIZE = 32, TEAM = 5;                           // soldiers in an army, in a squad
const OLD_NAMES = [
  'Albrecht Bauer Becker Brandt Dietrich Engel Fischer Franke Fuchs Graf Haas Hartmann Hoffmann Jung Kaiser Keller Koch Krause Lange Lehmann Lorenz Maier Neumann Otto Peters Richter Roth Schubert Seidel Sommer Vogel Vogt Wagner Weber Winkler Wolf Ziegler Zimmermann'.split(' '),
  'Adams Baker Bennett Brooks Carter Collins Cooper Davis Dawson Ellis Evans Fisher Foster Grant Harris Hayes Hughes Jackson Kelly Lewis Mason Miller Morgan Murphy Nelson Parker Porter Reed Riley Russell Sawyer Sullivan Taylor Turner Walker Ward Wilson Young'.split(' '),
];
const NEW_NAMES = [
  'Antonov Barin Belov Danko Drago Egorov Farkas Gorin Hadek Ivko Jarek Kador Karev Kostin Lazar Lenko Markov Milos Novak Orlov Pavlek Petrov Radek Rusin Savin Sokol Stanek Tarkov Teodor Urban Valek Vasko Volkov Yarin Zoran Zubek'.split(' '),
  'Abbott Bishop Blake Boyd Calder Chase Cross Dalton Drake Ellison Finch Fletcher Garrett Hale Hunter Irwin Keane Knox Lane Lowell Maddox Mercer Nash Pierce Quinn Reyes Rhodes Shaw Slade Stone Tate Vance Wade Walsh Wolfe York'.split(' '),
];
export const NAMES = MODERN ? NEW_NAMES : OLD_NAMES;
