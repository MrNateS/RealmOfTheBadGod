import * as THREE from 'three';

// Picture filters. The game draws its normal frame, then a look runs that frame through a
// chain of small screen filters. No sprite, tile or map changes, and nothing is downloaded.
//
// Besides the picture, filters can read
//   mask(v)  what each pixel is: .r shots (1 enemy, .5 ours), .g figures, .b scenery and walls, .a circles where a bomb will land
//   W(v)     where in the game world it is, so patterns can stick to the ground instead of the screen
//   soft(v)  a blurred copy of the picture so far
//   glow(v)  light given off by shots and torches
const f = (n) => { const s = String(+n); return /[.e]/.test(s) ? s : `${s}.`; };
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return `vec3(${[n >> 16, n >> 8 & 255, n & 255].map((x) => f(+(x / 255).toFixed(4))).join(',')})`; };
const list = (name, hexes) => `vec3 ${name}[${hexes.length}]=vec3[${hexes.length}](${hexes.map(rgb).join(',')});`;

const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
// S is the size of one pixel on a 900-pixel-high screen, so patterns look the same on any screen.
const HEAD = `precision highp float; precision highp int; varying vec2 v;
uniform sampler2D tSrc,tRaw,tMask,tDepth,tSoft,tGlow; uniform vec2 R,F; uniform float S,T; uniform mat4 VP,IVP; uniform float K;
#define PI 3.14159265
vec3 src(vec2 u){ return texture2D(tSrc,u).rgb; }
vec3 raw(vec2 u){ return texture2D(tRaw,u).rgb; }
vec4 mask(vec2 u){ return texture2D(tMask,u); }
vec3 soft(vec2 u){ return texture2D(tSoft,u).rgb; }
vec3 glow(vec2 u){ return texture2D(tGlow,u).rgb; }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec2 h2(vec2 p){ return vec2(h1(p),h1(p+71.7)); }
float ns(vec2 p){ vec2 i=floor(p),k=fract(p); k=k*k*(3.-2.*k); return mix(mix(h1(i),h1(i+vec2(1,0)),k.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),k.x),k.y); }
float fbm(vec2 p){ return ns(p)*.5+ns(p*2.03+7.)*.25+ns(p*4.1+3.)*.125+ns(p*8.3)*.0625; }
vec3 W(vec2 u){ vec4 h=IVP*vec4(vec3(u,texture2D(tDepth,u).r)*2.-1.,1.); return h.xyz/h.w; }
vec2 toScreen(vec3 w){ vec4 h=VP*vec4(w,1.); return h.xy/h.w*.5+.5; }
bool ground(vec2 u){ vec4 m=mask(u); return m.r+m.g+m.b<.1; }
mat2 rot(float a){ return mat2(cos(a),sin(a),-sin(a),cos(a)); }
vec3 sat(vec3 c,float s){ return mix(vec3(lum(c)),c,s); }
vec3 hsv(vec3 c){ return c.z*mix(vec3(1.),clamp(abs(fract(c.x+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.),c.y); }
vec3 vivid(vec3 c){ float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)); return hi<.02?vec3(0.):mix(vec3(1.),(c-lo)/max(hi-lo,.02),smoothstep(.02,.16,hi-lo)); }
float bayer(vec2 p){ ivec2 i=ivec2(mod(p,8.)); int x=i.x^i.y,y=i.y; return float(((x&1)<<5)|((y&1)<<4)|((x&2)<<2)|((y&2)<<1)|((x&4)>>1)|((y&4)>>2))/64.+.0078; }
float cover(vec2 u){ vec4 m=mask(u); return max(m.r,m.g); }
// Outlines: 'rim' runs around objects, 'ink' adds the lines inside them.
float rim(vec2 u,float w){ vec2 e=w*S/R; vec4 a=mask(u); float d=0.; for(int i=0;i<8;i++){ float t=float(i)*PI/4.; vec4 b=mask(u+vec2(cos(t),sin(t))*e); d=max(d,max(abs(a.g-b.g),max(abs(a.b-b.b),step(.2,abs(a.r-b.r))))); } return d; }
float tone(vec2 u){ vec3 c=raw(u); return dot(c,vec3(.5,.9,.3)); }
float ink(vec2 u,float w){ vec2 e=w*.6*S/R; float a=tone(u+vec2(-e.x,-e.y)),b=tone(u+vec2(e.x,-e.y)),c=tone(u+vec2(-e.x,e.y)),d=tone(u+vec2(e.x,e.y)); return max(rim(u,w*.75)*.9,smoothstep(.2,.5,length(vec2(a+c-b-d,a+b-c-d))*.75)); }
// Cells that get finer where there is something to recognise.
float fine(vec2 q,float s){ vec2 o=floor(q/s)*s; float m=0.; for(int i=0;i<5;i++){ vec2 k=i==4?vec2(.5):vec2(i&1,i>>1)*.8+.1; vec4 x=mask((o+k*s)*S/R); m=max(m,max(x.g,x.b)); } return m>.1?s*.5:s; }
`;

