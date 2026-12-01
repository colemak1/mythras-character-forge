// AQ-10 co-GMs (docs/architecture/co-gms-20261130.md): the client side. The
// database rules are tested on a real Postgres in tests/db/permissions.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),store=new Map();
const ctx={console,URL,URLSearchParams,Date,Map,Set,WeakMap,setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},
 localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
 document:{getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}},
 location:{hash:'#/',pathname:'/mythras-character-forge/',origin:'https://example.test'},
 supabase:{createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}}})},
 requestAnimationFrame(){},confirm:()=>true};
ctx.window=ctx;ctx.scrollTo=()=>{};ctx.addEventListener=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','wiki-data','wiki','sitota','render','router','play','app']){
 let src=fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');
 if(name==='app')src=src.replace(/boot\(\);\s*$/,'');
 vm.runInContext(src,ctx,{filename:name+'.js'});
}
const run=s=>vm.runInContext(s,ctx);
let passed=0;const test=async(n,fn)=>{await fn();passed++;console.log('PASS '+n);};
// A tiny PostgREST stand-in: campaigns, my membership rows, the GM table and RPCs.
run(`var calls=[],rpcs=[],roles={},campRow={id:"c1",name:"Red",dm_id:"owner",invite_code:"REDCODE",notes:"",created_at:"2026-11-01T00:00:00Z",rules_settings:null};
sb.from=t=>{const q={t,op:"select",filters:{}};calls.push(q);const api={
 select(){return api;},eq(k,v){q.filters[k]=v;return api;},order(){return api;},in(){return api;},
 update(f){q.op="update";q.row=f;return api;},delete(){q.op="delete";return api;},
 upsert(row){q.op="upsert";q.row=row;return Promise.resolve({error:null});},
 maybeSingle(){
  if(t==="campaign_gm_state")return Promise.resolve({data:{session_state:{sessionNotes:"secret"}},error:null});
  if(t==="campaign_members"){const r=roles[q.filters.user_id];return Promise.resolve({data:r?{role:r}:null,error:null});}
  return Promise.resolve({data:JSON.parse(JSON.stringify(campRow)),error:null});},
 then(res,rej){let data=null;
  if(t==="campaigns"&&q.op==="select")data=[JSON.parse(JSON.stringify(campRow))];
  if(t==="campaign_members"&&q.op==="select")data=Object.keys(roles).filter(u=>u===q.filters.user_id).map(u=>({campaign_id:"c1",role:roles[u]}));
  return Promise.resolve({data,error:null}).then(res,rej);}};return api;};
sb.rpc=(fn,args)=>{rpcs.push({fn,args});return Promise.resolve({data:null,error:null});};
render=()=>{};MOCK_AUTH=null;
roles={owner:"dm",cogm:"co_gm",player:"player"};
var members=[{userId:"owner",role:"dm",name:"Gail"},{userId:"cogm",role:"co_gm",name:"Bram"},{userId:"player",role:"player",name:"Cass"}];
function viewAs(id){AUTH_USER={id};const c=JSON.parse(JSON.stringify(campRow));c.my_role=roles[id]||null;
 CAMPAIGN_VIEW={campaign:c,members,chars:[],unassigned:[]};CAMP_MSG=null;return campaignDetailHTML();}`);
