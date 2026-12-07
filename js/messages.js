/* Campaign messaging (AQ-13, docs/architecture/messaging-20261201.md).
   1:1 conversations and named group chats inside a campaign, signed in only.
   Strict privacy is enforced by the database (only the people in a
   conversation read or write it, GMs included); this file is the panel on
   the campaign page.

   New messages arrive through Supabase Realtime (INSERT on public.messages,
   which RLS limits to members). Whenever the connection (re)joins, the tab
   comes back into view or the device comes back online, the list and the open
   thread are fetched again, so nothing sent while away is missed. Without a
   live connection the panel polls every 30 seconds.

   The panel renders into its own element (#cmMsgs) so a new message never
   rebuilds the page or wipes what is being typed. */
const MSG_MAX=4000,MSG_PAGE=100;
const MSG={campaignId:null,convs:null,unread:{},msgs:{},open:null,mode:"list",draft:"",groupName:"",groupPick:{},
 rename:null,busy:false,err:"",live:false,sub:null,poll:null,listTimer:null,seq:0};

function msgActive(){return typeof cloudActive==="function"&&cloudActive()&&!!(AUTH_USER&&AUTH_USER.id);}
function msgMe(){return AUTH_USER&&AUTH_USER.id;}
function msgPeople(){return (CAMPAIGN_VIEW&&CAMPAIGN_VIEW.members)||[];}
function msgNameOf(uid){
 if(uid===msgMe())return "You";
 const m=msgPeople().find(p=>p.userId===uid);return m?m.name:"Former member";
}
function msgConv(id){return (MSG.convs||[]).find(c=>c.id===id)||null;}
function msgOthers(c){return (c.members||[]).map(m=>m.user_id).filter(u=>u!==msgMe());}
function msgTitle(c){
 if(!c)return "";
 if(c.is_group)return c.name||"Group";
 const o=msgOthers(c);return o.length?msgNameOf(o[0]):"Just you";
}
function msgUnreadTotal(){return Object.values(MSG.unread).reduce((a,n)=>a+(n||0),0);}
function msgWhen(iso){
 const d=new Date(iso);if(isNaN(d))return "";
 const now=new Date();
 if(d.toDateString()===now.toDateString())return d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
 return d.toLocaleDateString([],{month:"short",day:"numeric"})+" "+d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
}
function msgSortConvs(){if(MSG.convs)MSG.convs.sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)));}

/* ---------- data ---------- */
async function msgLoadList(){
 const cid=MSG.campaignId;if(!cid||!msgActive())return;
 const seq=++MSG.seq;
 try{
  const [{data,error},counts]=await Promise.all([
   sb.from("conversations").select("id,campaign_id,is_group,name,created_by,created_at,updated_at,conversation_members(user_id,last_read_at)")
     .eq("campaign_id",cid).order("updated_at",{ascending:false}),
   sb.rpc("campaign_unread_counts",{p_campaign:cid})
  ]);
  if(error)throw error;
  if(seq!==MSG.seq||cid!==MSG.campaignId)return;
  MSG.convs=(data||[]).map(c=>({...c,members:c.conversation_members||[]}));msgSortConvs();
  const un={};((counts&&counts.data)||[]).forEach(r=>{un[r.conversation_id]=r.unread||0;});
  if(MSG.open&&MSG.mode==="thread")un[MSG.open]=0;
  MSG.unread=un;
  if(MSG.open&&!msgConv(MSG.open)){MSG.open=null;MSG.mode="list";}
  MSG.err="";
 }catch(e){if(seq===MSG.seq)MSG.err=msgServerMissing(e)?"Messages need an update on the server first. Ask the site owner to run it.":"Could not load messages: "+(e&&e.message||"unknown error");}
 msgRender();
}
function msgLoadListSoon(){clearTimeout(MSG.listTimer);MSG.listTimer=setTimeout(msgLoadList,400);}
async function msgLoadThread(id,{newer}={}){
 const have=MSG.msgs[id]||[];
 let q=sb.from("messages").select("id,conversation_id,sender_id,body,created_at").eq("conversation_id",id);
 if(newer&&have.length)q=q.gt("created_at",have[have.length-1].created_at);
 const {data,error}=await q.order("created_at",{ascending:false}).limit(MSG_PAGE);
 if(error)throw error;
 msgMerge(id,(data||[]).reverse(),!newer);
}
function msgMerge(id,rows,replace){
 const list=replace?[]:(MSG.msgs[id]||[]).slice();
 const seen=new Set(list.map(m=>m.id));
 rows.forEach(m=>{if(!seen.has(m.id)){seen.add(m.id);list.push(m);}});
 list.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
 MSG.msgs[id]=list;
}
function msgMarkRead(id){
 MSG.unread[id]=0;
 sb.rpc("mark_conversation_read",{p_conv:id}).then(()=>{},()=>{});
}
// Catch up after a reconnect, a return to the tab or coming back online.
async function msgSync(){
 if(!MSG.campaignId||!msgActive())return;
 await msgLoadList();
 const id=MSG.open;
 if(id&&MSG.mode==="thread"){
  try{await msgLoadThread(id,{newer:true});msgMarkRead(id);msgRender({log:true});}catch(e){}
 }
}

