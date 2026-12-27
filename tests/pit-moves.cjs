// The movement of the rebuilt Pits (experiments/pit/moves.js): whatever the choreography, the weapon is where its contact
// says it is, bodies are possible and above the floor, the dice decide who goes down, and nothing teleports.
const assert=require('node:assert/strict'),C=require('../experiments/pit/moves.js');
const WK={sword:{kind:'blade',len:92,hands:1},dagger:{kind:'blade',len:50,hands:1},rapier:{kind:'blade',len:112,thin:1,hands:1},greatsword:{kind:'blade',len:130,hands:2},axe:{kind:'axe',len:120,hands:2},mace:{kind:'club',len:70,hands:1},
  hammer:{kind:'club',len:118,hands:2},spear:{kind:'spear',len:150,hands:1},longspear:{kind:'spear',len:190,hands:2},halberd:{kind:'polearm',len:176,hands:2},staff:{kind:'staff',len:132,hands:2},chain:{kind:'chain',len:84,hands:1}};
const names=Object.keys(WK),LOCS=['head','chest','abdomen','rarm','larm','rleg','lleg'],OUT=['wound','armour','zero','parried','full-parry','full-ward','partial-parry','miss','evaded','fumble'];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),D=C.DIM;let n=0,worst=0;
const seg=(p,a,b)=>{const vx=b[0]-a[0],vy=b[1]-a[1],u=Math.max(0,Math.min(1,((p[0]-a[0])*vx+(p[1]-a[1])*vy)/(vx*vx+vy*vy||1)));return dist(p,[a[0]+vx*u,a[1]+vy*u]);};
function pair(a,b,seed,sh){const M={a:C.fighter('a',WK[a],false,{shield:!!sh}),b:C.fighter('b',WK[b],false,{shield:!!sh})};C.setRange(M,'even',null);const g=C.gap(WK[a],WK[b],'long');C.place(M.a,0,g,'guard');C.place(M.b,0,g,'guard');C.seed(M.a,seed);return M;}
function possible(m,t,what){
  const j=C.joints(m,t);for(const k in j)if(Array.isArray(j[k]))for(const x of j[k])assert(Number.isFinite(x),what+': '+k+' at '+t);
  for(const [a,b,l] of [['P','K',D.thigh],['K','F',D.shin],['P','bK',D.thigh],['bK','bF',D.shin]])assert(dist(j[a],j[b])<l+14,what+': '+a+'-'+b+' stretched to '+dist(j[a],j[b]).toFixed(0)+' at '+t);
  for(const k of ['F','bF','K','bK','P','Hn','oHn','Hd','tip'])assert(j[k][1]>=-1,what+': '+k+' under the floor at '+t+': '+j[k][1].toFixed(1));return j;
}
function run(M,aid,s,what){
  if(s.intent)C.intent(M[aid],100,'attack');const t0=400,r=C.blow(M,aid,t0,s);assert(r.end>t0&&r.end<t0+3600,what+' lasts '+(r.end-t0));
  let last=0;for(const c of r.contacts){assert(c.t>=last,what+': contacts out of order');last=c.t;const j=C.joints(M[aid],c.t);
    const d=s.strike==='shield'?dist(c.at,j.oHn)-26:seg(c.at,j.Hn,j.tip);worst=Math.max(worst,d);assert(d<9,what+': the weapon is '+d.toFixed(1)+' from its '+c.kind+' ('+r.move+')');}
  assert.equal(r.contacts.filter(c=>c.kind==='hit').length,/^(wound|armour|zero|partial)/.test(s.outcome)?1:0,what+': one blow only');
  // one attack, one swing, one contact (owner, 2026-12-26). Only a last blow may go on from there
  const fx=C.takeFx(M.a);assert.equal(r.contacts.length,1,what+': '+r.contacts.length+' contacts for one swing');if(!s.defeated)assert(fx.filter(e=>e.kind==='swing').length<=1&&!fx.some(e=>/thump|burst|crater|wall/.test(e.kind)),what+': more than one swing');
  let prev=null;for(let t=t0;t<=r.end+100;t+=8){const a=possible(M.a,t,what),b=possible(M.b,t,what);if(prev)for(const [p,q] of [[a,prev[0]],[b,prev[1]]])assert(dist(p.P,q.P)<(s.defeated?150:90),what+': the hips jump '+dist(p.P,q.P).toFixed(0)+' at '+(t-t0)+' ('+r.move+')');prev=[a,b];}
  n++;return r;
}
for(let i=0;i<4;i++)for(const a of names)for(const o of OUT)for(const loc of LOCS){
  const b=names[(n*5+i)%names.length],sh=o==='full-ward'||n%5===0,hurt=o==='wound'||o==='partial-parry',s={outcome:o,loc,lost:hurt?1+n%9:0,shield:sh&&/ward|parr/.test(o),prone:o==='evaded',intent:n%2===0,strike:sh&&n%10===0?'shield':null,fall:hurt&&/leg/.test(loc)&&n%2===0,impale:hurt&&n%7===0,held:n%2===0};
  const M=pair(a,b,n*131+7,sh),aid=n%2?'a':'b',r=run(M,aid,s,a+' on '+b+', '+o+' '+loc+' #'+n);const d=M[aid==='a'?'b':'a'];if(s.fall&&!s.impale)assert(d.down,'should have fallen');if(o==='evaded')assert(d.down,'an evade ends on the ground');}
