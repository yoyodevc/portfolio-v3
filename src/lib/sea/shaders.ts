import { COLS, ROWS } from './cloth.ts';
import { DRIFT, BEND, ROOF } from './clouds.ts';
import { LONG, MIDDLE, WAVES } from './waves.ts';

// Everything that runs on the graphics card. Almost nothing is downloaded: the sky, the water, the
// cloth and the paint are all worked out per pixel. Only the colours of the reef come from a picture.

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
uniform sampler2D reef; uniform float ashore; uniform vec4 hulls[8]; uniform vec2 turns[8]; uniform int hullCount; uniform vec4 rings[6];
${NOISE}${LAND}
uniform sampler2D skyA, skyB; uniform vec4 skies; uniform float turnover, clouds, soft;
// One of the pictures that clouds.ts makes, moved along to where the wind has taken the clouds since.
vec4 cloud(sampler2D s, vec3 d, float since, float span, float lod){ vec2 q=d.xz/max(d.y,.012)*1.5-vec2(${DRIFT[0].toFixed(5)},${DRIFT[1].toFixed(5)})*since; float el=atan(1.5,length(q)), az=atan(q.x,-q.y);
  el=mix(asin(clamp(d.y,0.,1.)),el,smoothstep(.0,.03,d.y)); float x=az/span+.5; if(x<0.||x>1.||el>${ROOF}) return vec4(0.); return textureLod(s,vec2(x,pow(el/${ROOF},${BEND})),lod)*smoothstep(${ROOF},${ROOF * 0.8},el); }
vec4 cloudy(vec3 d, float lod){ return mix(cloud(skyA,d,skies.x,skies.z,lod),cloud(skyB,d,skies.y,skies.w,lod),turnover)*clouds; }
// Sunlit white, shade in the colours of the sky around it, and a bright rim where the sun is behind.
vec3 cover_(vec3 c, vec3 d, vec4 k){ float late=disc*(1.-stars); vec3 lit=mix(mix(mix(glow,vec3(1.),.45),mix(glow,low,.30),late*.8),low*.80+.02,.85*smoothstep(0.,.22,stars)), grey=vec3(dot(mix(low,high,.50),vec3(.3,.5,.2))), dark=mix(mix(mix(low,high,.56),grey*vec3(.97,1.,1.06),mix(.45,.20,late)),near,mix(.05,.24,late))*mix(1.0,.88,late); dark=mix(dark,grey*vec3(1.02,.84,1.06),.55*late);
  float a=k.a, s=clamp(dot(d,sun),0.,1.), rim=disc*(.22*pow(s,14.)+.5*pow(s,90.))*a*(1.-a)*1.9; vec3 e=dark*k.g+(lit-dark*.80)*k.r*1.12+low*k.b; return c*(1.-a)+min(e,vec3(a))+glow*rim*(1.-stars*.4); }
