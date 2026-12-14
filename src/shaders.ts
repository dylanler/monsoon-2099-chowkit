// The authored palette is sRGB. Convert it before mixing with linear HDR buffers.
const shadowVert = /* glsl */ `
#include <shadowmap_pars_vertex>
void projectShadow(vec3 point,vec3 n){
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(point+n*directionalLightShadows[0].shadowNormalBias,1.);
#endif
}`

const shadowFrag = /* glsl */ `
#include <common>
#include <packing>
#include <shadowmap_pars_fragment>
float sunVisibility(){
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow s=directionalLightShadows[0];
    if(s.shadowIntensity>0.) return getShadow(directionalShadowMap[0],s.shadowMapSize,s.shadowIntensity,
        s.shadowBias,s.shadowRadius,vDirectionalShadowCoord[0]);
#endif
    return 1.;
}`


const env = /* glsl */ `
#ifndef ECONOMY
#define ECONOMY 0
#endif
uniform sampler2D roadTex;
uniform sampler2D clouds;
uniform float clock, storm, flash, lamp, prop;
uniform vec3 aimDir, flare, muzzle, flashColor;
vec3 linearize(vec3 c){return max(c,vec3(0.))*max(c,vec3(0.));}
varying vec3 wp;
float sq(float a){return a*a;}
float hash(vec2 p){return fract(sin(dot(p,vec2(125.73,378.54)))*43758.54);}
vec3 mist(vec3 col,float d) {
    vec3 dir=normalize(wp-cameraPosition);
    float back=pow(max(0.,-dir.z),6.);
    float haze=mix(.018,.034,back)*min(1.,22./max(wp.y,1.));
    float depth=1.-exp(-d*haze);
    vec3 fog=mix(vec3(.043,.087,.148),vec3(.064,.26,.39),back);
    fog+=vec3(.045,.077,.095)*smoothstep(4.,35.,d);
    float low=exp(-abs(wp.y-1.)*.36);
    fog+=vec3(.033,.135,.193)*low;
    fog+=storm*vec3(.33,.55,.61);
    return mix(col,fog,depth*.93);
}
vec3 torch(vec3 ray,float d){
    float local=prop*.06+max(0.,lamp*smoothstep(.893,.996,dot(ray,aimDir)))*.92;
    return vec3(.8,.96,1.)*local/(1.+.016*d*d)+flash*flashColor/(1.+dot(wp-muzzle,wp-muzzle)*.65);
}
`
export const cityVert = /* glsl */ `
${shadowVert}
attribute vec3 tint;
varying vec3 localPos;
varying float wound;
varying float threat;
attribute float emit;
varying vec3 wp,wn,paint;
varying float lit;
void main(){
    mat4 tr=modelMatrix;
    #ifdef USE_INSTANCING
      tr*=instanceMatrix;
    #endif
    wp=(tr*vec4(position,1.)).xyz;
    localPos=position;
    mat3 basis=mat3(tr);
    wn=normalize(basis*(normal/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]))));
    projectShadow(wp,wn);
    wound=0.;
    threat=0.;
    paint=tint;
    #ifdef USE_INSTANCING_COLOR
      paint*=instanceColor;
      #ifdef HANTU
        wound=max(instanceColor.r-1.25,0.)*.4;
        threat=floor(instanceColor.b/3.);
        paint.b=tint.b*(instanceColor.b-3.*threat);
      #endif
    #endif
    lit=emit;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
export const cityFrag =
  env +
  /* glsl */ `
