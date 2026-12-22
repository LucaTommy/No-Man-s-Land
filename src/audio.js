import { pick, rand, clamp } from './math.js';
import { Music } from './music.js';

// Your own recordings. Drop files into /sounds, in any subfolder, named after the events in NEW_SOUNDS.md ("m4a1_shot_1.mp3", "explosion_2.wav"...)
// and they replace the stand-ins below. A trailing _number marks variations that are picked at random.
const CUSTOM = import.meta.glob(['/sounds/**/*.{mp3,wav,ogg,m4a,flac}', '!/sounds/**/*#*'], { query: '?url', import: 'default', eager: true });

/** What a file is called in the game: no folder, no ending, no variation number. The A-10's gun keeps the 8 of its name. */
const eventOf = (p) => { const n = p.split('/').pop().replace(/\.\w+$/, '').toLowerCase(); return n.startsWith('a10_gau8') ? 'a10_gau8' : n.replace(/[_-]?\d+$/, '').replace(/\+$/, '').replace(/^single_/, '').replace('footstep_concrete', 'footstep').replace('launch_new', 'launch'); };
/** Recorded for things that are not in the game yet: not even fetched. Take a name out of this list when its gun or vehicle comes. */
const LATER = /^(bren_|chauchat_|dp28_|drum_|lewis_|m240b_|m60_|madsen_|mrad_|panzerfaust3_|rp[dk]_|sks_|smle_|ultimax_|wyvern_)/;
/** Only for the headquarters: the war does not fetch them. */
const HALL = /^(camp_|crate_|lobby_(?!phone_ring)|ui_(deploy|page|error)$)/;
/** Voices of single vehicles. Each map fetches only those it needs (`skip`, set by the war); the Depot none. */
const MACHINES = /^(vickers|t62|bradley|btr82|su30|a10|ka52|blackhawk|m134|panzer3|leichttraktor|bismarck|typexxi|tiger_(engine|gun)|tracks_clank|landing_gear|avalanche|train)/;
const K = (name, n, from = 0) => [...Array(n)].map((_, i) => `${name}_00${i + from}`);
const FILES = {
  step: K('footstep_concrete', 5), metalL: K('impactMetal_light', 5), metalM: K('impactMetal_medium', 5), plate: K('impactPlate_light', 5), generic: K('impactGeneric_light', 5), tin: K('impactTin_medium', 5),
  wood: K('impactWood_medium', 5), softM: K('impactSoft_medium', 5), softH: K('impactSoft_heavy', 5), punch: K('impactPunch_medium', 5), glass: K('impactGlass_heavy', 3), bell: ['impactBell_heavy_000'],
  woosh: ['woosh1', 'woosh3', 'woosh5'], cloth: ['cloth1', 'cloth2', 'cloth3'], click: ['metalClick'], tick: ['tick_001', 'tick_002'],
  crack: ['explosionCrunch_002'], bang: ['explosionCrunch_000'], boom: ['explosionCrunch_001', 'explosionCrunch_003'], low: ['lowFrequency_explosion_001'], thrust: ['thrusterFire_000'],
};

