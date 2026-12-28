import * as THREE from 'three';
import { DUNGEONS } from '../shared/enemies.js';
import { KIND } from '../shared/constants.js';

// Dynamic lighting, on and off with F2. The frame is drawn as usual, then lit: first by the
// sun, moon or room, then by every light in view. Lights come from things the browser already
// knows about (shots, bombs, torches, players), so nothing extra is sent.
export const DAY = 600000;   // one day lasts ten minutes, and everyone sees the same hour
const MORNING = 0.35;        // the clock starts with the server, so begin with daylight
const MAX = 320, STRIDE = 8, FLECKS = 260;

const tmp = new THREE.Color(), known = new Map();
const rgb = (hex) => { let c = known.get(hex); if (!c) { tmp.set(hex).convertLinearToSRGB(); known.set(hex, (c = [tmp.r, tmp.g, tmp.b])); } return c; };
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// lamps() is the light from everything that glows, sunlit() how much sun reaches a spot.
const HEAD = `uniform sampler2D tLight,tShade; uniform vec3 SUN,SUNC,AMB; 
vec3 lamps(vec2 u){ vec3 l=texture2D(tLight,u).rgb; float m=max(l.r,max(l.g,l.b)); return m<.001?vec3(0.):l*(1.-exp(-m))/m; }
// How much sun reaches this spot. The shadow picture holds the sum in r and how much ground was counted in g, so figures never smear into it.
float sunlit(vec4 M){ vec2 k=texture2D(tShade,v).rg; float s=k.g>.02?k.r/k.g:1.; return M.g+M.b>.5?1.:s; }
`;
// Shadows are drawn as the outline of each thing laid along the ground, away from the sun, so what is off screen casts one too.
// They get lighter toward the tip. This then blurs them a little, counting only the ground.
const SHADE = `c=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 u=v+vec2(x,y)*SOFT; vec4 m=mask(u); if(m.r>.1||m.g+m.b>.5) continue; float w=exp(-1.28*float(x*x+y*y)); c+=vec3(src(u).r,1.,0.)*w; } c/=2.42;`;
const CAST = 'uniform vec2 LAY; varying float far; ';
// Shots stay bright whatever the hour, and so do the circles where a bomb will land.
const KEEP = 'if(M.r>.1) c=M.r>.4?o*1.12:o; else if(M.a>.5) c=mix(c,o,.55);';
const LIT = 'li=mix(li,max(li,vec3(.45)),step(.5,M.g)); c=o*li+(o*.95+.05)*l*(1.15-.72*min(1.,lum(li)));';

/** The light everywhere, then the sun or moon, through the day. `room` is for dungeons, which have no sky, `lamp` is what players carry, `reach` and `power` scale the light of attacks. */
export const OPEN_SKY = {
  sky: { night: ['#39456f', '#33406a'], dawn: ['#8a6f8f', '#ffb27a'], day: ['#a9b3c4', '#6d6652'], dusk: ['#7d5f8a', '#ff8f5a'] },
  room: '#c8c2d6', lamp: ['#ffd9a8', 5.5, 0.5], reach: 1.15, power: 1.05,
  body: `vec4 M=mask(v); vec3 o=c,l=lamps(v); vec3 li=AMB+SUNC*sunlit(M); ${LIT}`,
};
const NAMES = ['night', 'night', 'dawn', 'day', 'day', 'dusk', 'night', 'night'], AT = [0, 0.2, 0.27, 0.37, 0.64, 0.745, 0.83, 1];
/** Light at an hour from 0 to 1, where 0 is midnight and 0.5 is noon. */
export function skyAt(style, hour) {
  const h = ((hour % 1) + 1) % 1, i = AT.findIndex((a, k) => h < AT[k + 1]), k = (h - AT[i]) / (AT[i + 1] - AT[i]), a = style.sky[NAMES[i]], b = style.sky[NAMES[i + 1]];
  const night = h < 0.25 || h >= 0.75, turn = (night ? h + 0.25 : h - 0.25) % 1 * 2 * Math.PI, up = Math.max(0, Math.sin(turn));   // the moon rises as the sun sets
  const side = Math.cos(turn);
  // It crosses the middle quickly, because a shadow pointing straight at the camera is hard to read.
  const dir = new THREE.Vector3(Math.sign(side) * Math.sqrt(Math.abs(side)), 0.3 + up * 0.42, -0.5).normalize();
  return { all: mix(rgb(a[0]), rgb(b[0]), k), sun: mix(rgb(a[1]), rgb(b[1]), k).map((x) => x * smooth(0.02, 0.22, up)), dir, dark: 1 - smooth(0.2, 0.32, h) + smooth(0.7, 0.83, h) };
}

