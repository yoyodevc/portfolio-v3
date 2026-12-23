import { COLS, ROWS } from './cloth.ts';
import { LONG, MIDDLE, WAVES } from './waves.ts';

// Everything that runs on the graphics card. No textures are downloaded: the sky, the water, the
// cloth and the paint are all worked out per pixel.

const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }`;

// Far things fade into the air near the horizon, and bright linear colour is rolled off gently.
const AIR = `
uniform vec3 low, eye; uniform float haze;
vec3 finish(vec3 lit, vec3 at){ lit=lit/(1.+max(vec3(0.),lit-.72)*.62); vec3 c=pow(max(lit,0.),vec3(.4545)); return mix(c,low,1.-exp(-max(length(at-eye)-30.,0.)*haze)); }`;

// ---------- Sky and water, one triangle over the whole screen ----------
export const SEA_V = `#version 300 es
out vec2 p; void main(){ p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(p,1.,1.); }`;

export const SEA_F = (waves = WAVES) => `#version 300 es
precision highp float; precision highp int; in vec2 p; out vec4 o;
uniform vec3 eye, right, up, ahead; uniform vec2 lens; uniform mat4 vp; uniform sampler2D mirror; uniform vec2 size;
uniform vec3 low, high, near, deep, glow, sun; uniform float disc, stars, lamp, t, wind, cover, phase, haze, calm, drift;
uniform sampler2D depths; uniform vec4 isle; uniform float ashore; uniform vec4 hulls[8]; uniform vec2 turns[8]; uniform int hullCount; uniform vec4 rings[6];
${NOISE}
vec3 sky(vec3 d, float full){
  float y=max(d.y,0.), k=1.-exp(-y*4.4); vec3 c=mix(low,high,pow(k,.86));
  float s=clamp(dot(d,sun),-1.,1.), a=acos(s); c=mix(c,glow,disc*(.60*exp(-a*a*26.)+.16*exp(-a*3.2))*(1.-stars*.62));
  if(full<.5) return c;
  if(stars>.01){ vec2 g=vec2(atan(d.x,-d.z),asin(d.y))*62.; vec2 id=floor(g), f=fract(g)-.5; float h=hash(id); f-=(vec2(hash(id+3.),hash(id+9.))-.5)*.7;
    float band=fbm(vec2(g.x*.05+g.y*.035,g.y*.05-g.x*.02)); c+=stars*step(.86-.10*band,h)*(.65+.35*sin(t*(1.+h*2.)+h*40.))*smoothstep(.10,.0,length(f))*(.35+(h-.8)*4.)*smoothstep(0.,.10,y);
    c+=stars*vec3(.10,.12,.22)*smoothstep(.35,.9,band)*smoothstep(0.,.2,y)*.55; }
  // the disc: a plain sun by day, the moon with tonight's phase by night
  float R=mix(.030,.036,stars)*mix(.72,1.,clamp(lens.x/lens.y*1.4-.3,0.,1.)), e=lens.y*2./size.y;
  if(a<R*1.2){ vec3 m=glow; if(stars>.3){ vec3 ax=normalize(cross(sun,vec3(.45,1.,0.))), ay=cross(ax,sun); vec2 q=vec2(dot(d,ax),dot(d,ay))/R; vec3 n=vec3(q,sqrt(max(0.,1.-dot(q,q)))); float f=6.2832*phase; float lit=smoothstep(-.10,.16,dot(n,vec3(sin(f),0.,-cos(f)))); float mare=smoothstep(.42,.66,fbm(q*1.7+4.)); m=max(c,mix(vec3(0.),vec3(.97,.97,1.)*(1.-.17*mare),lit)); } else m=mix(glow,vec3(1.),.65); c=mix(c,m,disc*smoothstep(R+e,R-e,a)); }
  // high thin cloud, then banks of it standing on the horizon
  vec3 bright=mix(mix(glow,vec3(1.),.35),low*1.12,.72*smoothstep(0.,.22,stars)), dim=mix(low,high,.42);
  vec2 q=d.xz/(d.y+.10)*.55+vec2(t*.010+drift,0.); float f1=fbm(q), f2=fbm(q+vec2(sun.x*.35,-.12)); float m1=smoothstep(.66-cover*.40,.92-cover*.30,f1);
  c=mix(c,mix(dim,bright,clamp(.55+(f1-f2)*2.6,0.,1.)),m1*(.50+.40*cover)*smoothstep(.02,.12,y)*(1.-stars*.72));
  float az=atan(d.x,-d.z)+t*.0012+drift*.1; vec2 u=vec2(az*5.2,y*13.); float tower=noise(vec2(az*3.1+2.,1.5))*.62+noise(vec2(az*8.+7.,4.))*.38; float roof=.016+(.10+.26*cover)*tower*tower*1.7;
  float b0=fbm(u*1.5), b1=fbm(u*1.5+vec2(sun.x*.5+.22,.42)); float body=smoothstep(.0,.13,b0-.27-.40*smoothstep(.10,1.,y/roof)); float shade=clamp(.52+(b0-b1)*2.5+.30*y/roof,0.,1.);
  c=mix(c,mix(mix(low,dim,.55),mix(bright,low,.10),shade),body*step(y,roof*1.4)*(.92-stars*.55));
  // islands
  float r1=.0045+.020*fbm(vec2(az*2.3+3.,2.))*smoothstep(-.9,.2,az), r2=.0015+.012*fbm(vec2(az*6.+9.,5.));
  c=mix(c,mix(low,near,.34),smoothstep(e,-e,d.y-r1)); c=mix(c,mix(low,near,.62),smoothstep(e,-e,d.y-r2));
  return c; }
