// The Pits: the movement (owner, 2026-12-25: "a complete update and overhaul on the stick figure animations to make it
// like one of those bold stick man fight vids").
//
// Pose to pose, as those are drawn: a few extreme shapes, snapped between, thrown bodies, weapons that arrive last. An
// attack is a phrase: a burst of blades meeting (contacts of kind 'beat': theatre, no result), then the one blow the
// dice decided. Nothing here decides anything. Everything is a pure function of the clock, so a pause can hold it.
//
// World: x to the right, y up from the floor. A pose is written facing right around a spot on the floor (base):
//   hip [x,y], lean / curl / head (degrees forward), a and o: the weapon hand and the other, from the shoulder,
//   w: the weapon's angle (0 forward, 90 up), ff and bf: the feet, rot: the whole body turned forward about the hip.
(function(root){
'use strict';
const DIM={thigh:43,shin:43,spine:25,neck:25,upper:30,fore:30,headR:18},LEG=86,ARM=60;
const SHIELD_R={buckler:14,target:18,peltast:18,heater:20,viking:22,kite:23,hoplite:24,scutum:26};
const R=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,u)=>a+(b-a)*u;
const near=(a,ref)=>a+360*Math.round((ref-a)/360);
const EASE={lin:u=>u,in:u=>u*u,in3:u=>u*u*u,out:u=>1-(1-u)**3,out5:u=>1-(1-u)**5,io:u=>u*u*(3-2*u),
  back:u=>1+2.9*(u-1)**3+1.9*(u-1)**2,skid:u=>1-(1-u)**2.4};

/* ---------- weapons ---------- */
function extent(wk){const k=wk.kind,l=wk.len;if(/spear|trident|polearm/.test(k))return {from:-40,to:l};if(k==='staff')return {from:-46,to:l-46};
  return {from:wk.hands===2&&/blade|axe|club|pick/.test(k)?-20:0,to:l};}
function profile(wk){
  const k=wk.kind,l=wk.len,ex=extent(wk),p={len:l,kind:k,fam:'cut',two:0,heavy:false,from:ex.from,to:ex.to,q:.78};
  if(/spear|trident/.test(k)||k==='blade'&&(l<=68||wk.thin)){p.fam='thrust';p.q=.95;}
  if(k==='staff'||k==='polearm')p.q=.86;if(/axe|club|pick/.test(k))p.q=.9;if(/chain|whip|net/.test(k)){p.q=.94;p.flex=k;}
  p.heavy=l>=112&&/blade|axe|club|polearm/.test(k)||k==='polearm';
  if(wk.hands===2)p.two=/spear|trident|polearm|staff/.test(k)?34:-13;
  p.tip=Math.min(p.q*l,ex.to-3);p.mid=Math.max(16,(ex.to)*.5);return p;
}

/* ---------- the rig ---------- */
const dirF=(f,a)=>[f*Math.cos(a*R),Math.sin(a*R)];
function ik(a,b,l1,l2,pref){
  let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||.001;const dd=clamp(d,Math.abs(l1-l2)+.5,l1+l2-.3);dx/=d;dy/=d;
  const x=(l1*l1-l2*l2+dd*dd)/(2*dd),h=Math.sqrt(Math.max(0,l1*l1-x*x)),s=(-dy*pref[0]+dx*pref[1])>=0?1:-1;
  return {mid:[a[0]+dx*x-dy*h*s,a[1]+dy*x+dx*h*s],end:[a[0]+dx*dd,a[1]+dy*dd]};
}
function solve(v,f,m,opt){
  opt=opt||{};const rot=v.rot,D=(a,l)=>{const d=dirF(f,a-rot);return [d[0]*l,d[1]*l];},add=(p,q)=>[p[0]+q[0],p[1]+q[1]];
  let hy=Math.max(9,v.hy);
  for(const [x,y,pl] of [[v.fx,v.fy,v.pf],[v.bx,v.by,v.pb]])if(pl&&y<4){const dx=Math.abs(x-v.hx);if(dx<LEG*.98)hy=Math.min(hy,Math.sqrt(LEG*LEG*.975-dx*dx)+y);}
  const P=[v.hx,hy],M=add(P,D(90-v.lean,DIM.spine)),S=add(M,D(90-v.lean-v.curl,DIM.spine)),Hd=add(S,D(90-v.lean-v.curl-v.head,DIM.neck));
  const fl=p=>p[1]<2?[p[0],2]:p;
  const wS=S,oS=S;let ua=v.ua,fa=v.fa,oa=v.oa,of=v.of,w=v.w;
  if(opt.weapon){ua=-84;fa=-96;w=-100;}else if(opt.pinW){ua=-48;fa=-60;w=-58;}
  if(opt.off){oa=-94;of=-86;}else if(opt.pinS){oa=-58;of=-40;}
  const E=fl(add(wS,D(ua,DIM.upper))),Hn=fl(add(E,D(fa,DIM.fore)));
  const to=m.prof.to,dw=D(w,1);let tip=[Hn[0]+dw[0]*to,Hn[1]+dw[1]*to],blen=to;
  if(tip[1]<1.5){if(Hn[1]>5){const k=(Hn[1]-1.5)/(Hn[1]-tip[1]);blen=Math.max(12,to*k);tip=[Hn[0]+dw[0]*blen,Math.max(1.5,Hn[1]+dw[1]*blen)];}else tip=[Hn[0]+(dw[0]<0?-1:1)*to,Hn[1]];}
  let oE=fl(add(oS,D(oa,DIM.upper))),oHn=fl(add(oE,D(of,DIM.fore)));
  if(m.prof.two&&!opt.off&&!opt.weapon&&!opt.unarmed){
    const q=[Hn[0]+(tip[0]-Hn[0])/blen*m.prof.two,Hn[1]+(tip[1]-Hn[1])/blen*m.prof.two];
    if(Math.hypot(q[0]-oS[0],q[1]-oS[1])<ARM*1.02){const r=ik(oS,q,DIM.upper,DIM.fore,D(-60,1));oE=fl(r.mid);oHn=fl(r.end);}
  }
  const kn=D(8,1),a=ik(P,[v.fx,Math.max(0,v.fy)],DIM.thigh,DIM.shin,kn),b=ik(P,[v.bx,Math.max(0,v.by)],DIM.thigh,DIM.shin,kn);
  return {P,M,S,wS,oS,Hd:[Hd[0],Math.max(DIM.headR-2,Hd[1])],E,Hn,oE,oHn,K:fl(a.mid),F:a.end,bK:fl(b.mid),bF:b.end,tip,blen,w:w-rot};
}
const CH=['hx','hy','rot','lean','curl','head','ua','fa','oa','of','w','fa1','fl','ba1','bl'];
const at=(ks,t)=>{let i=ks.length-1;while(i>0&&ks[i].t>t)i--;return i;};
function sample(m,t){
  const ks=m.keys,i=at(ks,t),a=ks[i],b=ks[i+1];
  if(!b||t<=a.t)return {...a.v,pf:a.v.fy<4,pb:a.v.by<4,face:a.face};
  const u0=clamp((t-a.t)/(b.t-a.t||1),0,1),u=EASE[b.e](u0),v={};for(const c of CH)v[c]=lerp(a.v[c],b.v[c],b.ec&&b.ec[c]?EASE[b.ec[c]](u0):u);
  v.hy+=b.arc*4*u0*(1-u0);v.face=u0<.5?a.face:b.face;
  // feet: planted ones stay in the world, the others swing round the hip with the body
  for(const [k,ang,len,x,y] of [['f','fa1','fl','fx','fy'],['b','ba1','bl','bx','by']]){
    const mode=b['m'+k];
    if(mode==='air'){const d=dirF(v.face,v[ang]-v.rot);v[x]=v.hx+d[0]*v[len];v[y]=Math.max(0,v.hy+d[1]*v[len]);v['p'+k]=false;}
    else{v[x]=lerp(a.v[x],b.v[x],u);v[y]=lerp(a.v[y],b.v[y],u)+(mode==='step'?Math.min(24,8+Math.abs(b.v[x]-a.v[x])*.16)*4*u*(1-u):0);v['p'+k]=true;}
  }
  return v;
}
// idle: life while the clock is held. k 0..1 how much, n the real time; tense shakes a raised weapon instead
function joints(m,t,opt,idle){
  const v=sample(m,t),l=sample(m,t-36);v.head=l.head;if(!m.shield){v.oa=l.oa;v.of=l.of;}
  if(idle&&idle.k>0&&!m.over){
    const k=idle.k,n=idle.n/1000+(m.id==='b'?1.3:0);
    if(m.tense){const s=Math.sin(n*46)*1.1*k;v.w+=s*1.3;v.ua+=s;v.hy-=k*2;}
    else if(m.down){v.lean+=Math.sin(n*4)*2*k;v.head+=Math.sin(n*4-.6)*4*k;}
    else{const b=Math.abs(Math.sin(n*(m.hurt?3.2:4.6)));v.hy+=(b*7-3)*k;v.lean+=Math.sin(n*4.6)*1.6*k;v.w+=Math.sin(n*4.6-.7)*6*k;v.ua+=Math.sin(n*4.6-.4)*3*k;v.fa+=Math.sin(n*4.6-.8)*4*k;v.oa+=Math.sin(n*4.6)*4*k;v.head-=Math.sin(n*4.6-.4)*2*k;}
  }
  return solve(v,v.face,m,opt);
}

/* ---------- writing keys ---------- */
const armTo=(h,side)=>{const r=ik([0,0],h,DIM.upper,DIM.fore,side>0?[0,1]:[-.25,-1]);return [Math.atan2(r.mid[1],r.mid[0])/R,Math.atan2(r.end[1]-r.mid[1],r.end[0]-r.mid[0])/R];};
function key(m,t,p,o){
  o=o||{};const ks=m.keys,prev=ks[ks.length-1];if(t<=prev.t)t=prev.t+1;
  const face=o.face||m.face,P={...m.last,...p},b=o.at!=null?o.at:m.base,q=prev.v,v={};
  const keepF=o.plant==='both'||o.plant==='f',keepB=o.plant==='both'||o.plant==='b';
  v.rot=near(P.rot||0,q.rot)+360*(o.turns||0);
  if(o.at==null&&keepF&&keepB&&!p.hip){v.hx=q.hx;v.hy=q.hy;}else{v.hx=b+face*P.hip[0];v.hy=P.hip[1];}
  for(const c of ['lean','curl','head'])v[c]=P[c]||0;
  const A=armTo(P.a,P.ae||-1),O=armTo(P.o,P.oe||-1);
  v.ua=near(A[0],q.ua);v.fa=near(A[1],q.fa);v.oa=near(O[0],q.oa);v.of=near(O[1],q.of);v.w=near(P.w,q.w)+360*(o.wturn||0);
  const foot=(F,k,x,y,ang,len,mode)=>{
    if(k&&q[y]<6){v[x]=q[x];v[y]=0;}else{v[x]=b+face*F[0];v[y]=F[1];}
    let dx=face*(v[x]-v.hx),dy=v[y]-v.hy;v[ang]=near(Math.atan2(dy,dx)/R+v.rot,q[ang]+360*(o.turns||0));v[len]=Math.min(LEG-.5,Math.hypot(dx,dy));
    return o.air||v[y]>5||q[y]>5?'air':k?'plant':o.slide?'plant':'step';};
  const mf=foot(P.ff,keepF,'fx','fy','fa1','fl'),mb=foot(P.bf,keepB,'bx','by','ba1','bl');
  ks.push({t,v,e:o.e||'io',ec:o.ec||null,arc:o.arc||0,face,mf,mb});
  m.last=P;m.face=face;if(o.at!=null)m.base=b;return t;
}
function cut(m,t){
  m.tense=false;const ks=m.keys;if(ks[ks.length-1].t<=t){if(ks.length>40)ks.splice(0,ks.length-24);return;}
  const v=sample(m,t),i=at(ks,t);ks.length=i+1;const {pf,pb,face,...w}=v;for(const [x,y,a,l] of [['fx','fy','fa1','fl'],['bx','by','ba1','bl']]){const dx=face*(w[x]-w.hx),dy=w[y]-w.hy;w[a]=near(Math.atan2(dy,dx)/R+w.rot,w[a]);w[l]=Math.min(LEG-.5,Math.hypot(dx,dy));}
  ks.push({t:Math.max(t,ks[i].t+.01),v:w,e:'lin',arc:0,face,mf:'plant',mb:'plant'});m.face=face;
}
const hold=(m,t)=>{if(m.keys[m.keys.length-1].t<t-1)key(m,t,{},{e:'lin',plant:'both'});};
const fx=(m,e)=>m.pair.fx.push(e),dust=(m,t,x,n,d)=>fx(m,{t,kind:'dust',x,n:n||5,dir:d||0});
function takeFx(m){const l=m.pair.fx;m.pair.fx=[];return l;}
const pick=(m,l)=>{const p=m.pair;p.r=(p.r*16807+11)%2147483647;let i=p.r%l.length;if(l.length>1&&l[i]===p.lastPick)i=(i+1)%l.length;p.lastPick=l[i];return l[i];};
const luck=(m,k)=>{const p=m.pair;p.r=(p.r*16807+11)%2147483647;return p.r/2147483647<k;};
const PART={head:j=>j.Hd,chest:j=>[lerp(j.M[0],j.S[0],.6),lerp(j.M[1],j.S[1],.6)],abdomen:j=>[lerp(j.P[0],j.M[0],.5),lerp(j.P[1],j.M[1],.5)],rarm:j=>j.E,larm:j=>j.oE,rleg:j=>[lerp(j.K[0],j.P[0],.3),lerp(j.K[1],j.P[1],.3)],lleg:j=>[lerp(j.bK[0],j.bF[0],.3),lerp(j.bK[1],j.bF[1],.3)]};
const partAt=(m,t,loc)=>(PART[loc]||PART.chest)(joints(m,t));

/* ---------- shapes ---------- */
const POSE={
  guard:{hip:[-2,68],lean:14,curl:10,head:-14,a:[34,-8],w:58,o:[18,-20],ff:[32,0],bf:[-34,0],rot:0},
  coilHigh:{hip:[-26,56],lean:-16,curl:-12,head:22,a:[-22,34],ae:1,w:148,o:[40,14],ff:[34,0],bf:[-46,0]},
  coilLow:{hip:[-18,44],lean:34,curl:16,head:-30,a:[-36,-32],w:-160,o:[30,-10],ff:[40,0],bf:[-46,0]},
  coilSide:{hip:[-20,50],lean:8,curl:20,head:-12,a:[-40,8],w:172,o:[34,-8],ff:[42,0],bf:[-46,0]},
  coilThrust:{hip:[-30,50],lean:6,curl:6,head:-8,a:[-38,-2],w:3,o:[46,6],ff:[40,0],bf:[-52,0]},
  crouch:{hip:[-8,40],lean:32,curl:20,head:-34,a:[14,-34],w:20,o:[-18,-30],ff:[34,0],bf:[-34,0]},
  ward:{hip:[-12,60],lean:2,curl:10,head:-8,a:[32,6],w:104,o:[8,-24],ff:[36,0],bf:[-42,0]},
  prop:{hip:[-6,13],lean:-48,curl:14,head:22,a:[20,-14],w:24,o:[-26,-46],ff:[48,0],bf:[22,0],rot:0},
  flat:{hip:[-4,10],lean:-88,curl:0,head:0,a:[-30,-10],w:176,o:[20,-12],ff:[70,2],bf:[52,0],rot:0},
  face:{hip:[0,11],lean:88,curl:0,head:2,a:[34,-6],w:4,o:[-34,-8],ff:[-66,2],bf:[-80,0],rot:0},
  knees:{hip:[-4,38],lean:16,curl:22,head:26,a:[14,-50],w:-60,o:[4,-52],ff:[8,0],bf:[-42,0],rot:0},
  proud:{hip:[0,82],lean:-4,curl:-6,head:4,a:[-10,-50],w:-52,o:[8,-52],ff:[18,0],bf:[-18,0],rot:0}
};
const ready=m=>{
  if(m.down)return POSE[m.down==='flat'?'flat':'prop'];
  const p={...POSE.guard},T=m.prof;
  if(T.fam==='thrust'){p.a=T.two?[14,-24]:[32,-14];p.w=T.two?12:20;p.hip=[-6,64];}
  else if(T.two){p.a=T.kind==='polearm'||T.kind==='staff'?[14,-22]:[22,-22];p.w=T.kind==='staff'?48:64;}
  if(m.shield)p.o=[34,-6];
  if(m.stance==='kept'){p.hip=[-16,54];p.lean=22;p.a=[-4,-34];if(!m.shield)p.o=[36,8];}
  if(m.stance==='inside'){p.hip=[8,58];p.lean=26;}
  if(m.stance==='cramped'){p.hip=[-14,66];p.lean=-10;p.a=[8,-14];p.w=84;}
  if(m.hurt){p.lean+=10;p.curl+=8;p.hip=[p.hip[0],p.hip[1]-8];if(!m.shield&&!T.two)p.o=[14,-34];}
  return p;
};
// a coil fitted to the weapon: long shafts are not swung from behind the head
const coil=(m,h)=>{const p={...POSE[m.prof.fam==='thrust'?'coilThrust':h==='low'?'coilLow':h==='mid'?'coilSide':'coilHigh']};
  if(m.prof.two){p.a=m.prof.fam==='thrust'?[-26,-14]:h==='low'?[-26,-34]:h==='mid'?[-30,0]:[-14,36];}if(m.shield)p.o=[30,2];return p;};

/* the weapon's striking point (or its middle) put exactly on T: the spot to stand on and the pose. body gives the shape,
   w the wanted angle; the angle gives way a little when the arm could not reach */
function aimed(m,body,T,w,part){
  const P={...body};let hy0=P.hip[1];for(const F of [P.ff,P.bf])if(F&&F[1]<4){const dx=Math.abs(F[0]-P.hip[0]);if(dx<LEG*.98)hy0=Math.min(hy0,Math.sqrt(LEG*LEG*.975-dx*dx)+F[1]);}P.hip=[P.hip[0],hy0];
  const L=part==='mid'?m.prof.mid:part==='haft'?Math.min(34,m.prof.to*.4):m.prof.tip,a1=(90-P.lean)*R,a2=(90-P.lean-(P.curl||0))*R;
  const Sx=P.hip[0]+(Math.cos(a1)+Math.cos(a2))*DIM.spine,Sy=P.hip[1]+(Math.sin(a1)+Math.sin(a2))*DIM.spine,wish=P.a?P.a[0]:44;let best=null;
  for(let d=0;d<=84;d+=3)for(const s of d?[1,-1]:[1]){
    const g=w+d*s,hy=T[1]-Math.sin(g*R)*L-Sy;if(hy+Sy<4||Math.abs(hy)>ARM*.96)continue;
    const r=Math.sqrt((ARM*.97)**2-hy*hy),hx=clamp(wish,-r,r),c=d+Math.abs(hx-wish)*.5;if(!best||c<best.c)best={c,g,hx,hy,reach:Sx+hx+Math.cos(g*R)*L};
  }
  if(!best){const hy=clamp(T[1]-Sy,-50,50);best={g:Math.asin(clamp((T[1]-Sy-hy)/L,-1,1))/R,hx:20,hy};best.reach=Sx+20+Math.cos(best.g*R)*L;}
  return {P:{...P,a:[best.hx,best.hy],w:best.g},at:T[0]-m.face*best.reach};
}

/* ---------- a fighter, and where they stand ---------- */
let vary=Math.random;const setVary=f=>{vary=f||Math.random;pend=null;};
let pend=null;
function fighter(id,wk,swap,look){
  if(!pend||pend[id])pend={r:1+Math.floor(vary()*1e9),fx:[]};
  const f=id==='a'?1:-1,m={id,face:f,base:600-f*110,prof:profile(wk),wk,weapon:{key:wk.kind,len:wk.len},shield:!!(look&&look.shield),shieldKey:look&&look.shieldKey,pair:pend,keys:[],last:{...POSE.guard,ae:-1,oe:-1},down:false,over:false,hurt:false,stance:null};
  pend[id]=m;m.keys.push({t:-1e9,v:{hx:m.base,hy:68,rot:0,lean:0,curl:0,head:0,ua:-30,fa:20,oa:-30,of:10,w:50,fa1:-70,fl:70,ba1:-110,bl:70,fx:m.base,fy:0,bx:m.base,by:0},e:'lin',arc:0,face:f,mf:'plant',mb:'plant'});return m;
}
const other=m=>m.pair[m.id==='a'?'b':'a'];
function gap(wa,wb,k){const A=profile(wa).to,B=profile(wb).to,L=Math.max(A,B),s=Math.min(A,B);return Math.round(k==='short'?104+.42*s:k==='apart'?L+300:k==='keep'?L+92:Math.max(170,120+.62*L));}
function place(m,t,g,st){const x=600-(m.id==='a'?1:-1)*g/2;m.base=x;m.keys.length=1;key(m,t-1e6,st==='lying'?POSE.flat:ready(m),{at:x,slide:true});m.keys.shift();return t;}
function setRange(M,k,longer){for(const id of ['a','b']){const m=M[id];if(m)m.stance=!longer?null:k==='long'?(id===longer?'keep':'kept'):k==='short'?(id===longer?'cramped':'inside'):null;}}

/* ---------- declared: the weapon goes up, and waits ---------- */
function intent(m,t,kind){
  if(m.over)return t;cut(m,t);
  if(kind==='attack'||kind==='shield-strike'){
    if(m.down){key(m,t+130,{...POSE.knees,hip:[-8,30],lean:-4,a:[-24,24],ae:1,w:140},{e:'out'});m.chamber='down';}
    else{const h=pick(m,['high','low','mid']);m.chamber=h;key(m,t+70,{...ready(m),hip:[6,50],lean:26},{e:'out',plant:'both'});
      key(m,t+190,kind==='shield-strike'?{...POSE.coilSide,o:[-16,-6],a:[-20,-30],w:200}:coil(m,h),{e:'back',at:m.base-m.face*10});dust(m,t+110,m.base-m.face*50,4,-m.face);}
    m.tense=true;return t+210;
  }
  if(m.down){key(m,t+120,{a:[28,20],w:70,lean:-34},{e:'out',plant:'both'});m.tense=true;return t+120;}
  if(kind==='evade')key(m,t+120,POSE.crouch,{e:'out',plant:'both'});
  else key(m,t+110,kind==='shield'?{...POSE.ward,o:[40,6],a:[-14,-20],w:130}:{...POSE.ward,...(m.prof.two?{a:[24,-4]}:{})},{e:'back',plant:'both'});
  m.tense=true;return t+130;
}

/* ---------- theatre: blades that meet ---------- */
const MEET={high:{y:128,w:38,g:62,c:'high'},mid:{y:92,w:4,g:78,c:'mid'},low:{y:52,w:-32,g:-50,c:'low'}};
// X swings, Y is there. Both weapons really are at the meeting point. n: which beat, for the shape of it
function beat(X,Y,t,dt,h,n,push,out){
  const f=X.face,q=MEET[h],jy=sample(Y,t),jx=sample(X,t),tc=t+dt;
  const px=(jx.hx+jy.hx)/2+f*push,T=[px,q.y];
  const how=n%4===1&&!X.prof.two?'spin':n%4===3?'hop':'cut';
  if(how==='spin'){key(X,t+dt*.45,{hip:[0,62],lean:6,curl:6,a:[34,6],w:20,o:[-30,8],ff:[18,0],bf:[-18,8]},{face:-f,e:'in',at:X.base+f*14,air:true});X.face=-f;}
  else key(X,t+dt*.42,{...coil(X,q.c),hip:[-8,how==='hop'?72:58]},{e:'out',arc:how==='hop'?26:0,at:X.base+f*8});
  X.face=f;const thr=X.prof.fam==='thrust',a=aimed(X,{hip:[18,56],lean:26,curl:10,head:-24,a:[46,0],o:X.shield?[16,-10]:[-36,-4],ff:[52,0],bf:[-44,0],rot:0,ae:-1},T,thr?clamp(q.w,-20,20):q.w,thr?null:'mid');
  key(X,tc,a.P,{at:a.at,e:'in3',face:f,slide:true});fx(X,{t:tc-dt*.4,kind:'swing',id:X.id});
  const b=Y.shield&&n%2===0?null:aimed(Y,{hip:[-8,h==='low'?50:62],lean:h==='low'?22:4,curl:10,head:-14,a:[34,0],o:Y.shield?[24,-8]:[-10,-24],ff:[40,0],bf:[-44,0],rot:0,ae:-1},T,q.g,'mid');
  if(b)key(Y,tc,b.P,{at:b.at,e:'in',slide:true});
  else{const P={hip:[-8,60],lean:8,curl:8,head:-14,a:[-10,-28],w:120,o:[44,h==='high'?20:h==='low'?-26:-2],ff:[38,0],bf:[-44,0],rot:0},s=66;key(Y,tc,P,{at:px-Y.face*s,e:'in',slide:true});}
  dust(Y,tc,Y.base-Y.face*44,3,f);out.push({t:tc,at:T,kind:'beat',by:X.id});
  // a shiver of the steel, and each springs off it
  key(X,tc+38,{hip:[8,60],lean:14,w:a.P.w+26},{e:'out',plant:'both'});key(Y,tc+38,{hip:[-16,60],lean:-4},{e:'out',plant:'both'});
  return tc+38;
}
// a boot in the guard: makes room, and looks rude
function kick(X,Y,t,out){
  const f=X.face,T=partAt(Y,t+110,'abdomen'),at_=T[0]-f*84;
  key(X,t+70,{hip:[0,74],lean:-12,curl:-6,head:10,a:[-16,-26],w:150,o:[20,10],ff:[26,60],bf:[-8,0],rot:0},{at:at_-f*10,e:'out'});
  key(X,t+135,{hip:[4,76],lean:-34,curl:-8,head:26,a:[-30,-20],w:160,o:[-10,26],ff:[78,T[1]-2],bf:[-6,0]},{at:at_,e:'in3',plant:'b'});
  hold(Y,t+130);key(Y,t+135+120,{hip:[-34,62],lean:34,curl:24,head:-10,a:[40,8],o:[42,-4],ff:[20,0],bf:[-56,0]},{at:Y.base+f*64,e:'out5',slide:true});
  out.push({t:t+135,at:T,kind:'beat',by:X.id,boot:true});fx(Y,{t:t+140,kind:'skid',id:Y.id,t1:t+260});
  key(X,t+215,{hip:[8,60],lean:20,ff:[44,0],bf:[-34,0]},{e:'out'});return t+230;
}
// the burst before the blow: how many, and which way they go
function burst(A,D,t,n,out){
  const hs=pick(A,[['high','low','mid','high'],['mid','high','low','mid'],['low','high','high','low']]);let push=6;
  for(let i=0;i<n;i++){
    if(i===n-1&&n>1&&luck(A,.35)){t=kick(A,D,t,out);break;}
    const back=i%3===2;t=back?beat(D,A,t,138,hs[i%4],i,-6,out):beat(A,D,t,i?132:120,hs[i%4],i,push,out);push+=8;
  }
  return t;
}

/* ---------- the blow ---------- */
const heightOf=l=>l==='head'?'high':/leg/.test(l)?'low':'mid';
// the shapes a deciding blow can have: wind (before), body and w (at the contact), then the follow-through
const STRIKE={
  over:{wind:120,go:78,c:'high',body:{hip:[26,54],lean:38,curl:14,head:-34,a:[42,0],o:[-40,-10],ff:[58,0],bf:[-50,0]},w:-14,after:{a:[26,-46],w:-84,lean:50,hip:[30,48]}},
  rise:{wind:120,go:78,c:'low',body:{hip:[20,72],lean:-2,curl:-8,head:2,a:[44,10],o:[-30,-26],ff:[46,0],bf:[-46,0]},w:26,after:{a:[4,52],ae:1,w:128,lean:-16,hip:[18,80]}},
  spin:{wind:150,go:88,c:'mid',body:{hip:[22,56],lean:16,curl:12,head:-20,a:[46,4],o:[-42,4],ff:[54,0],bf:[-48,0]},w:2,after:{a:[-6,-14],w:-150,lean:22,hip:[26,54]}},
  leap:{wind:190,go:105,c:'high',arc:96,body:{hip:[14,52],lean:44,curl:16,head:-36,a:[42,-4],o:[-36,18],ff:[44,0],bf:[-46,0]},w:-28,after:{a:[28,-48],w:-86,lean:56,hip:[14,34]}},
  flip:{wind:250,go:100,c:'high',arc:104,turns:1,body:{hip:[14,46],lean:44,curl:18,head:-36,a:[42,-6],o:[-40,10],ff:[44,0],bf:[-46,0]},w:-30,after:{a:[28,-46],w:-88,lean:56,hip:[14,34]}},
  lunge:{wind:110,go:70,c:'thrust',body:{hip:[40,44],lean:50,curl:6,head:-44,a:[58,6],o:[-50,6],ff:[84,0],bf:[-66,0]},w:0,after:{a:[34,-6],w:2,lean:36,hip:[30,50]}},
  slide:{wind:120,go:110,c:'thrust',body:{hip:[2,26],lean:-10,curl:10,head:0,a:[54,14],o:[-40,-14],ff:[76,0],bf:[-20,0]},w:24,after:{a:[40,16],w:34,lean:4,hip:[4,34]}},
  dive:{wind:200,go:100,c:'thrust',arc:88,body:{hip:[10,58],lean:58,curl:6,head:-46,a:[56,-10],o:[-46,20],ff:[34,0],bf:[-60,0]},w:-20,after:{a:[40,-22],w:-24,lean:44,hip:[10,42]}}
};
function approach(A,D,t,kind,T,o){
  const s=STRIKE[kind],f=A.face,hv=A.prof.heavy?1.22:1,tw=t+Math.round(s.wind*(o.quick?.5:1)*hv),tc=tw+Math.round(s.go*hv);
  const body={rot:0,ae:-1,oe:-1,...s.body};if(A.shield)body.o=[10,-16];if(A.prof.two)body.a=[Math.min(body.a[0],40),body.a[1]];
  const aim=aimed(A,body,T,s.w,o.haft?'haft':null),from=A.base;
  fx(A,{t:t+20,kind:'dash',id:A.id,t1:tc,x0:from,x1:aim.at,face:f,big:s.arc>0});
  if(s.arc){                                          // off the floor: a crouch, the body thrown over, the weapon trailing it down
    key(A,t+50,{...POSE.crouch},{e:'out',plant:'both'});fx(A,{t:t+60,kind:'jump',x:from});
    const top=tw,mid=lerp(from,aim.at,s.turns?.62:.5);
    key(A,top,{hip:[0,64+s.arc],lean:s.turns?30:-24,curl:s.turns?34:-16,head:12,a:A.prof.fam==='thrust'?[-30,16]:[-16,40],ae:1,w:A.prof.fam==='thrust'?-8:156,o:[34,20],ff:[26,s.arc+22],bf:[-30,s.arc+34],rot:0},{at:mid,e:'skid',air:true,turns:s.turns?1:0});
    key(A,tc,aim.P,{at:aim.at,e:'in',ec:{w:'in3'},air:true});fx(A,{t:tc,kind:'land',x:aim.at,power:1.1});
  }else{
    if(kind==='spin'){key(A,tw-20,{hip:[6,54],lean:14,curl:10,a:[36,8],w:14,o:[-34,10],ff:[20,0],bf:[-20,6],rot:0},{face:-f,at:lerp(from,aim.at,.55),e:'in',air:true});A.face=f;}
    else if(!o.held)key(A,tw,{...coil(A,s.c),...(kind==='slide'?{hip:[-14,40]}:{})},{at:lerp(from,aim.at,.35),e:'out',slide:true});
    key(A,tc,aim.P,{at:aim.at,e:'in',ec:{w:'in3',ua:'in3',fa:'in3'},face:f,slide:true});
  }
  fx(A,{t:tw,kind:'swing',id:A.id});A.face=f;return {tc,aim,s};
}
function blow(M,aid,t,s){
  const A=M[aid],D=M[aid==='a'?'b':'a'],out=s.outcome,loc=s.loc||'chest',H=heightOf(loc),lost=s.lost||0,contacts=[];
  cut(A,t);cut(D,t);const f=A.face,held=!!A.chamber;A.chamber=null;
  const hurt=lost>0,stop=/^(parried|full)/.test(out),part=/^partial/.test(out),dodge=/^(evaded|miss|fumble)$/.test(out),bash=s.strike==='shield'&&A.shield;
  const standing=!A.down&&!D.down,thr=A.prof.fam==='thrust';
  if(!A.shield)A.last.oe=-1;
  // the burst
  let n=!standing||bash||s.cramped?0:s.defeated?pick(A,[2,3,3]):out==='fumble'?0:pick(A,[0,1,2,2,3]);
  if(A.prof.flex||D.prof.flex)n=Math.min(n,1);
  if(n)t=burst(A,D,t+20,n,contacts);
  // the shape of the deciding blow
  const big=s.defeated||lost>=6;let kind;
  if(A.down)kind=thr?'slide':'rise';else if(D.down)kind=thr?'dive':pick(A,['leap','flip','over']);
  else if(thr)kind=H==='low'?'slide':pick(A,big?['dive','lunge','lunge']:['lunge','slide','lunge','dive']);
  else kind=pick(A,H==='low'?['rise','spin','over']:big?['flip','leap','spin','rise']:['over','rise','spin','leap','flip']);
  if(A.prof.heavy&&kind==='flip')kind='leap';if(bash)kind='lunge';if(s.cramped)kind='over';
  if(s.impale)kind=D.down?'dive':A.down?'slide':'lunge';
  const o={quick:n>0||held,held:held&&!n&&STRIKE[kind].c==='mid',haft:!!s.cramped},sd=sample(D,t+400);
  // where it meets
  let T,def=null;const total=STRIKE[kind].wind*(o.quick?.5:1)*(A.prof.heavy?1.22:1)+STRIKE[kind].go*(A.prof.heavy?1.22:1),guess=t+total;
  if(stop||part){
    const y=D.down?46:H==='high'?132:H==='low'?48:96,x=sd.hx-f*58;T=[x,y];const useSh=(s.shield||/ward/.test(out))&&D.shield;
    if(D.down)def={P:{a:[34,30],ae:1,w:100,lean:-26,o:useSh?[36,28]:[-26,-46]},at:null};
    else if(useSh)def={P:{hip:[-10,H==='low'?48:60],lean:12,curl:12,head:-20,a:[-22,-22],w:140,o:[46,H==='high'?26:H==='low'?-30:0],ff:[40,0],bf:[-50,0],rot:0},at:x+f*62};
    else def=aimed(D,{hip:[-8,H==='low'?46:58],lean:H==='low'?24:0,curl:10,head:-12,a:[36,0],o:[14,-14],ff:[40,0],bf:[-50,0],rot:0,ae:-1},T,H==='low'?-48:H==='high'?28:98,'mid');
  }else{
    hold(D,guess-90);T=partAt(D,guess,loc);
    if(out==='miss'||out==='fumble')T=[T[0]-f*30,T[1]+(H==='low'?0:14)];
  }
  const {tc,aim,s:st}=bash?shieldBash(A,D,t,T):approach(A,D,t,kind,T,o);
  if(def){if(D.down)key(D,tc-10,def.P,{e:'out',plant:'both'});else key(D,tc-14,def.P,{at:def.at,e:'out5',slide:true});hold(D,tc);}
  let end=tc+420;const from=D.base;
  /* --- it is stopped --- */
  if(stop){
    contacts.push({t:tc,at:bash?shieldPoint(A,tc):D.down?weaponPoint(A,tc):T,kind:'clash'});
    if(!D.down){key(D,tc+130,{hip:[-34,50],lean:26,curl:16,head:-16},{at:from+f*62,e:'out5',slide:true});fx(D,{t:tc+10,kind:'skid',id:D.id,t1:tc+190});key(D,tc+420,ready(D),{e:'io'});}
    if(A.down)key(A,tc+300,ready(A),{e:'io'});
    else{ // thrown off it: a back handspring, or a stagger with the weapon knocked high
      if(standing&&!A.prof.heavy&&luck(A,.45)){key(A,tc+90,{hip:[-10,86],lean:-20,curl:-20,a:[10,44],ae:1,w:120,o:[-30,30],ff:[30,60],bf:[-10,70]},{at:A.base-f*40,e:'out',air:true});
        key(A,tc+330,{...POSE.crouch,rot:0},{at:A.base-f*96,e:'io',arc:46,air:true,turns:-1});fx(A,{t:tc+330,kind:'land',x:A.base,power:.6});key(A,tc+480,ready(A),{e:'io'});end=tc+490;}
      else{key(A,tc+110,{hip:[-14,66],lean:-22,curl:-10,head:14,a:[-8,40],ae:1,w:140,o:[30,4],ff:[34,0],bf:[-40,0]},{at:A.base-f*26,e:'out5',slide:true});key(A,tc+420,ready(A),{e:'io'});}}
  }
  /* --- it goes by --- */
  else if(dodge){
    contacts.push({t:tc,at:bash?shieldPoint(A,tc):weaponPoint(A,tc),kind:'miss'});
    if(out==='evaded'||s.prone)away(D,tc,H,f,s.prone);
    else if(!D.down){key(D,tc-10,H==='low'?{hip:[-10,78],lean:10,ff:[28,34],bf:[-30,30]}:{hip:[4,58],lean:-46,curl:-22,head:20,a:[-6,-40],o:[-30,-24],ff:[36,0],bf:[-34,0]},{at:from+f*18,e:'out5'});key(D,tc+380,ready(D),{e:'io'});}
    follow(A,tc,st,aim);
    if(out==='fumble'&&!A.down){key(A,tc+230,{hip:[30,44],lean:64,curl:22,head:-10,a:[40,-40],w:-70,o:[-50,20],ff:[60,0],bf:[-30,20]},{e:'io'});key(A,tc+420,{hip:[40,40],lean:46,ff:[70,0],bf:[10,0],o:[44,-20]},{e:'io'});end=tc+760;}
    key(A,end-20,ready(A),{e:'io'});end=Math.max(end,D.keys[D.keys.length-1].t);
  }
  /* --- it lands --- */
  else{
    let th=tc;
    if(part){contacts.push({t:tc,at:bash?shieldPoint(A,tc):weaponPoint(A,tc),kind:'clash'});th=tc+90;const T2=partAt(D,tc,loc),b=bash?{P:{...aim.P,hip:[aim.P.hip[0]+14,aim.P.hip[1]]},at:A.base+f*10}:aimed(A,{...aim.P,hip:[aim.P.hip[0]+8,aim.P.hip[1]]},T2,STRIKE[kind].w,o.haft?'haft':null);
      key(A,th,b.P,{at:b.at,e:'in',slide:true});hold(D,th);}
    contacts.push({t:th,at:bash?shieldPoint(A,th):weaponPoint(A,th,o.haft),kind:'hit'});
    if(s.defeated)return {tc,contacts,end:finish(A,D,th,{f,loc,H,lost,kind,st,aim,fx:s.fx||[],impale:s.impale,bash}),move:kind};
    if(s.impale){                                      // the point stays in: the wielder leans on it, or lets go of it
      key(A,th+60,{hip:[aim.P.hip[0]+6,aim.P.hip[1]-4]},{e:'out',plant:'both'});key(D,th+110,{hip:[-20,54],lean:30,curl:34,head:20,a:[20,-20],o:[34,-10],ff:[30,0],bf:[-48,0]},{at:from+f*22,e:'out5',slide:true});
      D.hurt=true;if(!s.held){key(A,th+360,ready(A),{at:A.base-f*70,e:'out',arc:16});key(D,th+420,ready(D),{e:'io'});}else hold(A,th+380);end=th+430;
    }else{
      follow(A,th,st,aim);end=struck(D,th,{f,lost,H,loc,fall:s.fall,from});
      if(!A.down&&hurt&&luck(A,.6))flourish(A,th+230,end);else key(A,Math.max(th+380,end-40),ready(A),{e:'io'});
      end=Math.max(end,A.keys[A.keys.length-1].t);
    }
  }
  return {tc,contacts,end,move:kind,beats:n};
}
const weaponPoint=(m,t,haft)=>{const j=joints(m,t),L=haft?Math.min(34,m.prof.to*.4):m.prof.tip,k=Math.min(1,L/j.blen);return [j.Hn[0]+(j.tip[0]-j.Hn[0])*k,j.Hn[1]+(j.tip[1]-j.Hn[1])*k];};
const shieldPoint=(m,t)=>{const j=joints(m,t);return [j.oHn[0]+m.face*16,j.oHn[1]];};
function shieldBash(A,D,t,T){
  const f=A.face,tw=t+110,tc=tw+80,at_=T[0]-f*88;fx(A,{t:t+20,kind:'dash',id:A.id,t1:tc,x0:A.base,x1:at_,face:f});
  const P={hip:[34,50],lean:40,curl:8,head:-30,a:[-34,-12],w:170,o:[52,clamp(T[1]-86,-40,40)],ff:[66,0],bf:[-58,0],rot:0};
  key(A,tw,{...POSE.coilSide,o:[-10,-4],a:[-26,-26],w:190},{e:'out',at:lerp(A.base,at_,.4),slide:true});key(A,tc,P,{at:at_,e:'in3',slide:true});
  return {tc,aim:{P},s:{after:{hip:[40,54],lean:28,o:[50,0]}}};
}
function follow(A,t,st,aim,brief){if(A.down){key(A,t+90,{a:st.after.a,ae:st.after.ae||-1,w:st.after.w},{e:'out',plant:'both'});return;}
  key(A,t+95,{...aim.P,...st.after},{e:'out5',plant:'both'});if(!brief)key(A,t+230,{hip:[st.after.hip[0]+4,st.after.hip[1]-2]},{e:'out',plant:'both'});}
// a spin of the weapon that says so
function flourish(A,t,end){const e=Math.max(t+330,end-20);key(A,t+150,{...ready(A),hip:[0,76],lean:-6,a:[26,18],w:90},{e:'out'});key(A,e-60,{a:[30,2],w:70},{e:'io',plant:'both',wturn:A.prof.len>140?1:2});key(A,e,ready(A),{e:'out',plant:'both'});}

/* ---------- being hit ---------- */
function struck(D,t,o){
  const {f,lost,H,fall}=o,x=D.base;D.hurt=lost>0||D.hurt;
  if(D.down){key(D,t+70,{hip:[-6,24],lean:-66,head:36,a:[30,30],ae:1},{at:x+f*16,e:'out5',slide:true});key(D,t+360,POSE.prop,{at:x+f*34,e:'io',slide:true});return t+380;}
  const snap=H==='high'?{lean:-30,curl:-26,head:-46}:H==='low'?{lean:44,curl:20,head:-20,ff:[-6,20]}:{lean:34,curl:44,head:-24};
  if(!lost){key(D,t+70,{hip:[-14,62],...snap,ff:[28,0]},{at:x+f*16,e:'out5',slide:true});key(D,t+320,ready(D),{e:'io'});return t+340;}
  if(fall){                                            // legs gone: turned over in the air and dropped
    key(D,t+60,{hip:[-10,72],...snap,a:[24,34],ae:1,w:110,o:[30,30],ff:[30,30],bf:[-20,20]},{at:x+f*20,e:'out5',air:true});
    key(D,t+330,{...POSE.prop,hip:[-6,12]},{at:x+f*(60+lost*8),e:'in',arc:44+lost*4,air:true,turns:-1});fx(D,{t:t+330,kind:'land',x:x+f*(60+lost*8),power:1.2});
    key(D,t+440,{hip:[-6,24]},{at:x+f*(80+lost*8),e:'out',air:true});key(D,t+540,POSE.prop,{at:x+f*(92+lost*8),e:'in',slide:true});D.down='prop';return t+560;
  }
  if(lost>=6){                                         // blown off the feet, over backwards, and somehow standing
    key(D,t+70,{hip:[-20,88],lean:-20,curl:-34,head:-30,a:[40,20],w:60,o:[44,16],ff:[44,60],bf:[20,40]},{at:x+f*40,e:'out',air:true});
    key(D,t+350,{...POSE.crouch,hip:[-6,36],o:[-16,-52],rot:0},{at:x+f*(120+lost*6),e:'lin',arc:60,air:true,turns:-1});fx(D,{t:t+10,kind:'ghost',id:D.id,t1:t+350});
    fx(D,{t:t+350,kind:'land',x:x+f*(120+lost*6),power:1.1});key(D,t+520,{hip:[-6,34]},{at:x+f*(168+lost*6),e:'skid',slide:true});fx(D,{t:t+350,kind:'skid',id:D.id,t1:t+520});key(D,t+760,ready(D),{e:'io'});return t+780;
  }
  if(lost>=3){                                         // spun right round
    key(D,t+60,{hip:[-14,64],...snap,a:[30,24],w:40,o:[20,30]},{at:x+f*26,e:'out5',slide:true});
    key(D,t+190,{hip:[0,58],lean:26,curl:26,head:20,a:[-20,-40],w:-120,o:[36,-20],ff:[24,0],bf:[-24,4]},{face:f,at:x+f*62,e:'lin',air:true});D.face=-f;
    key(D,t+330,{hip:[-18,46],lean:30,curl:26,head:-20,a:[18,-34],w:10,o:[14,-36],ff:[36,0],bf:[-46,0]},{face:-f,at:x+f*96,e:'out',slide:true});fx(D,{t:t+190,kind:'skid',id:D.id,t1:t+330});key(D,t+590,ready(D),{e:'io'});return t+610;
  }
  key(D,t+60,{hip:[-18,60],...snap,a:[26,-20],o:[20,-10],ff:[28,0]},{at:x+f*30,e:'out5',slide:true});fx(D,{t,kind:'skid',id:D.id,t1:t+140});key(D,t+180,{hip:[-14,54],lean:24,curl:24,head:-14},{at:x+f*44,e:'out',slide:true});key(D,t+430,ready(D),{e:'io'});return t+440;
}
// out of the way. The rules leave an evader on the ground, so the best of these end there
function away(D,tc,H,f,prone){
  const x=D.base;if(D.down){key(D,tc-20,{hip:[-6,16],rot:0},{at:x+f*60,e:'io',turns:-1,air:true});key(D,tc+160,POSE.prop,{at:x+f*96,e:'out',slide:true});return;}
  const how=pick(D,H==='low'?['back','back','roll']:['limbo','back','roll']);
  if(how==='back'){                                    // a back handspring from under it, then a second, sliding out low
    key(D,tc-120,POSE.crouch,{e:'out',plant:'both'});key(D,tc-10,{hip:[-10,92],lean:-30,curl:-30,head:-20,a:[-10,46],ae:1,w:120,o:[-30,40],oe:1,ff:[30,60],bf:[0,74],oe:1},{at:x+f*50,e:'out',air:true});
    key(D,tc+210,{...POSE.crouch,rot:0,o:[-14,-50],oe:-1},{at:x+f*140,e:'lin',arc:42,air:true,turns:-1});fx(D,{t:tc+210,kind:'land',x:x+f*140,power:.7});
  }else if(how==='limbo'){                             // bent over backwards under the edge
    key(D,tc-14,{hip:[14,42],lean:-76,curl:-10,head:4,a:[-20,-26],w:200,o:[-34,-20],ff:[42,0],bf:[-20,0]},{at:x+f*10,e:'out5'});key(D,tc+130,{hip:[10,36],lean:-82},{e:'out',plant:'both'});
  }else{                                               // off the line, over a shoulder
    key(D,tc-90,{hip:[-10,48],lean:40,curl:40},{e:'out',plant:'both'});key(D,tc+190,{...POSE.crouch,hip:[-4,28],rot:0},{at:x+f*120,e:'io',arc:14,air:true,turns:-1});fx(D,{t:tc+190,kind:'dust',x:x+f*120,n:7,dir:f});
  }
  if(prone){key(D,tc+400,POSE.prop,{at:D.base+f*24,e:'io',slide:true});D.down='prop';}else key(D,tc+420,ready(D),{e:'io'});
}

/* ---------- the last blow ---------- */
function finish(A,D,t,o){
  const {f,loc,H,lost,st,aim}=o,x=D.base,has=k=>o.fx.includes(k),wasDown=!!D.down;D.over=A.over=true;D.down='flat';fx(A,{t,kind:'finish',id:D.id});
  let how=wasDown?'ground':o.bash||has('bash')?'wall':o.impale||A.prof.fam==='thrust'&&!A.down&&luck(A,.6)?'skewer':has('trip')?'spike':has('bleed')||has('choose')&&H!=='low'?'pass':A.down?'sky':pick(A,['pass','sky','wall','spike']);
  A.finished=how;const win=(tt,p)=>{key(A,tt,POSE.proud,{at:p==null?A.base:p,e:'io'});return tt;};
  if(how==='ground'){follow(A,t,st,aim);key(D,t+60,{hip:[-4,26],lean:-70,head:40,a:[40,40],ae:1,ff:[60,40]},{at:x+f*8,e:'out5',air:true});key(D,t+260,POSE.flat,{at:x+f*20,e:'in',air:true});fx(D,{t:t+260,kind:'land',x:x+f*20,power:1.3});win(t+900);return t+920;}
  if(how==='pass'){
    // straight through and out the other side. Nothing happens. Then it does
    const far=x+f*170,run=clamp(Math.abs(far-A.base)*.42,80,190);key(A,t+run,{hip:[20,46],lean:44,curl:12,head:-36,a:[-30,6],w:178,o:[-20,-30],ff:[66,0],bf:[-56,0]},{at:far-f*20,e:'out',slide:true});key(A,t+run+160,{hip:[10,44],lean:30},{at:far,e:'out5',slide:true});
    fx(A,{t,kind:'dash',id:A.id,t1:t+run+40,x0:x-f*80,x1:far,face:f,big:true});fx(A,{t:t+run,kind:'skid',id:A.id,t1:t+run+160});
    hold(D,t+40);key(D,t+70,{lean:20,curl:14,head:-10},{e:'out',plant:'both'});hold(D,t+620);fx(D,{t:t+620,kind:'burst',id:D.id,loc});
    key(D,t+700,{hip:[-6,60],lean:-14,curl:-20,head:-30,a:[10,30],o:[-10,30],w:70},{e:'out5',plant:'both'});key(D,t+960,POSE.knees,{e:'in'});fx(D,{t:t+960,kind:'land',x,power:.5});key(D,t+1180,{hip:[-2,36],lean:26,curl:30,head:36},{e:'io',plant:'both'});
    key(D,t+1430,POSE.face,{at:x-f*20,e:'in'});fx(D,{t:t+1430,kind:'land',x:x-f*30,power:1.1});
    key(A,t+640,{hip:[6,50],w:150,a:[0,-20]},{e:'io',plant:'both'});win(t+1100);return t+1450;
  }
  if(how==='sky'){
    // up, and up after them, and all the way back down
    follow(A,t,st,aim,true);key(D,t+50,{hip:[-6,90],lean:-30,curl:-34,head:-40,a:[30,-40],o:[34,-30],w:-60,ff:[30,40],bf:[10,30]},{at:x+f*16,e:'out',air:true});
    key(D,t+430,{hip:[0,250],lean:-70,curl:-20,head:-10,a:[-30,-40],o:[-20,-46],ff:[40,230],bf:[10,220]},{at:x+f*50,e:'skid',air:true,turns:-1});fx(D,{t,kind:'ghost',id:D.id,t1:t+640});
    if(!A.last)return t;key(A,t+250,POSE.crouch,{at:x-f*40,e:'out',slide:true});fx(A,{t:t+260,kind:'jump',x:x-f*40});
    key(A,t+440,{hip:[0,268],lean:-20,curl:-20,head:20,a:[-14,42],ae:1,w:150,o:[30,20],ff:[30,240],bf:[-26,220],rot:0},{at:x-f*20,e:'skid',air:true});
    key(A,t+520,{hip:[10,262],lean:46,curl:20,head:-30,a:[36,-30],ae:-1,w:-60,o:[-40,20],ff:[36,250],bf:[-40,240]},{at:x-f*6,e:'in3',air:true});fx(A,{t:t+500,kind:'swing',id:A.id});fx(A,{t:t+520,kind:'thump',at:[x+f*44,250],power:1.6});
    hold(D,t+520);key(D,t+650,{...POSE.flat,hip:[0,12]},{at:x+f*76,e:'in',air:true});fx(D,{t:t+650,kind:'crater',x:x+f*76,power:2.4});key(D,t+790,{...POSE.flat,hip:[0,52],head:20,a:[-10,40],o:[10,40],ff:[60,50],bf:[40,40]},{at:x+f*92,e:'out',air:true});key(D,t+960,POSE.flat,{at:x+f*104,e:'in',air:true});fx(D,{t:t+960,kind:'land',x:x+f*104,power:1});
    key(A,t+800,{...POSE.crouch,o:[4,-52]},{at:x-f*60,e:'in',air:true});fx(A,{t:t+800,kind:'land',x:x-f*60,power:.8});win(t+1350);return t+1370;
  }
  if(how==='wall'){
    follow(A,t,st,aim);const d=430;key(D,t+60,{hip:[-10,84],lean:20,curl:50,head:10,a:[56,10],o:[56,-6],w:20,ff:[56,70],bf:[50,40]},{at:x+f*70,e:'out',air:true});fx(D,{t,kind:'ghost',id:D.id,t1:t+330});
    key(D,t+300,{hip:[0,96],lean:-6,curl:6,head:-20,a:[-20,50],ae:1,o:[20,50],oe:1,w:110,ff:[20,20],bf:[-6,26]},{at:x+f*d,e:'lin',arc:16,air:true});fx(D,{t:t+300,kind:'wall',x:x+f*(d+22),y:110,power:2.2});
    hold(D,t+430);key(D,t+640,{...POSE.knees,ae:-1,oe:-1},{at:x+f*(d-10),e:'in',air:true});fx(D,{t:t+640,kind:'land',x:x+f*d,power:.7});key(D,t+800,{lean:30,curl:34,head:30},{e:'io',plant:'both'});key(D,t+1050,POSE.face,{at:x+f*(d-40),e:'in'});fx(D,{t:t+1050,kind:'land',x:x+f*(d-60),power:1});win(t+950);return t+1070;
  }
  if(how==='skewer'){
    // lifted on the point, held up there, and booted off it
    const up=A.prof.to>90;key(A,t+60,{hip:[aim.P.hip[0],aim.P.hip[1]-4]},{e:'out',plant:'both'});key(D,t+90,{hip:[-14,60],lean:36,curl:44,head:24,a:[30,-30],o:[40,-12],w:-30},{at:x+f*10,e:'out5',slide:true});
    const lift=up?70:20;key(A,t+430,{hip:[0,72],lean:-8,curl:-6,head:8,a:[36,up?20:6],w:up?36:14,ff:[34,0],bf:[-34,0]},{e:'io'});key(D,t+430,{hip:[-6,70+lift],lean:40,curl:40,head:40,a:[-6,-56],o:[10,-56],w:-86,ff:[10,30+lift-20],bf:[-10,20+lift-20]},{at:x-f*10,e:'io',air:true});fx(D,{t:t+430,kind:'spurt',id:D.id,loc,n:10,dir:f});
    hold(A,t+760);hold(D,t+760);key(A,t+840,{hip:[-6,74],lean:-30,curl:-6,head:20,a:[-20,-16],w:20,ff:[76,86],bf:[-10,0]},{e:'in',plant:'b'});fx(A,{t:t+840,kind:'thump',at:[A.base+f*90,96],power:1.2});fx(D,{t:t+840,kind:'spurt',id:D.id,loc,n:24,dir:-f});
    key(D,t+850,{},{e:'lin',plant:'both'});key(D,t+1110,POSE.flat,{at:x+f*120,e:'in',arc:20,air:true});fx(D,{t:t+1110,kind:'land',x:x+f*120,power:1.4});key(D,t+1250,{...POSE.flat,hip:[-4,18]},{at:x+f*160,e:'out',air:true});key(D,t+1370,POSE.flat,{at:x+f*176,e:'in',slide:true});win(t+1300);return t+1390;
  }
  // spike: taken by the legs, turned right over, and pinned before they stop bouncing
  follow(A,t,st,aim,true);key(D,t+60,{hip:[-6,80],lean:30,curl:20,head:20,a:[30,40],ae:1,o:[30,40],oe:1,ff:[40,70],bf:[20,60]},{at:x+f*10,e:'out',air:true});key(D,t+360,{...POSE.flat,ae:-1,oe:-1},{at:x+f*50,e:'in',arc:70,air:true,turns:-1});fx(D,{t:t+360,kind:'crater',x:x+f*50,power:1.8});key(D,t+450,{...POSE.flat,hip:[-4,28]},{at:x+f*54,e:'out',air:true});key(D,t+560,POSE.flat,{at:x+f*56,e:'in',air:true});
  key(A,t+280,POSE.crouch,{at:x-f*50,e:'out',slide:true});key(A,t+470,{hip:[0,150],lean:10,curl:20,head:10,a:[10,46],ae:1,w:-88,o:[16,46],oe:1,ff:[20,110],bf:[-20,120]},{at:x+f*10,e:'out',air:true});key(A,t+590,{hip:[0,46],lean:30,curl:24,head:10,a:[34,-8],ae:-1,w:-86,o:[30,0],oe:-1,ff:[20,0],bf:[-30,0]},{at:x-f*6,e:'in3',air:true});fx(A,{t:t+590,kind:'crater',x:x+f*46,power:1.8});fx(D,{t:t+590,kind:'spurt',id:D.id,loc:'chest',n:18,dir:0});
  hold(A,t+1000);win(t+1450,x-f*60);return t+1470;
}

/* ---------- everything else a fight needs ---------- */
function trip(M,aid,t,s){
  const A=M[aid],D=M[aid==='a'?'b':'a'];if(!A||D.down||A.over||D.over)return {tc:t,contacts:[],end:t};
  cut(A,t);cut(D,t);const f=A.face,x=D.base,v=sample(D,t+150),T=[v.fx,8],tc=t+190;
  // down on one hand, the leg whipped round along the floor
  key(A,t+90,{hip:[-4,34],lean:44,curl:20,head:-20,a:[-10,-30],w:150,o:[20,-50],ff:[-30,6],bf:[10,0],rot:0},{at:T[0]-f*88,e:'out',slide:true});key(A,tc,{hip:[0,28],lean:-24,curl:10,head:0,a:[-30,10],w:170,o:[-26,-44],ff:[82,7],bf:[-10,0]},{e:'in3',plant:'b'});fx(A,{t:tc-60,kind:'swing',id:A.id});dust(A,tc,T[0],8,f);
  hold(D,tc);
  if(s.fell){key(D,tc+70,{hip:[-10,72],lean:-50,curl:-10,head:20,a:[20,44],ae:1,o:[-10,44],oe:1,ff:[60,66],bf:[44,50]},{at:x+f*6,e:'out',air:true});key(D,tc+250,{...POSE.prop,ae:-1,oe:-1},{at:x+f*20,e:'in',air:true});fx(D,{t:tc+250,kind:'land',x:x+f*10,power:1.3});key(D,tc+340,{hip:[-6,24]},{e:'out',air:true});key(D,tc+430,POSE.prop,{e:'in',slide:true});D.down='prop';}
  else{key(D,tc+20,{hip:[0,92],lean:18,curl:20,a:[20,20],ff:[24,44],bf:[-20,50]},{at:x+f*10,e:'out5',air:true});key(D,tc+260,{...POSE.crouch},{at:x+f*46,e:'in',air:true});fx(D,{t:tc+260,kind:'land',x:x+f*46,power:.5});key(D,tc+430,ready(D),{e:'io'});}
  key(A,tc+120,{ff:[70,2],hip:[-4,30]},{e:'out',plant:'b'});key(A,tc+430,ready(A),{e:'io'});return {tc,contacts:[{t:tc,at:T,kind:'trip'}],end:tc+440,move:'sweep'};
}
function counterDisarm(M,did,t){
  const D=M[did],A=M[did==='a'?'b':'a'];if(D.over||A.over)return {tc:t,contacts:[],end:t};cut(D,t);cut(A,t);const f=D.face,tc=t+150;
  // the blade wound round, and a rising kick to the hand
  const j=joints(A,t+120),T=[j.Hn[0],clamp(j.Hn[1],50,120)],at_=T[0]-f*80;hold(A,tc);
  if(D.down)key(D,tc,{a:[40,34],ae:1,w:70},{e:'in3',plant:'both'});
  else{key(D,t+70,{hip:[-4,66],lean:14,a:[34,6],w:60,ff:[10,20],bf:[-14,0],rot:0},{at:at_-f*10,e:'out',wturn:1});key(D,tc,{hip:[2,78],lean:-32,curl:-10,head:24,a:[-20,-20],w:120,o:[-30,20],ff:[78,T[1]],bf:[-8,0]},{at:at_,e:'in3',plant:'b'});}
  key(A,tc+90,{hip:[-16,70],lean:-26,curl:-16,head:-16,a:[-6,50],ae:1,o:[30,20],ff:[30,0],bf:[-40,0]},{at:A.base+f*24,e:'out5',slide:true});key(A,tc+440,ready(A),{e:'io'});key(D,tc+160,{hip:[4,70],lean:10,ff:[36,0],bf:[-30,0]},{e:'out'});flourish(D,tc+170,tc+480);
  return {tc,contacts:[{t:tc,at:T,kind:'disarm'}],end:tc+500,move:'kick'};
}
function press(A,D,t){
  if(A.over||D.over)return t;cut(A,t);cut(D,t);const f=A.face,out=[];
  if(!A.down&&!D.down){t=beat(A,D,t,120,'high',0,16,out);t=beat(A,D,t,110,'low',2,24,out);}
  const e=t+150,T=partAt(D,t,'head'),a=aimed(A,{hip:[26,56],lean:32,curl:8,head:-30,a:[52,6],o:[-40,0],ff:[60,0],bf:[-50,0],rot:0},[T[0]-f*22+(D.down?0:f*40),T[1]-4],4);
  key(A,e,a.P,{at:a.at,e:'back',slide:true});if(!D.down)key(D,e,{hip:[-24,60],lean:-26,curl:-16,head:-14,a:[10,-40],w:-40,o:[-20,-10],ff:[30,0],bf:[-50,0]},{at:D.base+f*40,e:'out5',slide:true});
  for(const c of out)fx(A,{t:c.t,kind:'spark',at:c.at});return e+160;
}
function overextend(m,t){if(m.over||m.down)return t;cut(m,t);const f=m.face,x=m.base;key(m,t+130,{hip:[34,42],lean:66,curl:20,head:-20,a:[50,-44],w:-60,o:[-54,24],ff:[66,0],bf:[-40,24]},{at:x+f*30,e:'out5'});key(m,t+330,{hip:[44,38],lean:52,curl:24,a:[40,-54],o:[44,-20],ff:[76,0],bf:[20,0]},{at:x+f*44,e:'io'});dust(m,t+330,x+f*90,6,f);key(m,t+620,ready(m),{at:x+f*20,e:'io'});return t+640;}
function flinch(m,t){if(m.over)return t;cut(m,t);m.hurt=true;key(m,t+70,m.down?{lean:-60,head:30}:{hip:[-12,58],lean:30,curl:40,head:-20},{e:'out5',plant:'both'});key(m,t+400,ready(m),{e:'io'});return t+410;}
function fall(m,t){
  if(m.down==='flat'||m.down&&!m.over)return t;cut(m,t);const f=m.face,x=m.base;
  if(m.over){key(m,t+260,POSE.knees,{e:'in'});fx(m,{t:t+260,kind:'land',x,power:.5});key(m,t+480,{lean:28,curl:32,head:34},{e:'io',plant:'both'});key(m,t+720,POSE.face,{at:x+f*24,e:'in'});fx(m,{t:t+720,kind:'land',x:x+f*30,power:1});m.down='flat';return t+740;}
  key(m,t+150,{hip:[-20,44],lean:-40,curl:0,head:20,a:[24,30],ae:1,o:[-20,-20],ff:[44,40],bf:[10,10]},{at:x-f*10,e:'in',air:true});key(m,t+290,{...POSE.prop,ae:-1},{at:x-f*26,e:'in',air:true});fx(m,{t:t+290,kind:'land',x:x-f*30,power:.9});m.down='prop';return t+300;
}
function stand(m,t){                                   // a kip-up: legs over, a snap, and up
  cut(m,t);const f=m.face,x=m.base;m.down=false;m.over=false;key(m,t+140,{hip:[-20,26],lean:-88,curl:30,head:20,a:[-20,30],o:[-24,28],ff:[-20,86],bf:[-34,80],w:170},{e:'out',air:true});
  key(m,t+330,{...POSE.crouch,rot:0},{at:x+f*14,e:'in',arc:40,air:true});fx(m,{t:t+330,kind:'land',x:x+f*14,power:.7});key(m,t+470,ready(m),{e:'back',plant:'both'});return t+480;
}
function recover(m,t,g){
  const o=other(m);if(!o||m.down||m.over)return t;cut(m,t);const f=m.id==='a'?1:-1,a=m.pair.a,b=m.pair.b,mid=(a.base+b.base)/2;
  // (after a blow that went right through or spun somebody round, each goes back to their own side)
  let to=mid-f*g/2;const st=m.stance;if(st==='inside'||st==='keep')to=o.base-f*g;else if((st==='kept'||st==='cramped')&&(o.base-m.base)*f>40)to=m.base;
  if(!m.pair.goal||m.pair.goalT!==t){m.pair.goal={a:a.base,b:b.base};m.pair.goalT=t;}const q=m.pair.goal;mid;
  if(st==='inside'||st==='keep')to=q[o.id]-f*g;else if(!st)to=(q.a+q.b)/2-f*g/2;
  const d=to-m.base;m.face=f;if(Math.abs(d)<14){key(m,t+240,ready(m),{face:f,e:'io'});return t+240;}
  const fwd=d*f>0,far=Math.abs(d)>150;
  if(fwd){key(m,t+90,{hip:[14,52],lean:40,curl:10,head:-30,a:[-20,-24],w:160},{face:f,e:'out',plant:'both'});key(m,t+270,{hip:[10,50],lean:32,a:[-10,-26],ff:[50,0],bf:[-50,0]},{face:f,at:to,e:'out',slide:true});fx(m,{t:t+90,kind:'dash',id:m.id,t1:t+270,x0:to-d,x1:to,face:f});fx(m,{t:t+200,kind:'skid',id:m.id,t1:t+280});}
  else if(far&&!m.prof.heavy&&!m.hurt){key(m,t+90,POSE.crouch,{face:f,e:'out',plant:'both'});key(m,t+360,{...POSE.crouch,rot:0},{face:f,at:to,e:'io',arc:74,air:true,turns:-1});fx(m,{t:t+360,kind:'land',x:to,power:.6});key(m,t+500,ready(m),{e:'back',plant:'both'});return t+510;}
  else{key(m,t+70,{hip:[6,54],lean:20},{face:f,e:'out',plant:'both'});key(m,t+260,{hip:[-8,52],lean:20,ff:[40,0],bf:[-46,0]},{face:f,at:to,e:'out',arc:16,air:true});dust(m,t+260,to,5,-f);}
  key(m,t+440,ready(m),{e:'back',plant:'both'});return t+450;
}
function lower(m,t){const l=m.keys[m.keys.length-1].t;m.over=true;if(l>t)return l;key(m,t+420,POSE.proud,{e:'io'});return t+420;}
function celebrate(m,t){
  if(m.down)return t;t=Math.max(t,m.keys[m.keys.length-1].t);const how=pick(m,['twirl','raise','rest']);
  if(how==='twirl'){key(m,t+240,{...POSE.proud,a:[34,20],w:90},{e:'out',plant:'both'});key(m,t+900,{a:[34,16],w:90},{e:'io',plant:'both',wturn:3});key(m,t+1150,{a:[-6,-52],w:-60},{e:'back',plant:'both'});return t+1150;}
  if(how==='raise'){key(m,t+300,{...POSE.proud,hip:[0,84],lean:-12,curl:-10,head:-6,a:[8,58],ae:1,w:94,o:[-30,-40]},{e:'back',plant:'both'});key(m,t+500,{hip:[0,76],a:[10,46]},{e:'io',plant:'both'});key(m,t+680,{hip:[0,84],a:[8,58]},{e:'back',plant:'both'});return t+1500;}
  key(m,t+420,{...POSE.proud,a:[-26,38],ae:1,w:158,o:[14,-50]},{e:'back',plant:'both'});return t+900;
}
function surrender(m,t){cut(m,t);m.over=true;key(m,t+300,{...POSE.knees,lean:0},{e:'in'});fx(m,{t:t+300,kind:'land',x:m.base,power:.4});key(m,t+560,{...POSE.knees,lean:4,curl:10,head:30,a:[20,50],ae:1,o:[-14,52],oe:1},{e:'io',plant:'both'});return t+580;}
function withdraw(M,aid,t,s){
  const A=M[aid],D=M[aid==='a'?'b':'a'];cut(A,t);cut(D,t);const f=A.face,T=partAt(D,t+200,s.loc),tc=t+330;
  // a boot against them, and a pull
  if(!A.down&&!D.down){key(A,t+190,{hip:[-14,66],lean:-14,curl:4,head:0,a:[42,0],w:4,ff:[60,64],bf:[-26,0],rot:0},{at:T[0]-f*(A.prof.tip+30),e:'out'});key(A,tc,{hip:[-26,62],lean:-40,a:[10,4]},{e:'in3',plant:'b'});}
  else key(A,tc,{lean:-40,a:[-10,4]},{e:'in3',plant:'both'});
  hold(D,tc-30);const contacts=[{t:tc,at:T,kind:'tear'}];
  if(s.defeated){D.over=A.over=true;D.down='flat';fx(A,{t:tc,kind:'finish',id:D.id});key(D,tc+90,{hip:[4,60],lean:-20,curl:-30,head:-30},{e:'out5',plant:'both'});key(D,tc+420,POSE.knees,{e:'in'});key(D,tc+900,POSE.face,{at:D.base-f*20,e:'in'});fx(D,{t:tc+900,kind:'land',x:D.base,power:1});key(A,tc+500,POSE.proud,{e:'io'});return {tc,contacts,end:tc+920};}
  key(D,tc+90,D.down?{lean:-60}:{hip:[2,56],lean:40,curl:40,head:-20,o:[26,-20]},{e:'out5',plant:'both'});D.hurt=true;key(D,tc+420,ready(D),{e:'io'});key(A,tc+150,A.down?{}:{hip:[-20,58],lean:-10,ff:[30,0],bf:[-44,0]},{at:A.base-f*20,e:'out'});key(A,tc+420,ready(A),{e:'io'});return {tc,contacts,end:tc+440};
}
function speed(m,t){const a=joints(m,t-8),b=joints(m,t+8),d=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1])/16;return {body:d(a.P,b.P),tip:d(a.tip,b.tip),foot:Math.max(d(a.F,b.F),d(a.bF,b.bF))};}

const api={DIM,SHIELD_R,POSE,extent,profile,fighter,gap,place,setRange,vary:setVary,intent,blow,trip,counterDisarm,press,overextend,flinch,fall,stand,recover,lower,celebrate,surrender,withdraw,partAt,joints,sample,speed,takeFx,key,cut,STRIKE,seed:(m,n)=>{m.pair.r=1+Math.abs(n)%2147483000;}};
root.PitMoves=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
