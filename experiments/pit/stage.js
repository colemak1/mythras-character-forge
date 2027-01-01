// The Pits, rebuilt: the picture. One canvas. The movement is moves.js; this file only
// paints it, frames it and times it. It is told what happened (the engine's events) and never decides anything.
//
// The idea: a blow is declared, the weapon goes up, and the world holds its breath there while the dice are read. Then
// it all comes down at once.
(function(root){
'use strict';
const C=root.PitMoves;
const LOCKEY={Head:'head',Chest:'chest',Abdomen:'abdomen','Right Arm':'rarm','Left Arm':'larm','Right Leg':'rleg','Left Leg':'lleg'};
const FXKEY={choose:'choose',bash:'bash',stun:'stun',bleed:'bleed',circumventParry:'circumvent',entangle:'entangle',maximize:'maximise',bypassArmour:'bypass',sunder:'sunder'};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),rnd=(a,b)=>a+Math.random()*(b-a),lerp=(a,b,u)=>a+(b-a)*u;
// how a weapon is drawn, by its Core table key (the same shapes the arena has always used)
function shape(key,two){
  const k=String(key||''),K=(kind,len,x)=>({kind,len,hands:two?2:1,...x});
  if(/^(dagger|knife|main-gauche)$/.test(k))return K('blade',50);
  if(k==='shortsword')return K('blade',68);if(k==='hatchet')return K('axe',58);
  if(/^(falchion|sabre|scimitar)$/.test(k))return K('blade',84,{curve:1});
  if(k==='rapier')return K('blade',112,{thin:1});if(k==='sword')return K('blade',92);if(k==='longsword')return K('blade',104);
  if(k==='greatsword')return K('blade',130);if(k==='longsword-2h')return K('blade',118);
  if(k==='battleaxe-2h')return K('axe',90);if(k==='great-axe')return K('axe',120);if(k==='battleaxe')return K('axe',84);
  if(/^(halberd-poleaxe|glaive-rhomphaia)$/.test(k))return K('polearm',176);
  if(k==='trident')return K('trident',150);if(k==='spear')return K('spear',150);if(/^(longspear|xyston)$/.test(k))return K('spear',190);if(k==='pike-sarissa')return K('spear',230);
  if(k==='quarterstaff')return K('staff',132);if(k==='club')return K('club',66);if(k==='mace')return K('club',70);
  if(/^great-(club|hammer)$/.test(k))return K('club',118,{hammer:/hammer/.test(k)});if(k==='military-pick')return K('pick',82);
  if(/^(flail|military-flail|ball-chain|chain)$/.test(k))return K('chain',/military/.test(k)?110:84);
  if(k==='whip')return K('whip',150);if(k==='net')return K('net',70);
  return K('staff',90);
}
// four hours of the day. sky top, sky bottom, sun, far wall, crowd, sand, sand in shadow
// (the hues of the site's Home painting, blue and rose, at full strength: this is where the site gets loud)
const SKY={
  dawn:{top:'#4f7fd0',low:'#ffc3b0',sun:'#fff1d8',wall:'#b8695f',crowd:'#74384a',sand:'#f3d9b6',shade:'#d6ad86',sx:.24,sy:.5,sr:64},
  noon:{top:'#1f6fc4',low:'#a9def0',sun:'#ffffff',wall:'#cf8a5b',crowd:'#87493a',sand:'#f8e0b0',shade:'#dcb57c',sx:.72,sy:.2,sr:46},
  dusk:{top:'#3a37a0',low:'#ff8d83',sun:'#ffe0b8',wall:'#7d2f55',crowd:'#451c43',sand:'#f0b98c',shade:'#c98668',sx:.5,sy:.5,sr:96},
  night:{top:'#131a4e',low:'#6d5fc0',sun:'#f6f2ff',wall:'#3a3280',crowd:'#1e1b4c',sand:'#a99cdc',shade:'#8073b8',sx:.78,sy:.22,sr:40},
  // kept for the freedom fight: a low sun behind a full house
  finale:{top:'#8c1f2f',low:'#ffc35e',sun:'#fff6d6',wall:'#5c1a2c',crowd:'#2c0d1c',sand:'#f6cf8a',shade:'#cf9a55',sx:.5,sy:.58,sr:150}
};
const INK='#17100f',STEEL='#fff6df',WOOD='#6b3a1d',RED='#a30f1d';

/* ---------- sound: small, made on the spot, off until asked for by a tap ---------- */
const Sound=(()=>{
  let ac=null,out=null,on=true,noise=null;
  function wake(){
    if(ac||!on)return;try{ac=new (root.AudioContext||root.webkitAudioContext)();out=ac.createGain();out.gain.value=.5;out.connect(ac.destination);
      noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}catch(e){ac=null;}
  }
  function hiss(t,dur,f,q,g,type,to){const s=ac.createBufferSource(),b=ac.createBiquadFilter(),v=ac.createGain();s.buffer=noise;s.loop=true;b.type=type||'bandpass';b.frequency.setValueAtTime(f,t);
    if(to)b.frequency.exponentialRampToValueAtTime(to,t+dur);b.Q.value=q;v.gain.setValueAtTime(g,t);v.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(b);b.connect(v);v.connect(out);s.start(t,Math.random()*.5);s.stop(t+dur);}
  function tone(t,dur,f,g,type,to){const o=ac.createOscillator(),v=ac.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+dur);
    v.gain.setValueAtTime(g,t);v.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(v);v.connect(out);o.start(t);o.stop(t+dur);}
  const S={
    tick:t=>tone(t,.04,900+Math.random()*500,.08,'square'),
    dice:t=>{hiss(t,.035,rnd(2600,3600),2.2,.4);tone(t,.05,rnd(480,720),.16,'triangle',300);},
    tap:t=>hiss(t,.025,rnd(3000,4600),2.5,.16),
    land:t=>{tone(t,.09,240,.3,'triangle',120);hiss(t,.05,1800,1,.15);},
    good:t=>{tone(t,.12,520,.14,'triangle');tone(t+.08,.2,780,.14,'triangle');},
    bad:t=>{tone(t,.25,190,.18,'sawtooth',90);},
    pick:t=>{hiss(t,.05,2600,2,.2);tone(t,.06,340,.12,'triangle');},
    swing:t=>hiss(t,.2,500,1.4,.3,'bandpass',1900),
    tink:t=>{const k=rnd(.9,1.25);for(const f of [2300,3470,4900])tone(t,.13,f*k,.05,'square');hiss(t,.05,5600,.8,.3,'highpass');},
    thud:t=>{tone(t,.14,170,.5,'sine',60);hiss(t,.07,900,.8,.35,'lowpass');},
    clash:t=>{for(const f of [1870,2790,4130,5210])tone(t,.32+Math.random()*.2,f*rnd(.97,1.03),.075,'square');hiss(t,.09,5200,.8,.42,'highpass');},
    hit:t=>{tone(t,.22,150,.75,'sine',42);hiss(t,.12,700,.7,.6,'lowpass');},
    kill:t=>{tone(t,.7,120,1,'sine',28);hiss(t,.35,900,.5,.8,'lowpass',90);},
    fall:t=>{tone(t,.18,90,.5,'sine',45);hiss(t,.2,400,.6,.35,'lowpass');},
    crowd:t=>{hiss(t,1.5,650,.6,.24,'bandpass',1100);hiss(t+.1,1.2,1300,.9,.12,'bandpass',900);},
    gong:t=>{for(const [f,g] of [[98,.4],[147,.2],[233,.14],[311,.08]])tone(t,2.2,f,g);}
  };
  return {wake,play(n){if(!on)return;wake();if(ac&&ac.state==='suspended')ac.resume().catch(()=>{});if(ac&&S[n])try{S[n](ac.currentTime+.005);}catch(e){}},set(v){on=v;},get on(){return on;}};
})();

