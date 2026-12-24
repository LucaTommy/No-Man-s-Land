import * as THREE from 'three';
import { V, rand } from './math.js';

// How surfaces and air look: grime on walls, puddles on the ground, fog with light in it, and the final colour grade.
// Everything here is drawn from one small tiling noise texture and one "how close is a wall" map, so it costs little.

export const LAMPS = 12;                                   // glows in the fog
const AO = 448, AOM = 112;                                  // wall map: pixels and metres across

function noiseTexture() {
  const S = 256, out = new Uint8Array(S * S * 4), layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, Math.random); return (x, y) => { const X = (x / S) * cells, Y = (y / S) * cells, i = X | 0, j = Y | 0, f = X - i, h = Y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), a = (p, q) => g[(q % cells) * cells + (p % cells)]; return (a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - v) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * v; }; };
  for (let c = 0; c < 4; c++) {
    const oct = (c === 3 ? [64, 128] : [4, 8, 16, 32, 64]).map(layer), v = new Float32Array(S * S); let lo = 9, hi = -9;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0, a = 1; for (const o of oct) { s += o(x, y) * a; a *= 0.55; } v[y * S + x] = s; lo = Math.min(lo, s); hi = Math.max(hi, s); }
    for (let i = 0; i < S * S; i++) out[i * 4 + c] = ((v[i] - lo) / (hi - lo)) * 255;
  }
  const t = new THREE.DataTexture(out, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Shared by every patched material; change a value here and the whole map follows. */
export const U = {
  rim: { value: new THREE.Color(0, 0, 0) }, zenith: { value: new THREE.Color(0.2, 0.4, 0.7) }, haze: { value: new THREE.Color(0.7, 0.75, 0.8) }, time: { value: 0 }, tide: { value: -0.62 }, wet: { value: 0 }, rain: { value: 0 }, glow: { value: 0 }, snow: { value: 0 }, wind: { value: new THREE.Vector2(1, 0.4) }, noiseT: { value: null }, wallT: { value: null } };

/** Distance to the nearest obstacle: darkness (R) and drifted dirt (G) gather at the foot of things. Baked once, and again for an `area` { x0, x1, z0, z1 } where a wall came down. */
export function bakeWalls(solids, area = null) {
  const old = area && U.wallT.value, d = old ? old.image.data : new Uint8Array(AO * AO * 4), list = old ? solids.list.filter((b) => b.x > area.x0 - b.r - 4 && b.x < area.x1 + b.r + 4 && b.z > area.z0 - b.r - 4 && b.z < area.z1 + b.r + 4) : solids.list, px = (v, e) => Math.min(AO - 1, Math.max(0, Math.floor((v / AOM + 0.5) * AO) + e)), A = old ? [px(area.x0, -4), px(area.x1, 4), px(area.z0, -4), px(area.z1, 4)] : [0, AO - 1, 0, AO - 1];
  for (let j = A[2]; j <= A[3]; j++) for (let i = A[0]; i <= A[1]; i++) {
    const x = ((i + 0.5) / AO - 0.5) * AOM, z = ((j + 0.5) / AO - 0.5) * AOM; let ao = 1, dirt = 0;
    for (const b of list) {
      const rx = x - b.x, rz = z - b.z, r = b.r + 3; if (rx * rx + rz * rz > r * r) continue;
      const q = Math.hypot(Math.max(0, Math.abs(rx * b.c - rz * b.s) - b.hw), Math.max(0, Math.abs(rx * b.s + rz * b.c) - b.hd)), k = Math.min(1, b.h / 1.4);
      ao *= 1 - 0.62 * k * Math.exp(-q / (0.3 + 0.22 * b.h)); dirt = Math.max(dirt, Math.exp(-q / 0.9));
    }
    const o = (j * AO + i) * 4; d[o] = ao * 255; d[o + 1] = dirt * 255; d[o + 3] = 255;
  }
  if (old) { old.needsUpdate = true; return null; }
  const t = new THREE.DataTexture(d, AO, AO); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.wallT.value?.dispose(); U.wallT.value = t;
  return (x, z) => { const i = Math.floor((x / AOM + 0.5) * AO), j = Math.floor((z / AOM + 0.5) * AO); return i < 0 || j < 0 || i >= AO || j >= AO ? 0 : d[(j * AO + i) * 4 + 1] / 255; };
}

export const HEAD = `uniform sampler2D noiseT, wallT; uniform float time, wet, rain;\n`;
export const share = (s, more = {}) => { U.noiseT.value ||= noiseTexture(); for (const k of ['time', 'wet', 'rain', 'wind', 'noiseT', 'wallT']) s.uniforms[k] = U[k]; Object.assign(s.uniforms, more); };
export const worldPos = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwPos=(modelMatrix*vec4(position,1.)).xyz;'); };

/** Concrete that cracks, gathers dirt by the walls, gives way to scrub outside, and fills with puddles when it rains. */
export function groundLook(mat) {
  mat.onBeforeCompile = (s) => {
    share(s); worldPos(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 dug; varying vec2 vDug; varying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDug=dug; vUp=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 wPos, vUp; varying vec2 vDug; ${HEAD} float pud, damp, beyond;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 gp=wPos.xz; vec4 n1=texture2D(noiseT,gp*.031), n2=texture2D(noiseT,gp*.137+.37), n3=texture2D(noiseT,gp*.71);
        vec2 wl=texture2D(wallT,gp/${AOM}.+.5).rg; float far=max(abs(gp.x),abs(gp.y));
        beyond=smoothstep(24.6,27.2,far+(n2.r-.5)*3.); float track=1.-smoothstep(1.6,3.4,min(abs(gp.x+2.),abs(gp.y+2.))+(n2.g-.5)*1.6); track=max(track,1.-smoothstep(5.,9.,length(gp-vec2(42.))+(n2.g-.5)*4.));
        vec3 dirt=vec3(.235,.175,.115)*(.62+.75*n3.r), scrub=vec3(.125,.125,.055)*(.5+.9*n3.g);
        vec3 c=diffuseColor.rgb*(.74+.42*n1.g);
        c*=1.-.5*smoothstep(.0065,.002,abs(n1.r-.5+(n3.b-.5)*.02))*smoothstep(.5,.64,n2.b);                                   // cracks
        c=mix(c,dirt,smoothstep(.34,.8,wl.g*.85+(n2.r-.5)*.9)*.8);                                              // dirt blown against the walls
        c=mix(c,mix(dirt,scrub,smoothstep(.4,.6,n1.b+(n2.g-.5)*.4)*(1.-track)),beyond);
        if(vDug.x+vDug.y>.004){                                                                                 // blown open: broken edge, raw earth, soot
          float rag=(n3.r-.5)*.5+(n2.b-.5)*.35, open=smoothstep(.42,.5,vDug.x+rag*vDug.x), lip=smoothstep(.2,.42,vDug.x+rag*vDug.x)*(1.-open); vec4 n4=texture2D(noiseT,gp*1.9);
          vec3 earth=mix(vec3(.2,.135,.082),vec3(.105,.074,.05),smoothstep(.05,-.7,wPos.y))*(.55+.5*n3.g+.5*n4.r); earth=mix(earth,vec3(.3,.27,.235)*(.7+.5*n4.g),smoothstep(.62,.7,n4.b)*.7);
          c=mix(c,earth,open); c*=1.-.5*lip; diffuseColor.a*=1.-open; c*=1.-.42*smoothstep(.0,-.95,wPos.y);
          float so=smoothstep(.06,.75,vDug.y+(n2.g-.5)*.4*step(.02,vDug.y)+(n3.b-.5)*.25*step(.02,vDug.y)); c=mix(c,vec3(.018,.016,.015),so*.8); }
        float level=texture2D(noiseT,gp*.026,2.5).b*.8+texture2D(noiseT,gp*.11,2.).g*.2+track*beyond*.08; pud=smoothstep(0.,.012,level-mix(.98,.555,wet))*step(.01,wet); pud*=1.-smoothstep(.2,.5,vDug.x); pud=max(pud,smoothstep(-.3,-.42,wPos.y)*smoothstep(.35,.7,wet));                    // rain collects in craters
        damp=wet*(.65+.35*smoothstep(.2,.7,n2.r)); c*=1.-.5*max(damp,pud); c*=wl.r; diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor,.6,damp),.17,smoothstep(.55,1.,pud));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 q=(texture2D(noiseT,gp*.23+vec2(time*.021,time*.013)).rg-texture2D(noiseT,gp*.19-vec2(time*.017,-time*.011)).gr)*.05;
          if(rain>.01) for(int k=0;k<2;k++){ vec2 g=gp*(2.6+float(k)*1.3)+float(k)*7.3, i=floor(g), f=fract(g)-.5; vec4 h=texture2D(noiseT,(i+.5)/256.*37.); float t=fract(time*(.7+h.a*.6)+h.r*9.), r=length(f-(h.gb-.5)*.4), w=sin((r-t*.42)*46.)*smoothstep(.08,.0,abs(r-t*.42))*(1.-t)*(1.-t)*step(.45,h.b); q+=normalize(f+1e-4)*w*.2*rain; }
          vec3 nw=normalize(vec3(q.x*pud,1.,q.y*pud)); vec2 b=(texture2D(noiseT,gp*.9).rg-.5)*.9*smoothstep(.3,.6,vDug.x); nw=normalize(mix(normalize(vUp)+vec3(b.x,0.,b.y),nw,pud)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColorBlended=mix(material.specularColorBlended,vec3(.05),pud);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 q=reflectedLight.directSpecular; reflectedLight.directSpecular=q*min(1.,.9/max(max(q.r,max(q.g,q.b)),1e-4)); }')      // a lamp in a puddle is a soft patch, not a second lamp
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nradiance*=mix(1.,mix(.28,3.25+5.*texture2D(noiseT,gp*.02+time*.004,2.).r,smoothstep(.2,.7,normalize(cameraPosition-wPos).y)),pud);');
  };
}