vec3 sky(vec3 d, float full){
  float y=max(d.y,0.), k=1.-exp(-y*4.4); vec3 c=mix(low,high,pow(k,.86));
  float s=clamp(dot(d,sun),-1.,1.), a=acos(s); c=mix(c,glow,disc*(.60*exp(-a*a*26.)+.16*exp(-a*3.2))*(1.-stars*.62));
  if(full<.5) return clouds>0.?cover_(c,d,cloudy(d,3.)):c; // in the water
  if(stars>.01){ vec2 g=vec2(atan(d.x,-d.z),asin(d.y))*62.; vec2 id=floor(g), f=fract(g)-.5; float h=hash(id); f-=(vec2(hash(id+3.),hash(id+9.))-.5)*.7;
    float band=fbm(vec2(g.x*.05+g.y*.035,g.y*.05-g.x*.02)); c+=stars*step(.86-.10*band,h)*(.65+.35*sin(t*(1.+h*2.)+h*40.))*smoothstep(.10,.0,length(f))*(.35+(h-.8)*4.)*smoothstep(0.,.10,y);
    c+=stars*vec3(.10,.12,.22)*smoothstep(.35,.9,band)*smoothstep(0.,.2,y)*.55; }
  // the disc: a plain sun by day, the moon with tonight's phase by night
  float R=mix(.030,.036,stars)*mix(.72,1.,clamp(lens.x/lens.y*1.4-.3,0.,1.)), e=lens.y*2./size.y;
  if(a<R*1.2){ vec3 m=glow; if(stars>.3){ vec3 ax=normalize(cross(sun,vec3(.45,1.,0.))), ay=cross(ax,sun); vec2 q=vec2(dot(d,ax),dot(d,ay))/R; vec3 n=vec3(q,sqrt(max(0.,1.-dot(q,q)))); float f=6.2832*phase; float lit=smoothstep(-.10,.16,dot(n,vec3(sin(f),0.,-cos(f)))); float mare=smoothstep(.42,.66,fbm(q*1.7+4.)); m=max(c,mix(vec3(0.),vec3(.97,.97,1.)*(1.-.17*mare),lit)); } else m=mix(glow,vec3(1.),.65); c=mix(c,m,disc*smoothstep(R+e,R-e,a)); }
  // high thin cloud, and in front of it the big ones
  vec3 bright=mix(mix(glow,vec3(1.),.35),low*1.12,.72*smoothstep(0.,.22,stars)), dim=mix(low,high,.42);
  vec2 q=d.xz/(d.y+.10)*.55+vec2(t*.010+drift,0.); float f1=fbm(q), m1=smoothstep(.66-cover*.40,.92-cover*.30,f1);
  if(m1>0.){ float f2=fbm(q+vec2(sun.x*.35,-.12)); c=mix(c,mix(dim,bright,clamp(.55+(f1-f2)*2.6,0.,1.)),m1*(.34+.30*cover)*smoothstep(.02,.12,y)*(1.-stars*.72)); }
  if(clouds>0.){ vec4 k=cloudy(d,soft); if(k.a>.003){ // the picture is soft, so wear its edges down with something finer
      vec2 w=vec2(atan(d.x,-d.z),asin(y))*95.; float a=k.a, worn=a<.996?clamp(a-(fbm(w*.55+4.)*.75+noise(w*1.9)*.25-.42)*1.5*a*(1.-a),0.,1.):a; c=cover_(c,d,k*(worn/max(a,.001))); } }
  // islands, all of them low
  if(d.y<.026+e){ float az=atan(d.x,-d.z);
  float r1=.0045+.020*fbm(vec2(az*2.3+3.,2.))*smoothstep(-.9,.2,az), r2=.0015+.012*fbm(vec2(az*6.+9.,5.)), ends=smoothstep(3.1,2.5,abs(az)); r1*=ends; r2*=ends; // open sea straight behind
  c=mix(c,mix(low,near,.34),smoothstep(e,-e,d.y-r1)); c=mix(c,mix(low,near,.62),smoothstep(e,-e,d.y-r2)); }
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
    // Along the hull, along both arms of the wake, and between them. Only there is it worth working out the bubbles.
    float skin=smoothstep(.055,.0,abs(side))*step(abs(l.x),1.), arms=0., wash=0.;
#ifndef SAILING
    float b=l.x-.55; if(b>0.){ arms=smoothstep(.05+b*.05,.0,abs(abs(l.y)-(.10+b*.20)))*exp(-b*.75); wash=smoothstep(.12+b*.10,0.,abs(l.y))*exp(-b*.9); }
#endif
    if(skin+arms+wash<.002) continue;
    float n=fbm(P.xz*vec2(2.6,3.4)+vec2(-t*1.3,0.)); foam+=skin*smoothstep(.42,.66,n)*.75+arms*smoothstep(.40,.62,n)*.8+wash*smoothstep(.50,.68,n)*.5;
  }
  vec3 n=normalize(vec3(-g.x,1.,-g.y)), r=reflect(d,normalize(mix(n,vec3(0.,1.,0.),.45*smoothstep(30.,140.,far)))); r.y=abs(r.y);
  float fres=.02+.98*pow(1.-clamp(dot(n,-d),0.,1.),5.);
  vec3 base=mix(near,deep,smoothstep(.0,.30,fall)); base*=.86+wv.x*.42; base+=near*pow(clamp(wv.x*1.25,0.,1.),3.)*.20*(1.-stars*.6);
  // Around the island the satellite saw how the water changes colour over sand and reef. Close to the beach the bottom shines through, and small waves run up it.
  vec2 on=(P.xz-isle.xy)/isle.zw; float shoal=0.;
  if(ashore>.5&&min(on.x,on.y)>0.&&max(on.x,on.y)<1.){ vec3 seen_=textureLod(reef,on,0.).rgb; seen_*=seen_/3.2; vec2 rim=smoothstep(0.,.08,on)*smoothstep(1.,.92,on); float s=inland(P.xz), day=dot(low,vec3(.3,.5,.2))*(1.-stars*.72);
    float sand=smoothstep(.055,.16,seen_.g)*rim.x*rim.y, deepn=-rise(s)+wv.x*.25*smoothstep(-2.,-16.,s); vec3 tint=pow(max(seen_/vec3(.30,.26,.27),0.),vec3(.62)); base=mix(base,tint*vec3(.62,1.02,.98)*day,sand*.85*smoothstep(-2.,-24.,s));
    if(s>-60.){ shoal=exp(-max(deepn,0.)*.62)*smoothstep(-60.,-26.,s); float weed=smoothstep(.52,.66,fbm(P.xz*.13+5.))*smoothstep(.6,1.4,deepn); vec3 clear=mix(vec3(.90,.70,.62),vec3(.34,.78,.72),smoothstep(-.05,1.1,deepn)); clear=mix(clear,vec3(.13,.36,.33),weed*.6);
    float lace=noise(P.xz*1.7+vec2(t*.3,t*.2)), web; vec2 w1=P.xz*.9+vec2(noise(P.xz*.7+t*.3),noise(P.zx*.7-t*.25))*1.3; web=pow(1.-abs(2.*noise(w1+t*.2)-1.),6.)*.7+pow(1.-abs(2.*noise(w1*1.7-t*.27+9.)-1.),7.)*.6; base=mix(base,clear*day*(.86+wv.x*.4+web*.22*smoothstep(.1,.5,deepn)),shoal*.95);
    if(s>-26.){ float run=.55+.30*sin(P.x*.11+t*.5)+.16*sin(P.z*.23-t*.7), edge=smoothstep(1.5,.15,abs(s+.9-run)), roll=fract(s*.085-t*.075+.10*sin(P.x*.031+P.z*.024)+fbm(P.xz*.035)*.45), crest=smoothstep(.0,.025,roll)*smoothstep(.13,.03,roll)*smoothstep(-26.,-9.,s)*smoothstep(-1.,-4.,s)*smoothstep(.38,.62,fbm(P.xz*.06+t*.04));
    foam+=edge*smoothstep(.25,.6,lace+.25)*.85+crest*(.35+.65*smoothstep(.35,.6,fbm(P.xz*1.9)))*.8; } } }
  vec3 c=mix(base,sky(r,0.),clamp(fres*.62,0.,.70)*(1.-shoal*.35)*mix(1.,.55,calm*smoothstep(.02,.12,fall)));
  // boats in the water: follow the reflected ray a little way and look that spot up in the mirrored picture
  vec3 q=P+r*clamp(far*.30,1.2,16.); vec4 m=vp*vec4(q.x,-q.y,q.z,1.); vec2 uv=m.xy/m.w*.5+.5; vec4 im=texture(mirror,clamp(uv,.001,.999));
