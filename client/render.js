import * as THREE from 'three';
import { TILES, PROPS, isWall, tileAt } from '../shared/tiles.js';
import { VIEW_R } from '../shared/constants.js';
import { atlas, buildAtlas, FEET, FRAMES, ATLAS } from './sprites.js';
import { Filters } from './filters.js';
import { Lights } from './light.js';

// The look: pixel-art figures standing in a small 3D world, each edged with a dark shade
// of its own color. Everything that moves is drawn in one instanced call, so hundreds of
// figures cost about as much as one.
const MAX = 6000, STRIDE = 16, VIEW = VIEW_R + 2;
// What each sprite is, so a look can treat them differently (see filters.js).
export const IS = { SCENERY: 0, FIGURE: 1, ENEMY_SHOT: 2, OUR_SHOT: 3, SHADOW: 4, MARK: 5, DANGER: 6, FLECK: 7 };
const MAX_WALLS = 3200, PALETTE = 128;
const tmp = new THREE.Color();
const colors = new Map();
const rgb = (hex) => { let c = colors.get(hex); if (!c) { tmp.set(hex); tmp.convertLinearToSRGB(); colors.set(hex, (c = [tmp.r, tmp.g, tmp.b])); } return c; };

const NOISE = `
float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }`;
const FADE = `float fade(vec2 p,vec2 c){ return 1.-smoothstep(${(VIEW_R - 2.5).toFixed(1)},${(VIEW_R + 0.3).toFixed(1)},distance(p,c)); }`;
const NIGHT = 'vec3(.075,.07,.115)';