/** Walls, crates and wrecks: rain streaks, mud at the foot, dust on top. `extra` adds the cut-away on top of it. */
export function staticLook(mat, extra) {
  mat.onBeforeCompile = (s) => {
    share(s); worldPos(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wPos; ${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 wn=normalize(cross(dFdx(wPos),dFdy(wPos))); float side=1.-smoothstep(.5,.9,abs(wn.y)); float al=dot(wPos.xz,normalize(vec2(wn.z,-wn.x)+1e-5));
          float st=texture2D(noiseT,vec2(al*.19,wPos.y*.022+al*.003)).r, bl=texture2D(noiseT,vec2(al*.62,wPos.y*.2)+.11).g, fi=texture2D(noiseT,wPos.xz*.4+wPos.y*.3).b;
          vec3 c=diffuseColor.rgb; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.8)*.88;
          float low=smoothstep(.75,.0,wPos.y+(bl-.5)*.9), run=smoothstep(.42,.85,texture2D(noiseT,vec2(al*.55,wPos.y*.03)).g)*smoothstep(.3,2.4,wPos.y+st*.8);
          c=mix(c,c*vec3(.5,.42,.33),side*clamp(.85*low+.5*run,0.,.9)); c*=1.-side*.16*smoothstep(.35,.75,st);
          c=mix(c,vec3(.3,.25,.19)*(.6+.6*fi),(1.-side)*.3*smoothstep(.4,.7,fi)); c*=1.-.38*wet; diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.38,wet);');
    extra?.(s);
  };
}