${waves}
#ifdef XRAY
const vec3 BASE=vec3(.018,.040,.115);
float line(float v, float w, float px){ float d=.5-abs(fract(v)-.5); return (1.-smoothstep(w,w+px*1.2,d))*smoothstep(.45,.12,px); }
vec3 plan(vec3 d, float e){ // the sky as a chart: a line for every ten degrees, and a ring around the sun or the moon
  float az=atan(d.x,-d.z)*5.7296, el=asin(clamp(d.y,-1.,1.))*5.7296, px=e*5.7296; vec3 c=mix(BASE*1.6,BASE*.6,smoothstep(0.,.5,d.y));
  c+=vec3(.10,.22,.42)*max(line(az,0.,px/max(sqrt(1.-d.y*d.y),.1)),line(el,0.,px))*.55; float a=acos(clamp(dot(d,sun),-1.,1.)); c+=vec3(1.,.76,.10)*(smoothstep(e*1.6,0.,abs(a-.036))+smoothstep(e*1.4,0.,abs(a-.052))*.4); return c; }
vec3 chart(vec3 P, vec3 wv, vec2 g, float stir, float foam, float far, float foot, float e, vec4 im){ // the water as numbers: a grid of one metre, height as brightness, the wake in orange
  vec2 px=abs(right.xz)*far*e+abs(normalize(ahead.xz+1e-5))*foot; float h=clamp(wv.x*1.5,0.,1.); vec3 c=mix(BASE,vec3(.02,.16,.38),h*h);
  float m1=max(line(P.x,.0,px.x),line(P.z,.0,px.y)), m5=max(line(P.x*.2,.0,px.x*.2),line(P.z*.2,.0,px.y*.2)); c+=vec3(.05,.42,.62)*(m1*.42+m5*.55)*(.35+h);
  c+=vec3(1.,.42,.06)*smoothstep(.004,.12,abs(stir))*1.0+vec3(.8,.9,1.)*clamp(foam,0.,1.)*.28; c+=vec3(g.x,length(g),g.y)*.05; c=mix(c,im.rgb/max(im.a,.01)*vec3(.5,.8,1.),im.a*.28); return mix(c,BASE*1.6,1.-exp(-far*.006)); }