/* ---------- realtime ---------- */
function msgOnInsert(m){
 if(!m||!m.conversation_id)return;
 const c=msgConv(m.conversation_id);
 if(!c){msgLoadListSoon();return;} // a new conversation, or another campaign's
 c.updated_at=m.created_at;msgSortConvs();
 const watching=MSG.open===c.id&&MSG.mode==="thread"&&document.visibilityState!=="hidden";
 if(MSG.open===c.id)msgMerge(c.id,[m],false);
 if(watching){if(m.sender_id!==msgMe())msgMarkRead(c.id);msgRender({log:true});return;}
 if(m.sender_id!==msgMe())MSG.unread[c.id]=(MSG.unread[c.id]||0)+1;
 msgRender();
}
function msgVis(){if(document.visibilityState==="visible")msgSync();}
function msgOnline(){msgSync();}
function msgSubscribe(){
 msgUnsubscribeChannel();
 MSG.sub=sb.channel("msgs-"+MSG.campaignId+"-"+Date.now())
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},p=>msgOnInsert(p&&p.new))
  .subscribe(status=>{
   const was=MSG.live;MSG.live=(status==="SUBSCRIBED");if(MSG.live)MSG.joined=true;
   if(MSG.live&&!was)msgSync();      // first join and every rejoin after a drop
   if(was!==MSG.live)msgRenderStatus();
  });
}
// Before 20261203120000_campaign_messaging.sql runs, the tables and RPCs are missing.
function msgServerMissing(e){return !!e&&(["42P01","PGRST205","PGRST202","42883"].includes(e.code)||/does not exist|could not find the (table|function)/i.test(String(e.message||"")));}
function msgUnsubscribeChannel(){if(MSG.sub){try{sb.removeChannel(MSG.sub);}catch(e){}MSG.sub=null;}MSG.live=false;}

/* ---------- lifecycle (render.js calls msgDetach when the campaign page closes) ---------- */
function msgAttach(campaignId){
 if(!msgActive()||!campaignId){msgDetach();return;}
 if(MSG.campaignId!==campaignId){
  msgDetach();
  Object.assign(MSG,{campaignId,joined:false,convs:null,unread:{},msgs:{},open:null,mode:"list",draft:"",groupName:"",groupPick:{},rename:null,err:""});
  msgSubscribe();
  document.addEventListener("visibilitychange",msgVis);
  window.addEventListener("online",msgOnline);
  MSG.poll=setInterval(()=>{if(!MSG.live)msgSync();},30000);
  msgLoadList();
 }
 msgRender();
}
function msgDetach(){
 if(!MSG.campaignId)return;
 msgUnsubscribeChannel();
 clearInterval(MSG.poll);MSG.poll=null;clearTimeout(MSG.listTimer);
 document.removeEventListener("visibilitychange",msgVis);
 window.removeEventListener("online",msgOnline);
 MSG.campaignId=null;MSG.seq++;
}