/** On top of that, for walls that can break: cracks that spread, soot, and plaster that comes off the bricks. */
export function crackLook(s) {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float crack; varying float vCrack;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrack=crack;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCrack;').replace('#include <roughnessmap_fragment>', `
        if(vCrack>.02){ vec2 q=vec2(wPos.x+wPos.z,wPos.y); vec4 a=texture2D(noiseT,q*.16), b=texture2D(noiseT,q*.43+.3); float k=min(1.,vCrack*1.25);
          float n=a.r+(b.g-.5)*.1, m=a.b+(b.r-.5)*.1, l1=1.-smoothstep(.5,1.5+k,abs(n-.5)/max(fwidth(n),1e-4)), l2=1.-smoothstep(.4,1.3+k,abs(m-.52)/max(fwidth(m),1e-4));
          float off=smoothstep(.7,.64,b.b+(1.-k)*.5)*smoothstep(.3,.7,k); vec3 brick=vec3(.2,.1,.065)*(.7+.6*step(.12,fract(wPos.y*8.))*step(.06,fract((q.x+floor(wPos.y*8.)*.5)*3.)));
          diffuseColor.rgb=mix(diffuseColor.rgb,brick,off*.85); diffuseColor.rgb*=1.-k*.28*a.g; diffuseColor.rgb*=1.-.82*max(l1*smoothstep(.05,.3,k),l2*smoothstep(.35,.7,k)); }
#include <roughnessmap_fragment>`);
}

