// Combat Style Traits in the Pits (experiments/pit/engine.js, TRAITS): each changes the bout the way its text says,
// only for the fighter who has it, and whole bouts with every trait still end.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),CR=require('../js/combat-rules.js'),E=require('../experiments/pit/engine.js'),P=require('../experiments/pit/foes.js');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(root,'js/data.js'),'utf8')+
  '\n;globalThis.out={WEAPONS,FATIGUE_TABLE,key:practiceWeaponKey,unsupported:practiceUnsupportedReason};globalThis.names=COMBAT_TRAITS.map(t=>t.name)',ctx);
const T=E.tables(ctx.out);let n=0;const test=async(name,f)=>{await f();n++;console.log('PASS '+name);};
const H=(traits,x)=>({...P.HOUSE[0],kind:'human',luck:0,...x,traits});
async function play(a,b,seed,ask,emit){const log=[];let bout;bout=E.createBout({tables:T,a,b,seed,ask:async(id,q)=>{const v=ask&&ask(bout,id,q);return v===undefined||v===false?E.computer(bout,id,q):v;},
  emit:async e=>{log.push(JSON.parse(JSON.stringify(e)));if(emit)emit(bout,e);}});const over=await bout.run();return {bout,log,over};}
const make=(a,b)=>E.createBout({tables:T,a,b,seed:1,ask:async()=>null});
(async()=>{
await test('every trait the Pits use is a real one, with the name the sheet uses',()=>{for(const k of Object.keys(E.TRAITS))assert(ctx.names.includes(k),k);});
await test('a trait that needs a weapon says so without it',()=>{
  assert(!E.traitWorks('Lunge',{weapon:'sword'}));assert(E.traitWorks('Lunge',{weapon:'rapier'}));assert(!E.traitWorks('Flurry',{weapon:'sword'}));assert(E.traitWorks('Flurry',{weapon:'sword',shield:'heater'}));
  for(const w of ['great-axe','battleaxe','battleaxe-2h','hatchet','club','great-club','halberd-poleaxe']){assert(T.W[w],w);assert(E.traitWorks('Shield Splitter',{weapon:w}),w);}
  assert(!E.traitWorks('Shield Splitter',{weapon:'mace'}));assert(!E.traitWorks('Testudo',{weapon:'sword'}));
});
await test('Daredevil: an evade never puts them down, and everybody else still goes down',async()=>{
  let kept=0,down=0;for(const tr of [['Daredevil'],[]])for(let i=0;i<60;i++){let was=null;await play(H(tr),P.LADDER[3],i,(b,id,q)=>id==='a'&&q.k==='react'&&q.opts.some(o=>o.id==='evade')?'evade':undefined,
    (b,e)=>{if(e.t==='defend'&&e.id==='a'&&e.how==='evade'&&!e.intercept)was=b.F.a.prone;if(e.t==='compare'&&was!==null&&e.def==='a'){if(tr.length){assert.equal(b.F.a.prone,was);kept++;}else{assert(b.F.a.prone);down++;}was=null;}});}
  assert(kept>20&&down>20,kept+' '+down);
});
await test('Defensive Minded: one Size larger until they attack that round',()=>{
  const b=make(H(['Defensive Minded']),P.LADDER[3]);assert.equal(b.guardSize(b.F.a,'weapon').size,T.W.sword.size+1);assert.equal(b.guardSize(b.F.a,'shield').size,T.SH.heater.size+1);
  b.F.a.struck=true;assert.equal(b.guardSize(b.F.a,'weapon').size,T.W.sword.size);assert.equal(b.guardSize(b.F.b,'weapon').size,T.W['great-hammer'].size);
});
await test('Dagger Prowess: a dagger parries as Medium',()=>{
  const g=(tr,w)=>{const b=make(H(tr,{weapon:w,shield:null}),P.LADDER[0]);return b.guardSize(b.F.a,'weapon').size;};
  assert.equal(g([],'dagger'),1);assert.equal(g(['Dagger Prowess'],'dagger'),2);assert.equal(g(['Dagger Prowess'],'hatchet'),1);
});
await test('Batter Aside needs a Damage Modifier two steps up',()=>{
  const g=(str,tr)=>{const b=make(H(tr,{str,siz:13}),{...P.LADDER[1],str:11,siz:11});return b.blowSize({atk:'a',def:'b',tool:'weapon'}).size;};   // 22: +0
  assert.equal(g(14,['Batter Aside']),2,'+1d2 is one step');assert.equal(g(19,['Batter Aside']),3,'+1d4 is two');assert.equal(g(19,[]),2);
});
await test('parry sizes a trait changed are the ones the damage used, and the reason says so',async()=>{
  let k=0;for(let i=0;i<80;i++)for(const e of (await play(H(['Defensive Minded'],{shield:null,side:null}),P.LADDER[3],i,(b,id,q)=>id==='a'&&q.k==='turn'&&q.opts.some(o=>o.id==='hold')?'hold':undefined)).log)
    if(e.t==='ledger'&&e.def==='a'&&e.by==='parry'&&/Defensive Minded/.test(e.why)){k++;assert.equal(e.blocked,CR.parryReduction(e.damage,e.sizes[0],e.sizes[1]).blocked);}
  assert(k>5,'seen '+k);
});
await test('Shield Splitter: a better-of-two blow that can break the shield for good',async()=>{
  let hit=0,split=0;for(let i=0;i<150;i++)await play(H(['Shield Splitter'],{weapon:'great-axe',shield:null,str:18,siz:18}),P.LADDER[6],i,(b,id,q)=>id==='a'&&q.k==='effect'&&q.list.includes('damageWeapon')?'damageWeapon':undefined,
    (b,e)=>{if(e.t==='effect'&&/HOPLITE shield/i.test(e.say)){hit++;if(/it splits/.test(e.say)){split++;assert(!b.sh(b.F.b));assert.equal(b.F.b.ward.length,0);assert(!b.canUseShield(b.F.b));}else assert(b.sh(b.F.b));}});
  assert(hit>20&&split>3,hit+' '+split);
});
await test('Lunge and Flurry: the second blow comes straight after, and costs an action',async()=>{
  for(const [tr,x,name] of [[['Lunge'],{weapon:'rapier',shield:null},'Lunge'],[['Flurry'],{},'Flurry']]){
    let k=0,ap=null;for(let i=0;i<120;i++)await play(H(tr,{...x,int:18,dex:19}),P.LADDER[1],i,(b,id,q)=>{if(id!=='a')return;if(q.k==='effect'&&q.list.includes('flurry'))return 'flurry';if(q.k==='react'&&q.opts.some(o=>o.id==='shield'))return 'shield';if(q.k==='riposte'){assert(b.F.a.ap>0);return 'yes';}},
      (b,e)=>{if(e.t==='blow')ap=b.F.a.ap;if(e.t==='declare'&&e.again){assert.equal(e.again,name);assert.equal(e.id,'a');assert.equal(b.F.a.ap,ap-1);k++;}});
    assert(k>15,name+' '+k);
  }
});
await test('Cautious Fighter gets away without a roll',async()=>{
  let k=0;for(let i=0;i<30;i++){let asked=false;await play(H(['Cautious Fighter']),P.LADDER[2],i,(b,id,q)=>{if(q.k==='range'&&q.to==='apart'&&q.foe==='a')asked=true;if(id==='a'&&q.k==='turn'&&b.S.round===1&&q.opts.some(o=>o.id==='apart'))return 'apart';},(b,e)=>{if(e.t==='say'&&/^Cautious/.test(e.say))k++;});assert(!asked);}
  assert(k>=30);
});
await test('Hooker pins on a plain success; Mancatcher, Intimidating Scream and Blind Fighting change the right grade',()=>{
  const p={atk:'a',def:'b',owner:'a',tool:'weapon',reaction:'none',ar:{grade:2},dr:null,chosen:[],maximize:0,left:1};
  for(const [tr,want] of [[['Hooker'],true],[[],false]]){const b=make(H(tr),P.LADDER[1]);assert.equal(b.effectList(p).includes('pinWeapon'),want);}
  const c=make(H(['Intimidating Scream']),P.LADDER[1]);assert.equal(c.willOf(c.F.b).steps,1);assert.equal(c.willOf(c.F.a).steps,0);
  const d=make(H(['Mancatcher']),P.LADDER[1]);d.F.b.pinned='weapon';const plain=d.plain(d.F.b,'brawn').pct;assert(d.turnOptions(d.F.b).find(o=>o.id==='unpin').pct<plain);
  for(const [tr,steps] of [[['Blind Fighting'],0],[['Blind Fighting (Weird of Hali)'],0],[[],3]]){const b=make(H(tr),P.LADDER[1]);b.F.a.blinded=2;assert.equal(b.styleOf(b.F.a,'weapon').steps,steps);assert.equal(b.evadeOf(b.F.a).steps,steps);}
});
await test('Solid Stance: Bash and Knockback need far more; Batter Down gives more',async()=>{
  const p={atk:'b',def:'a',owner:'b',tool:'weapon',reaction:'none',ar:{grade:2},dr:null,chosen:[],maximize:0,left:1};
  for(const [tr,want] of [[['Solid Stance'],false],[[],true]]){const b=make(H(tr),{...P.LADDER[3],siz:12});assert.equal(b.effectList(p).includes('bash'),want,'SIZ 13 counts as 26, over twice a SIZ 12 attacker');}
  const total=async(ta,tb)=>{let m=0;for(let i=0;i<200;i++)for(const e of (await play(H(ta,{weapon:'great-axe',shield:null,str:18,siz:18}),{...P.LADDER[0],siz:9,traits:tb},i,(b,id,q)=>id==='a'&&q.k==='effect'&&q.list.includes('press')?'press':undefined)).log)if(e.t==='blow'&&e.atk==='a')m+=e.shoved||0;return m;};
  const base=await total([],[]);assert(await total(['Batter Down'],[])>base);assert(await total([],['Solid Stance'])<base);
});
await test('Claymore: a longsword alone is bigger and hits harder; with a shield it is the ordinary one',()=>{
  const a=make(H(['Claymore'],{weapon:'longsword',shield:null}),P.LADDER[0]),b=make(H(['Claymore'],{weapon:'longsword'}),P.LADDER[0]);
  assert.equal(a.W(a.F.a).size,3);assert.equal(a.W(a.F.a).bonus,1);assert.equal(b.W(b.F.a).size,2);a.F.a.disabled.push('Left Arm');assert.equal(a.W(a.F.a).size,2,'one good arm');
});
await test('Street Fighter: harder to get away from, in close',()=>{
  const b=make(H(['Street Fighter'],{weapon:'dagger',shield:null}),P.LADDER[5]),f=b.F.b;b.S.range='short';assert.equal(b.turnOptions(f).find(o=>o.id==='open').steps,1);b.S.range='long';assert.equal(b.turnOptions(f).find(o=>o.id==='apart').steps,0);
});
await test('off hand: one Size smaller, or both Small (Core p.88); never with a two-handed weapon',()=>{
  const ok=(a,b)=>E.offHandFits(T,a,b);
  assert(ok('sword','dagger'));assert(ok('rapier','main-gauche'));assert(ok('dagger','knife'));assert(ok('dagger','dagger'));
  assert(!ok('sword','mace'));assert(!ok('sword','sword'));assert(!ok('dagger','sword'));assert(!ok('great-axe','dagger'));assert(!ok('sword','great-axe'));
  assert.equal(make(H([],{shield:null,off:'mace'}),P.LADDER[0]).F.a.off,undefined,'refused');assert.equal(make(H([],{off:'dagger'}),P.LADDER[0]).F.a.shield,'heater','a shield comes first');
});
const TWIN=(tr,x)=>H(tr,{weapon:'sword',shield:null,side:null,off:'dagger',...x});
await test('off hand: it attacks and parries with its own damage and Size, wards nothing, and needs a good left arm',async()=>{
  const b=make(TWIN([]),P.LADDER[1]),f=b.F.a;assert.equal(b.guardSize(f,'shield').size,1);assert.equal(b.guardSize(f,'weapon').size,2);assert.equal(b.sh(f).cover,0);
  let o=b.turnOptions(f);assert(o.some(x=>x.id==='shield'&&/dagger/.test(x.label)));assert(!o.some(x=>x.id==='ward'));f.disarmed=true;o=b.turnOptions(f);assert(!o.some(x=>x.id==='attack'));assert(o.some(x=>x.id==='shield'),'still armed after losing the sword');
  f.disabled.push('Left Arm');assert(!b.turnOptions(f).some(x=>x.id==='shield'));
  let k=0,hand='';for(let i=0;i<60;i++)for(const e of (await play(TWIN([]),P.LADDER[1],i,(b,id,q)=>id==='a'&&q.k==='turn'&&q.opts.some(x=>x.id==='shield')?'shield':undefined)).log){if(e.t==='declare')hand=e.tool;if(e.t==='ledger'&&e.atk==='a'&&!e.cramped&&hand==='shield'){k++;assert.equal(e.weapon,'Dagger');assert.equal(e.dice.sides,4);}}
  assert(k>20);
});
await test('off hand: out of reach at a spear’s length, in play once inside',()=>{
  const b=make(TWIN([]),P.LADDER[5]);b.S.range='long';assert(!b.turnOptions(b.F.a).some(x=>x.id==='shield'));b.S.range='short';assert(b.turnOptions(b.F.a).some(x=>x.id==='shield'));
});
await test('Do or Die and Create Opening: the other hand follows, for an action, and never the same hand twice',async()=>{
  for(const tr of ['Do or Die','Create Opening']){let k=0,tool=null,ap=null;for(let i=0;i<120;i++)await play(TWIN([tr],{int:18,dex:19}),P.LADDER[1],i,(b,id,q)=>id==='a'&&q.k==='effect'&&q.list.includes('flurry')?'flurry':undefined,
    (b,e)=>{if(e.t==='blow'&&e.atk==='a')ap=b.F.a.ap;if(e.t==='declare'&&e.id==='a'){if(e.again){k++;assert.notEqual(e.tool,tool);assert.equal(b.F.a.ap,ap-1);}tool=e.tool;}});assert(k>15,tr+' '+k);}
  for(let i=0;i<30;i++)await play(TWIN([]),P.LADDER[1],i,(b,id,q)=>{if(id==='a'&&q.k==='effect')assert(!q.list.includes('flurry'),'not without the trait');});
});
await test('Cross Parry: one grade harder, one Size over the larger weapon, and only with both hands good',async()=>{
  const b=make(TWIN(['Cross Parry']),P.LADDER[3]),f=b.F.a;assert.equal(b.guardSize(f,'cross').size,3);assert.equal(b.styleOf(f,'cross').steps,1);
  let k=0;for(let i=0;i<80;i++)for(const e of (await play(TWIN(['Cross Parry']),P.LADDER[3],i,(b,id,q)=>id==='a'&&q.k==='react'&&q.opts.some(o=>o.id==='cross')?'cross':undefined)).log)if(e.t==='ledger'&&e.def==='a'&&/crossed/.test(e.why||'')&&!/Enhance/.test(e.why)){k++;assert.equal(e.sizes[1],3);assert.equal(e.blocked,CR.parryReduction(e.damage,e.sizes[0],3).blocked);}
  assert(k>5,'seen '+k);
});
await test('Shield Splitter does not treat a dagger as a shield',()=>{
  const b=make(H(['Shield Splitter'],{weapon:'great-axe',shield:null}),{...P.LADDER[7],off:'dagger'});assert.equal(b.F.b.off,'dagger');assert.equal(b.real(b.F.b),null);
});
await test('1,500 bouts with every trait, on both sides: all end, nothing goes negative, every blow is drawn once',async()=>{
  const kits=[{},{weapon:'rapier',shield:null},{weapon:'great-axe',shield:null},{weapon:'longsword',shield:null,side:'dagger'},{weapon:'dagger',shield:'buckler',side:'hatchet'},{weapon:'rapier',shield:null,off:'main-gauche'},{weapon:'sword',shield:null,off:'net',side:'dagger'},{weapon:'dagger',shield:null,off:'hatchet'}],all=Object.keys(E.TRAITS);let long=0;
  for(let i=0;i<1500;i++){const r=E.rngFrom(i),foe=i%2?P.LADDER[i%10]:P.stranger(1+i%16,r);
    const {log,over}=await play(H(all,{...kits[i%8],luck:3}),i%3?foe:{...foe,traits:all,...(i%2?{}:{shield:null,off:'dagger'})},i,(b,id,q)=>q.k==='effect'&&i%4===1?q.list[(i*31+q.p.chosen.length*7+b.S.exchange*13)%q.list.length]:undefined,(b,e)=>{for(const f of [b.F.a,b.F.b])assert(f.ap>=0&&f.fatigue<=9,'seed '+i);});
    assert.equal(log.filter(e=>e.t==='end').length,1);assert.equal(log.filter(e=>e.t==='declare').length,log.filter(e=>e.t==='blow').length,'seed '+i);if(over.how==='time')long++;}
  assert(long<25,long+' ran out of time');
});
await test('the same seed and choices give the same bout, traits and all',async()=>{const go=()=>play(H(Object.keys(E.TRAITS)),P.LADDER[6],77);assert.deepEqual((await go()).log,(await go()).log);});
console.log(n+' tests passed');
})().catch(e=>{console.error(e);process.exit(1);});
