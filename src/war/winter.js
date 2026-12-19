import * as THREE from 'three';
import { U } from '../look.js';
import { MAP } from './maps/index.js';

const [WIDE, DEEP] = MAP.size;                                  // land.js reads from here, so this file must not read from there

// What a map with `snow` in its file looks like: every plant has a winter twin, houses get a coat of paint and lit windows, snow lies on
// whatever faces the sky, ice floats in the shallows, and a lighthouse turns its beam.

const DARK = [0.8, 1, 0.95], BARE = [0.8, 0.78, 0.8];
/** Summer plant: what stands there instead, how much bigger, its tint. null: nothing. */
const TWIN = {
  Tree_Oak: ['Tree_Spruce', 1.5, DARK], Tree_Beech: ['Tree_Fir_Snow', 1.15], Tree_Birch: ['Tree_Dead_Snow', 0.95, BARE], Tree_Spruce: ['Tree_Spruce', 1, DARK], Tree_Fir: ['Tree_Fir', 1, DARK], Tree_Poplar: ['Tree_Conifer_Snow', 1.1], Tree_Maple: ['Tree_Spruce_Snow', 1.15], Tree_Elipse: ['Tree_Fir_Snow', 1.1],
  Tree_Round_Apple: ['Tree_Dead_Snow', 0.62, BARE], Shrub_Flowers: null, Stump_Torn: ['Stump_Snow', 1], Bush_Medium: ['Bush_Medium', 1, [0.75, 0.62, 0.55]], Bush_Big: ['Bush_Big', 1, [0.75, 0.62, 0.55]], Bush_Medium_High: ['Bush_Medium_High', 1, [0.75, 0.62, 0.55]], Corn_Plant: null, Sunflower: null,
};
export function twin(name, o) { if (!MAP.snow || !(name in TWIN)) return [name, o]; const T = TWIN[name]; return T ? [T[0], { ...o, s: (o.s || 1) * T[1], tint: T[2] || null }] : [null, o]; }

// --- houses ------------------------------------------------------------------------------------------------------------------------
/** Window glass gets this exact colour, so the shader can find it and light a lamp behind it. */
const PANE = [10, 20, 31], WOOD = [[64, 26, 10], [100, 48, 13], [184, 133, 82]];
const near = (a, i, c, e = 8) => Math.abs(a[i] - c[0]) < e && Math.abs(a[i + 1] - c[1]) < e && Math.abs(a[i + 2] - c[2]) < e;
/** Paints the planks of the walls, not the roof or the frames. `coat`: [r, g, b] 0..1 in linear light. */
export function coat(g, paint) {
  const C = g.attributes.color.array, P = g.attributes.position.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let i = 0; i < C.length; i += 9) {
    if (near(C, i, [13, 20, 23], 5)) { for (let k = 0; k < 9; k++) C[i + k] = PANE[k % 3]; continue; } if (!paint || !WOOD.some((w) => near(C, i, w))) continue; a.fromArray(P, i); b.fromArray(P, i + 3).sub(a); c.fromArray(P, i + 6).sub(a); b.cross(c).normalize(); if (Math.abs(b.y) > 0.42) continue; for (let k = 0; k < 9; k++) C[i + k] = paint[k % 3] * 255;
  }
}

// --- shaders -----------------------------------------------------------------------------------------------------------------------
const MAPPOS = `(wPos.xz/vec2(${WIDE}.,${DEEP}.)+.5)`;
/** Snow on top of houses, trees, crates: whatever faces the sky, until a blast shakes it off. `lit`: these have windows. */
export function topping(s, lit) {
  s.uniforms.snowT = U.snowT; s.uniforms.glow = U.glow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D snowT; uniform float glow;').replace('#include <roughnessmap_fragment>', `{ vec3 sn=normalize(cross(dFdx(wPos),dFdy(wPos))); float a=texture2D(noiseT,wPos.xz*.17).g*.6+texture2D(noiseT,wPos.xz*.83).r*.4, off=smoothstep(.88,.99,texture2D(snowT,${MAPPOS}).r);
      float k=smoothstep(${lit ? '.4,.6' : '.26,.5'},sn.y+(a-.5)*.4)*(1.-off*(.75+.25*a)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.66,.74)*(.86+.24*a),k*.95); }
