// Made by scripts/sync-sky.mjs from the design page. Change the sky there, then run the script.
// The stars before dawn (`st`), the ring of light (`wave`), an evening of its own (`dusk`, `ev`), a story's own morning over any hour (`morn`, `own`), the Duo's page (`leaf`, `leafn`, `leafd`, and `ends`, where it thins away below) and the light that comes up it (`dawnat`, `plum`, `rose`), with its soft lower edge (`foot`), the sun going into its lamp (`disc`), the gold it takes from a kept verse (`gold`) and the moon's crisper edge were added here first, so carry them over to the page before the next run.
export const SKY = `
uniform vec2 R;
uniform float px;
uniform float T;
uniform float rise;
uniform float night;
uniform float bloom;
uniform float hr;
uniform float morn;
uniform float veil;
uniform vec2 sun;
uniform vec3 fade;
uniform vec3 foot;
uniform vec4 leaf;
uniform vec3 leafn;
uniform vec3 leafd;
uniform vec3 dawnat;
uniform vec3 ends;
uniform float ride;
uniform vec3 plum;
uniform vec3 rose;
uniform float disc;
uniform float gold;
uniform vec4 wave;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
const mat2 M=mat2(1.62,1.18,-1.18,1.62);
float f2(vec2 p){return n(p)*.62+n(M*p)*.38;}
float f3(vec2 p){float s=n(p)*.54;p=M*p;s+=n(p)*.29;p=M*p;return s+n(p)*.17;}
float f6(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=M*p+3.1;a*=.5;}return s;}
// a ceiling of cloud, seen from below: wide overhead, thin and close together toward the horizon
vec2 pl(vec2 p){float e=max((R.y/(px*393.))*1.02-p.y,0.)/(R.y/(px*393.))+.21;return vec2((p.x-.5)*1.15/e+T*.0045,1.45/e);}
float cover(float y){return 1.-smoothstep(.46,.86,y);}
float dens(vec2 p){vec2 u=pl(p);float w=f3(u*.9+vec2(3.,T*.003));float c=f6(u*vec2(1.7,2.5)+vec2(w*1.7,w*.8));return smoothstep(.40,.72,c)*cover(p.y/(R.y/(px*393.)));}
float thin(vec2 p){vec2 u=pl(p);float w=n(u*.9+vec2(3.,T*.003));return smoothstep(.42,.66,f2(u*vec2(1.7,2.5)+vec2(w*1.7,w*.8)))*cover(p.y/(R.y/(px*393.)));}
vec3 g3(vec3 a,vec3 b,vec3 c,float t){return t<.5?mix(a,b,smoothstep(0.,1.,t*2.)):mix(b,c,smoothstep(0.,1.,t*2.-1.));}
half4 main(vec2 fc){
// a band drawn over the words is only their top and foot, so the rest of it costs nothing
float al=max(1.-fade.x*smoothstep(fade.y,fade.z,fc.y/px),foot.x*smoothstep(foot.y,foot.z,fc.y/px));if(foot.x>0.&&fc.x/px<leaf.x)al=0.;if(al<.002)return half4(0.);
// as night turns to morning the sun rides the light up, never far ahead of it. With reduced motion the light is a fade, and carries nothing
vec2 at=vec2(sun.x,dawnat.y<R.y/px?max(sun.y,dawnat.x+R.y/px*ride):sun.y);
vec2 p=fc/(px*393.);float H=R.y/(px*393.);vec2 s=at/393.;float y=p.y/H;vec2 d=p-s;float r=length(d);
// the light comes up from the horizon, and first where the sun is: above it the sky is still the hour before
float ax=(fc.x/px-at.x)/(R.x/px*.8),ahead=max(0.,dawnat.x-at.y+R.y/px*.1)*exp(-ax*ax)*smoothstep(.2,.6,rise);
float front=dawnat.x-ahead,dim=1.-smoothstep(front-dawnat.y*.5,front+dawnat.y*.5,fc.y/px);
float hz=clamp(y/clamp(s.y/H+.30,.26,1.15),0.,1.),up=smoothstep(0.,1.,mix(rise,min(rise,.18),dim)),nt=night;
// colors of light, not of paint: mixed bright, then exposed like film
vec3 dawn=g3(vec3(.26,.48,1.10),vec3(1.75,.86,.80),vec3(3.3,1.50,.80),hz);
vec3 noon=g3(vec3(.17,.50,1.30),vec3(.70,1.22,2.05),vec3(2.9,2.25,1.65),hz);
vec3 dusk=g3(vec3(.40,.27,.66),vec3(1.95,.60,.42),vec3(3.2,1.56,.72),hz);
// after dusk (2) comes the deep of the night (3). A story's own morning (morn) stands over any of them, and gives way straight to it
float own=1.-morn,deep=clamp(hr-2.,0.,1.)*own,hd=min(hr,2.),ev=max(hd-1.,0.)*(1.-nt)*own;
vec3 day=mix(hd<1.?mix(dawn,noon,hd):mix(noon,dusk,hd-1.),dawn,morn);
// the hour of dawn (0) has a taller glow
float em=smoothstep(mix(.54,.66,min(hr,1.)*own),1.05,y);
vec3 ngt=g3(vec3(.006,.013,.050),vec3(.022,.024,.092),vec3(.042,.020,.062),hz)+vec3(.50,.135,.030)*em*em*em*(1.-.9*deep);ngt*=mix(vec3(1.),vec3(.52,.80,1.02),deep);
vec3 bef=g3(vec3(.020,.028,.090),vec3(.115,.060,.135),vec3(.62,.21,.115),hz)*mix(1.,.2,nt);
vec3 full=mix(day,ngt,nt),c=mix(bef,full,up);
vec3 sc=mix(mix(vec3(1.,.80,.50),vec3(1.,.93,.78),(hd<1.?hd:2.-hd)*own),mix(vec3(1.,.46,.17),vec3(.34,.44,.86),deep),nt);sc=mix(sc,vec3(1.,.60,.24),ev);
float pw=mix(1.7,.42,nt)*up+.25*(1.-up);
// clouds: brighter on the side that faces the sun, and thin edges glow
vec2 to=-d/max(r,.001);float k=dens(p),k1=dens(p+to*.035),k2=dens(p+to*.085);
float shade=exp(-(k1*1.5+k2*1.1)),near=exp(-r*mix(1.75,2.5,nt)),rim=k*(1.-k)*4.;
vec3 dark=c*mix(vec3(.72,.70,.86),vec3(.45,.42,.62),nt),lit=c*1.12+sc*pw*(near*1.5+.12);
vec3 cl=mix(dark,lit,clamp(shade*.95+rim*near*.55,0.,1.));
c=mix(c,cl,k*mix(.92,.86-.4*deep,nt)*mix(.55,1.,up));
// light between the clouds
float g=0.;for(int i=1;i<=9;i++){float t=(float(i)-.5+h(fc*3.)*.8-.4)/9.;g+=1.-thin(mix(p,s,t));}g/=9.;g=smoothstep(.30,1.,g);
float wide=exp(-r*mix(mix(2.3,3.1,nt),1.1,bloom));
c+=sc*pw*wide*mix(.05,.62,g*g)*mix(1.,1.7,bloom);
// the sun itself: no edge, only light
float veilc=exp(-k*2.1),core=smoothstep(0.,.3,disc)*exp(-pow(r/(.044*mix(.42,1.,disc)*(1.+bloom*1.4)),mix(2.,mix(3.2,5.,deep),max(max(nt,gold*.7),.5))));
c+=sc*pw*.022/(r*r*12.+.016)*mix(.40,1.,veilc)*(1.+bloom*.8)*mix(.3,1.,disc);
c+=mix(vec3(1.,.62,.20),mix(mix(vec3(1.,.97,.90),vec3(1.,.72,.34),ev),vec3(1.,.90,.74),nt),smoothstep(.1,.9,disc))*core*mix(5.5,3.4,nt)*mix(.35,1.,veilc)*up;
c+=sc*bloom*exp(-r*r*mix(9.,1.3,bloom))*mix(1.5,.8,nt);
// by day it is white, with a warm edge and a little more sky around it
{float dy=(1.-nt)*(1.-gold)*smoothstep(0.,.3,disc)*smoothstep(0.,.3,up);c*=1.-vec3(.11,.12,.13)*dy*exp(-r*r*60.);c=mix(c,vec3(2.1,1.25,.56),dy*.65*pow(4.*min(core,1.)*(1.-min(core,1.)),2.));}
// a verse was kept in it: gold all through, brighter at the top as a lamp is, in a warm round of light
if(gold>.002){float gd=gold*smoothstep(0.,.3,disc)*smoothstep(0.,.3,up);c*=mix(vec3(1.),vec3(1.,.66,.36),gd*.9*exp(-r*r*40.));c=mix(c,mix(vec3(3.2,1.62,.46),vec3(2.4,.74,.09),smoothstep(-.05,.05,d.y)),gd*min(core*1.9,1.));}
float st=max(smoothstep(.4,.6,nt),1.-smoothstep(0.,.45,up));if(st>.01){vec2 z=p*52.;vec2 i=floor(z);float q=h(i);vec2 o=fract(z)-vec2(h(i+3.),h(i+7.))*.8-.1;float tw=.65+.35*sin(T*.6+q*40.);c+=st*mix(1.9,1.,nt)*vec3(.80,.86,1.)*step(mix(.90,.93-.09*deep,nt),q)*(1.-smoothstep(0.,.075,length(o)))*tw*(.25+.9*h(i+11.))*(1.-smoothstep(.2,mix(.95,.62,up),y))*(1.-k)*smoothstep(.10,.42,r)*(1.-bloom);}
if(wave.w>.001){float wr=length(p-wave.xy/393.)-wave.z;float wb=wave.w*exp(-wr*wr*30.);c*=1.-min(wb,1.)*vec3(0.,.07,.24);c+=vec3(1.,.66,.36)*wb*(.45+k*1.2);}
c=1.-exp(-c*.92);c=pow(c,vec3(1./2.2));
if(veil<.999){vec2 e=vec2(d.x/(.004+veil*veil*1.7),(p.y-s.y)/(.30+veil*2.4));float m=1.-smoothstep(.72,1.04,length(e));vec3 wall=mix(vec3(.075,.060,.058),vec3(.020,.018,.024),nt);wall+=vec3(.46,.33,.20)*exp(-abs(d.x)*mix(9.,2.4,veil))*exp(-abs(p.y-s.y)*1.5)*.55*smoothstep(0.,.25,veil+.12);c=mix(wall,c,m);}
// the page of an open phone: the sky lights up behind the words, with no edge
if(leaf.z+leaf.w>0.){float lx=clamp((fc.x/px-leaf.x)/(leaf.y-leaf.x),0.,1.);lx=mix(lx,lx*lx*(3.-2.*lx),.7)*smoothstep(-min(96.,dawnat.z*.7)-1.,0.,fc.y/px-dawnat.z)*(fc.y/px<ends.x?1.:ends.z*(1.-clamp((fc.y/px-ends.x)/(ends.y-ends.x),0.,1.)));float nw=leaf.x<leaf.y?dim:1.-smoothstep(dawnat.x-dawnat.y*.5,dawnat.x+dawnat.y*.5,fc.y/px);vec3 nc=mix(rose,mix(plum,leafn,smoothstep(.6,1.,nw)),smoothstep(.15,.6,nw));c=mix(mix(c,leafd,lx*leaf.w),nc,lx*leaf.z*smoothstep(0.,.44,nw));}
c+=(h(fc*3.+fract(T))-.5)*.014;
return half4(half3(clamp(c,0.,1.)*al),half(al));}
`;