/** Each filter gets its settings and returns shader code that changes the color c at screen position v. q is v in pixels. */
export const FILTERS = {
  // --- color
  grade: ({ exp = 1, sat = 1, con = 1, bri = 0, gain = '#ffffff', lift = '#000000' }) => `c=sat(c*${f(exp)},${f(sat)}); c=(c-.5)*${f(con)}+.5+${f(bri)}; c=c*${rgb(gain)}+${rgb(lift)}*(1.-c);`,
  tones: ({ stops, amt = 1, from = 'c' }) => `${list('P', stops)} float t=clamp(lum(${from}),0.,.999)*${f(stops.length - 1)}; int i=int(t); c=mix(c,mix(P[i],P[i+1],smoothstep(0.,1.,t-float(i))),${f(amt)});`,
  palette: ({ colors, dither = 0, size = 1, con = 1, warp = 0 }) => `${list('P', colors)} vec2 k=floor(q/${f(size)}); vec3 a=src((k+.5)*${f(size)}*S/R); a=(a-.5)*${f(con)}+.5+(bayer(k)-.5)*${f(dither)}+(ns(q*.06)-.5)*${f(warp)};
    float best=9.; for(int i=0;i<${colors.length};i++){ vec3 d=(a-P[i])*vec3(.9,1.2,.8); float e=dot(d,d); if(e<best){ best=e; c=P[i]; } }`,
  posterize: ({ n = 5, soften = 0.15 }) => `float t=lum(c)*${f(n)},l=(floor(t)+smoothstep(.5-${f(soften)},.5+${f(soften)},fract(t)))/${f(n)}; c*=(l+.04)/(lum(c)+.04);`,
  // The empty dark beyond a dungeon's walls stays dark, so rooms keep their shape.
  void: () => 'vec3 o=raw(v); if(ground(v)) c*=smoothstep(.115,.17,max(o.r,max(o.g,o.b)));',
  invert: ({ hue = 0 }) => `c=1.-c; c=mix(c,c.gbr,${f(hue)});`,

  // --- shape and texture of the picture
  pixels: ({ size = 4 }) => `c=src((floor(q/${f(size)})+.5)*${f(size)}*S/R);`,
  kuwahara: ({ r = 6, rings = 2, sharp = 10 }) => `vec3 sum=vec3(0.); float all=0.; for(int k=0;k<8;k++){ vec3 m=c,s=c*c; float n=1.; for(int j=1;j<=${rings};j++) for(int a=-1;a<=1;a++){ float t=(float(k)+float(a)*.33+float(j)*.5)*PI/4.; vec3 x=src(v+vec2(cos(t),sin(t))*float(j)*${f(r / rings)}*S/R); m+=x; s+=x*x; n+=1.; }
    m/=n; s=abs(s/n-m*m); float w=1./(1.+pow(${f(sharp)}*14.*sqrt(s.r+s.g+s.b),6.)); sum+=m*w; all+=w; } c=sum/max(all,1e-6);`,
  blur: ({ amt = 1 }) => `c=mix(c,soft(v),${f(amt)});`,
  bloom: ({ amt = 0.6, from = 0.5 }) => `vec3 b=soft(v); c+=max(b-${f(from)},0.)*${f(amt)}/(1.-${f(from)});`,
  outline: ({ color = '#17131f', w = 2, amt = 1, rough = 0, rimOnly = 0 }) => `vec2 u=v+(vec2(ns(q*.09),ns(q*.09+50.))-.5)*${f(rough)}*S/R; float e=${rimOnly ? 'rim' : 'ink'}(u,${f(w)}); ${rough ? 'e*=.55+.6*ns(q*.35);' : ''} c=mix(c,${rgb(color)},clamp(e*${f(amt)},0.,1.));`,
  // Overlapping brush dabs, coarse on the ground and fine on figures. dir 0 swirls, 1 follows shapes, 2 is random.
  daubs: ({ size = 16, len = 2.2, wide = 0.7, dir = 0, jitter = 0.1, gap = 0, back = '#e8dcc0', layers = 3, relief = 0 }) => `${gap ? `c=${rgb(back)};` : ''} float hi=0.; for(int l=0;l<${layers};l++){ float g=${f(size)}*pow(.62,float(l)); vec2 k=floor(q/g); float top=-1.; vec3 pick=c; float ph=0.;
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 id=k+vec2(x,y),o=(id+.5+(h2(id+float(l)*17.)-.5)*.9)*g,u=o*S/R; float z=h1(id+float(l)*31.); if(z<top) continue; float busy=max(cover(u),mask(u).b); if(l==0&&busy>.1) continue; if(l==${layers - 1}&&${layers}>1&&busy<.1&&z<.45) continue;
        ${dir === 0 ? 'vec2 n=o*.0042; float a=(fbm(n)+.35*sin(n.x*2.+n.y*3.))*9.; if(busy>.1) a=1.2+z;' : dir === 1 ? 'vec2 e=5.*S/R; float gx=lum(src(u+vec2(e.x,0.)))-lum(src(u-vec2(e.x,0.))),gy=lum(src(u+vec2(0.,e.y)))-lum(src(u-vec2(0.,e.y))); float a=length(vec2(gx,gy))>.03?atan(gy,gx)+PI/2.:.6+ns(o*.01)*1.6;' : 'float a=z*6.28;'}
        vec2 d=rot(-a)*(q-o)/(g*(busy>.1?.75:1.)); d.x/=${f(len)}; d.y/=${f(wide)}; float r=dot(d,d)+(ns(q*.7+z*90.)-.5)*.22; if(r<.34){ top=z; vec3 j=vec3(h1(id+3.),h1(id+5.),h1(id+9.))-.5; pick=src(u)*(1.+(z-.5)*${f(jitter)}*1.6)+j*${f(jitter)}; ph=(sin(d.y*16.+z*20.)*.5+.5)*.6+(.34-r); } }
      if(top>=0.){ c=pick; hi=ph; } } c*=1.+(hi-.45)*${f(relief)};`,

  // --- print
  halftone: ({ size = 6, paper = '#f6efdc', amt = 1 }) => `vec3 cm=1.-c; float k=min(cm.r,min(cm.g,cm.b))*.7; cm=(cm-k)/(1.-k); vec4 inks=vec4(cm,k),an=vec4(.26,1.31,0.,.785); vec3 o=${rgb(paper)}; vec3 tint[4]=vec3[4](vec3(0.,.66,.9),vec3(.92,.12,.5),vec3(1.,.88,.05),vec3(.09,.08,.12));
    for(int i=0;i<4;i++){ vec2 p=rot(an[i])*q/${f(size)}; float d=length(fract(p)-.5),r=sqrt(clamp(inks[i],0.,1.))*.72; o*=mix(vec3(1.),tint[i],smoothstep(r+.09,r-.09,d)); } c=mix(c,o,${f(amt)});`,
  screentone: ({ size = 5, ink = '#111118', paper = '#fbfaf5', lo = 0.12, hi = 0.8 }) => `float l=smoothstep(${f(lo)},${f(hi)},lum(c)); vec2 p=rot(.785)*q/${f(size)}; float d=length(fract(p)-.5),r=sqrt(1.-l)*.7; float k=l>.86?0.:l<.1?1.:smoothstep(r+.1,r-.1,d); c=mix(${rgb(paper)},${rgb(ink)},k);`,
  // Straight strokes that stick to the ground.
  hatch: ({ size = 6, ink = '#2a2a30', paper = '#f2eee2', con = 1.25, cross = 1 }) => `float l=clamp((lum(c)-.5)*${f(con)}+.56,0.,1.); vec2 p=ground(v)?W(v).xz*34.:q; p+=(vec2(ns(p*.05),ns(p*.05+9.))-.5)*7.; float k=0.; for(int i=0;i<${cross ? 4 : 2};i++){ float a=.8+float(i)*(i<2?.12:.8)+float(i>1)*.5,n=(rot(a)*p).x/${f(size)}+float(i)*.37,need=.84-float(i)*.19; float line=smoothstep(.36,.12,abs(fract(n)-.5)*(1.15+.5*ns(p*.13+float(i)*9.))); k=max(k,line*smoothstep(need+.05,need-.16,l)); }
    c=mix(${rgb(paper)},${rgb(ink)},k*(.62+.38*h1(floor(q))));`,
  engrave: ({ size = 5, ink = '#1d3a2c', paper = '#e9ecd8' }) => `float l=clamp((lum(c)-.5)*1.35+.55,0.,1.); vec2 p=q; float bend=sin(p.x*.011)*9.+sin(p.x*.031+p.y*.01)*4.+l*13.; float a=abs(fract((p.y+bend)/${f(size)})-.5)*2.; float k=smoothstep(l-.14,l+.14,a*.92+.04); if(l<.36){ float b=abs(fract((p.x*.7+p.y*.7-bend)/${f(size)})-.5)*2.; k=max(k,smoothstep(l*2.4-.1,l*2.4+.2,b)); } c=mix(${rgb(paper)},${rgb(ink)},k);`,
  gouge: ({ size = 7, dark = '#16120f', light = '#efe3c8', cut = 0.47 }) => `vec2 p=(ground(v)?W(v).xz*34.:q); float l=lum(c); p.y+=sin(p.x*.021)*9.+ns(p*.02)*26.; float n=ns(rot(.45)*p*vec2(.03,1./${f(size)}*1.5)); float k=smoothstep(-.03,.03,l+(n-.5)*(mask(v).b>.5?.1:.42)-${f(cut)}); c=mix(${rgb(dark)},${rgb(light)},k);`,
  riso: ({ a = '#ff4f6d', b = '#126d8f', paper = '#f5f0e4', shift = 3 }) => `vec2 o=vec2(${f(shift)},-${f(shift * 0.6)})*S/R; vec3 x=src(v),y=src(v+o); float g=h1(floor(q*1.1)),g2=h1(floor(q*1.1)+40.); float warm=clamp(.5+(x.r-x.b)*1.4,0.,1.),da=clamp((1.-lum(x))*.75*warm+.35*warm-.1,0.,1.),db=clamp((1.-lum(y))*1.35-.25+(y.b-y.r)*.6,0.,1.); c=${rgb(paper)}*mix(vec3(1.),${rgb(a)},smoothstep(g-.6,g+.6,da))*mix(vec3(1.),${rgb(b)},smoothstep(g2-.6,g2+.6,db));`,
  paper: ({ amt = 0.12, tint = '#ffffff', size = 1, world = 0 }) => `vec2 p=${world ? 'W(v).xz*34.' : 'q'}/${f(size)}; float n=fbm(p*.35)*.6+fbm(p*vec2(.02,.5))*.25+h1(floor(p))*.25-.5; c*=${rgb(tint)}*(1.+n*${f(amt)}*2.);`,
  watercolor: ({ paper = '#fbf6ea', pool = 1 }) => `vec2 j=(vec2(fbm(q*.03),fbm(q*.03+20.))-.47)*14.*S/R*(1.-.75*cover(v)); c=src(v+j); vec3 s=soft(v+j*1.5); float edge=length(c-s); float wash=fbm(q*.012)*1.1+fbm(q*.05)*.45; c=mix(c,s,.3*(1.-cover(v))); vec3 dens=pow(1.-c,vec3(1.15))*(.55+wash*.65); dens+=smoothstep(.05,.3,edge)*.2*${f(pool)}; float grain=fbm(q*.5); dens*=.85+.35*grain; c=${rgb(paper)}*(1.-clamp(dens,0.,1.)); float rimW=min(min(v.x,1.-v.x)*R.x/R.y,min(v.y,1.-v.y)); c=mix(${rgb(paper)},c,smoothstep(.0,.05,rimW+(fbm(q*.02)-.5)*.09));`,
  grid: ({ size = 1, color = '#ffffff', amt = 0.3, wide = 0.05, every = 0 }) => `if(mask(v).g<.5){ vec3 w=W(v); if(w.y<.1){ vec2 p=abs(fract(w.xz/${f(size)}+.5)-.5)*${f(size)}; float k=smoothstep(${f(wide)},${f(wide * 0.35)},min(p.x,p.y)); ${every ? `vec2 b=abs(fract(w.xz/${f(every)}+.5)-.5)*${f(every)}; k=max(k*.45,smoothstep(${f(wide * 1.8)},${f(wide * 0.6)},min(b.x,b.y)));` : ''} c=mix(c,${rgb(color)},k*${f(amt)}); } }`,
  // Height lines, as on a hiking map. The heights are made up from noise; they do not exist in the game.
  contours: ({ color = '#6b4a2a', amt = 0.5, n = 14 }) => `if(ground(v)){ vec2 p=W(v).xz; float e=fbm(p*.055)*${f(n)},d=fwidth(e); c=mix(c,${rgb(color)},smoothstep(1.4,.4,abs(fract(e)-.5)/max(d,.001))*${f(amt)}); }`,

  // --- old screens
  lcd: ({ size = 4, gap = 0.18, dark = '#8a9a10', shadow = 0 }) => `vec2 p=fract(q/${f(size)}); float k=step(p.x,${f(gap)})+step(p.y,${f(gap)}); c=mix(c,${rgb(dark)},min(k,1.)*.55); ${shadow ? 'c*=1.-.25*step(lum(src(v+vec2(-3.,3.)*S/R)),.25)*step(.3,lum(c));' : ''}`,
  crt: ({ scan = 0.45, phosphor = 0.35, size = 3, corner = 1 }) => `float y=abs(fract(q.y/${f(size)})-.5)*2.; c*=1.-${f(scan)}*y*y*(1.2-lum(c)*.7); int i=int(mod(q.x,3.)); c*=mix(vec3(1.),i==0?vec3(1.5,.7,.7):i==1?vec3(.7,1.5,.7):vec3(.7,.7,1.5),${f(phosphor)}); c*=1.25;
    ${corner ? 'vec2 e=abs(v-.5)*2.; e=pow(e,vec2(6.)); c*=smoothstep(1.12,.9,e.x+e.y)*(1.-.35*dot(v-.5,v-.5)*2.);' : ''}`,
  fringe: ({ px = 3, edge = 0 }) => `vec2 o=${edge ? '(v-.5)*2.' : 'vec2(1.,0.)'}*${f(px)}*S/R; c=vec3(src(v+o).r,c.g,src(v-o).b);`,
  vhs: ({ amt = 1 }) => `float row=floor(q.y/2.),t=floor(T*24.); float wob=(ns(vec2(q.y*.02,T*1.5))-.5)*5.+(h1(vec2(row,t))-.5)*1.6; float tear=smoothstep(.93,1.,ns(vec2(q.y*.012-T*.7,3.))); wob+=tear*38.; vec2 u=v+vec2(wob*${f(amt)},0.)*S/R; vec3 a=src(u),b=soft(u+vec2(6.,0.)*S/R),e=soft(u-vec2(5.,0.)*S/R); float y=lum(a); vec3 chroma=vec3(b.r-lum(b),(a.g-y+b.g-lum(b))*.5,e.b-lum(e)); c=vec3(y*.92+.04)+chroma*1.7; c+=(h1(q+t*7.)-.5)*.13; c=mix(c,vec3(.85),step(.985,h1(vec2(floor(q.x/14.)+row*3.,t)))*step(.55,tear+h1(vec2(row,t+3.))*.6)*.7); c*=.93+.07*sin(q.y*PI);`,
  glyphs: ({ size = 9, color = '#ffb020', back = '#140a00', own = 0, rain = 0 }) => `float s=fine(q,${f(size)}*2.); vec2 k=floor(q/s),u=(k+.5)*s*S/R; vec3 a=(src(u)+src(u+s*.22*S/R)+src(u-s*.22*S/R))/3.; float l=pow(lum(a),1.1)*1.25; if(ground(u)) l*=.42; int n=l>.86?11512810:l>.72?13199452:l>.6?15252014:l>.5?23385164:l>.4?15255086:l>.28?332772:l>.16?65600:4096; ${rain ? 'float col=h1(vec2(k.x,1.)),fall=fract(k.y*s*.0016*(.6+col)+T*(.12+.2*col)+col*7.); n=(int(h1(k+floor(T*3.*col))*33554431.)&n)|(l>.45?n:65600); l=l*.75+pow(1.-fall,5.)*.7;' : ''}
    vec2 p=floor((fract(q/s)-.5)*vec2(-5.6,5.6)+2.5); float on=p.x>=0.&&p.x<5.&&p.y>=0.&&p.y<5.?float((n>>(int(p.x)+5*int(p.y)))&1):0.; vec3 col3=${own ? 'vivid(a)*.35+a*.9' : rgb(color)}; c=mix(${rgb(back)}+col3*l*.13,col3*(.35+l*.9),on);`,
  wires: ({ back = '#02030a', w = 1.6, amt = 1.3, fill = 0.06, color = '' }) => `float e=ink(v,${f(w)}); vec3 k=${color ? rgb(color) : 'vivid(raw(v)*1.1+soft(v)*.4)'}; c=${rgb(back)}+raw(v)*${f(fill)}+k*e*${f(amt)};`,
  led: ({ size = 7 }) => `float s=fine(q,${f(size)}*1.4); vec2 k=floor(q/s); c=src((k+.5)*s*S/R); vec2 p=fract(q/s)-.5; float d=length(p); c=c*c*1.9*smoothstep(.5,.3,d)+c*.05+vec3(.35)*smoothstep(.16,.0,length(p+vec2(.13,-.13)))*lum(c);`,
  glitch: ({ amt = 1 }) => `float t=floor(T*9.); float b=floor(q.y/26.),g=h1(vec2(b,t)); float o=g>.72?(h1(vec2(b,t+2.))-.5)*90.*${f(amt)}:0.; vec2 bl=floor(q/vec2(64.,22.)); if(h1(bl+t)>.93) o+=60.; vec2 u=v+vec2(o,0.)*S/R; vec2 e=vec2(7.,0.)*S/R*${f(amt)}; c=vec3(src(u+e).r,src(u).g,src(u-e).b); if(h1(bl+t*1.3)>.965) c=c.brg*1.4; if(g>.9) c=floor(c*4.)/3.; c*=.9+.1*step(.5,fract(q.y/3.));`,

  // --- things made by hand. Ground pieces lie in the game world, so they stay put as you walk.
  bricks: ({ size = 11, world = 0.5 }) => `vec2 p; float s; vec3 a; if(ground(v)){ vec2 w=W(v).xz/${f(world)}; vec2 k=floor(w); p=fract(w)-.5; vec2 u=toScreen(vec3((k.x+.5)*${f(world)},0.,(k.y+.5)*${f(world)})); a=mix(src(u),soft(u),.75); a*=.95+.1*h1(k); p.y=-p.y; } else { s=${f(size)}*.62; vec2 k=floor(q/s); p=fract(q/s)-.5; a=src((k+.5)*s*S/R); }
    float br=max(lum(a),.02); a=sat(a*(floor(br*9.+.5)+.3)/9./br,1.35)*1.06; float d=length(p),ring=smoothstep(.36,.3,d); float side=dot(normalize(p+1e-4),normalize(vec2(-.6,.8))); c=a; c+=smoothstep(.09,.02,abs(d-.31))*side*.2; c*=1.-.3*smoothstep(.42,.32,length(p+vec2(-.08,.1)))*(1.-ring); c+=ring*.04; vec2 e=abs(p); c*=1.-.28*smoothstep(.45,.5,max(e.x,e.y)); `,
  stitch: ({ size = 9, cloth = '#efe6d2' }) => `float s=fine(q,${f(size)}); vec2 k=floor(q/s),p=fract(q/s)-.5; vec3 a=src((k+.5)*s*S/R); float d1=abs(p.x-p.y)*.707,d2=abs(p.x+p.y)*.707; float t1=smoothstep(.27,.18,d1),t2=smoothstep(.27,.18,d2); float fib=.86+.2*sin((p.x+p.y)*22.),fib2=.86+.2*sin((p.x-p.y)*22.); c=${rgb(cloth)}*(.62+.14*step(.5,fract(q.x*.5))+.1*step(.5,fract(q.y*.5))); c=mix(c,a*.82*fib2,t2); c=mix(c,a*1.2*fib*(1.-.4*smoothstep(.1,.26,d1)),t1); c*=.96+.09*h1(k);`,
  knit: ({ size = 9 }) => `float s=fine(q,${f(size)}); vec2 g=q/s*vec2(1.,1.25); float x=fract(g.x)-.5; float y=g.y-abs(x)*1.25; vec2 k=vec2(floor(g.x),floor(y)); vec3 a=src(vec2(k.x+.5,(k.y+.95)/1.25)*s*S/R); vec2 p=vec2(abs(x)*2.-.5,fract(y)-.5); float body=1.-smoothstep(.2,.56,length(p*vec2(.95,1.))); float ply=.86+.18*sin((p.y*1.3+p.x*sign(x)*.6)*16.); c=a*(.5+.85*body)*ply; c*=.93+.14*h1(k)+(ns(q*.9)-.5)*.14;`,
  beads: ({ size = 10, back = '#e9e4da' }) => `float s=fine(q,${f(size)}); vec2 k=floor(q/s),p=fract(q/s)-.5; vec3 a=sat(src((k+.5)*s*S/R),1.3); float d=length(p); c=mix(${rgb(back)}*.5,a*.7,.6); c=mix(c,a*(1.2-.45*smoothstep(.3,.48,d)),smoothstep(.5,.46,d)); c=mix(c,a*.5,smoothstep(.15,.1,d)); c+=smoothstep(.07,.0,abs(d-.31))*smoothstep(.2,1.,dot(normalize(p+1e-4),vec2(-.6,.8)))*.4;`,
  mosaic: ({ size = 12, grout = '#4a4038', jitter = 0.5, vary = 0.22 }) => `float s=fine(q,${f(size)}*1.3)*.92; vec2 g=q/s,k=floor(g); float d1=9.,d2=9.; vec2 id=k,at=k; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=k+vec2(x,y),e=o+.5+(h2(o)-.5)*${f(jitter)}; vec2 z=abs(g-e); float d=mix(max(z.x,z.y),length(z),.35); if(d<d1){ d2=d1; d1=d; id=o; at=e; } else if(d<d2) d2=d; } vec3 a=src(at*s*S/R)*(1.-${f(vary / 2)}+${f(vary)}*h1(id+3.)); a+=(h1(id+8.)-.5)*.05; float t=smoothstep(.05,.14,d2-d1); vec2 b=(g-at); c=mix(${rgb(grout)},a*(1.+dot(b,vec2(-.18,.22))),t);`,
  // Large panes on the ground, with lead between them.
  glass: ({ size = 1.5, lead = '#0c0a10' }) => `float line=0.; if(ground(v)){ vec2 g=W(v).xz/${f(size)},k=floor(g); float d1=9.,d2=9.; vec2 at=k; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 e=k+vec2(x,y)+.15+.7*h2(k+vec2(x,y)); float d=length(g-e); if(d<d1){ d2=d1; d1=d; at=e; } else if(d<d2) d2=d; } c=soft(toScreen(vec3(at.x,0.,at.y)*${f(size)})); float z=h1(floor(at*9.)); c=sat(c,1.9)*(.6+.85*z)+vec3(z-.5,h1(at)-.5,.5-z)*.16; line=smoothstep(.1,.055,d2-d1); } else c=sat(c,1.7)*1.12; float streak=.9+.2*ns(q*vec2(.02,.09)); c*=streak; c=mix(c,${rgb(lead)},max(line,rim(v,2.6)));`,
  facets: ({ size = 34, light = 0.5 }) => `float s=fine(q,${f(size)}); if(s<${f(size)}) s=fine(q,s); if(s<${f(size * 0.5)}) s*=.6; vec2 g=q/s; g.x+=g.y*.5; vec2 k=floor(g),p=fract(g); float up=step(p.x,p.y); vec2 ce=k+(up>.5?vec2(.333,.667):vec2(.667,.333)); vec2 at=vec2(ce.x-ce.y*.5,ce.y)*s; vec3 a=src(at*S/R); float z=h1(k*2.+up); c=a*(1.-${f(light)}*.4+${f(light)}*z*.8); float e=min(min(p.x,p.y),min(min(1.-p.x,1.-p.y),abs(p.x-p.y))); c+=smoothstep(.05,.0,e)*.07;`,
  hexes: ({ size = 1.1, line = '#2c2018' }) => `if(ground(v)){ vec2 p=W(v).xz/${f(size)},r=vec2(1.,1.7320508),a=mod(p,r)-r*.5,b=mod(p-r*.5,r)-r*.5,g=dot(a,a)<dot(b,b)?a:b,id=p-g; vec2 z=abs(g); float e=.5-max(dot(z,r*.5),z.x); c=soft(toScreen(vec3(id.x,0.,id.y)*${f(size)})); c=sat(c,1.25)*(.92+.2*h1(floor(id*3.+.5))); c*=1.+.22*smoothstep(.12,.05,e)*sign(-g.y-g.x*.4)*.8; c*=.95+.1*fbm(p*9.); c=mix(c,${rgb(line)},smoothstep(.045,.02,e)); }`,
  clay: ({ amt = 1 }) => `vec2 e=2.2*S/R; vec2 m0=q*.16; float fp=sin(length(fract(q/70.)-.5)*70.)*.012; float n=fbm(m0)*.1; vec4 m=mask(v); float hx=0.,hy=0.; for(int i=1;i<=3;i++){ vec2 d=e*float(i); hx+=dot(mask(v+vec2(d.x,0.))-mask(v-vec2(d.x,0.)),vec4(.6,1.,1.,0.))+(lum(src(v+vec2(d.x,0.)))-lum(src(v-vec2(d.x,0.))))*1.2; hy+=dot(mask(v+vec2(0.,d.y))-mask(v-vec2(0.,d.y)),vec4(.6,1.,1.,0.))+(lum(src(v+vec2(0.,d.y)))-lum(src(v-vec2(0.,d.y))))*1.2; } hx+=(fbm(m0+vec2(.4,0.))-fbm(m0-vec2(.4,0.)))*2.2+fp*20.; hy+=(fbm(m0+vec2(0.,.4))-fbm(m0-vec2(0.,.4)))*2.2+fp*14.; vec3 N=normalize(vec3(-hx,-hy,2.6/${f(amt)})),L=normalize(vec3(-.5,.7,.75)); float di=max(dot(N,L),0.),sp=pow(max(reflect(-L,N).z,0.),18.); c=sat(c,1.15)*(.42+.82*di)+sp*.17;`,
  emboss: ({ amt = 1, size = 1.5 }) => `vec2 e=vec2(-${f(size)},${f(size)})*S/R; c*=1.+(lum(src(v-e))-lum(src(v+e)))*-${f(amt)};`,
  woodgrain: ({ amt = 0.5, light = '#d9a866', dark = '#7a4a20' }) => `vec2 p=q*vec2(.004,.03); float g=fbm(p*vec2(1.,3.)+fbm(p)*2.),r=sin((p.y*3.+g*5.)*6.)*.5+.5; vec3 w=mix(${rgb(light)},${rgb(dark)},r*.35+h1(vec2(floor(q.x*.12),floor(q.y)))*.1); w*=1.-.45*smoothstep(.985,1.,abs(fract(q.y/225.)-.5)*2.); c=mix(c,w,${f(amt)});`,
  burn: ({ ink = '#2a1206' }) => `float l=lum(c),k=smoothstep(.75,.1,l+(ns(q*.25)-.5)*.2); vec2 p=ground(v)?W(v).xz*34.:q; float line=smoothstep(.3,.7,abs(fract((p.x+p.y*.6)/7.+ns(p*.04)*1.5)-.5)*2.); c=mix(c,${rgb(ink)},clamp(k*k*.7+k*line*.4,0.,.95));`,

  // --- light and weather
  night: ({ ambient = '#1c2550', lamp = '#ffc27a', reach = 7, shots = 1.6 }) => `vec3 w=W(v); float d=length(w.xz-F)+w.y*.3; float fl=.94+.06*sin(T*9.)*sin(T*5.3); vec3 li=${rgb(ambient)}+${rgb(lamp)}*1.25*fl*exp(-d*d/${f(reach * reach)})+glow(v)*${f(shots)}; vec4 m=mask(v); c=c*li+glow(v)*.1; c=mix(c,raw(v)*1.25,step(.3,m.r));`,
  // Long shadows: step toward the sun and see if something stands in the way.
  sun: ({ color = '#ffd9a0', shade = '#5a4a8a', to = [0.75, 0.42, -0.6], len = 5, amt = 0.75 }) => `vec3 w=W(v),L=normalize(vec3(${to.map(f).join(',')})); float sh=0.; if(mask(v).r<.2){ float jt=h1(gl_FragCoord.xy)*.8; for(int i=0;i<16;i++){ vec3 p=w+vec3(0.,.04,0.)+L*(.12+(float(i)+jt)*${f(len / 16)}); vec4 h=VP*vec4(p,1.); vec3 s=h.xyz/h.w*.5+.5; if(s.x<0.||s.y<0.||s.x>1.||s.y>1.) break; vec4 m=mask(s.xy); if(m.g+m.b<.5) continue; vec3 o=W(s.xy); float dz=o.z-p.z; if(dz>.02&&dz<.75&&o.y>.12) { sh=1.-float(i)/22.; break; } } if(mask(v).g+mask(v).b>.5) sh*=.35; } c=mix(c*${rgb(color)}*1.18,c*${rgb(shade)}*.95,sh*${f(amt)});`,
  rays: ({ color = '#ffe2a8', amt = 0.3 }) => `vec2 p=q-vec2(R.x/S*1.05,1100.); float a=atan(p.y,p.x); float b=ns(vec2(a*26.,T*.15))*ns(vec2(a*61.+4.,T*.1)); c+=${rgb(color)}*b*${f(amt)}*smoothstep(1900.,200.,length(p))*1.6;`,
  tilt: ({ at = 0.47, band = 0.13 }) => `float k=smoothstep(${f(band)},${f(band + 0.24)},abs(v.y-${f(at)})); vec3 s=vec3(0.); float n=0.; for(int i=0;i<40;i++){ float r=sqrt(float(i)+.5)*k*2.1,a=float(i)*2.39996; vec3 x=src(v+vec2(cos(a),sin(a))*r*S/R); float w=1.+lum(x)*lum(x)*5.; s+=x*w; n+=w; } c=s/n;`,
  fog: ({ color = '#cfd6da', amt = 0.7, clear = 7, drift = 0.35, size = 0.16 }) => `vec3 w=W(v); vec2 p=w.xz*${f(size)}; float n=fbm(p+vec2(T*${f(drift)},T*.05))*.9+fbm(p*2.3-vec2(T*${f(drift)}*.6,0.))*.45; float d=smoothstep(${f(clear * 0.5)},${f(clear * 2)},length(w.xz-F)); float k=clamp(n*1.15-.18+d*.35,0.,1.)*mix(.35,1.,d)*exp(-w.y*.35); c=mix(c,${rgb(color)},k*${f(amt)});`,
  rain: ({ amt = 0.35, color = '#cfe0ff', splash = 1 }) => `for(int l=0;l<3;l++){ float z=1.+float(l)*.5; vec2 p=(rot(.16)*q)/vec2(9.,120.)*z; p.y+=T*(5.+z*1.5); vec2 k=floor(vec2(p.x,p.y+h1(vec2(floor(p.x),float(l)))*9.)); float x=abs(fract(p.x)-.5),on=step(.86,h1(k+float(l)*13.)); c+=${rgb(color)}*on*smoothstep(.14,.0,x)*${f(amt)}/z*fract(p.y+h1(vec2(floor(p.x),float(l)))*9.); }
    ${splash ? `if(ground(v)){ vec2 w=W(v).xz*1.7,k=floor(w); float t=fract(T*1.3+h1(k)),d=length((fract(w)-.5+(h2(k)-.5)*.5)); c+=${rgb(color)}*smoothstep(.05,.0,abs(d-t*.3))*(1.-t)*.28*step(.45,h1(k+floor(T*1.3+h1(k)))); }` : ''}`,
  wet: ({ amt = 0.5 }) => `if(ground(v)){ vec2 w=W(v).xz; float pud=smoothstep(.48,.56,fbm(w*.4)); vec2 u=v+vec2((ns(w*3.+T)-.5)*4.,26.)*S/R; c=mix(c*.72,soft(u)*1.05+glow(v)*.9,pud*${f(amt)}); }`,
  snow: ({ cover = 0.75, fall = 1 }) => `vec3 w=W(v); vec4 m=mask(v); vec3 white=vec3(.93,.96,1.)*(.93+.07*ns(w.xz*6.)); float blue=smoothstep(.35,.7,fbm(w.xz*.5)); white=mix(white,vec3(.74,.83,.96),blue*.55); if(m.r+m.g+m.b<.1){ float k=smoothstep(.22,.42,fbm(w.xz*.28)+lum(c)*.18); if(c.b>c.r*1.45&&c.b>.3) { c=mix(vec3(.62,.8,.92),vec3(.85,.94,1.),smoothstep(.5,.53,ns(w.xz*1.3+ns(w.xz*4.)*.4))); } else { c=mix(sat(c,.5)*.95,white,k*${f(cover)}); float sh=lum(raw(v)); c*=mix(1.,.82,smoothstep(.4,.15,sh)*.6); } }
    else if(m.b>.5){ float top=0.; for(int i=1;i<=5;i++) top=max(top,1.-mask(v+vec2(0.,float(i)*2.4)*S/R).b); float lit=smoothstep(.25,.6,lum(c)); c=mix(sat(c,.75),white,max(top,lit*.6)*.95); } else if(m.g>.5){ float top=0.; for(int i=1;i<=2;i++) top=max(top,1.-mask(v+vec2(0.,float(i)*2.)*S/R).g); c=mix(c,white,top*.85); }
    ${fall ? 'for(int l=0;l<4;l++){ float z=22.+float(l)*17.; vec2 p=q/z; p.y+=T*(1.6-float(l)*.25); p.x+=sin(T*.6+float(l)*2.+p.y*.5)*.4; vec2 k=floor(p),o=h2(k+float(l)*19.)*.7+.15; c=mix(c,vec3(1.),smoothstep(.1,.04,length(fract(p)-o))*.9); }' : ''}`,
  water: ({ color = '#1b7f9c', deep = '#04203f', amt = 0.65 }) => `vec2 u=v+vec2(sin(q.y*.03+T*1.7),cos(q.x*.026+T*1.3))*2.2*S/R; c=src(u); vec3 w=W(v); vec2 p=w.xz*.55; float k=0.; for(int i=0;i<3;i++){ p+=vec2(sin(p.y*1.7+T*.7+float(i)),cos(p.x*1.6-T*.6)); k+=1./(.35+abs(sin(p.x+p.y))*4.); } k=pow(k/3.*.62,2.2); float d=length(w.xz-F); c=mix(c,c*${rgb(color)}*2.,${f(amt)}); c+=vec3(.5,.95,.9)*k*.42*(1.-smoothstep(4.,22.,d)*.7); c=mix(c,${rgb(deep)},smoothstep(6.,24.,d)*.72); for(int l=0;l<2;l++){ vec2 b=q/(60.+float(l)*50.); b.y-=T*(.5+.2*float(l)); vec2 g=floor(b); float r=.05+.07*h1(g+4.),e=length(fract(b)-.2-.6*h2(g+float(l)*7.)); if(h1(g+9.)>.62) c+=vec3(.6,.9,1.)*(smoothstep(.025,.0,abs(e-r))*.4+smoothstep(r,.0,e)*.05); }`,
  sheen: ({ amt = 0.6, scale = 0.35 }) => `vec3 w=W(v); float n=fbm(w.xz*${f(scale)}+T*.05)*3.+lum(c)*1.6+T*.06; vec3 r=.5+.5*cos(6.283*(n+vec3(0.,.33,.67))); c=mix(c,r*(.35+.9*lum(c)),${f(amt)}*(1.-mask(v).g*.6));`,
  bands: ({ n = 9, amt = 0.8, speed = 0.15 }) => `float e=ground(v)?fbm(W(v).xz*.12+T*.02)*${f(n)}:lum(c)*3.; float t=e+T*${f(speed)}; vec3 k=hsv(vec3(fract(floor(t)*.137+fract(t)*.09+T*.02),.8,1.)); c=mix(c,k*(.5+.75*lum(c)),${f(amt)}); c*=1.-.6*smoothstep(.42,.47,abs(fract(t)-.5));`,
  heat: () => `vec4 m=mask(v); float l=lum(soft(v))*.32+.05; vec2 e=5.*S/R; float body=0.; for(int i=0;i<12;i++){ float a=float(i)*2.4,r=sqrt(float(i)/12.); vec4 k=mask(v+vec2(cos(a),sin(a))*e*r); body+=k.g*.8+step(.3,k.r)*1.1+k.b*.12; } body/=12.; float t=clamp(l+body*(.42+.5*lum(raw(v)))+lum(glow(v))*.25+(h1(floor(q/2.)+floor(T*20.))-.5)*.035,0.,1.); ${list('P', ['#04021f', '#2b0a78', '#8f1191', '#e2433f', '#ff9a1f', '#ffe75a', '#ffffff'])} float x=t*5.99; int i=int(x); c=mix(P[i],P[min(i+1,6)],fract(x));`,
  hologram: ({ color = '#38d8ff' }) => `float e=ink(v,1.6); vec3 w=W(v); float l=lum(c); vec4 m=mask(v); float sweep=smoothstep(1.2,.0,abs(length(w.xz-F)-mod(T*7.,30.))); float scan=.72+.28*sin(q.y*1.9-T*6.); float solid=m.g*.55+m.b*.28; c=${rgb(color)}*(l*(.24+solid)+e*.85*(.5+solid)+sweep*.22)*scan; c+=vec3(.0,.015,.05); c+=(h1(vec2(floor(q.y/3.),floor(T*20.)))-.5)*.03;`,
  vignette: ({ amt = 0.5, color = '#000000', from = 0.35 }) => `vec2 p=(v-.5)*vec2(1.25,1.); c=mix(c,${rgb(color)},smoothstep(${f(from)},.95,length(p)*1.25)*${f(amt)});`,
  grain: ({ amt = 0.1 }) => `c+=(h1(q+floor(T*24.)*3.7)-.5)*${f(amt)};`,

  // --- last touches that keep the game playable: put figures and shots back on top
  figures: ({ amt = 1, sat = 1, bri = 1, halo = '', w = 2.5, tint = '#ffffff', props = 0 }) => `${halo ? `float hl=0.; for(int i=0;i<10;i++){ float a=float(i)*.6283; hl=max(hl,mask(v+vec2(cos(a),sin(a))*${f(w)}*S/R).g); } c=mix(c,${rgb(halo)},hl*(1.-mask(v).g)*.9);` : ''} c=mix(c,sat(raw(v),${f(sat)})*${f(bri)}*${rgb(tint)},step(.5,mask(v).g)*${f(amt)}${props ? `+step(.5,mask(v).b)*${f(props)}` : ''});`,
  shots: ({ enemy = '', ours = '', halo = '#17131f', w = 2.5, bri = 1.1, soft: s = 0, own = 0 }) => `vec4 z=mask(v); if(z.a>.5){ float e=0.; for(int i=0;i<8;i++){ float a=float(i)*PI/4.; vec4 o=mask(v+vec2(cos(a),sin(a))*3.*S/R); e=max(e,step(o.a+o.r+o.g+o.b,.1)); } vec3 k=${rgb(enemy || '#ff4a2a')}; c=mix(mix(c,k,.3),k,e*.9); }
    float m=z.r,h=0.; for(int i=0;i<12;i++){ float a=float(i)*.5236; h=max(h,step(.75,mask(v+vec2(cos(a),sin(a))*${f(w)}*(i%2==0?1.:.55)*S/R).r)); } c=mix(c,${rgb(halo)},h*(1.-step(.3,m))*${f(1 - s)}); vec3 x=${own ? 'c' : 'raw(v)'}; float l=.45+.75*lum(x); if(m>.75) c=${enemy ? `${rgb(enemy)}*mix(1.,l,.6)*${f(bri)}` : `x*${f(bri)}`}; else if(m>.3) c=${ours ? `${rgb(ours)}*mix(1.,l,.6)` : 'x'};`,
};

