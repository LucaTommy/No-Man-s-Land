import * as THREE from 'three';
import { V, clamp, clamp01, lerp, smooth, damp, rand } from './math.js';
import { U, Air, LAMPS, Weather } from './look.js';
import { CAMP } from './lobby.js';

/**
 * A mood is every number that decides how the place feels. Angles in degrees, `az` = where on the screen the light comes from: 0 top, 90 right, 180 bottom, 270 left.
 * sun / sky / ground: light colours and strength. env: what shiny things reflect. fog: colour, thickness, height, and how much hides the land outside.
 * lamps 0-1, wet 0-1, rain 0-1, snow 0-1 (falling), aurora 0-1. grade: saturation, contrast, vignette, tint of the shadows, tint of the highlights.
 */
export const MOODS = {
  dusk: { label: 'Last light', az: 296, el: 25, sun: ['#ffb266', 6.2], sky: ['#7f97c9', 1.6], ground: '#80685a', env: ['#62718f', '#f0b070', 0.7], fog: ['#c98a5e', 0.03, 1.5, 0.75], lamps: 0.55, wet: 0.12, rain: 0, dust: 0.9, dustCol: '#ffc27a', cloud: 0.3, wind: [1, 0.35], sat: 1.08, con: 1.06, vig: 0.42, lift: '#d9e4fa', gain: '#fff3dc', smoke: 0.85, rim: 0.5, sky2: ['#2f3f70', '#ff9a52', 0.15, 1], key: 9 },
  night: { label: 'Blackout', az: 40, el: 50, sun: ['#93b0ff', 2.1], sky: ['#5c78ad', 1.7], ground: '#2c3448', env: ['#15203c', '#34486f', 0.4], fog: ['#1d2a47', 0.06, 1.3, 1.1], lamps: 1, wet: 0.3, rain: 0, dust: 0.35, dustCol: '#9db4ff', cloud: 0.35, wind: [0.7, 0.3], sat: 0.9, con: 1.0, vig: 0.5, lift: '#b4c6ff', gain: '#fff3e2', smoke: 0.2, rim: 4.5, sky2: ['#050a1a', '#4a66a8', 1, 0.5], key: 20, torch: true, far: 'guns' },
  storm: { label: 'Downpour', az: 246, el: 62, sun: ['#b4c6d6', 1.5], sky: ['#879db2', 1.75], ground: '#4a5054', env: ['#4d5e70', '#8fa3b3', 0.6], fog: ['#4c5a66', 0.08, 2.2, 1.0], lamps: 0.9, wet: 1, rain: 1, dust: 0, dustCol: '#ffffff', cloud: 0.2, wind: [2.1, 0.9], sat: 0.86, con: 1.04, vig: 0.46, lift: '#bcd0e2', gain: '#f4f7ff', smoke: 0.42, rim: 1.6, sky2: ['#1b242d', '#5a6b7a', 0, 1.6], key: 17, torch: true, far: 'thunder' },
  dawn: { label: 'Cold dawn', az: 62, el: 21, sun: ['#ffcf9e', 4.2], sky: ['#a9bddb', 1.35], ground: '#6f6a70', env: ['#8ea4c6', '#ffd6bd', 0.7], fog: ['#b4bccb', 0.17, 1.1, 1.3], lamps: 0.25, wet: 0.5, rain: 0, dust: 0.45, dustCol: '#fff2e2', cloud: 0.15, wind: [0.45, 0.2], sat: 0.9, con: 0.98, vig: 0.4, lift: '#d6defa', gain: '#fff6e6', smoke: 0.85, rim: 0.4, sky2: ['#6f8fc0', '#ffd0a6', 0.05, 0.8], key: 7 },
};
export const ORDER = Object.keys(MOODS);
const SPOTS = 4, POINTS = 3, SHADOW = 48, RES = 4096, FLASH = new THREE.Color('#dfe9ff'), GUNS = new THREE.Color('#ff9a52'), VIOLET = new THREE.Color('#7a62c8');

