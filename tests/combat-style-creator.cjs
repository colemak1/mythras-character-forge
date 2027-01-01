// The Combat Style creator (js/combat-style.js): ready-made styles, advice,
// preview numbers, undo, saved data and the hand-off to The Pits.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),store=new Map(),session=new Map(),opened=[];
const storage=m=>({getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)});
const ctx={console,URL,URLSearchParams,Date,Map,Set,WeakMap,WeakSet,setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},
 localStorage:storage(store),sessionStorage:storage(session),
 document:{getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}},
 location:{hash:'#/',search:'',pathname:'/mythras-character-forge/',origin:'https://example.test'},
 supabase:{createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}}})},
 requestAnimationFrame(){},confirm:()=>true,open:u=>{opened.push(u);return {};}};
ctx.window=ctx;ctx.scrollTo=()=>{};ctx.addEventListener=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','wiki-data','wiki','sitota','render','router','play','app','practice','combat-style']){
 let src=fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');
 if(name==='app')src=src.replace(/boot\(\);\s*$/,'');
 vm.runInContext(src,ctx,{filename:name+'.js'});
}
const run=s=>vm.runInContext(s,ctx),json=s=>JSON.parse(run('JSON.stringify('+s+')'));
run('render=()=>{};');
let passed=0;const test=(name,fn)=>{fn();passed++;console.log('PASS '+name);};
const setup=()=>{session.clear();opened.length=0;
 run('S=freshState();S.chars={STR:14,CON:13,SIZ:13,DEX:13,INT:12,POW:11,CHA:10};S.concept.name="Test";S.culture="Barbarian";S.cultStyleOn=true;VIEW_ONLY=false;CS=csFresh();CS.key="style:cult";');};
const def=()=>json('styleDef("style:cult")');