/** Kenney stand-ins: event -> layers of [file set, volume, pitch, delay]. Recorded samples only; nothing is synthesised. */
const gun = (v, r, body = 0) => [['crack', v, r], ...(body ? [['bang', body, r * 0.8]] : [])];
const STAND_IN = {
  thunder: [['low', 0.55, 0.45], ['boom', 0.22, 0.4, 0.15]], distant_boom: [['low', 0.4, 0.55]],
  m4a1_shot: gun(0.34, 2.1), akm_shot: gun(0.38, 1.75, 0.12), mp5_shot: gun(0.26, 2.6), m1911_shot: gun(0.32, 2.2), deagle_shot: gun(0.42, 1.6, 0.2), python_shot: gun(0.4, 1.75, 0.15),
  remington870_shot: gun(0.42, 1.35, 0.35), coach_shot: gun(0.45, 1.2, 0.42), winchester_shot: gun(0.4, 1.65, 0.16), awm_shot: gun(0.5, 1.1, 0.45), m249_shot: gun(0.34, 1.95, 0.08), rpg_launch: [['thrust', 0.5, 1.2], ['bang', 0.35, 0.9]],
  mag_out: [['plate', 0.3, 1.6], ['generic', 0.18, 1.4, 0.03]], mag_in: [['plate', 0.45, 1.15], ['metalL', 0.32, 1.5, 0.045]], bolt_back: [['metalM', 0.24, 1.9], ['plate', 0.24, 1.9, 0.03]], bolt_forward: [['metalM', 0.33, 1.5], ['metalL', 0.32, 1.35, 0.018]],
  bolt_slap: [['metalM', 0.45, 1.25], ['plate', 0.36, 1.2]], shell_insert: [['plate', 0.3, 1.9], ['metalL', 0.2, 1.7, 0.05]], latch: [['metalL', 0.2, 2.2]], dry_fire: [['click', 0.5, 1.2]], weapon_swap: [['cloth', 0.35, 1.1], ['plate', 0.14, 1.5, 0.14]],
  shell_drop: [['metalL', 0.11, 2.3]], shotgun_shell_drop: [['generic', 0.12, 1.5]], mag_drop: [['plate', 0.3, 0.9]], footstep: [['step', 1, 1]],
  explosion: [['boom', 0.95, 0.85], ['low', 0.6, 0.9]], grenade_pin: [['click', 0.45, 1.5]], throw: [['woosh', 0.3, 1.1]], grenade_bounce: [['metalM', 0.3, 1.3]], smoke_pop: [['thrust', 0.3, 1.7]], stun_bang: [['crack', 0.8, 0.95], ['bell', 0.4, 1.9]],
  molotov_break: [['glass', 0.6, 1], ['thrust', 0.35, 0.8]], impact_concrete: [['generic', 0.3, 0.85]], impact_metal: [['tin', 0.28, 1.2]], impact_wood: [['wood', 0.3, 1.1]], impact_body: [['softM', 0.5, 1.05], ['punch', 0.28, 1]], bullet_whiz: [['woosh', 0.16, 2.2]],
  plate_in: [['cloth', 0.45, 0.85], ['plate', 0.4, 0.8, 0.12]], plate_break: [['glass', 0.3, 1.5], ['plate', 0.5, 0.7]], impact_armour: [['plate', 0.4, 1.3], ['generic', 0.2, 1.1]],
  explosion_low: [['low', 0.9, 0.62]], debris: [['generic', 0.3, 0.75], ['generic', 0.22, 1.1, 0.12], ['softH', 0.18, 0.9, 0.22], ['generic', 0.16, 0.9, 0.38]],
  wall_break: [['boom', 0.4, 0.7], ['generic', 0.5, 0.6, 0.06], ['softH', 0.4, 0.7, 0.16], ['generic', 0.3, 0.8, 0.34]], wall_crack: [['generic', 0.4, 0.7]], tower_collapse: [['low', 1, 0.32], ['boom', 0.85, 0.42], ['generic', 0.8, 0.45, 0.35], ['low', 0.8, 0.28, 0.9], ['generic', 0.6, 0.38, 1.6], ['generic', 0.45, 0.33, 2.6]], charge_place: [['plate', 0.35, 1.1], ['click', 0.4, 1.1, 0.12]], charge_beep: [['tick', 0.3, 1.9]], charge_click: [['click', 0.6, 1.4]],
  knife_swing: [['woosh', 0.34, 1.6]], knife_hit: [['softM', 0.55, 1.35], ['punch', 0.35, 1.25]],
  hit_marker: [['tick', 0.3, 1.2]], headshot: [['tick', 0.4, 1.7], ['metalL', 0.16, 2]], hurt: [['punch', 0.6, 0.9]], death: [['softH', 0.5, 0.9]], heal: [['cloth', 0.5, 0.9]], pickup: [['click', 0.4, 0.9]], wave_start: [['bell', 0.2, 0.7]], wave_clear: [['bell', 0.25, 1.2]], enemy_alert: [],
};
export const SHOT = { rifle_m4a1_sopmod: 'm4a1_shot', rifle_ak47_akm: 'akm_shot', smg_hk_mp5a3: 'mp5_shot', pistol_m1911a1: 'm1911_shot', pistol_desert_eagle_50: 'deagle_shot', rev_colt_python_357: 'python_shot', sg_remington_870_tact: 'remington870_shot', sg_coach_sawed_off: 'coach_shot', west_winchester_1873: 'winchester_shot', sniper_ai_awm: 'awm_shot', rifle_scar_l_mk16: 'scar_shot', smg_kriss_vector: 'vector_shot', lmg_pkm: 'pkm_shot', sniper_barrett_m82a1: 'barrett_shot', rifle_akb15: 'akb15_shot', rifle_qbz192: 'qbz192_shot', rifle_troy_par: 'troy_par_shot', sniper_ba50: 'ba50_shot', lmg_m249_saw: 'm249_shot', lnch_rpg7: 'rpg_launch', lnch_fim92_stinger: 'hornet_missle',
  ww2_thompson_m1928: 'thompson_shot', ww2_mp40: 'mp40_shot', ww2_m1_garand: 'garand_shot', ww2_gewehr_43: 'gewehr43_shot', ww2_browning_bar: 'bar_shot', lmg_mg42: 'mg42_shot', ww2_kar98k: 'kar98k_shot', ww2_lee_enfield_no4: 'enfield_shot', hist_walther_p38: 'p38_shot',
  kwk36: 'tiger_shot', m3: 'sherman_shot', kodiak120: 'sherman_shot', kwk39: 'sherman_shot', kwk37: 'flak_shot', navy380: 'bismarck_main_gun', navy150: 'bismarck_secondary', ac130_25: 'ac130_25mm', ac130_40: 'ac130_40mm', ac130_105: 'ac130_105mm', gau25: 'none', gau8: 'none', chin30: 'none', mini: 'none', ac30: 'flak_shot', twin35: 'aatank_projectile', coax762: 'browning30_shot', hmg50: 'browning50_shot', mg34: 'mg34_shot', browning_30: 'browning30_shot', browning_50: 'browning50_shot', lnch_panzerfaust_60: 'panzerfaust_shot', lnch_bazooka: 'bazooka_shot',
  mg151: 'fighter_guns', mg17: 'fighter_guns', mg131: 'fighter_guns', m2_six: 'fighter_guns_us', m2_eight: 'fighter_guns_us', m2_nose: 'fighter_guns_us', mg81: 'mg81_shot', flak38: 'flak_shot', twin20: 'flak_shot', navy105: 'ship_gun', field105: 'none', mortar81: 'mortar_shot', mortar12: 'mortar_shot', mortar600: 'mortar_shot', navy88: 'ship_gun', navy127: 'ship_gun', navy76: 'ship_gun', mortar120: 'mortar_shot', mirv: 'leviathan', twin30: 'aatank_projectile', ac40: 'flak_shot' };