function mount(canvas){
  const g=canvas.getContext('2d'),reduced=()=>root.matchMedia&&root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let M={},look={},bout=null,sky=SKY.dusk,W=600,H=300,dpr=1;
  const st={clock:0,rate:1,pace:1,stop:0,go:0,busy:0,epoch:0,manual:false,topPad:0,running:false};
  const cam={x:600,y:0,roll:0,rollTo:0,h:360,punch:0,shake:0,creep:0,hold:1,holdT:0,init:false};
  let parts=[],words=[],queue=[],active=[],drops=[],scarf={},trail={a:[],b:[]},flash=0,inkT=0,rays=[],slow=0,slowRate=1,cheer=0,barT=0,real=0,idleK=0,cracks=[],inkAll=1,inkBy='a';
  let crowdArt=null,vary=Math.random,swung={a:-1,b:-1};

  /* ----- set the scene ----- */
  // seed: the same number gives the same choice of moves, so that a fight can be watched again as it was
  function setup(b,where,seed){
    vary=seed==null?Math.random:root.PitEngine.rngFrom(seed);C.vary(vary);st.linger=false;st.flow=false;swung={a:-1,b:-1};
    bout=b;sky=SKY[where]||SKY.dusk;st.epoch++;st.clock=0;st.stop=0;st.busy=0;slow=0;st.rate=1;
    parts=[];words=[];queue=[];active=[];drops=[];scarf={};trail={a:[],b:[]};cheer=0;barT=0;inkT=0;flash=0;cracks=[];idleK=0;cam.y=cam.roll=cam.rollTo=0;cam.init=false;cam.hold=1;cam.holdT=0;
    M={a:null,b:null};
    for(const id of ['a','b']){look[id]={};dress(id);const L=look[id];M[id]=C.fighter(id,L.wk,false,L);}
    range(true);const G=gapNow();C.place(M.a,0,G,'guard');C.place(M.b,0,G,'guard');C.takeFx(M.a);
    crowdArt=null;
  }
  // one weapon is drawn once (owner, 2026-12-26: "only one blade"). The rules leave a last Impale in the body and never ask
  // whether the winner let go, so whoever still has that weapon in hand has pulled it out
  const holds=x=>{const o=bout.F[x.by];return x.tool==='shield'?!!o.off&&!o.stuck&&!o.shieldLost:o.weapon===x.key&&!o.stuck&&!o.disarmed&&!o.lost;};
  const free=id=>{const L=look[id];if(L.stuck){L.stuck=null;L.armed=true;}};
  function dress(id){
    const f=bout.F[id],w=bout.W(f),L=look[id],key=f.weapon;
    L.f=f;L.wk=shape(key,w.two);L.key=key;L.shield=!!bout.sh(f);L.shieldKey=f.shield;L.off=f.off&&L.shield?shape(f.off):null;L.offKey=f.off||null;L.offLen=L.off?L.off.len:0;L.armed=!f.disarmed&&f.guard.hp>0;
    L.level={};for(const l in LOCKEY)L.level[LOCKEY[l]]=CombatRulesLevel(f,l);
    L.armour={};for(const l in LOCKEY)L.armour[LOCKEY[l]]=f.armour[l];
    L.limp={r:f.disabled.includes('Right Arm')||!!f.stunned['Right Arm'],l:f.disabled.includes('Left Arm')||!!f.stunned['Left Arm']};
    L.pinned=f.pinned;L.stuck=f.stuck?{...f.stuck}:null;L.lodged=f.lodged.filter(x=>!holds(x)).map(x=>({...x}));L.bleeding=f.bleeding;
    const m=M[id];
    if(m&&(m.lookKey!==key||m.shield!==L.shield)){m.weapon={key:L.wk.kind,len:L.wk.len};m.wk=L.wk;m.shield=L.shield;m.offLen=L.offLen;m.prof=C.profile(L.wk);if(L.shield)m.prof.two=0;}
    if(m)m.lookKey=key;
  }
  const SEV=(f,l)=>({minor:1,serious:2,major:3})[CombatRulesLevel(f,l)]||1;
  const CombatRulesLevel=(f,l)=>CombatRules.woundLevel(f.hp[l],f.maxHp[l]);
  const rangeKey=()=>{const r=bout.reach();return bout.S.apart?'apart':r.active?(bout.S.range==='short'?'short':'long'):'even';};
  let shownRange='even';
  function range(){const r=bout.reach();shownRange=rangeKey();C.setRange(M,shownRange,shownRange==='even'||shownRange==='apart'?null:r.longer);}
  function gapNow(){const k=shownRange;return C.gap(look.a.wk,look.b.wk,k==='long'?'keep':k==='even'?'long':k);}

  /* ----- time ----- */
  function until(t){
    const e=st.epoch;st.go=Math.max(st.go,t);
    return new Promise((res,rej)=>{const look=()=>{if(e!==st.epoch)return rej(new Error('left'));if(st.clock>=t)return res();waiters.push(look);};look();});
  }
  let waiters=[];
  function wait(ms){const e=st.epoch,end=real+ms/st.pace;return new Promise((res,rej)=>{const look=()=>{if(e!==st.epoch)return rej(new Error('left'));if(real>=end)return res();waiters.push(look);};look();});}
  // flow: a replay. Nobody is choosing anything, so each move runs straight into the next
  const freeze=ms=>{if(st.flow&&ms<300)ms*=.45;if(!reduced())st.stop=Math.max(st.stop,ms);return wait(ms*st.pace);};

  /* ----- what the movement asks for, and what a hit looks like ----- */
  function dust(x,n,dir,s){for(let i=0;i<(n||5);i++)add({k:'dust',x:x+rnd(-1,1)*(s||14),y:rnd(1,6),vx:(dir||0)*rnd(.04,.2)+rnd(-.04,.04),vy:rnd(.02,.09),g:0,life:rnd(380,760),r:rnd(5,11)});}
  function add(p){if(parts.length>240)parts.shift();p.age=0;parts.push(p);}
  function sparks(w,n,dir){for(let i=0;i<n;i++){const a=rnd(0,6.28),s=rnd(.25,.95);add({k:'spark',x:w[0],y:w[1],vx:Math.cos(a)*s+(dir||0)*.2,vy:Math.sin(a)*s+.25,g:-.0022,life:rnd(180,420),len:rnd(10,26)});}}
  function blood(w,n,dir){for(let i=0;i<n;i++)add({k:'blood',x:w[0],y:w[1],vx:(dir||0)*rnd(.1,.7)+rnd(-.12,.12),vy:rnd(.1,.7),g:-.0026,life:rnd(600,900),r:rnd(2,5.5)});}
  const star=(w,s)=>add({k:'star',x:w[0],y:w[1],vx:0,vy:0,g:0,life:150,s:s||60,rot:rnd(0,1.5)});
  const slash=(w,dir,l)=>add({k:'slash',x:w[0],y:w[1],vx:0,vy:0,g:0,life:210,len:l||150,a:rnd(.3,.9)*dir});
  const ring=(w,r)=>add({k:'ring',x:w[0],y:w[1],vx:0,vy:0,g:0,life:300,r1:r||60});
  const shake=k=>{if(!reduced())cam.shake=Math.min(26,Math.max(cam.shake,7*k));};
  const punch=p=>{if(!reduced())cam.punch=Math.min(.2,Math.max(cam.punch,.045+p*.012));};
  function word(w,text,tone,big){words.push({x:w[0],y:w[1]+30,text,tone:tone||'ink',big:!!big,age:0,life:st.flow?560:big?1500:1150});}
  function rubble(w,n,power){for(let i=0;i<n;i++)add({k:'shard',x:w[0]+rnd(-20,20),y:Math.max(4,w[1]),vx:rnd(-.5,.5)*power,vy:rnd(.25,.85)*power,g:-.0026,life:rnd(900,1500),s:rnd(4,12),rot:rnd(0,6),vr:rnd(-.02,.02),col:sky.wall});}
  function crack(x,y,size,flat){const L=[],n=flat?9:12;for(let i=0;i<n;i++){let a=flat?(i<5?rnd(-.35,.35):Math.PI+rnd(-.35,.35)):i/n*6.28+rnd(-.12,.12),px=x+(flat?0:Math.cos(a)*15),py=y+(flat?0:Math.sin(a)*15);const q=[[px,py]],l=size*(flat?rnd(.5,1):i%2?.5:rnd(.8,1));
    for(let k=1;k<4;k++){a+=rnd(-.22,.22);px+=Math.cos(a)*l/3;py=Math.max(flat?-9:3,py+Math.sin(a)*l/3*(flat?.18:1));q.push([px,py]);}L.push(q);}cracks.push({L,flat,x,y});if(cracks.length>6)cracks.shift();}
  function impact(w,kind,power,dir,by){
    if(kind==='clash'){Sound.play('clash');sparks(w,Math.round(18+power*18));star(w,70+power*46);ring(w,90);punch(1.6+power*2.4);shake(.9+power*.9);cam.rollTo=dir*(reduced()?0:.03);return;}
    if(kind==='tear'){Sound.play('hit');ring(w);punch(2);shake(1);blood(w,16,dir);return;}
    st.linger=false;const fin=kind==='finish';Sound.play(fin?'kill':'hit');
    if(!reduced()){inkT=inkAll=fin?210:85+Math.min(75,power*9);inkBy=by||'a';rays=[];const n=fin?30:18;for(let i=0;i<n;i++)rays.push([w[0],w[1],i/n*6.283+rnd(-.1,.1),rnd(70,150),rnd(520,1300),rnd(.006,.024)]);}
    slash(w,dir,fin?330:170+power*12);star(w,fin?150:74+power*7);blood(w,Math.round(10+power*3.4),dir);sparks(w,10,dir);ring(w,fin?190:90);
    punch(fin?10:2+power*.8);shake(fin?3:1.2+power/4);cam.rollTo=dir*(reduced()?0:fin?.085:.03+power*.004);cheer=Math.max(cheer,fin?1:.5);
    if(fin){slow=1150;slowRate=.26;cam.hold=.74;cam.holdT=1300;barT=3400;Sound.play('crowd');}
  }
  function fire(e){
    const m=e.id&&M[e.id],f=m&&m.face;
    if(e.kind==='dust')dust(e.x,e.n,e.dir);
    else if(e.kind==='dash'){dust(e.x0,e.big?12:7,-e.face,22);for(let i=0;i<7;i++)add({k:'line',x:e.x0+e.face*rnd(10,70),y:rnd(50,170),vx:-e.face*rnd(.2,.5),vy:0,g:0,life:rnd(140,260),len:rnd(60,150),dir:e.face});active.push({kind:'ghost',id:e.id,t1:e.t1+70});}
    else if(e.kind==='swing'){Sound.play('swing');swung[e.id]=e.t1||e.t+220;}
    else if(e.kind==='skid'||e.kind==='grind'||e.kind==='ghost')active.push({...e,next:0});
    else if(e.kind==='free')free(e.id);
    else if(e.kind==='jump')dust(e.x,6,0,20);
    else if(e.kind==='land'){Sound.play('fall');dust(e.x-14,Math.round(5+e.power*4),-1,10);dust(e.x+14,Math.round(5+e.power*4),1,10);shake(e.power*.9);}
    else if(e.kind==='thump'){ring(e.at,110);star(e.at,90);shake(e.power);Sound.play('thud');}
    else if(e.kind==='scrape'){Sound.play('tink');sparks(e.at,8);}
    else if(e.kind==='crater'){Sound.play('kill');crack(e.x,0,110*e.power/1.8,true);rubble([e.x,4],Math.round(9*e.power),1);dust(e.x-20,12,-2,26);dust(e.x+20,12,2,26);shake(e.power*1.3);punch(5);cam.rollTo=(Math.random()<.5?-1:1)*.05;}
    else if(e.kind==='wall'){Sound.play('kill');crack(e.x,40,70,false);rubble([e.x,e.y],18,1);dust(e.x,8,-1,30);shake(e.power*1.3);punch(6);ring([e.x,e.y],150);}
    else if(e.kind==='burst'&&m){const w=C.partAt(m,st.clock,e.loc||'chest');blood(w,26,-f);slash(w,-f,190);star(w,70);shake(1.6);punch(4);}
    else if(e.kind==='spurt'&&m&&e.n)blood(C.partAt(m,st.clock,e.loc||'chest'),e.n,e.dir||0);
    else if(e.kind==='crack'&&m){const w=C.partAt(m,st.clock,e.loc||'chest');sparks(w,22,e.dir||0);for(let i=0;i<5;i++)add({k:'shard',x:w[0],y:w[1],vx:(e.dir||0)*rnd(.15,.5)+rnd(-.15,.15),vy:rnd(.3,.75),g:-.0024,life:1500,s:rnd(5,10),rot:rnd(0,6),vr:rnd(-.015,.015)});}
    else if(e.kind==='finish')barT=3200;
  }

  /* ----- weapons that are not in a hand ----- */
  function fly(id,metres){
    const L=look[id],m=M[id];if(!L.armed)return;const j=C.joints(m,st.clock);
    L.armed=false;const away=-m.face*(id==='a'?1:1);
    drops.push({id,wk:L.wk,x:j.Hn[0],y:j.Hn[1],vx:away*(metres?rnd(.12,.2)+metres*.05:-.02*m.face),vy:metres?.55:.05,rot:Math.atan2(j.tip[1]-j.Hn[1],j.tip[0]-j.Hn[0]),vr:metres?rnd(.012,.02)*away:.002,down:false});
  }

  /* ----- the engine's events ----- */
  const drain=()=>{const l=C.takeFx(M.a);if(l.length){queue.push(...l);queue.sort((p,q)=>p.t-q.t);}};
  async function event(e){
    if(e.t==='declare'){await until(st.busy);const end=C.intent(M[e.id],st.clock,e.tool==='shield'?'shield-strike':'attack',vary());cam.creep=0;await until(st.flow?end-(M[e.id].down?140:70):end);}
    else if(e.t==='defend'&&e.how!=='none'&&M[e.id].keys){const end=C.intent(M[e.id],st.clock,e.how,vary());if(!st.flow)await until(end);}
    else if(e.t==='blow')await blow(e);
    else if(e.t==='trip')await doTrip(e.by,e.on,e.fell,false);
    else if(e.t==='withdraw')await pull(e);
    else if(e.t==='state')await settle();
    else if(e.t==='end')await over(e);
  }
  async function doTrip(by,on,fell,after){
    if(M[on].down||M[on].over||M[by].over)return;
    const r=C.trip(M,by,st.clock,{fell,after});st.busy=r.end;const c=r.contacts[0];
    if(c){await until(c.t);sparks(c.at,8);ring(c.at);Sound.play('pick');word(C.partAt(M[on],st.clock,'head'),fell?'Tripped!':'Stays up','ink');await freeze(60);}
    await until(r.end);
  }
  async function blow(e){
    const A=M[e.atk],D=M[e.def],hurt=e.lost>0,out=e.outcome;
    if(out==='threat'){const end=C.press(A,D,st.clock);st.busy=end;await until(end);return;}
    const weapon=out==='weapon',loc=weapon?'rarm':LOCKEY[e.loc]||'chest';
    const evading=e.defend==='evade'&&!e.rangeAfter&&!(e.apart===e.def)&&e.arise!==e.def,tried=evading&&/^(evaded|miss|fumble)$/.test(out);
    const leg=!!(e.limb&&/Leg/.test(e.limb))||!!e.felled;
    const counter=e.defeated||weapon?null:e.trip&&e.trip.by===e.def?{kind:'trip',fell:e.trip.fell}:e.disarm&&e.disarm.by===e.def?{kind:'disarm',metres:e.disarm.metres}:null;
    const fx=(e.fx||[]).map(x=>FXKEY[x]).filter(Boolean);
    if(e.trip&&e.trip.by===e.atk&&e.trip.fell)fx.push('trip');if(e.disarm&&e.disarm.by===e.atk)fx.push('disarm');if(bout.F[e.def].blinded)fx.push('blind');
    const mine=e.trip&&e.trip.by===e.atk&&!e.defeated?e.trip:null;
    const r=C.blow(M,e.atk,st.clock,{outcome:weapon?'parried':out,loc,lost:e.lost,sev:hurt?SEV(bout.F[e.def],e.loc):0,shield:e.defend==='shield'||/ward/.test(out),strike:e.strike==='shield'?'shield':null,
      fall:(leg||(evading&&!tried&&!e.stays))&&!e.defeated,defeated:e.defeated,prone:tried&&!e.stays,
      tried:/^(parry|shield)$/.test(e.defend)&&e.defGrade<2&&/^(wound|armour|zero)$/.test(out)?e.defend:null,impale:!!e.impale&&hurt&&e.strike!=='shield',held:!!e.held,cramped:!!e.cramped,fx});
    if(counter){
      const via=evading?'evade':e.aGrade<2?'miss':'parry',t0=via==='evade'?r.end:(r.contacts.length?r.contacts[0].t:r.tc)+(via==='miss'?60:30);
      const rc=counter.kind==='disarm'?C.counterDisarm(M,e.def,t0):C.trip(M,e.def,t0,{fell:!!counter.fell,after:true,counter:true});
      r.contacts=r.contacts.filter(c=>c.t<t0).concat(rc.contacts.map(c=>({...c,counter:true})));r.end=Math.max(rc.end,t0);
    }
    st.busy=r.end;let first=true;
    for(const c of r.contacts){
      await until(c.t);const w=c.at,L=look[e.def];
      if(c.counter){
        if(counter.kind==='disarm'){impact(w,'clash',.8,D.face);word(w,'Disarmed!','ink',true);fly(e.atk,counter.metres||1);await freeze(90);}
        else{sparks(w,8);ring(w);Sound.play('pick');word(C.partAt(A,st.clock,'head'),counter.fell?'Tripped!':'Stays up','ink',counter.fell);}
        cheer=Math.max(cheer,.6);continue;
      }
      if(e.disarm&&e.disarm.by===e.atk&&first&&!e.broke){fly(e.def,e.disarm.metres);word(w,'Disarmed!','ink',true);}
      if(c.kind==='miss'){Sound.play('swing');word(w,out==='evaded'?'Evaded':out==='fumble'?'Fumble!':'Miss','ink',out==='fumble');}
      else if(c.kind==='clash'){
        const full=weapon||out.startsWith('full');impact(w,'clash',full?1:.7,A.face);
        word(w,weapon?(e.broke?'It breaks!':'Weapon struck'):full?(out==='full-ward'?'Shield holds':'Parried'):'Half stopped','ink',!!e.broke);
        if(e.broke){look[e.broke].armed=false;for(let i=0;i<5;i++)add({k:'shard',x:w[0],y:w[1],vx:rnd(-.3,.3),vy:rnd(.3,.7),g:-.0024,life:1500,s:rnd(5,9),rot:0,vr:.01});}
        await freeze(full?120:80);
      }else if(hurt){
        impact(w,e.defeated?'finish':'hit',e.lost,A.face,e.atk);word(w,(c.through?'Half stopped −':'−')+e.lost,'red',true);
        L.level[loc]=CombatRulesLevel(bout.F[e.def],e.loc);
        if(e.impale&&e.defeated&&(e.strike!=='shield'||look[e.atk].off))look[e.atk].stuck={loc:e.loc,...(e.strike==='shield'?{tool:'shield'}:{})};   // still in hand, and pulled free as they fall
        else if(e.impale&&e.strike==='shield'&&look[e.atk].off){const K=look[e.atk];L.lodged.push({by:e.atk,loc:e.loc,key:K.offKey,wk:K.off,tool:'shield',ang:null});K.stuck=e.held?{loc:e.loc,tool:'shield'}:null;if(!e.held)K.off=null,K.shield=false;}
        else if(e.impale){L.lodged.push({by:e.atk,loc:e.loc,key:look[e.atk].key,wk:look[e.atk].wk,ang:null});look[e.atk].stuck=e.held?{loc:e.loc}:null;if(!e.held)look[e.atk].armed=false;}
        if(e.drops)fly(e.def,0);
        if(onContact)onContact(e);
        await freeze(e.defeated?300:90+Math.min(130,e.lost*14));
      }else{impact(w,'clash',.4,A.face);word(w,e.absorbed?'Armour':'No harm','ink');await freeze(60);}
      first=false;
    }
    if(!hurt&&onContact)onContact(e);
    // everything but the walk back to guard, which the next move takes over
    if(st.flow&&!mine&&!e.defeated&&!e.overextend&&!e.press&&!e.self){const held=e.impale&&e.held&&A.keys.length>1,last=m=>m.keys[m.keys.length-1].t;
      if(held)r.end=Math.max(st.clock,Math.min(r.end,Math.max(A.keys[A.keys.length-2].t+40,D.down?last(D)-60:0)));else r.end=Math.max(st.clock+60,r.end-(D.down?40:250));     // a blade left in: on as soon as it is still
      st.busy=r.end;}
    if(e.self){word(C.partAt(A,st.clock,LOCKEY[e.self.loc]),'−'+e.self.lost,'red',true);impact(C.partAt(A,st.clock,LOCKEY[e.self.loc]),'hit',e.self.lost,-A.face);const t=C.flinch(A,st.clock,LOCKEY[e.self.loc]);r.end=Math.max(r.end,t);st.busy=r.end;}
    await until(r.end);if(e.defeated&&e.impale)free(e.atk);
    if(mine)await doTrip(e.atk,e.def,mine.fell,true);
    if(e.defeated){D.over=A.over=true;const t=C.lower(A,st.clock);st.busy=t;C.celebrate(A,t);await until(t);return;}
    if(e.overextend&&!M[e.overextend].down&&!M[e.overextend].over){word(C.partAt(M[e.overextend],st.clock,'head'),'Overextended','ink');const t=C.overextend(M[e.overextend],st.clock);st.busy=t;await until(t);}
    if(e.press&&!A.over&&!D.over&&!M.a.down&&!M.b.down&&e.press===e.atk){const t=C.press(A,D,st.clock);st.busy=t;await until(t);}
  }
  async function pull(e){
    const A=M[e.atk],D=M[e.def],r=C.withdraw(M,e.atk,st.clock,{loc:LOCKEY[e.loc],lost:e.lost,defeated:e.defeated,held:true});st.busy=r.end;
    for(const c of r.contacts){await until(c.t);look[e.def].lodged=look[e.def].lodged.filter(x=>x.by!==e.atk);look[e.atk].stuck=null;look[e.atk].armed=true;impact(c.at,'tear',e.lost,-A.face);word(c.at,'−'+e.lost,'red',true);if(e.drops)fly(e.def,0);await freeze(90);}
    if(onContact)onContact(e);await until(r.end);
    if(e.defeated){const t=C.lower(A,st.clock);C.celebrate(A,t);st.busy=t;}
  }
  // the picture catches up with the engine: who is down, who has what, how far apart they stand
  async function settle(){
    if(!bout)return;await until(st.busy);let end=st.clock;
    const before=shownRange;
    for(const id of ['a','b']){const L=look[id],was=L.armed,old=L.key,lod=L.lodged;dress(id);
      L.lodged=L.lodged.map(x=>({...x,wk:(lod.find(y=>y.by===x.by)||{}).wk||shape(x.key),ang:(lod.find(y=>y.by===x.by)||{}).ang}));
      if(L.armed&&!was)drops=drops.filter(d=>d.id!==id||old!==L.key);
      if(was&&!L.armed&&!drops.some(d=>d.id===id)&&bout.F[id].guard.hp>0&&!bout.F[id].lost){L.armed=true;fly(id,0);}}
    range();
    if(bout.S.over)return;
    for(const id of ['a','b']){const m=M[id],f=bout.F[id];
      if(f.prone&&!m.down)end=Math.max(end,C.fall(m,st.clock));else if(!f.prone&&m.down)end=Math.max(end,C.stand(m,st.clock));}
    const tied=bout.F.a.stuck||bout.F.b.stuck,G=gapNow(),sep=Math.abs(C.joints(M.a,end).P[0]-C.joints(M.b,end).P[0]);
    if(st.flow&&M.b.base-M.a.base>120&&M.b.base-M.a.base<430){st.busy=end;await until(end);return;}
    if(!tied&&(before!==shownRange||Math.abs(sep-G)>70)){st.busy=end;await until(end);
      const ends=[];for(const id of ['a','b'])ends.push(C.recover(M[id],st.clock,G));end=Math.max(end,...ends);if(st.flow)end-=190;}
    // somebody on the floor: whoever is standing on them gives them room
    const near=G*.62-Math.abs(C.joints(M.a,end).P[0]-C.joints(M.b,end).P[0]);
    if(!tied&&near>24&&(M.a.down||M.b.down)){st.busy=end;await until(end);
      for(const id of ['a','b'])if(!M[id].over)C.key(M[id],st.clock+260,{},{at:M[id].base-M[id].face*near/2,e:'io',slide:true});end=st.clock+260;}
    st.busy=end;await until(end);
  }
  async function over(e){
    await until(Math.min(st.busy,st.clock+400));let end=st.clock;const lose=e.winner==='a'?['b']:e.winner==='b'?['a']:['a','b'];
    if(e.how!=='time')for(const id of lose){const m=M[id];if(m.finishedOver)continue;
      if(e.how==='surrender'||e.how==='concede'){fly(id,0);end=Math.max(end,C.surrender(m,st.clock));}
      else if(m.down!=='flat'){m.over=true;if(m.down)m.down=false;end=Math.max(end,C.fall(m,st.clock));}
      m.finishedOver=true;}
    if(e.winner){const m=M[e.winner];if(!m.down&&!m.over){const t=C.lower(m,st.clock);C.celebrate(m,t);end=Math.max(end,t);}}
    st.busy=end;cheer=1;Sound.play('crowd');await until(end);
  }

  /* ----- painting ----- */
  let ox=0,oy=0,sc=1;
  const X=x=>(x-ox)*sc,Y=y=>oy-y*sc;
  function size(){const r=canvas.getBoundingClientRect();dpr=Math.min(2,root.devicePixelRatio||1);const w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}W=w;H=h;}
  function camera(dt,J){
    const a=J.a,b=J.b,n=st.clock+150,na=C.joints(M.a,n),nb=C.joints(M.b,n),   // where they are about to be: it leads, it does not chase
      sep=Math.max(Math.abs(a.P[0]-b.P[0]),Math.abs(na.P[0]-nb.P[0])),hi=Math.max(na.Hd[1]+14,nb.Hd[1]+14,a.Hd[1]+14,b.Hd[1]+14,a.P[1]+50,b.P[1]+50,a.tip[1]-14,b.tip[1]-14,150),asp=W/H,pad=st.topPad*dpr/H;
    // up in the air, the camera goes too
    const lift=Math.max(0,hi-250)*.55;cam.y+=(lift-cam.y)*(1-Math.exp(-dt/110));
    let h=Math.max((sep+Math.min(270,150+W/dpr*.15))/asp,(hi+30-cam.y)/(1-.17-Math.min(.5,pad)),250);
    if(st.linger)h=Math.max(h*.82,(hi+30-cam.y)/(1-.17-Math.min(.5,pad)));                                // the last blow of a replay
    if(cam.holdT>0){cam.holdT-=dt;h=Math.max(h*cam.hold,(sep+190)/asp,(Math.max(a.Hd[1],b.Hd[1],na.Hd[1],nb.Hd[1])+72-cam.y)/(1-.17-Math.min(.5,pad)));}
    cam.creep=st.clock>=st.go?Math.min(1,cam.creep+dt/2600):0;h*=1-.07*cam.creep;
    const tx=(a.P[0]+b.P[0]+na.P[0]+nb.P[0])/4;if(!cam.init){cam.x=tx;cam.h=h*1.25;cam.init=true;}
    cam.x+=(tx-cam.x)*(1-Math.exp(-dt/80));cam.h+=(h-cam.h)*(1-Math.exp(-dt/(h>cam.h?95:330)));
    cam.punch*=Math.exp(-dt/140);cam.shake*=Math.exp(-dt/105);cam.rollTo*=Math.exp(-dt/(slow>0?900:240));cam.roll+=(cam.rollTo-cam.roll)*(1-Math.exp(-dt/45));
    sc=H/(cam.h*(1-cam.punch));const jx=cam.shake>.3?rnd(-1,1)*cam.shake:0,jy=cam.shake>.3?rnd(-1,1)*cam.shake*.7:0;
    ox=cam.x-W/sc/2+jx;oy=H*.84+(cam.y+jy)*sc;
  }
  // the crowd: a wall of heads, drawn once in three layers that hop out of step
  function crowd(){
    const n=3,w=1400,h=150,arts=[];let seed=7;const r=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
    for(let k=0;k<n;k++){const c=document.createElement('canvas');c.width=w;c.height=h;const q=c.getContext('2d');q.fillStyle=sky.crowd;q.globalAlpha=k===0?.55:k===1?.78:1;
      for(let x=-10;x<w+20;x+=20+r()*9){const y=34+k*30+r()*16,s=8+r()*3.5;q.beginPath();q.arc(x,y,s,0,7);q.fill();q.beginPath();q.moveTo(x-s*1.7,h);q.quadraticCurveTo(x-s*1.6,y+s*1.1,x,y+s*.9);q.quadraticCurveTo(x+s*1.6,y+s*1.1,x+s*1.7,h);q.fill();
        if(r()<.16){q.lineWidth=5;q.lineCap='round';q.strokeStyle=sky.crowd;q.beginPath();q.moveTo(x+s,y+s*1.4);q.lineTo(x+s*2,y-s*2-r()*8);q.stroke();}}
      arts.push(c);}
    return arts;
  }
  function backdrop(){
    const f=oy,G=g.createLinearGradient(0,0,0,f);G.addColorStop(0,sky.top);G.addColorStop(1,sky.low);g.fillStyle=G;g.fillRect(-W*.2,-H*.3,W*1.4,f+H*.3+2);
    const u=Math.min(W,H*1.6);g.fillStyle=sky.sun;g.globalAlpha=.95;g.beginPath();g.arc(W*sky.sx-(cam.x-600)*sc*.05,f*sky.sy,sky.sr*dpr*Math.min(1.4,u/dpr/420),0,7);g.fill();g.globalAlpha=1;
    const z=sc*.62,wall=f-112*z,off=-(cam.x-600)*z*.55;
    if(!crowdArt)crowdArt=crowd();
    const cw=1400*z*.8,ch=150*z*.8;
    for(let k=0;k<3;k++){const hop=Math.abs(Math.sin(real/(190+k*30)+k*2))*cheer*13*z+Math.sin(real/900+k)*1.2*z;
      let x=((off*(1-.06*(2-k)))%cw+cw)%cw-cw*1.5;for(;x<W*1.2;x+=cw)g.drawImage(crowdArt[k],x,wall-ch*.93-hop+(2-k)*-2*z,cw,ch);}
    g.fillStyle=sky.wall;g.fillRect(-W*.2,wall,W*1.4,f-wall+2);
    g.fillStyle=sky.crowd;g.fillRect(-W*.2,wall-2,W*1.4,9*z+2);
    // the wall's gates and hanging cloths
    const step=430*z;for(let i=-3;i<8;i++){const x=W/2+off+i*step;if(x<-step||x>W+step)continue;
      if(i%2){g.beginPath();g.moveTo(x-34*z,f);g.lineTo(x-34*z,wall+52*z);g.arc(x,wall+52*z,34*z,Math.PI,0);g.lineTo(x+34*z,f);g.fill();}
      else{g.fillStyle=sky.low;g.beginPath();const s=Math.sin(real/800+i)*3*z;g.moveTo(x-24*z,wall+9*z);g.lineTo(x+24*z,wall+9*z);g.lineTo(x+24*z+s,wall+78*z);g.lineTo(x+s,wall+62*z);g.lineTo(x-24*z+s,wall+78*z);g.fill();g.fillStyle=sky.crowd;}}
    g.fillStyle=sky.sand;g.fillRect(-W*.2,f,W*1.4,H*1.4-f);g.fillStyle=sky.shade;g.fillRect(-W*.2,f,W*1.4,5*sc);
    // raked sand, so that travel can be seen
    g.strokeStyle=sky.shade;g.lineWidth=2.4*sc;g.lineCap='round';const s0=Math.floor(ox/70)*70;g.beginPath();
    for(let x=s0-140;x<ox+W/sc+140;x+=70){const k=Math.abs(Math.sin(x*12.9))*30;g.moveTo(X(x),f+(16+k*.6)*sc);g.lineTo(X(x+26+k),f+(16+k*.6)*sc);}g.stroke();
  }
  function line(p,w,col){g.strokeStyle=col;g.lineWidth=w*sc;g.lineCap='round';g.lineJoin='round';g.beginPath();g.moveTo(X(p[0][0]),Y(p[0][1]));for(let i=1;i<p.length;i++)g.lineTo(X(p[i][0]),Y(p[i][1]));g.stroke();}
  function poly(p,col){g.fillStyle=col;g.beginPath();g.moveTo(X(p[0][0]),Y(p[0][1]));for(let i=1;i<p.length;i++)g.lineTo(X(p[i][0]),Y(p[i][1]));g.closePath();g.fill();}
  // a weapon lying along the direction a from the point p, its business end at `len`
  function weapon(wk,p,a,len,f,mono,sag){
    const c=Math.cos(a),s=Math.sin(a),at=(d,o)=>[p[0]+c*d-s*(o||0),p[1]+s*d+c*(o||0)],st1=mono||STEEL,wd=mono||WOOD,ink=mono||INK,ex=C.extent(wk),k=wk.kind,side=f>=0?1:-1;
    const both=(pts,w,col)=>{line(pts,w+4,ink);line(pts,w,col);};
    if(k==='blade'){
      if(wk.curve){const pts=[];for(let i=0;i<=8;i++){const u=i/8;pts.push(at(8+(len-8)*u,-side*Math.sin(u*Math.PI*.8)*8));}both(pts,5.5,st1);}
      else both([at(8),at(len)],wk.thin?2.6:len>110?7:len<60?4.2:5.6,st1);
      line([at(ex.from-3),at(8)],6,ink);line([at(9,-10),at(9,10)],5.5,ink);
    }else if(k==='spear'||k==='trident'||k==='polearm'){
      line([at(ex.from),at(len-18)],7.5,ink);line([at(ex.from+2),at(len-18)],3.8,wd);
      if(k==='trident'){for(const o of [-9,0,9])both([at(len-24,o),at(len-(o?6:0),o)],3,st1);both([at(len-24,-9),at(len-24,9)],3,st1);}
      else{const h=k==='polearm'?6:7;poly([at(len+3),at(len-19,h+2.5),at(len-29),at(len-19,-h-2.5)],ink);poly([at(len),at(len-19,h),at(len-26),at(len-19,-h)],st1);}
      if(k==='polearm'){poly([at(len-24),at(len-20,-side*27),at(len-52,-side*24),at(len-54)],ink);poly([at(len-28),at(len-25,-side*23),at(len-49,-side*21),at(len-50)],st1);}
    }else if(k==='staff'){line([at(ex.from),at(len)],8.5,ink);line([at(ex.from+2),at(len-2)],4.6,wd);}
    else if(k==='axe'){
      line([at(ex.from),at(len)],8,ink);line([at(ex.from+2),at(len-2)],4,wd);const b=len>110?1.35:len<70?.8:1;
      const blade=(q,col)=>{g.fillStyle=col;g.beginPath();const P=(d,o)=>{const z=at(d,-side*o);return [X(z[0]),Y(z[1])];};const t=len-3,A=P(t,2),B=P(t+5*b,24*b+q),D=P(t-31*b,24*b+q),E=P(t-20*b,2),Q=P(t-13*b,33*b+q);g.moveTo(...A);g.lineTo(...B);g.quadraticCurveTo(...Q,...D);g.lineTo(...E);g.closePath();g.fill();if(q){g.lineWidth=4*sc;g.strokeStyle=col;g.stroke();}};
      blade(1,ink);blade(0,st1);
    }else if(k==='club'||k==='pick'){
      line([at(ex.from),at(len-6)],8,ink);line([at(ex.from+2),at(len-8)],4,wd);
      if(k==='pick')both([at(len-6,-side*22),at(len),at(len-6,side*12)],4,st1);
      else if(wk.hammer){both([at(len-6,-19),at(len-6,19)],19,st1);}
      else{const z=at(len-4),r=len>100?13:9.5;g.fillStyle=ink;g.beginPath();g.arc(X(z[0]),Y(z[1]),(r+2)*sc,0,7);g.fill();g.fillStyle=len>100?wd:st1;g.beginPath();g.arc(X(z[0]),Y(z[1]),(r-1.5)*sc,0,7);g.fill();}
    }else{                                            // chain, whip, net: a handle, then something that hangs until it flies
      const h=at(k==='net'?4:22),e=at(len),L=len-22,q=sag||0,end=[lerp(e[0],h[0]+c*L*.16,q),lerp(e[1],h[1]-L*.86,q)];end[1]=Math.max(7,end[1]);
      const mid=[(h[0]+end[0])/2+(k==='whip'?-c*18*q:0),(h[1]+end[1])/2-10*q-4];
      if(k!=='net'){line([p,h],8,ink);line([p,h],4,wd);}
      g.lineCap='round';g.strokeStyle=ink;g.lineWidth=(k==='chain'?5:4)*sc;if(k==='chain')g.setLineDash([5*sc,6*sc]);
      g.beginPath();g.moveTo(X(h[0]),Y(h[1]));g.quadraticCurveTo(X(mid[0]),Y(mid[1]),X(end[0]),Y(end[1]));g.stroke();g.setLineDash([]);
      if(k==='chain'){g.fillStyle=ink;g.beginPath();g.arc(X(end[0]),Y(end[1]),10.5*sc,0,7);g.fill();for(let i=0;i<8;i++){const z=i*.785;line([end,[end[0]+Math.cos(z)*14,end[1]+Math.sin(z)*14]],3,ink);}g.fillStyle=st1;g.beginPath();g.arc(X(end[0]-2),Y(end[1]+2),4*sc,0,7);g.fill();}
      if(k==='net'){g.lineWidth=2*sc;for(let i=-2;i<=2;i++){g.beginPath();g.moveTo(X(h[0]),Y(h[1]));g.lineTo(X(end[0]+i*11),Y(end[1]-Math.abs(i)*4));g.stroke();}for(let u=.35;u<=1;u+=.32){g.beginPath();g.moveTo(X(lerp(h[0],end[0]-22,u)),Y(lerp(h[1],end[1]-8,u)));g.quadraticCurveTo(X(lerp(h[0],end[0],u)),Y(lerp(h[1],end[1],u)-8),X(lerp(h[0],end[0]+22,u)),Y(lerp(h[1],end[1]-8,u)));g.stroke();}}
    }
  }
  const BAND={a:'#6f8bf0',b:'#ffffff'},GLOW={a:'#4a63c0',b:'#fbf6ea'};
  // one thickness of ink for everybody, and a rim of the fighter's own colour so that they read against anything
  function limbs(j,f,ink,x){
    const toe=(q,k)=>[q[0]+f*k,Math.max(2,q[1])];
    line([j.P,j.bK,j.bF,toe(j.bF,8)],15+x,ink);line([j.oS,j.oE,j.oHn],12.5+x,ink);
    line([j.P,j.K,j.F,toe(j.F,9)],16.5+x,ink);line([j.P,j.M,j.S,j.Hd],19+x,ink);line([j.wS,j.E,j.Hn],13.5+x,ink);
    g.fillStyle=ink;for(const [q,r] of [[j.Hd,19],[j.Hn,8.5],[j.oHn,8]]){g.beginPath();g.arc(X(q[0]),Y(q[1]),(r+x/2)*sc,0,7);g.fill();}
  }
  function figure(id,j,alpha,mono){
    const L=look[id],m=M[id],f=j.face||m.face,ink=mono||INK;
    if(alpha!=null){g.globalAlpha=alpha;limbs(j,f,GLOW[id],0);g.globalAlpha=1;return;}
    if(!mono)limbs(j,f,GLOW[id],6);
    line([j.P,j.bK,j.bF,[j.bF[0]+f*8,Math.max(2,j.bF[1])]],15,ink);line([j.oS,j.oE,j.oHn],12.5,ink);
    if(!mono){limb(j,L,'lleg',[j.P,j.bK,j.bF],5.5);limb(j,L,'larm',[j.oS,j.oE,j.oHn],4.6);}
    drawWeapon(id,j,mono);
    limbs(j,f,ink,0);if(!mono){marks(j,L);limb(j,L,'rarm',[j.wS,j.E,j.Hn],5);}
    const n=Math.atan2(j.Hd[1]-j.S[1],j.Hd[0]-j.S[0]),t=n-Math.PI/2,c=Math.cos(t),s=Math.sin(t),q=(x,y)=>[j.Hd[0]+c*x-s*y,j.Hd[1]+s*x+c*y];
    band(id,j,f);line([q(-17.4,4),q(17.4,4)],7,mono||BAND[id]);if(L.off)offhand(id,j,mono);else if(L.shield)shield(id,j,mono);
  }
  // plate shows as a pale stripe on the part it covers; a wound as red, wider when it is worse
  function limb(j,L,key,p,w){
    const ap=L.armour[key],lv=L.level[key];
    if(ap>=2)line(p,w*(ap>=5?1.35:.8),ap>=5?'#cfc6b4':'#7c6a5c');
    if(lv==='minor')line([[lerp(p[0][0],p[1][0],.5),lerp(p[0][1],p[1][1],.5)],[lerp(p[0][0],p[1][0],.8),lerp(p[0][1],p[1][1],.8)]],w*.95,'#d3202c');
    else if(lv==='serious'||lv==='major')line(p,w*1.05,'#d3202c');
  }
  function marks(j,L){
    limb(j,L,'rleg',[j.P,j.K,j.F],6);limb(j,L,'abdomen',[j.P,j.M],8.5);limb(j,L,'chest',[j.M,j.S],8.5);
    const h=L.level.head,ap=L.armour.head;
    if(ap>=2){g.fillStyle=ap>=5?'#cfc6b4':'#7c6a5c';g.beginPath();g.arc(X(j.Hd[0]),Y(j.Hd[1]+4),14*sc,Math.PI,0);g.fill();}
    if(h!=='ok'){g.fillStyle='#d3202c';g.beginPath();g.arc(X(j.Hd[0]),Y(j.Hd[1]-4),(h==='minor'?5:10)*sc,0,7);g.fill();}
  }
  function drawWeapon(id,j,mono){
    const L=look[id],m=M[id];
    if(L.stuck&&L.stuck.tool!=='shield'){const o=M[id==='a'?'b':'a'],w=C.partAt(o,st.clock,LOCKEY[L.stuck.loc]),a=Math.atan2(w[1]-j.Hn[1],w[0]-j.Hn[0]),len=L.wk.len;weapon(L.wk,[w[0]-Math.cos(a)*(len-12),w[1]-Math.sin(a)*(len-12)],a,len,m.face,mono,0);return;}
    if(!L.armed)return;
    const a=Math.atan2(j.tip[1]-j.Hn[1],j.tip[0]-j.Hn[0]),flex=/chain|whip|net/.test(L.wk.kind);
    if(flex){const v=C.speed(m,st.clock).tip,want=m.keys[m.keys.length-1].t>st.clock+20&&v>.35?0:1;L.sag=(L.sag==null?1:L.sag)+(want-(L.sag==null?1:L.sag))*(want?.06:.45);}
    weapon(L.wk,j.Hn,a,j.blen,m.face,mono,L.sag);
  }
  function offhand(id,j,mono){
    const L=look[id],m=M[id];let a=C.offAngle(j),p=j.oHn;
    if(L.stuck&&L.stuck.tool==='shield'){const w=C.partAt(M[id==='a'?'b':'a'],st.clock,LOCKEY[L.stuck.loc]);a=Math.atan2(w[1]-p[1],w[0]-p[0]);p=[w[0]-Math.cos(a)*(L.off.len-12),w[1]-Math.sin(a)*(L.off.len-12)];}
    weapon(L.off,p,a,L.off.len,m.face,mono,/net/.test(L.off.kind)?1:0);
  }
  function shield(id,j,mono){
    const L=look[id],r=(C.SHIELD_R[L.shieldKey]||19)*1.15,p=j.oHn;const tall=/kite|scutum|heater/.test(L.shieldKey||'');
    const draw=(k,col)=>{g.fillStyle=col;g.beginPath();g.ellipse(X(p[0]),Y(p[1]),(tall?r*.72:r*.86)*sc*k,(tall?r*1.35:r)*sc*k,0,0,7);g.fill();};
    draw(1.12,mono||INK);if(!mono){draw(.94,id==='a'?'#2f4390':'#efe2c6');draw(.62,id==='a'?BAND.a:'#fffaf0');draw(.2,INK);}
  }
  function band(id,j,f){
    let S=scarf[id];const ax=j.Hd[0]-f*17,ay=j.Hd[1]+4;
    if(!S||Math.hypot(S[0].x-ax,S[0].y-ay)>260){S=scarf[id]=[];for(let i=0;i<9;i++)S.push({x:ax-f*i*3,y:ay-i*8,px:ax-f*i*3,py:ay-i*8});}
    S[0].x=ax;S[0].y=ay;const h=Math.min(st.dt||16,34)/16;
    for(let i=1;i<S.length;i++){const q=S[i],vx=(q.x-q.px)*.9,vy=(q.y-q.py)*.9;q.px=q.x;q.py=q.y;q.x+=vx+(-f*.12+Math.sin(real/260+i*.9)*.09)*h*h;q.y+=vy-.34*h*h;}
    for(let it=0;it<3;it++)for(let i=1;i<S.length;i++){const a=S[i-1],q=S[i],dx=q.x-a.x,dy=q.y-a.y,d=Math.hypot(dx,dy)||1,k=(d-10.5)/d;q.x-=dx*k;q.y-=dy*k;if(q.y<3)q.y=3;}
    const p=S.map(q=>[q.x,q.y]);const mono=tone();line(p,9,mono||INK);line(p,5.4,mono||BAND[id]);
  }
  function sweep(id,now,point,root_,v,span,col){
    const m=M[id],n=22,A=[],B=[];let turn=0,prev=null;
    for(let k=0;k<=n;k++){const q=k?C.joints(m,st.clock-k*span/n):now,p=point(q),r=root_(q),u=k/n,z=.35+.65*Math.pow(u,.7),a=Math.atan2(p[1]-r[1],p[0]-r[0]);
      if(prev!=null){let d=Math.abs(a-prev);if(d>Math.PI)d=6.283-d;turn+=d;}prev=a;if(turn>3.6)break;A.push(p);B.push([lerp(r[0],p[0],z),lerp(r[1],p[1],z)]);}
    if(A.length<3)return;B[B.length-1]=A[A.length-1];const k=clamp((v-.8)*.5,.35,1);
    g.globalAlpha=k*.85;poly(A.concat(B.slice().reverse()),col);g.globalAlpha=k;poly(A.concat(A.map((p,i)=>[lerp(p[0],B[i][0],.34),lerp(p[1],B[i][1],.34)]).reverse()),'#fffef6');g.globalAlpha=1;
  }
  // the swoosh belongs to the swing: raising a weapon, or bringing it back to guard, leaves none
  function smear(id,j){
    if(!(st.clock<=swung[id]))return;
    const L=look[id],m=M[id],v=C.speed(m,st.clock),mono=tone();
    if(L.armed&&!L.stuck&&!/chain|whip|net/.test(L.wk.kind)&&v.tip>1.1)sweep(id,j,q=>q.tip,q=>q.Hn,v.tip,clamp(230/v.tip,34,92),mono||GLOW[id]);
    if(v.foot>1.7&&v.foot>v.body*1.5&&Math.max(j.F[1],j.bF[1])>26){const k=j.F[1]>j.bF[1]?'F':'bF';sweep(id,j,q=>q[k],q=>q.P,v.foot,58,mono||GLOW[id]);}
  }
  function particles(dt){
    for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.age+=dt;const u=p.age/p.life;if(u>=1){parts.splice(i,1);continue;}
      p.vy+=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;const x=X(p.x),y=Y(p.y);
      if(p.k==='dust'){p.vx*=.985;g.globalAlpha=.6*(1-u);g.fillStyle=sky.shade;g.beginPath();g.arc(x,y,p.r*(1+u*1.9)*sc,0,7);g.fill();}
      else if(p.k==='spark'){const s=Math.hypot(p.vx,p.vy)||1,l=p.len*(1-u*.6);g.globalAlpha=1-u*u;line([[p.x,p.y],[p.x-p.vx/s*l,p.y-p.vy/s*l]],2.8,'#fffbe0');}
      else if(p.k==='blood'){if(!p.down&&p.y<-rnd(2,20)){p.down=true;p.vx=p.vy=p.g=0;p.life=p.age+4200;}g.globalAlpha=p.down?Math.min(.8,(1-u)*2):1;g.fillStyle=RED;g.beginPath();g.ellipse(x,y,p.r*sc*(p.down?1.7:1),p.r*sc*(p.down?.5:1),0,0,7);g.fill();}
      else if(p.k==='line'){const l=p.len*(1-u);g.globalAlpha=.8*(1-u);line([[p.x,p.y],[p.x-p.dir*l,p.y]],2.4,'#fffbe8');}
      else if(p.k==='ring'){g.globalAlpha=1-u;g.strokeStyle='#fffbe8';g.lineWidth=(7*(1-u)+1)*sc;g.beginPath();g.arc(x,y,(4+(p.r1-4)*(1-Math.pow(1-u,3)))*sc,0,7);g.stroke();}
      else if(p.k==='star'){const s=p.s*(.5+u*1.1);g.globalAlpha=1-u*u;const P=[];for(let k=0;k<8;k++){const a=p.rot+k*.785,r=k%2?s*.13:s*(k%4?.62:1);P.push([p.x+Math.cos(a)*r,p.y+Math.sin(a)*r]);}poly(P,'#fffdf2');}
      else if(p.k==='slash'){const l=p.len*(.4+u*.8),w=9*(1-u),c=Math.cos(p.a),s=Math.sin(p.a);g.globalAlpha=1-u;poly([[p.x-c*l,p.y-s*l],[p.x+s*w,p.y-c*w],[p.x+c*l,p.y+s*l],[p.x-s*w,p.y+c*w]],'#fffdf2');}
      else if(p.k==='shard'){if(p.y<2){p.y=2;p.vx*=.5;p.vy=p.g=p.vr=0;}else p.rot+=p.vr*dt;const c=Math.cos(p.rot),s=Math.sin(p.rot);g.globalAlpha=u<.7?1:(1-u)/.3;poly([[-1,-.5],[1,-.3],[.4,.6]].map(([a,b])=>[p.x+(a*c-b*s)*p.s,p.y+(a*s+b*c)*p.s]),p.col||INK);}
      g.globalAlpha=1;}
  }
  function lodged(id,mono){
    const L=look[id],m=M[id];for(const w of L.lodged){const h=look[w.by];if(h.stuck)continue;const p=C.partAt(m,st.clock,LOCKEY[w.loc]);if(w.ang==null)w.ang=.35;const a=(m.face>0?0:Math.PI)+w.ang*m.face,wk=w.wk||shape(w.key);
      weapon(wk,[p[0]+Math.cos(a)*(wk.len-14),p[1]+Math.sin(a)*(wk.len-14)],a+Math.PI,wk.len,1,mono,1);}
  }
  function opts(id){const L=look[id];return {weapon:L.limp.r?1:0,off:L.limp.l?1:0,unarmed:!L.armed,pinW:L.pinned==='weapon'&&L.armed?1:0,pinS:L.pinned==='shield'?1:0};}
  // the frames of a hit: black with white figures, then the striker's colour with black ones, then white
  const phase=()=>inkT<=0?0:inkT/inkAll>.5?1:inkT/inkAll>.2?2:3;
  const tone=()=>{const p=phase();return p===1?'#ffffff':p?INK:null;};
  function paint(dt){
    size();if(!M.a){return;}
    // held still by a choice or the dice, they are still alive: weight shifting, a raised weapon shaking
    idleK+=((st.clock>=st.go?1:0)-idleK)*(1-Math.exp(-dt/(st.clock>=st.go?160:40)));
    const idle={k:reduced()?0:idleK,n:real},J={a:C.joints(M.a,st.clock,opts('a'),idle),b:C.joints(M.b,st.clock,opts('b'),idle)};
    for(const id of ['a','b'])J[id].face=C.sample(M[id],st.clock).face;
    camera(dt,J);const ph=phase(),ink=ph>0,mono=tone();
    if(ink){g.fillStyle=ph===1?'#0b0606':ph===2?(inkBy==='a'?'#4a63c0':'#a3301f'):'#fffdf2';g.fillRect(0,0,W,H);}
    g.save();if(Math.abs(cam.roll)>.0008){g.translate(W/2,H/2);g.rotate(cam.roll);const z=1+Math.abs(cam.roll)*1.5;g.scale(z,z);g.translate(-W/2,-H/2);}
    if(ink){g.fillStyle=ph===1?'#fff':INK;for(const [x,y,a,r0,r1,w] of rays){g.beginPath();g.moveTo(X(x+Math.cos(a)*r0),Y(y+Math.sin(a)*r0));g.lineTo(X(x+Math.cos(a-w)*r1),Y(y+Math.sin(a-w)*r1));g.lineTo(X(x+Math.cos(a+w)*r1),Y(y+Math.sin(a+w)*r1));g.fill();}}
    else backdrop();
    if(!ink)for(const c of cracks){if(!c.flat){const P=[];for(let i=0;i<9;i++){const r=i%2?15:22;P.push([c.x+Math.cos(i*.7)*r,c.y+Math.sin(i*.7)*r]);}poly(P,sky.crowd);}for(const q of c.L){line(q.slice(0,2),c.flat?5:4.5,c.flat?INK:sky.crowd);line(q.slice(1),c.flat?3:2.4,c.flat?INK:sky.crowd);}}
    if(!ink)for(const id of ['a','b']){const j=J[id],r=clamp(70-j.P[1]*.22,26,74);g.globalAlpha=.34;g.fillStyle=INK;g.beginPath();g.ellipse(X((j.P[0]+j.F[0]+j.bF[0])/3),oy+cam.y*0+8*sc-0,r*sc,9*sc,0,0,7);g.fill();g.globalAlpha=1;}
    for(const d of drops){if(!d.down){d.vy-=.0021*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.rot+=d.vr*dt;if(d.y<4&&d.vy<0){d.y=4;d.down=true;d.rot=Math.cos(d.rot)>0?.02:Math.PI-.02;dust(d.x,4);Sound.play('pick');}}weapon(d.wk,[d.x,d.y],d.rot,d.wk.len,1,mono,d.down?0:.2);}
    const order=M.a.down&&!M.b.down?['a','b']:['b','a'];
    for(const id of order){
      const sp=C.speed(M[id],st.clock).body;
      if(!reduced()&&!ink&&(active.some(e=>e.kind==='ghost'&&e.id===id)||sp>.95))for(let k=4;k>0;k--){const q=C.joints(M[id],st.clock-k*20,opts(id));q.face=J[id].face;figure(id,q,.42-k*.085);}
      if(!reduced())smear(id,J[id]);
      figure(id,J[id],null,mono);lodged(id,mono);
      if(look[id].bleeding&&!ink&&Math.random()<dt/260)add({k:'blood',x:J[id].P[0],y:J[id].P[1],vx:rnd(-.03,.03),vy:0,g:-.002,life:900,r:rnd(2,3.4)});
    }
    particles(st.stop>0?0:dt);g.restore();
    if(st.dice)st.dice.paint(g,W,H,dpr,dt*st.pace);
    // words
    g.textAlign='center';g.lineJoin='round';
    for(let i=words.length-1;i>=0;i--){const w=words[i];w.age+=dt;const u=w.age/w.life;if(u>=1){words.splice(i,1);continue;}
      const pop=w.age<90?1.5-.5*w.age/90:1,fs=(w.big?34:22)*dpr*Math.min(1.25,Math.max(.8,W/dpr/520))*pop;g.font='600 '+fs+'px Fraunces,Georgia,serif';g.globalAlpha=u>.75?(1-u)*4:1;
      const tw=g.measureText(w.text).width/2,x=clamp(X(w.x),tw+10*dpr,W-tw-10*dpr),y=Math.max(st.topPad*dpr+fs,Y(w.y)-u*26*dpr-i%3*4);g.lineWidth=fs*.26;g.strokeStyle=w.tone==='red'?'#fff6df':INK;g.strokeText(w.text,x,y);g.fillStyle=w.tone==='red'?'#a3301f':'#fff6df';g.fillText(w.text,x,y);g.globalAlpha=1;}
    if(barT>0&&!reduced()){barT-=dt;const b=H*.07*Math.min(1,barT/300,1);g.fillStyle=INK;g.fillRect(0,0,W,b);g.fillRect(0,H-b,W,b);}
  }
  function step(dt){
    real+=dt;st.dt=dt;
    if(st.stop>0)st.stop-=dt*st.pace;
    else{let r=st.pace*(st.linger&&!reduced()?.45:1);if(slow>0){slow-=dt;r*=slowRate+(1-slowRate)*Math.pow(1-clamp(slow/1150,0,1),3);}
      if(st.clock<st.go)st.clock=Math.min(st.go,st.clock+dt*r);else st.clock+=dt*.0;
      // celebrations and settling play on when nobody is waiting for them
      if(M.a&&st.clock>=st.go){const last=Math.max(M.a.keys[M.a.keys.length-1].t,M.b.keys[M.b.keys.length-1].t);if(last>st.clock)st.go=last;}}
    if(M.a){drain();while(queue.length&&queue[0].t<=st.clock){const e=queue.shift();if(st.clock-e.t<400)fire(e);}
      for(let i=active.length-1;i>=0;i--){const e=active[i];if(st.clock>e.t1){active.splice(i,1);continue;}e.next=(e.next||0)-dt;if(e.next<=0&&e.kind==='skid'){e.next=34;const j=C.joints(M[e.id],st.clock);dust(j.F[0],1,0,6);dust(j.bF[0],1,0,6);}if(e.next<=0&&e.kind==='grind'){e.next=22;sparks(e.at,2);}}}
    if(inkT>0)inkT-=dt;cheer*=Math.exp(-dt/2400);
    const w=waiters;waiters=[];for(const f of w)f();
    paint(dt);
  }
  let last=0;function loop(now){if(!st.running)return;const dt=Math.min(50,now-(last||now));last=now;if(!st.manual&&dt>0)step(dt);requestAnimationFrame(loop);}
  let onContact=null;
  return {setup,event,step,wait,until,st,Sound,word,get M(){return M;},get look(){return look;},cheer:k=>{cheer=Math.max(cheer,k);},leave(){st.epoch++;const w=waiters;waiters=[];for(const f of w)f();},
    start(){if(!st.running){st.running=true;last=0;requestAnimationFrame(loop);}},stop(){st.running=false;},onContact(f){onContact=f;},sky:k=>{sky=SKY[k]||sky;crowdArt=null;}};
}
root.PitStage={mount,SKY,Sound,shape};
})(window);
