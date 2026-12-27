// Creator clean-up, 2026-12-26: fewer steps, ticks, careers by culture, the
// Warrior's cultural style, starting equipment (Core p.35), the weapon shop
// and no notes to developers.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),store=new Map(),els={};
const el=id=>els[id]||(els[id]={innerHTML:'',scrollWidth:0,clientWidth:0,querySelector:()=>null});
const ctx={console,URL,URLSearchParams,Date,Map,Set,WeakMap,WeakSet,setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},
 localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
 document:{getElementById:()=>null,querySelector:q=>q==='#rail'?el(q):null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}},
 location:{hash:'#/',search:'',pathname:'/',origin:'https://example.test'},requestAnimationFrame(){},confirm:()=>true};
ctx.window=ctx;ctx.scrollTo=()=>{};ctx.addEventListener=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','wiki-data','wiki','sitota','render','router','play','app','practice','combat-style','gear']){
 let src=fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');if(name==='app')src=src.replace(/boot\(\);\s*$/,'');
 vm.runInContext(src,ctx,{filename:name+'.js'});
}
const run=s=>vm.runInContext(s,ctx),json=s=>JSON.parse(run('JSON.stringify('+s+')'));run('render=()=>{};');
let passed=0;const test=(n,fn)=>{fn();passed++;console.log('PASS '+n);};
const setup=(x='')=>run('S=freshState();S.chars={STR:14,CON:13,SIZ:13,DEX:13,INT:12,POW:11,CHA:10};S.culture="Barbarian";VIEW_ONLY=false;normalizeState();'+x);