/** Until something in the war mode has its own recording, it borrows the closest one, a little higher or lower. */
const BORROW = { bismarck_secondary: ['ship_gun', 1.1], bismarck_main_gun: ['explosion', 0.75], scar_shot: ['m4a1_shot', 0.88], vector_shot: ['mp5_shot', 1.14], pkm_shot: ['m249_shot', 0.86], barrett_shot: ['awm_shot', 0.74], akb15_shot: ['akm_shot', 1], qbz192_shot: ['m4a1_shot', 1], troy_par_shot: ['winchester_shot', 1], ba50_shot: ['awm_shot', 0.7], leviathan: ['hornet_missle', 0.55], missile_launch: ['hornet_missle', 0.8], mortar_shot: ['rpg_launch', 0.55], torpedo_launch: ['rpg_launch', 0.7], torpedo_hit: ['explosion', 0.62], ship_gun: ['explosion', 1.25], splash: ['none', 1], glass_break: ['none', 1], sub_dive: ['none', 1], ship_horn: ['none', 1], thompson_shot: ['mp5_shot', 0.86], mp40_shot: ['mp5_shot', 0.94], garand_shot: ['winchester_shot', 1.08], gewehr43_shot: ['winchester_shot', 1.14], bar_shot: ['akm_shot', 0.9], mg42_shot: ['m249_shot', 1.1], kar98k_shot: ['awm_shot', 1.12], enfield_shot: ['awm_shot', 1.2], p38_shot: ['m1911_shot', 1.1], whistle: ['wave_start', 1], flag_ours: ['wave_clear', 1], flag_lost: ['wave_start', 0.8],
  footstep_dirt: ['footstep', 0.88], footstep_snow: ['footstep', 0.7], rocket_flare: ['rpg_launch', 1.35],
  tiger_shot: ['explosion', 1.35], sherman_shot: ['explosion', 1.6], mg34_shot: ['m249_shot', 1], browning30_shot: ['akm_shot', 0.95], browning50_shot: ['awm_shot', 0.95], panzerfaust_shot: ['rpg_launch', 1.1], bazooka_shot: ['rpg_launch', 1.25], tank_loaded: ['bolt_slap', 0.6], ricochet: ['impact_metal', 0.7], ricochet_small: ['impact_metal', 1.3], armour_hit: ['impact_armour', 0.5], tank_crush: ['debris', 0.9], vehicle_in: ['latch', 0.6], vehicle_out: ['latch', 0.5],
  fighter_guns: ['m249_shot', 0.8], fighter_guns_us: ['akm_shot', 0.82], mg81_shot: ['m249_shot', 1.15], flak_shot: ['awm_shot', 0.8], flak_burst: ['explosion', 1.9], bk37_shot: ['explosion', 1.8], air_rocket: ['rpg_launch', 1.2], bomb_whistle: ['none', 1], plane_hit: ['impact_armour', 0.6], plane_fall: ['none', 1], plane_roll: ['none', 1] };
/** Loops that run while something runs. Until there is a recording the engines borrow a burner, slowed down; tracks stay silent. */
const LOOP = { ciws: ['thrust', 0.001, 1], tank_engine: ['thrust', 0.3, 0.3], jeep_engine: ['thrust', 0.16, 0.62], plane_engine: ['thrust', 0.34, 0.95], bomber_engine: ['thrust', 0.38, 0.7] };
const MECH = { click: 'latch', magout: 'mag_out', dropmag: 'mag_out', magin: 'mag_in', rackback: 'bolt_back', rackfwd: 'bolt_forward', slap: 'bolt_slap', shellin: 'shell_insert', dry: 'dry_fire' };

// Guns fed by a belt open a lid, lay the belt in and shut it again.
const BELT = /mg42|m249|pkm/, FEED = { magout: 'belt_box_open', dropmag: 'belt_box_open', magin: 'belt_feed', slap: 'belt_box_close' };