#endif
#ifdef SAILING
uniform float swell; uniform sampler2D ripples; uniform vec3 pool; // the middle of the simulated water, and its width
float rise(vec3 at, float far){ return (waves(at.xz+vec2(-t*.35,0.),.001,${LONG}).x-${MIDDLE})*swell*exp(-far*.012); }
#endif
void main(){
  vec3 d=normalize(ahead+right*p.x*lens.x+up*p.y*lens.y); float e=lens.y*2./size.y;
  vec3 above=vec3(0.);
#ifdef XRAY
  if(d.y>-e) above=plan(d,e);
#else
  if(d.y>-e) above=sky(normalize(vec3(d.x,max(d.y,0.),d.z)),1.);
#endif
#ifdef SAILING
  gl_FragDepth=1.;
#endif
  if(d.y>e*.5){ o=vec4(above,1.); return; }
  float fall=max(-d.y,1e-4), far=eye.y/fall;
#ifdef SAILING
  // The long waves have real height: walk down the line of sight until it dips under one of them.
  float from=max((eye.y-.45*swell)/fall,.3), to=(eye.y+${MIDDLE.toFixed(2)}*swell)/fall;
  if(from<170.){ float was=from, gap=.45*swell; far=to; for(int i=1;i<=10;i++){ float k=mix(from,to,float(i)/10.); vec3 Q=eye+d*k; float over=Q.y-rise(Q,k); if(over<0.){ far=mix(was,k,gap/(gap-over)); break; } was=k; gap=over; } }
#endif
  vec3 P=eye+d*far;
#ifdef SAILING
  vec4 seen=vp*vec4(P,1.); gl_FragDepth=clamp(seen.z/seen.w*.5+.5,0.,1.);
#endif
  float foot=far*e/sqrt(fall);
  vec3 wv=waves(P.xz+vec2(-t*.35,0.),foot,15); vec2 g=wv.yz*(.55+.75*wind)*(1.-calm*.45);
  float foam=0.;
  for(int i=0;i<6;i++){ vec4 r=rings[i]; if(r.w<=0.) continue; vec2 v=P.xz-r.xy; float l=length(v), age=r.z, x=l-age*2.6; g+=v/max(l,.01)*sin(x*7.)*exp(-x*x*2.4)*exp(-age*.95)*r.w; }
#ifdef SAILING
  vec2 spot=(P.xz-pool.xy)/pool.z+.5; float tx=1./512., stir=0.;
  if(min(spot.x,spot.y)>0.&&max(spot.x,spot.y)<1.){ vec3 rc=textureLod(ripples,spot,0.).rgb; stir=rc.r;
    vec2 tilt=vec2(textureLod(ripples,spot+vec2(tx,0.),0.).r-textureLod(ripples,spot-vec2(tx,0.),0.).r,textureLod(ripples,spot+vec2(0.,tx),0.).r-textureLod(ripples,spot-vec2(0.,tx),0.).r)/(2.*tx*pool.z); g+=tilt*1.15; wv.x+=rc.r*1.6;
    float lace=1.-abs(fbm(P.xz*1.5+vec2(-t*.12,t*.05))*2.-1.), fine=fbm(P.xz*4.6+vec2(t*.10,9.)), body=lace*.6+fine*.5; foam+=smoothstep(1.06-rc.b*.62,1.26-rc.b*.50,body)*smoothstep(.02,.4,rc.b)*.95; } // a net of bubbles that thins out
#endif
  for(int i=0;i<hullCount;i++){ vec4 h=hulls[i]; vec2 v=(P.xz-h.xy)/h.z; vec2 l=vec2(v.x*turns[i].x-v.y*turns[i].y,v.x*turns[i].y+v.y*turns[i].x);
    if(abs(l.y)>2.6||l.x<-1.2||l.x>7.) continue;
    float wide=.155*pow(max(1.-l.x*l.x,0.),.55), side=abs(l.y)-wide;
#ifdef SAILING
    if(abs(l.x)<.94&&side<-.012) gl_FragDepth=1.; // no water inside a boat
#endif
    float n=fbm(P.xz*vec2(2.6,3.4)+vec2(-t*1.3,0.));
    foam+=smoothstep(.055,.0,abs(side))*step(abs(l.x),1.)*smoothstep(.42,.66,n)*.75;
#ifndef SAILING
    float b=l.x-.55; if(b>0.){ float arm=abs(abs(l.y)-(.10+b*.20)); foam+=smoothstep(.05+b*.05,.0,arm)*exp(-b*.75)*smoothstep(.40,.62,n)*.8; foam+=smoothstep(.12+b*.10,0.,abs(l.y))*exp(-b*.9)*smoothstep(.50,.68,n)*.5; }
#endif
  }
  vec3 n=normalize(vec3(-g.x,1.,-g.y)), r=reflect(d,n); r.y=abs(r.y);
  float fres=.02+.98*pow(1.-clamp(dot(n,-d),0.,1.),5.);
  vec3 base=mix(near,deep,smoothstep(.0,.30,fall)); base*=.86+wv.x*.42; base+=near*pow(clamp(wv.x*1.25,0.,1.),3.)*.20*(1.-stars*.6);
  // around the island: clear water over pink sand and reef, then a line of foam where it meets the beach
  vec2 chart_=(P.xz-isle.xy)/isle.zw; float shoal=0.;
  if(ashore>.5&&min(chart_.x,chart_.y)>0.&&max(chart_.x,chart_.y)<1.){ float deepn=9.-textureLod(depths,chart_,0.).r*12.75+wv.x*.25; shoal=exp(-max(deepn,0.)*.50)*smoothstep(8.4,5.,deepn);
    float bright=dot(low,vec3(.3,.5,.2))*(1.-stars*.62), reef=smoothstep(.50,.66,fbm(P.xz*.11+5.))*smoothstep(.5,1.6,deepn); vec3 clear=mix(vec3(1.,.74,.70),vec3(.22,.80,.76),smoothstep(-.1,1.5,deepn)); clear=mix(clear,vec3(.10,.42,.46),reef*.6);
    base=mix(base,clear*bright*(.82+wv.x*.5),shoal*.92); float surf=deepn+.30*sin(t*.55+P.x*.12)+.35*(fbm(P.xz*.5)-.5); foam+=smoothstep(.42,.12,abs(surf-.22))*smoothstep(.30,.55,fbm(P.xz*1.4+vec2(t*.2,0.)))*.9; }
  vec3 c=mix(base,sky(r,0.),clamp(fres*.62,0.,.70)*(1.-shoal*.45)*mix(1.,.55,calm*smoothstep(.02,.12,fall)));
  // boats in the water: follow the reflected ray a little way and look that spot up in the mirrored picture
  vec3 q=P+r*clamp(far*.30,1.2,16.); vec4 m=vp*vec4(q.x,-q.y,q.z,1.); vec2 uv=m.xy/m.w*.5+.5; vec4 im=texture(mirror,clamp(uv,.001,.999));
#ifdef SAILING
  vec2 soft=vec2(2.4,5.)/size*mix(1.,.2,smoothstep(6.,60.,far))*(size.y/900.), cross_=vec2(-soft.x,soft.y); im=im*.2+.2*(texture(mirror,clamp(uv+soft,.001,.999))+texture(mirror,clamp(uv-soft,.001,.999))+texture(mirror,clamp(uv+cross_,.001,.999))+texture(mirror,clamp(uv-cross_,.001,.999))); // rough water, softer picture
#endif
 
  float keep=mix(.90,.60,smoothstep(.02,.22,fall))*(1.-calm*smoothstep(.03,.16,fall)); c=mix(c,im.rgb/max(im.a,.01)*vec3(.90,.94,1.),im.a*keep);
  // the sun or the moon on the water
  vec2 rh=normalize(r.xz), sh=normalize(sun.xz); float side=rh.x*sh.y-rh.y*sh.x, rise=r.y-sun.y; float spark=exp(-side*side*mix(150.,900.,smoothstep(3.,60.,far))-rise*rise*mix(60.,16.,smoothstep(3.,40.,far)))*step(0.,dot(rh,sh)); spark=spark*smoothstep(.15,.75,wv.x*.55+.5*noise(P.xz*vec2(1.4,2.6)+vec2(-t*.9,t*.4)))*1.25+pow(max(dot(r,sun),0.),40.)*.10;
  c=mix(c,mix(glow,vec3(1.),.4),clamp(spark*disc*(1.-.35*stars),0.,1.)*(1.-calm*smoothstep(.05,.2,fall)));
  c+=smoothstep(.17,.30,length(g))*smoothstep(.30,.62,wv.x)*(.10+.10*wind)*mix(vec3(1.),glow,.4)*(1.-stars*.7);
  c=mix(c,mix(vec3(1.),low,.35)*(1.-stars*.55),clamp(foam,0.,.85)*exp(-far*.012));
  c=mix(c,low,(1.-exp(-far*haze*1.15))*.86);
#ifdef XRAY
  c=chart(P,wv,g,stir,foam,far,foot,e,im);
#endif
  o=vec4(mix(c,above,smoothstep(-e*.5,e*.5,d.y)),1.); }`;

// Boom, yard and sail turn about the mast.
const SWING = `const vec3 MAST=vec3(-.13,0.,-.035);
vec3 swing(vec3 p){ vec2 h=p.xz-MAST.xz; float c=cos(boom), s=sin(boom); return vec3(MAST.x+h.x*c-h.y*s,p.y,MAST.z+h.x*s+h.y*c); }`;

// ---------- Hull, outriggers, mast, bamboo and rope ----------
export const RIG_V = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; layout(location=3) in vec2 m; layout(location=4) in float k; uniform mat4 vp, model; uniform float boom; out vec3 vn, vc, at; out vec2 paint;
#ifdef XRAY
out vec3 side;
#endif
${SWING}
void main(){ vec3 q=mix(p,swing(p),k); vec4 w=model*vec4(q,1.); at=w.xyz; vn=mat3(model)*(k>.5?swing(n+MAST)-MAST:n);
#ifdef XRAY
  int e=gl_VertexID%3; side=vec3(e==0,e==1,e==2);
#endif
  vc=c; paint=m; gl_Position=vp*w; }`;
