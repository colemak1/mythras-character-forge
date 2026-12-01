// AQ-11: Homeland is a dropdown of the 20 Sit'ota nations plus "Other" with a
// text box. The saved value stays the plain string S.concept.homeland.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.resolve(__dirname,'..'),store=new Map();
const ctx={console,URL,Date,Map,Set,WeakMap,setTimeout,clearTimeout,setInterval,clearInterval,
 localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
 document:{getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}},
 location:{hash:'#/'},supabase:{createClient:()=>({auth:{signOut:async()=>({})}})},requestAnimationFrame(){},confirm:()=>true};
ctx.window=ctx;ctx.addEventListener=()=>{};ctx.scrollTo=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','render','router','play','app']){
 let src=fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');if(name==='app')src=src.replace(/boot\(\);\s*$/,'');
 vm.runInContext(src,ctx,{filename:name+'.js'});}
const run=s=>vm.runInContext(s,ctx);run('render=()=>{};saveAutosave=()=>{};');

// The list matches the atlas.
const atlas=JSON.parse(fs.readFileSync(path.join(root,'assets/atlas/atlas-data.json'),'utf8'));
assert.deepEqual(Array.from(run('SITOTA_NATIONS')),atlas.nations.map(n=>n.name),'SITOTA_NATIONS matches assets/atlas/atlas-data.json');
assert.equal(run('SITOTA_NATIONS.length'),20);

const opts=html=>[...html.matchAll(/<option value="([^"]*)"( selected)?/g)].map(m=>({v:m[1],sel:!!m[2]}));
const selected=html=>(opts(html).find(o=>o.sel)||{}).v;
const field=()=>run('homelandField(S.concept)');

// New character: blank choice, no Other box; 20 nations plus blank and Other.
run('S=freshState();HOMELAND_OTHER_FOR=null;');
let h=field();assert.equal(opts(h).length,22);assert.equal(selected(h),'');assert.doesNotMatch(h,/homelandOther/);
assert.match(run('stepConcept()'),/id="homelandSelect"/,'the Concept step shows the dropdown');

// Choose a nation: saved as its name, selected on reload.
run('APP.setHomeland("Valeshar")');assert.equal(run('S.concept.homeland'),'Valeshar');
h=field();assert.equal(selected(h),'Valeshar');assert.doesNotMatch(h,/homelandOther/);
run('S=JSON.parse(JSON.stringify(S));');assert.equal(selected(field()),'Valeshar','kept after a save and reload');

// Choose Other: the nation is cleared and an empty text box appears.
run('APP.setHomeland("__other")');assert.equal(run('S.concept.homeland'),'');
h=field();assert.equal(selected(h),'__other');assert.match(h,/id="homelandOther"[^>]*value=""/);
run('APP.setHomelandOther("  The Far Isles ")');assert.equal(run('S.concept.homeland'),'The Far Isles');
h=field();assert.equal(selected(h),'__other');assert.match(h,/value="The Far Isles"/);

// An older character's free-text homeland is kept and shown under Other.
run('S=freshState();HOMELAND_OTHER_FOR=null;S.concept.homeland="the hill country north of Shamur";');
h=field();assert.equal(selected(h),'__other');assert.match(h,/value="the hill country north of Shamur"/);
assert.equal(run('S.concept.homeland'),'the hill country north of Shamur','rendering does not change the saved value');

// A typed nation name (any case, straight apostrophe) selects that nation.
run('S=freshState();S.concept.homeland="l\'zar";');assert.equal(selected(field()),'L’zar');
run('APP.setHomelandOther("vish\'ka")');assert.equal(run('S.concept.homeland'),'Vish’ka');assert.doesNotMatch(field(),/homelandOther/);

// "Other" with nothing typed belongs to that character only.
run('APP.setHomeland("__other");S=freshState();');assert.equal(selected(field()),'','a new character does not inherit Other');

// Back to blank.
run('S.concept.homeland="Khor";APP.setHomeland("")');assert.equal(run('S.concept.homeland'),'');

// Play Mode and the printed sheet show the stored name.
run('S=freshState();S.concept.homeland="The Hix";');
assert.match(fs.readFileSync(path.join(root,'js/play.js'),'utf8'),/mkv\("Homeland",esc\(S\.concept\.homeland/);
assert.match(fs.readFileSync(path.join(root,'js/official-sheet.js'),'utf8'),/homeland:S\.concept\.homeland/);
console.log('PASS homeland dropdown: atlas nations, Other box, legacy values kept, per-character Other');
