// The creator tidy-up the owner asked for on 2026-12-27: Concept, Culture, Background, Money & Gear, and skill tips.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),store=new Map(),els={};
const el=id=>els[id]||(els[id]={innerHTML:'',scrollWidth:0,clientWidth:0,querySelector:()=>null});
const ctx={console,URL,URLSearchParams,Date,Map,Set,WeakMap,WeakSet,setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},
 localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
 document:{getElementById:()=>null,querySelector:q=>q==='#rail'?el(q):null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}},
 location:{hash:'#/',search:'',pathname:'/',origin:'https://example.test'},requestAnimationFrame(){},confirm:()=>true};
ctx.window=ctx;ctx.scrollTo=()=>{};ctx.addEventListener=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','wiki-data','wiki','sitota','render','router','play','app','practice','combat-style','skill-tip','gear']){
 let src=fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');if(name==='app')src=src.replace(/boot\(\);\s*$/,'');
 vm.runInContext(src,ctx,{filename:name+'.js'});
}
const run=s=>vm.runInContext(s,ctx),json=s=>JSON.parse(run('JSON.stringify('+s+')'));run('render=()=>{};');
let passed=0;const test=(n,fn)=>{fn();passed++;console.log('PASS '+n);};
const setup=(x='')=>run('S=freshState();S.chars={STR:14,CON:13,SIZ:13,DEX:13,INT:12,POW:11,CHA:10};S.culture="Barbarian";VIEW_ONLY=false;normalizeState();'+x);

