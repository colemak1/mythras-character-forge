// Site audit fixes before Session Zero (owner-approved, 2026-12-07): errors
// show on the page instead of throwing, failed reads are not shown as empty
// lists, no browser prompt to join, and the Atlas is shelved behind ?atlas=1.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),store=new Map();
let passed=0;const test=async(n,f)=>{await f();passed++;console.log('PASS '+n);};
const els=new Map(),el=id=>{if(!els.has(id))els.set(id,{id,value:'',innerHTML:'',focus(){this.focused=true;}});return els.get(id);};
const ctx={console,URL,URLSearchParams,Date,Map,Set,WeakMap,WeakSet,Promise,setTimeout:(f)=>{f();return 0;},clearTimeout(){},setInterval:()=>0,clearInterval(){},
 localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
 document:{getElementById:id=>el(id),querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){},body:{classList:{add(){},remove(){},toggle(){}}}},
 location:{hash:'#/',search:'',pathname:'/',origin:'https://example.test'},
 supabase:{createClient:()=>({from:(...a)=>ctx.__from(...a),auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}}})},
 requestAnimationFrame(){},confirm:()=>true,prompt:()=>{throw new Error('no browser prompt');},alert:()=>{throw new Error('no browser alert');}};
ctx.window=ctx;ctx.scrollTo=()=>{};ctx.addEventListener=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','messages','wiki-data','wiki','atlas-lore','atlas','sitota','render','router','play','app']){
 let src=fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');
 if(name==='app')src=src.replace(/boot\(\);\s*$/,'');
 vm.runInContext(src,ctx,{filename:name+'.js'});
}
const run=s=>vm.runInContext(s,ctx);run('render=()=>{};loadCampaignsUnified=()=>{};');
(async()=>{
await test('showError exists and shows on the page in view (it was called but never defined)',()=>{
 assert.equal(run('typeof showError'),'function');
 run('APPVIEW="character";BUILDER_MSG=null;showError("x1")');assert.equal(run('BUILDER_MSG'),'x1');
 run('APPVIEW="play";PM_MSG=null;showError("x2")');assert.equal(run('PM_MSG'),'x2');
 run('APPVIEW="library";CAMP_MSG=null;showError("x3")');assert.equal(run('CAMP_MSG'),'x3');
 run('APPVIEW="menu";MENU_MSG=null;showError("x4")');assert.equal(run('MENU_MSG'),'x4');
});
await test('a portrait of the wrong type says why instead of throwing',async()=>{
 run('APPVIEW="character";BUILDER_MSG=null;');
 await run('APP.setPortrait({files:[{type:"image/gif",size:10}],value:"x"})');
 assert.match(run('BUILDER_MSG'),/JPEG, PNG, or WebP/);
});
await test('a failed members or homebrew read throws; homebrew shows the error with Retry',async()=>{
 const fail={data:null,error:{message:'network down'}};
 ctx.__from=()=>{const q={select:()=>q,eq:()=>q,order:async()=>fail,then:(r)=>r(fail)};return q;};run('AUTH_USER={id:"u1"};MOCK_AUTH=false;');
 await assert.rejects(()=>run('cloudFetchMembers("c1")'),e=>e.message==='network down');
 await assert.rejects(()=>run('cloudFetchCustomContent("c1")'),e=>e.message==='network down');
 await run('refreshCustomContent("c1")');
 assert.deepEqual(JSON.parse(run('JSON.stringify(CUSTOM_CONTENT_CACHE.c1)')),[]);
 const h=run('homebrewHTML({id:"c1"})');assert.match(h,/Homebrew could not be loaded: network down/);assert.match(h,/refreshCustomContent\('c1'\)">Retry/);
 run('AUTH_USER=null;');
});
await test('messages before their migration runs ask for the server update, not a raw error',()=>{
 assert.equal(run('msgServerMissing({code:"42P01",message:\'relation "public.conversations" does not exist\'})'),true);
 assert.equal(run('msgServerMissing({code:"PGRST205"})'),true);
 assert.equal(run('msgServerMissing({message:"Failed to fetch"})'),false);
});
await test('Join a campaign on Home goes to the invite-code form, no browser prompt',()=>{
 run('AUTH_USER=null;MOCK_AUTH=true;APPVIEW="menu";APP.homeJoinCampaign()');
 assert.equal(run('APPVIEW'),'campaigns');assert.equal(el('stJoinCode').focused,true);
});
await test('no window.alert or prompt left in the app',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
 assert.doesNotMatch(app,/window\.alert\(|[^.\w]prompt\(/);
});
await test('Atlas shelved: World links go to Start here, empty chapters hidden; ?atlas=1 brings it back',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert(!html.includes('href="#/world/atlas"'),'no Atlas link in the site nav');
 assert.equal(run('worldStartHref()'),'#/world/welcome');assert.equal(run('worldAtlasNavHTML()'),'');
 assert.doesNotMatch(run('sitotaHomeHTML()'),/#\/world\/atlas/);
 assert.deepEqual(JSON.parse(run('JSON.stringify(worldChapters().map(c=>c.id))')),['welcome','places','names']);
 assert.deepEqual(JSON.parse(run('JSON.stringify(parseRoute("#/world"))')),{view:'world',chapterId:'welcome'});
 run('WORLD_CHAPTER="atlas";');assert.doesNotMatch(run('worldHTML()'),/class="atlas/,'a direct atlas link shows a chapter');
 run('location.search="?atlas=1"');
 assert.equal(run('worldStartHref()'),'#/world/atlas');assert.match(run('worldAtlasNavHTML()'),/Atlas &amp; timeline/);
 assert.deepEqual(JSON.parse(run('JSON.stringify(parseRoute("#/world"))')),{view:'world',chapterId:'atlas'});
 run('location.search="";WORLD_CHAPTER="welcome";');
 assert(fs.existsSync(path.join(root,'assets/atlas/atlas-data.json')),'AQ-11 keeps its nation source');
});
console.log(passed+' site audit tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
