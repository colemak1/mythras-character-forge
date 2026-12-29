// The Rules page (js/wiki.js): every chapter is the books' own text and nothing else (owner, 2026-12-28), search
// finds rules inside chapters, and the book's tables agree with the app's own rules code.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const c=vm.createContext({console,window:{},document:{getElementById:()=>null}});
vm.runInContext("var esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');",c);
for(const n of ['combat-rules','data','wiki-data','wiki-book','wiki'])vm.runInContext(fs.readFileSync(path.join(root,'js',n+'.js'),'utf8'),c,{filename:n});
const run=s=>vm.runInContext(s,c),json=s=>JSON.parse(run('JSON.stringify('+s+')'));

const dir=path.join(root,'data/rules');c.__put={};
for(const f of fs.readdirSync(dir))c.__put[f.slice(0,-5)]=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));
const chapters=json('WIKI_CORE_ONLY');
assert.equal(chapters.length,20);assert.equal(new Set(chapters.map(x=>x.id)).size,20,'chapter ids are unique');
const open=id=>run('wikiChapterDetailHTML(wikiFindChapter('+JSON.stringify(id)+'))');
assert.match(open('combat-core'),/Loading/);
run('WIKI_TOC_Q="bleed"');assert.match(run('wikiTocHTML()'),/Searching/);
run('WIKI_BOOK_FAILED=true');assert.match(run('wikiTocHTML()'),/role="alert"/,'a failed load says so');run('WIKI_BOOK_FAILED=false');
run('Object.assign(WIKI_BOOK,__put);wikiBuildBookIndex()');
for(const ch of chapters){
  assert.match(ch.page,/^(Core|Companion) p\. \d+$/,ch.id+' gives a page');
  const h=open(ch.id);assert.doesNotMatch(h,/undefined|\[object|NaN/,ch.id+' renders cleanly');
  assert(h.length>5000,ch.id+' shows its text straight away');
  assert.doesNotMatch(h,/<details|<summary|Exact wording|Quick version|aria-pressed/,ch.id+': nothing to open, and one version only');
  for(const [,id] of h.matchAll(/wikiBookJump\('([^']+)'\)/g))assert(h.includes('id="wbk-'+id+'"'),ch.id+' contents link '+id);
}
// "See page 80" opens the right chapter, in the right book, and the page map matches the text.
const maps=json('WIKI_PAGES');
for(const [id,files] of Object.entries(json('WIKI_BOOK_FILES')))for(const f of files)for(const n of c.__put[f])
  assert.equal(run('wikiPageChapter('+JSON.stringify(/^companion/.test(f)?'companion':'core')+','+n.p+')'),id,f+' p.'+n.p);
assert.equal(maps.core.at(-1)[1],'');assert.equal(run('wikiPageChapter("core",400)'),'');assert.equal(run('wikiPageChapter("core",2)'),'');
run('WIKI_LINK_BOOK="companion"');const link=t=>run('wikiText('+JSON.stringify(t)+')');
assert.match(link('see page 37'),/wikiGoPage\('companion',37\)/);assert.match(link('see Mythras page 37'),/wikiGoPage\('core',37\)/);assert.match(link('pages 90-91 of Mythras'),/wikiGoPage\('core',90\).*>pages 90-91<\/a> of Mythras/);
run('WIKI_LINK_BOOK="core"');assert.match(link('(see page 80)'),/^\(see <a class="wiki-ref" href="#\/wiki\/system-core"/);assert.equal(link('<b> page 999'),'&lt;b> page 999');
// Laying it out never changes a word: strip the tags and the text is still the book's.
const flat=h=>h.replace(/<span class="wiki-yes"[^>]*>\u2713<\/span>/g,'X').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&amp;/g,'&');
let blocks=0;for(const f of Object.keys(c.__put))for(const n of c.__put[f])for(const b of n.b){
  const h=flat(run('wikiBookBlock('+JSON.stringify(b)+')')),bits=x=>typeof x==='string'?[x]:Array.isArray(x)?x.flatMap(bits):[x.c,x.h,x.i,x.f,x.ul,x.ol,x.tb,x.box,x.b].filter(Boolean).flatMap(bits);
  for(const t of bits(b)){const m=/^([A-Z]{3}): (.*)$/.exec(t);assert(h.includes(t)||(m&&h.replace(/ /g,'').includes((m[1]+m[2]).replace(/ /g,''))),f+' / '+n.h+': '+t.slice(0,60));}blocks++;}
assert(blocks>3000);
// Every chapter is in a contents group, and each group's ids exist.
const grouped=json('WIKI_TOC_GROUPS').flatMap(g=>g[2]);
assert.deepEqual(grouped.slice().sort(),chapters.map(x=>x.id).sort());
// The book's tables and the rules code give the same numbers.
const table=(f,cap)=>c.__put[f].flatMap(n=>n.b).find(b=>b.tb&&b.c===cap).tb;
const top=t=>{const n=t.match(/\d+/g).map(Number);return n[n.length-1];};
for(const [band,ap] of table('characters-core','Action Points').slice(1,4))assert.equal(run('CombatRules.actionPoints('+top(band)+')'),Number(ap),band);
for(const [band,v] of table('characters-core','Damage Modifier').slice(1,-1))
  assert.equal(run('CombatRules.damageModifier('+top(band)+').label'),v.replace('\u2013','-'),'Damage Modifier '+band);
const hpT=table('characters-core','Hit Points Per Location CON+SIZ'),num=v=>typeof v==='object'?(v.max??v.hp):v;
hpT[0].slice(1,-1).forEach((band,i)=>{const hp=json('CombatRules.hitPointsByLocation('+top(band)+')'),at=n=>num(Array.isArray(hp)?hp.find(x=>(x.name||x.location)===n):hp[n]);
  for(const [book,app] of [['Leg','Right Leg'],['Abdomen','Abdomen'],['Chest','Chest'],['Each Arm','Left Arm'],['Head','Head']])
    assert.equal(at(app),Number(hpT.find(r=>r[0]===book)[i+1]),book+' '+band);});
// Core p.94: same size or bigger stops it all, one smaller stops half, two or more smaller stops none.
const SIZES=['S','M','L','H','E'];
SIZES.forEach((a,i)=>SIZES.forEach((p,k)=>assert.equal(run('CombatRules.parryReduction(10,'+(i+1)+','+(k+1)+')').remaining,k>=i?0:k===i-1?5:10,a+' v '+p)));
// Search looks inside the rules, and puts the named thing first.
for(const [q,t] of [['bleed','Bleed'],['folk magic','Folk Magic'],['iqari','Iqari']])assert.equal(run('wikiBookSearch('+JSON.stringify(q)+')[0].title'),t);
assert(run('wikiBookSearch("fall damage").some(e=>/Fall/.test(e.title))'));
assert.equal(run('wikiBookSearch("zzqx").length'),0);
run('WIKI_TOC_Q="suffocation"');assert.match(run('wikiTocHTML()'),/In the rules/);
run('WIKI_TOC_Q="zzqx"');assert.match(run('wikiTocHTML()'),/No rules match/);run('WIKI_TOC_Q=""');
console.log('rules-page: ok');
