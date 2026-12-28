import * as THREE from 'three';
import { DUNGEONS } from '../shared/enemies.js';
import { KIND } from '../shared/constants.js';

// Dynamic lighting, on and off with F2. The frame is drawn as usual, then lit: first by the
// sun, moon or room, then by every light in view. Lights come from things the browser already
// knows about (shots, bombs, torches, players), so nothing extra is sent.
export const DAY = 600000;   // one day lasts ten minutes, and everyone sees the same hour
const MAX = 320, STRIDE = 8, FLECKS = 260;

const tmp = new THREE.Color(), known = new Map();
const rgb = (hex) => { let c = known.get(hex); if (!c) { tmp.set(hex).convertLinearToSRGB(); known.set(hex, (c = [tmp.r, tmp.g, tmp.b])); } return c; };
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// Shared by every style. S0 is the picture before lighting, A the light everywhere, sunlit() how much sun gets here.
const HEAD = `uniform sampler2D tLight; uniform vec3 SUN,SUNC,AMB; uniform float DARK;
vec3 lamps(vec2 u){ vec3 l=texture2D(tLight,u).rgb; float m=max(l.r,max(l.g,l.b)); return m<.001?vec3(0.):l*(1.-exp(-m))/m; }
bool figure(vec2 u){ vec4 m=mask(u); return m.g+m.b>.5; }
float sunlit(vec3 w,float len,float jt){ if(SUNC.r+SUNC.g+SUNC.b<.02||mask(v).r>.1) return 1.; for(int i=0;i<16;i++){ vec3 p=w+vec3(0.,.04,0.)+SUN*(.12+(float(i)+jt)*len/16.); vec4 h=VP*vec4(p,1.); vec3 s=h.xyz/h.w*.5+.5; vec4 m=mask(s.xy); if(m.g+m.b<.5) continue; vec3 o=W(s.xy); float dz=o.z-p.z; if(dz>.02&&dz<.75&&o.y>.12) return figure(v)?1.-.3*(1.-float(i)/22.):float(i)/22.; } return 1.; }
`;
// Shots stay bright whatever the hour, and so do the circles where a bomb will land.
const KEEP = 'vec4 kp=mask(v); vec3 o0=raw(v); if(kp.r>.1) c=kp.r>.4?o0*1.12:o0; else if(kp.a>.5) c=mix(c,o0,.55);';
const LIT = 'li=mix(li,max(li,vec3(.45)),step(.5,mask(v).g)); c=o*li+(o*.95+.05)*l*(1.15-.72*min(1.,lum(li)));';