(async()=>{
await test('owner, co-GM and player are told apart; without an account you run the campaign',()=>{
 run('AUTH_USER={id:"owner"};');
 assert.equal(run('campIsOwner(campRow)&&campIsGm(campRow)'),true);
 run('AUTH_USER={id:"cogm"};');
 assert.equal(run('campIsOwner(Object.assign({},campRow,{my_role:"co_gm"}))'),false);
 assert.equal(run('campIsGm(Object.assign({},campRow,{my_role:"co_gm"}))'),true);
 run('AUTH_USER={id:"player"};');
 assert.equal(run('campIsGm(Object.assign({},campRow,{my_role:"player"}))'),false);
 run('AUTH_USER=null;');
 assert.equal(run('campIsOwner({dm_id:null})&&campIsGm({dm_id:null})'),true,'local campaigns');
});
await test('the campaign list fills in my role and labels a co-GM',async()=>{
 run('AUTH_USER={id:"cogm"};calls=[];');
 const list=await run('cloudFetchCampaigns()');
 assert.equal(list[0].my_role,'co_gm');
 run('CAMP_CACHE=JSON.parse(JSON.stringify('+JSON.stringify(list)+'));CAMP_MSG=null;');
 const h=run('campaignsHTML()');
 assert.match(h,/>Co-GM</);assert.match(h,/You help run this table/);
});
await test('a co-GM gets the GM notes and tracker; a player never asks for them',async()=>{
 run('AUTH_USER={id:"cogm"};calls=[];');
 assert.equal((await run('loadCampaignRowUnified("c1")')).session_state.sessionNotes,'secret');
 run('AUTH_USER={id:"player"};calls=[];');
 assert.equal((await run('loadCampaignRowUnified("c1")')).session_state,null);
 assert(!run('calls.some(c=>c.t==="campaign_gm_state")'),'no request to the GM table');
 run('AUTH_USER={id:"cogm"};');assert.equal(await run('isDmOfCampaign("c1")'),true,'Play Mode gifts');
 run('AUTH_USER={id:"player"};');assert.equal(await run('isDmOfCampaign("c1")'),false);
});
await test('the owner sees every owner action and can make co-GMs',()=>{
 const h=run('viewAs("owner")');
 assert.match(h,/You are the GM/);
 assert.match(h,/>New code</);assert.match(h,/Delete campaign/);assert.match(h,/Rules &amp; books/);
 assert.match(h,/APP\.setMemberRole\('player','co_gm'\)">Make co-GM/);
 assert.match(h,/APP\.setMemberRole\('cogm','player'\)">Make player/);
 assert.match(h,/APP\.removeMember\('cogm'\)/);assert.match(h,/APP\.transferGm\('cogm'\)/);
 assert.match(h,/>Co-GM</);
 assert.doesNotMatch(h,/APP\.leaveCampaign/,'the owner hands over first');
});
await test('a co-GM runs the session but gets no owner actions',()=>{
 const h=run('viewAs("cogm")');
 assert.match(h,/You are a co-GM/);
 assert.match(h,/Rules &amp; books/);assert.match(h,/id="cmNotesText"/);assert.match(h,/GM tools/);
 assert.match(h,/APP\.removeMember\('player'\)/,'removes players');
 assert.doesNotMatch(h,/APP\.removeMember\('owner'\)/);
 assert.doesNotMatch(h,/>New code</);assert.doesNotMatch(h,/Delete campaign/);
 assert.doesNotMatch(h,/setMemberRole|transferGm/);
 assert.match(h,/APP\.leaveCampaign\(\)/);
});
await test('a player sees the player view and can leave',()=>{
 const h=run('viewAs("player")');
 assert.match(h,/Player view/);
 assert.doesNotMatch(h,/Rules &amp; books|GM tools|removeMember|setMemberRole|>New code</);
 assert.match(h,/APP\.leaveCampaign\(\)/);
});
await test('GM screens and saves let a co-GM in and keep a player out',async()=>{
 run('viewAs("cogm");APPVIEW="campaign";');
 run('APP.editCampaignRules()');assert.equal(run('APPVIEW'),'campaign-setup');
 run('viewAs("player");APPVIEW="campaign";');
 run('APP.editCampaignRules()');assert.equal(run('APPVIEW'),'campaign');
 await run('APP.stepCampaignSession(1)');assert.match(run('CAMP_MSG'),/Only the GM/);
 run('viewAs("cogm");CAMPAIGN_VIEW.campaign.my_role="co_gm";BOARD_TAB="gm";BOARD_CHARS=[];');
 assert.match(run('boardHTML()'),/GM Tools/);
});
await test('owner-only actions call the right RPCs; leaving unassigns my characters first',async()=>{
 run('viewAs("owner");rpcs=[];');
 run('APP.setMemberRole("player","co_gm")');await new Promise(r=>setTimeout(r,0));
 assert.deepEqual(JSON.parse(run('JSON.stringify(rpcs[0])')),{fn:'dm_set_member_role',args:{p_campaign:'c1',p_user:'player',p_role:'co_gm'}});
 run('viewAs("cogm");rpcs=[];APP.setMemberRole("player","co_gm");');
 assert.equal(run('rpcs.length'),0,'a co-GM cannot even try');
 run('viewAs("cogm");calls=[];');await run('cloudLeaveCampaign("c1")');
 const ops=JSON.parse(run('JSON.stringify(calls.map(c=>[c.t,c.op,c.filters]))'));
 assert.deepEqual(ops,[['characters','update',{campaign_id:'c1',owner_id:'cogm'}],['campaign_members','delete',{campaign_id:'c1',user_id:'cogm'}]]);
});
await test('the migration adds the role, the helper, the owner-column guard and the owner-only role RPC',()=>{
 const dir=path.join(root,'supabase/migrations'),f=fs.readdirSync(dir).find(n=>/campaign_co_gms/.test(n));assert(f,'migration file exists');
 const sql=fs.readFileSync(path.join(dir,f),'utf8');
 assert.match(sql,/array\['dm'::text, 'co_gm'::text, 'player'::text\]/);
 assert.match(sql,/create or replace function private\.is_campaign_gm/);
 assert.match(sql,/new\.dm_id is distinct from old\.dm_id or new\.invite_code is distinct from old\.invite_code/);
 assert.match(sql,/create or replace function public\.dm_set_member_role/);
 assert.doesNotMatch(sql,/function public\.(rotate_campaign_invite|dm_transfer_campaign)/,'owner-only RPCs unchanged');
 assert.doesNotMatch(sql,/create policy \w+ on public\.campaign_members/,'no new member policies (no UPDATE)');
 assert.match(sql,/^begin;[\s\S]*commit;/m);
});
console.log(passed+' co-GM tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