${shadowFrag}
varying vec3 wn,paint,localPos;
varying float wound;
varying float threat;
uniform float injury;
varying float lit;
uniform float skyline;
#ifdef PLAYER
uniform float coatFade;
#endif
vec3 pool(vec3 p,vec3 rgb,float r,vec3 n) {
    vec3 v=p-wp;
    return rgb*(.14+.86*max(0.,dot(n,normalize(v))))/(1.+dot(v,v)*r);
}
void main(){
    #ifdef PLAYER
    // The same screen-space mask across all joints keeps gaps open even
    // where several layers of the coat and backpack overlap.
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
    if(grain<coatFade) discard;
    #endif
    vec3 ray=wp-cameraPosition;
    float d=length(ray); ray/=d;
    if(skyline>.5){
       vec2 grid=vec2((wp.x+wp.z)*1.11,wp.y*.75);
       vec2 f=fract(grid);
       float seed=hash(floor(grid));
       float windows=step(.73,seed)*step(.4,f.y)*step(.26,f.x);
       vec3 c=vec3(.029,.064,.114)+windows*mix(vec3(.78,.53,.26),vec3(.19,.46,.57),step(.86,seed));
       c+=vec3(.018,.04,.05)*wn.z;
       gl_FragColor=vec4(linearize(mix(c,vec3(.092,.24,.37)+storm*.32,clamp((d-22.)/83.,.08,.96))),1.);
       return;
    }
    vec3 n=normalize(wn);
    if(!gl_FrontFacing)n=-n;
    vec3 key=normalize(vec3(-12.,34.,-23.));
    float visible=sunVisibility();
    float light=visible*max(0.,dot(n,key));
    vec2 coords=wp.xz*.16+wp.yy*vec2(.037,.137);
    #if defined(HANTU) || defined(SURVIVOR)
      coords=localPos.xy*vec2(2.1,.74)+localPos.z*vec2(.68,.7);
    #endif
    if(prop>.5) coords=localPos.xz*1.5+localPos.y*vec2(.1,1.);
    vec3 tex=texture2D(roadTex,coords).rgb;
    float grit=tex.r*.58+tex.b*.4+.48;
    vec3 hue=vec3(.107,.143,.214)+vec3(.18,.34,.5)*light;
    float z=mod(wp.z+3.75,7.5)-3.75;
    float side=sign(wp.x);
    vec3 neon=mod(floor((wp.z+3.75)/7.5)+step(0.,side),2.)==0.?vec3(.095,.99,1.12):vec3(1.,.026,.224);
    hue+=pool(vec3(side*7.,4.,wp.z-z),neon*1.3,.14,n);
    #if !ECONOMY
    hue+=pool(vec3(-3.2,3.,wp.z-z),vec3(.05,.46,.66),.13,n);
    #endif
    float flicker=.86+.09*sin(clock*18.)+.055*cos(clock*27.);
    vec3 fire=vec3(1.86,.56,.093)*flicker;
    hue+=pool(vec3(4.95,1.65,5.3),fire,.19,n);
    hue+=pool(vec3(-5.65,2.,-7.),fire,.095,n);
    #if !ECONOMY
    hue+=pool(vec3(-4.,1.6,29.),fire,.17,n);
    #endif
    hue+=pool(flare,fire*1.8,.22,n);
    hue+=torch(ray,d);
    vec3 pole=vec3(side*6.31,7.36,15.*floor((wp.z+10.8)/15.)-3.3);
    hue+=pool(pole,vec3(.42,.74,1.2),.17,n);
    hue+=storm*(.13+light*1.56)*vec3(.73,.89,1.2);
    float edge=pow(1.-abs(dot(ray,n)),3.);
    vec3 col=paint*hue*grit;
    col+=edge*(vec3(.075,.195,.23)+hue*.19)*(.62+tex.r);
    col+=pow(max(0.,dot(reflect(ray,n),normalize(vec3(.37,.65,-.8)))),16.)*vec3(.11,.33,.41);
    if(prop>.5)col+=paint*vec3(.4,.36,.35)+edge*vec3(.28,.16,.15);
    #if defined(HANTU) || defined(SURVIVOR)
      float rim=pow(max(0.,1.-abs(dot(n,ray))),2.);
      vec3 edgeTint=mix(vec3(.1,.77,1.16),vec3(1.14,.17,.09),smoothstep(-.26,.52,n.x));
      vec3 wetN=normalize(n+.145*(tex-.5));
      float sheen=pow(max(0.,dot(reflect(ray,wetN),key)),31.);
      float bead=smoothstep(.68,.83,tex.r);
      #ifdef HANTU
        col=paint*(hue*.72+vec3(.24,.25,.36))*grit;
        col+=rim*edgeTint*.83+sheen*vec3(.57,.85,1.);
        col+=wound*vec3(1.4,.46,.23);
        if(threat>.5){
          vec3 warning=threat>1.5 ? vec3(1.6,.73,.15) : vec3(.92,.04,.11);
          col+=warning*(.14+rim*1.2+.26*pow(max(0.,sin(wp.y*21.-clock*24.)),4.));
        }
      #else
        col=paint*(hue*.53+vec3(.78,.66,.54))*grit;
        col+=rim*edgeTint*.78+sheen*vec3(.75,.86,1.);
        col+=injury*vec3(.93,.094,.042);
      #endif
      col+=bead*(.08+rim*.51+light*.3);
    #endif
    col=mix(col,paint*(1.66+.25*tex.r),lit);
    if(prop<.5)col=mist(col,d*(1.-lit*.81));
    gl_FragColor=vec4(linearize(col),1.);
}`
export const worldVert = /* glsl */ `
${shadowVert}
varying vec3 wp;
varying vec2 vUv;
void main(){
   vUv=uv;
   wp=(modelMatrix*vec4(position,1.)).xyz;
   projectShadow(wp,vec3(0.,1.,0.));
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
export const skyFrag =
  env +
  /* glsl */ `
void main(){
   vec3 r=normalize(wp-cameraPosition);
   vec2 uv=r.xz/(.25+abs(r.y))*.34+vec2(clock*.003,.0);
   float c=texture2D(clouds,uv).r;
   float swirl=texture2D(clouds,uv*2.3+c*.13).r;
   float hot=pow(max(0.,dot(r,normalize(vec3(-.09,.33,-1.)))),12.);
   vec3 base=mix(vec3(.018,.042,.104),vec3(.064,.25,.36),1.-abs(r.y));
   base+=vec3(.19,.39,.48)*hot;
   base+=storm*vec3(.57,.77,.91)*(.35+hot);
   base*=.32+pow(max(0.,c*.96+swirl*.57),2.)*.88;
   base+=vec3(.04,.1,.13)*exp(-abs(r.y)*4.);
   gl_FragColor=vec4(linearize(base),1.);
}`
export const waterFrag =
  env +
  /* glsl */ `
${shadowFrag}
uniform sampler2D mirror;
uniform vec2 res;
// GGX distribution and Smith masking for the local lights on the flood water.
float gloss(vec3 v,vec3 n,float rough,vec3 source){
    vec3 l=source-wp;
    float dist2=dot(l,l);
    l=normalize(l);
    vec3 h=normalize(l+v);
    float nv=max(.001,dot(n,v)),nl=max(.0,dot(n,l));
    float nh=max(.0,dot(n,h)),vh=max(.0,dot(v,h));
    float a2=sq(sq(rough)),k=sq(rough+1.)*.125;
    float D=a2/(3.14159*sq(nh*nh*(a2-1.)+1.));
    float F=.022+.978*pow(1.-vh,5.);
    float V=.25/(mix(nv,1.,k)*mix(nl,1.,k));
    return min(1.5,D*V*F*nl/(1.+dist2*.052));
}
// A raindrop starts with a crown and sends a fading normal wave across the puddle.
vec3 splash(vec2 p){
    vec2 cell=floor(p);
    float seed=hash(cell);
    float phase=fract(clock*(1.32+.73*seed)+seed*15.);
    vec2 delta=fract(p)-.25-.5*vec2(seed,hash(cell+27.));
    float r=length(delta);
    float front=r-.247*phase;
    float ring=(1.-smoothstep(0.,.018,abs(front)))*sq(1.-phase);
    float crown=(1.-smoothstep(.0,.051,r))*(1.-smoothstep(0.,.18,phase));
    return vec3(delta/(r+.001)*ring*sign(front),ring*.32+crown);
}
void main(){
    vec3 ray=wp-cameraPosition;
    float d=length(ray);ray/=d;
    vec2 uv=gl_FragCoord.xy/res;
    vec2 p=wp.xz;
    vec3 tex=texture2D(roadTex,p*.125).rgb;
    vec3 aggregate=texture2D(roadTex,p*.42+vec2(.2,.7)).rgb;
    float trough=1.-smoothstep(.2,.85,abs(mod(abs(p.x)+.52,3.4)-1.7));
    float wet=smoothstep(.34,.59,.58*tex.b+.42*texture2D(clouds,p*.045).r+trough*.11);
    float rough=mix(.62,.108,wet);
    float wave=texture2D(roadTex,p*.26+clock*vec2(.021,-.18)).g;
    vec3 rip=splash(p*1.55);
    #if !ECONOMY
      rip+=splash(p.yx*2.8+.37);
    #endif
    rip*=1.-smoothstep(3.,20.,d);
    float b=(wave-.5)*.02+(tex.g-.5)*.034;
    vec2 slope=vec2(aggregate.r-.5,tex.r-.5)*(.036+.22*rough)+vec2(b*.57,b)+rip.xy*.123;
    vec2 offset=slope*vec2(.16,.61);
    vec2 ruv=vec2(uv.x,1.-uv.y)+offset/max(1.,d*.095);
    #if ECONOMY
    vec3 reflection=texture2D(mirror,ruv).rgb;
    #else
    vec3 reflection=texture2D(mirror,ruv).rgb*.42;
    vec2 blur=vec2(.004,.026)*rough;
    reflection+=texture2D(mirror,ruv+blur).rgb*.29+texture2D(mirror,ruv-blur).rgb*.29;
    #endif
    vec3 n=normalize(vec3(slope.x,1.,slope.y));
    float fres=.034+.966*pow(1.-clamp(dot(n,-ray),0.,1.),5.);
    float lane=step(abs(abs(p.x)-.11),.051)+step(abs(abs(p.x)-6.86),.074);
    lane+=step(abs(abs(p.x)-3.56),.063)*step(2.,mod(p.y,5.));
    lane+=step(abs(mod(p.x,1.)-.5),.32)*step(abs(mod(p.y+4.,35.)-17.),1.55)*step(abs(p.x),6.69);
    lane*=smoothstep(.31,.62,aggregate.r*.56+tex.r*.44);
    float vis=sunVisibility();
    vec3 pole=vec3(sign(p.x)*6.31,7.36,15.*floor((p.y+10.8)/15.)-3.3);
    float pool=1.-smoothstep(.3,3.1,length(p-pole.xz));
    vec3 asphalt=vec3(.066,.102,.158)+vec3(.24,.26,.22)*lane;
    asphalt*=.38+tex.r*.68+aggregate.r*.61;
    asphalt*=1.-.37*wet;
    asphalt+=torch(ray,d)*(.26+.31*lane)+pool*vec3(.077,.136,.18);
    asphalt+=storm*vec3(.28,.43,.57);
    vec3 col=linearize(asphalt)*(.31+.69*vis);
    col+=reflection*(.055+.24*wet+.57*fres)*(.52+tex.r*.94)*(.64+.36*vis);
    #if !ECONOMY
    float r=max(.19,rough);
    col+=vec3(1.68,.24,.038)*(gloss(-ray,n,r,vec3(4.95,1.65,5.3))+gloss(-ray,n,r,vec3(-5.65,2.,-7.)));
    col+=vec3(1.,.12,.01)*gloss(-ray,n,r,flare);
    col+=vec3(.36,.8,1.3)*gloss(-ray,n,r,pole);
    col+=flash*flashColor*gloss(-ray,n,r,muzzle);
    #endif
    col+=vec3(.077,.18,.25)*rip.z*(.25+wet+storm);
    gl_FragColor=vec4(mix(col,linearize(mist(sqrt(max(col,vec3(0.))),d)),.24),1.);
}`
export const rainVert = /* glsl */ `
uniform float clock;
attribute float seed;
varying float alpha;
varying vec3 wp;
void main(){
    vec3 p=position;
    float fall=clock*(16.+6.*seed);
    float span=seed<.25?15.:seed<.76?36.:64.;
    p.y-=fall; p.x-=fall*.29; p.z-=fall*.049;
    vec3 extent=vec3(span,18.,span);
    vec3 local=mod(p-cameraPosition,extent)-extent*.5;
    float f=(.24+.48*fract(seed*13.41))*min(1.,span/30.);
    local+=vec3(.29,1.,.049)*uv.y*f;
    float d=length(local);
    alpha=(.067+.105*seed)*uv.y*smoothstep(.8,3.,d)*(1.-smoothstep(.36,.54,d/span));
    wp=local+cameraPosition;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
export const rainFrag = /* glsl */ `
varying float alpha;
varying vec3 wp;
uniform float storm;
void main(){
    vec2 delta=vec2(abs(wp.x)-6.31,mod(wp.z+10.8,15.)-7.5);
    float pool=1.-smoothstep(.0,3.,length(delta));
    gl_FragColor=vec4(vec3(.34,.64,.94)+storm+pool,alpha);
}`
