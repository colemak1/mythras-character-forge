// AQ-12 secret psionics (docs/architecture/secret-psionics-20261201.md, js/psionics.js).
// The phrase is checked on the server only; a matching phrase is never stored as the
// homeland; psionics live outside S (characters.state); the owner edits them, a GM
// sees them read-only, other players see nothing. The database side is in
// tests/db/permissions.cjs.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.resolve(__dirname,'..'),store=new Map();
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
// A stand-in Supabase client: the server knows a test-only phrase.
const TEST_PHRASE='test-only dummy phrase';
const server={unlocked:new Set(),rows:{},asked:[],upserts:[]};
const who=()=>vm.runInContext('AUTH_USER&&AUTH_USER.id',ctx);
function query(table){
 const f={};const q={
  select(){return q;},eq(k,v){f[k]=v;return q;},
  async maybeSingle(){
   if(table==='user_secret_unlocks')return {data:server.unlocked.has(f.user_id)?{feature_key:'psionics'}:null,error:null};
   if(table==='character_secret_data'){const r=server.rows[f.character_id];
    const can=r&&(r.owner===who()||(r.gms||[]).includes(who()));return {data:can?{data:r.data}:null,error:null};}
   return {data:null,error:null};},
  async upsert(row){server.upserts.push({user:who(),row});
   if(!server.unlocked.has(who()))return {error:{message:'new row violates row-level security policy'}};
   server.rows[row.character_id]=Object.assign(server.rows[row.character_id]||{owner:who()},{data:row.data});return {error:null};}
 };return q;}
const client={auth:{signOut:async()=>({}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),getSession:async()=>({data:{session:null}})},
 from:query,
 async rpc(name,args){
  if(name!=='check_secret_unlock')return {data:null,error:null};
  server.asked.push(args.p_phrase);
  if(args.p_phrase==='Offline Isles')return {data:null,error:{message:'Failed to fetch'}};
  if(args.p_phrase==='Unmigrated Isles')return {data:null,error:{code:'PGRST202',message:'Could not find the function public.check_secret_unlock'}};
  const ok=String(args.p_phrase).trim().toLowerCase().replace(/\s+/g,' ')===TEST_PHRASE;
  if(ok)server.unlocked.add(who());
  return {data:ok,error:null};}};
const ctx={console,URL,Date,Map,Set,WeakMap,Promise,setTimeout,clearTimeout,setInterval,clearInterval,
 localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
 document:{getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}},
 location:{hash:'#/'},supabase:{createClient:()=>client},requestAnimationFrame(){},confirm:()=>true};
ctx.window=ctx;ctx.addEventListener=()=>{};ctx.scrollTo=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','render','router','play','psionics','app']){
 let src=read('js/'+name+'.js');if(name==='app')src=src.replace(/boot\(\);\s*$/,'');
 vm.runInContext(src,ctx,{filename:name+'.js'});}