#ifdef SAILING
  vec2 soft=vec2(2.4,5.)/size*mix(1.,.2,smoothstep(6.,60.,far))*(size.y/900.), cross_=vec2(-soft.x,soft.y); im=im*.2+.2*(texture(mirror,clamp(uv+soft,.001,.999))+texture(mirror,clamp(uv-soft,.001,.999))+texture(mirror,clamp(uv+cross_,.001,.999))+texture(mirror,clamp(uv-cross_,.001,.999))); // rough water, softer picture
#endif
  // Far off, a pixel holds many small waves that each mirror another height, so spread the picture up and down.
  if(far>18.){ float w=smoothstep(18.,75.,far); vec2 v=vec2(.0012,.0085)*w; vec4 all_=im; for(int i=1;i<=3;i++){ all_+=textureLod(mirror,clamp(uv+v*float(i),.001,.999),0.)+textureLod(mirror,clamp(uv-v*float(i),.001,.999),0.); } im=all_/7.; }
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

// The lie of the land: metres to the waterline from the map, the cusps of the beach, and the height that goes with it.
const LAND = `
uniform highp sampler2D survey; uniform vec4 isle;
float cusps(vec2 p){ return .9*sin(p.x*.13+p.y*.05)+.6*sin(p.x*.05-p.y*.17+1.7); }
float inland(vec2 p){ return textureLod(survey,(p-isle.xy)/isle.zw,0.).r+cusps(p); }
float rise(float s){ return s<0.?-1.5*(1.-exp(s/9.))+min(s+30.,0.)*.16:1.9*(1.-exp(-s/9.))+smoothstep(12.,26.,s)*.5; }`;
// Light on land: colours as they are up close, and only a little air in between.
const LIT = `
vec3 seen(vec3 lit, float far){ lit=lit/(1.+max(vec3(0.),lit-.72)*.62); return mix(pow(max(lit,0.),vec3(.4545)),low,1.-exp(-max(far-90.,0.)*haze*.42)); }`;