const step=n=>run('stepFns()[currentSteps().indexOf('+JSON.stringify(n)+')]()');
test('Concept: no life events, pasted creature or height and weight for a new character',()=>{
 setup();const h=step('Concept');assert.doesNotMatch(h,/life events|background event|Play a creature|height|weight|Body frame/i);
 for(const t of ['Character name','Species','Homeland','Exact age','Creation method','Heroic characters'])assert(h.includes(t),t);
 assert.equal(json('creationReview().filter(r=>/Background events/.test(r.text)).length'),0,'Finish does not ask for them');
});
test('recorded events, family notes and cults an older character has stay reachable',()=>{
 setup('S.age.coreEvents=[{roll:81,summary:"A fire"}]');assert.match(step('Concept'),/Recorded background events/);assert.match(step('Concept'),/A fire/);
 setup();assert.doesNotMatch(step('Background'),/Family, friends|Cult, order/);
 run('S.community.siblings="Two sisters"');assert.match(step('Background'),/Family, friends/);
 setup('S.community.resources="Boat";S.money.kit={className:"Gentry",transport:"Boat"}');assert.doesNotMatch(step('Background'),/Family, friends/,'transport from the gear page is not family notes');
 setup('S.cultMembership.archetype="sea"');assert.match(step('Background'),/Cult, order/);
});
test('a species marked playable is picked like Human, and nothing else is offered',()=>{
 const own=['human','dwarf','whisp','fellkin','fallenelf'];setup();assert.deepEqual(json('speciesChoices().map(s=>s.key)'),own);
 let said='';ctx.alert=m=>{said=m;};run('APP.pickSpecies("elf")');assert.equal(run('S.species'),null);assert.match(said,/can't be chosen/);
 run('SPECIES_MAP.elf.playable=true');assert.deepEqual(json('speciesChoices().map(s=>s.key)'),[...own,'elf']);
 ctx.confirm=()=>false;run('APP.pickSpecies("elf")');assert.equal(run('S.species'),null,'saying no changes nothing');ctx.confirm=()=>true;
 run('APP.pickSpecies("elf")');assert.equal(run('S.species'),'elf');assert.equal(run('S.chars.STR'),null);assert.match(step('Concept'),/Sharp Vision/);assert.match(step('Concept'),/<option value="elf" selected>/);
 run('APP.pickSpecies("human");delete SPECIES_MAP.elf.playable');assert.equal(run('S.species'),'human');
});
test('Culture has no cultural passions; Background is passions, with the ideas a tap away',()=>{
 setup();assert.doesNotMatch(step('Culture'),/Cultural passions/i);
 assert.match(step('Background'),/<h3>Passions<\/h3>/);run('APP.pasFromCulture()');assert.equal(run('S.passions.length'),3);assert.match(step('Background'),/Loyalty to Clan Chieftain/);
});
test('every skill in the creator and Play Mode carries its description',()=>{
 for(const n of json('STD.map(s=>s[0]).concat(Object.keys(PROF))')){const t=json('skillTipText('+JSON.stringify(n)+')');assert(t&&t.text.length>20,n);assert(run('skillName('+JSON.stringify(n)+')').includes('data-skill="'),n);}
 assert.match(run('skillName("Combat Style","Fyrdman")'),/data-skill="Combat Style">Fyrdman</);assert.equal(run('skillName("<b>")'),'&lt;b&gt;','an unknown name is only text');
 setup('S.career="Warrior"');for(const s of ['Culture','Career','Bonus Skills'])assert(step(s).split('data-skill="').length>6,s);
});
test('Money & Gear: one tab shows at a time, and the bar always says what is left',()=>{
 setup('S.money.dice=[1,2,3,4];S.money.mod=1;S.gearWeapons=["Broadsword"]');
 for(const t of ['money','weapons','armour','items']){run('gearTab("'+t+'")');const h=step('Money & Gear');assert.equal(h.match(/role="tabpanel"/g).length,4);assert.equal(h.match(/role="tabpanel"[^>]* hidden>/g).length,3);
  assert.match(h,new RegExp('id="gearpanel-'+t+'" aria-labelledby="geartab-'+t+'">'));assert.match(h,/Silver left<\/span><b>325 sp <small>of 500 sp/);}
 run('S.gearWeapons=["Broadsword","Greatsword","Ball & chain"]');assert.match(step('Money & Gear'),/Over budget by/);run('gearTab("money")');
});
test('a whole suit goes on in one go, and arms or legs can still differ',()=>{
 setup();const mail=run('ARMOR_MATERIALS.find(m=>m.ap===6).name');ctx.__m=mail;run('APP.armorSuit(__m)');assert(json('ARMOR_LOCATIONS.map(armorApAt)').every(a=>a===6));
 let h=run('armourPanelHTML()');assert.match(h,/id="arm-Each-Arm"/);assert.doesNotMatch(h,/id="arm-Right-Arm"/);
 run('APP.setArmor("Left Arm","None")');h=run('armourPanelHTML()');assert.match(h,/id="arm-Right-Arm"/);assert.match(h,/id="arm-Left-Arm"/,'different arms are never hidden behind one row');
});
test("the dwarf is Core's (pp.239-241), and the owner's species hold together",()=>{
 const sp=json('SPECIES_MAP.dwarf');assert.deepEqual(sp.dice,{STR:'2d6+9',CON:'2d6+9',SIZ:'1d3+9',DEX:'3d6',INT:'2d6+6',POW:'3d6',CHA:'3d6'});assert.equal(sp.move,4);assert.deepEqual(sp.traits.map(t=>t[0]),['Earth Sense','Night Sight']);
 for(const [k,pool,lo,hi] of [['dwarf',88,1.4,1.5],['whisp',73,.78,1.02],['fellkin',90,1.85,2.27],['fallenelf',81,1.55,2.05]]){
  assert.equal(json('SPECIES_MAP.'+k+'.pbPool'),pool,k+': Core p.218 pool');
  for(const end of [0,1]){setup();run('S.species="'+k+'";CHARS.forEach(c=>{S.chars[c]=SPECIES_MAP.'+k+'.bounds[c]['+end+'];})');const m=run('heightWeight().m');assert(m>=lo&&m<=hi,k+' '+m);assert(json('hpLocs(S.chars.CON,S.chars.SIZ)').length===7||Object.keys(json('hpLocs(S.chars.CON,S.chars.SIZ)')).length>=5,k);assert(!/NaN|undefined/.test(JSON.stringify(json('hpLocs(S.chars.CON,S.chars.SIZ)')))&&!/undefined|NaN/.test(String(run('dmCalc(S.chars.STR,S.chars.SIZ)'))),k);}
  setup();run('APP.pickSpecies("'+k+'")');assert.equal(run('S.species'),k);assert.equal(run('moveBase()'),json('SPECIES_MAP.'+k+'.move'));
  for(const t of json('SPECIES_MAP.'+k+'.traits'))assert(step('Concept').includes(t[0]),k+' shows '+t[0]);
 }
 assert.doesNotMatch(JSON.stringify(json('SPECIES_MAP.fellkin')),/claw|passion/i,'the owner cut both');
});
console.log(passed+' passed');