const run=s=>vm.runInContext(s,ctx);run('render=()=>{};saveAutosave=()=>{};');
const tick=()=>new Promise(r=>setTimeout(r,0));
const B='00000000-0000-4000-8000-00000000000b',GM='00000000-0000-4000-8000-00000000000a',C='00000000-0000-4000-8000-00000000000c';
const CHAR='20000000-0000-4000-8000-0000000000b1';
(async()=>{
// Pure parts.
let n=run('psiNormalize({skill:"",pct:"999",powers:[{name:"Mind Touch",notes:7},null],notes:5,extra:1})');
assert.deepEqual(JSON.parse(JSON.stringify(n)),{skill:'Psionics',pct:300,powers:[{name:'Mind Touch',notes:''},{name:'',notes:''}],notes:''});
assert.equal(run('psiNormalize({pct:-4}).pct'),0);assert.equal(run('psiNormalize("x").skill'),'Psionics');
assert.equal(run('psiNormalize({powers:Array(50).fill({name:"x"})}).powers.length'),30);
assert.equal(run('psiHasContent({})'),false);assert.equal(run('psiHasContent({powers:[{name:"Blink"}]})'),true);
for(const t of ['Valeshar','vish\'ka','abc','','x'.repeat(201)])assert.equal(run('psiPhraseCandidate('+JSON.stringify(t)+')'),false,t);
assert.equal(run('psiPhraseCandidate("The Far Isles")'),true);

// Signed out: nothing is asked, the homeland is stored as typed, no card.
run('S=freshState();HOMELAND_OTHER_FOR=null;APP.setHomeland("__other");');
run(`APP.setHomelandOther(${JSON.stringify(TEST_PHRASE)})`);
assert.equal(run('S.concept.homeland'),TEST_PHRASE,'signed out: stored as typed (local only)');
assert.equal(server.asked.length,0);assert.equal(run('psiCardHTML("career")'),'');

// Signed in as B, a saved character of B's.
run(`AUTH_USER={id:"${B}"};S=freshState();S._libId="${CHAR}";S._ownerId="${B}";HOMELAND_OTHER_FOR=null;APP.setHomeland("__other");`);
await tick();
assert.equal(run('psiCardHTML("career")'),'','locked: no card');
assert.equal(run('psiDreamOn()'),false);

// A wrong text is asked about, then stored as the homeland.
run('APP.setHomelandOther("The Far Isles")');
assert.equal(run('S.concept.homeland'),'','not stored until the server answers');
await tick();await tick();
assert.equal(run('S.concept.homeland'),'The Far Isles');assert.equal(run('PSI.unlocked'),false);
// A nation is never sent to the server.
const asked=server.asked.length;run('APP.setHomelandOther("Khor")');assert.equal(server.asked.length,asked);assert.equal(run('S.concept.homeland'),'Khor');
// No answer from the server (offline, an error): the text might be the phrase,
// so it is not stored, and the page says why (site audit, 2026-12-07).
run('BUILDER_MSG=null;APPVIEW="character";APP.setHomelandOther("Offline Isles")');await tick();await tick();
assert.equal(run('S.concept.homeland'),'Khor','an unchecked text is not stored');
assert.match(run('BUILDER_MSG'),/Homeland not saved/);
// Before the migration runs there is no phrase to protect: the text is stored.
run('APP.setHomelandOther("Unmigrated Isles")');await tick();await tick();
assert.equal(run('S.concept.homeland'),'Unmigrated Isles');
run('BUILDER_MSG=null;S.concept.homeland="";');

// The phrase (any case) unlocks, and is never stored as the homeland.
run('APP.setHomeland("__other")');
run(`APP.setHomelandOther(${JSON.stringify('  TEST-only   Dummy phrase ')})`);
await tick();await tick();
assert.equal(run('PSI.unlocked'),true);
assert.equal(run('S.concept.homeland'),'','the phrase is not the homeland');
assert.doesNotMatch(run('JSON.stringify(S)').toLowerCase(),/dummy phrase/,'nowhere in the saved character');

// Unlocked owner: an editable card on the Career step and in Play Mode's Spells tab; the dream is on.
let h=run('psiCardHTML("career")');assert.match(h,/Reaching into the dream/,'loading first');
await tick();
h=run('psiCardHTML("career")');
assert.match(h,/psi-card-dream/);assert.match(h,/id="psiSkill"/);assert.match(h,/Add a power/);
assert.match(run('stepCareer()'),/aria-label="Psionics"/,'the Career step shows it');
run('APPVIEW="character"');assert.equal(run('psiDreamOn()'),true);
run('APPVIEW="play"');assert.equal(run('psiDreamOn()'),true);
run('APPVIEW="campaign"');assert.equal(run('psiDreamOn()'),false);
assert.match(read('js/play.js'),/tab==="magic"\)h\+=\(typeof psiCardHTML==="function"\?psiCardHTML\("play"\)/);

// Editing saves to character_secret_data, never to S.
run('PSIA.pct("55");PSIA.addPower();PSIA.power(0,"name","Mind Touch");PSIA.power(0,"notes","Touch range");PSIA.notes("From the dream")');
assert.equal(run('PSI.rows["'+CHAR+'"].data.pct'),55);
await new Promise(r=>setTimeout(r,700));
const saved=server.upserts.at(-1);assert.equal(saved.row.character_id,CHAR);
assert.deepEqual(saved.row.data,{skill:'Psionics',pct:55,powers:[{name:'Mind Touch',notes:'Touch range',pct:run('effectiveChars().POW')*2}],notes:'From the dream'});
assert.doesNotMatch(run('JSON.stringify(S)'),/Mind Touch/,'not in characters.state');
// Each power has its own value (2026-12-27); a blank value and an older card without one both stay valid.
run('PSIA.power(0,"pct","47")');assert.equal(run('PSI.rows["'+CHAR+'"].data.powers[0].pct'),47);
assert.match(run('psiCardHTML("career")'),/aria-label="Power 1 value %"[^>]*value="47"/);
run('PSIA.power(0,"pct","")');assert.equal(run('"pct" in PSI.rows["'+CHAR+'"].data.powers[0]'),false);
assert.equal(run('psiNormalize({powers:[{name:"x",pct:999}]}).powers[0].pct'),300);
assert.match(run('psiReadOnlyHTML({powers:[{name:"x",pct:47}]})'),/x<\/b> 47%/);
run('PSIA.removePower(0)');assert.equal(run('PSI.rows["'+CHAR+'"].data.powers.length'),0);
run('PSIA.addPower();PSIA.power(0,"name","Mind Touch")');
await new Promise(r=>setTimeout(r,700));

// The campaign GM viewing it: read-only card, no dream.
server.rows[CHAR].gms=[GM];
run(`AUTH_USER={id:"${GM}"};VIEW_ONLY=true;VIEW_ONLY_IS_DM=true;APPVIEW="play";`);
assert.equal(run('psiCardHTML("play")'),'','loading: nothing yet');
await tick();
h=run('psiCardHTML("play")');
assert.match(h,/psi-card-gm/);assert.match(h,/Mind Touch/);assert.match(h,/55%/);assert.doesNotMatch(h,/<input|<textarea|onchange/);
assert.equal(run('psiDreamOn()'),false,'no dream for the GM');
const before=server.upserts.length;run('PSIA.pct("99")');await new Promise(r=>setTimeout(r,700));
assert.equal(server.upserts.length,before,'a GM cannot edit');

// Another player: the server gives no row, so nothing is shown.
run(`AUTH_USER={id:"${C}"};VIEW_ONLY=true;VIEW_ONLY_IS_DM=false;`);
run('psiCardHTML("play")');await tick();
assert.equal(run('psiCardHTML("play")'),'');assert.equal(run('psiDreamOn()'),false);

// Unlocked owner on an unsaved character: told to save first; nothing to edit.
run(`AUTH_USER={id:"${B}"};VIEW_ONLY=false;S=freshState();psiCardHTML("career")`);await tick();
assert.match(run('psiCardHTML("career")'),/once this character has been saved/);

// Secret hygiene: the client never contains the phrase or its hash; the migration stores only a salted hash.
const js=read('js/psionics.js'),sql=read('supabase/migrations/20261202120000_secret_psionics.sql');
assert.doesNotMatch(js,/[0-9a-f]{64}/);
assert.match(sql,/revoke all on public\.secret_unlock_keys from public, anon, authenticated/);
assert.doesNotMatch(sql,/insert into public\.secret_unlock_keys\(feature_key, salt, phrase_hash\)\s*values \('psionics'/i);
assert.match(read('index.html'),/<script src="js\/psionics\.js\?v=[0-9a-f]{10}"><\/script>\n<script src="js\/app\.js/);
assert.doesNotMatch(read('sitota-psionics.css'),/#[0-9a-f]{3,8}\b/i,'no hex colours outside the theme');
assert.match(read('sitota-psionics.css'),/prefers-reduced-motion:reduce/);
console.log('PASS psionics: server-only phrase, never stored as homeland, owner edits, GM reads, players see nothing');
})().catch(e=>{console.error(e);process.exitCode=1;});
