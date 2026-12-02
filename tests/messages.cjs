// AQ-13 campaign messaging (docs/architecture/messaging-20261201.md): the
// client side, js/messages.js. Who can read what is enforced by the database
// and tested on a real Postgres in tests/db/permissions.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),store=new Map();
const ctx={console,URL,URLSearchParams,Date,Map,Set,WeakMap,setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},
 localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
 document:{visibilityState:'visible',activeElement:null,getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],
  addEventListener(){},removeEventListener(){}},
 location:{hash:'#/',pathname:'/mythras-character-forge/',origin:'https://example.test'},
 supabase:{createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}}})},
 requestAnimationFrame(){},confirm:()=>true};
ctx.window=ctx;ctx.scrollTo=()=>{};ctx.addEventListener=()=>{};ctx.removeEventListener=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','messages','wiki-data','wiki','sitota','render','router','play','app']){
 let src=fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');
 if(name==='app')src=src.replace(/boot\(\);\s*$/,'');
 vm.runInContext(src,ctx,{filename:name+'.js'});
}
const run=s=>vm.runInContext(s,ctx);
let passed=0;const test=async(n,fn)=>{await fn();passed++;console.log('PASS '+n);};
const tick=()=>new Promise(r=>setTimeout(r,0));
// A small PostgREST + Realtime stand-in.
run(`var calls=[],rpcs=[],channels=[],removed=0,inserted=[];
var convRows=[
 {id:"g1",campaign_id:"c1",is_group:true,name:"The <b>watch</b>",created_by:"bram",created_at:"2026-12-01T09:00:00Z",updated_at:"2026-12-01T10:00:00Z",
  conversation_members:[{user_id:"bram"},{user_id:"cass"},{user_id:"gail"}]},
 {id:"d1",campaign_id:"c1",is_group:false,name:"",created_by:"bram",created_at:"2026-12-01T08:00:00Z",updated_at:"2026-12-01T11:00:00Z",
  conversation_members:[{user_id:"bram"},{user_id:"cass"}]}];
var unreadRows=[{conversation_id:"g1",unread:2},{conversation_id:"d1",unread:0}];
var msgRows=[{id:"m1",conversation_id:"d1",sender_id:"cass",body:"<img src=x onerror=alert(1)>",created_at:"2026-12-01T11:00:00Z"}];
sb.from=t=>{const q={t,op:"select",filters:{}};calls.push(q);const api={
 select(){return api;},eq(k,v){q.filters[k]=v;return api;},gt(k,v){q.gt=[k,v];return api;},order(){return api;},limit(){return api;},
 insert(row){q.op="insert";q.row=row;inserted.push(row);return api;},update(f){q.op="update";q.row=f;return api;},
 single(){return Promise.resolve({data:Object.assign({id:"new"+inserted.length,created_at:"2026-12-01T12:00:00Z"},q.row),error:null});},
 then(res,rej){let data=null;
  if(t==="conversations"&&q.op==="select")data=JSON.parse(JSON.stringify(convRows)).filter(c=>c.campaign_id===q.filters.campaign_id);
  if(t==="messages"&&q.op==="select")data=msgRows.filter(m=>m.conversation_id===q.filters.conversation_id).slice().reverse();
  return Promise.resolve({data,error:null}).then(res,rej);}};return api;};
sb.rpc=(fn,args)=>{rpcs.push({fn,args});
 if(fn==="campaign_unread_counts")return Promise.resolve({data:unreadRows,error:null});
 if(fn==="create_dm_conversation")return Promise.resolve({data:"d1",error:null});
 if(fn==="create_group_conversation")return Promise.resolve({data:"g1",error:null});
 return Promise.resolve({data:null,error:null});};
sb.channel=name=>{const ch={name,handlers:[],on(ev,f,cb){ch.handlers.push({f,cb});return ch;},subscribe(cb){ch.status=cb;cb("SUBSCRIBED");return ch;}};channels.push(ch);return ch;};
sb.removeChannel=()=>{removed++;};
render=()=>{};MOCK_AUTH=null;
var members=[{userId:"gail",role:"dm",name:"Gail"},{userId:"bram",role:"player",name:"Bram"},{userId:"cass",role:"player",name:"Cass"},{userId:"dov",role:"co_gm",name:"Dov"}];
var campRow={id:"c1",name:"Red",dm_id:"gail",invite_code:"REDCODE",notes:"",created_at:"2026-11-01T00:00:00Z",rules_settings:null,my_role:"player"};
function viewAs(id){AUTH_USER={id};CAMPAIGN_VIEW={campaign:Object.assign({},campRow),members,chars:[],unassigned:[]};CAMP_MSG=null;return campaignDetailHTML();}`);
(async()=>{
await test('signed out (local campaigns) there is no messages panel or button',()=>{
 run('AUTH_USER=null;CAMPAIGN_VIEW={campaign:{id:"c1",name:"Red",dm_id:null,created_at:"2026-11-01T00:00:00Z"},members:[],chars:[],unassigned:[]};');
 const h=run('campaignDetailHTML()');
 assert.doesNotMatch(h,/cmMsgs|msgJump/);
 assert.equal(run('msgPanelHTML()'),'');
});
await test('signed in, the campaign page has the Messages panel and a header button to it',()=>{
 const h=run('viewAs("bram")');
 assert.match(h,/id="cmMsgs"/);assert.match(h,/onclick="msgJump\(\)">Messages/);
 assert.match(h,/not even the GM/);
});
await test('opening the campaign subscribes to new messages and loads the list with unread counts',async()=>{
 run('viewAs("bram");msgAttach("c1");');await tick();await tick();
 assert.equal(run('channels.length'),1);
 assert.equal(run('MSG.live'),true);
 assert.equal(run('MSG.convs.length'),2);
 assert.equal(run('MSG.convs[0].id'),'d1','newest activity first');
 assert.equal(run('msgUnreadTotal()'),2);
 assert(run('rpcs.some(r=>r.fn==="campaign_unread_counts"&&r.args.p_campaign==="c1")'));
 const h=run('msgInnerHTML()');
 assert.match(h,/<b>Cass<\/b>/,'a 1:1 is named after the other person');
 assert.match(h,/The &lt;b&gt;watch&lt;\/b&gt;/,'group names are escaped');
 assert.match(h,/3 people/);
 assert.match(h,/class="st-msg-badge">2</);
 assert.match(run('msgHeadButtonHTML()'),/>2<span class="st-sr"> unread/);
});
await test('re-rendering the page keeps the same connection',()=>{
 run('msgAttach("c1");msgAttach("c1");');
 assert.equal(run('channels.length'),1);
});
await test('opening a 1:1 loads its messages, escapes them and marks it read',async()=>{
 await run('msgOpen("d1")');
 const h=run('msgInnerHTML()');
 assert.match(h,/&lt;img src=x onerror=alert\(1\)&gt;/);assert.doesNotMatch(h,/<img/);
 assert.match(h,/All messages/);assert.match(h,/id="cmMsgText"/);
 assert(run('rpcs.some(r=>r.fn==="mark_conversation_read"&&r.args.p_conv==="d1")'));
});
await test('sending inserts as yourself, clears the draft and shows the message once',async()=>{
 run('msgDraft("  On my way  ");');
 await run('msgSend()');
 assert.deepEqual(JSON.parse(run('JSON.stringify(inserted.at(-1))')),{conversation_id:'d1',sender_id:'bram',body:'On my way'});
 assert.equal(run('MSG.draft'),'');
 const id=run('MSG.msgs.d1.at(-1).id');
 run('msgOnInsert(Object.assign({},MSG.msgs.d1.at(-1)))');
 assert.equal(run('MSG.msgs.d1.filter(m=>m.id==="'+id+'").length'),1,'the realtime echo is not drawn twice');
 run('msgDraft("   ");');await run('msgSend()');
 assert.equal(run('inserted.length'),1,'blank messages are not sent');
});
await test('a new message in the open thread is shown and read; elsewhere it raises the unread count',()=>{
 run('rpcs=[];msgOnInsert({id:"m9",conversation_id:"d1",sender_id:"cass",body:"Hurry",created_at:"2026-12-01T12:05:00Z"})');
 assert.equal(run('MSG.msgs.d1.at(-1).body'),'Hurry');
 assert.equal(run('MSG.unread.d1'),0);
 assert(run('rpcs.some(r=>r.fn==="mark_conversation_read")'));
 run('msgOnInsert({id:"m10",conversation_id:"g1",sender_id:"gail",body:"Session moved",created_at:"2026-12-01T12:06:00Z"})');
 assert.equal(run('MSG.unread.g1'),3);
 assert.equal(run('MSG.convs[0].id'),'g1','it moves to the top');
 run('msgOnInsert({id:"m11",conversation_id:"g1",sender_id:"bram",body:"From my phone",created_at:"2026-12-01T12:07:00Z"})');
 assert.equal(run('MSG.unread.g1'),3,'your own messages from another device are not unread');
});
await test('a message from a conversation not in the list fetches the list again',async()=>{
 run('calls=[];msgOnInsert({id:"m12",conversation_id:"zz",sender_id:"cass",body:"New group",created_at:"2026-12-01T12:08:00Z"})');
 await new Promise(r=>setTimeout(r,450));
 assert(run('calls.some(c=>c.t==="conversations")'));
});
await test('reconnecting catches up: list again, and only newer messages in the open thread',async()=>{
 run('calls=[];channels[0].status("CHANNEL_ERROR");');
 assert.equal(run('MSG.live'),false);
 run('channels[0].status("SUBSCRIBED");');await tick();await tick();await tick();
 assert(run('calls.some(c=>c.t==="conversations")'));
 assert.equal(run('calls.find(c=>c.t==="messages").gt[0]'),'created_at');
});
await test('the DM picker lists everyone else; picking starts (or reuses) the 1:1',async()=>{
 run('msgMode("dm")');
 const h=run('msgInnerHTML()');
 assert.match(h,/Gail/);assert.match(h,/Dov/);assert.match(h,/Co-GM/);assert.doesNotMatch(h,/msgStartDm\('bram'\)/);
 await run('msgStartDm("cass")');
 assert(run('rpcs.some(r=>r.fn==="create_dm_conversation"&&r.args.p_user==="cass"&&r.args.p_campaign==="c1")'));
 assert.equal(run('MSG.open'),'d1');
});
await test('a new group needs a name and someone else; it is created through the RPC',async()=>{
 run('msgMode("group")');
 assert.match(run('msgInnerHTML()'),/id="cmMsgGroupGo" disabled/);
 run('msgGroupName("Night watch");msgTogglePick("cass",true);msgTogglePick("dov",true);msgTogglePick("dov",false);');
 assert.doesNotMatch(run('msgInnerHTML()'),/id="cmMsgGroupGo" disabled/);
 await run('msgCreateGroup()');
 const r=JSON.parse(run('JSON.stringify(rpcs.find(r=>r.fn==="create_group_conversation").args)'));
 assert.deepEqual(r,{p_campaign:'c1',p_name:'Night watch',p_members:['cass']});
 assert.equal(run('MSG.open'),'g1');
});
await test('a group thread shows senders, rename and member changes',async()=>{
 const h=run('msgInnerHTML()');
 assert.match(h,/Group settings/);assert.match(h,/>Leave</);assert.match(h,/msgGroupMember\('dov','add'\)/);
 assert.match(h,/msgGroupMember\('cass','remove'\)/);
 run('MSG.rename="  Day watch ";calls=[];');await run('msgRename()');
 const upd=run('calls.find(c=>c.t==="conversations"&&c.op==="update")');
 assert.equal(upd.row.name,'Day watch');assert.equal(upd.filters.id,'g1');
 run('rpcs=[];');await run('msgGroupMember("bram","remove")');
 assert(run('rpcs.some(r=>r.fn==="manage_group_member"&&r.args.p_action==="remove"&&r.args.p_user==="bram")'));
 assert.equal(run('MSG.mode'),'list','leaving goes back to the list');
});
await test('leaving the campaign page closes the connection',()=>{
 run('APPVIEW="campaigns";msgDetach();');
 assert.equal(run('MSG.campaignId'),null);assert.equal(run('removed'),1);
 run('msgDetach();');assert.equal(run('removed'),1,'only once');
});
console.log(passed+' messages tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
