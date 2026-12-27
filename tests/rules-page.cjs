// The Rules page (js/wiki-data.js, js/wiki.js): every chapter renders, search
// finds rules inside chapters, and its tables agree with the app's own rules.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const c=vm.createContext({console,window:{},document:{}});
vm.runInContext("var esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');",c);
for(const n of ['combat-rules','data','wiki-data','wiki-book','wiki'])vm.runInContext(fs.readFileSync(path.join(root,'js',n+'.js'),'utf8'),c,{filename:n});
const run=s=>vm.runInContext(s,c),json=s=>JSON.parse(run('JSON.stringify('+s+')'));

const chapters=json('WIKI_CORE_ONLY');
assert.equal(new Set(chapters.map(x=>x.id)).size,chapters.length,'chapter ids are unique');
const ids=chapters.flatMap(x=>x.sections.map(s=>s.id));
assert.equal(new Set(ids).size,ids.length,'section ids are unique');
for(const ch of chapters){
  assert(ch.sections.length,ch.id+' has rules in it');
  for(const s of ch.sections)assert(/\d/.test(s.page),s.id+' gives a page');
  const h=run('wikiChapterDetailHTML(wikiFindChapter('+JSON.stringify(ch.id)+'))');
  assert.doesNotMatch(h,/undefined|\[object|NaN/,ch.id+' renders cleanly');
  for(const s of ch.sections)assert(h.includes('id="wsec-'+s.id+'"'),s.id);
}
// Every chapter is in a contents group, and each group's ids exist.
const grouped=json('WIKI_TOC_GROUPS').flatMap(g=>g[2]);
assert.deepEqual(grouped.slice().sort(),chapters.map(x=>x.id).sort());
// Live tables: rows are square, and nothing is missing.
for(const [k,rows] of Object.entries(json('Object.fromEntries(Object.entries(WIKI_LIVE).map(([k,f])=>[k,f()]))'))){
  assert(rows.length>2,k+' has rows');
  for(const r of rows){assert.equal(r.length,rows[0].length,k+': '+r[0]);assert(r.every(v=>typeof v==='string'),k+': '+r[0]);}
}
for(const e of json('CombatRules.SPECIAL_EFFECTS'))assert(json('WIKI_EFFECT_NOTES')[e.name],e.name+' is explained');
// Written tables that repeat a formula agree with the rules code.
const table=(id,cap)=>chapters.flatMap(x=>x.sections).find(s=>s.id===id).blocks.find(b=>b.caption===cap).rows.slice(1);
const top=t=>{const n=t.match(/\d+/g).map(Number);return n[n.length-1];};
for(const [band,,] of table('characters-core-action-points','Action Points').slice(0,3))
  assert.equal(run('CombatRules.actionPoints('+top(band)+')'),Number(table('characters-core-action-points','Action Points').find(r=>r[0]===band)[1]),band);
for(const [band,v] of table('characters-core-damage-modifier','Damage Modifier'))
  assert.equal(run('CombatRules.damageModifier('+top(band)+').label'),v==='None'?'+0':v,'Damage Modifier '+band);
for(const [band,leg,abd,chest,arm,head] of table('characters-core-hit-points','Hit Points by location').slice(0,8)){
  const hp=json('CombatRules.hitPointsByLocation('+top(band)+')');
  const at=n=>Array.isArray(hp)?hp.find(x=>(x.name||x.location)===n):hp[n];const num=v=>typeof v==='object'?(v.max??v.hp):v;
  assert.deepEqual([num(at('Right Leg')),num(at('Abdomen')),num(at('Chest')),num(at('Left Arm')),num(at('Head'))],[leg,abd,chest,arm,head].map(Number),'Hit Points '+band);
}
const SIZES=['S','M','L','H','E'];
table('combat-core-attack-and-parry','How much a parry blocks').forEach((row,a)=>row.slice(1).forEach((v,p)=>{
  const left=run('CombatRules.parryReduction(10,'+(a+1)+','+(p+1)+')');
  const want={All:0,Half:5,None:10}[v];assert.equal(left.remaining,want,SIZES[a]+' v '+SIZES[p]);
}));
// Search looks inside the rules, and puts the named thing first.
assert.equal(run('wikiSearchResults("bleed")[0].title'),'Bleed');
assert.equal(run('wikiSearchResults("folk magic")[0].title'),'Folk Magic');
assert(run('wikiSearchResults("fall damage").some(e=>e.title==="Falling")'));
assert.equal(run('wikiSearchResults("zzqx").length'),0);
run('WIKI_TOC_Q="suffocation"');assert.match(run('wikiTocHTML()'),/In the rules/);run('WIKI_TOC_Q=""');
console.log('rules-page: ok');