#include <roughnessmap_fragment>`);
  if (lit) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if(glow>.02 && all(lessThan(abs(vColor.rgb-vec3(${PANE.map((v) => (v / 255).toFixed(4)).join(',')})),vec3(.004)))){ float on=texture2D(noiseT,floor(wPos.xz/2.6)*.0713).r; totalEmissiveRadiance+=vec3(1.,.5,.17)*glow*smoothstep(.38,.44,on)*2.6; }`);
}
/** The same for a plain material (piers, the battleship). `much` 0..1. */
export function capped(mat, much = 0.9) {
  if (!MAP.snow) return mat; const first = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => {
    first?.call(mat, s, r); s.uniforms.noiseT = U.noiseT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 cPos;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        w=instanceMatrix*w;
      #endif
      cPos=(modelMatrix*w).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 cPos; uniform sampler2D noiseT;').replace('#include <roughnessmap_fragment>', `{ vec3 sn=normalize(cross(dFdx(cPos),dFdy(cPos))); float a=texture2D(noiseT,cPos.xz*.09).g*.55+texture2D(noiseT,cPos.xz*.6).r*.45; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.66,.74)*(.86+.24*a),smoothstep(.75,.92,sn.y)*smoothstep(.3,.5,a+${(much - 0.5).toFixed(2)}*.6)*${much.toFixed(2)}); }
#include <roughnessmap_fragment>`);
  }; const key = mat.customProgramCacheKey?.bind(mat); mat.customProgramCacheKey = () => `${key?.() || ''}capped${much}`; return mat;
}

/** For the ground: the snow itself, worn on the roads, trodden and torn where the picture of the snow says so. Runs before the craters. */
export const GROUND = `
        { vec2 su=gp/vec2(${WIDE}.,${DEEP}.)+.5, e=vec2(.2/${WIDE}.,.2/${DEEP}.); float p=texture2D(snowT,su).r; tread=p;
          vec2 gr=vec2(texture2D(snowT,su+vec2(e.x,0.)).r-texture2D(snowT,su-vec2(e.x,0.)).r,texture2D(snowT,su+vec2(0.,e.y)).r-texture2D(snowT,su-vec2(0.,e.y)).r); groove=gr;
          float drift=texture2D(noiseT,vec2(gp.x*.83+gp.y*.56,(gp.y*.83-gp.x*.56)*.28)*.061).g, thin=texture2D(noiseT,gp*.0087+.6).b;
          vec3 white=mix(vec3(.5,.58,.69),vec3(.66,.71,.77),drift*.7+n1.r*.3)*(.93+.14*n3.g);
          white*=1.-.34*smoothstep(.02,.62,p);                                                                                  // trodden: packed and bluer
          float cover=1.-steep*.8*smoothstep(.35,.6,n2.g+.12); cover*=1.-.5*smoothstep(.6,.72,thin+(n3.r-.5)*.3)*smoothstep(.42,.62,n2.r);      // heather coming through where the wind scours
          cover*=1.-smoothstep(.35,.6,sp.b)*.55*smoothstep(.45,.8,fur); cover*=1.-mud*.62*smoothstep(.34,.66,n2.g+(n3.b-.5)*.5);
          float lay=1.-.65*falling; cover*=1.-lay*rd*(.3+.62*rut+.3*smoothstep(.5,.75,n2.b)); cover*=1.-lay*pv*(.12+.6*smoothstep(.62,.75,n2.g+(n3.b-.5)*.3))*(1.-.4*smoothstep(.1,.3,p)); cover*=1.-pv*.7*smoothstep(.25,.6,p+(n3.r-.5)*.3); cover*=1.-.6*smoothstep(.55,1.,wl.g+(n2.r-.5)*.4);
          cover*=1.-smoothstep(.74,.97,p+(n3.r-.5)*.22)*(.8+.2*n2.r); cover=clamp(cover,0.,1.); c=mix(c*vec3(.72,.72,.76),white,cover); snowy=cover; }`;

