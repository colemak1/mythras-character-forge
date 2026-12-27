// Combat Style Traits in Play Mode (Core p.89), the short signed-in Home
// banner, and a guard against merge conflict markers reaching the site.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),store=new Map();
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
run('render=()=>{};');
let passed=0;const test=(name,fn)=>{fn();passed++;console.log('PASS '+name);};
const setup=()=>run('S=freshState();S.chars={STR:13,CON:12,SIZ:13,DEX:14,INT:13,POW:11,CHA:10};S.gearWeapons=["Dagger","Short bow"];APPVIEW="play";VIEW_ONLY=false;PM_EFFECT_ROLL_REF=null;');


const withTraits=(traits,weapons)=>{setup();run('S.cultStyleOn=true;S.cultStyleName="Guard";S.gearWeapons='+JSON.stringify(weapons)+';S.styleDefs={"style:cult":{weapons:'+JSON.stringify(weapons)+',traits:'+JSON.stringify(traits)+'}};');
 assert.ok(run('stylesList().some(s=>s.key==="style:cult")'),'the fixture has a style');};
const attack=(weapon,effects)=>run('S.rollLog=[{label:"x",pct:60,roll:20,tier:"Success",combat:true,combatKind:"style",combatRole:"attack",weapon:'+JSON.stringify(weapon)+',styleKey:"style:cult",oppTier:"Fumble",effectsPicked:'+JSON.stringify(effects||[])+'}];PM_EFFECT_ROLL_REF=S.rollLog[0];');
const flurry='canPickEffectForRoll(SPECIAL_EFFECTS.find(e=>e[0]==="Flurry"),S.rollLog[0])';