// How loud each kind of recording should end up (RMS of its loudest 50 ms, or full-clip RMS for loops), whatever level the file was made at.
const LEVEL = {
  // Depot & War infantry guns
  m4a1_shot: 0.27, akm_shot: 0.3, mp5_shot: 0.22, m249_shot: 0.26, m1911_shot: 0.26, deagle_shot: 0.33, python_shot: 0.31,
  remington870_shot: 0.33, coach_shot: 0.35, winchester_shot: 0.3, awm_shot: 0.36, rpg_launch: 0.33, silenced_shot: 0.11,
  kar98k_shot: 0.34, enfield_shot: 0.34, garand_shot: 0.31, gewehr43_shot: 0.3, thompson_shot: 0.24, mp40_shot: 0.22,
  bar_shot: 0.31, mg42_shot: 0.22, p38_shot: 0.25, panzerfaust_shot: 0.33, bazooka_shot: 0.33,
  // Vehicles & aircraft weapons
  tiger_shot: 0.48, sherman_shot: 0.45, mg34_shot: 0.24, browning30_shot: 0.26, browning50_shot: 0.32,
  fighter_guns: 0.22, fighter_guns_us: 0.22, mg81_shot: 0.19, flak_shot: 0.32, flak_burst: 0.28, bk37_shot: 0.38, air_rocket: 0.3, rocket_flare: 0.2,
  // Explosions, throwables & destruction
  explosion: 0.58, explosion_low: 0.44, stun_bang: 0.36, ear_ring: 0.12, molotov_break: 0.22, smoke_pop: 0.16,
  grenade_pin: 0.07, throw: 0.08, grenade_bounce: 0.1, debris: 0.14, wall_break: 0.32, wall_crack: 0.18, tank_crush: 0.24,
  charge_place: 0.12, charge_beep: 0.08, charge_click: 0.1,
  // Handling, melee & vehicles
  mag_out: 0.07, mag_in: 0.08, bolt_back: 0.07, bolt_forward: 0.08, bolt_slap: 0.1, shell_insert: 0.07,
  shell_drop: 0.03, shotgun_shell_drop: 0.035, mag_drop: 0.06, clip_ping: 0.09, latch: 0.05, dry_fire: 0.07, weapon_swap: 0.06,
  tank_loaded: 0.14, vehicle_in: 0.11, vehicle_out: 0.11, knife_swing: 0.11, knife_hit: 0.18,
  // Impacts, people & feedback
  footstep: 0.18, footstep_dirt: 0.16, footstep_snow: 0.16, impact_concrete: 0.08, impact_metal: 0.1, impact_wood: 0.09, impact_body: 0.12, impact_armour: 0.13,
  ricochet: 0.2, ricochet_small: 0.12, armour_hit: 0.22, plate_in: 0.11, plate_break: 0.17, bullet_whiz: 0.09,
  hit_marker: 0.07, headshot: 0.11, hurt: 0.14, death: 0.17, enemy_alert: 0.18, heal: 0.1, pickup: 0.1,
  wave_start: 0.16, wave_clear: 0.15, whistle: 0.18, flag_ours: 0.17, flag_lost: 0.16,
  roll: 0.12, slide: 0.13, vault: 0.12, prone_drop: 0.12, prone_crawl: 0.08, revive: 0.12, door_kick: 0.2, door_open: 0.12,
  // Planes, ambience & loops
  thunder: 0.34, distant_boom: 0.26, bomb_whistle: 0.18, plane_hit: 0.18, plane_fall: 0.24, plane_roll: 0.14,
  tank_engine: 0.11, tank_tracks: 0.09, jeep_engine: 0.08, plane_engine: 0.12, bomber_engine: 0.14, stuka_siren: 0.16,
  amb_dawn: 0.16, amb_dusk: 0.16, amb_night: 0.16, amb_storm: 0.16, amb_field: 0.16,
};
// What is made today: aircraft, missiles, warships, the city.
Object.assign(LEVEL, {
  scar_shot: 0.3, vector_shot: 0.22, pkm_shot: 0.28, barrett_shot: 0.4, akb15_shot: 0.3, qbz192_shot: 0.28, troy_par_shot: 0.32, ba50_shot: 0.42, ship_gun: 0.42, mortar_shot: 0.4, aatank_projectile: 0.26,
  jet_missle: 0.34, hornet_missle: 0.34, wasp_missle: 0.32, wasp_rocket: 0.3, aatank_missle: 0.34, aatank_6missles: 0.38, aatank_reloading: 0.14, missile_launch: 0.4, leviathan: 0.54,
  torpedo_launch: 0.3, torpedo_hit: 0.54, splash: 0.26, tower_collapse: 0.5, glass_break: 0.24, jet_flyby: 0.24, a10_gau8: 0.3, bismarck_main_gun: 0.62, m134_fire_loop: 0.2, ka52_cannon: 0.2, ac130_25mm: 0.24, ac130_40mm: 0.38, ac130_105mm: 0.58, ac130_engine: 0.12, vickers_cannon: 0.45, t62_cannon: 0.42, bradley_cannon: 0.32, btr82_cannon: 0.32, tiger_gun: 0.48, panzer3_gun: 0.42, leichttraktor_gun: 0.36, bismarck_secondary: 0.44, m134_spin_up: 0.12, m134_spin_down: 0.12, tiger_engine: 0.13, panzer3_engine: 0.12, leichttraktor_engine: 0.1, bismarck_engine: 0.15, typexxi_engine: 0.1, tracks_clank: 0.09, su30_afterburner: 0.13, landing_gear_down: 0.14, landing_gear_up: 0.14, typexxi_sonar_ping: 0.13, belt_box_open: 0.09, belt_feed: 0.08, belt_box_close: 0.1, vickers_engine: 0.14, t62_engine: 0.12, bradley_engine: 0.14, btr82_engine: 0.13, a10_engine: 0.13, su30_engine: 0.13, ka52_rotor: 0.13, blackhawk_rotor: 0.12, hornet_flyby: 0.2, wasp_fly_by: 0.2,
  avalanche: 0.46, train_engine: 0.12, train_wheels: 0.1, train_whistle: 0.24, train_brakes: 0.17,
  missle_locked_on: 0.16, locked_on: 0.11, looking_lock_on: 0.07, ciws: 0.2, jet_cannon: 0.2, hornet_cannon: 0.2, wasp_minigun: 0.19, aatank: 0.1, jet_engine: 0.13, hornet_engine: 0.13, buzzard_engine: 0.12,
});
// The headquarters, buttons and music. Paper and switches are the quietest of all; music stays under the voices of the war, and a blast presses it down.
Object.assign(LEVEL, {
  ui_hover: 0.012, ui_click: 0.05, ui_back: 0.045, ui_page: 0.05, ui_switch: 0.035, ui_error: 0.07, ui_deploy: 0.2, lobby_map: 0.08, lobby_projector: 0.06, lobby_radio: 0.045, lobby_phone_up: 0.06, lobby_phone_ring: 0.1, crate_open: 0.16, crate_take: 0.07, rank_up: 0.17,
  camp_fire: 0.05, camp_rain: 0.008, camp_talk: 0.035, camp_truck: 0.07, camp_plane: 0.06,
  music_lobby_old: 0.06, music_lobby_modern: 0.06, music_loading: 0.07, music_last_minutes: 0.055, music_victory: 0.12, music_defeat: 0.09,
});
// Voices without words. Quiet talk stays under the steps and the wind of a fight, a warning comes through, and nobody is louder than a rifle.
const VOICE = { calm: 0.075, ask: 0.075, yes: 0.07, laugh: 0.075, hush: 0.07, comfort: 0.085, weak: 0.09, shock: 0.1, order: 0.12, cheer: 0.13, pain: 0.14, shout: 0.14, warn: 0.15 };
/** How loud an event is meant to be, whoever recorded it. "m4a1_mag_in" counts as "mag_in". */
const levelOf = (ev) => (ev.startsWith('voice_') ? VOICE[ev.slice(8)] : LEVEL[ev]) ?? LEVEL[ev.replace(/^[a-z0-9]+_(?=(mag|bolt|shell_insert|latch|dry))/, '')] ?? 0.09;
/** Big things carry further than small ones: 1 is an ordinary sound, 0.2 is heard across the city. */
const CARRY = { camp_truck: 0.2, camp_plane: 0.2, avalanche: 0.14, train_whistle: 0.3, train_brakes: 0.6, ac130_25mm: 0.5, ac130_40mm: 0.4, ac130_105mm: 0.22, bismarck_main_gun: 0.2, bismarck_secondary: 0.35, tiger_gun: 0.5, panzer3_gun: 0.55, leichttraktor_gun: 0.6, vickers_cannon: 0.5, t62_cannon: 0.5, bradley_cannon: 0.6, btr82_cannon: 0.6, ka52_cannon: 0.6, tower_collapse: 0.2, leviathan: 0.2, torpedo_hit: 0.3, ship_gun: 0.35, missile_launch: 0.4, mortar_shot: 0.45, torpedo_launch: 0.5, splash: 0.5, barrett_shot: 0.6, ba50_shot: 0.55, tiger_shot: 0.5, sherman_shot: 0.5, glass_break: 0.7 };
/** Who wins when too much happens at once. 3: blasts, your own gun, what the game tells you. 2: weapons. 1: the rest. 0: steps, shells on the floor, dirt. */
const rank = (ev, own) => (own || /^(explosion|bismarck_main|tower_collapse|avalanche|leviathan|torpedo_hit|stun_bang|thunder|flag_|whistle|wave_|ui_|lobby_|crate_|rank_up)/.test(ev) ? 3 : /_(shot|launch|projectile|gun|cannon|secondary)$|^ac130_\d|missle|missile|rocket|_guns|flak|fly_?by|whistle|splash|plane_|glass/.test(ev) ? 2 : /^(footstep|shell_drop|shotgun_shell|mag_|prone|debris|grenade_bounce|bullet_whiz)/.test(ev) ? 0 : 1);
const BLAST = /^(explosion_low|tower_collapse|leviathan|torpedo_hit|bismarck_main_gun|avalanche)$/, MOST = 32;      // what presses everything else down, and how many sounds may play at once
const HANDLING = /(mag_(out|in|drop)|bolt_\w+|shell_insert|latch|dry_fire|weapon_swap|grenade_pin|throw)$|^belt_/;
const LOOPS = /^(amb|camp_(fire|rain|talk)$|fire_loop|stuka_siren|aatank$)|_(engine|tracks|wheels|rotor|afterburner|clank)$/, BURSTS = /^(ciws|(jet|hornet)_cannon|\w+_minigun|a10_gau8|m134_fire_loop)$/;