/** Ice on the sea: plates that broke off the shore and lie packed along it, thinner further out. GLSL; `ice` comes out 0..1. */
export const FLOES = `
          float ice=0.; if(vDepth<3.4){ vec2 ip=(p+vec2(sin(time*.05),cos(time*.043))*1.6)*.34, ic=floor(ip), fr=fract(ip); float d1=9., d2=9., id=0.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec4 h=textureLod(noiseT,(ic+g+.5)/256.*37.,0.); vec2 o=g+clamp((h.rg-.5)*2.2+.5,0.,1.)-fr; float d=dot(o,o); if(d<d1){ d2=d1; d1=d; id=h.b; } else if(d<d2) d2=d; }
            float gap=sqrt(d2)-sqrt(d1), stay=smoothstep(3.4,.5,vDepth)*.75+(a-.5)*.7; ice=smoothstep(.06,.13,gap+(f-.5)*.05)*step(id,stay)*smoothstep(-.05,.1,vDepth); c=mix(c,vec3(.52,.61,.69)*(.8+.3*b+.12*id)*(.75+.25*smoothstep(.06,.3,gap)),ice); }`;

// --- the lighthouse ----------------------------------------------------------------------------------------------------------------
/** Two beams that sweep round. Only light in the air, so it costs next to nothing; faint by day. */
export class Beacon {
  constructor(scene, map) {
    const L = MAP.beacon; this.t = 0; const n = 14, long = 130, P = [], Q = []; for (const e of [0, Math.PI]) for (let i = 0; i < n; i++) { const a0 = (i / n) * 6.2832, a1 = ((i + 1) / n) * 6.2832, at = (a, d) => { const r = 0.45 + d * 0.075, x = Math.cos(a) * r, y = Math.sin(a) * r - d * 0.07; return [Math.cos(e) * d - Math.sin(e) * x, y, Math.sin(e) * d + Math.cos(e) * x]; }; for (const [a, d] of [[a0, 0], [a1, 0], [a1, 1], [a0, 0], [a1, 1], [a0, 1]]) { P.push(...at(a, d * long)); Q.push(d); } }
    const N = []; for (const e of [0, Math.PI]) for (let i = 0; i < n; i++) for (const j of [0, 1, 1, 0, 1, 0]) { const a = ((i + j) / n) * 6.2832; N.push(-Math.sin(e) * Math.cos(a), Math.sin(a), Math.cos(e) * Math.cos(a)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('d', new THREE.Float32BufferAttribute(Q, 1)); this.k = { value: 0 };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: this.k }, vertexShader: 'attribute float d; varying float v; varying vec3 n, w; void main(){ v=d; n=normalMatrix*normal; vec4 p=modelViewMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying float v; varying vec3 n, w; uniform float k; void main(){ float soft=abs(dot(normalize(n),normalize(w))); gl_FragColor=vec4(vec3(1.,.86,.6)*k*pow(1.-v,1.6)*.1*soft*soft*soft,1.); }' }));
    this.m.position.set(L.x, map.land.at(L.x, L.z) + L.y, L.z); this.m.renderOrder = 13; scene.add(this.m); const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.5) })); this.m.add(lamp); this.lamp = lamp;
  }
  update(dt, focus) { this.t += dt; const L = MAP.beacon, near = Math.hypot(L.x - focus.x, L.z - focus.z) < 330; this.m.visible = near; this.m.rotation.y = -this.t * 0.55; this.k.value = 0.12 + 0.88 * U.glow.value; }
}
