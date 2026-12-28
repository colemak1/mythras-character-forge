// The last rules audit of the character creator and Play Mode (owner, 2026-12-27): one case per fix, with its Core page.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),store=new Map();
const shown=[];
const ctx={console,URL,URLSearchParams,Date,Map,Set,WeakMap,WeakSet,setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},
 localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
 document:{getElementById:()=>null,querySelector:()=>null,addEventListener(){},removeEventListener(){}},
 location:{hash:'#/',pathname:'/mythras-character-forge/',origin:'https://example.test'},
 supabase:{createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}}})},
 requestAnimationFrame(){},confirm:()=>true};
ctx.window=ctx;ctx.scrollTo=()=>{};ctx.addEventListener=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','wiki-data','wiki','sitota','render','router','play','app']){
 let src=fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');
 if(name==='app')src=src.replace(/boot\(\);\s*$/,'');
 vm.runInContext(src,ctx,{filename:name+'.js'});
}
const run=s=>vm.runInContext(s,ctx);
ctx.__shown=shown;run('pmDiceShow=r=>__shown.push(r.label+" "+r.roll+" "+r.tier);render=()=>pmDiceSync();');
run('render=()=>{};');
let passed=0;const test=(name,fn)=>{fn();passed++;console.log('PASS '+name);};
const setup=()=>run('S=freshState();S.chars={STR:13,CON:12,SIZ:13,DEX:14,INT:13,POW:11,CHA:10};S.gearWeapons=["Dagger","Short bow"];APPVIEW="play";VIEW_ONLY=false;PM_EFFECT_ROLL_REF=null;');