/** Everything that glows in a frame, and the shader that lights the picture with it. */
export class Lights {
  constructor(view, filters) {
    this.view = view; this.filters = filters; this.style = null; this.n = 0; this.hour = 0.5; this.built = new Map();
    this.u = { tLight: { value: null }, tShade: { value: null }, LAY: { value: new THREE.Vector2() }, SOFT: { value: new THREE.Vector2() }, CF: { value: new THREE.Vector3() }, EYE: { value: new THREE.Vector3() }, TAN: { value: new THREE.Vector4() }, SUN: { value: new THREE.Vector3(0, 1, 0) }, SUNC: { value: new THREE.Vector3() }, AMB: { value: new THREE.Vector3(1, 1, 1) }, CR: { value: new THREE.Vector3(1, 0, 0) }, CU: { value: new THREE.Vector3(0, 1, 0) }, LR: { value: new THREE.Vector2() } };
    this.shade = [false, true].map((coded) => filters.shader(`${HEAD} uniform vec2 SOFT;`, SHADE, this.u, coded)); this.sun = 0;   // how strongly the sun or moon casts shadows, 0 to 1
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.data = new Float32Array(MAX * STRIDE); this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE); this.buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iAt', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('iCol', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    // Each light only touches the part of the screen it can reach.
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...filters.u, ...this.u }, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false,
      vertexShader: 'attribute vec4 iAt,iCol; uniform mat4 VP; uniform vec3 CR,CU; varying vec4 at,col; void main(){ at=iAt; col=iCol; gl_Position=VP*vec4(iAt.xyz+(CR*position.x+CU*position.y)*iAt.w*1.06,1.); }',
      fragmentShader: `precision highp float; varying vec4 at,col; uniform sampler2D tDepth; uniform vec2 LR; uniform vec3 CR,CU,CF,EYE; uniform vec4 TAN;   // TAN: half width and height of the view at distance 1, then what turns depth into distance
        void main(){ vec2 v=gl_FragCoord.xy/LR,n=(v*2.-1.)*TAN.xy; vec3 w=EYE+(CF+CR*n.x+CU*n.y)*(TAN.z/(TAN.w-texture2D(tDepth,v).r)),d=at.xyz-w; float k=dot(d,d)/(at.w*at.w); if(k>=1.) discard; float f=(1.-k)*(1.-k);
          gl_FragColor=vec4(col.rgb*f,1.); }` });
    this.scene = new THREE.Scene(); const mesh = new THREE.Mesh(g, this.mat); mesh.frustumCulled = false; this.scene.add(mesh);
    this.flecks = []; this.last = new Set();
  }
  set(style) { this.style = style; this.flecks.length = 0; this.last.clear(); if (style && !this.built.has(style)) this.built.set(style, [false, true].map((coded) => this.filters.shader(HEAD, `${style.body} ${KEEP}`, this.u, coded))); this.filters.refresh(); }
  get pass() { return this.built.get(this.style)[this.filters.look ? 0 : 1]; }

  /** Start a frame. `kind` is the kind of place, `t` the shared game clock. */
  begin(kind, t) {
    this.n = 0; this.sun = 0; if (!this.style) return; const out = !DUNGEONS[kind] && kind !== 'castle', u = this.u;
    this.hour = this.fixed ?? (t / DAY + MORNING) % 1; const s = skyAt(this.style, this.hour);
    if (!out) { s.all = mix(rgb(this.style.room), mix([1, 1, 1], rgb(DUNGEONS[kind]?.tint ?? '#ffffff'), 0.5).map((x, i) => x * rgb(this.style.room)[i]), 0.7); s.sun = [0, 0, 0]; s.dark = 1; }
    // A look with light of its own keeps it, and any other look gets gentler nights so it stays readable.
    const look = this.filters.look?.filters; if (look) { const own = look.some(([n]) => n === 'night' || n === 'sun'); s.all = mix(s.all, [1, 1, 1], own ? 1 : 0.6); if (own) { s.sun = [0, 0, 0]; s.dark = 0; } }
    u.AMB.value.set(...s.all); u.SUNC.value.set(...s.sun); u.SUN.value.copy(s.dir); this.dark = s.dark;
    this.sun = smooth(0.03, 0.2, (s.sun[0] + s.sun[1] + s.sun[2]) / 3);
  }
  /** A light at a spot: how far it reaches in tiles, its color and how strong it is. */
  add(x, y, z, reach, color, power) {
    if (this.n >= MAX || power <= 0.01) return; const c = rgb(color), d = this.data, o = this.n++ * STRIDE;
    d[o] = x; d[o + 1] = z; d[o + 2] = y; d[o + 3] = reach; d[o + 4] = c[0] * power; d[o + 5] = c[1] * power; d[o + 6] = c[2] * power; d[o + 7] = 1;
  }
  fleck(x, y, z, vx, vy, vz, life, size, color, fall) { if (this.flecks.length < FLECKS) this.flecks.push({ x, y, z, vx, vy, vz, age: 0, life, size, color, fall }); }

  /** Lights and small particles for every attack in view, plus what stands around. */
  attacks(W, now, dt) {
    const s = this.style; if (!s) return; const t = W.t, v = this.view, near = (x, y) => Math.abs(x - W.x) < 21 && Math.abs(y - W.y) < 21;
    const [lc, lr, lp] = s.lamp, night = this.dark;
    this.add(W.x, W.y, 0.9, lr, lc, lp * night * (0.96 + 0.04 * Math.sin(now / 110)));
    for (const e of W.ents.values()) if (e.id !== W.you && near(e.x, e.y)) {
      if (e.kind === KIND.PLAYER) this.add(e.x, e.y, 0.9, lr * 0.6, lc, lp * night * 0.6);
      else if (e.kind === KIND.PORTAL) this.add(e.x, e.y, 0.8, 3.4, '#c8a0ff', 0.5 + 0.4 * night);
      // The moment something attacks, it is lit by its own shot.
      else if (e.kind === KIND.ENEMY && now - (e.litAt ?? -1e9) < 220) this.add(e.x, e.y, 0.7, (1.6 + e.def.size) * s.reach, e.litBy, s.power * (1 - (now - e.litAt) / 220));
    }
    for (let i = 0; i < v.props.length; i += 3) { const g = GLOW[v.props[i].sprite]; if (g) this.add(v.props[i + 1], v.props[i + 2], 0.7, g[1], g[0], g[2] * (0.35 + 0.65 * night) * (0.93 + 0.07 * Math.sin(now / 130 + i * 7))); }
    // A free beacon shines, most of all at night and in the moment it is freed, and sends sparks up.
    W.map.beacons?.forEach((b, i) => {
      if (!W.on[i] || !near(b.x, b.y)) return; const burst = Math.max(0, 1 - (now - (b.freedAt ?? -1e9)) / 1600), breath = 0.93 + 0.07 * Math.sin(now / 700);
      this.add(b.x, b.y, 1.2, 7.5 + 5 * burst, '#7fe8ff', (0.6 + 0.8 * night + 1.6 * burst) * breath);
      if (Math.random() < dt * (5 + 70 * burst)) { const a = Math.random() * 6.283, r = 0.3 + Math.random() * 0.6; this.fleck(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, 0.2, 0, 0, 0.7 + Math.random() * 0.6 + 2 * burst, 1.7, 0.1, '#bff4ff', 0); }
    });
    for (const b of W.bombs) {
      const k = Math.min(1, (t - b.t) / b.a.life); if (k < 0) continue;
      if (k < 1) this.add(b.x, b.y, 0.4, (b.a.radius * 0.7 + 1) * (0.7 + 0.6 * k), b.a.color, s.power * (0.25 + 0.6 * k * k)); else { const f = 1 - (t - b.t - b.a.life) / 250; this.add(b.x, b.y, 0.6, b.a.radius * 1.9, b.a.color, s.power * 2 * f); }
      if (k >= 1 && !b.landed) { b.landed = true; for (let i = 0; i < 12; i++) { const a = i * 0.524 + Math.random() * 0.4, p = 1.2 + Math.random() * 1.6; this.fleck(b.x + Math.cos(a) * b.a.radius * 0.4, b.y + Math.sin(a) * b.a.radius * 0.4, 0.1, Math.cos(a) * p, Math.sin(a) * p, 1.8 + Math.random() * 1.6, 0.6, 0.12, b.a.color, 7); } }
    }
    const seen = new Set();
    for (const q of W.shots) {
      if (!near(q.px, q.py)) continue; const size = q.size * 1.35;
      if (q.ours) { this.add(q.px, q.py, 0.45, 1.5 * s.reach, q.color, s.power * 0.3); continue; }
      seen.add(q); this.add(q.px, q.py, 0.45, (1.35 + size) * s.reach, q.color, s.power * 0.62);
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

  /** The game's own sprite and wall shapes, laid on the ground away from the sun. */
  makeCasters() {
    const v = this.view, opts = { side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, uniforms: { ...v.uniforms, ...this.u } };
    const tone = 'gl_FragColor=vec4(vec3(min(.3,far*.07)),1.);', lay = 'w=vec3(w.x-LAY.x*up,0.,w.z-LAY.y*up); far=up*length(LAY);';
    // Two shapes for every sprite: its outline (z 0) and the spot it stands on (z 1), which ties the shadow to the thing.
    const from = v.sprites.geometry, g = this.castGeo = new THREE.InstancedBufferGeometry(); for (const k in from.attributes) if (k !== 'position') g.setAttribute(k, from.attributes[k]);
    const quad = (z) => [-0.5, 0, z, 0.5, 0, z, 0.5, 1, z, -0.5, 1, z]; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...quad(0), ...quad(1)]), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    this.spriteCast = new THREE.ShaderMaterial({ ...opts,
      vertexShader: `${CAST} attribute vec3 iPos; attribute float iMode,iTurn,iKind; attribute vec2 iSize; attribute vec4 iUv,iCol,iFoot; uniform vec2 uYaw; varying vec2 uv0,spot; varying vec4 box;
        void main(){ vec2 s=position.xy; uv0=vec2(mix(iUv.x,iUv.z,s.x+.5),mix(iUv.w,iUv.y,s.y)); box=vec4(min(iUv.xy,iUv.zw)+1.,max(iUv.xy,iUv.zw)-1.);
          mat2 lean=mat2(cos(iTurn),sin(iTurn),-sin(iTurn),cos(iTurn)); vec2 foot=lean*vec2((iFoot.y-.5)*iSize.x,iFoot.x*iSize.y),back=vec2(uYaw.y,-uYaw.x);
          // Sprites are tilted toward the camera, so first find the ground that is seen right under the feet.
          vec3 w=iPos+vec3(uYaw.x*foot.x+back.x*foot.y*.8,foot.y*.6,uYaw.y*foot.x+back.y*foot.y*.8),e=w-cameraPosition; w-=e*((w.y-iPos.y)/e.y);
          float wide=iFoot.z*iSize.x,deep=wide*iFoot.w,up=iPos.y; w.xz+=back*deep*.85; spot=vec2(0.);
          if(position.z>.5){ spot=vec2(s.x,s.y-.5)*2.; w.xz+=(uYaw*spot.x*wide+back*spot.y*deep)*1.12; }
          else {   // the outline as the sun sees it: always face on, and narrower where the thing is not as deep as it is wide
            vec2 o=lean*vec2(s.x*iSize.x,s.y*iSize.y)-foot,a=normalize(vec2(-LAY.y,LAY.x)+1e-5); if(dot(a,uYaw)<0.) a=-a; w.xz+=a*o.x*length(vec2(dot(a,uYaw),iFoot.w*dot(a,back))); up+=max(0.,o.y); }
          ${lay} gl_Position=iMode>.5||iKind>1.5?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `precision highp float; varying float far; varying vec2 uv0,spot; varying vec4 box; uniform sampler2D uAtlas; float at(vec2 u){ return u.x<box.x||u.y<box.y||u.x>=box.z||u.y>=box.w?0.:texture2D(uAtlas,u/${v.atlasSize}.).a; }
        void main(){ if(spot!=vec2(0.)){ if(dot(spot,spot)>1.) discard; }
        else if(at(uv0)+at(uv0+vec2(.55,0.))+at(uv0-vec2(.55,0.))+at(uv0+vec2(0.,.55))+at(uv0-vec2(0.,.55))<.5) discard;   // the dark edge counts too
        ${tone} }` });
    this.wallCast = new THREE.ShaderMaterial({ ...opts, vertexShader: `${CAST} attribute vec2 iPos; void main(){ vec3 w=position+vec3(iPos.x,0.,iPos.y); float up=w.y; ${lay} gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: `precision highp float; varying float far; void main(){ ${tone} }` });
  }
  cast(to) {
    const v = this.view, gl = v.gl, d = this.u.SUN.value, flat = Math.hypot(d.x, d.z), k = Math.min(1.9, Math.max(1.15, flat / d.y)) / flat; this.u.LAY.value.set(d.x * k, d.z * k);
    if (!this.spriteCast) this.makeCasters();
    const shape = v.sprites.geometry, sm = v.sprites.material, wm = v.walls.material, bg = gl.getClearColor(this.bg ??= new THREE.Color());
    this.castGeo.instanceCount = v.n; v.sprites.geometry = this.castGeo; v.sprites.material = this.spriteCast; v.walls.material = this.wallCast; v.ground.visible = false; gl.setClearColor(0xffffff, 1);
    gl.setRenderTarget(to); gl.clear(); gl.render(v.scene, v.camera);
    v.sprites.geometry = shape; v.sprites.material = sm; v.walls.material = wm; v.ground.visible = true; gl.setClearColor(bg, 1);
  }

  /** Add up the lights of this frame. Drawn at a quarter size, since light has no fine detail. */
  gather(to, shade, spare) {
    const e = this.view.camera.matrixWorld.elements, u = this.u, gl = this.view.gl; u.CR.value.set(e[0], e[1], e[2]); u.CU.value.set(e[4], e[5], e[6]); u.CF.value.set(-e[8], -e[9], -e[10]); u.EYE.value.set(e[12], e[13], e[14]); u.LR.value.set(to.width, to.height);
    const cam = this.view.camera, tall = Math.tan(cam.fov * Math.PI / 360), k = cam.far / (cam.far - cam.near); u.TAN.value.set(tall * cam.aspect, tall, k * cam.near, k); u.tLight.value = to.texture;
    this.geo.instanceCount = this.n; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true;
    const bg = gl.getClearColor(this.bg ??= new THREE.Color()); gl.setClearColor(0x000000, 0); gl.setRenderTarget(to); gl.clear(); if (this.n) gl.render(this.scene, this.view.camera); gl.setClearColor(bg, 1);
    u.tShade.value = spare.texture; if (this.sun > 0) { this.cast(shade); const r = 1.6 * shade.height / 450 / this.view.zoom * 1.5; u.SOFT.value.set(r / shade.width, r / shade.height); this.filters.pass(this.shade[this.filters.look ? 0 : 1], shade.texture, spare); }
  }
}
// Scenery that gives off light: color, reach, strength.
const GLOW = { torch: ['#ffa648', 4.6, 1], lantern: ['#ffc870', 5, 0.9], candles: ['#ffc070', 3.6, 0.8], vent: ['#ff7038', 3.6, 0.8], crystalTree: ['#9fd8ff', 3, 0.4], pumpkin: ['#ff9a3a', 2.4, 0.45], mushroom: ['#9fe0c0', 2.2, 0.25] };