export class Renderer {
  constructor(canvas, overlay) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;   // the shaders work in screen colors directly
    this.gl.setClearColor(new THREE.Color(0.075, 0.07, 0.115), 1);
    this.overlay = overlay; this.g = overlay.getContext('2d');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(29, 1, 1, 160);
    this.yaw = 0; this.zoom = this.zoomTo = 1.5; this.focus = new THREE.Vector3(); this.shake = 0;
    this.uniforms = { uTime: { value: 0 }, uFocus: { value: new THREE.Vector2() }, uYaw: { value: new THREE.Vector2(1, 0) } };
    buildAtlas(); this.atlasSize = ATLAS;
    const tex = new THREE.CanvasTexture(atlas); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.flipY = false; tex.colorSpace = THREE.NoColorSpace;
    this.uniforms.uAtlas = { value: tex };
    this.makeGround(); this.makeWalls(); this.makeSprites();
    this.filters = new Filters(this); this.lights = new Lights(this, this.filters);
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 1.5);
    this.w = w; this.h = h; this.ratio = r;
    this.gl.setPixelRatio(r); this.gl.setSize(w, h, false);
    this.overlay.width = w * r; this.overlay.height = h * r;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.filters?.resize();
  }

  makeGround() {
    const look = new Uint8Array(PALETTE * 4);
    TILES.forEach((t, i) => { const c = rgb(t.color); look.set([c[0] * 255, c[1] * 255, c[2] * 255, t.water ? 255 : t.wall ? 100 : 0], i * 4); });
    const pal = new THREE.DataTexture(look, PALETTE, 1); pal.needsUpdate = true;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(VIEW * 2, VIEW * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, uTiles: { value: null }, uSize: { value: new THREE.Vector2() }, uPal: { value: pal } },
      vertexShader: 'varying vec2 p; void main(){ vec4 w=modelMatrix*vec4(position,1.); p=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `precision highp float; varying vec2 p; uniform sampler2D uTiles,uPal; uniform vec2 uSize,uFocus; uniform float uTime; ${NOISE} ${FADE}
        vec4 look(vec2 q){ q=clamp(floor(q),vec2(0.),uSize-1.); float id=texture2D(uTiles,(q+.5)/uSize).r*255.; return texture2D(uPal,vec2((id+.5)/${PALETTE}.,.5)); }
        void main(){
          float near=fade(p,uFocus); if(near<=0.){ gl_FragColor=vec4(${NIGHT},0.); return; }
          vec2 wob=vec2(n2(p*2.3),n2(p*2.3+40.))-.5;
          vec4 a=look(p+wob*.7);
          vec3 c=a.rgb;
          if(a.a>.9){ float w=n2(p*1.4+uTime*.35)+n2(p*2.1-uTime*.28); c*=.9+.1*floor(w*2.)/1.5; }
          else { c*=.95+.05*floor(n2(p*.8)*3.); c*=.97+.06*step(.8,h2(floor(p*4.))); }
          float edge=distance(a.rgb,look(p+wob*.7+vec2(0.,.16)).rgb); c*=1.-.16*step(.04,edge);
          gl_FragColor=vec4(mix(${NIGHT},c,near),0.); }`,   // alpha says what a pixel is (see filters.js); the canvas itself is opaque
    }));
    this.ground.frustumCulled = false; this.scene.add(this.ground);
  }
  makeWalls() {
    const box = new THREE.BoxGeometry(1, 1.15, 1).translate(0.5, 0.575, 0.5), g = new THREE.InstancedBufferGeometry();
    g.index = box.index; g.setAttribute('position', box.attributes.position); g.setAttribute('normal', box.attributes.normal);
    this.wallPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX_WALLS * 2), 2); this.wallCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX_WALLS * 3), 3);
    g.setAttribute('iPos', this.wallPos); g.setAttribute('iCol', this.wallCol); g.instanceCount = 0;
    this.walls = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms,
      vertexShader: `attribute vec2 iPos; attribute vec3 iCol; varying vec3 c; varying vec2 p; varying float top; void main(){ vec3 w=position+vec3(iPos.x,0.,iPos.y); p=w.xz; top=normal.y;
        c=iCol*(normal.y>.5?1.45:.78+.18*normal.z+.08*normal.x); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `precision highp float; varying vec3 c; varying vec2 p; varying float top; uniform vec2 uFocus; ${NOISE} ${FADE} void main(){ vec3 k=c*(top>.5?.94+.1*step(.6,n2(p*3.)):1.); gl_FragColor=vec4(mix(${NIGHT},k,fade(p,uFocus)),1.); }` }));
    this.walls.frustumCulled = false; this.scene.add(this.walls);
  }
  makeSprites() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.data = new Float32Array(MAX * STRIDE);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE); this.buf.setUsage(THREE.DynamicDrawUsage);
    const at = (name, n, o) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buf, n, o));
    at('iPos', 3, 0); at('iMode', 1, 3);          // mode 0 stands up, 1 lies flat and turns by iTurn
    at('iSize', 2, 4); at('iTurn', 1, 6); at('iFlash', 1, 7);
    this.kinds = new THREE.InstancedBufferAttribute(new Uint8Array(MAX), 1); this.kinds.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iKind', this.kinds); this.kind = IS.FIGURE;
    this.feet = new THREE.InstancedBufferAttribute(new Uint8Array(MAX * 4), 4, true); this.feet.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iFoot', this.feet);   // where it stands, for shadows
    at('iUv', 4, 8); at('iCol', 4, 12);           // alpha below 0 means no outline
    this.sprites = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, side: THREE.DoubleSide, transparent: true,
      vertexShader: `attribute vec3 iPos; attribute float iMode,iTurn,iFlash; attribute vec2 iSize; attribute vec4 iUv,iCol; uniform vec2 uYaw; varying vec2 uv0; varying vec4 col,box; varying float flash; varying vec2 p;
        void main(){ vec2 s=position.xy; uv0=vec2(mix(iUv.x,iUv.z,s.x+.5),mix(iUv.w,iUv.y,s.y)); box=vec4(min(iUv.xy,iUv.zw)+1.,max(iUv.xy,iUv.zw)-1.); col=iCol; flash=iFlash; vec3 w=iPos,side=vec3(0.); float up=0.;
          if(iMode<.5){ vec2 o=vec2(s.x*iSize.x,s.y*iSize.y); o=mat2(cos(iTurn),sin(iTurn),-sin(iTurn),cos(iTurn))*o; side=vec3(uYaw.x*o.x,0.,uYaw.y*o.x); up=o.y; w+=side+up*vec3(uYaw.y*.8,.6,-uYaw.x*.8); }
          else { vec2 o=vec2(s.x*iSize.x,(.5-s.y)*iSize.y); w.xz+=vec2(o.x*cos(iTurn)-o.y*sin(iTurn),o.x*sin(iTurn)+o.y*cos(iTurn)); }
          p=iPos.xz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
          // Tilted toward the camera so the art keeps its shape, but sorted as if upright.
          if(iMode<.5){ vec4 d=projectionMatrix*viewMatrix*vec4(iPos+side+vec3(0.,up,0.),1.); gl_Position.z=(d.z/d.w-fract(iPos.x*.618)*2e-5)*gl_Position.w; } }`,
      fragmentShader: `precision highp float; varying vec2 uv0,p; varying vec4 col,box; varying float flash; uniform sampler2D uAtlas; uniform vec2 uFocus; ${FADE}
        vec4 get(vec2 u){ return u.x<box.x||u.y<box.y||u.x>=box.z||u.y>=box.w?vec4(0.):texture2D(uAtlas,u/${ATLAS}.); }
        void main(){ vec4 t=get(uv0); vec3 c=t.rgb*col.rgb; float a=abs(col.a);
          if(t.a<.5){ if(col.a<0.) discard; float e=.55; vec4 q=get(uv0+vec2(e,0.))+get(uv0-vec2(e,0.))+get(uv0+vec2(0.,e))+get(uv0-vec2(0.,e)); if(q.a<.5) discard; c=q.rgb/q.a*col.rgb*.26; }
          c=mix(c,vec3(1.,.95,.9),flash); gl_FragColor=vec4(mix(${NIGHT},c,fade(p,uFocus)),a); }` }));
    this.sprites.frustumCulled = false; this.sprites.renderOrder = 2; this.scene.add(this.sprites);
    this.n = 0;
  }

  setMap(map) {
    this.map = map; this.cell = null;
    this.ground.material.uniforms.uTiles.value?.dispose();
    const t = new THREE.DataTexture(map.tiles, map.w, map.h, THREE.RedFormat); t.unpackAlignment = 1; t.needsUpdate = true;
    this.ground.material.uniforms.uTiles.value = t; this.ground.material.uniforms.uSize.value.set(map.w, map.h);
  }
  // Collect walls and scenery around the player; only redone when they step onto a new tile.
  gather(x, y) {
    const m = this.map, cx = Math.floor(x), cy = Math.floor(y), key = cy * 4096 + cx;
    if (key === this.cell) return; this.cell = key; this.props = []; let n = 0;
    for (let j = Math.max(0, cy - VIEW); j <= Math.min(m.h - 1, cy + VIEW); j++) for (let i = Math.max(0, cx - VIEW); i <= Math.min(m.w - 1, cx + VIEW); i++) {
      if ((i - cx) ** 2 + (j - cy) ** 2 > VIEW * VIEW) continue;
      const pr = m.props[j * m.w + i]; if (pr) this.props.push(PROPS[pr], i + 0.5, j + 0.5);
      if (isWall(m, i, j) && n < MAX_WALLS) { this.wallPos.setXY(n, i, j); this.wallCol.setXYZ(n++, ...rgb(TILES[tileAt(m, i, j)].color)); }
    }
    this.walls.geometry.instanceCount = n; this.wallPos.needsUpdate = this.wallCol.needsUpdate = true;
  }

  begin(x, y, time, dt) {
    this.n = 0; this.shake = Math.max(0, this.shake - dt * 3); this.zoom += (this.zoomTo - this.zoom) * Math.min(1, dt * 12);
    const jig = this.shake * 0.25; this.focus.set(x + (Math.random() - 0.5) * jig, 0, y + (Math.random() - 0.5) * jig);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), up = 27 * this.zoom, back = 17 * this.zoom;
    this.uniforms.uYaw.value.set(c, s); this.uniforms.uFocus.value.set(x, y); this.uniforms.uTime.value = time;
    this.ground.position.set(Math.round(x), 0, Math.round(y));
    this.camera.position.set(this.focus.x - s * back, up, this.focus.z + c * back); this.camera.lookAt(this.focus.x, 0.2, this.focus.z);
    this.camera.updateMatrixWorld();
    this.gather(x, y);
    this.kind = IS.SCENERY;
    for (let i = 0; i < this.props.length; i += 3) {
      const p = this.props[i], px = this.props[i + 1], py = this.props[i + 2];
      if (p.solid) this.shadow(px, py, p.size);
      this.stand(p.sprite, px, py, p.size);
    }
    this.kind = IS.FIGURE;
  }
  push(name, x, y, z, mode, w, h, turn, flash, col, alpha, flip, kind = this.kind) {
    if (this.n >= MAX) return;
    this.kinds.array[this.n] = kind; const ft = FEET[name], fa = this.feet.array, k = this.n * 4; fa[k] = ft[0]; fa[k + 1] = flip ? 255 - ft[1] : ft[1]; fa[k + 2] = ft[2]; fa[k + 3] = ft[3];
    const f = FRAMES[name], d = this.data, o = this.n++ * STRIDE;
    d[o] = x; d[o + 1] = z; d[o + 2] = y; d[o + 3] = mode; d[o + 4] = w * (f[2] + 2) / f[2]; d[o + 5] = h * (f[3] + 2) / f[3]; d[o + 6] = turn; d[o + 7] = flash;
    d[o + 8] = flip ? f[0] + f[2] + 1 : f[0] - 1; d[o + 9] = f[1] - 1; d[o + 10] = flip ? f[0] - 1 : f[0] + f[2] + 1; d[o + 11] = f[1] + f[3] + 1;
    d[o + 12] = col[0]; d[o + 13] = col[1]; d[o + 14] = col[2]; d[o + 15] = alpha;
  }
  /** A standing sprite. size is its height in tiles. */
  stand(name, x, y, size, { flip = false, lean = 0, hop = 0, flash = 0, tint = '#ffffff', alpha = 1 } = {}) {
    const f = FRAMES[name], h = size * 1.15; this.push(name, x, y, hop, 0, h * f[2] / f[3], h, lean, flash, rgb(tint), alpha, flip);
  }
  /** The plain oval under things. It gives way to the shadow the sun or moon casts, so nothing has two. */
  shadow(x, y, size) { const a = 0.28 * (1 - (this.filters.casts ? 1 : this.lights.sun)); if (a > 0.01) this.push('shadow', x, y, 0.03, 1, size, size * 0.6, 0, 0, BLACK, -a, false, IS.SHADOW); }
  /** A beacon, grey until its guardian falls. A free one stands in a slowly breathing pool of light, with the lighting on or off. */
  beacon(x, y, on, now) {
    this.shadow(x, y, 1.6);
    if (on) { const k = 1 + 0.05 * Math.sin(now / 700); for (const [r, a] of [[2.3, 0.1], [1.6, 0.13], [0.95, 0.2]]) this.disc(x, y - 0.1, r * k, BEACON, a); }
    this.stand('beacon', x, y, 2.2, { tint: on ? '#ffffff' : '#70707f', flash: on ? 0.16 + 0.12 * Math.sin(now / 700) : 0 });
  }
  shot(name, x, y, size, turn, color, ours) { this.push(name, x, y, 0.45, 1, size, size, turn, 0, rgb(color), 1, false, ours ? IS.OUR_SHOT : IS.ENEMY_SHOT); }
  spark(x, y, z, size, color, alpha) { this.push('dot', x, y, z, 0, size, size, 0, 0, rgb(color), -alpha, false, IS.MARK); }
  /** A tiny bright particle, which stays bright in the dark. */
  fleck(x, y, z, size, color, alpha) { this.push('dot', x, y, z, 0, size, size, 0, 0, rgb(color), -alpha, false, IS.FLECK); }
  /** Filled warning circle or ring of dots on the ground. */
  disc(x, y, r, color, alpha, danger) { this.push('shadow', x, y, 0.05, 1, r * 2, r * 2, 0, 0, rgb(color), -alpha, false, danger ? IS.DANGER : IS.MARK); }

  end() {
    this.sprites.geometry.instanceCount = this.n;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true;
    this.kinds.clearUpdateRanges(); this.kinds.addUpdateRange(0, this.n); this.kinds.needsUpdate = true;
    this.feet.clearUpdateRanges(); this.feet.addUpdateRange(0, this.n * 4); this.feet.needsUpdate = true;
    if (this.filters.on) this.filters.render(); else this.gl.render(this.scene, this.camera);
  }
  /** World position to screen pixels. */
  project(x, y, z = 0) { V.set(x, z, y).project(this.camera); return [(V.x + 1) / 2 * this.w, (1 - V.y) / 2 * this.h]; }
  /** Screen pixels to the ground. */
  pick(sx, sy) {
    V.set(sx / this.w * 2 - 1, 1 - sy / this.h * 2, 0.5).unproject(this.camera).sub(this.camera.position);
    const k = -this.camera.position.y / V.y; return [this.camera.position.x + V.x * k, this.camera.position.z + V.z * k];
  }
}
export const BEACON = '#7fe8ff';
const V = new THREE.Vector3(), BLACK = [0, 0, 0];
