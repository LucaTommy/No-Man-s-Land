// Weapon data. All positions are metres in gun space: muzzle toward -Z, +Y up, +X right.
//
// hold.ref      point on the gun that sits at the hold anchor (usually the butt)
// hold.hip/ads  anchor, as an offset from the right shoulder joint in aim space
// lh / rh       hand contacts: F = direction the fingers leave the wrist, P = direction the palm faces

const UNDER = { F: [0.72, 0.18, -0.68], P: [0.12, 1, 0.05], grip: 0.75 };         // cupping a handguard from below
const SUPPORT = { F: [0.12, -0.28, -0.95], P: [1, 0.1, 0.1], grip: 0.8 };           // wrapped over the firing hand
const VERTICAL = { F: [0.25, 0.1, -0.95], P: [1, 0, 0.2], grip: 1 };                // closed around a vertical grip
const FIRE = { F: [0.06, 0.06, -1], P: [-1, 0.02, -0.05], grip: 1 };                // firing hand on a pistol grip
const WRIST = { F: [-0.05, -0.32, -1], P: [-0.9, -0.35, 0], grip: 0.9 };            // firing hand on a straight stock

const PISTOL_HOLD = { hip: [-0.135, 0.0, -0.45], ads: [-0.165, 0.1, -0.49], blade: 0.12, two: true };
const rifle = (ref) => ({ ref, hip: [-0.05, -0.03, -0.1], ads: [-0.065, 0.03, -0.11], blade: 0.6 });