// With only the lighting on, each sprite writes what it is into the picture's own alpha, so the scene is not drawn a
// second time to find out. Solid pixels use the top few values, see-through ones keep it in the last two bits. Ground is 0.
const CODE = 'a=a>.95?(kind<.5?1.:kind<1.5?.992157:kind<2.5?.976471:kind<3.5?.984314:kind>6.5?.968627:.960784):(floor(min(a,.94)*63.75)*4.+(kind>5.5&&kind<6.5?1.:kind>6.5?2.:kind>.5&&kind<1.5?3.:0.))/255.;';
const DECODE = `vec4 mask(vec2 u){ int b=int(texelFetch(tRaw,ivec2(u*R),0).a*255.+.5),m=b&3;
  if(b>243) return b>254?vec4(0.,0.,1.,0.):b>252?vec4(0.,1.,0.,0.):b>250?vec4(.5,0.,0.,0.):b>248?vec4(1.,0.,0.,0.):b>246?vec4(.15,0.,0.,0.):vec4(0.);
  return m==1?vec4(0.,0.,0.,1.):m==2?vec4(.15,0.,0.,0.):m==3?vec4(0.,1.,0.,0.):vec4(0.); }`;
const quad = new THREE.PlaneGeometry(2, 2);
const target = (w, h, extra) => { const t = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { depthBuffer: false, ...extra }); t.texture.generateMipmaps = false; return t; };

