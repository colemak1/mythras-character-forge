// The rebuilt Pits (experiments/pit/engine.js): whole bouts, played by the computer on both sides, checked against the
// shared Core rules after every event. A bout must end, spend what it says it spends, and only ever do legal things.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const CR=require('../js/combat-rules.js'),E=require('../experiments/pit/engine.js'),P=require('../experiments/pit/foes.js');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(root,'js/data.js'),'utf8')+
  '\n;globalThis.out={WEAPONS,FATIGUE_TABLE,key:practiceWeaponKey,unsupported:practiceUnsupportedReason}',ctx);
const T=E.tables(ctx.out),LOCS=E.LOCS;
let n=0;const test=async(name,f)=>{await f();n++;console.log('PASS '+name);};
async function play(a,b,seed,extra){
  const log=[];let bout;
  const ask=async(id,q)=>{const x=extra&&extra.ask?extra.ask(bout,id,q):undefined;return x===undefined?E.computer(bout,id,q):x;};
  bout=E.createBout({tables:T,a,b,seed,ask,emit:async e=>{log.push(JSON.parse(JSON.stringify(e)));if(extra&&extra.emit)extra.emit(bout,e);}});
  if(extra&&extra.setup)extra.setup(bout);
  const over=await bout.run();return {bout,log,over};
}
const human=h=>({...h,kind:'human'});
(async()=>{
await test('every fighter, foe, kit and prize uses real Core weapons',()=>{
  for(const s of [...P.HOUSE,...P.LADDER,...P.KITS]){
    assert(T.W[s.weapon],s.name+': no weapon '+s.weapon);if(s.shield)assert(T.SH[s.shield],s.shield);if(s.side)assert(T.W[s.side],s.side);
  }
  const melee=new Set(P.BOOK.map(b=>b[0]));
  for(const [id] of P.BOOK)assert(CR.specialEffect(id),'no such effect '+id);
  assert.equal(melee.size,30);
});
await test('3,000 bouts: each ends once, nothing goes negative, every wound matches its ledger',async()=>{
  const seen=new Set(),ends={};let long=0;const outcomes=new Set();
  for(let i=0;i<3000;i++){
    const r=E.rngFrom(i*7+1),h=human(P.HOUSE[i%4]),foe=i%3?P.stranger(1+i%16,r):P.LADDER[Math.floor(i/3)%10];
    let last=null,ledger=null,chosen=null;
    const {log,over,bout}=await play(h,foe,i,{ask:(b,id,q)=>{
      if(q.k==='effect'){assert.deepEqual(q.list,b.effectList(q.p));for(const x of q.list)seen.add(x);
        // the first bouts try everything that is on offer, not only what the computer likes
        if(i%2)return q.list[(i*31+q.p.chosen.length*7+b.S.exchange*13)%q.list.length];}
      if(q.k==='turn')assert(b.F[id].ap>0,'a turn without an Action Point');
      if(q.k==='react')for(const o of q.opts)if(o.id!=='none')assert(b.F[id].ap>0);
    },emit:(b,e)=>{
      for(const f of [b.F.a,b.F.b]){assert(f.ap>=0,'negative AP');assert(f.luck>=0);assert(f.fatigue<=9);
        for(const l of LOCS){assert(Number.isInteger(f.hp[l]),'HP '+f.hp[l]);assert(f.hp[l]<=f.maxHp[l]);assert(f.armour[l]>=0);}}
      if(e.t==='ledger'){ledger=e;assert.equal(e.damage-e.blocked-e.absorbed-(e.sunder||0)>=0,true);if(!e.sunder&&!b._s)assert(e.wound===Math.max(0,e.damage-e.blocked-(e.bypass?0:e.armour))||e.sunder>=0);}
      if(e.t==='blow'){outcomes.add(e.outcome);if(ledger){assert.equal(e.lost,ledger.wound);assert.equal(e.loc,ledger.loc);}else assert.equal(e.lost,0);ledger=null;}
      last=e;
    }});
    assert.equal(log.filter(e=>e.t==='end').length,1,'ended '+log.filter(e=>e.t==='end').length+' times, seed '+i);
    assert.equal(last.t,'end');assert(over.reason);ends[over.how]=(ends[over.how]||0)+1;if(over.how==='time')long++;
    // every attack that was declared is drawn exactly once
    assert.equal(log.filter(e=>e.t==='declare').length,log.filter(e=>e.t==='blow').length,'seed '+i);
    // the dice that decide a blow are always shown before it
    let dice=false;for(const e of log){if(e.t==='declare')dice=false;if(e.t==='compare')dice=true;if(e.t==='blow')assert(dice,'a blow before its dice, seed '+i);}
  }
  assert(long<15,long+' bouts ran out of time');
  for(const o of ['miss','evaded','wound','armour','full-parry','partial-parry','full-ward','weapon','threat'])assert(outcomes.has(o),'never saw '+o);
  const missing=P.BOOK.map(b=>b[0]).filter(x=>!seen.has(x));assert.deepEqual(missing,[],'never on offer: '+missing);
  console.log('  endings:',JSON.stringify(ends));
});
await test('the same seed and choices give the same bout',async()=>{
  for(let i=0;i<20;i++){const go=()=>play(human(P.HOUSE[i%4]),P.LADDER[i%10],i*99);assert.deepEqual((await go()).log,(await go()).log);}
});
await test('Special Effects won follow the differential table; a parried blow follows Size (Core pp.94-95)',async()=>{
  for(let i=0;i<300;i++){
    const {log}=await play(human(P.HOUSE[i%4]),P.LADDER[i%10],i);
    for(const e of log){
      if(e.t==='compare'){const w=CR.effectsWon(E.GRADE[e.ar.grade],E.GRADE[e.dr?e.dr.grade:1]);assert.equal(e.won,e.dr?w:Math.max(0,w));}
      if(e.t==='ledger'&&e.by==='parry'&&!/Enhance/.test(e.why))assert.equal(e.blocked,CR.parryReduction(e.damage,e.sizes[0],e.sizes[1]).blocked);
      if(e.t==='oppose')assert.equal(e.wins,CR.opposedWins({grade:e.grade,roll:e.roll},e.against));
    }
  }
});
await test('a fighter with no Action Points cannot parry or evade; a Luck Point buys one (Core p.81)',async()=>{
  let bought=0;
  for(let i=0;i<60;i++)await play(human({...P.HOUSE[0],int:4,dex:6,luck:3}),P.LADDER[7],i,{ask:(b,id,q)=>{
    if(q.k==='react'&&id==='a'&&b.F.a.ap<1){assert.deepEqual(q.opts.map(o=>o.id),['none']);if(q.canLuck){bought++;return 'luck';}}}});
  assert(bought>0);
});
await test('only one Luck Point supports one action',async()=>{
  for(let i=0;i<200;i++){const by={};await play(human(P.HOUSE[i%4]),P.LADDER[9],i,{ask:(b,id,q)=>q.k==='luck'?'yes':undefined,
    emit:(b,e)=>{if(e.t==='luck'){const k=e.id+b.S.action;assert(!by[k],'two on one action');by[k]=1;}}});}
});
await test('Reach: outside a longspear a dagger hits the shaft; inside, the spear cannot parry (Core pp.106-107)',async()=>{
  let shaft=0,inside=0;
  for(let i=0;i<120;i++)await play(human({...P.HOUSE[2],weapon:'dagger',shield:null}),P.LADDER[5],i,{ask:(b,id,q)=>{
    if(q.k==='turn'&&id==='a'&&b.F.b.weapon==='longspear'&&b.canUseWeapon(b.F.b)){const at=q.opts.find(o=>o.id==='attack');if(at&&b.S.range!=='short'){assert.equal(at.vsWeapon,true);shaft++;}}
    if(q.k==='react'&&id==='b'&&b.S.range==='short'&&b.F.b.weapon==='longspear'&&b.reach().active&&b.reach().longer==='b'){assert(!q.opts.some(o=>o.id==='parry'));inside++;}}});
  assert(shaft>20&&inside>20,shaft+' '+inside);
});
await test('an evade leaves the evader on the ground, unless they were changing range',async()=>{
  let k=0;for(let i=0;i<80;i++){let evading=false;await play(human(P.HOUSE[2]),P.LADDER[3],i,{ask:(b,id,q)=>q.k==='react'&&id==='a'&&q.opts.some(o=>o.id==='evade')?'evade':undefined,
    emit:(b,e)=>{if(e.t==='defend')evading=e.how==='evade'&&!e.intercept&&e.id;if(e.t==='compare'&&evading){assert(b.F[evading].prone);k++;}}});}
  assert(k>30);
});
await test('mitigating a Major Wound leaves it one Hit Point short of Major (Core p.81)',async()=>{
  let k=0;for(let i=0;i<300;i++)await play(human(P.HOUSE[2]),P.LADDER[3],i,{emit:(b,e)=>{if(e.t==='luck'&&/Major/.test(e.how))k++;},
    ask:(b,id,q)=>{if(q.k==='luck')return 'no';if(q.k==='mitigate'){assert(b.F[id].hp[q.loc]<=-b.F[id].maxHp[q.loc]);return 'yes';}}});
  assert(k>0);
});
await test('every die the page throws is in the event, and adds up to the damage',async()=>{
  let k=0;for(let i=0;i<120;i++)await play(human(P.HOUSE[i%4]),P.LADDER[i%10],i,{emit:(b,e)=>{if(e.dice&&Array.isArray(e.dice))for(const d of e.dice)assert(d.value>=1&&d.value<=d.sides);
    if(e.t!=='ledger')return;k++;const d=e.dice,m=d.mods.reduce((s,x)=>s+x.value,0);assert.equal(Math.abs(d.mv),m);assert.equal(d.sets[d.best].reduce((p,q)=>p+q,0)+d.bonus,d.weapon);for(const x of [...d.sets.flat().map(v=>({sides:d.sides,value:v})),...d.mods])assert(x.value>=1&&x.value<=x.sides&&[2,3,4,6,8,10,12,20].includes(x.sides),JSON.stringify(x));}});
  assert(k>100);
});
await test('nobody in the Pits is an invented person: no names, titles, quotes, coin or prizes (owner, 2026-12-25)',()=>{
  for(const s of [...P.HOUSE,...P.LADDER,...Array.from({length:40},(_,i)=>P.stranger(i+1,E.rngFrom(i)))])for(const k of ['title','say','trick','watch','purse'])assert(!(k in s),s.name+' has '+k);
  assert(!P.PRIZES);
});
await test('the ranks climb: the borrowed Soldier, played by the computer, wins the first rank far more than the last',async()=>{
  const rate=async(h,f)=>{let w=0;for(let i=0;i<150;i++)if((await play(human(h),f,i*13+5)).over.winner==='a')w++;return Math.round(w/1.5);};
  const rows=[];for(const h of P.HOUSE){const row=[];for(const f of P.LADDER)row.push(await rate(h,f));rows.push(row);console.log('  '+h.name.padEnd(14),row.join(' '));}
  assert(rows[0][0]>85);assert(rows[0][9]<45);assert(rows[0][0]>rows[0][9]+40);
});
console.log(n+' tests passed');
})().catch(e=>{console.error(e);process.exit(1);});