export const LAND_V = `#version 300 es
precision highp float; layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; uniform mat4 vp; out vec3 at, vn, vc; out float shore;
${LAND}
void main(){ at=p; vn=n; vc=c; shore=99.;
  if(c.x<0.){ shore=inland(p.xz); at.y=rise(shore)+p.y; vec2 e=vec2(2.,0.); vn=normalize(vec3(rise(inland(p.xz-e))-rise(inland(p.xz+e)),4.,rise(inland(p.xz-e.yx))-rise(inland(p.xz+e.yx)))); vc.y=p.y; }
  gl_Position=vp*vec4(at,1.); }`;
export const LAND_F = `#version 300 es
precision highp float; in vec3 at, vn, vc; in float shore; out vec4 o; uniform vec3 ambient, key, from; uniform float lamp, t, dive, stars; uniform sampler2D reef; uniform vec4 isle;
${NOISE}${AIR}${LIT}
void main(){ if(at.y<-min(dive,.25)) discard; bool built=vc.x>=0.; float far=length(at-eye);
#ifdef XRAY
  float h=at.y*2., w=fwidth(h), ring=1.-smoothstep(.0,w*1.3,.5-abs(fract(h)-.5)); vec3 lines=mix(vec3(1.,.45,.62),vec3(.35,1.,.6),smoothstep(14.,24.,shore)); o=vec4(built?vec3(.55,.45,.2):mix(vec3(.03,.05,.13),lines,ring*.9*smoothstep(1.2,.3,w)),1.); // a line for every half metre of height
#else
  vec3 n=normalize(vn), l=normalize(from), v=(eye-at)/far, c=vc, shine=vec3(0.); vec2 q=at.xz, px=fwidth(q); float fine=max(px.x,px.y), shade=1.;
  if(!built){
    // Sand of white shell and red coral. The coral is heavier than the shell, so the waves leave it in bands: pinkest where they turn around, paler up the beach.
    float a=fbm(q*.21), b=fbm(q*1.3+9.), run=.55+.30*sin(q.x*.11+t*.5)+.16*sin(q.y*.23-t*.7)+a*.6, wet=1.-smoothstep(run-.4,run+1.6,shore), s=shore+(a-.5)*3.4;
    float coral=smoothstep(1.2,.0,abs(s-2.2))*.80+smoothstep(1.4,.1,abs(s-5.4))*.5+smoothstep(1.0,.0,abs(s-8.6))*.42; coral=clamp(coral*(.55+.8*b)+.22*smoothstep(.45,.75,fbm(q*.07+3.)),0.,1.);
    vec3 pale=mix(vec3(.70,.47,.41),vec3(.80,.585,.52),b), pink=vec3(.74,.31,.30); c=mix(pale,pink,coral*.9); c=mix(c,c*vec3(1.02,.80,.82),smoothstep(60.,240.,far)); // over a distance the bands run together and the air takes some of the colour
    float near_=smoothstep(.07,.012,fine); if(near_>0.){ float g=noise(q*17.+q.yx*3.), r=noise(q*29.-q.yx*7.+4.); c=mix(c,vec3(.72,.20,.19),smoothstep(.70,.86,g)*near_*(.25+coral*.6)); c=mix(c,vec3(.97,.94,.90),smoothstep(.76,.9,r)*near_*.7); }
    // Ripples and footmarks up the beach, a line of dry weed and sticks where the last high tide stopped.
    float bump=smoothstep(.35,.05,fine)*(1.-wet); vec2 e=vec2(.18,0.); float h0=fbm(q*1.9), hx=fbm((q+e)*1.9), hz=fbm((q+e.yx)*1.9); n=normalize(n+vec3(h0-hx,0.,h0-hz)*2.2*bump);
    float weed=smoothstep(1.1,.1,abs(shore-10.6-(fbm(q*.16+20.)-.5)*5.))*smoothstep(.55,.85,noise(q*3.6)*.8+noise(q*.45)*.45); c=mix(c,vec3(.25,.16,.10),weed*.50);
    // Creepers and leaf litter under the first trees.
    float grow=smoothstep(12.5,18.,shore+(fbm(q*.35)-.5)*9.), leaf=noise(q*3.1)*.6+noise(q*7.)*.4; c=mix(c,mix(vec3(.13,.095,.05),vec3(.075,.13,.03),smoothstep(.42,.6,leaf)),grow*.92);
    shade=mix(1.,.45,smoothstep(12.,20.,shore)); c=mix(c,c*vec3(.50,.44,.44),wet*.9); float f=pow(1.-max(dot(n,v),0.),4.); shine=low*low*wet*(.10+.65*f);
    // Further in only the tops of the mangroves show, in the colours the satellite saw.
    float roof=smoothstep(44.,60.,shore); if(roof>0.){ vec3 top=textureLod(reef,(q-isle.xy)/isle.zw,0.).rgb; top*=top/3.2; float lump=fbm(q*.33)*.7+noise(q*1.3)*.3; c=mix(c,top*(.45+1.1*lump)*vec3(.9,1.,.7),roof); n=normalize(n+vec3(noise(q*.4)-.5,0.,noise(q*.4+7.)-.5)*1.4*roof); shade=mix(shade,1.,roof); }
  }
  if(built&&dot(n,v)<0.) n=-n;
  float dif=max(dot(n,l),0.)*.85+.15*max(dot(n,l)*.5+.5,0.); vec3 lit=c*(ambient*(.62+.38*n.y)*mix(shade,1.,.35)+key*dif*shade)+shine;
  lit+=c*vec3(1.,.52,.18)*lamp*(built?1.5*smoothstep(4.6,1.6,at.y):.03); o=vec4(seen(lit,far),1.);
#endif
}`;