function normLoop(b, ev) {
  const c = b.getChannelData(0); let sq = 0, pk = 0;
  for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > pk) pk = a; sq += a * a; }
  const rms = Math.sqrt(sq / (c.length || 1)); if (!(pk > 0.001)) return null;
  return { b, gain: Math.min(16, (LEVEL[ev] ?? 0.16) / (rms || 1), 0.9 / pk) };
}

/** A loop whose end flows into its beginning: the last second is laid over the first. */
function seam(b, ev) { const n = Math.round(b.sampleRate * 1.2), L = b.length - n; for (let k = 0; k < b.numberOfChannels; k++) { const c = b.getChannelData(k); for (let i = 0; i < n; i++) c[i] = c[i] * Math.sqrt(i / n) + c[L + i] * Math.sqrt(1 - i / n); } const o = normLoop(b, ev); return o && { ...o, from: 0, to: L / b.sampleRate }; }

/** A recorded burst that plays for as long as they keep firing: the steady part only, cut from one bang to another, so the rhythm goes on. */
function steady(b, ev) {
  const c = b.getChannelData(0), n = Math.round(b.sampleRate * 0.005), N = Math.floor(c.length / n), e = new Float32Array(N), q = new Float32Array(N); let pk = 0;
  for (let i = 0; i < N; i++) { let m = 0, s = 0; for (let j = i * n; j < (i + 1) * n; j++) { const a = Math.abs(c[j]); if (a > m) m = a; s += a * a; } e[i] = m; q[i] = s / n; if (m > pk) pk = m; } if (!(pk > 0.001)) return null;
  const w = 24, r = [...q.keys()].map((i) => { let s = 0, k = 0; for (let j = Math.max(0, i - w); j < Math.min(N, i + w); j++) { s += q[j]; k++; } return Math.sqrt(s / k); }), mid = [...r].sort((x, y) => x - y)[Math.floor(N * 0.7)] * 0.6;
  let a = r.findIndex((v) => v > mid), z = N - 1; while (z > a && r[z] < mid) z--; const at = bangs(e, pk).filter((i) => i >= a && i <= z); if (at.length > 3) { a = Math.max(0, at[0] - 1); z = at[at.length - 1] - 1; }
  let s = 0; for (let i = a; i < z; i++) s += q[i]; return { b, from: a * 0.005, to: z * 0.005, gain: Math.min(8, levelOf(ev) / (Math.sqrt(s / Math.max(1, z - a)) || 1)) };
}

/** Where the separate bangs in a recording begin, from its loudness in steps of 5 ms. */
export function bangs(e, pk) {
  const s = e.map((v, i) => (v + (e[i - 1] ?? v) + (e[i + 1] ?? v)) / 3), at = []; let low = 0;
  for (let i = 0; i < s.length; i++) { if (s[i] < low) low = s[i]; if (s[i] > pk * 0.33 && s[i] > low * 2.1 + pk * 0.03 && i - (at[at.length - 1] ?? -99) > 10) { at.push(i); low = 9; i += 3; } }
  return at;
}