export const RIG_F = `#version 300 es
precision highp float; in vec3 vn, vc, at; in vec2 paint; out vec4 o; uniform vec3 trim[3], ambient, key, from; uniform float lamp, t, dive;
#ifdef XRAY
in vec3 side;
#endif
${NOISE}${AIR}
void main(){ if(at.y<.015*sin(at.x*3.+t*2.)-dive) discard; vec3 c=vc;
#ifdef XRAY
  vec3 w3=fwidth(side); float edge3=min(min(side.x/w3.x,side.y/w3.y),side.z/w3.z), wire=1.-smoothstep(.4,1.3,edge3); if(wire<.06) discard; // only the edges of the triangles
  o=vec4(mix(vec3(.03,.06,.16),paint.x>=0.?vec3(.45,.86,1.):vec3(1.,.80,.32),wire),1.);
#else
  if(paint.x>=0.){ float v=paint.y, w=fwidth(v), k=paint.x*30., tri=1.-abs(fract(k)-.5)*2., edge=.235+.225*tri; // a row of points along the band
    c=trim[0]; c=mix(c,trim[1],smoothstep(-w,w,v-.20)); c=mix(c,trim[0],smoothstep(-w,w,v-.235)*smoothstep(w*1.4,-w*1.4,v-edge)); c=mix(c,trim[0],smoothstep(-w,w,v-.49)); c=mix(c,trim[2],smoothstep(-w,w,v-.52)); }
  vec3 n=normalize(vn), v=normalize(eye-at); if(dot(n,v)<0.) n=-n; vec3 l=normalize(from);
  float dif=smoothstep(-.35,1.,dot(n,l)), rim=pow(1.-max(dot(n,v),0.),3.);
  vec3 lit=c*(ambient*1.12+key*dif*1.02)+rim*key*.10; lit+=c*vec3(1.,.56,.22)*lamp*.42*exp(-max(at.y-.2,0.)*.5);
  float ca=abs(noise(at.xz*2.2+vec2(t*.7,at.y*5.))-noise(at.xz*2.2-vec2(t*.6,-at.y*5.+3.))); lit+=c*key*smoothstep(.16,.0,ca)*exp(-at.y*2.4)*.30; // light thrown up by the water
  lit+=pow(max(dot(reflect(-l,n),v),0.),40.)*key*.16; o=vec4(finish(lit,at),1.);
#endif
}`;