// One tree of many: the shape is shared, and each has its own place, height, width and turn. Bushes are the same shape, sunk into the ground.
export const TREE_V = `#version 300 es
precision highp float; layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 uv; layout(location=3) in vec3 k; layout(location=4) in vec4 spot; layout(location=5) in vec4 own;
uniform mat4 vp; uniform float t, wind, flat_; uniform vec3 eye; out vec3 at, vn; out vec2 to; out vec4 kind; out float bark;
#ifdef XRAY
out vec3 side;
#endif
void main(){ float high=spot.w, a=own.x, seed=own.y, wide=own.z; bool palm=own.w>1.5; vec3 v=p; to=uv;
  if(own.w<.5) v.y=max((v.y-.22)*1.3,-.05);
  v.xz*=wide; if(flat_>.5){ vec2 d=normalize(eye.xz-spot.xz); if(seed>.5) v.x=-v.x; v.x*=palm?.86:1.06; vec3 m=n; v=vec3(d.y*v.x,v.y,-d.x*v.x); vn=vec3(d.y*m.x+d.x*m.z,m.y,-d.x*m.x+d.y*m.z); if(palm) to.x+=.5; }
  else { float s=sin(a), c=cos(a); if(palm){ v.x*=.5+seed; } v=vec3(v.x*c-v.z*s,v.y,v.x*s+v.z*c); vn=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c); }
  // The whole crown leans with the gust, and each twig shivers on its own.
  float gust=.55+.45*sin(t*.9-dot(spot.xz,vec2(-.030,.036))+seed); vec2 push=vec2(-.64,.768)*(k.x*k.x*(.012+.075*wind*gust)); float shiver=sin(t*(4.+seed*2.)+p.x*37.+p.z*29.)*.006*k.x*(.3+wind); v+=vec3(push.x+shiver,-dot(push,push)*1.5,push.y-shiver);
  at=spot.xyz+v*high; kind=vec4(own.w,seed,k.y,p.y); bark=k.z;
#ifdef XRAY
  int e=gl_VertexID%3; side=vec3(e==0,e==1,e==2);
#endif
  gl_Position=vp*vec4(at,1.); }`;
