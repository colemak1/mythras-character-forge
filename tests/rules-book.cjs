// The books' exact wording on the Rules page (data/rules/*.json, js/wiki-book.js): the files are sound, every
// chapter shows its text, the version stamp matches the text, and tables agree with the app's own rules.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),dir=path.join(root,'data/rules');
const c=vm.createContext({console,window:{},document:{getElementById:()=>null}});
vm.runInContext("var esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');",c);
for(const n of ['combat-rules','data','wiki-data','wiki-book','wiki'])vm.runInContext(fs.readFileSync(path.join(root,'js',n+'.js'),'utf8'),c,{filename:n});
const run=s=>vm.runInContext(s,c),json=s=>JSON.parse(run('JSON.stringify('+s+')'));
const files=fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort(),hash=crypto.createHash('sha256');
c.__put={};for(const f of files){const t=fs.readFileSync(path.join(dir,f),'utf8');hash.update(t);c.__put[f.slice(0,-5)]=JSON.parse(t);}
run('Object.assign(WIKI_BOOK,__put)');const book=json('WIKI_BOOK');
assert.equal(run('WIKI_BOOK_V'),hash.digest('hex').slice(0,10),'WIKI_BOOK_V matches the text, so browsers fetch the new copy');
let tables=0,words=0;
const check=(b,where)=>{
  if(typeof b==='string'){assert(b.trim(),where+' empty paragraph');assert.doesNotMatch(b,/\{[0-9a-f]{2}\}|\u0003|\ufffd/,where+' undecoded character');words+=b.split(/\s+/).length;return;}
  if(b.tb){tables++;assert(b.tb.length>1,where+' table has rows');for(const r of b.tb)assert.equal(r.length,b.tb[0].length,where+' table is square');return;}
  if(b.box){for(const n of b.box)n.b.forEach(x=>check(x,where));return;}
  const v=b.ul||b.ol||[b.i||b.f];assert(v.length&&v.every(x=>typeof x==='string'),where);v.forEach(x=>check(x,where));
};
for(const [f,nodes] of Object.entries(book)){
  assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length,f+' heading ids are unique');
  let p=0;for(const n of nodes){assert(n.p>=p-3,f+' pages run in order at '+n.h);p=Math.max(p,n.p);n.b.forEach(b=>check(b,f+' / '+n.h));}
}
assert(tables>400&&words>150000,tables+' tables, '+words+' words');
// Every file is reachable, and every chapter has its text.
assert.deepEqual([...new Set(Object.values(json('WIKI_BOOK_FILES')).flat())].sort(),files.map(f=>f.slice(0,-5)));
for(const ch of json('WIKI_CORE_ONLY')){const h=run('wikiFullHTML(wikiFindChapter('+JSON.stringify(ch.id)+'))');assert(h.length>5000,ch.id);assert.doesNotMatch(h,/undefined|\[object|NaN/,ch.id);}
// The book's tables and the app's own data say the same thing.
const find=(f,h)=>book[f].filter(n=>n.h===h).flatMap(n=>n.b).filter(b=>b.tb);
const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const appEffects=new Set(json('CombatRules.SPECIAL_EFFECTS').map(e=>norm(e.name)));
const listed=find('combat-core','Special Effects Summary')[0].tb.slice(1).map(r=>norm(r[0]));
assert(listed.length>=40);assert.deepEqual(listed.filter(n=>!appEffects.has(n)),[],'every effect in the book is in the app');
for(const n of listed)assert(book['combat-core'].some(x=>norm(x.h).startsWith(n)&&x.l>1),'described: '+n);
const spells=json('FOLK_MAGIC.map(s=>s.n)').map(norm),heads=new Set(book['folk-core'].map(n=>norm(n.h.replace(/\(.*/,''))));
assert.deepEqual(spells.filter(s=>!heads.has(s)&&!heads.has(s.replace(/x$/,''))),[],'every Folk Magic spell is described');
// Every creature has its numbers, and the playable species that come from the book match it (Core pp.239-250).
const stats=Object.fromEntries(book['creatures-core'].flatMap(n=>n.b).filter(b=>b.tb&&b.tb[0][2]==='Attributes').map(b=>[b.tb[0][0],b.tb]));
assert(Object.keys(stats).length>=57,'creature stat blocks: '+Object.keys(stats).length);
const dice=n=>Object.fromEntries(stats[n].slice(1).filter(r=>r[0]).map(r=>[r[0].slice(0,3),r[0].slice(5).replace(/ .*/,'')]));
assert.deepEqual(dice('Dwarf'),json('SPECIES_MAP.dwarf.dice'));for(const n of ['Elf','Halfling'])assert.equal(Object.keys(dice(n)).length,7,n);
// Search finds the wording, best match first.
run('wikiBuildBookIndex()');
assert.equal(run('wikiBookSearch("bleed")[0].title'),'Bleed');assert.equal(run('wikiBookSearch("iqari")[0].title'),'Iqari');
assert.equal(run('wikiBookSearch("zzzz").length'),0);
console.log('PASS '+files.length+' chapters, '+words+' words, '+tables+' tables');