test('every ready-made style uses real weapons and an offered trait, and its trait works with its weapons',()=>{
 for(const s of json('CS_STARTERS')){
  setup();assert(s.weapons.every(w=>run('!!WEAPON_MAP['+JSON.stringify(w)+']')),s.name+': weapons');
  assert(json('offeredCombatTraits().map(t=>t.name)').includes(s.trait),s.name+': trait');
  run('APP.csStart('+JSON.stringify(s.name)+')');
  assert.deepEqual(json('csAdvice("style:cult")').filter(a=>a.kind!=='tip'),[],s.name+': no warnings');
 }
});
test('the two rulebook styles match Core p.89, and no ready-made style goes past the book\'s suggested size',()=>{
 const st=json('CS_STARTERS'),core=st.filter(s=>s.core).map(s=>[s.name,s.weapons,s.trait]);
 assert.deepEqual(core,[['Meerish Infantry',['Shortspear','Hoplite','Javelin'],'Formation Fighting'],['Meerish Slinger',['Sling','Shortsword','Peltast'],'Skirmishing']]);
 assert(st.every(s=>s.weapons.length>=2&&s.weapons.length<=4));
});
test('each culture has a ready-made style for every example it lists',()=>{
 const starters=json('CS_STARTERS');
 for(const [culture,list] of json('Object.entries(CULTURES).map(([k,c])=>[k,c.styles.split(",").map(x=>x.trim())])'))
  assert.deepEqual(starters.filter(s=>s.culture===culture).map(s=>s.name).sort(),list.sort(),culture);
});
test('a ready-made style fills a blank name, keeps a typed one, and Undo restores everything',()=>{
 setup();run('APP.csStart("Wolf Hunter")');assert.equal(run('S.cultStyleName'),'Wolf Hunter');
 assert.deepEqual(def(),{weapons:['Longspear','Knife','Short bow'],traits:['Trained Beast']});
 run('APP.csStart("Berserker")');assert.equal(run('S.cultStyleName'),'Berserker','an earlier start\'s name is replaced');
 setup();run('S.cultStyleName="Hill Raider";S.styleDefs["style:cult"]={weapons:["Mace"],traits:["Daredevil"]};APP.csStart("Berserker")');
 assert.equal(run('S.cultStyleName'),'Hill Raider');
 run('APP.csUndo()');assert.deepEqual(def(),{weapons:['Mace'],traits:['Daredevil']});assert.equal(run('S.cultStyleName'),'Hill Raider');
 // Undo is for the start alone: a later edit is never thrown away by it.
 run('APP.csStart("Berserker");APP.csWeapon("Mace");APP.csUndo()');assert(def().weapons.includes('Mace'));
});
test('applying a style never changes the ready-made list itself',()=>{
 setup();run('APP.csStart("Duellist");APP.csWeapon("Whip")');
 assert.deepEqual(json('CS_STARTERS.find(s=>s.name==="Duellist").weapons'),['Rapier','Main Gauche']);
});
test('advice: missing weapons, idle traits, no parry and unusual builds are pointed out, never blocked',()=>{
 setup();const kinds=()=>json('csAdvice("style:cult")').map(a=>a.kind+': '+a.text).join('\n');
 assert.match(kinds(),/need: Pick at least one weapon/);
 run('APP.csWeapon("Long bow");APP.csTrait("Shield Wall")');
 assert.match(kinds(),/Shield Wall does nothing yet: it needs a shield/);assert.match(kinds(),/Nothing here can parry/);
 run('APP.csWeapon("Kite")');assert.doesNotMatch(kinds(),/does nothing yet|can parry/);assert.match(kinds(),/three or more fighters/);
 run('allWeapons().forEach(w=>{if(!styleDef("style:cult").weapons.includes(w.name))APP.csWeapon(w.name)});APP.csTrait("Daredevil")');
 assert.equal(def().weapons.length,run('allWeapons().length'),'nothing is refused');
 assert.match(kinds(),/gm: \d+ weapons\. The book suggests two to four/);assert.match(kinds(),/gm: 2 traits\. A style may have more than one/);
});
const suggest=(weapons,traits)=>{setup();run('S.styleDefs["style:cult"]={weapons:'+JSON.stringify(weapons)+',traits:'+JSON.stringify(traits||[])+'}');return json('csSuggest("style:cult")').map(m=>m.name);};
test('suggested traits follow the weapons',()=>{
 for(const [w,first] of [[['Rapier'],'Lunge'],[['Pike / Sarissa','Buckler'],'Pike-and-Shield'],[['Light crossbow'],'Crossbow Handling'],[['Great axe'],'Shield Splitter'],
  [['Long bow'],'Longbow'],[['Net'],'Mancatcher'],[['Garrotte'],'Assassination'],[['Lance'],'Beast-back Lancer'],[['Broadsword','Viking'],'Flurry']])assert.equal(suggest(w)[0],first,w.join());
 assert.deepEqual(suggest([]),[],'nothing before a weapon is picked');
 // Core p.88: the off-hand weapon is a Size smaller, unless both are Small
 assert(suggest(['Broadsword','Dagger']).includes('Do or Die'));assert(suggest(['Dagger','Knife']).includes('Do or Die'));
 assert(!suggest(['Broadsword','Mace']).some(n=>['Do or Die','Create Opening','Cross Parry'].includes(n)));
});
test('a spare weapon does not drive the suggestions',()=>{
 // owner, 2026-12-31: "improve the smart rec"
 assert.equal(suggest(['Great axe','Battleaxe','Hatchet'])[0],'Shield Splitter');
 assert(!suggest(['Great axe','Battleaxe','Hatchet']).some(n=>['Do or Die','Cross Parry'].includes(n)));
 assert(!suggest(['Short bow','Dagger']).some(n=>['Assassination','Dagger Prowess'].includes(n)),'an archer with a dagger');
 assert(!suggest(['Quarterstaff','Club','Knife']).includes('Shield Splitter'));
 assert.equal(suggest(['Dagger','Knife','Garrotte'])[0],'Assassination');
 assert(suggest(['Knife','Hatchet','Blowgun']).slice(0,2).includes('Assassination'),'a silent weapon keeps it');
});
test('suggestions never repeat a chosen trait or one that does the same job, and none is idle',()=>{
 assert(!suggest(['Rapier','Main Gauche'],['Do or Die']).some(n=>['Do or Die','Lunge','Create Opening'].includes(n)));
 setup();for(const w of json('allWeapons().map(w=>w.name)')){
  const names=suggest([w]);assert(names.length<=4);
  for(const n of names)assert.equal(run('csTraitUnmet('+JSON.stringify(n)+',csWeapons("style:cult"))'),'',w+': '+n);
  assert.equal(new Set(json('csSuggest("style:cult").map(m=>m.family)')).size,names.length,w+': one of each kind');
 }
});
test('every matching rule names a real trait, and every trait can be found under All',()=>{
 assert.deepEqual(json('Object.keys(CS_TRAIT_FIT).filter(n=>!COMBAT_TRAITS.some(t=>t.name===n))'),[]);
 setup();run('APP.csWeapon("Rapier");APP.csTraitTab("fit")');let h=run('csTraitsHTML("style:cult")');
 assert.match(h,/data-f="t:Lunge"/);assert.doesNotMatch(h,/data-f="t:Testudo"/);
 run('APP.csTraitTab("all")');h=run('csTraitsHTML("style:cult")');for(const n of json('COMBAT_TRAITS.map(t=>t.name)'))assert(h.includes('data-f="t:'+n.replace(/'/g,'&#39;')+'"'),n);
 run('APP.csTraitTab("core")');assert.equal((run('csTraitsHTML("style:cult")').match(/data-f="t:/g)||[]).length,26);
});
test('preview damage adds the Damage Modifier only where the weapon uses it',()=>{
 setup();const dmg=n=>run('csDamage(WEAPON_MAP['+JSON.stringify(n)+'])');
 assert.equal(dmg('Broadsword'),'1d8+1d2');assert.equal(dmg('Long bow'),'1d8+1d2');
 assert.equal(dmg('Light crossbow'),'1d8');assert.equal(dmg('Sling'),'1d8');assert.equal(dmg('Net (thrown)'),'—');
 run('S.chars.STR=null');assert.equal(dmg('Broadsword'),'1d8','no modifier before characteristics are set');
});
test('names go to the right place for all four kinds of style',()=>{
 setup();run('S.carStyles=[{mode:"new",name:""},{mode:"new",name:""}];S.hobby="__combat_style__"');
 for(const [key,get] of [['style:cult','S.cultStyleName'],['style:quick','S.qStyleName'],['style:hobby','S.hobbySpec'],['style:k1','S.carStyles[1].name']]){
  run('csSetName('+JSON.stringify(key)+',"N "+'+JSON.stringify(key)+')');assert.equal(run(get),'N '+key);assert.equal(run('csName('+JSON.stringify(key)+')'),'N '+key);}
 assert.equal(run('S.carStyles[0].name'),'');
});
test('career and hobby styles can open the creator before they have a name',()=>{
 setup();run('S.career="Warrior";S.carStyles=CAREERS.Warrior.styleSlots.map(()=>({mode:"new",name:""}));');
 assert.match(run('stepCareer()'),/data-cs-open="style:k0"/);
 run('S.hobby="__combat_style__"');assert.match(run('stepBonus()'),/data-cs-open="style:hobby"/);
});
test('homebrew and typed text are escaped',()=>{
 setup();run('S.cultStyleName="<img src=x>";styleDef("style:cult").traits.push("<b>old</b>");CS.find="\\"><script>"');
 const h=run('csHTML()')+run('combatStyleBuilderHTML({key:"style:cult"})');
 assert.doesNotMatch(h,/<img src=x>|<b>old<\/b>|"><script>/);
});
test('someone else\'s sheet cannot be changed from here',()=>{
 setup();run('VIEW_ONLY=true;APP.csStart("Berserker");APP.csWeapon("Mace");APP.csTrait("Daredevil");APP.csName("X")');
 assert.deepEqual(def(),{weapons:[],traits:[]});assert.equal(run('S.cultStyleName'),'');run('VIEW_ONLY=false');
});
test('Try it in the Pits says why when it can\'t, and hands over this style first when it can',()=>{
 setup();const why=()=>run('csPitsBlock("style:cult")');
 assert.match(why(),/Name the style/);run('S.cultStyleName="Bowman";APP.csWeapon("Long bow")');assert.match(why(),/melee weapon/);
 run('APP.csPits()');assert.equal(opened.length,0);
 run('S.career="Warrior";S.carStyles=[{mode:"new",name:"Axeman"}];S.styleDefs["style:k0"]={weapons:["Great axe"],traits:[]};APP.csWeapon("Broadsword");');
 session.set('sitota-practice-roster-v1','{"old":1}');const before=run('JSON.stringify(S)');
 run('CS.key="style:k0";APP.csPits()');
 assert.deepEqual(opened,['experiments/pit.html?forge=1']);
 const snap=JSON.parse(session.get('sitota-practice-character-v1')),roster=JSON.parse(session.get('sitota-practice-roster-v1'));
 assert.equal(roster.pick,'new');assert.deepEqual(roster.fighters,[{id:'new',name:'Test',profile:snap}],'only this character, not an older roster');
 assert.equal(snap.styles[0].name,'Axeman');assert.deepEqual(snap.styles[0].weapons.map(w=>w.name),['Great axe']);assert.equal(snap.styles.length,2);
 assert.equal(run('JSON.stringify(S)'),before,'the sheet is untouched');
 run('S.chars.STR=null');assert.match(run('csPitsBlock("style:k0")'),/characteristics/);
});
test('the page loads the creator, its styles come before the theme and use no hex colours',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'sitota-combat-style.css'),'utf8');
 assert(html.indexOf('js/combat-style.js?v=')>html.indexOf('js/practice.js?v='));
 assert(html.indexOf('sitota-combat-style.css?v=')>0&&html.indexOf('sitota-combat-style.css?v=')<html.indexOf('sitota-theme.css?v='));
 assert.doesNotMatch(css,/#[0-9a-f]{3,8}\b/i);
});
console.log(passed+' passed');
