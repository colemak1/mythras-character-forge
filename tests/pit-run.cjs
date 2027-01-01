// A run in the Pits (experiments/pit/run.js): the order of fights, what a win pays, the shop, and what stays with you.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const CR=require('../js/combat-rules.js'),E=require('../experiments/pit/engine.js'),P=require('../experiments/pit/foes.js'),R=require('../experiments/pit/run.js');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/data.js'),'utf8')+'\n;globalThis.out={WEAPONS,FATIGUE_TABLE,key:practiceWeaponKey,unsupported:practiceUnsupportedReason}',ctx);
const T=E.tables(ctx.out);let n=0;const test=async(name,f)=>{await f();n++;console.log('PASS '+name);};
const fresh=(i,h)=>R.start(h||P.HOUSE[i%P.HOUSE.length],'x','seed'+i);
async function bout(run,foe){let B;const w=R.watcher(()=>B);B=E.createBout({tables:T,a:{...R.goesIn(run),kind:'human'},b:foe,seed:R.fightSeed(run),ask:async(id,q)=>E.computer(B,id,q),emit:async e=>w.see(e)});await B.run();return {B,w};}
(async()=>{
await test('the ranks are the owner’s, in order, and every rank but Freed is fought from (2026-12-31)',()=>{
  assert.deepEqual(R.RANKS,['Initiate','Combatant','High Combatant','Warden','High Warden','Freed']);
  assert.equal(R.CHAIN.filter(c=>c.rank===0).length,1,'one win leaves Initiate');
  R.CHAIN.forEach((c,i)=>{assert(P.FOES[c.foe],c.foe);if(i)assert(c.rank-R.CHAIN[i-1].rank<=1&&c.rank>=R.CHAIN[i-1].rank);});
  const title=R.CHAIN.findIndex(c=>c.kind==='title');assert.equal(R.CHAIN[title].theirs,4);assert.equal(R.CHAIN[title+1].rank,4);
  assert(R.CHAIN.slice(title+1,-1).every(c=>c.kind==='hold'));assert.equal(R.CHAIN[R.LAST].kind,'freedom');
  assert(R.CHAIN.some(c=>c.theirs!=null&&c.theirs<c.rank),'some opponents are a lower rank');
  for(const f of P.LADDER)assert(R.CHAIN.some(c=>c.foe===f.id),'the lesson of '+f.id+' is still taught');
});
await test('a win pays 10, a bonus 3, and never more than 16',async()=>{
  const B=(how,hp)=>({F:{a:{hp:{...Object.fromEntries(E.LOCS.map(l=>[l,5])),...hp},maxHp:Object.fromEntries(E.LOCS.map(l=>[l,5]))}},S:{round:1,over:{how}}}),g={say:'x',test:()=>true};
  assert.equal(R.purse(null,{last:null},B('injury')).total,10);assert.equal(R.purse(g,{last:null},B('injury')).total,13);
  assert.equal(R.purse(null,{last:{aGrade:3}},B('injury')).total,13);assert.equal(R.purse(null,{last:{aGrade:3}},B('exhaustion')).total,10);
  assert.equal(R.purse(g,{last:{aGrade:3}},B('injury',{Chest:-1})).total,16);
});
await test('every lesson bonus can be earned, by some fighter, in the fight it belongs to',async()=>{
  for(const c of R.CHAIN.slice(0,-1)){let got=0;for(let i=0;i<400&&!got;i++){
    const run=fresh(i);run.h.skill=90;run.at=R.CHAIN.indexOf(c);const goal=R.goalFor(c.foe,run.h,T);let B;const w=R.watcher(()=>B);
    B=E.createBout({tables:T,a:{...R.goesIn(run),kind:'human'},b:P.FOES[c.foe],seed:i,ask:async(id,q)=>id==='a'&&q.k==='react'&&q.opts.some(o=>o.id==='evade')&&c.foe==='hammer'?'evade':E.computer(B,id,q),emit:async e=>w.see(e)});await B.run();
    if(B.S.over.winner==='a'&&goal.test(w,B.F.a,B.S.round))got++;}assert(got,c.foe);}
});
await test('the longspear’s bonus is never one the fighter’s own weapon makes impossible',()=>{
  for(const k in T.W){const g=R.goalFor('sentry',{weapon:k},T);assert.equal(g===R.GOALS.sentry,T.W.longspear.reach-T.W[k].reach>=2,k);}
});
await test('the shop: four different things, all useful here, the same after a reload, and prices are paid',()=>{
  for(let i=0;i<300;i++){
    const run=fresh(i);run.at=1+i%10;run.bp=i%60;R.openShop(run);const again=JSON.parse(JSON.stringify({...run,shop:null}));R.openShop(again);assert.deepEqual(run.shop,again.shop);
    const items=run.shop.items,plain=items.filter(x=>x!=='action');assert.equal(plain.length,4);assert.equal(new Set(items).size,items.length);
    assert.equal(items.includes('action'),R.CHAIN[run.at].rank>=3);
    for(const id of items){const g=R.good(id);if(g.when)assert(g.when(R.built(run)),id);}
    items.forEach((id,k)=>{const had=run.bp,ok=R.buy(run,k);assert.equal(ok,had>=R.price(id));assert.equal(run.bp,ok?had-R.price(id):had);assert(run.bp>=0);if(ok)assert(!R.buy(run,k),'bought twice');});
  }
});
await test('nothing is sold past its limit, and the sheet the run started with is never changed',()=>{
  for(let i=0;i<60;i++){const run=fresh(i),sheet=JSON.stringify(run.h);run.at=8;run.bp=1e6;R.openShop(run);
    for(let k=0;k<60;k++){run.shop.items.forEach((_,j)=>R.buy(run,j));R.reroll(run);}
    for(const g of R.GOODS)assert(R.count(run,g.id)<=g.max,g.id);assert.equal(JSON.stringify(run.h),sheet);
    const h=R.built(run);for(const l of E.LOCS){assert(h.hp[l]>=1);assert(h.armour[l]>=0);}assert(h.skill>0&&h.evade>0);assert.equal(h.apMax,(run.h.apMax||CR.actionPoints(run.h.int+run.h.dex))+1);}
});
await test('what the shop adds reaches the fight: attacks, parries, damage, Hit Points, actions',()=>{
  const mk=ids=>{const run=fresh(0);run.bought=ids;return E.createBout({tables:T,a:{...R.goesIn(run),kind:'human'},b:P.LADDER[0],seed:1,ask:async()=>null});},a=mk([]),b=mk(['reckless','hp','action','skill']);
  assert.equal(b.styleOf(b.F.a,'weapon',true).pct-a.styleOf(a.F.a,'weapon',true).pct,30);assert.equal(b.styleOf(b.F.a,'weapon').pct-a.styleOf(a.F.a,'weapon').pct,-5);
  assert.equal(b.F.a.maxHp.Chest-a.F.a.maxHp.Chest,1);assert.equal(b.F.a.hp.Chest,b.F.a.maxHp.Chest);assert.equal(b.F.a.apMax-a.F.a.apMax,1);assert.equal(mk(['heavy']).F.a.heavy,2);
});
await test('a shop after every win but the last; the freedom fight pays nothing and opens nothing',()=>{
  const run=fresh(1);for(let i=0;i<R.LAST;i++){R.win(run,10);assert(run.shop,'after '+i);run.shop=null;}
  assert.equal(run.bp,10*R.LAST);const up=R.win(run,10);assert.equal(up.now,5);assert.equal(run.stage,'freed');assert.equal(run.shop,null);assert.equal(run.bp,0);
});
await test('on the way up everyone goes in whole; at the celebration nothing heals',async()=>{
  let carried=0;
  for(let i=0;i<40;i++){const run=fresh(i);run.h.skill=95;run.stage='endless';
    for(let k=0;k<12;k++){const {B}=await bout(run,R.guest(run));if(B.S.over.winner!=='a')break;const f=B.F.a;run.beaten++;run.carry=JSON.parse(JSON.stringify(R.carryFrom(f)));
      const next=E.createBout({tables:T,a:R.goesIn(run),b:P.LADDER[0],seed:1,ask:async()=>null}).F.a;
      assert.deepEqual(next.hp,f.hp);assert.deepEqual(next.disabled,f.disabled);assert.equal(next.fatigue,f.fatigue);assert.equal(next.luck,f.luck);assert.deepEqual(next.armour,f.armour);assert(!next.bleeding);if(E.LOCS.some(l=>f.hp[l]<f.maxHp[l]))carried++;
      run.stage='climb';assert(!('nowHp' in R.goesIn(run)));run.stage='endless';}}
  assert(carried>20);
});
await test('the celebration starts easy and gets worse',()=>{
  const mean=b=>{let s=0;for(let i=0;i<60;i++){const r=fresh(i);r.beaten=b;s+=R.guest(r).skill;}return s/60;};
  assert(mean(0)<55);assert(mean(6)>mean(0)+15);assert(mean(14)>mean(6)+15);
});
await test('a run can be won, and is usually lost (computer playing, spending as it goes)',async()=>{
  const out=[];for(const h of [P.HOUSE[0],P.HOUSE[1],P.HOUSE[3]]){let freed=0;const N=120;for(let i=0;i<N;i++){const run=fresh(i,h),r=E.rngFrom(i);
    while(run.stage==='climb'){const c=R.CHAIN[run.at],{B,w}=await bout(run,R.foeAt(run.at));if(B.S.over.winner!=='a')break;R.win(run,R.purse(R.goalFor(c.foe,run.h,T),w,B).total);
      if(run.shop)for(const k of run.shop.items.map((_,k)=>k).sort(()=>r()-.5))R.buy(run,k);}
    if(run.stage==='freed')freed++;}out.push(Math.round(100*freed/N));}
  console.log('  freed: Soldier '+out[0]+'%, Spear '+out[1]+'%, Axe '+out[2]+'%');for(const x of out)assert(x>=5&&x<=55,out.join());
});
console.log(n+' tests passed');
})().catch(e=>{console.error(e);process.exit(1);});