/** hour: [light everywhere, sun or moon] at night, sunrise, midday and sunset. */
export const STYLES = [
  { key: 'open-sky', name: 'Open Sky', about: 'Natural sun and moon with long soft shadows. Attacks throw a small pool of their own color.',
    sky: { night: ['#39456f', '#33406a'], dawn: ['#8a6f8f', '#ffb27a'], day: ['#a9b3c4', '#6d6652'], dusk: ['#7d5f8a', '#ff8f5a'] }, room: '#a29cb4', lamp: ['#ffd9a8', 5.5, 0.5], reach: 1.15, power: 1.05,
    body: `vec3 w=W(v),o=c,l=lamps(v); vec3 li=AMB+SUNC*sunlit(w,5.,h1(gl_FragCoord.xy)); ${LIT}` },
  { key: 'lantern-dark', name: 'Lantern Dark', about: 'Very dark nights and rooms. You carry a lantern, and attacks light up whatever they pass and make figures cast shadows.', cast: true,
    sky: { night: ['#141a35', '#10162c'], dawn: ['#4e4460', '#d98a5a'], day: ['#8f97a6', '#75694c'], dusk: ['#493a58', '#d8683c'] }, room: '#4c4766', lamp: ['#ffb469', 8.5, 1.5], reach: 1.35, power: 1.5,
    body: `vec3 w=W(v),o=c,l=lamps(v); vec3 li=AMB+SUNC*sunlit(w,5.,h1(gl_FragCoord.xy)); ${LIT} c*=1.-.25*DARK*smoothstep(.45,.8,length(v-.5));` },
  { key: 'pixel-steps', name: 'Pixel Steps', about: 'Light falls in chunky steps on the same pixel grid as the art, with crisp shadows and a dithered edge.',
    sky: { night: ['#3b4580', '#2c3870'], dawn: ['#90709c', '#ffa070'], day: ['#a4aec2', '#706a58'], dusk: ['#7c5590', '#ff7f58'] }, room: '#8e87a8', lamp: ['#ffcf8a', 6.5, 0.75], reach: 1.3, power: 1.15,
    body: `vec3 w=W(v),o=c; vec2 g=(floor(w.xz*9.)+.5)/9.; float by=bayer(floor(w.xz*9.)); vec3 gw=figure(v)?w:vec3(g.x,w.y,g.y); vec3 l=lamps(toScreen(gw)); float m=max(l.r,max(l.g,l.b)),st=floor(m*5.+by*.55+.2)/5.; l=m<.02?vec3(0.):l/m*st;
      float s=1.; if(SUNC.r+SUNC.g+SUNC.b>.02&&!figure(v)&&mask(v).r<.1) for(int i=0;i<14;i++){ vec3 p=gw+vec3(0.,.05,0.)+SUN*(.12+float(i)*.34); vec4 h=VP*vec4(p,1.); vec3 q2=h.xyz/h.w*.5+.5; if(!figure(q2.xy)) continue; vec3 k=W(q2.xy); float dz=k.z-p.z; if(dz>.02&&dz<.75&&k.y>.12){ s=float(i)>8.?step(.5,by):0.; break; } } vec3 li=AMB+SUNC*s; ${LIT}` },
  { key: 'neon-glow', name: 'Neon Glow', about: 'Attack colors turned up, with a bright halo and streaks on the ground as if it were wet. Violet nights.', glow: 5,
    sky: { night: ['#38286e', '#2a2f7a'], dawn: ['#8a5a9c', '#ff8aa0'], day: ['#a7a9cc', '#5f5a62'], dusk: ['#6d3f92', '#ff6a8a'] }, room: '#6a58a0', lamp: ['#c9a8ff', 6, 0.6], reach: 1.45, power: 1.2,
    body: `vec3 w=W(v),o=c,l=sat(lamps(v),1.35); vec3 li=AMB+SUNC*sunlit(w,4.,h1(gl_FragCoord.xy)); ${LIT} if(ground(v)){ vec3 r=vec3(0.); float n=.55+.6*ns(w.xz*2.5+T*.2); for(int i=1;i<=6;i++) r+=sat(lamps(v+vec2((ns(w.xz*5.)-.5)*5.,float(i)*9.)*S/R),1.6)*(1.-float(i)/8.); c+=r*.085*n; } c+=max(sat(lamps(v),1.7)-.25,0.)*.32;` },
  { key: 'warm-haze', name: 'Warm Haze', about: 'Air you can see. Mist catches the sun in slanting beams, and attacks glow through it.',
    sky: { night: ['#46507c', '#38456c'], dawn: ['#a07c90', '#ffb488'], day: ['#aeb2b4', '#6e6244'], dusk: ['#97688a', '#ff9a62'] }, room: '#928ba4', lamp: ['#ffdcb0', 7, 0.55], reach: 1.6, power: 0.62,
    body: `vec3 w=W(v),o=c,l=lamps(v); vec3 li=AMB+SUNC*sunlit(w,5.,h1(gl_FragCoord.xy)); ${LIT} float n=fbm(w.xz*.22+vec2(T*.12,T*.04)); vec2 b=vec2(w.x+w.z*.6,0.)*.55; float beam=smoothstep(.45,.85,ns(vec2(b.x*1.1+T*.05,2.))*.7+ns(vec2(b.x*3.1,8.))*.35); float k=clamp(n*.75-.12,0.,1.)*.42*exp(-w.y*.3); if(lum(o)<.09) k*=.25; c=mix(c,(AMB*1.05+SUNC*.75),k); c+=SUNC*beam*.2; c+=l*(.07+n*.22);` },
  { key: 'edge-light', name: 'Edge Light', about: 'The calmest one. The ground barely changes, and attacks light the edges of whoever they fly past.',
    sky: { night: ['#5a6390', '#2c3860'], dawn: ['#a88a9c', '#e09a78'], day: ['#c4c8cc', '#443f34'], dusk: ['#9a7494', '#e87f5c'] }, room: '#b8b3c4', lamp: ['#ffe2bc', 5, 0.3], reach: 1.7, power: 1.5,
    body: `vec3 w=W(v),o=c,l=lamps(v); vec3 li=AMB+SUNC*sunlit(w,4.,h1(gl_FragCoord.xy)); li=mix(li,max(li,vec3(.45)),step(.5,mask(v).g)); c=o*li; if(figure(v)){ vec2 e=2.2*S/R; vec2 n=vec2(0.); float a=0.; for(int i=0;i<8;i++){ float t=float(i)*PI/4.; vec2 d=vec2(cos(t),sin(t)); if(!figure(v+d*e)){ n+=d; a=1.; } } vec2 e2=9.*S/R; vec2 g=vec2(lum(lamps(v+vec2(e2.x,0.)))-lum(lamps(v-vec2(e2.x,0.))),lum(lamps(v+vec2(0.,e2.y)))-lum(lamps(v-vec2(0.,e2.y)))); float f=a*smoothstep(-.4,.9,dot(normalize(n+1e-4),normalize(g+1e-5))); vec3 sr=SUNC*a*max(0.,dot(normalize(n+1e-4),normalize(vec2(SUN.x,.6)))); c+=l*f*(o*1.6+.42)+o*l*.7+sr*(o+.15)*.6; } else c+=(o*.5+.02)*l*.8;` },
];