// ---------- Sail ----------
// The nearest boats carry a simulated cloth (see cloth.ts) in the texture "sheet". The rest use a formula.
export const SAIL_V = `#version 300 es
layout(location=0) in vec2 uv; uniform mat4 vp, model; uniform vec3 corner[4]; uniform sampler2D sheet; uniform float simulated, seed, t, wind, boom, turned; out vec2 q; out vec3 at, vn, vt; // turned: how far the belly has gone over to the other side
#ifdef XRAY
out float strain;
#endif
${NOISE}${SWING}
vec3 moved(vec2 s){ if(simulated>.5){ ivec2 z=textureSize(sheet,0); vec2 g=s*vec2(z-1); ivec2 i=ivec2(floor(g)); vec2 f=g-vec2(i); vec3 sum=vec3(0.); // a smooth curve through the simulated points
    vec4 bx=vec4((1.-f.x)*(1.-f.x)*(1.-f.x),3.*f.x*f.x*f.x-6.*f.x*f.x+4.,-3.*f.x*f.x*f.x+3.*f.x*f.x+3.*f.x+1.,f.x*f.x*f.x)/6.; vec4 by=vec4((1.-f.y)*(1.-f.y)*(1.-f.y),3.*f.y*f.y*f.y-6.*f.y*f.y+4.,-3.*f.y*f.y*f.y+3.*f.y*f.y+3.*f.y+1.,f.y*f.y*f.y)/6.;
    for(int b=0;b<4;b++) for(int a=0;a<4;a++){ ivec2 k=i+ivec2(a-1,b-1), h=clamp(k,ivec2(0),z-1); vec3 v=texelFetch(sheet,h,0).xyz; vec2 over=vec2(k-h); if(over!=vec2(0.)){ ivec2 back=clamp(2*h-k,ivec2(0),z-1); v=2.*v-texelFetch(sheet,back,0).xyz; } sum+=v*bx[a]*by[b]; } return sum; }
  float belly=pow(sin(3.1416*clamp(s.x*.92+.04,0.,1.)),.9)*pow(sin(3.1416*clamp(s.y*.88+.08,0.,1.)),.75)*(.17+.03*sin(t*.7+seed*30.));
  belly+=.016*s.x*sin(7.5*s.x-2.6*t+3.*s.y+seed*50.)+.030*(noise(vec2(s.x*2.2-t*.35+seed*9.,s.y*2.6+seed))-.5); return vec3(0.,0.,belly*(.7+.5*wind)*(1.-turned)); }
vec3 flat_(vec2 s){ return mix(mix(corner[0],corner[1],s.x),mix(corner[3],corner[2],s.x),s.y); }
vec3 place(vec2 s){ return swing(flat_(s)+moved(s)); }
void main(){ float e=.012; vec2 a=min(uv+vec2(e,0.),1.), b=max(uv-vec2(e,0.),0.), c=min(uv+vec2(0.,e),1.), d=max(uv-vec2(0.,e),0.); vec3 h=place(uv), du=place(a)-place(b), dv=place(c)-place(d);
#ifdef XRAY
  strain=max(length(du)/length(flat_(a)-flat_(b)),length(dv)/length(flat_(c)-flat_(d)));
#endif
  mat3 r=mat3(model); vec4 w=model*vec4(h,1.); q=uv; at=w.xyz; vt=normalize(r*du); vn=normalize(r*cross(du,dv)); gl_Position=vp*w; }`;