export const TREE_F = `#version 300 es
precision highp float; in vec3 at, vn; in vec2 to; in vec4 kind; in float bark; out vec4 o; uniform vec3 ambient, key, through, from; uniform float lamp, t, dive, flat_; uniform sampler2D leaves;
#ifdef XRAY
in vec3 side;
#endif
${NOISE}${AIR}${LIT}
void main(){ if(at.y<-dive) discard; vec4 a=texture(leaves,to);
#ifdef XRAY
  vec3 w3=fwidth(side); float edge3=min(min(side.x/w3.x,side.y/w3.y),side.z/w3.z), wire=1.-smoothstep(.3,1.2,edge3); if(wire<.1&&(bark>.5||a.a<.5)) discard; o=vec4(mix(vec3(.04,.22,.12),vec3(.25,.95,.55),wire)*(bark>.5?.4+wire*.5:1.),1.);
#else
  float far=length(at-eye), seed=kind.y, open=kind.z; vec3 n=normalize(vn), l=normalize(from), v=(eye-at)/far, c; float tone=1., edge=1.;
  if(bark>.5){ c=mix(vec3(.17,.135,.10),vec3(.30,.26,.21),noise(vec2(to.x*9.,at.y*2.3)))*(kind.x>1.5?1.:.62); if(kind.x>1.5) c*=.75+.25*smoothstep(.1,.5,abs(fract(at.y*3.1)-.5)*2.); }
  else { edge=clamp((a.a-.42)/max(fwidth(a.a),.001)+.5,0.,1.); if(edge<.12) discard; tone=a.r/max(a.a,.01);
    vec3 old=mix(vec3(.022,.064,.017),vec3(.036,.086,.016),seed), young=mix(vec3(.080,.185,.026),vec3(.135,.205,.032),fract(seed*7.3)); c=mix(old,young,clamp(tone*1.25-.32+(kind.w-.6)*.35,0.,1.)*(.35+.65*open));
    if(kind.x>1.5) c=mix(vec3(.045,.115,.020),vec3(.155,.260,.050),tone)*(.8+.4*seed)*(open<.46?vec3(1.3,.95,.7):vec3(1.)); else if(kind.x<.5) c=mix(c,vec3(.10,.155,.055),.45); else if(fract(seed*13.7)>.965) c*=vec3(1.5,1.02,.7); }
  if(dot(n,v)<0.&&bark<.5) n=normalize(n-v*dot(n,v)*1.2);
  float nl=dot(n,l), deep=mix(.42,1.,smoothstep(.18,.72,kind.w+(kind.x<.5?.5:0.))), sunlit=clamp(nl*.80+.20,0.,1.)*mix(.16,1.,open*open)*deep, behind=pow(clamp(dot(v,-l)*.5+.5,0.,1.),5.)*open; vec3 h=normalize(l+v); float wax=pow(max(dot(n,h),0.),18.)*.05*open*tone;
  vec3 lit=c*(ambient*(.45+.55*(n.y*.5+.5))*mix(.26,1.05,open)*deep*1.15+key*sunlit*2.25)+c*vec3(1.5,1.35,.35)*through*behind*.9*(1.-bark)+key*wax*(1.-bark); lit+=c*vec3(1.,.5,.18)*lamp*.30*exp(-max(at.y-2.5,0.)*.3);
  o=vec4(seen(lit,far),edge); // the edge of a leaf covers part of a pixel
#endif
}`;