export class Filters {
  constructor(view) {
    this.view = view; this.look = null; this.chain = []; this.built = new Map(); this.amount = 1; this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    this.mesh = new THREE.Mesh(quad); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    const u = this.u = {}; for (const k of ['tSrc', 'tRaw', 'tMask', 'tDepth', 'tSoft', 'tGlow']) u[k] = { value: null };
    Object.assign(u, { R: { value: new THREE.Vector2() }, F: view.uniforms.uFocus, S: { value: 1 }, K: { value: 1 }, T: view.uniforms.uTime, VP: { value: new THREE.Matrix4() }, IVP: { value: new THREE.Matrix4() } });
    this.dir = { value: new THREE.Vector2() };
    this.blur = this.shader('uniform vec2 D;', 'c=vec3(0.); float n=0.; for(int i=-6;i<=6;i++){ float w=exp(-float(i*i)/14.); c+=src(v+D*float(i))*w; n+=w; } c/=n;', { D: this.dir });
    this.lamps = this.shader('', 'vec4 m=mask(v); c=raw(v)*(step(.3,m.r)*1.6+m.b*smoothstep(.72,.95,lum(raw(v)))*.9);');
    this.copy = this.shader('', '');
    this.blank = new THREE.MeshBasicMaterial({ color: 0x000000 });
  }
  shader(head, body, more = {}, coded = false) { return new THREE.ShaderMaterial({ uniforms: { ...this.u, ...more }, vertexShader: VERT, fragmentShader: `${coded ? HEAD.replace(/vec4 mask\(.*/, DECODE) : HEAD}${head} void main(){ vec2 q=v*R/S; vec3 c=src(v); ${body} gl_FragColor=vec4(K<1.?mix(raw(v),clamp(c,0.,1.),K):clamp(c,0.,1.),1.); }`, depthTest: false, depthWrite: false }); }

