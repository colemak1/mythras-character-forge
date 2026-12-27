// The Pits against the rulebook (audit of 2026-12-27): each case here was wrong once. Core pages are in the names.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),E=require('../experiments/pit/engine.js'),P=require('../experiments/pit/foes.js');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(root,'js/data.js'),'utf8')+
  '\n;globalThis.out={WEAPONS,FATIGUE_TABLE,key:practiceWeaponKey,unsupported:practiceUnsupportedReason}',ctx);
const T=E.tables(ctx.out);let n=0;const test=async(name,f)=>{await f();n++;console.log('PASS '+name);};
const H=x=>({...P.HOUSE[0],kind:'human',luck:0,traits:[],...x});
const make=(a,b)=>E.createBout({tables:T,a:H(a),b:H(b),seed:1,ask:async()=>null});
async function play(a,b,seed,ask,emit){const log=[];let bout;bout=E.createBout({tables:T,a:H(a),b:H(b),seed,ask:async(id,q)=>{const v=ask&&ask(bout,id,q);return v===undefined?E.computer(bout,id,q):v;},
  emit:async e=>{log.push(JSON.parse(JSON.stringify(e)));if(emit)emit(bout,e);}});await bout.run();return log;}
(async()=>{
await test('p.61: Flexible, Defensive and Entrapping weapons change the Sizes in a parry',()=>{
  const sizes=(w,x,tool)=>{const b=make({weapon:w,shield:null},x),m=b.meet({atk:'a',def:'b',tool:'weapon'},tool);return [m.size,m.guard];};
  assert.deepEqual(sizes('military-flail',{shield:'heater'},'shield'),[3,2],'a flail wraps round a shield');
  assert.deepEqual(sizes('military-flail',{weapon:'longsword',shield:null},'weapon'),[3,2],'but not round a weapon');
  assert.deepEqual(sizes('great-hammer',{weapon:'quarterstaff',shield:null},'weapon'),[3,2],'a staff is Defensive');
  assert.deepEqual(sizes('sword',{weapon:'rapier',shield:null,off:'main-gauche'},'shield'),[1,1],'a main gauche is Entrapping');
  assert.deepEqual(sizes('dagger',{weapon:'quarterstaff',shield:null},'weapon'),[1,2],'Small stays Small');
  assert.deepEqual(sizes('sword',{shield:'heater'},'shield'),[2,3],'nothing else changes');
});
await test('p.61: a ward covers neighbouring locations only',async()=>{
  assert(E.joined(['Head','Chest','Left Arm']));assert(!E.joined(['Head','Right Leg']));assert(!E.joined(['Left Arm','Right Arm']));assert(E.joined([]));
  assert.deepEqual(E.joinedTo('Head',['Head','Right Leg','Left Arm']),['Head']);
  let seen=0;for(let i=0;i<150;i++)await play({},{kind:'ai',shield:'viking',tactic:'careful'},i,(b,id,q)=>q.k==='ward'&&id==='a'?['Head','Right Leg','Left Arm']:q.k==='turn'&&id==='a'&&!b.F.a.ward.length&&q.opts.some(o=>o.id==='ward')?'ward':undefined,
    b=>{for(const f of [b.F.a,b.F.b])if(f.ward.length){seen++;assert(E.joined(f.ward),f.ward.join());}});
  assert(seen>500);
});
await test('p.97: Damage Weapon hits what parried, or what attacked',async()=>{
  const at={shield:0,parry:0};
  for(let i=0;i<500;i++){let how='',was=null;await play({weapon:'great-axe',shield:null,side:null,skill:85},{skill:60},i,
    (b,id,q)=>q.k==='react'&&id==='b'?(i%2&&q.opts.some(o=>o.id==='shield')?'shield':q.opts.some(o=>o.id==='parry')?'parry':'none'):q.k==='effect'&&id==='a'&&q.p.owner===q.p.atk&&q.list.includes('damageWeapon')?'damageWeapon':undefined,
    (b,e)=>{if(e.t==='declare')how='';if(e.t==='defend'&&e.id==='b')how=e.how;const now={shield:b.F.b.shieldGuard.hp,parry:b.F.b.guard.hp};
      if(e.t==='effect'&&e.fx==='damageWeapon'&&e.id==='a'&&at[how]!==undefined&&was){const o=how==='shield'?'parry':'shield';assert.equal(now[o],was[o],'the '+o+' is untouched');at[how]++;}was=now;});}
  assert(at.shield>10&&at.parry>10,JSON.stringify(at));
});
await test('p.96: an accidental injury with a weapon still meets armour',async()=>{
  let k=0;for(let i=0;i<900;i++){let hp=null;await play({skill:30},{},i,(b,id,q)=>q.k==='effect'&&q.list.includes('accidental')?'accidental':undefined,(b,e)=>{
    if(e.t==='effect'&&e.fx==='accidental'&&e.id==='b'){const [,loc,total]=/own (.+?) for (\d+)/.exec(e.say);hp={total:+total,armour:b.F.a.armour[loc]};}
    if(e.t==='blow'&&hp){assert.equal(e.self.lost,Math.max(0,hp.total-hp.armour));k++;hp=null;}});}
  assert(k>10,'seen '+k);
});
await test('p.95: a defender over 100% does not cut an attack already rolled; an attacker over 100% cuts both (p.51)',async()=>{
  let saw=0,cut=0;
  for(let i=0;i<60;i++){for(const e of await play({skill:60},{skill:140},i))if(e.t==='compare'&&e.dr){
      if(e.atk==='a'&&e.reaction==='parry'){saw++;assert(e.ar.pct<=60&&!(e.dr.pct<e.dr.raw),'not cut');}
      if(e.atk==='b'&&e.reaction==='parry'&&e.ar.raw>100){cut++;assert.equal(e.ar.pct,100);assert.equal(e.dr.pct,Math.max(0,e.dr.raw-(e.ar.raw-100)));}}}
  assert(saw>20&&cut>20,saw+' '+cut);
});
await test('pp.51, 110: resisting an attacker over 100% is harder by the excess',async()=>{
  let k=0;for(let i=0;i<120;i++){let raw=0;for(const e of await play({skill:140},{endurance:60,armour:{}},i)){
    if(e.t==='move')raw=0;if(e.t==='roll'&&e.kind==='attack'&&e.id==='a')raw=e.pct;if(e.t==='oppose'&&e.id==='b'&&e.label==='Endurance'&&!e.steps&&raw===140){k++;assert.equal(e.pct,20);}raw=e.t==='roll'&&e.kind==='attack'&&e.id==='b'?0:raw;}}
  assert(k>5,'seen '+k);
});
await test('p.39: in a contest of Brawn the weaker side rolls harder, a grade for each step',()=>{
  const b=make({str:10,siz:11,brawn:60},{str:20,siz:20,brawn:60});b.F.a.pinned='weapon';
  const pct=id=>b.turnOptions(b.F[id]).find(o=>o.id==='unpin');b.F.b.pinned='weapon';
  assert.equal(pct('a').steps,3);assert.equal(pct('a').pct,6);assert.equal(pct('b').steps,0);assert.equal(pct('b').pct,60);
});
await test('pp.97, 38: a bigger weapon disarming does not add to another penalty',()=>{
  const b=make({weapon:'great-axe',shield:null},{shield:null,skill:60});b.F.b.fatigue=1;
  const p={atk:'a',def:'b',owner:'a',tool:'weapon'};assert.equal(b.disarmOf(p).steps,2);b.F.a.weapon='longsword';assert.equal(b.disarmOf(p).pct,40);
});
await test('p.77: a load too heavy to carry makes body skills harder, not Endurance or Willpower',()=>{
  const b=make({load:1,skill:60},{}),f=b.F.a;assert.equal(b.styleOf(f,'weapon').steps,1);assert.equal(b.evadeOf(f).steps,1);assert.equal(b.plain(f,'brawn').steps,1);
  assert.equal(b.plain(f,'endurance').steps,0);assert.equal(b.plain(f,'willpower').steps,0);
});
await test('p.110: a Serious Wound taken on your own turn still costs the next turn',async()=>{
  let k=0;for(let i=0;i<400;i++){let owed=false;await play({weapon:'dagger',shield:null,side:null},{weapon:'longspear',shield:null,side:null},i,(b,id,q)=>{
      if(q.k==='turn'&&id==='a'){if(owed){k++;assert(!q.opts.some(o=>o.id==='attack'),'attack offered too soon');owed=false;}return q.opts.some(o=>o.id==='close')?'close':undefined;}
      return q.k==='range'&&id==='b'&&q.opts.some(o=>o.id==='intercept')?'intercept':undefined;},
    (b,e)=>{if(e.t==='say'&&e.id==='a'&&/Serious Wound/.test(e.say)&&b.S.turn==='a')owed=true;});}
  assert(k>5,'seen '+k);
});
await test('p.58: every borrowed fighter, rank and challenger pays for the armour they wear',()=>{
  assert.equal(P.armourPenalty(P.all(5)),6);assert.equal(P.armourPenalty(P.all(6)),7);assert.equal(P.armourPenalty({}),0);
  for(const s of [...P.HOUSE,...P.LADDER,...Array.from({length:40},(_,i)=>P.stranger(i+1,E.rngFrom(i)))])assert.equal(s.initPenalty,P.armourPenalty(s.armour),s.name);
});
await test('Remise costs the attacker 1 Action Point (owner, 2026-12-27), and needs one left',async()=>{
  let k=0;for(let i=0;i<150;i++){let ap=null;await play({weapon:'dagger',shield:null,side:null,skill:80},{weapon:'dagger',shield:null,side:null},i,
    (b,id,q)=>q.k==='effect'&&id==='a'&&q.list.includes('remise')?'remise':undefined,
    (b,e)=>{if(e.t==='turn'&&e.remise==='a')ap=b.F.a.ap;if(e.t==='declare'&&e.remise&&e.id==='a'){assert(ap>0);assert.equal(b.F.a.ap,ap-1);k++;}});}
  assert(k>20,'seen '+k);
});
await test('p.8: no borrowed fighter goes over what a human can roll',()=>{
  for(const h of P.HOUSE)for(const c of ['str','con','siz','dex','int'])assert(h[c]<=18,h.name+' '+c);
});
console.log(n+' Pits rulebook tests passed');
})().catch(e=>{console.error(e);process.exit(1);});