/** Grass: every blade bends with the same gusts that push the fog and the rain. */
/** A thin edge of sky light round every fighter, so nobody melts into the dark. */
export function bodyLook(mat) {
  mat.onBeforeCompile = (s) => { s.uniforms.rim = U.rim; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rim;').replace('#include <opaque_fragment>', 'outgoingLight+=rim*(diffuseColor.rgb+.12)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.2);\n#include <opaque_fragment>'); };
}
export function grassLook(mat) {
  mat.onBeforeCompile = (s) => {
    share(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; uniform vec2 wind; uniform sampler2D noiseT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 o=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float g=texture2D(noiseT,o.xz*.02-wind*time*.02).r, h=position.y; vec3 w=vec3(wind.x,0.,wind.y)*h*h*(.1+.55*g)*(.75+.25*sin(time*(3.+g*3.)+o.x*2.+o.z*1.3));
          transformed+=(inverse(mat3(instanceMatrix))*w); }`);
  };
}

/** Full-screen pass after the scene is drawn: cleans broken pixels, adds cloud shade, drifting ground fog, glowing air round the lamps, then grades the colour. */
export const Air = {
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null }, smokeT: { value: null }, smoky: { value: 0 }, noiseT: U.noiseT, time: U.time, wind: U.wind, inv: { value: new THREE.Matrix4() }, cam: { value: V() }, aspect: { value: 1 },
    fogCol: { value: new THREE.Color() }, fogD: { value: 0 }, fogH: { value: 1 }, mist: { value: new THREE.Vector4(0, 0, 0, 0) }, edge: { value: 0 }, cloud: { value: 0 }, sat: { value: 1 }, con: { value: 1 }, vig: { value: 0.3 }, heat: { value: 0 }, heatFar: { value: 1 }, lift: { value: new THREE.Color(1, 1, 1) }, gain: { value: new THREE.Color(1, 1, 1) },
    fanT: { value: null }, eye: { value: new THREE.Vector4() }, cone: { value: new THREE.Vector4(1.2, 26, 3.4, 0) }, press: { value: 0 }, dark: { value: new THREE.Vector2() }, wave: { value: new THREE.Vector4(0, 0, 0, 0) }, blaze: { value: new THREE.Vector4(0, 0, 1, 0) }, waveAt: { value: new THREE.Vector2(0.5, 0.5) }, lit: { value: [...Array(4)].map(() => new THREE.Vector4()) },     // what your soldier sees: position, facing, on; half angle, reach, near circle
    home: { value: V() }, land: { value: new THREE.Vector2(24, 24) },            // land: half the size of the map; the fog closes in past its edge
                                                    // camp x, z, and 0..1: seen from eye height in the camp instead of from above
    beam: { value: new THREE.Vector4() }, beamD: { value: new THREE.Vector4(0, 0, 1, 10) },
    lampN: { value: 0 }, lamp: { value: [...Array(LAMPS)].map(() => new THREE.Vector4()) }, lampC: { value: [...Array(LAMPS)].map(() => new THREE.Color(0, 0, 0)) },
  },
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `
    varying vec2 u; uniform sampler2D tDiffuse, tDepth, noiseT, fanT, smokeT; uniform float smoky; uniform vec2 waveAt, dark; uniform vec4 wave, blaze, eye, cone, lit[4]; uniform mat4 inv; uniform vec3 cam, fogCol, lift, gain, home; uniform vec2 wind, land; uniform float press, time, aspect, fogD, fogH, edge, cloud, sat, con, vig, heat, heatFar; uniform vec4 mist, beam, beamD; uniform int lampN; uniform vec4 lamp[${LAMPS}]; uniform vec3 lampC[${LAMPS}];
    float f(float v){ return v>=0.?min(v,24.):0.; }                                   // one broken pixel would be smeared into flashing blocks by the bloom
    float seen(vec3 P){                                                               // 1 where your soldier can see, 0 behind walls, smoke and their back
      vec2 r=P.xz-eye.xy; float d=length(r), a=atan(r.y,r.x), tall=mix(.45,3.2,smoothstep(.3,2.4,P.y)), los=0.;
      for(int i=0;i<5;i++){ float s=texture2D(fanT,vec2(a/6.2831853+(float(i)-2.)*.0022,.5)).r+tall; los+=smoothstep(.3,-.3,d-s); }
      float o=abs(mod(a-eye.z+9.42477796,6.2831853)-3.14159265);
      return los*.2*max((1.-smoothstep(cone.x-.1,cone.x+.14,o))*(1.-smoothstep(cone.y-5.,cone.y+1.,d)),1.-smoothstep(cone.z-1.3,cone.z+.9,d));
    }
    void main(){
      vec2 u0=u; if(wave.w>.004){ vec4 g=inv*vec4(vec3(u,texture2D(tDepth,u).r)*2.-1.,1.); float d=(length(g.xz/g.w-wave.xy)-wave.z)/.75; u0+=normalize(u-waveAt+1e-5)*d*exp(-d*d)*wave.w; }      // the air in front of a blast bends light
      vec4 t=texture2D(tDiffuse,u0); vec3 c=vec3(f(t.r),f(t.g),f(t.b)); float rim=0.; vec4 sm=vec4(0.); if(smoky>.5){ sm=texture2D(smokeT,u0); sm=vec4(f(sm.r),f(sm.g),f(sm.b),clamp(f(sm.a),0.,1.)); }      // smoke and fire, drawn at half the size
      if(press>.01){ vec2 e=(u-.5)*vec2(1.15,1.); rim=smoothstep(.2,.62,length(e))*press; vec2 s=(u-.5)*rim*.018; for(int i=1;i<6;i++){ vec3 b=texture2D(tDiffuse,u-s*float(i)).rgb; c+=vec3(f(b.r),f(b.g),f(b.b)); } c/=6.; } c=c*(1.-sm.a)+sm.rgb;          // rounds close by: the edges smear and darken
      float dz=texture2D(tDepth,u).r; vec4 w=inv*vec4(vec3(u,dz)*2.-1.,1.); vec3 P=w.xyz/w.w, D=P-cam; float L=length(D); D/=L;
      float sky=step(.999999,dz)*home.z; c*=1.-(1.-sky)*(1.-smoothstep(600.,1000.,L))*cloud*smoothstep(.42,.62,texture2D(noiseT,P.xz*.0095-wind*time*.006).r);
      float hid=0., given=0.; if(eye.w>.01){ hid=(1.-seen(P))*eye.w; hid*=1.-blaze.w*smoothstep(blaze.z,blaze.z*.45,length(P.xz-blaze.xy)); for(int i=0;i<4;i++) given=max(given,lit[i].w*smoothstep(.75,.35,length(P.xz-lit[i].xy))*smoothstep(.02,.2,P.y)); if(given>0.){ c=mix(c,c*vec3(1.9,.95,.8)+vec3(.10,.012,.006),given*hid); hid*=1.-given; } if(hid>0.){ float g=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,mix(vec3(g),c,.35)*vec3(.43,.46,.52),hid); } }
      vec2 q=P.xz+D.xz/max(-D.y,.2)*-.8;                                              // look the fog up a little above the ground, so it floats
      float n=texture2D(noiseT,q*.017-wind*time*.011).r*.65+texture2D(noiseT,q*.049-wind*time*.026+.3).g*.35;
      float far=smoothstep(0.,17.,max(abs(P.x)-land.x,abs(P.z)-land.y)), a=fogD*fogH*exp(-max(P.y,0.)/fogH)/max(-D.y,.25)*smoothstep(.22,.78,n)*2.+edge*far*(.6+.8*n);
      float veil=0.; if(mist.z>.004) a+=veil=mist.z*smoothstep(mist.w,mist.w-5.,P.y)*(.16+.75*smoothstep(.44,.74,n)+2.6*smoothstep(15.,46.,length(P.xz-mist.xy)))*(.55+.9*n);      // a valley full of mist: you see what is close to you, and every hill above it
      if(home.z>0.){ float s=smoothstep(10.,120.,length(P.xz-home.xy)), m=fogD*.1*L*exp(-max(P.y,0.)/(fogH*2.5))*(.5+n)+edge*s*s*(1.5+n)*(sky>.5?exp(-max(D.y,0.)*9.):1.); a=mix(a*(1.-sky),m,home.z); }
      float k=1.-exp(-a); vec3 glow=vec3(0.);
      for(int i=0;i<lampN;i++){ vec3 r=lamp[i].xyz-cam; float b=dot(r,D), d=sqrt(max(dot(r,r)-b*b,0.)+.05); glow+=lampC[i]*(atan((L-b)/d)+atan(b/d))/d*exp(-d/lamp[i].w); }
      if(beam.w>.01){ vec3 o=beam.xyz-cam; float b=dot(D,beamD.xyz), e=dot(D,o), h=dot(beamD.xyz,o), s=clamp((b*e-h)/max(1.-b*b,.02),0.,beamD.w), tt=min(e+b*s,L+.4), r=length(cam+D*tt-beam.xyz-beamD.xyz*s)/(.05+s*.36); glow+=vec3(.75,.87,1.)*beam.w*exp(-r*r*2.2)/(1.2+s*.75)*smoothstep(beamD.w,beamD.w*.5,s); }
      c=mix(c,mix(fogCol,vec3(.47,.51,.55),veil/(a+.001)*.75)*(1.-.45*hid),k)+glow*(.55+.9*n)*(1.-.35*hid);
      float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,sat),0.); c=.18*pow(c/.18,vec3(con)); c*=mix(lift,gain,smoothstep(0.,.55,l));
      if(heat>.001){                                                               // the thermal sight: cold grey world, warm bodies white, fading with distance
        float hot=smoothstep(3.5,7.,max(t.r,max(t.g,t.b)))*(1.-.75*hid), g=dot(vec3(f(t.r),f(t.g),f(t.b)),vec3(.2126,.7152,.0722)), cold=.035+.2*pow(clamp(g,0.,1.6)/1.6,.7)+.05*n, fade=smoothstep(150.*heatFar,40.*heatFar,L)*(1.-sky);
        float th=mix(cold,mix(.3,1.45,fade),hot); th+=(fract(sin(dot(floor(gl_FragCoord.xy*.5)+fract(time*7.)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*.07; th*=.93+.07*sin(gl_FragCoord.y*1.7+time*40.);
        c=mix(c,vec3(th*.94,th,th*.97),heat);
      }
      vec2 v=(u-.5)*vec2(mix(1.,aspect,.45),1.); c*=1.-vig*smoothstep(.28,.95,length(v)*1.25); c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(.62,.58,.55),rim*.75);
      c*=1.+(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.035;
      // Wounded and dead: done here and not as a sheet over the whole page, which costs a laptop every second frame.
      if(dark.x>.004) c*=pow(1.-dark.x*max(.82*clamp((u.y-.62)/.38,0.,1.),.9*clamp((.48-u.y)/.36,0.,1.)),2.2);
      if(dark.y>.004) c=mix(c,vec3(.034,.003,.002),dark.y*mix(.12,.86,clamp((length(u-.5)*1.4142-.2)/.8,0.,1.)));
      gl_FragColor=vec4(c,1.);
    }`,
};

/** Rain, splashes and floating dust. All of it moves on the graphics card: one draw each, nothing to update but the time. */
export class Weather {
  constructor(scene) {
    U.noiseT.value ||= noiseTexture(); this.at = { value: V() }; this.col = { value: new THREE.Color(1, 1, 1) }; this.dust = { value: 0 }; this.dustCol = { value: new THREE.Color(1, 1, 1) };
    const make = (n, vs, fs, uniforms) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => rand()), 4)); g.instanceCount = n;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { time: U.time, wind: U.wind, rain: U.rain, at: this.at, ...uniforms }, vertexShader: `attribute vec4 seed; uniform float time, rain; uniform vec3 at; uniform vec2 wind; varying vec2 q; varying float a; ${vs}`, fragmentShader: `varying vec2 q; varying float a; ${fs}` })); m.frustumCulled = false; m.renderOrder = 12; scene.add(m); return m;
    };
    this.drops = make(1500, `void main(){ q=position.xy; vec3 v=vec3(wind.x*2.6,-17.-seed.w*5.,wind.y*2.6), box=vec3(38.,15.,38.), p=mod(seed.xyz*box+v*time-at,box)+at-vec3(19.,0.,19.); a=step(seed.w,rain)*(.35+.65*seed.x);
      vec3 ax=normalize(v), side=normalize(cross(ax,cameraPosition-p)); p+=side*position.x*.02+ax*position.y*(.55+seed.w*.5); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    'uniform vec3 col; void main(){ gl_FragColor=vec4(col,a*(1.-abs(q.x)*2.)*smoothstep(.5,.1,abs(q.y))*.3); }', { col: this.col });
    this.splash = make(420, `void main(){ q=position.xy*2.; float t=time*(1.6+seed.w)+seed.z*7., k=floor(t), f=fract(t); vec2 r=fract(seed.xy+k*vec2(.754877,.569840)); vec3 p=vec3(mod(r.x*36.-at.x,36.)+at.x-18.,at.y+.03,mod(r.y*36.-at.z,36.)+at.z-18.); a=step(seed.w,rain)*(1.-f); float s=.05+.2*f; p.xz+=position.xy*s*vec2(1.,1.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    'uniform vec3 col; void main(){ float r=length(q); gl_FragColor=vec4(col,a*smoothstep(1.,.85,r)*smoothstep(.45,.8,r)*.35); }', { col: this.col });
    this.motes = make(420, `uniform float dust; void main(){ q=position.xy*2.; vec3 box=vec3(32.,6.,32.), v=vec3(wind.x*.45,.04,wind.y*.45), p=mod(seed.xyz*box+v*time*(.5+seed.w)+vec3(sin(time*.6+seed.w*40.),sin(time*.43+seed.x*40.),cos(time*.5+seed.y*40.))*.45-at,box)+at-vec3(16.,0.,16.);
      a=dust*(.35+.65*sin(time*(.7+seed.w)+seed.z*40.)*.5+.3)*smoothstep(0.,.6,p.y-at.y)*smoothstep(6.,4.,p.y-at.y); vec4 mv=viewMatrix*vec4(p,1.); mv.xy+=position.xy*(.035+.06*seed.w*seed.w); gl_Position=projectionMatrix*mv; }`,
    'uniform vec3 col; void main(){ gl_FragColor=vec4(col,a*smoothstep(1.,.0,length(q))); }', { col: this.dustCol, dust: this.dust });
  }
  /** Falling snow: soft flakes that tumble with the wind. `span`: metres across, as wide as the camera sees. Made when a map first needs it. */
  flurry() {
    const n = 7000, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => rand()), 4)); g.instanceCount = n; this.span = { value: 60 };
    this.flakes = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { time: U.time, wind: U.wind, snow: U.snow, at: this.at, span: this.span, col: this.flake = { value: new THREE.Color(1, 1, 1) } }, vertexShader: `attribute vec4 seed; uniform float time, snow, span; uniform vec3 at; uniform vec2 wind; varying vec2 q; varying float a;
      void main(){ q=position.xy*2.; float s=span/60.; vec3 v=vec3(wind.x*2.4,-2.2-seed.w*1.9,wind.y*2.4)*(.8+.5*seed.x), box=vec3(60.,20.,60.)*s, p=mod(seed.xyz*box+v*time+vec3(sin(time*(.9+seed.w)+seed.y*40.),0.,cos(time*(.7+seed.x)+seed.z*40.))*.5-at,box)+at-vec3(30.,1.,30.)*s; a=step(seed.w*.97+.02,snow)*smoothstep(20.*s,16.*s,p.y-at.y)*mix(1.,.6,smoothstep(1.3,3.5,s));     // from high up: small and thin, so you see through it to the ground
       
        vec4 mv=viewMatrix*vec4(p,1.); mv.xy+=position.xy*(.07+.1*seed.y*seed.y)*(1.+.7*snow)*pow(s,-.2)*max(1.,-mv.z/75.); gl_Position=projectionMatrix*mv; }`, fragmentShader: 'uniform vec3 col; varying vec2 q; varying float a; void main(){ gl_FragColor=vec4(col,a*smoothstep(1.,.25,length(q))*.85); }' })); this.flakes.frustumCulled = false; this.flakes.renderOrder = 12; return this.flakes;
  }
  update(at) { if (this.flakes) this.flakes.visible = U.snow.value > 0.01; this.at.value.set(at.x, at.y, at.z); this.drops.visible = this.splash.visible = U.rain.value > 0.01; this.motes.visible = this.dust.value > 0.01; }
}