/* ---------- HTML ---------- */
// The panel shell, part of the campaign page. Its inside is filled by msgRender.
function msgPanelHTML(){
 if(!msgActive())return "";
 return '<section class="st-cm-panel st-msg" id="cmMsgs" aria-labelledby="cmMsgsH">'+msgInnerHTML()+'</section>';
}
// The header button: jumps to the panel (it sits below the party on a phone).
function msgHeadButtonHTML(){
 if(!msgActive())return "";
 const n=msgUnreadTotal();
 return '<button type="button" class="st-btn st-msg-jump" onclick="msgJump()">Messages'
  +'<span class="st-msg-badge" id="cmMsgBadge"'+(n?'':' hidden')+'>'+n+'<span class="st-sr"> unread</span></span></button>';
}
function msgJump(){const el=document.getElementById("cmMsgs");if(el){el.scrollIntoView({behavior:"smooth",block:"start"});}}
function msgStatusHTML(){
 return '<span class="st-msg-live'+(MSG.live?' on':'')+'" id="cmMsgLive" title="'+(MSG.live?'Live: new messages appear as they are sent':'Not live: checking for new messages every 30 seconds')+'">'
  +(MSG.live?'Live':MSG.joined?'Reconnecting':'Connecting')+'</span>';
}
function msgInnerHTML(){
 let h='<div class="st-cm-sechead"><h2 id="cmMsgsH">Messages</h2>'+msgStatusHTML()+'</div>';
 if(MSG.err)h+='<p class="st-msg-err" role="alert">'+esc(MSG.err)+'</p>';
 if(MSG.mode==="thread"&&msgConv(MSG.open))return h+msgThreadHTML(msgConv(MSG.open));
 if(MSG.mode==="dm")return h+msgPickDmHTML();
 if(MSG.mode==="group")return h+msgNewGroupHTML();
 return h+msgListHTML();
}
function msgListHTML(){
 let h='<div class="st-cm-row st-msg-new"><button type="button" class="st-btn st-btn-sm" onclick="msgMode(\'dm\')">New message</button>'
  +'<button type="button" class="st-btn st-btn-sm" onclick="msgMode(\'group\')">New group</button></div>';
 if(MSG.convs===null)return h+'<p class="st-cm-fine">Loading&hellip;</p>'+msgPrivacyHTML();
 if(!MSG.convs.length)return h+'<p class="st-cm-fine">No conversations yet. Message anyone in this campaign, or start a group.</p>'+msgPrivacyHTML();
 h+='<ul class="st-msg-list">'+MSG.convs.map(c=>{
  const n=MSG.unread[c.id]||0,title=msgTitle(c);
  const sub=c.is_group?(c.members.length+' people'):'1:1';
  return '<li><button type="button" class="st-msg-conv'+(n?' unread':'')+'" onclick="msgOpen(\''+jsq(c.id)+'\')">'
   +'<span class="st-cm-av" aria-hidden="true">'+(c.is_group?'#':esc(campInitial(title)))+'</span>'
   +'<span class="st-msg-conv-t"><b>'+esc(title)+'</b><span>'+esc(sub)+' &middot; '+esc(msgWhen(c.updated_at))+'</span></span>'
   +(n?'<span class="st-msg-badge">'+n+'<span class="st-sr"> unread</span></span>':'')+'</button></li>';
 }).join('')+'</ul>';
 return h+msgPrivacyHTML();
}
function msgPrivacyHTML(){return '<p class="st-cm-fine">Only the people in a conversation can read it, not even the GM.</p>';}
function msgBackHTML(){return '<button type="button" class="st-cm-back st-msg-back" onclick="msgMode(\'list\')">'+campIcon('back')+'All messages</button>';}
function msgPickDmHTML(){
 const others=msgPeople().filter(p=>p.userId&&p.userId!==msgMe());
 let h=msgBackHTML()+'<p class="st-cm-label">Message someone</p>';
 if(!others.length)return h+'<p class="st-cm-fine">Nobody else has joined this campaign yet. Share the invite code first.</p>';
 return h+'<ul class="st-msg-list">'+others.map(p=>'<li><button type="button" class="st-msg-conv" '+(MSG.busy?'disabled ':'')+'onclick="msgStartDm(\''+jsq(p.userId)+'\')">'
  +'<span class="st-cm-av" aria-hidden="true">'+esc(campInitial(p.name))+'</span><span class="st-msg-conv-t"><b>'+esc(p.name)+'</b><span>'
  +(p.role==="dm"?'GM':p.role==="co_gm"?'Co-GM':'Player')+'</span></span></button></li>').join('')+'</ul>';
}
function msgMemberChecksHTML(people,prefix){
 return '<fieldset class="st-msg-pick"><legend class="st-cm-label">Who is in it</legend>'+people.map(p=>{
  const id=prefix+p.userId.replace(/[^a-z0-9]/gi,'');
  return '<label for="'+id+'"><input type="checkbox" id="'+id+'" '+(MSG.groupPick[p.userId]?'checked ':'')
   +'onchange="msgTogglePick(\''+jsq(p.userId)+'\',this.checked)"> '+esc(p.name)+'</label>';
 }).join('')+'</fieldset>';
}
function msgNewGroupHTML(){
 const others=msgPeople().filter(p=>p.userId&&p.userId!==msgMe());
 let h=msgBackHTML();
 if(!others.length)return h+'<p class="st-cm-fine">Nobody else has joined this campaign yet. Share the invite code first.</p>';
 const ready=MSG.groupName.trim()&&Object.values(MSG.groupPick).some(Boolean);
 return h+'<label class="st-cm-label" for="cmMsgGroupName">Group name</label>'
  +'<input id="cmMsgGroupName" type="text" maxlength="80" placeholder="For example, The night watch" value="'+esc(MSG.groupName)+'" oninput="msgGroupName(this.value)">'
  +msgMemberChecksHTML(others,'cmMsgG')
  +'<div class="st-cm-row"><button type="button" class="st-btn st-btn-primary" id="cmMsgGroupGo" '+(ready&&!MSG.busy?'':'disabled ')+'onclick="msgCreateGroup()">Create group</button></div>'
  +'<p class="st-cm-fine">You are in it too. Anyone in the group can rename it and add or remove people.</p>';
}
function msgThreadHTML(c){
 let h=msgBackHTML()+'<div class="st-msg-head"><h3>'+esc(msgTitle(c))+'</h3>';
 if(c.is_group){
  const names=c.members.map(m=>msgNameOf(m.user_id));
  h+='<p class="st-cm-fine">'+esc(names.join(', '))+'</p>';
 }
 h+='</div>';
 if(c.is_group)h+=msgGroupToolsHTML(c);
 h+='<div class="st-msg-log" id="cmMsgLog" role="log" aria-live="polite" aria-label="Messages with '+esc(msgTitle(c))+'">'+msgLogHTML(c.id)+'</div>';
 h+='<div class="st-msg-compose"><label class="st-sr" for="cmMsgText">Message</label>'
  +'<textarea id="cmMsgText" rows="2" maxlength="'+MSG_MAX+'" placeholder="Write a message" oninput="msgDraft(this.value)" onkeydown="msgKey(event)">'+esc(MSG.draft)+'</textarea>'
  +'<button type="button" class="st-btn st-btn-primary" id="cmMsgSend" onclick="msgSend()"'+(MSG.busy?' disabled':'')+'>Send</button></div>'
  +'<p class="st-cm-fine st-msg-hint">Enter sends; Shift+Enter starts a new line.</p>';
 return h;
}
function msgGroupToolsHTML(c){
 const inIt=new Set(c.members.map(m=>m.user_id));
 const addable=msgPeople().filter(p=>p.userId&&!inIt.has(p.userId));
 let h='<details class="st-msg-tools"><summary>Group settings</summary>'
  +'<label class="st-cm-label" for="cmMsgRename">Group name</label><div class="st-cm-row">'
  +'<input id="cmMsgRename" type="text" maxlength="80" value="'+esc(MSG.rename!==null?MSG.rename:c.name)+'" oninput="MSG.rename=this.value">'
  +'<button type="button" class="st-btn st-btn-sm" onclick="msgRename()">Rename</button></div>'
  +'<p class="st-cm-label">People</p><ul class="st-msg-people">'+c.members.map(m=>{
   const me=m.user_id===msgMe();
   return '<li><span>'+esc(msgNameOf(m.user_id))+'</span><button type="button" class="st-btn st-btn-sm'+(me?' st-btn-danger':'')+'" '
    +'onclick="if(stTwoTap(this,\'Sure?\'))msgGroupMember(\''+jsq(m.user_id)+'\',\'remove\')">'+(me?'Leave':'Remove')+'</button></li>';
  }).join('')+'</ul>';
 if(addable.length)h+='<p class="st-cm-label">Add someone</p><ul class="st-msg-people">'+addable.map(p=>'<li><span>'+esc(p.name)+'</span>'
  +'<button type="button" class="st-btn st-btn-sm" onclick="msgGroupMember(\''+jsq(p.userId)+'\',\'add\')">Add</button></li>').join('')+'</ul>';
 return h+'</details>';
}
function msgLogHTML(id){
 const list=MSG.msgs[id];
 if(!list)return '<p class="st-cm-fine">Loading&hellip;</p>';
 if(!list.length)return '<p class="st-cm-fine st-msg-empty">No messages yet. Say hello.</p>';
 const group=!!(msgConv(id)&&msgConv(id).is_group);
 return list.map(m=>{
  const mine=m.sender_id===msgMe();
  return '<div class="st-msg-m'+(mine?' mine':'')+'">'+(group&&!mine?'<b class="st-msg-who">'+esc(msgNameOf(m.sender_id))+'</b>':'')
   +'<p>'+esc(m.body)+'</p><time datetime="'+esc(m.created_at)+'">'+esc(msgWhen(m.created_at))+'</time></div>';
 }).join('');
}