export const SAIL_F = `#version 300 es
precision highp float; precision highp int; in vec2 q; in vec3 at, vn, vt; out vec4 o;
uniform vec3 cols[12]; uniform float stops[12]; uniform int count, kind; uniform float seed, lamp, stitches, dive; uniform vec2 span;
#ifdef XRAY
in float strain;
#endif
 uniform vec3 ambient, key, through, from;
${NOISE}${AIR}
vec3 stripe(float u, out float seam){ vec3 c=cols[0]; seam=1e9; float w=fwidth(u)*.6; if(stitches>.5){ float k=u*stitches, f=fract(k); int i=int(mod(floor(k),float(count))); int j=int(mod(floor(k)+1.,float(count))); float a=fwidth(k); seam=min(f,1.-f)/stitches; return mix(cols[i],cols[j],smoothstep(1.-a,1.,f)); }
  for(int i=1;i<count;i++){ c=mix(c,cols[i],smoothstep(-w,w,u-stops[i])); seam=min(seam,abs(u-stops[i])); } return c; }
float creases(vec2 s){ vec2 a=vec2(s.x,1.-s.y), b=vec2(1.-s.x,s.y), c=s, d=1.-s; float k=sin(atan(a.y,a.x)*19.+seed*9.)*exp(-length(a)*2.6)+sin(atan(b.y,b.x)*17.+seed*18.)*exp(-length(b)*2.3); // pulled tight from the corners
  return k+.7*sin(atan(c.y,c.x)*21.+seed*30.)*exp(-length(c)*3.)+.8*sin(atan(d.y,d.x)*18.+seed*50.)*exp(-length(d)*2.6); }
void main(){ if(at.y<.02-dive) discard;
#ifdef XRAY
  // Every simulated thread, blue where it hangs loose and red where it pulls.
  vec2 n2=q*vec2(${COLS - 1}.,${ROWS - 1}.), px=fwidth(n2), l=.5-abs(fract(n2)-.5); float thread=max(1.-smoothstep(px.x*.4,px.x*1.4,l.x),1.-smoothstep(px.y*.4,px.y*1.4,l.y)); thread*=smoothstep(.6,.2,max(px.x,px.y));
  float pull=clamp((strain-1.005)*12.,0.,1.); vec3 heat=mix(mix(vec3(.10,.35,1.),vec3(.1,.95,.75),clamp(pull*2.,0.,1.)),mix(vec3(1.,.85,.2),vec3(1.,.18,.12),clamp(pull*2.-1.,0.,1.)),step(.5,pull));
  float k=mix(.26,1.,thread); o=vec4(heat*k*mix(.8,1.,thread),k);
#else
  float seam, w=fwidth(q.y); vec3 c=stripe(q.x,seam);
  if(kind==1){ float tri=abs(fract(q.x*7.)-.5)*2., edge=.80+.13*tri; c=mix(c,cols[count],smoothstep(-w,w,q.y-edge)); seam=min(seam,abs(q.y-edge)*.6); c=mix(c,cols[count+1],smoothstep(-w,w,q.y-.955)); } // points under the yard
  if(kind==2){ float d=q.y-(.12+.42*q.x), s2; vec3 c2=stripe(fract(q.x*.999+.5),s2); c=mix(c2,c,smoothstep(-w,w,d)); seam=min(min(seam,s2),abs(d)*.7); } // a lower panel cut on the diagonal
  vec3 n=normalize(vn), v=normalize(eye-at), tu=normalize(vt-n*dot(n,vt)), tv=cross(n,tu); if(dot(n,v)<0.){ n=-n; }
  vec2 e=vec2(.004,0.); float h=creases(q); vec2 g=vec2(creases(q+e.xy)-h,creases(q+e.yx)-h)/e.x*.011; float pk=exp(-seam*170.); g.y-=pk*.10*sin(q.y*260.); g.x-=pk*.05*sign(fract(q.x*40.)-.5); n=normalize(n-tu*g.x*.9-tv*g.y*.9);
  vec3 l=normalize(from); float dif=pow(smoothstep(-.25,1.,dot(n,l)),1.35), bk=pow(clamp(dot(n,normalize(vec3(.75,.15,.45))),0.,1.),3.);
  float slub=fbm(vec2(q.x*span.x*26.,q.y*span.y*240.))-.5, weave=sin(q.x*span.x*900.)*sin(q.y*span.y*900.)*.5;
  vec3 lit=c*(ambient+key*dif*.95)+c*c*bk*through; vec2 lp=(q-vec2(.36,-.04))*vec2(1.,1.15);
  lit+=(c*.75+c*c*.6)*vec3(1.,.60,.26)*lamp*(1.35*exp(-dot(lp,lp)*5.5)+.42*exp(-dot(lp,lp)*1.1))*(.8+.45*dif); // a lantern on deck, from below
  lit*=(1.+slub*.10+weave*.012)*(1.-pk*.20); lit+=pow(clamp(dot(reflect(-l,n),v),0.,1.),18.)*.05*key;
  float mast=smoothstep(.030,.004,abs(q.x-.40+.02*q.y))*bk; lit*=1.-mast*.25; float ed=min(min(q.x,1.-q.x)*span.x,min(q.y,1.-q.y)*span.y); lit*=1.-.22*smoothstep(.012,.0,abs(ed-.012));
  o=vec4(finish(lit,at),1.);
#endif
}`;