test('eight steps without magic; a Magic step appears once the character has any',()=>{
 setup();assert.deepEqual(json('currentSteps()'),['Concept','Characteristics','Culture','Career','Bonus Skills','Background','Money & Gear','Finish']);
 run('S.hobby="Folk Magic";S.hobbySpec=""');assert.deepEqual(json('currentSteps()').slice(5),['Background','Magic','Money & Gear','Finish']);
 setup('S.magic.known=[{tradition:"theism",name:"Heal"}]');assert(json('currentSteps()').includes('Magic'),'saved magic is never hidden');
 setup('S.creationMode="quick"');assert.deepEqual(json('currentSteps()'),['Concept','Characteristics','Quick Skills','Background','Money & Gear','Finish']);
});
test('Characteristics also checks what the Attributes step checked, and shows it',()=>{
 setup('S.charMode="manual";S.fixedAP=5');assert.match(run('validate(1).msg'),/Fixed Action Points/);
 setup('S.charMode="manual";S.archetype="pulp"');assert.match(run('validate(1).msg'),/Advantage/);
 setup();const h=run('stepCharacteristics()');for(const t of ['ACTION POINTS','Hit Points per Location','name="fap"'])assert.match(h,new RegExp(t,'i'));
 run('S.chars.STR=null');assert.doesNotThrow(()=>run('stepCharacteristics()'));
});
test('finished steps are ticked, and stay ticked when you go back',()=>{
 setup('S.charMode="manual";S.step=2;renderRail()');const rail=()=>els['#rail'].innerHTML;
 assert.match(rail(),/railstep done" aria-label="Step 2 of 8: Characteristics, done"/);
 run('S.step=0;renderRail()');assert.match(rail(),/railstep done" aria-label="Step 2/);assert.doesNotMatch(rail(),/done" aria-label="Step 6/,'an optional step not reached yet is not ticked');
 const css=fs.readFileSync(path.join(root,'sitota-theme.css'),'utf8');assert.doesNotMatch(css,/railstep\.done[^}]*content:none/);
});
test('careers: the book\'s examples for the culture come first, and none is lost',()=>{
 const all=json('Object.keys(CAREERS)').sort();
 for(const [c,n] of [['Civilised',24],['Barbarian',19],['Nomadic',15],['Primitive',11]]){
  const list=json('CULTURE_CAREERS["'+c+'"]');assert.equal(list.length,n,c);assert(list.every(x=>all.includes(x)),c);
  setup('S.culture="'+c+'"');const h=run('stepCareer()');for(const x of all)assert.equal(h.split("pickCareer('"+x+"')").length,2,c+' '+x);
 }
 setup();const h=run('stepCareer()');assert(h.indexOf("'Warrior'")<h.indexOf('Ask your GM'));assert(h.indexOf("'Courtier'")>h.indexOf('Ask your GM'));
});
test('a Warrior\'s Cultural Style slot uses the style from their culture',()=>{
 setup('S.cultStyleOn=true;S.cultStyleName="Fyrdman";APP.pickCareer("Warrior")');
 assert.deepEqual(json('S.carStyles.map(s=>s.mode)'),['link','new']);assert(json('careerKeys()').includes('style:cult'));
 assert.equal(run('stylesList().filter(s=>s.key==="style:cult").length'),1);
 setup('APP.pickCareer("Warrior")');assert.deepEqual(json('S.carStyles.map(s=>s.mode)'),['new','new'],'no cultural style to use');
 setup('S.cultStyleOn=true;APP.pickCareer("Hunter")');assert.equal(run('S.carStyles[0].mode'),'new','"Specific Hunting or Cultural Style" stays the player\'s choice');
});
test('repeating a weapon across two styles is pointed out',()=>{
 setup('S.cultStyleOn=true;S.cultStyleName="Fyrdman";S.career="Warrior";S.carStyles=[{mode:"new",name:"Guard"}];S.styleDefs={"style:cult":{weapons:["Shortspear","Club"],traits:[]},"style:k0":{weapons:["Shortspear"],traits:[]}};');
 assert.match(run('csAdvice("style:k0").map(a=>a.text).join("|")'),/Shortspear is also in Fyrdman/);
 run('S.styleDefs["style:k0"].weapons=["Mace"]');assert.doesNotMatch(run('csAdvice("style:k0").map(a=>a.text).join("|")'),/also in/);
});
test('starting equipment stays within the book\'s dice for every class',()=>{
 const want={Outcast:[1,1,1,1,0,3,1,3],Slave:[1,2,0,0,0,0,0,0],Freeman:[2,2,1,2,1,3,1,6],Gentry:[2,7,2,4,3,4,7,7],Aristocracy:[4,9,4,6,4,5,7,7],Ruling:[7,12,7,9,5,6,7,7]};
 for(const [c,w] of Object.entries(want)){const seen={sets:new Set(),weapons:new Set(),ap:new Set(),locs:new Set()};
  for(let i=0;i<400;i++){setup('S.money.socialClass="'+c+'";APP.kitRoll()');const k=json('kitNow()');assert(k,c);for(const f in seen)seen[f].add(k[f]);}
  assert.deepEqual(['sets','weapons','ap','locs'].flatMap(f=>[Math.min(...seen[f]),Math.max(...seen[f])]),w,c);}
});
const kit=(cls,x,after='')=>setup('S.money.socialClass="'+cls+'";S.money.kit=Object.assign({className:"'+cls+'",free:[],transport:""},'+JSON.stringify(x)+');'+after);
test('kit weapons and armour are free up to the limit; the rest is paid for',()=>{
 kit('Gentry',{sets:3,weapons:2,ap:3,locs:7});run('APP.shopPick("Broadsword");APP.shopPick("Heater");APP.shopPick("Mace")');
 assert.deepEqual(json('kitFreeWeapons()'),['Broadsword','Heater']);assert.equal(run('gearCostTotal()'),100);
 run('APP.kitWeapon("Heater",false);APP.kitWeapon("Mace",true)');assert.equal(run('gearCostTotal()'),150);
 run('APP.kitWeapon("Heater",true)');assert.equal(json('kitFreeWeapons()').length,2,'never past the limit');
 run('APP.kitWear()');assert.equal(run('armorApAt("Head")'),3);assert.equal(run('gearCostTotal()'),150,'armour from the kit is free');
 run('S.armor.Chest="Half Plate (hoplite plate)"');assert.equal(run('gearCostTotal()'),650,'better armour is bought in full');
 run('APP.shopPick("Broadsword")');assert.deepEqual(json('kitFreeWeapons()'),['Mace'],'a weapon you drop frees its place');
});
test('a Freeman\'s kit takes simple weapons by itself, others only if ticked',()=>{
 kit('Freeman',{sets:2,weapons:2,ap:2,locs:2});run('APP.shopPick("Greatsword");APP.shopPick("Club")');assert.deepEqual(json('kitFreeWeapons()'),['Club']);
 run('APP.kitWeapon("Greatsword",true)');assert.equal(json('kitFreeWeapons()').length,2);
 run('APP.kitWear()');assert.equal(json('ARMOR_LOCATIONS.filter(l=>armorApAt(l)>0)').length,2);
});
test('changing class, a tampered kit or no kit gives nothing free; old characters cost the same',()=>{
 kit('Gentry',{sets:3,weapons:4,ap:3,locs:7},'S.gearWeapons=["Broadsword"];S.money.kit.free=["Broadsword"];');assert.equal(run('gearCostTotal()'),0);
 run('S.money.socialClass="Freeman"');assert.equal(run('gearCostTotal()'),175);
 kit('Gentry',{sets:3,weapons:99,ap:3,locs:7},'S.gearWeapons=["Broadsword"];S.money.kit.free=["Broadsword"];');assert.equal(run('kitNow()'),null);assert.equal(run('gearCostTotal()'),175);
 setup('S.gearWeapons=["Broadsword"]');assert.equal(run('gearCostTotal()'),175);
});
test('transport never overwrites the player\'s own notes; clothes are added once',()=>{
 kit('Gentry',{sets:3,weapons:2,ap:3,locs:7});run('APP.kitTransport("Boat")');assert.equal(run('S.community.resources'),'Boat');run('APP.kitTransport("Wagon")');assert.equal(run('S.community.resources'),'Wagon');
 run('S.community.resources="My uncle\'s farm";APP.kitTransport("Boat")');assert.equal(run('S.community.resources'),"My uncle's farm");
 run('APP.kitClothes();APP.kitClothes()');assert.equal(run('S.inventory.length'),2);assert.equal(run('inventoryCostTotal()'),0);
});
test('the shop lists every weapon with its price; someone else\'s sheet can\'t be changed',()=>{
 setup();const h=run('gearWeaponsCardHTML()');for(const w of json('WEAPONS.map(w=>[esc(w.name),w.cost])')){assert(h.includes('aria-label="'+w[0]+'"'),w[0]);assert(h.includes('>'+w[1]+' sp<'),w[0]);}
 run('VIEW_ONLY=true;APP.shopPick("Mace");S.money.socialClass="Gentry";APP.kitRoll()');assert.deepEqual(json('S.gearWeapons'),[]);assert.equal(run('S.money.kit'),undefined);run('VIEW_ONLY=false');
});
test('no notes to developers on the creator screens or the old Pits',()=>{
 setup('S.career="Warrior"');const all=run('currentSteps().map((n,i)=>stepFns()[i]()).join("")');
 assert.doesNotMatch(all,/Core-first|existing saves|legacy|this project|NOT that official|verified core tables/i);
 assert.doesNotMatch(fs.readFileSync(path.join(root,'experiments/practice-combat.html'),'utf8'),/Rules prototype v/);
});
console.log(passed+' passed');