/** Finds the useful part of a recording: skips the lead-in, isolates one shot when a gun file holds a burst, evens out the level. */
function trim(b, ev) {
  const c = b.getChannelData(0), n = Math.round(b.sampleRate * 0.005), N = Math.floor(c.length / n), e = new Float32Array(N), q = new Float32Array(N);
  for (let i = 0; i < N; i++) { let m = 0, s = 0; for (let j = i * n; j < (i + 1) * n; j++) { const a = Math.abs(c[j]); if (a > m) m = a; s += a * a; } e[i] = m; q[i] = s / n; }
  const pk = Math.max(...e); if (!(pk > 0.001)) return null; let end = N; while (end > 1 && e[end - 1] < pk * 0.02) end--;
  let hit = e.findIndex((v) => v > pk * 0.5), reach = HANDLING.test(ev) ? 8 : 16;
  if (/_shot$|^fighter_guns/.test(ev)) {                      // one pull, one bang: three or more bangs are a burst, keep the last, it has the natural tail
    const at = bangs(e, pk), full = at.filter((i) => Math.max(...e.subarray(i, i + 6)) > pk * 0.6), big = /^(tiger|sherman|bk37|flak)/.test(ev);
    if (at.length > 1 && at[1] - at[0] > 34) { if (!big) end = Math.min(end, at[1] - 3); }                // the second bang comes long after the first: stop before it
    else if (at.length >= 3 && !big) { hit = full[full.length - 1] ?? hit; reach = 1; }
  }
  let from = hit; if (/fly_?by|tower_collapse|avalanche|^revive$|^voice_|^(camp_|lobby_|crate_|rank_up|ui_(page|deploy))/.test(ev)) from = Math.max(0, e.findIndex((v) => v > pk * 0.05)); else while (from > 0 && hit - from < reach && e[from - 1] > pk * 0.06 && e[from - 1] <= e[from] * 1.6) from--; from = Math.max(0, from - 1);
  if (HANDLING.test(ev)) end = Math.min(end, from + (/latch|dry_fire/.test(ev) ? 36 : /^belt_/.test(ev) ? 190 : 100));
  let loud = 0; for (let i = from; i < end; i++) { let s = 0, k = 0; for (; k < 10 && i + k < end; k++) s += q[i + k]; loud = Math.max(loud, s / 10); }
  return { b, from: from * 0.005, dur: Math.max(0.06, (end - from) * 0.005 + 0.03), gain: Math.min(6, levelOf(ev) / Math.sqrt(loud || 1)) };
}

export class AudioBus {
  /** `only`: the names this page needs, when it is not a battle. */
  constructor({ only = null } = {}) { this.only = only; const tunes = {}; for (const p in CUSTOM) { const ev = eventOf(p); if (ev.startsWith('music_')) (tunes[ev] ||= []).push(CUSTOM[p]); } this.music = new Music(tunes, normLoop); this.raw = {}; this.buf = {}; this.mine = {}; this.volume = 0.8; this.listener = { pos: null, right: null }; this.recent = {}; this.voices = []; this.blocked = null; this.skip = () => true; }

  load() { return (this.loading ||= this.fetchAll()); }
  async fetchAll() {
    const get = (bank, key, url) => fetch(url).then((r) => r.arrayBuffer()).then((b) => (bank[key] = bank[key] || []).push(b)).catch(() => {});
    const jobs = [], one = {}; if (!this.only) for (const k in FILES) for (const f of FILES[k]) jobs.push(get(this.raw, k, `sfx/${f}.ogg`));
    // The wind beds are long: each is fetched when its weather comes, and only then.
    this.rawMine = {}; this.beds = {}; for (const p in CUSTOM) { const bed = p.match(/\/amb_([a-z]+)[_-]?\d*\.\w+$/i); if (bed) { (this.beds[bed[1].toLowerCase()] ||= []).push(CUSTOM[p]); continue; } const ev = eventOf(p); if (ev.startsWith('music_') || (this.only ? !this.only.test(ev) : HALL.test(ev))) continue; if (this.only && LOOPS.test(ev)) { (one[ev] ||= []).push(CUSTOM[p]); continue; } if (LATER.test(ev) || (MACHINES.test(ev) && this.skip(ev))) continue; jobs.push(get(this.rawMine, ev, CUSTOM[p])); } for (const ev in one) jobs.push(get(this.rawMine, ev, pick(one[ev])));
    await Promise.all(jobs);
  }