test('Do or Die opens Flurry only for a dual-weapon attack',()=>{
 withTraits(['Do or Die'],['Dagger','Shortsword']);attack('Dagger');assert.equal(run(flurry),true);
 withTraits(['Do or Die'],['Dagger']);attack('Dagger');assert.equal(run(flurry),false,'one weapon');
 withTraits([],['Dagger','Shortsword']);attack('Dagger');assert.equal(run(flurry),false,'no trait');
 withTraits(['Do or Die'],['Dagger','Shortsword','Great axe']);attack('Great axe');assert.equal(run(flurry),false,'two-handed');
});
test('Shield Splitter rolls the weapon twice and keeps the best, only at a shield',()=>{
 withTraits(['Shield Splitter'],['Battleaxe','Dagger']);attack('Battleaxe',['Damage Weapon']);
 assert.equal(run('pmRollDamageFor(S.rollLog[0]).impaleRoll'),null,'not aimed at a shield');
 run('APP.playSetAtShield(0,true)');
 run('var seq=[0,0.99,0,0,0],k=0;var dmgT=pmRollDamageFor(S.rollLog[0],()=>seq[k++]||0)');
 assert.deepEqual(JSON.parse(run('JSON.stringify([dmgT.weaponRoll,dmgT.impaleRoll,dmgT.impaleUse,dmgT.splitShield])')),[2,7,'second',true]);
 run('S.rollLog[0].damage=dmgT');assert.match(run('pmDamageLineHTML(S.rollLog[0],0)'),/Shield Splitter: /);
 attack('Dagger',['Damage Weapon']);run('APP.playSetAtShield(0,true)');assert.equal(run('splitsShield(S.rollLog[0])'),false,'clubs and axes only');
 attack('Battleaxe',[]);run('APP.playSetAtShield(0,true)');assert.equal(run('splitsShield(S.rollLog[0])'),false,'needs Damage Weapon');
});
test('Ranged Marksman moves a rolled location one step, and only one',()=>{
 withTraits(['Ranged Marksman'],['Short bow','Dagger']);attack('Short bow');
 run('S.rollLog[0].damage={loc:"Left Arm",d20:17}');
 run('APP.playShiftDamageLoc(0,"Head")');assert.equal(run('S.rollLog[0].damage.loc'),'Left Arm','not adjoining');
 run('APP.playShiftDamageLoc(0,"Chest")');assert.equal(run('S.rollLog[0].damage.loc'),'Chest');
 run('APP.playShiftDamageLoc(0,"Head")');assert.equal(run('S.rollLog[0].damage.loc'),'Chest','still one step from the roll');
 run('APP.playShiftDamageLoc(0,"Left Arm")');assert.equal(run('S.rollLog[0].damage.loc'),'Left Arm','can go back');
 attack('Dagger');run('S.rollLog[0].damage={loc:"Chest",d20:11}');assert.equal(run('hitLocationShift(S.rollLog[0])'),null,'ranged only');
 withTraits([],['Short bow']);attack('Short bow');run('S.rollLog[0].damage={loc:"Chest",d20:11}');assert.equal(run('hitLocationShift(S.rollLog[0])'),null);
 assert.deepEqual(JSON.parse(run('JSON.stringify(PLAY_HP_LOCS.filter(l=>!ADJOINING_LOCATIONS[l]))')),[]);
});
test('traits from other books that do the same thing work the same way',()=>{
 withTraits(['Create Opening'],['Dagger','Shortsword']);attack('Dagger');assert.equal(run(flurry),true);
 withTraits(['Lunge'],['Rapier','Dagger']);attack('Rapier');assert.equal(run(flurry),true);attack('Dagger');assert.equal(run(flurry),false,'rapier only');
 withTraits(['Bison Tribe Combat Style'],['Battleaxe']);attack('Battleaxe',['Damage Weapon']);run('APP.playSetAtShield(0,true)');assert.equal(run('splitsShield(S.rollLog[0])'),true);
 withTraits(['Marksmanship'],['Short bow']);attack('Short bow');run('S.rollLog[0].damage={loc:"Chest",d20:11}');assert.equal(run('hitLocationShift(S.rollLog[0]).by'),'Marksmanship');
 const pin='canPickEffectForRoll(SPECIAL_EFFECTS.find(e=>e[0]==="Pin Weapon"),S.rollLog[0])';
 withTraits(['Hooker'],['Mace']);attack('Mace');assert.equal(run(pin),true);
 withTraits([],['Mace']);attack('Mace');assert.equal(run(pin),false,'needs a Critical without it');
});
test('traits show on the row they change, the rest once below',()=>{
 withTraits(['Defensive Minded','Daredevil','Unarmed Prowess','Blind Fighting'],['Shortsword','Short bow']);
 const h=run('pmWeaponCardsHTML()');
 assert.match(h,/Defensive Minded:<\/b> parries as Large/);assert.equal(h.split('Defensive Minded:</b>').length,2,'not on the bow');
 assert.match(h,/Daredevil:<\/b> you stay on your feet/);assert.doesNotMatch(h,/usually leaves you prone/);
 assert.match(h,/blocks and parries count as Medium/);
 assert.match(h,/Other Combat Style Traits[\s\S]*Blind Fighting/);
 withTraits([],['Shortsword']);assert.doesNotMatch(run('pmWeaponCardsHTML()'),/pmx-trait|pmx-othertraits/);
 assert.match(run('pmWeaponCardsHTML()'),/usually leaves you prone/);
});
test('Knockout Blow is noted when the target was surprised',()=>{
 withTraits(['Knockout Blow'],['Club']);attack('Club',['Stun Location']);
 assert.equal(run('traitRollNoteHTML(S.rollLog[0])'),'');run('S.rollLog[0].targetSurprised=true');
 assert.match(run('traitRollNoteHTML(S.rollLog[0])'),/minutes/);
});
test('Home: short banner once signed in, full banner for visitors',()=>{
 run('MOCK_AUTH=null;AUTH_USER=null');assert.doesNotMatch(run('homeHeroHTML()'),/st-bd-short/);
 run('MOCK_AUTH={id:"g",display_name:"G"}');assert.match(run('homeHeroHTML()'),/st-bd-short/);run('MOCK_AUTH=null');
});
test('no merge conflict markers in the site files',()=>{
 const bad=[],walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){
  if(e.name==='node_modules'||e.name.startsWith('.')&&e.name!=='.github')continue;
  const p=path.join(d,e.name);if(e.isDirectory())walk(p);
  else if(/\.(html|css|m?js|cjs|json|md|sql|ya?ml|py)$/.test(e.name)&&/^(<{7}|>{7}) /m.test(fs.readFileSync(p,'utf8')))bad.push(path.relative(root,p));}};
 walk(root);assert.deepEqual(bad,[]);
});
console.log(passed+' passed');