console.log('PASS '+n+' exchanges: contacts true (worst '+worst.toFixed(1)+'), bodies possible, nobody teleports');
// struck from the ground with the shield or off hand: this threw, and stopped the fight (found 2026-12-27)
{let g=0;for(const o of OUT)for(const loc of LOCS)for(const strike of ['shield',null]){const M=pair('rapier','sword',g+1,true);const t0=C.fall(M.a,100)+400;const r=C.blow(M,'a',Number.isFinite(t0)?t0:1500,{outcome:o,loc,lost:o==='wound'?3:0,strike,prone:false});for(let t=r.end-200;t<=r.end;t+=20)possible(M.a,t,'from the ground, '+o);g++;}console.log('PASS '+g+' blows struck from the ground');}
let f=0;const seen=new Set();for(const a of names)for(const loc of LOCS)for(const fx of [[],['bash'],['trip'],['bleed'],['choose'],[]]){const M=pair(a,names[f%names.length],f*977+3);if(f%6===0)C.fall(M.b,100);const r=run(M,'a',{outcome:'wound',loc,lost:8,defeated:true,fx},a+' finishing '+loc);
  const j=C.joints(M.b,r.end),w=C.joints(M.a,r.end+900);seen.add(M.a.finished);assert(j.P[1]<30&&j.Hd[1]<40,'the loser is up ('+M.a.finished+')');assert(w.P[1]>60,'the winner is down ('+M.a.finished+')');f++;}
for(const k of ['ground','pass','sky','wall','skewer','spike'])assert(seen.has(k),'never finished with '+k);console.log('PASS '+f+' finishes: '+[...seen].join(', '));
for(let i=0;i<200;i++){const a=names[i%12],M=pair(a,names[(i*7)%12],i+1);let t=C.trip(M,'a',100,{fell:i%2===0}).end;assert.equal(!!M.b.down,i%2===0);if(M.b.down)t=C.stand(M.b,t);t=C.counterDisarm(M,'b',t).end;t=C.press(M.a,M.b,t);t=C.overextend(M.b,t);for(const m of [M.a,M.b])t=Math.max(t,C.recover(m,t,260));
  for(let q=0;q<=t+50;q+=20){possible(M.a,q,'moves '+i);possible(M.b,q,'moves '+i);}const s=C.sample(M.b,t).hx-C.sample(M.a,t).hx;assert(s>120,'on their own sides again: '+s.toFixed(0));}
console.log('PASS trips, disarms, presses and footwork');