  /** The way to the loudspeaker. It opens by itself after the first click, or at once if the browser trusts this page already. */
  open() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' })); this.out = ctx.createGain(); this.out.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.16; this.ear = ctx.createBiquadFilter(); this.ear.type = 'lowpass'; this.ear.frequency.value = 20000; // The loudest moments lean against a soft ceiling instead of crackling.
    const low = ctx.createGain(), roof = ctx.createWaveShaper(); low.gain.value = 1 / 1.8; roof.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = (i / 1024 - 1) * 1.8, a = Math.abs(x); return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); });
    this.out.connect(this.ear).connect(comp).connect(low).connect(roof).connect(ctx.destination);
    // Two ways to the speakers: `top` for blasts, your own gun and messages, `rest` for everything a blast presses down for a moment. The wind goes through `bedF`, which closes when you are inside.
    this.top = ctx.createGain(); this.rest = ctx.createGain(); this.top.connect(this.out); this.rest.connect(this.out); this.bedIn = ctx.createGain(); this.bedF = ctx.createBiquadFilter(); this.bedF.type = 'lowpass'; this.bedF.frequency.value = 20000; this.bedIn.connect(this.bedF).connect(this.rest); this.music.attach(ctx, this.rest);
  }
  async start() {
    this.open(); if (this.told) return; this.told = true; const ctx = this.ctx; await this.loading;
    const decode = async (from, to) => { for (const k in from) to[k] = (await Promise.all(from[k].map((b) => ctx.decodeAudioData(b.slice(0)).catch(() => null)))).filter(Boolean); };
    await decode(this.raw, this.buf); await decode(this.rawMine, this.mine); for (const k in this.mine) this.mine[k] = this.mine[k].map((b) => (k.startsWith('camp_') && LOOPS.test(k) ? seam(b, k) : LOOPS.test(k) ? normLoop(b, k) : BURSTS.test(k) ? steady(b, k) : trim(b, k))).filter(Boolean);
    this.ambience(this.scene || 'dusk');
  }

  /** An explosion next to you: everything sounds far away, then your hearing comes back. Adds your "ear_ring" recording if there is one. */
  daze(k) {
    if (!this.ctx || k < 0.1) return; const f = this.ear.frequency, t = this.ctx.currentTime, hold = 0.15 + 1.6 * k; f.cancelScheduledValues(t); f.setValueAtTime(Math.min(f.value, 20000), t); f.exponentialRampToValueAtTime(20000 * (320 / 20000) ** Math.min(1, k * 1.3), t + 0.12); f.setValueAtTime(20000 * (320 / 20000) ** Math.min(1, k * 1.3), t + hold); f.exponentialRampToValueAtTime(20000, t + hold + 1.2 + 2 * k);
    if (k > 0.3) this.play('ear_ring', { vol: k });
  }

  /** A blast close by, 0..1: everything else steps back for half a second. */
  duck(k) {
    const t = this.ctx.currentTime; if (k < 0.08 || (t < (this.duckT || 0) && k <= this.duckK)) return; this.duckK = k; this.duckT = t + 0.5; const g = this.rest.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - 0.62 * Math.min(1, k), t, 0.015); g.setTargetAtTime(1, t + 0.35, 0.14);
  }
  /** Inside a house the wind stays outside. */
  indoors(on) { if (!this.ctx || this.inside === on) return; this.inside = on; const t = this.ctx.currentTime; this.bedF.frequency.setTargetAtTime(on ? 850 : 20000, t, 0.25); this.bedIn.gain.setTargetAtTime(on ? 0.6 : 1, t, 0.25); }
  /** Something solid stands between you and it. `blocked(p)` comes from the map. */
  behind(p, d) { return !!this.blocked && d > 4 && d < 150 && !!this.blocked(p); }

  /** Both 0..1; 0.8 is how loud everything was mixed. */
  level(all, bed, music = 0.8) { this.volume = all; this.music.level(music / 0.8); this.bedVol = (bed / 0.8) * 0.35; if (!this.ctx) return; const t = this.ctx.currentTime; this.out.gain.setTargetAtTime(all, t, 0.03); if (this.bed?.g) this.bed.g.gain.setTargetAtTime(this.bedVol * this.bed.gain, t, 0.05); }
  /** Background loop of a mood ("amb_night"), faded over the last one. Several recordings ("amb_night2"): one of them, never the same twice running. Silent until you add the file. */
  ambience(name) {
    this.scene = name; if (!this.ctx || this.bed?.name === name) return; const old = this.bed, t = this.ctx.currentTime, bed = (this.bed = { name }); if (old?.g) { old.g.gain.setTargetAtTime(0, t, 1.2); old.s.stop(t + 7); }
    const all = (name === 'field' && this.city && this.beds?.city) || this.beds?.[name]; if (!all) return; const last = (this.lastBed ||= {}), url = (last[name] = pick(all.length > 1 ? all.filter((u) => u !== last[name]) : all));
    fetch(url).then((r) => r.arrayBuffer()).then((b) => this.ctx.decodeAudioData(b)).then((b) => {
      const c = normLoop(b, `amb_${name}`); if (!c || this.bed !== bed) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = c.b; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime((this.bedVol ?? 0.35) * c.gain, this.ctx.currentTime, 1.6); s.connect(g).connect(this.bedIn); s.start(); Object.assign(bed, { s, g, gain: c.gain });
    }).catch(() => {});
  }

  /** Keeps a loop going for `id` (an engine, say) where it is now. Whatever is not called for any more fades out in sweep(). */
  loop(id, ev, { at, d, vol = 1, rate = 1 }) {
    if (!this.ctx || this.ctx.state !== 'running') return; const M = (this.loops ||= new Map()), t = this.ctx.currentTime; let L = M.get(id);
    if (!L) {
      const own = this.mine[ev]?.length ? pick(this.mine[ev]) : null, B = LOOP[ev], buf = own ? own.b : B && this.buf[B[0]]?.[0]; if (!buf) return;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(), p = this.ctx.createStereoPanner(); s.buffer = buf; s.loop = true; if (!own) { s.loopStart = buf.duration * 0.25; s.loopEnd = buf.duration * 0.7; } else if (own.to) { s.loopStart = own.from; s.loopEnd = own.to; } f.type = 'lowpass'; f.frequency.value = own ? 9000 : 420; g.gain.value = 0; s.connect(f).connect(g).connect(p).connect(/lock/.test(ev) ? this.top : this.rest); s.start(0, s.loopStart || 0); M.set(id, (L = { s, g, p, f, own: !!own, w: 0, dim: 1, k: own ? own.gain : B[1], rate: own ? 1 : B[2] }));
    }
    const R = this.listener.right, P = this.listener.pos; L.seen = this.turn = this.turn || 1; if (P && t > L.w) { L.w = t + 0.3; const l = Math.hypot(at.x - P.x, at.z - P.z), b = this.behind(at, l); L.dim = b ? 0.65 : 1; L.f.frequency.setTargetAtTime(Math.min(b ? 1300 : 2e4, (L.own ? 9000 : 420) * Math.exp(-Math.max(0, l - 20) / 70)), t, 0.12); } L.g.gain.setTargetAtTime((L.k * L.dim * vol) / (1 + d * 0.09), t, 0.08); L.s.playbackRate.setTargetAtTime(rate * L.rate, t, 0.1); if (P) L.p.pan.setTargetAtTime(clamp(((at.x - P.x) * R.x + (at.z - P.z) * R.z) / 22, -0.75, 0.75), t, 0.08);
  }
  sweep(all = false) { if (!this.loops) return; const t = this.ctx.currentTime; for (const [id, L] of this.loops) if (all || L.seen !== this.turn) { L.g.gain.setTargetAtTime(0, t, 0.12); L.s.stop(t + 0.8); this.loops.delete(id); } this.turn = (this.turn || 1) + 1; }

  /** Room for one more? When 32 sounds play already, the least important one makes way, or this one is not played. */
  room(score, t) {
    const V = (this.voices = this.voices.filter((v) => v.end > t)); if (V.length < MOST) return true; let low = null, ls = score;
    for (const v of V) { const s = v.score - 0.8 * Math.max(0, 1 - (v.end - t) / v.len); if (s < ls) { ls = s; low = v; } } if (!low) return false;
    V.splice(V.indexOf(low), 1); low.g.gain.cancelScheduledValues(t); low.g.gain.setTargetAtTime(0, t, 0.012); try { low.s.stop(t + 0.06); } catch { /* it had ended */ } return true;
  }
  emit(b, { vol = 1, rate = 1, at = null, delay = 0, from = 0, dur = 0, muffle = 0, near = 1, score = 3, top = false } = {}) {
    if (!b || !this.ctx || this.ctx.state !== 'running') return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = clamp(rate * (0.35 + 0.65 * (this.slow ?? 1)), 0.1, 4); let v = vol, pan = 0;
    if (at && this.listener.pos) { const dx = at.x - this.listener.pos.x, dz = at.z - this.listener.pos.z, d = Math.hypot(dx, dz); v *= 1 / (1 + d * 0.1 * near); pan = clamp((dx * this.listener.right.x + dz * this.listener.right.z) / 14, -0.75, 0.75); }
    if (!Number.isFinite(v + pan)) return; const bus = top ? this.top : this.rest, now = this.ctx.currentTime, len = (dur || b.duration) / s.playbackRate.value; if (!this.room(score, now)) return; this.voices.push({ s, g, score, len, end: now + delay + len }); g.gain.value = v; if (muffle) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = muffle; s.connect(f).connect(g); } else s.connect(g); if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(bus); } else g.connect(bus);
    const t = this.ctx.currentTime + delay; if (dur) { const r = s.playbackRate.value, e = dur / r; g.gain.setValueAtTime(v, t + e * 0.75); g.gain.linearRampToValueAtTime(0, t + e); s.start(t, from, dur); } else s.start(t);
  }

  /** Plays one event by name: your file when there is one, otherwise its stand-in. */
  play(ev, { vol = 1, at = null, rate = 1, muffle = 0, near = CARRY[ev] ?? 1 } = {}) {
    if (ev.startsWith('music_')) { this.music.sting(ev); return; }
    if (!this.ctx || this.ctx.state !== 'running') return; const P = this.listener.pos, far = at && P ? Math.hypot(at.x - P.x, at.z - P.z) : 0, own = !at; let loud = (vol * levelOf(ev)) / (1 + far * 0.1 * near); if (loud < 0.0015) return;
    // The same event twice in one moment is heard once, the louder of the two: a far rifle never swallows yours.
    const now = performance.now(), R = this.recent[ev]; if (R && now - R.t < 12 && loud <= R.loud * 1.3) return; this.recent[ev] = { t: now, loud };
    // Others shoot a little quieter than you. Walls take the edge off, blasts come round them. Sound needs its time: what you see 340 m away you hear a second later.
    const K = rank(ev, own), score = K + Math.min(0.95, loud * 3); if (!own && /_shot$/.test(ev)) vol *= 0.85; if (at && this.behind(at, far)) { vol *= K === 3 ? 0.75 : 0.58; muffle = Math.min(muffle || 2e4, K === 3 ? 2600 : 1700); }
    const delay0 = far > 25 ? Math.min(0.9, (far - 25) / 343) : 0, way = { score, top: K === 3 }; if (BLAST.test(ev)) { const k = (loud - 0.09) * 2.8; if (delay0 > 0.05) setTimeout(() => this.duck(k), delay0 * 1000); else this.duck(k); }
    const B = BORROW[ev]; if (B && !this.mine[ev]?.length) { ev = B[0]; rate *= B[1]; }
    const mine = this.mine[ev]; if (mine?.length) {
      // Never the same recording twice in a row; pitch and loudness wander a little, and what is far away loses its edge.
      const last = (this.last ||= {}), rest = mine.length > 1 ? mine.filter((c) => c !== last[ev]) : mine, c = (last[ev] = pick(rest)), w = mine.length > 2 ? 0.035 : 0.07; if (far > 24) muffle = Math.min(muffle || 2e4, 9000 * Math.exp(-(far - 24) / (42 / Math.sqrt(near))) + 700);
      vol *= rand(0.86, 1.06); this.emit(c.b, { vol: vol * c.gain, at, rate: rate * rand(1 - w, 1 + w), from: c.from, dur: c.dur || 0, muffle, near, delay: delay0, ...way }); return; }
    for (const [set, v, r, delay] of STAND_IN[ev] || []) this.emit(this.buf[set] && pick(this.buf[set]), { vol: v * vol, rate: r * rate * rand(0.95, 1.05), at, delay: (delay || 0) + delay0, muffle, near, ...way });
  }
  /** A soldier says something: `tone` is one of VOICE. Everybody keeps their own voice and pitch: a is a man, c a woman, and neither is bent so far that it sounds like the other. More people ("voice_b_calm") join in as soon as they are recorded. */
  speak(id, tone, at, vol = 1) {
    const who = ['a', 'b', 'c', 'd'].filter((v) => this.mine[`voice_${v}_${tone}`]?.length); if (!who.length) return;
    const v = who[id % who.length], low = { a: 0.89, c: 0.96 }[v] ?? 0.93; this.play(`voice_${v}_${tone}`, { at, vol, rate: low + ((id * 7) % 11) * 0.014, near: /shout|warn|order|cheer|pain/.test(tone) ? 0.7 : 1 });
  }
  /** With a suppressor: your "silenced_shot" recording if there is one ("m4a1_silenced_shot" beats it), else the gun's own shot, muffled. */
  shot(id, at, quiet = false) {
    if (!quiet) { this.play(SHOT[id], { at }); return; } const own = SHOT[id].replace('_shot', '_silenced_shot'), ev = [own, 'silenced_shot'].find((k) => this.mine[k]?.length);
    if (ev) this.play(ev, { at }); else this.play(SHOT[id], { at, vol: 0.4, muffle: 750 });
  }
  /** Reload and action noises; "m4a1_mag_in" beats "mag_in" when you provide it. */
  mech(ev, id, at) { const n = (BELT.test(id) && this.mine.belt_feed?.length && FEED[ev]) || MECH[ev]; if (!n) return; const own = `${(SHOT[id] || '').replace(/_(shot|launch)$/, '')}_${n}`; this.play(this.mine[own]?.length ? own : n, { at, vol: at ? 0.6 : 1 }); }
}