export const WEAPONS = [
  {
    id: 'rifle_m4a1_sopmod', name: 'M4A1', cls: 'Assault rifle', mode: 'auto', rpm: 780, mag: 30, dmg: 27, spread: 0.35, bloom: 0.16,
    hold: rifle([0, 0.02, 0.375]), rhand: { at: [0, -0.045, 0.14], ...FIRE }, lhand: { at: [0, 0.008, -0.15], ...UNDER },
    recoil: { back: 0.022, up: 1.5, side: 0.5, cam: 0.36 }, flash: 0.8, shell: ['brass', 0.9],
    mech: {}, reload: 'ar', magPart: 'Magazine', magOut: [0, -0.15, 0.01], chargePart: 'Charging_Handle', charge: 0.06, chargeHand: { off: [-0.02, 0.01, 0.02], F: [0.5, -0.1, -0.85], P: [0.3, -0.95, 0] },
    snd: { crack: 1, cut: 5200, body: 0.085, sub: 105, subAmp: 0.7, tail: 0.5, tailLen: 0.8 },
  },
  {
    id: 'rifle_ak47_akm', name: 'AKM', cls: 'Assault rifle', mode: 'auto', rpm: 600, mag: 30, dmg: 34, spread: 0.45, bloom: 0.24,
    hold: rifle([0, -0.005, 0.425]), rhand: { at: [0, -0.045, 0.158], ...FIRE }, lhand: { at: [0, 0.006, -0.15], ...UNDER },
    recoil: { back: 0.032, up: 2.3, side: 0.8, cam: 0.55 }, flash: 1, shell: ['brass', 0.95],
    mech: { part: 'Bolt', travel: 0.075 }, reload: 'ak', magPart: 'Magazine', magOut: [0, -0.12, -0.09], magOutRot: [-0.75, 0, 0], chargePart: 'Bolt', charge: 0.075, chargeHand: { off: [0.045, -0.005, 0.0], F: [0.75, 0.5, -0.4], P: [-0.3, 0.3, 0.9] },
    snd: { crack: 0.9, cut: 3900, body: 0.11, sub: 88, subAmp: 0.9, tail: 0.55, tailLen: 0.95 },
  },
  {
    id: 'smg_hk_mp5a3', name: 'MP5A3', cls: 'Submachine gun', mode: 'auto', rpm: 800, mag: 30, dmg: 19, spread: 0.5, bloom: 0.1,
    hold: { ...rifle([0.004, 0.03, 0.31]), hip: [-0.05, -0.035, -0.1], ads: [-0.065, 0.03, -0.1] }, rhand: { at: [0.004, -0.02, 0.066], ...FIRE }, lhand: { at: [0.004, 0.022, -0.17], ...UNDER },
    recoil: { back: 0.014, up: 0.9, side: 0.4, cam: 0.22 }, flash: 0.55, shell: ['brass', 0.62],
    mech: {}, reload: 'hk', magPart: 'Magazine', magOut: [0, -0.16, -0.02], chargePart: 'Charging_Handle', charge: 0.085, chargeHand: { off: [-0.02, 0.012, 0], F: [0.35, 0.1, -0.9], P: [0.5, -0.85, 0] },
    snd: { crack: 0.65, cut: 4200, body: 0.06, sub: 135, subAmp: 0.45, tail: 0.32, tailLen: 0.5 },
  },
  {
    id: 'pistol_m1911a1', name: 'M1911A1', cls: 'Pistol', mode: 'semi', rpm: 420, mag: 7, dmg: 38, spread: 0.45, bloom: 0.5,
    hold: { ref: [0, -0.02, 0.058], ...PISTOL_HOLD }, rhand: { at: [0, -0.016, 0.052], ...FIRE }, lhand: { at: [-0.018, -0.034, 0.038], ...SUPPORT },
    recoil: { back: 0.03, up: 6.5, side: 1.6, cam: 0.75 }, flash: 0.6, shell: ['brass', 0.6],
    mech: { part: 'Slide', travel: 0.045, lock: true }, hammer: 0.9, reload: 'pistol', magPart: 'Magazine', magOut: [0, -0.12, 0.03], chargePart: 'Slide', charge: 0.045, chargeHand: { off: [-0.004, 0.02, 0.06], F: [0.85, -0.2, -0.45], P: [0.15, -1, 0] },
    snd: { crack: 0.75, cut: 3600, body: 0.08, sub: 110, subAmp: 0.6, tail: 0.4, tailLen: 0.6 },
  },
  {
    id: 'pistol_desert_eagle_50', name: 'Desert Eagle', cls: 'Pistol', mode: 'semi', rpm: 260, mag: 7, dmg: 72, spread: 0.4, bloom: 0.9,
    hold: { ref: [0, -0.02, 0.084], ...PISTOL_HOLD }, rhand: { at: [0, -0.014, 0.078], ...FIRE }, lhand: { at: [-0.02, -0.034, 0.062], ...SUPPORT },
    recoil: { back: 0.05, up: 13, side: 2.6, cam: 1.5 }, flash: 1.15, shell: ['brass', 0.85],
    mech: { part: 'Slide', travel: 0.055, lock: true }, hammer: 0.9, reload: 'pistol', magPart: 'Magazine', magOut: [0, -0.13, 0.03], chargePart: 'Slide', charge: 0.055, chargeHand: { off: [-0.004, 0.02, 0.07], F: [0.85, -0.2, -0.45], P: [0.15, -1, 0] },
    snd: { crack: 1, cut: 3000, body: 0.13, sub: 72, subAmp: 1, tail: 0.6, tailLen: 1.0 },
  },
  {
    id: 'rev_colt_python_357', name: 'Colt Python', cls: 'Revolver', mode: 'semi', rpm: 170, mag: 6, dmg: 64, spread: 0.3, bloom: 0.7,
    hold: { ref: [0, -0.025, 0], ...PISTOL_HOLD }, rhand: { at: [0, -0.018, -0.002], ...FIRE }, lhand: { at: [-0.018, -0.034, -0.022], ...SUPPORT },
    recoil: { back: 0.042, up: 11, side: 2, cam: 1.2 }, flash: 1, shell: null,
    mech: {}, cylinder: 6, hammer: -0.85, reload: 'revolver',
    snd: { crack: 0.95, cut: 3400, body: 0.11, sub: 80, subAmp: 0.9, tail: 0.55, tailLen: 0.9 },
  },
  {
    id: 'sg_remington_870_tact', name: 'Remington 870', cls: 'Pump shotgun', mode: 'semi', rpm: 72, mag: 6, dmg: 14, pellets: 9, spread: 2.1, bloom: 0,
    hold: rifle([0, -0.02, 0.475]), rhand: { at: [0, -0.005, 0.215], ...WRIST }, lhand: { part: 'Pump', at: [0, -0.03, 0.01], ...UNDER },
    recoil: { back: 0.06, up: 6.5, side: 1.4, cam: 2.1 }, flash: 1.25, shell: ['shotgun', 1],
    mech: {}, cycle: 'pump', cycleSnd: [0.2, 0.42], reload: 'tube', port: [0, 0.02, 0.03], round: 'shotgun',
    snd: { crack: 0.8, cut: 2300, body: 0.16, sub: 62, subAmp: 1.1, tail: 0.65, tailLen: 1.1 },
  },
  {
    id: 'sg_coach_sawed_off', name: 'Sawed-off Coach', cls: 'Double barrel', mode: 'semi', rpm: 300, mag: 2, dmg: 13, pellets: 12, spread: 4, bloom: 0,
    hold: { ref: [0, -0.02, 0.28], hip: [-0.05, -0.15, -0.15], ads: [-0.075, -0.03, -0.17], blade: 0.5 }, rhand: { at: [0, -0.014, 0.182], ...WRIST }, lhand: { part: 'Barrel_Hinge', at: [0, -0.022, -0.095], ...UNDER },
    recoil: { back: 0.075, up: 11, side: 2.4, cam: 2.6 }, flash: 1.5, shell: null,
    mech: {}, reload: 'break', round: 'shotgun',
    snd: { crack: 0.85, cut: 2000, body: 0.19, sub: 55, subAmp: 1.2, tail: 0.7, tailLen: 1.2 },
  },
  {
    id: 'west_winchester_1873', name: 'Winchester 1873', cls: 'Lever action', mode: 'semi', rpm: 95, mag: 12, dmg: 52, spread: 0.25, bloom: 0.2,
    hold: rifle([0, -0.02, 0.478]), rhand: { at: [0, 0.012, 0.19], ...WRIST }, lhand: { at: [0, 0.01, -0.15], ...UNDER },
    recoil: { back: 0.04, up: 4, side: 0.9, cam: 1.2 }, flash: 0.9, shell: ['brass', 0.8], smoke: 2.2,
    mech: {}, cycle: 'lever', cycleSnd: [0.14, 0.34], reload: 'tube', port: [0.024, 0.035, 0.04], round: 'brass',
    snd: { crack: 0.8, cut: 2900, body: 0.12, sub: 78, subAmp: 0.9, tail: 0.6, tailLen: 1.1 },
  },
  {
    id: 'sniper_ai_awm', name: 'AWM', cls: 'Sniper rifle', mode: 'semi', rpm: 48, mag: 5, dmg: 190, spread: 0.02, hipSpread: 3.2, bloom: 0, scope: true,
    hold: rifle([0, 0.125, 0.6]), rhand: { at: [0, 0.07, 0.298], ...FIRE }, lhand: { at: [0, 0.1, -0.02], ...UNDER },
    recoil: { back: 0.07, up: 6, side: 1, cam: 3.2 }, flash: 1.5, shell: ['brass', 1.3],
    mech: {}, cycle: 'bolt', cycleSnd: [0.42, 0.72], reload: 'boltmag', magPart: 'Magazine', magOut: [0, -0.13, 0.0],
    snd: { crack: 1.2, cut: 4400, body: 0.17, sub: 52, subAmp: 1.2, tail: 0.85, tailLen: 1.8 },
  },
  {
    id: 'lmg_m249_saw', name: 'M249 SAW', cls: 'Machine gun', mode: 'auto', rpm: 850, mag: 100, dmg: 25, spread: 0.7, bloom: 0.1,
    hold: { ...rifle([0, 0.015, 0.5]), hip: [-0.05, -0.05, -0.06] }, rhand: { at: [0, -0.062, 0.187], ...FIRE }, lhand: { at: [0, -0.012, -0.14], ...UNDER },
    recoil: { back: 0.02, up: 1.1, side: 0.9, cam: 0.3 }, flash: 1.05, shell: ['brass', 0.9],
    mech: { part: 'Charging_Handle', travel: 0 }, reload: 'belt', magPart: 'Ammo_Box', magOut: [-0.04, -0.17, 0],
    snd: { crack: 1, cut: 4300, body: 0.09, sub: 95, subAmp: 0.85, tail: 0.5, tailLen: 0.8 },
  },
  {
    id: 'lnch_rpg7', name: 'RPG-7', cls: 'Rocket launcher', mode: 'semi', rpm: 60, mag: 1, dmg: 650, spread: 0.15, bloom: 0, projectile: true,
    hold: { ref: [0, 0.0, 0.25], hip: [-0.02, 0.1, 0.0], ads: [-0.03, 0.12, 0.0], blade: 0.35 }, rhand: { at: [0, -0.072, -0.1], ...FIRE }, lhand: { at: [0, -0.055, 0.1], ...VERTICAL },
    recoil: { back: 0.05, up: 3, side: 1, cam: 2.4 }, flash: 1.6, shell: null,
    mech: {}, reload: 'rocket', magPart: 'Warhead', magOut: [-0.05, -0.03, -0.3],
    snd: { crack: 0.4, cut: 1500, body: 0.4, sub: 48, subAmp: 1, tail: 0.9, tailLen: 1.8 },
  },
];

