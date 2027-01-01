// Names that explain themselves on the Rules page (owner, 2026-12-31): point at a Special Effect or a skill and see
// what the book says. The list must match the text, and ordinary words must stay ordinary words.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),c=vm.createContext({console,window:{},document:{getElementById:()=>null}});
vm.runInContext("var esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');",c);
for(const n of ['combat-rules','data','wiki-data','wiki-book','wiki'])vm.runInContext(fs.readFileSync(path.join(root,'js',n+'.js'),'utf8'),c,{filename:n});
c.__book={};for(const f of fs.readdirSync(path.join(root,'data/rules')))c.__book[f.slice(0,-5)]=JSON.parse(fs.readFileSync(path.join(root,'data/rules',f),'utf8'));
const run=s=>vm.runInContext(s,c),json=s=>JSON.parse(run('JSON.stringify('+s+')'));
run('Object.assign(WIKI_BOOK,__book)');
const terms=json('WIKI_TERMS'),short=h=>h.replace(/ \(.*/,'');
// The list is the book's own headings, all of them.
const between=(f,a,z,l)=>{const ns=c.__book[f],i=ns.findIndex(n=>n.id===a),j=ns.findIndex(n=>n.id===z);assert(i>=0&&j>i,f);return ns.slice(i+1,j).filter(n=>n.l===l).map(n=>[short(n.h),n.id]);};
assert.deepEqual(Object.entries(terms['combat-core']),between('combat-core','special-effect-descriptions','special-effects-summary',4));
assert.deepEqual(Object.entries(terms['skills-core']).sort(),[...between('skills-core','standard-skills','professional-skills',2),...between('skills-core','professional-skills','different-situations',2)].sort());
assert.deepEqual(Object.entries(terms['companion-social']),between('companion-social','special-effect-descriptions','example-conflict-iostunos-vs-semne',4));
const linked=(t,file='combat-core',node='x')=>{c.__t=[t,file,node];run('WIKI_LINK_FILE=__t[1];WIKI_LINK_NODE=__t[2];WIKI_LINKED=null');return [...run('wikiText(__t[0])').matchAll(/data-term="[^/]+\/([^"]+)"/g)].map(m=>m[1]);};
for(const [t,want] of [
  ['the defender must make an opposed roll of Endurance against it',['endurance-con-x2']],
  ['Bleed, Impale',['bleed','impale']],['Grip',['grip']],['Evade',['evade-dex-x2']],
  ['Athletics 47%, Craft (any) 64%, Lore (Underground) 66%',['athletics-str-dex','craft-dex-int','lore-int-x2']],
  ['a successful Healing roll',['healing-int-pow']],['First Aid rolls are made',['first-aid-dex-int']],
  // not the skill or the effect
  ['a Healing Rate of 3',[]],['Healing takes time',[]],['Evade the blow and run',[]],['Impale Effects Table',[]],['the healing character',[]],['bleed out',[]],['Teachers and Trackers',[]],['the local Culture is',[]],['a Folk Magic spell',[]]
])assert.deepEqual(linked(t),want,t);
assert.deepEqual(linked('the Endurance roll, then Brawn','skills-core','endurance-con-x2'),['brawn-str-siz'],'never links a section to itself');
assert.deepEqual(linked('Bypass Armour, Entangle','cults-core'),[],'spells that share a name with an effect');
c.__t=0;run('WIKI_LINK_FILE="companion-social"');assert.match(run('wikiText("Trip Opponent")'),/companion-social\/trip-opponent/);run('WIKI_LINK_FILE="combat-core"');assert.match(run('wikiText("Trip Opponent")'),/"combat-core\/trip-opponent/);
(async()=>{
  // Every tip is the book's words: whole sentences from the start of the entry, and short enough to read at a glance.
  let n=0;for(const [f,o] of Object.entries(terms))for(const id of Object.values(o)){
    const t=await run('wikiTermTip('+JSON.stringify(f+'/'+id)+')');assert(t,f+'/'+id+' has a tip');
    const src=c.__book[f].find(x=>x.id===id),body=t.text.replace(/ …$/,'');
    assert(src.b.find(b=>typeof b==='string').startsWith(body),id+' is word for word');assert(body.length>=20&&body.length<=640,id+' '+body.length);if(/ …$/.test(t.text))assert.match(body,/[.!?)’]$/,id+' ends cleanly: '+body.slice(-30));
    if(id==='bleed')assert.match(body,/loses one level of Fatigue/,'the part that matters is in the tip');
    assert.match(t.page,/^(Core|Companion) p\. \d+$/);assert(run('wikiTermChapter('+JSON.stringify(f)+')'));n++;
  }
  // Links in a whole chapter all lead somewhere, and repeat at most once a section outside tables.
  for(const f of Object.keys(c.__book)){c.__f=f;const h=run('wikiBookNodes(WIKI_BOOK[__f],__f)');
    for(const [,a,b] of h.matchAll(/data-term="([^/]+)\/([^"]+)"/g))assert(c.__book[a].some(x=>x.id===b));
    assert.doesNotMatch(h,/<a [^>]*>[^<]*<a /,f+': no link inside a link');
    for(const s of h.replace(/<table[\s\S]*?<\/table>|<div class="wiki-line">[\s\S]*?<\/div>/g,'').split('<section').slice(1)){const k=[...s.matchAll(/data-term="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(k).size,k.length,f);}}
  console.log('rules-terms: '+n+' tips ok');
})().catch(e=>{console.error(e);process.exit(1);});

// The tip by hand and by finger, on a stand-in page: hover shows it, a tap shows it and the stray mouse move after
// the tap doesn't close it, the second tap follows the link.
{
  const on={},capture={},tip={hidden:true,style:{},setAttribute(){}};
  const el={attrs:{'data-term':'combat-core/bleed'},isConnected:true,classList:{contains:()=>false},closest(){return this;},getAttribute(k){return this.attrs[k]??null;},hasAttribute(k){return k in this.attrs;},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},getBoundingClientRect:()=>({top:300,bottom:320,left:20})};
  const away={closest:()=>null},d={body:{appendChild(){}},documentElement:{clientWidth:390},createElement:()=>tip,addEventListener:(t,f,cap)=>((cap?capture:on)[t]??=[]).push(f)};
  const fire=(t,target,x={})=>{let stop=false,prevented=false;const e={target,...x,preventDefault(){prevented=true;},stopPropagation(){stop=true;}};for(const f of capture[t]||[])f(e);if(!stop)for(const f of on[t]||[])f(e);return prevented;};
  const then=v=>({then(ok){ok(v);return {};}}); // answers at once
  vm.runInNewContext(fs.readFileSync(path.join(root,'js/skill-tip.js'),'utf8'),{document:d,esc:String,clearTimeout(){},setTimeout:f=>{f();return 1;},wikiTermTip:()=>then({name:'Bleed',text:'words',page:'Core p. 96'}),skillTipText:()=>null});
  fire('mouseover',el);assert.equal(tip.hidden,false,'hover shows it');assert.match(tip.innerHTML,/Bleed.*words.*<i>Core p\. 96/);fire('mouseover',away);assert.equal(tip.hidden,true);
  const tap=()=>{fire('pointerdown',el,{pointerType:'touch'});return fire('click',el);};
  assert.equal(tap(),true,'the first tap stays on the page');assert.equal(tip.hidden,false);fire('mouseover',away);assert.equal(tip.hidden,false,'a stray mouse move does not close it');
  assert.equal(tap(),false,'the second tap follows the link');assert.equal(tip.hidden,true);
}