  /** The shaders of a look, kept once built so that switching back costs nothing. */
  build(look) {
    let chain = this.built.get(look);
    if (!chain) this.built.set(look, chain = look.filters.map(([name, opts = {}]) => { const body = `{ ${FILTERS[name](opts)} }`; return { mat: this.shader('', body), soft: body.includes('soft(') ? opts.r ?? 5 : 0, glow: body.includes('glow(') }; }));
    return chain;
  }
  /** Get looks ready ahead of time, so walking into a place that has one does not stutter. */
  warm(looks) {
    const todo = looks.filter((l) => !this.built.has(l)).flatMap((l) => this.build(l)); clearTimeout(this.warming);
    const next = () => { const s = todo.shift(); if (!s) return; this.mesh.material = s.mat; this.view.gl.compile(this.scene, this.cam); this.warming = setTimeout(next, 120); }; next();   // one at a time, between frames
  }
  /** Switch to a look from looks.js, or null for the plain picture. */
  set(look) {
    this.look = look; this.amount = 1; this.chain = look ? this.build(look) : [];
    this.refresh();
  }
  /** Whether the look draws long shadows of its own. */
  get casts() { return !!this.look?.filters.some(([n]) => n === 'sun'); }
  /** The extra pictures are only kept while a look or the lighting needs them. */
  get on() { return !!(this.look || this.view.lights?.style); }
  refresh() { if (this.on) this.make(); else this.free(); }
  make() {
    const v = this.view, w = Math.round(v.w * v.ratio), h = Math.round(v.h * v.ratio), q = [Math.ceil(w / 4), Math.ceil(h / 4)];
    // Only what the current look and lighting really use, since each of these is as large as the screen.
    const c = this.chain, light = v.lights?.style, soft = c.some((s) => s.soft), glow = c.some((s) => s.glow), half = [w / 2, h / 2];
    const want = { raw: [w, h, { depthBuffer: true }], marks: c.length && [w, h, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }], lit: light && c.length && [w, h], lamp: light && [...q, { type: THREE.HalfFloatType }], shade: light && half, spare: light && half,
      a: c.length > 1 && [w, h], b: c.length > 2 && [w, h], s1: soft && q, s2: (soft || glow) && q, g1: glow && q, g2: glow && q };
    for (const [k, x] of Object.entries(want)) {
      if (!x) { this.drop(k); continue; } if (this[k]) continue;
      this[k] = target(...x); if (k === 'raw') this.raw.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    }
    this.u.R.value.set(w, h); this.u.S.value = h / 900;
    this.u.tRaw.value = this.raw.texture; this.u.tDepth.value = this.raw.depthTexture; this.u.tMask.value = this.marks?.texture ?? null; this.u.tSoft.value = this.s1?.texture ?? null; this.u.tGlow.value = this.g1?.texture ?? null;
    this.marker ??= this.makeMarker(v.sprites.material); this.coder ??= this.makeCoder(v.sprites.material);
    this.wallMark ??= new THREE.ShaderMaterial({ uniforms: v.uniforms, vertexShader: v.walls.material.vertexShader, fragmentShader: 'void main(){ gl_FragColor=vec4(0.,0.,1.,0.); }', blending: THREE.NoBlending });
  }
  /** The sprite shader again, writing what each thing is instead of its color. */
  makeMarker(m) {
    return new THREE.ShaderMaterial({ uniforms: m.uniforms, side: m.side, transparent: true, blending: THREE.NoBlending,
      vertexShader: m.vertexShader.replace('void main(){', 'attribute float iKind; varying float kind; void main(){ kind=iKind;'),
      fragmentShader: m.fragmentShader.replace('void main(){', 'varying float kind; void main(){ if(kind>3.5&&kind<4.5) discard;')
        .replace(/gl_FragColor=.*?;/, 'gl_FragColor=kind<.5?vec4(0.,0.,1.,0.):kind<1.5?vec4(0.,1.,0.,0.):kind<2.5?vec4(1.,0.,0.,0.):kind<3.5?vec4(.5,0.,0.,0.):kind>6.5?vec4(.15,0.,0.,0.):kind<5.5?vec4(0.):vec4(0.,0.,0.,1.);') });
  }
  /** The sprite shader once more, with what each thing is tucked into the alpha of its color. */
  makeCoder(m) {
    return new THREE.ShaderMaterial({ uniforms: m.uniforms, side: m.side, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
      vertexShader: m.vertexShader.replace('void main(){', 'attribute float iKind; varying float kind; void main(){ kind=iKind;'),
      fragmentShader: m.fragmentShader.replace('void main(){', 'varying float kind; void main(){').replace(/gl_FragColor=/, `${CODE} gl_FragColor=`) });
  }
  drop(k) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; }
  free() { for (const k of ['raw', 'marks', 'lit', 'lamp', 'shade', 'spare', 'a', 'b', 's1', 's2', 'g1', 'g2']) this.drop(k); }
  resize() { if (this.on) { this.free(); this.make(); } }

  pass(mat, from, to) { this.u.tSrc.value = from; this.mesh.material = mat; this.view.gl.setRenderTarget(to); this.view.gl.render(this.scene, this.cam); }
  soften(from, one, two, r) {
    this.pass(this.copy, from, one);
    for (const k of [1, 0.5]) { this.dir.value.set(k * r / 5 / one.width, 0); this.pass(this.blur, one.texture, two); this.dir.value.set(0, k * r / 5 / one.height); this.pass(this.blur, two.texture, one); }
  }
  render() {
    const v = this.view, gl = v.gl, cam = v.camera;
    const sm = v.sprites.material, wm = v.walls.material; if (!this.look) v.sprites.material = this.coder;
    gl.setRenderTarget(this.raw); gl.render(v.scene, cam); v.sprites.material = sm;
    if (this.look) {   // the same scene again, very cheaply, to learn what each pixel shows
      const bg = gl.getClearColor(this.bg ??= new THREE.Color());
      v.sprites.material = this.marker; v.walls.material = this.wallMark; v.ground.visible = false; gl.setClearColor(0x000000, 0);
      gl.setRenderTarget(this.marks); gl.render(v.scene, cam);
      v.sprites.material = sm; v.walls.material = wm; v.ground.visible = true; gl.setClearColor(bg, 1);
    }
    this.u.VP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.u.IVP.value.copy(this.u.VP.value).invert();
    if (this.chain.some((s) => s.glow)) { this.pass(this.lamps, this.raw.texture, this.g2); this.soften(this.g2.texture, this.g1, this.s2, 9); }
    let from = this.raw.texture; const light = v.lights?.style;
    if (light) {   // light the frame first, so a look is drawn over the lit picture
      v.lights.gather(this.lamp, this.shade, this.spare); this.u.K.value = 1; this.pass(v.lights.pass, from, this.look ? this.lit : null); if (!this.look) return;
      from = this.u.tRaw.value = this.lit.texture;
    }
    this.chain.forEach((s, i) => {
      if (s.soft) this.soften(from, this.s1, this.s2, s.soft);
      const last = i === this.chain.length - 1, to = last ? null : i % 2 ? this.b : this.a;
      this.u.K.value = last ? this.amount : 1; this.pass(s.mat, from, to); from = to?.texture;
    });
    this.u.K.value = 1; this.u.tRaw.value = this.raw.texture; gl.setRenderTarget(null);
  }
}
