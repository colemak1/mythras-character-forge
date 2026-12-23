// Polish batch, 2026-12-22: Play Mode's weapon and Evade buttons spend Action Points; a Combat Style with no weapons is
// flagged before play; the phone builder's step strip; no "disabled-looking" wash behind the GM's buttons.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),store=new Map(),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const ctx={console,URL,URLSearchParams,Date,Map,Set,WeakMap,setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},
 localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
 document:{getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}},
 location:{hash:'#/',pathname:'/',origin:'https://example.test'},requestAnimationFrame(){},confirm:()=>true};
ctx.window=ctx;ctx.scrollTo=()=>{};ctx.addEventListener=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','wiki-data','wiki','sitota','render','router','play','psionics','app','companion']){
 let src=read('js/'+name+'.js');if(name==='app')src=src.replace(/boot\(\);\s*$/,'');
 vm.runInContext(src,ctx,{filename:name+'.js'});
}
const run=s=>vm.runInContext(s,ctx);let passed=0;const test=(n,fn)=>{fn();passed++;console.log('PASS '+n);};
run('render=()=>{};');
const setup=()=>run('S=freshState();S.chars={STR:12,CON:12,SIZ:12,DEX:12,INT:12,POW:12,CHA:12};PM_MSG=null;PM_AP_WARN=null;VIEW_ONLY=false;');
const hit=role=>run('APP.rollWithWeapon("Unarmed","std:Unarmed","","'+role+'")');
test('an attack and a parry each spend 1 Action Point',()=>{setup();hit('attack');assert.equal(run('S.play.apUsed'),1);hit('defence');assert.equal(run('S.play.apUsed'),2);});
test('with none left the first tap warns, the second acts, and AP never passes the maximum',()=>{
 setup();run('S.play.apUsed=playMaxAP()');hit('attack');
 assert.equal(run('S.rollLog.length'),0);assert.match(run('PM_MSG'),/No Action Points left/);
 hit('defence');assert.equal(run('S.rollLog.length'),0,'a different action warns again');
 hit('defence');assert.equal(run('S.rollLog.length'),1);assert.equal(run('S.play.apUsed'),run('playMaxAP()'));
 hit('defence');assert.equal(run('S.rollLog.length'),1,'and warns next time');
 run('APP.playNewRound()');assert.equal(run('S.play.apUsed'),0);hit('attack');assert.equal(run('S.play.apUsed'),1);});
test('Evade on the Combat tab spends 1; Evade from the skill list does not',()=>{
 setup();run('APP.playEvade()');assert.equal(run('S.play.apUsed'),1);assert.equal(run('S.rollLog[0].combatKind'),'evade');
 run('APP.roll("std:Evade")');assert.equal(run('S.play.apUsed'),1);
 run('S.play.apUsed=0;S.play.fatigue="Dead";APP.playEvade()');assert.equal(run('S.play.apUsed'),0,'no roll, no cost');});
test('a roll that cannot happen costs nothing, and a read-only viewer spends nothing',()=>{
 setup();run('S.play.fatigue="Dead"');hit('attack');assert.equal(run('S.play.apUsed'),0);
 setup();run('VIEW_ONLY=true');hit('attack');run('APP.playEvade()');assert.equal(run('S.play.apUsed'),0);});
test('the Combat Companion still spends 1, not 2',()=>{setup();run('APP.ccDice("app");APP.ccAction("attack")');assert.equal(run('S.play.apUsed'),1);});
test('a Combat Style with no weapons is listed before play, as a reminder and not a block',()=>{
 setup();run('S.cultStyleOn=true;S.cultStyleName="Town Guard"');
 const row=()=>run('creationReview().find(r=>/Town Guard/.test(r.text))');
 assert.equal(row().status,'manual');assert.equal(row().step,'Culture');assert.match(row().text,/no weapons chosen/);
 run('styleDef("style:cult").weapons.push("Dagger")');assert.equal(row(),undefined);});
test('the tracker card keeps damage up front and setup folded, and remembers an open section',()=>{
 const c='{id:"n1",kind:"npc",name:"Bandit",init:9,ap:{max:2,used:0},locations:["Head"],hp:{Head:{cur:5,max:5}},effects:[],stat1:"",stat2:""}';
 let h=run('combatantCardHTML('+c+',false)');
 assert.ok(h.indexOf('cbtdmg-n1-Head')<h.indexOf('<details class="cbt-more"'));
 for(const id of ['cbtlocname-n1','cbtlochp-n1','cbtfxtype-n1','cbtfxloc-n1','cbtfxmode-n1','cbtfxunit-n1','cbtfxval-n1'])assert.equal(h.split('id="'+id+'"').length,2,id);
 run('cbtMore("n1",true)');assert.match(run('combatantCardHTML('+c+',false)'),/class="cbt-more" open/);});
test('Concept asks for the name before the rules options',()=>{setup();const h=run('stepConcept()');assert.ok(h.indexOf('Character name')<h.indexOf('Creation method'));});
test('styles: phone steps are not full width, and buttons use solid theme colours',()=>{
 const css=read('styles.css');
 assert.match(css,/\.railstep\{flex:0 0 auto;width:auto/);
 for(const sel of ['.menuwrap .nav','.menuwrap .nav.primary','.menuwrap .chip','.mmenu .chip','.cbt-card','.hb-row']){
  const at=css.indexOf('\n'+sel+'{'),rule=css.slice(at,css.indexOf('}',at));
  assert.ok(at>0,sel);assert.doesNotMatch(rule,/background:color-mix\(in srgb,var\(--bone\)/,sel);}
 assert.doesNotMatch(read('sitota-menus.css'),/\.st-tag-gm\{[^}]*background:var\(--stm-gold\)/);
 assert.doesNotMatch(read('js/play.js'),/Mythra<span>/);});
console.log(passed+' polish checks passed');