const same=(a,b,m)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);
test('changing creation method does not carry a skill-step override across',()=>{
 setup();run('S.creationMode="full";S.overrides={0:true,1:true,2:true,3:true};APP.setMode("quick")');same(run('S.overrides'),{0:true,1:true});
});
test('p.195: the starting rank notes name the professional magician',()=>{
 setup();let asked='';ctx.confirm=m=>{asked=m;return true;};run('APP.pickCult(CULT_ARCHETYPES[0].key);APP.cultField("rank","1")');ctx.confirm=()=>true;
 assert.match(asked,/p\.195/);assert.equal(run('S.cultMembership.rank'),1);
});
test('p.58: furs and hides are leather already, so Leather does not change their ENC',()=>{
 setup();const loc=run('ARMOR_LOCATIONS[0]'),fur=run('Object.keys(ARMOR_MAP).find(n=>/^Natural/.test(n))');assert(fur);
 run('S.armor=S.armor||{};APP.setArmor('+JSON.stringify(loc)+','+JSON.stringify(fur)+')');const plain=run('armorPackedEncAt(ARMOR_LOCATIONS[0])');assert(plain>0);
 run('APP.setArmorSubstance(ARMOR_LOCATIONS[0],"Leather")');assert.equal(run('armorPackedEncAt(ARMOR_LOCATIONS[0])'),plain);
});
test('p.27: the creation method card shows the Bonus points for this age',()=>{
 setup();for(const n of [150,200]){run('var keep=bonusPool;bonusPool=()=>'+n);assert.match(run('S.creationMode="full";modeCard()'),new RegExp('Bonus \\('+n+' pts'));run('bonusPool=keep');}
});
test('p.82: more than three starting Passions gets a note, not a block',()=>{
 setup();run('S.passions=[1,2,3].map(n=>({name:"p"+n,type:"org"}))');assert.doesNotMatch(run('stepPassions()'),/up to three Passions/);
 run('S.passions.push({name:"p4",type:"org"})');assert.match(run('stepPassions()'),/up to three Passions/);
});
test('p.79: Fatigue counts when no Combat Style covers the weapon',()=>{
 setup();const fresh=run('familiarityPct(null,"substantially").pct');assert.equal(fresh,27);
 run('S.play.fatigue="Wearied"');run('var g=situationalGrade("std:Unarmed")');
 same(run('familiarityPct(null,"substantially")'),{pct:run('gradePct(27,GRADE_MULT[g])'),grade:run('g'),floored:true});assert.notEqual(run('g'),'standard');
});
test('pp.92, 109: a slow weapon reloads one turn at a time, 1 AP each',()=>{
 setup();const n=run('WEAPONS.find(w=>w.group==="Ranged"&&w.load>1).name');ctx.__n=n;run('S.gearWeapons=[__n];');
 const row=run('pmActionList().ACTIONS.find(a=>a.nm==="Reload: "+__n)');assert.equal(row.ap,1);assert.equal(row.kind,'Proactive');assert.match(row.note,/One of the \d+ turns/);
});
test('p.99: Rapid Reload is for ranged weapons only',()=>{
 setup();const ok=n=>run('weaponAllowsEffect(SPECIAL_EFFECTS.find(e=>e[0]==="Rapid Reload"),weaponByName('+JSON.stringify(n)+'))');
 assert.equal(ok('Short bow'),true);assert.equal(ok('Dagger'),false);
});
test('p.105: attacking while surprised warns once, then the table decides',()=>{
 setup();run('S.play.surprised=true;S.play.apUsed=0;S.rollLog=[]');run('APP.rollWithWeapon("Unarmed","std:Unarmed","","attack")');
 assert.equal(run('S.rollLog.length'),0);assert.match(run('PM_MSG'),/surprised/);assert.equal(run('S.play.apUsed'),0);
 run('APP.rollWithWeapon("Unarmed","std:Unarmed","","attack")');assert.equal(run('S.rollLog.length'),1);assert.equal(run('S.play.apUsed'),1);
});
test('p.88: a fumble with a similar weapon marks the Combat Style; with a very different one it does not',()=>{
 setup();const real=run('Math.random');ctx.__r=real;run('Math.random=()=>0.9999');
 for(const [fam,want] of [['broadly',true],['substantially',false]]){run('S.xp.fumbled=[];S.play.apUsed=0;APP.rollWithWeapon("Dagger","std:Unarmed","'+fam+'","attack")');assert.equal(run('S.rollLog[0].tier'),'Fumble');assert.equal(run('S.xp.fumbled.includes("std:Unarmed")'),want,fam);}
 run('Math.random=__r');
});
test('a weapon carried in the inventory can be named on a roll',()=>{
 setup();run('S.gearWeapons=[];S.inventory=[{name:"Dagger",weapon:true,qty:1}];S.rollLog=[{combat:true,combatKind:"style",tier:"Success"}];APP.playSetRollWeapon(0,"Dagger")');
 assert.equal(run('S.rollLog[0].weapon'),'Dagger');
});
test('a very large body is not hampered by an impaling weapon (p.98 table, SIZ 61 and over)',()=>{
 assert.equal(run('CombatRules.impaleGrades(60,5)'),1);assert.equal(run('CombatRules.impaleGrades(61,5)'),0);
});
test('texts that said something the book does not',()=>{
 const fx=n=>run('SPECIAL_EFFECTS.find(e=>e[0]==='+JSON.stringify(n)+')[6]');
 assert.match(fx('Pin Weapon'),/in the other hand/);assert.match(fx('Circumvent Cover'),/guided ammunition/);assert.match(fx('Stun Location'),/p\.99/);
 assert.match(run('SPIRIT_EFFECTS.find(e=>e[0]==="Compel Bargain")[3]'),/Influence against the defender's Willpower/);
});
test('p.38: an unfamiliar weapon and Fatigue do not add up; the hardest one counts',()=>{
 setup();run('var keepPct=finalPct;finalPct=()=>90;');const f=n=>run('familiarityPct("std:Unarmed","'+n+'").grade');
 assert.equal(f('broadly'),'hard');assert.equal(f('reasonably'),'formidable');
 run('S.play.fatigue=FATIGUE_TABLE.find(r=>r.grade==="hard").name');
 assert.equal(run('situationalGrade("std:Unarmed")'),'hard');assert.equal(f('broadly'),'hard');assert.equal(f('reasonably'),'formidable');
 run('S.play.fatigue=FATIGUE_TABLE.find(r=>r.grade==="herculean").name');assert.equal(f('broadly'),'herculean');
 run('S.play.fatigue="Fresh";ACTIVE_GRADE="easy"');assert.equal(f('broadly'),'standard','an easier roll is one grade harder than easy');run('ACTIVE_GRADE="standard";finalPct=keepPct');
});
test("p.77: a load is scaled by the species' average SIZ over 13",()=>{
 setup();run('S.gearWeapons=["Dagger"];S.inventory=[{name:"Rope",enc:13,qty:1}];S.species=null');const human=run('gearEncTotal()');assert.equal(human,run('gearEncListed()'));assert(human>=13);
 for(const [k,siz] of [['human',13],['halfling',8],['dwarf',11],['halforc',16]]){run('S.species="'+k+'"');assert.equal(run('gearEncTotal()'),Math.round(human*siz/13*10)/10,k);}
 run('S.species=null');
});
console.log(passed+' audit tests passed');