// ---------------------------------------------------------------------------------------------------
// Choreography. Every action is a set of keyframe tracks the player runs against a clock:
//   tilt   extra gun transform [x, y, z, pitch, yaw, roll(+ = counter-clockwise from behind)]
//   lh/rh  which contact the hand is travelling to ("hg" = home, "mag", "pouch", "charge"...)
//   mag    magazine placement: seat | out | pouch, with `show` deciding visibility
//   parts  local offsets [x, y, z, rx, ry, rz] for articulated gun parts
//   prop   a round carried in the left hand while the value is 1
//   ev     sounds and gameplay events
// ---------------------------------------------------------------------------------------------------
const Z6 = [0, 0, 0, 0, 0, 0];
const magTilt = (d) => [[0, Z6], [0.3, [0.02, -0.02, 0.03, 0.22, 0.12, -0.35]], [d - 0.35, [0.02, -0.03, 0.03, 0.16, 0.1, -0.28]], [d, Z6]];

export const RELOADS = {
  ar: (w, empty) => {
    const d = empty ? 2.35 : 1.9;
    return [{
      dur: d, tilt: [...magTilt(1.65).slice(0, 2), [1.25, [0.02, -0.04, 0.03, 0.2, 0.1, -0.32]], ...(empty ? [[1.52, [0.05, -0.05, -0.17, 0.04, 0.16, 0.2]], [1.9, [0.05, -0.05, -0.16, 0.04, 0.16, 0.18]]] : []), [d, Z6]],
      lh: [[0.1, 'hg'], [0.55, 'pouch'], [0.68, 'mag'], [1.28, 'mag'], ...(empty ? [[1.58, 'charge'], [1.86, 'charge']] : []), [d - 0.05, 'hg']],
      mag: [[0.62, 'pouch'], [1.0, 'out'], [1.16, 'seat']], show: [[0.22, 0], [0.62, 1]],
      parts: empty ? { [w.chargePart]: [[1.6, Z6], [1.74, [0, 0, w.charge, 0, 0, 0]], [1.8, [0, 0, w.charge, 0, 0, 0]], [1.85, Z6]] } : {},
      ev: [[0.2, 'click'], [0.22, 'dropmag'], [1.14, 'magin'], [1.15, 'fill'], ...(empty ? [[1.66, 'rackback'], [1.83, 'rackfwd']] : [])],
    }];
  },
  ak: (w, empty) => {
    const d = empty ? 2.75 : 2.15;
    return [{
      dur: d, tilt: [[0, Z6], [0.35, [0.02, 0, 0.03, 0.28, 0.12, -0.35]], [1.5, [0.02, -0.02, 0.03, 0.22, 0.1, -0.3]], ...(empty ? [[1.85, [0, 0, 0.03, 0.14, 0.2, 0.5]], [2.25, [0, 0, 0.03, 0.12, 0.18, 0.45]]] : []), [d, Z6]],
      lh: [[0.08, 'hg'], [0.36, 'mag'], [1.55, 'mag'], ...(empty ? [[1.92, 'charge'], [2.22, 'charge']] : []), [d - 0.05, 'hg']],
      mag: [[0.4, 'seat'], [0.6, 'out'], [0.9, 'pouch'], [1.0, 'pouch'], [1.34, 'out'], [1.54, 'seat']], show: [[0.9, 0], [1.0, 1]],
      parts: empty ? { Bolt: [[1.94, Z6], [2.08, [0, 0, w.charge, 0, 0, 0]], [2.14, [0, 0, w.charge, 0, 0, 0]], [2.19, Z6]] } : {},
      ev: [[0.42, 'click'], [0.56, 'magout'], [1.5, 'magin'], [1.52, 'fill'], ...(empty ? [[2.0, 'rackback'], [2.17, 'rackfwd']] : [])],
    }];
  },
  hk: (w) => [{   // bolt locked back first, then the slap
    dur: 2.5, tilt: [[0, Z6], [0.28, [0, 0, 0.03, 0.25, -0.05, -0.15]], [0.7, [0.02, -0.02, 0.03, 0.26, 0.1, -0.35]], [1.7, [0.02, -0.03, 0.03, 0.16, 0.08, -0.25]], [2.06, [0, 0, 0.02, 0.1, 0, 0.1]], [2.14, [0, -0.02, 0.02, 0.03, 0, 0.05]], [2.5, Z6]],
    lh: [[0.05, 'hg'], [0.26, 'charge'], [0.52, 'charge'], [0.98, 'pouch'], [1.08, 'mag'], [1.66, 'mag'], [1.98, 'slap'], [2.1, 'charge'], [2.16, 'charge'], [2.42, 'hg']],
    mag: [[1.02, 'pouch'], [1.4, 'out'], [1.56, 'seat']], show: [[0.62, 0], [1.02, 1]],
    parts: { Charging_Handle: [[0.28, Z6], [0.45, [0, 0, w.charge, 0, 0, 0]], [0.52, [0, 0, w.charge, 0, 0, 0.7]], [2.08, [0, 0, w.charge, 0, 0, 0.7]], [2.13, Z6]] },
    ev: [[0.4, 'rackback'], [0.6, 'click'], [0.62, 'dropmag'], [1.53, 'magin'], [1.55, 'fill'], [2.11, 'slap']],
  }],
  pistol: (w, empty) => {
    const d = empty ? 1.85 : 1.5;
    return [{
      dur: d, tilt: [[0, Z6], [0.25, [-0.03, 0.0, 0.14, 0.5, 0.25, -0.35]], [0.95, [-0.03, 0.0, 0.14, 0.42, 0.22, -0.3]], ...(empty ? [[1.2, [-0.02, 0, 0.13, 0.1, 0.35, 0.1]], [1.45, [-0.02, 0, 0.1, 0.08, 0.3, 0.08]]] : []), [d, Z6]],
      lh: [[0.05, 'hg'], [0.45, 'pouch'], [0.56, 'mag'], [0.98, 'mag'], ...(empty ? [[1.2, 'charge'], [1.44, 'charge']] : []), [d - 0.05, 'hg']],
      mag: [[0.5, 'pouch'], [0.8, 'out'], [0.93, 'seat']], show: [[0.16, 0], [0.5, 1]],
      parts: empty ? { Slide: [[1.24, Z6], [1.34, [0, 0, 0.008, 0, 0, 0]], [1.38, Z6]] } : {},
      ev: [[0.14, 'click'], [0.16, 'dropmag'], [0.91, 'magin'], [0.92, 'fill'], ...(empty ? [[1.36, 'unlock'], [1.37, 'rackfwd']] : [])],
    }];
  },
  revolver: () => [{
    dur: 2.6, tilt: [[0, Z6], [0.25, [-0.06, -0.04, 0.16, 0.1, 0.3, -0.5]], [0.5, [-0.06, 0.02, 0.16, 1.15, 0.2, -0.3]], [0.75, [-0.06, 0.02, 0.16, 1.15, 0.2, -0.3]], [1.15, [-0.06, -0.06, 0.16, -0.5, 0.25, -0.2]], [2.0, [-0.06, -0.06, 0.16, -0.45, 0.25, -0.2]], [2.2, [-0.04, -0.03, 0.1, 0, 0.1, 0.25]], [2.6, Z6]],
    lh: [[0.05, 'hg'], [0.28, 'cyl'], [0.78, 'cyl'], [1.15, 'pouch'], [1.25, 'pouch'], [1.62, 'cylBack'], [1.82, 'cylBack'], [2.0, 'cyl'], [2.16, 'cyl'], [2.5, 'hg']],
    prop: [[1.18, 1], [1.78, 0]], propKind: 'speed',
    swing: [[0.24, 0], [0.4, 1], [2.02, 1], [2.14, 0]], ammoShow: [[0.58, 0], [1.76, 1]],
    ev: [[0.28, 'click'], [0.58, 'dumpbrass'], [1.74, 'magin'], [1.76, 'fill'], [2.12, 'rackfwd']],
  }],
  tube: (w, empty) => {
    const T = [0.02, -0.02, 0.04, 0.3, 0.15, w.port[0] > 0.01 ? 0.45 : -0.4];
    const cyc = w.cycle === 'pump';
    return [
      { dur: 0.35, tilt: [[0, Z6], [0.35, T]], lh: [[0.02, 'hg'], [0.35, 'pouch']], ev: [] },
      { loop: true, dur: 0.52, tilt: [[0, T], [0.3, T], [0.38, [T[0], T[1] + 0.012, T[2], T[3] + 0.04, T[4], T[5]]], [0.52, T]], lh: [[0, 'pouch'], [0.24, 'port'], [0.36, 'portIn'], [0.52, 'pouch']], prop: [[0, 1], [0.34, 0]], propKind: w.round, ev: [[0.33, 'shellin'], [0.34, 'fillone']] },
      empty
        ? { dur: 0.75, tilt: [[0, T], [0.3, Z6]], lh: [[0, 'pouch'], [0.28, 'hg']], chain: w.cycle, chainAt: 0.3, ev: cyc ? [[0.36, 'rackback'], [0.54, 'rackfwd']] : [[0.4, 'rackback'], [0.6, 'rackfwd']] }
        : { dur: 0.35, tilt: [[0, T], [0.33, Z6]], lh: [[0, 'pouch'], [0.3, 'hg']], ev: [] },
    ];
  },
  break: () => [{
    dur: 2.15, tilt: [[0, Z6], [0.22, [-0.02, 0.02, -0.03, 0.42, 0.1, -0.15]], [0.45, [-0.02, 0.03, -0.03, 0.55, 0.12, -0.15]], [1.45, [-0.02, 0.02, -0.03, 0.48, 0.12, -0.1]], [1.7, [-0.02, 0.0, 0.02, 0.2, 0.05, 0.0]], [1.8, [0, 0.03, 0.02, 0.28, 0, 0]], [2.15, Z6]],
    lh: [[0.45, 'hg'], [0.82, 'pouch'], [0.9, 'pouch'], [1.2, 'breech'], [1.36, 'breechIn'], [1.64, 'hg']],
    prop: [[0.86, 1], [1.33, 0]], propKind: 'pair',
    parts: { Top_Lever: [[0.1, Z6], [0.2, [0, 0, 0, 0, -0.5, 0]], [1.72, [0, 0, 0, 0, -0.5, 0]], [1.78, Z6]], Barrel_Hinge: [[0.2, Z6], [0.4, [0, 0, 0, -0.72, 0, 0]], [1.64, [0, 0, 0, -0.72, 0, 0]], [1.76, Z6]] },
    ammoShow: [[0.4, 0], [1.33, 1]],
    ev: [[0.18, 'click'], [0.38, 'rackback'], [0.41, 'dumpshells'], [1.32, 'shellin'], [1.34, 'fill'], [1.75, 'slap']],
  }],
  boltmag: () => [
    {
      dur: 1.9, tilt: magTilt(1.9),
      lh: [[0.1, 'hg'], [0.36, 'mag'], [1.46, 'mag'], [1.85, 'hg']],
      mag: [[0.4, 'seat'], [0.58, 'out'], [0.88, 'pouch'], [0.98, 'pouch'], [1.28, 'out'], [1.44, 'seat']], show: [[0.88, 0], [0.98, 1]],
      ev: [[0.42, 'click'], [0.55, 'magout'], [1.41, 'magin'], [1.42, 'fill']],
    },
    { dur: 0.95, chain: 'bolt', chainAt: 0, ev: [[0.4, 'rackback'], [0.68, 'rackfwd']] },
  ],
  belt: () => [{
    dur: 4.3, tilt: [[0, Z6], [0.4, [0.02, -0.05, 0.03, 0.16, 0.1, -0.12]], [3.1, [0.02, -0.05, 0.03, 0.12, 0.1, -0.1]], [3.22, [0.02, -0.08, 0.03, 0.06, 0.08, -0.06]], [3.5, [0, -0.03, 0.02, 0.08, 0, -0.2]], [4.3, Z6]],
    lh: [[0.1, 'hg'], [0.4, 'cover'], [0.72, 'cover'], [1.0, 'mag'], [2.2, 'mag'], [2.45, 'feed'], [2.75, 'feed'], [2.95, 'cover'], [3.22, 'cover'], [3.6, 'hg']],
    rh: [[3.35, 'grip'], [3.6, 'rcharge'], [3.9, 'rcharge'], [4.2, 'grip']],
    mag: [[1.02, 'seat'], [1.2, 'out'], [1.5, 'pouch'], [1.62, 'pouch'], [1.98, 'out'], [2.16, 'seat']], show: [[1.5, 0], [1.62, 1]], ammoShow: [[0.8, 0], [2.6, 1]],
    parts: { Top_Cover: [[0.44, Z6], [0.72, [0, 0, 0, -1.15, 0, 0]], [2.98, [0, 0, 0, -1.15, 0, 0]], [3.16, Z6]], Charging_Handle: [[3.62, Z6], [3.76, [0, 0, 0.09, 0, 0, 0]], [3.82, [0, 0, 0.09, 0, 0, 0]], [3.87, Z6]] },
    ev: [[0.46, 'click'], [0.7, 'magout'], [1.1, 'click'], [2.12, 'magin'], [2.6, 'shellin'], [2.65, 'fill'], [3.15, 'slap'], [3.7, 'rackback'], [3.85, 'rackfwd']],
  }],
  rocket: () => [{
    dur: 2.9, tilt: [[0, Z6], [0.5, [0.05, -0.13, 0.2, 0.36, -0.05, -0.1]], [2.1, [0.05, -0.13, 0.2, 0.3, -0.03, -0.1]], [2.25, [0.05, -0.12, 0.22, 0.32, -0.03, -0.1]], [2.9, Z6]],
    lh: [[0.1, 'hg'], [0.75, 'pouch'], [0.95, 'mag'], [2.2, 'mag'], [2.8, 'hg']],
    mag: [[0.95, 'pouch'], [1.75, 'out'], [2.15, 'seat']], show: [[0, 0], [0.85, 1]],
    ev: [[2.08, 'magin'], [2.12, 'fill'], [2.15, 'click']],
  }],
};