const NAMES = ['night', 'night', 'dawn', 'day', 'day', 'dusk', 'night', 'night'], AT = [0, 0.2, 0.27, 0.37, 0.64, 0.745, 0.83, 1];
/** Light at an hour from 0 to 1, where 0 is midnight and 0.5 is noon. */
export function skyAt(style, hour) {
  const h = ((hour % 1) + 1) % 1, i = AT.findIndex((a, k) => h < AT[k + 1]), k = (h - AT[i]) / (AT[i + 1] - AT[i]), a = style.sky[NAMES[i]], b = style.sky[NAMES[i + 1]];
  const night = h < 0.25 || h >= 0.75, turn = (night ? h + 0.25 : h - 0.25) % 1 * 2 * Math.PI, up = Math.max(0, Math.sin(turn));   // the moon rises as the sun sets
  const dir = new THREE.Vector3(Math.cos(turn), 0.3 + up * 0.75, -0.5).normalize();
  return { all: mix(rgb(a[0]), rgb(b[0]), k), sun: mix(rgb(a[1]), rgb(b[1]), k).map((x) => x * smooth(0.02, 0.22, up)), dir, dark: 1 - smooth(0.2, 0.32, h) + smooth(0.7, 0.83, h) };
}

/** Everything that glows in a frame, and the shader that lights the picture with it. */
export class Lights {
  constructor(view, filters) {
    this.view = view; this.filters = filters; this.style = null; this.n = 0; this.hour = 0.5; this.built = new Map();
    this.u = { tLight: { value: null }, SUN: { value: new THREE.Vector3(0, 1, 0) }, SUNC: { value: new THREE.Vector3() }, AMB: { value: new THREE.Vector3(1, 1, 1) }, DARK: { value: 0 }, CR: { value: new THREE.Vector3(1, 0, 0) }, CU: { value: new THREE.Vector3(0, 1, 0) }, LR: { value: new THREE.Vector2() } };
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.data = new Float32Array(MAX * STRIDE); this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE); this.buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iAt', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('iCol', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    // Each light only touches the part of the screen it can reach.
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...filters.u, ...this.u }, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false,
      vertexShader: 'attribute vec4 iAt,iCol; uniform mat4 VP; uniform vec3 CR,CU; varying vec4 at,col; void main(){ at=iAt; col=iCol; gl_Position=VP*vec4(iAt.xyz+(CR*position.x+CU*position.y)*iAt.w*1.06,1.); }',
      fragmentShader: `precision highp float; varying vec4 at,col; uniform sampler2D tDepth,tMask; uniform mat4 VP,IVP; uniform vec2 LR;
        vec3 W(vec2 u){ vec4 h=IVP*vec4(vec3(u,texture2D(tDepth,u).r)*2.-1.,1.); return h.xyz/h.w; }
        void main(){ vec2 v=gl_FragCoord.xy/LR; vec3 w=W(v),d=at.xyz-w; float k=dot(d,d)/(at.w*at.w); if(k>=1.) discard; float f=(1.-k)*(1.-k); vec4 me=texture2D(tMask,v);
          if(col.a>.5&&me.g<.5){ float s=1.; for(int i=1;i<9;i++){ vec3 p=w+vec3(0.,.05,0.)+d*float(i)/10.; vec4 h=VP*vec4(p,1.); vec2 q=h.xy/h.w*.5+.5; vec4 m=texture2D(tMask,q); if(m.g+m.b<.5) continue; vec3 o=W(q); float dz=o.z-p.z; if(dz>-.12&&dz<.5&&o.y>.1&&distance(o.xz,at.xz)>.55) { s=.18; break; } } f*=s; }
          gl_FragColor=vec4(col.rgb*f,1.); }` });
    this.scene = new THREE.Scene(); const mesh = new THREE.Mesh(g, this.mat); mesh.frustumCulled = false; this.scene.add(mesh);
    this.flecks = []; this.last = new Set();
  }
  set(style) { this.style = style; this.flecks.length = 0; this.last.clear(); if (style && !this.built.has(style)) this.built.set(style, this.filters.shader(HEAD, `${style.body} ${KEEP}`, this.u)); this.filters.refresh(); }
  get pass() { return this.built.get(this.style); }

  /** Start a frame. `kind` is the kind of place, `t` the shared game clock. */
  begin(kind, t) {
    this.n = 0; if (!this.style) return; const out = !DUNGEONS[kind] && kind !== 'castle', u = this.u;
    this.hour = this.fixed ?? t / DAY % 1; const s = skyAt(this.style, this.hour);
    if (!out) { s.all = mix(rgb(this.style.room), mix([1, 1, 1], rgb(DUNGEONS[kind]?.tint ?? '#ffffff'), 0.5).map((x, i) => x * rgb(this.style.room)[i]), 0.7); s.sun = [0, 0, 0]; s.dark = 1; }
    u.AMB.value.set(...s.all); u.SUNC.value.set(...s.sun); u.SUN.value.copy(s.dir); u.DARK.value = this.dark = s.dark;
  }
  /** A light at a spot: how far it reaches in tiles, its color and how strong it is. */
  add(x, y, z, reach, color, power, cast = false) {
    if (this.n >= MAX || power <= 0.01) return; const c = rgb(color), d = this.data, o = this.n++ * STRIDE;
    d[o] = x; d[o + 1] = z; d[o + 2] = y; d[o + 3] = reach; d[o + 4] = c[0] * power; d[o + 5] = c[1] * power; d[o + 6] = c[2] * power; d[o + 7] = cast && this.style.cast ? 1 : 0;
  }
  fleck(x, y, z, vx, vy, vz, life, size, color, fall) { if (this.flecks.length < FLECKS) this.flecks.push({ x, y, z, vx, vy, vz, age: 0, life, size, color, fall }); }

  /** Lights and small particles for every attack in view, plus what stands around. */
  attacks(W, now, dt) {
    const s = this.style; if (!s) return; const t = W.t, v = this.view, near = (x, y) => Math.abs(x - W.x) < 21 && Math.abs(y - W.y) < 21;
    const [lc, lr, lp] = s.lamp, night = this.dark; let casts = 14;
    this.add(W.x, W.y, 0.9, lr, lc, lp * night * (0.96 + 0.04 * Math.sin(now / 110)));
    for (const e of W.ents.values()) if (e.id !== W.you && near(e.x, e.y)) {
      if (e.kind === KIND.PLAYER) this.add(e.x, e.y, 0.9, lr * 0.6, lc, lp * night * 0.6);
      else if (e.kind === KIND.PORTAL) this.add(e.x, e.y, 0.8, 3.4, '#c8a0ff', 0.5 + 0.4 * night);
      // The moment something attacks, it is lit by its own shot.
      else if (e.kind === KIND.ENEMY && now - (e.litAt ?? -1e9) < 220) this.add(e.x, e.y, 0.7, (1.6 + e.def.size) * s.reach, e.litBy, s.power * (1 - (now - e.litAt) / 220));
    }
    for (let i = 0; i < v.props.length; i += 3) { const g = GLOW[v.props[i].sprite]; if (g) this.add(v.props[i + 1], v.props[i + 2], 0.7, g[1], g[0], g[2] * (0.35 + 0.65 * night) * (0.93 + 0.07 * Math.sin(now / 130 + i * 7))); }
    for (const b of W.bombs) {
      const k = Math.min(1, (t - b.t) / b.a.life); if (k < 0) continue;
      if (k < 1) this.add(b.x, b.y, 0.4, (b.a.radius * 0.7 + 1) * (0.7 + 0.6 * k), b.a.color, s.power * (0.25 + 0.6 * k * k)); else { const f = 1 - (t - b.t - b.a.life) / 250; this.add(b.x, b.y, 0.6, b.a.radius * 1.9, b.a.color, s.power * 2 * f, true); }
      if (k >= 1 && !b.landed) { b.landed = true; for (let i = 0; i < 12; i++) { const a = i * 0.524 + Math.random() * 0.4, p = 1.2 + Math.random() * 1.6; this.fleck(b.x + Math.cos(a) * b.a.radius * 0.4, b.y + Math.sin(a) * b.a.radius * 0.4, 0.1, Math.cos(a) * p, Math.sin(a) * p, 1.8 + Math.random() * 1.6, 0.6, 0.12, b.a.color, 7); } }
    }
    const seen = new Set();
    for (const q of W.shots) {
      if (!near(q.px, q.py)) continue; const size = q.size * 1.35;
      if (q.ours) { this.add(q.px, q.py, 0.45, 1.5 * s.reach, q.color, s.power * 0.3); continue; }
      seen.add(q); this.add(q.px, q.py, 0.45, (1.35 + size) * s.reach, q.color, s.power * 0.62, casts-- > 0);
      if (!this.last.has(q)) {   // 1: a glint where it is fired
        let who = null, best = 2.6; for (const e of W.ents.values()) if (e.kind === KIND.ENEMY) { const d = Math.hypot(e.x - q.x, e.y - q.y); if (d < best) { best = d; who = e; } } if (who) { who.litAt = now; who.litBy = q.color; }
        for (let i = 0; i < 2; i++) { const a = q.g + (Math.random() - 0.5) * 1.1, p = 1.4 + Math.random() * 1.4; this.fleck(q.px, q.py, 0.5, Math.cos(a) * p, Math.sin(a) * p, 0.5, 0.28, 0.13, q.color, 0); }
      } else if (Math.random() < dt * 6) this.fleck(q.px + (Math.random() - 0.5) * 0.2, q.py + (Math.random() - 0.5) * 0.2, 0.42, q.c * q.speed * 0.12, q.s * q.speed * 0.12, 0.25, 0.42, 0.055 + size * 0.09, q.color, 0);   // 2: a thin trail behind it
    }
    // 3: a few bits thrown up where it ends
    for (const q of this.last) if (!seen.has(q) && near(q.px, q.py)) for (let i = 0; i < 4; i++) { const a = q.g + Math.PI + (Math.random() - 0.5) * 2.4, p = 0.6 + Math.random() * 1.3; this.fleck(q.px, q.py, 0.4, Math.cos(a) * p, Math.sin(a) * p, 1.2 + Math.random(), 0.4, 0.1, q.color, 6.5); }
    this.last = seen;
    let n = 0;
    for (const f of this.flecks) { f.age += dt; if (f.age >= f.life) continue; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.vz -= f.fall * dt; if (f.z < 0.05) { f.z = 0.05; f.vz *= -0.35; f.vx *= 0.6; f.vy *= 0.6; } const k = 1 - f.age / f.life; v.fleck(f.x, f.y, f.z, f.size * (0.5 + 0.5 * k), f.color, 0.75 * k); this.flecks[n++] = f; }
    this.flecks.length = n;
  }

  /** Add up the lights of this frame. Drawn at half size, since light has no fine detail. */
  gather(to) {
    const e = this.view.camera.matrixWorld.elements, u = this.u, gl = this.view.gl; u.CR.value.set(e[0], e[1], e[2]); u.CU.value.set(e[4], e[5], e[6]); u.LR.value.set(to.width, to.height); u.tLight.value = to.texture;
    this.geo.instanceCount = this.n; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true;
    const bg = gl.getClearColor(this.bg ??= new THREE.Color()); gl.setClearColor(0x000000, 0); gl.setRenderTarget(to); gl.clear(); if (this.n) gl.render(this.scene, this.view.camera); gl.setClearColor(bg, 1);
  }
}
// Scenery that gives off light: color, reach, strength.
const GLOW = { torch: ['#ffa648', 4.6, 1], lantern: ['#ffc870', 5, 0.9], candles: ['#ffc070', 3.6, 0.8], vent: ['#ff7038', 3.6, 0.8], crystalTree: ['#9fd8ff', 3, 0.4], pumpkin: ['#ff9a3a', 2.4, 0.45], mushroom: ['#9fe0c0', 2.2, 0.25] };