// ---------- The name, standing on the horizon ----------
export const NAME_V = `#version 300 es
layout(location=0) in vec2 uv; uniform mat4 vp; uniform vec3 corner[4]; out vec2 q; out vec3 at; void main(){ at=mix(mix(corner[0],corner[1],uv.x),mix(corner[3],corner[2],uv.x),uv.y); q=vec2(uv.x,1.-uv.y); gl_Position=vp*vec4(at,1.); }`;
export const NAME_F = `#version 300 es
precision highp float; in vec2 q; in vec3 at; out vec4 o; uniform sampler2D letters; uniform vec3 ink, eye; uniform float show; void main(){ float a=texture(letters,q).a*show; if(eye.y<0.) a*=.72*exp(-at.y*.17); if(at.y<0.||a<.004) discard; o=vec4(ink*a,a); }`;

// ---------- The crowd: one small light on the water for each student ----------
export const LIGHT_V = `#version 300 es
layout(location=0) in vec4 a; uniform mat4 vp; uniform vec3 eye, pal[6]; uniform float t, show, px, stars; out vec3 c; out float k;
void main(){ vec3 w=vec3(a.x+sin(t*.35+a.w*40.)*.35,.10+.07*sin(t*1.3+a.w*90.),a.y); float d=length(w-eye); vec4 v=vp*vec4(w,1.); float on=smoothstep(a.z,a.z+.12,show*1.12); float s=mix(.17,.46,stars)*(.6+.8*fract(a.w*17.)); gl_Position=v; gl_PointSize=max(s*px/d,1.)*step(.001,on);
  int i=int(fract(a.w*7.)*6.); c=mix(pal[i],mix(vec3(1.,.72,.34),vec3(1.,.88,.62),fract(a.w*31.)),stars); k=on*clamp(s*px/d,.25,1.)*(.75+.25*sin(t*(1.5+fract(a.w*9.)*2.)+a.w*70.)); }`;
export const LIGHT_F = `#version 300 es
precision highp float; in vec3 c; in float k; out vec4 o; uniform float stars; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=length(q); float core=smoothstep(mix(.75,.42,stars),mix(.45,.10,stars),d), halo=exp(-d*d*4.5)*stars*.6*smoothstep(1.,.6,d); float a=(core+halo)*k; o=vec4(mix(c,vec3(1.),core*mix(.15,.5,stars))*a,a*mix(1.,core,stars)); }`;