/** Per-shot manual actions (seconds after the shot). */
export const CYCLES = {
  pump: { dur: 0.55, parts: { Pump: [[0.1, Z6], [0.24, [0, 0, 0.085, 0, 0, 0]], [0.3, [0, 0, 0.085, 0, 0, 0]], [0.45, Z6]], Bolt: [[0.1, Z6], [0.24, [0, 0, 0.07, 0, 0, 0]], [0.3, [0, 0, 0.07, 0, 0, 0]], [0.45, Z6]] }, tilt: [[0.08, Z6], [0.24, [0, -0.012, 0.012, 0.05, 0, -0.05]], [0.5, Z6]], eject: 0.22 },
  lever: { dur: 0.5, rh: [[0.04, 'grip'], [0.08, 'lever'], [0.42, 'lever'], [0.48, 'grip']], parts: { Lever: [[0.06, Z6], [0.22, [0, 0, 0, 0.95, 0, 0]], [0.26, [0, 0, 0, 0.95, 0, 0]], [0.4, Z6]], Bolt: [[0.08, Z6], [0.22, [0, 0, 0.065, 0, 0, 0]], [0.28, [0, 0, 0.065, 0, 0, 0]], [0.4, Z6]], Hammer: [[0.1, Z6], [0.2, [0, 0, 0, 0.7, 0, 0]], [0.5, [0, 0, 0, 0.7, 0, 0]]] }, tilt: [[0.04, Z6], [0.22, [0, 0.01, 0.01, 0.1, 0, 0.08]], [0.48, Z6]], eject: 0.2 },
  bolt: { dur: 0.95, rh: [[0.06, 'grip'], [0.26, 'bolt'], [0.74, 'bolt'], [0.92, 'grip']], parts: { Bolt: [[0.26, Z6], [0.36, [0, 0, 0, 0, 0, 1.0]], [0.48, [0, 0, 0.09, 0, 0, 1.0]], [0.54, [0, 0, 0.09, 0, 0, 1.0]], [0.66, [0, 0, 0, 0, 0, 1.0]], [0.75, Z6]] }, tilt: [[0.1, Z6], [0.32, [0, -0.012, 0, 0.02, 0, -0.14]], [0.7, [0, -0.012, 0.005, 0.02, 0, -0.1]], [0.92, Z6]], eject: 0.47 },
};