/* ---------- drawing ---------- */
function msgRender(opts){
 const box=document.getElementById("cmMsgs");
 msgRenderBadge();
 if(!box)return;
 const log=document.getElementById("cmMsgLog");
 if(opts&&opts.log&&log){
  const atEnd=log.scrollHeight-log.scrollTop-log.clientHeight<40;
  log.innerHTML=msgLogHTML(MSG.open);
  if(atEnd)log.scrollTop=log.scrollHeight;
  return;
 }
 const focused=document.activeElement&&document.activeElement.id;
 box.innerHTML=msgInnerHTML();
 const nlog=document.getElementById("cmMsgLog");if(nlog)nlog.scrollTop=nlog.scrollHeight;
 if(focused){const el=document.getElementById(focused);if(el&&el.focus)el.focus();}
}
function msgRenderBadge(){
 const b=document.getElementById("cmMsgBadge");if(!b)return;
 const n=msgUnreadTotal();b.hidden=!n;b.innerHTML=n+'<span class="st-sr"> unread</span>';
}
function msgRenderStatus(){const el=document.getElementById("cmMsgLive");if(el)el.outerHTML=msgStatusHTML();}

/* ---------- actions ---------- */
function msgMode(m){MSG.mode=m;MSG.err="";if(m==="list"){MSG.open=null;MSG.rename=null;}if(m==="group"){MSG.groupName="";MSG.groupPick={};}msgRender();}
function msgDraft(v){MSG.draft=v;}
function msgGroupName(v){MSG.groupName=v;msgGroupReady();}
function msgTogglePick(uid,on){MSG.groupPick[uid]=!!on;msgGroupReady();}
function msgGroupReady(){
 const go=document.getElementById("cmMsgGroupGo");
 if(go)go.disabled=MSG.busy||!(MSG.groupName.trim()&&Object.values(MSG.groupPick).some(Boolean));
}
function msgKey(e){if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();msgSend();}}
async function msgOpen(id){
 MSG.open=id;MSG.mode="thread";MSG.draft="";MSG.rename=null;MSG.err="";
 msgRender();
 try{await msgLoadThread(id);msgMarkRead(id);}
 catch(e){MSG.err="Could not load the conversation: "+(e&&e.message||"unknown error");}
 if(MSG.open===id)msgRender();
 const t=document.getElementById("cmMsgText");if(t&&window.matchMedia&&window.matchMedia("(min-width:960px)").matches)t.focus();
}
async function msgRun(fn,fail){
 if(MSG.busy)return null;
 MSG.busy=true;MSG.err="";
 try{return await fn();}
 catch(e){MSG.err=fail+": "+(e&&e.message||"unknown error");msgRender();return null;}
 finally{MSG.busy=false;}
}
async function msgStartDm(uid){
 const id=await msgRun(async()=>{
  const {data,error}=await sb.rpc("create_dm_conversation",{p_campaign:MSG.campaignId,p_user:uid});
  if(error)throw error;return data;
 },"Could not start the conversation");
 if(!id)return;
 await msgLoadList();msgOpen(id);
}
async function msgCreateGroup(){
 const name=MSG.groupName.trim(),picks=Object.keys(MSG.groupPick).filter(k=>MSG.groupPick[k]);
 if(!name||!picks.length)return;
 const id=await msgRun(async()=>{
  const {data,error}=await sb.rpc("create_group_conversation",{p_campaign:MSG.campaignId,p_name:name,p_members:picks});
  if(error)throw error;return data;
 },"Could not create the group");
 if(!id)return;
 await msgLoadList();msgOpen(id);
}
async function msgSend(){
 const id=MSG.open,body=MSG.draft.trim();
 if(!id||!body)return;
 if(body.length>MSG_MAX){MSG.err="A message can be up to "+MSG_MAX+" characters.";msgRender();return;}
 const btn=document.getElementById("cmMsgSend");if(btn)btn.disabled=true;
 const row=await msgRun(async()=>{
  const {data,error}=await sb.from("messages").insert({conversation_id:id,sender_id:msgMe(),body}).select("id,conversation_id,sender_id,body,created_at").single();
  if(error)throw error;return data;
 },"Could not send");
 if(btn)btn.disabled=false;
 if(!row)return;
 MSG.draft="";
 const t=document.getElementById("cmMsgText");if(t)t.value="";
 msgMerge(id,[row],false);
 const c=msgConv(id);if(c){c.updated_at=row.created_at;msgSortConvs();}
 msgRender({log:true});
 if(t)t.focus();
}
async function msgRename(){
 const c=msgConv(MSG.open);if(!c||MSG.rename===null)return;
 const name=MSG.rename.trim();
 if(!name){MSG.err="A group needs a name.";msgRender();return;}
 const ok=await msgRun(async()=>{
  const {error}=await sb.from("conversations").update({name}).eq("id",c.id);
  if(error)throw error;return true;
 },"Could not rename the group");
 if(!ok)return;
 c.name=name;MSG.rename=null;msgRender();
}
async function msgGroupMember(uid,action){
 const c=msgConv(MSG.open);if(!c)return;
 const ok=await msgRun(async()=>{
  const {error}=await sb.rpc("manage_group_member",{p_conv:c.id,p_user:uid,p_action:action});
  if(error)throw error;return true;
 },action==="add"?"Could not add them":"Could not remove them");
 if(!ok)return;
 if(action==="remove"&&uid===msgMe()){MSG.open=null;MSG.mode="list";}
 await msgLoadList();
}