// ---------- The engine's own pictures, for the engine view ----------
export const SHOW_V = `#version 300 es
out vec2 q; void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1); gl_Position=vec4(q*2.-1.,0.,1.); }`;
export const SHOW_F = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D from; uniform int kind;
void main(){ vec4 v=texture(from,kind==1?vec2(q.x,1.-q.y):q); vec3 c=vec3(.018,.04,.115);
  if(kind==0) c=mix(c,v.rgb/max(v.a,.01),v.a); // the mirror
  if(kind==1){ c=mix(c,v.r>0.?vec3(1.,.55,.08):vec3(.05,.5,1.),clamp(abs(v.r)*9.,0.,1.)); c+=vec3(.9)*v.b*.55; } // the wake: up is orange, down is blue
  if(kind==2) c=clamp(.5+vec3(v.xy*7.,v.z*2.6-.25),0.,1.); // the cloth: each pixel is one point of the sail
  o=vec4(c,1.); }`;

// ---------- Great Santa Cruz Island (see island.ts) ----------
export const LAND_V = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; uniform mat4 vp; out vec3 at, vn, vc; void main(){ at=p; vn=n; vc=c; gl_Position=vp*vec4(p,1.); }`;
// Sand where the ground is low, wet and darker at the water, leaves and grass further up.
export const LAND_F = `#version 300 es
precision highp float; in vec3 at, vn, vc; out vec4 o; uniform vec3 ambient, key, from; uniform float lamp, t, dive;
${NOISE}${AIR}
void main(){ if(at.y<.0-dive) discard;
#ifdef XRAY
  float h=at.y*2., w=fwidth(h), ring=1.-smoothstep(.0,w*1.3,.5-abs(fract(h)-.5)); vec3 lines=mix(vec3(1.,.45,.62),vec3(.35,1.,.6),smoothstep(2.6,4.2,at.y)); o=vec4(mix(vec3(.03,.05,.13),vc.x<0.?lines:vec3(1.,.8,.3),vc.x<0.?ring*.9*smoothstep(1.2,.3,w):.6),1.); // a line for every half metre of height
#else
  vec3 n=normalize(vn), l=normalize(from), c=vc; float far=length(at-eye);
  if(vc.x<0.){ float grain=fbm(at.xz*.9), coral=fbm(at.xz*.16+3.), wash=.35+.22*sin(at.x*.12+t*.55)+.12*sin(at.z*.3-t*.8);
    vec3 dry=mix(vec3(.94,.54,.52),vec3(.98,.71,.67),grain), pink=mix(dry,vec3(.88,.31,.38),smoothstep(.40,.70,coral)*.55);
    // Close up it is white sand with crumbs of red coral and bits of shell; from the boat that mixes to pink.
    vec2 fine=fwidth(at.xz); float close=exp(-far*.045), clear=smoothstep(.09,.025,max(fine.x,fine.y)); if(close>.02){ float crumb=mix(.5,noise(at.xz*13.+at.zx*3.3),clear), bit=mix(.5,noise(at.xz*19.-at.zx*5.+7.),clear); vec3 sand=mix(vec3(.97,.80,.74),vec3(.90,.62,.58),fbm(at.xz*3.)); sand=mix(sand,vec3(.86,.36,.38),smoothstep(.62,.84,crumb)*.8); sand=mix(sand,vec3(1.),smoothstep(.74,.86,bit)); pink=mix(pink,sand,close*.85); } // white sand and red coral, more of it in some places
    pink*=mix(vec3(1.),vec3(1.02,.70,.80),smoothstep(70.,220.,far)); // the haze would wash it out
    c=mix(pink*vec3(.62,.55,.56),pink,smoothstep(wash-.12,wash+.35,at.y));
    float green=smoothstep(3.1,3.9,at.y+(fbm(at.xz*.22)-.5)*1.3); c=mix(c,mix(vec3(.13,.24,.05),vec3(.30,.38,.10),fbm(at.xz*.5)),green); }
  float dif=smoothstep(-.35,1.,dot(n,l)); vec3 lit=c*(ambient*1.15+key*dif*1.0); if(vc.x>=0.) lit+=c*vec3(1.,.55,.20)*lamp*2.6*smoothstep(4.6,2.,at.y); else lit+=c*vec3(1.,.5,.2)*lamp*.05;
  lit=lit/(1.+max(vec3(0.),lit-.72)*.62); vec3 k=pow(max(lit,0.),vec3(.4545)); o=vec4(mix(k,low,(1.-exp(-max(far-60.,0.)*haze*.62))),1.);
#endif
}`;
export const TREE_V = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; layout(location=3) in float k; layout(location=4) in vec4 where_; layout(location=5) in vec2 own;
uniform mat4 vp; uniform float t, wind, crown; out vec3 at, vn, vc; out float seed;
#ifdef XRAY
out vec3 side;
#endif
${NOISE}
void main(){ float s=sin(own.x), q=cos(own.x), high=where_.w; vec3 v=p; if(crown>.5) v*=vec3(1.15,.80,1.15)*(.78+.42*noise(p.xy*2.6+own.y*31.)+.18*noise(p.zy*5.+own.y*17.)); else v*=vec3(1.,.9+own.y*.2,1.);
  v=vec3(v.x*q-v.z*s,v.y,v.x*s+v.z*q); vn=vec3(n.x*q-n.z*s,n.y,n.x*s+n.z*q); float gust=sin(t*1.1+where_.x*.05+own.y*6.)*.5+.5*sin(t*2.7+own.y*40.); v+=vec3(-.6,0.,.75)*k*k*wind*(.05+.045*gust);
  vec3 w=where_.xyz+v*high; at=w; vc=c*(.72+.56*own.y); seed=own.y;
#ifdef XRAY
  int e=gl_VertexID%3; side=vec3(e==0,e==1,e==2);
#endif
  gl_Position=vp*vec4(w,1.); }`;
export const TREE_F = `#version 300 es
precision highp float; in vec3 at, vn, vc; in float seed; out vec4 o; uniform vec3 ambient, key, through, from; uniform float lamp, t, crown, dive;
#ifdef XRAY
in vec3 side;
#endif
${NOISE}${AIR}
void main(){ if(at.y<-dive) discard;
#ifdef XRAY
  vec3 w3=fwidth(side); float edge3=min(min(side.x/w3.x,side.y/w3.y),side.z/w3.z), wire=1.-smoothstep(.3,1.2,edge3); if(wire<.1) discard; o=vec4(vec3(.25,.95,.55)*wire*.8,1.);
#else
  vec3 n=normalize(vn), l=normalize(from), v=normalize(eye-at), c=vc; float far=length(at-eye);
  if(crown>.5){ float leaf=noise(at.xy*1.7+seed*9.)*.6+noise(at.zy*3.9)*.4; n=normalize(n+vec3(leaf-.5,(leaf-.5)*.6,.3-leaf*.6)*1.1); c*=.55+.95*leaf; } else if(dot(n,v)<0.) n=-n;
  float dif=smoothstep(-.4,1.,dot(n,l)), back=pow(clamp(dot(v,-l)*.5+.5,0.,1.),3.); vec3 lit=c*(ambient*mix(.75,1.2,n.y*.5+.5)+key*dif*.95+through*back*.35); lit+=c*vec3(1.,.5,.2)*lamp*.10*exp(-max(at.y-3.,0.)*.25);
  lit=lit/(1.+max(vec3(0.),lit-.72)*.62); vec3 k=pow(max(lit,0.),vec3(.4545)); o=vec4(mix(k,low,1.-exp(-max(far-60.,0.)*haze*.62)),1.);
#endif
}`;