/** Owns every light in the map and moves the whole place from one mood to the next. */
export class Mood {
  constructor(scene, renderer, arena, fx, audio) {
    Object.assign(this, { scene, arena, fx, audio }); this.weather = new Weather(scene); this.t = 0; this.strike = 0; this.next = 8; this.flashA = 0; this.torch = null;
    this.sun = new THREE.DirectionalLight('#fff', 1); this.sun.castShadow = true; this.res = RES; this.every = 1; this.beat = 0; this.reach = 1e9; this.sun.shadow.mapSize.set(RES, RES); const c = this.sun.shadow.camera; this.wide = arena.shadow || SHADOW; c.left = c.bottom = -this.wide / 2; c.right = c.top = this.wide / 2; c.near = 1; c.far = this.wide * 2.3; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.045;
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); scene.add(this.sun, this.sun.target, this.hemi); this.dir = V(0, 1, 0); this.sx = V(); this.sy = V(); this.up = V(0, 1, 0);
    // A fixed handful of real lights is handed to whichever lamps are closest. Their shadows take turns: one is redrawn per frame.
    this.spots = [...Array(SPOTS)].map(() => { const l = new THREE.SpotLight('#ffd09a', 0, 17, 1.02, 0.75, 1.7); l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.camera.near = 0.25; l.shadow.bias = -0.004; l.shadow.normalBias = 0.05; l.shadow.autoUpdate = false; scene.add(l, l.target); return { l, lamp: null }; });
    this.points = [...Array(POINTS)].map(() => { const l = new THREE.PointLight('#ff8a3c', 0, 9, 1.7); scene.add(l); return { l, lamp: null }; });
    const f = (this.flashlight = new THREE.SpotLight('#eaf1ff', 0, 24, 0.42, 0.7, 0.8)); f.castShadow = true; f.shadow.mapSize.set(1024, 1024); f.shadow.camera.near = 0.3; f.shadow.bias = -0.003; f.shadow.normalBias = 0.04; f.shadow.autoUpdate = false; scene.add(f, f.target); this.aim = V(0, 0, 1); this.beam = 0;
    this.envs = {}; const pm = new THREE.PMREMGenerator(renderer); for (const k of ORDER) this.envs[k] = pm.fromScene(this.reflection(MOODS[k]), 0.02).texture;
    this.sky = this.dome(); scene.add(this.sky);
    this.cur = this.read(ORDER[0]); this.name = ORDER[0]; this.k = 1; this.apply(this.cur); scene.environment = this.envs[this.name]; this.turn = 0;
  }
  /** The real sky. Only the camp looks at it; from above it is never in view, so it costs nothing there. */
  dome() {
    const u = (this.skyU = { top: { value: new THREE.Color() }, low: Air.uniforms.fogCol, glow: { value: new THREE.Color() }, sun: { value: V() }, stars: { value: 0 }, clouds: { value: 0 }, flash: { value: 0 }, noiseT: U.noiseT, time: U.time });
    const m = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w; }',
      fragmentShader: `varying vec3 d; uniform vec3 top, low, glow, sun; uniform float stars, clouds, flash, time; uniform sampler2D noiseT;
        void main(){ vec3 v=normalize(d); float h=max(v.y,0.); vec3 c=mix(low,top,1.-exp(-h*4.2)); float s=max(dot(v,sun),0.); c+=glow*(pow(s,6.)*.35+pow(s,60.)*.9);
          vec2 p=v.xz/(h+.16); float n=texture2D(noiseT,p*.045+time*.0012).r*.62+texture2D(noiseT,p*.13-time*.002).g*.38, k=smoothstep(.46,.78,n)*smoothstep(.02,.16,h)*min(clouds,1.); c=mix(c,mix(top*.55,low*.8+glow*(.12+.5*pow(s,4.)),.5+.5*smoothstep(.75,.45,n)),k*.75); c+=flash*vec3(.8,.9,1.1)*(.25+k);
          vec2 g=vec2(atan(v.z,v.x)*42.,v.y*62.), i=floor(g), f=fract(g)-.5; vec4 r=texture2D(noiseT,(i+.5)/256.*61.); float b=step(.74,r.a)*smoothstep(.16,.0,length(f-(r.rg-.5)*.6)); c+=stars*b*(1.-k)*smoothstep(.04,.2,h)*(.5+.5*sin(time*1.7+r.b*60.))*vec3(.8,.9,1.1);
          gl_FragColor=vec4(c,1.); }` })); m.frustumCulled = false; m.renderOrder = -5; m.visible = false; m.position.set(CAMP.x, 0, CAMP.z); return m;
  }
  /** A tiny painted sky, only ever seen as a reflection. */
  reflection(m) {
    const s = new THREE.Scene(), [a, b] = m.env; s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(b) }, b: { value: new THREE.Color(a) } }, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; uniform vec3 a,b; void main(){ float y=normalize(d).y; gl_FragColor=vec4(mix(a,b,smoothstep(0.,.6,y))*mix(.35,1.,smoothstep(-.3,.05,y)),1.); }' })));
    const key = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(m.sun[0]).multiplyScalar(1 + m.sun[1] * 1.2), side: THREE.DoubleSide })); key.position.copy(this.angle(m.az, m.el)).multiplyScalar(22); key.lookAt(0, 0, 0); s.add(key); return s;
  }
  angle(az, el) { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, S = Math.SQRT1_2, u = Math.cos(a), r = Math.sin(a); return V((r - u) * S * Math.cos(e), Math.sin(e), (-r - u) * S * Math.cos(e)); }
  /** A mood as plain numbers, colours and vectors that can be blended. */
  read(k) {
    const m = MOODS[k], C = (c) => new THREE.Color(c);
    return { dir: this.angle(m.az, m.el), sunC: C(m.sun[0]), sunI: m.sun[1], skyC: C(m.sky[0]), skyI: m.sky[1], groundC: C(m.ground), envI: m.env[2], fogC: C(m.fog[0]), fogD: m.fog[1], fogH: m.fog[2], edge: m.fog[3], lamps: m.lamps, wet: m.wet, rain: m.rain, dust: m.dust, dustC: C(m.dustCol), cloud: m.cloud, wx: m.wind[0], wz: m.wind[1], sat: m.sat, con: m.con, vig: m.vig, lift: C(m.lift), gain: C(m.gain), smoke: m.smoke, rim: m.rim, zenith: C(m.sky2[0]), sunGlow: C(m.sky2[1]), stars: m.sky2[2], clouds: m.sky2[3], key: m.key, snow: m.snow || 0, aurora: m.aurora || 0 };
  }
  mix(a, b, t) { const o = {}; for (const k in a) o[k] = typeof a[k] === 'number' ? lerp(a[k], b[k], t) : a[k].clone().lerp(b[k], t); o.dir.normalize(); return o; }
  apply(c) {
    const A = Air.uniforms; this.dir.copy(c.dir); this.sx.crossVectors(this.up, this.dir).normalize(); this.sy.crossVectors(this.dir, this.sx).normalize(); this.sun.color.copy(c.sunC); this.hemi.color.copy(c.skyC); this.hemi.groundColor.copy(c.groundC);
    A.fogCol.value.copy(c.fogC); A.fogD.value = c.fogD; A.fogH.value = c.fogH; A.edge.value = c.edge; A.cloud.value = c.cloud; A.sat.value = c.sat; A.con.value = c.con; A.vig.value = c.vig; A.lift.value.copy(c.lift); A.gain.value.copy(c.gain);
    const K = this.skyU; K.top.value.copy(c.zenith); K.glow.value.copy(c.sunGlow); K.sun.value.copy(c.dir); K.stars.value = c.stars; K.clouds.value = c.clouds; U.rim.value.copy(c.skyC).multiplyScalar(c.rim); U.zenith.value.copy(c.zenith); U.haze.value.copy(c.fogC).lerp(c.sunGlow, 0.35); U.wet.value = c.wet; U.rain.value = c.rain; U.snow.value = c.snow; U.glow.value = c.lamps; if (this.weather.flake) this.weather.flake.value.copy(c.skyC).lerp(c.sunC, 0.5).lerp(FLASH, 0.5).multiplyScalar(0.35 + 0.65 * clamp01((c.sunI + c.skyI) / 6)); U.wind.value.set(c.wx, c.wz); this.weather.dust.value = c.dust; this.weather.dustCol.value.copy(c.dustC); this.weather.col.value.copy(c.skyC).lerp(FLASH, 0.4); this.fx.P.ambient.value.copy(c.skyC).lerp(c.sunC, 0.35).lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(c.smoke); this.scene.background.copy(c.fogC);
  }
  /** Drift into another mood over `time` seconds (0 = at once). */
  go(name, time = 9) { if (!MOODS[name] || (name === this.name && this.k >= 1)) return; this.from = this.mix(this.cur, this.cur, 0); this.to = this.read(name); this.name = name; this.k = 0; this.rate = 1 / Math.max(0.001, time); this.next = rand(4, 8); this.audio.ambience(MOODS[name].bed || name); }
  get label() { return MOODS[this.name].label; }

  /** Gives the few real lights to the nearest lamps. A lamp fades out before it loses its light, so nothing pops. */
  hand(slots, kind, at, c, dt) {
    const L = this.arena.lamps, list = L.filter((p) => (p.kind === 'lamp') === (kind === 'lamp')); for (const p of list) p.d = Math.hypot(p.x - at.x, p.z - at.z); list.sort((a, b) => a.d - b.d);
    const edge = list[slots.length]?.d ?? 99, want = list.slice(0, slots.length); for (const s of slots) if (s.lamp && !want.includes(s.lamp)) s.lamp = null;
    for (const p of want) if (!slots.some((s) => s.lamp === p)) { const s = slots.find((q) => !q.lamp); s.lamp = p; s.fresh = true; }
    for (const s of slots) { const p = s.lamp; if (!p) { s.l.intensity = 0; continue; } if (s.fresh) { s.fresh = false; s.l.position.set(p.x, p.y, p.z); s.l.color.copy(p.color); s.l.distance = p.reach; if (s.l.target) { s.l.target.position.set(p.x + p.lean[0], 0, p.z + p.lean[1]); s.l.target.updateMatrixWorld(); s.l.shadow.needsUpdate = true; } } s.l.intensity = p.power * p.now * clamp01((edge - p.d) / 2.5); }
  }

  /** `key`: in the camp the torch is not on a gun but hangs behind the camera and lights whoever stands in front. */
  update(dt, focus, me, key = null, air = focus) {      // air: where snow and rain fall around
    this.t += dt; U.time.value = this.t; if (this.k < 1) { const was = this.k; this.k = Math.min(1, this.k + dt * this.rate); this.cur = this.mix(this.from, this.to, smooth(this.k)); this.apply(this.cur); if (was < 0.5 && this.k >= 0.5) this.scene.environment = this.envs[this.name]; }
    const c = this.cur, m = MOODS[this.name], dip = this.k < 1 ? Math.abs(this.k - 0.5) * 2 : 1;

    // Far away something always happens: lightning in the storm, artillery at night.
    if (m.far && this.k >= 1 && (this.next -= dt) < 0) { const near = rand(); this.strike = 1; this.power = lerp(0.35, 1, near); this.next = rand(7, 19); const ev = m.far === 'thunder' ? 'thunder' : 'distant_boom'; this.fx.after(lerp(2.6, 0.5, near), () => this.audio.play(ev, { vol: lerp(0.35, 1, near) })); }
    this.strike = Math.max(0, this.strike - dt * 2.2); const s = this.strike, f = (s > 0 ? Math.max(0, Math.sin(s * 9)) * s : 0) * (this.power || 0), storm = m.far === 'thunder'; this.flashA = f;
    this.sun.intensity = c.sunI + f * (storm ? 2.6 : 0); this.hemi.intensity = c.skyI + f * (storm ? 1.5 : 0.55); this.scene.environmentIntensity = c.envI * dip * (1 + f * 1.5); if (f > 0.01) this.hemi.color.copy(c.skyC).lerp(storm ? FLASH : GUNS, f * 0.8); else this.hemi.color.copy(c.skyC);
    if (c.aurora > 0.01) { const w = 0.5 + 0.5 * Math.sin(this.t * 0.31) * Math.cos(this.t * 0.17 + 1); this.hemi.color.lerp(VIOLET, w * 0.6 * c.aurora); this.hemi.intensity *= 1 + 0.22 * c.aurora * Math.sin(this.t * 0.53); }      // northern lights: green and violet, never still

    for (const p of this.arena.lamps) {                                    // mains lamps hum and sometimes drop out; fires never sit still
      if (p.kind === 'lamp') { p.trip = (p.trip ?? rand(3, 30)) - dt; if (p.trip < 0 && !p.steady) { p.out = p.bad ? rand(0.2, 1.1) : rand(0.04, 0.16); p.trip = p.bad ? rand(0.4, 5) : rand(12, 50); } p.out = Math.max(0, (p.out || 0) - dt); p.now = damp(p.now ?? 0, (p.steady ? (0.45 + 0.55 * c.lamps) * (p.dim ?? 1) : c.lamps) * (p.out > 0 ? (Math.sin(this.t * 70) > 0 ? 0.35 : 0.05) : 1), p.steady ? 6 : 30, dt); }
      else if (p.kind === 'fire') { p.now = (0.35 + 0.65 * (1 - smooth((c.sunI - 1) / 4))) * (0.82 + 0.16 * Math.sin(this.t * 11 + p.x) + 0.12 * Math.sin(this.t * 17.3 + p.z * 3) + rand(-0.07, 0.07)) * (1 - c.rain * 0.35); if (Math.random() < dt * 34 && Math.hypot(p.x - focus.x, p.z - focus.z) < 22) this.fx.brazier(p.x, p.y - 0.28, p.z, U.wind.value); }
      else p.now = c.lamps;
      if (p.bulb) p.bulb.material.emissiveIntensity = p.now * (p.globe ? 2.4 : p.kind === 'lamp' ? 7 : 4);
    }
    this.hand(this.spots, 'lamp', focus, c, dt); this.hand(this.points, 'fire', focus, c, dt);
    this.turn = (this.turn + 1) % SPOTS; const sp = this.spots[this.turn]; if (sp.lamp && sp.l.intensity > 0.5) sp.l.shadow.needsUpdate = true;

    // Light on the player's gun. On by itself when it is dark, T to switch.
    const on = me && !me.dead && (this.torch ?? !!m.torch); this.beam = damp(this.beam, on ? 1 : 0, 14, dt); const F = this.flashlight; F.intensity = this.beam * 32; F.color.set('#eaf1ff'); F.angle = 0.42; F.penumbra = 0.7; F.shadow.needsUpdate = this.beam > 0.02; this.skyU.flash.value = f;
    if (key) { this.beam = 0; Air.uniforms.beam.value.w = 0; F.angle = 0.62; F.penumbra = 1; F.intensity = c.key * key.power * (key.dim ?? 1); F.color.set('#ffdcb4'); F.position.copy(key.from); F.target.position.copy(key.to); F.target.updateMatrixWorld(); F.shadow.needsUpdate = true; }
    if (me) { const a = me.aimPoint, d = V(a.x - me.chest.x, 0, a.z - me.chest.z); if (me.sprinting || d.length() < 0.6) d.set(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)); d.normalize(); this.aim.lerp(d, 1 - Math.exp(-22 * dt)).normalize(); F.position.copy(me.chest).addScaledVector(this.aim, 0.75).setY(me.pos.y + 1.35); F.target.position.copy(F.position).addScaledVector(this.aim, 6).setY(me.pos.y + 0.2); F.target.updateMatrixWorld();
      const B = Air.uniforms, q = this.aim, w = this.arena.solids.ray(F.position.x, F.position.y - 0.05, F.position.z, q.x, 0, q.z, 12); B.beam.value.set(F.position.x, F.position.y, F.position.z, this.beam * (0.1 + c.fogD * 0.7 + c.rain * 0.05)); B.beamD.value.set(q.x, 0, q.z, w ? w.distance + 0.6 : 12); } else Air.uniforms.beam.value.w = 0;

    const G = Air.uniforms, near = this.arena.lamps.slice().sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z)), haze = 0.35 + clamp(c.fogD * 6, 0, 1) + c.rain * 0.3;
    // Only lamps that are lit and on the screen: every one of them is worked out for every pixel.
    let lit = 0; for (const p of near) { if (lit >= LAMPS || Math.hypot(p.x - focus.x, p.z - focus.z) > this.reach) break; const k = p.now * p.glow * haze; if (!(k > 0.004)) continue; G.lamp.value[lit].set(p.x, p.y, p.z, p.kind === 'lamp' ? 1.9 : 1.1); G.lampC.value[lit++].copy(p.color).multiplyScalar(k); } G.lampN.value = lit;
    this.weather.update(air); this.follow(focus);
  }
  /** How sharp the sun's shadows are, and on which frames they are drawn anew. */
  detail(res, every) { this.every = every; if (res === this.res) return; this.res = res; const S = this.sun.shadow; S.mapSize.set(res, res); S.map?.dispose(); S.map = null; }
  /** From a plane you see more ground, so the shadows have to reach further. */
  widen(w) { if (w === this.wide) return; this.wide = w; const c = this.sun.shadow.camera; c.left = c.bottom = -w / 2; c.right = c.top = w / 2; c.far = w * 2.3; c.updateProjectionMatrix(); const k = w / 74; this.sun.shadow.bias = -0.0004 * k; this.sun.shadow.normalBias = 0.045 * k * (k > 1 ? 1.6 : 1); }
  /** Moves the sun's shadow with the player, in whole texels so its edges never crawl. */
  follow(p) {
    const S = this.sun.shadow, every = this.wide > 190 || this.rest ? 2 : this.every; this.beat++; S.autoUpdate = every < 2; if (!S.autoUpdate) { if (this.beat % every) return; S.needsUpdate = true;        // high up, every second frame is enough
      }
    const tex = this.wide / this.res, a = Math.round(p.dot(this.sx) / tex) * tex, b = Math.round(p.dot(this.sy) / tex) * tex; this.sun.target.position.copy(this.sx).multiplyScalar(a).addScaledVector(this.sy, b).addScaledVector(this.dir, p.dot(this.dir)); this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, this.wide * 1.25);
  }
}
