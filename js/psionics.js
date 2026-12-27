// Secret psionics (AQ-12, docs/architecture/secret-psionics-20261201.md).
//
// A player who types the secret phrase into the Homeland "Other" box unlocks
// Psionics for their account. The phrase is checked only on the server
// (check_secret_unlock, supabase/migrations/20261202120000_secret_psionics.sql);
// nothing here knows it, and a phrase that matched is never saved as the
// homeland. A character's psionics live in character_secret_data, not in
// S (characters.state), because other players in a campaign can read
// characters.state. The database lets the owner and the campaign's GMs read
// that row and nobody else.
//
//   - Owner, unlocked: an editable Psionics card on the Career step and at the
//     top of Play Mode's Spells tab, and a dreamlike background on their own
//     character's pages.
//   - Campaign GM viewing the character: the same card, read-only, no
//     background. Other players get no row, so they see nothing.
//   - What a psionic power does is the GM's call (GM-handled): the card records
//     the skill, the powers and notes; it does not roll or spend anything.
const PSI_FEATURE="psionics";
const PSI_LIMITS={skill:60,power:80,powerNotes:400,notes:4000,powers:30,pct:300};
let PSI=psiBlank(null);
function psiBlank(user){return {user,unlocked:false,checked:false,rows:{},timers:{},msg:null};}

// ----- pure parts (tested in tests/psionics.cjs) -----
function psiNormalize(d){
  const o=d&&typeof d==="object"&&!Array.isArray(d)?d:{};
  const s=(v,n)=>typeof v==="string"?v.slice(0,n):"";
  const pct=Math.round(Number(o.pct));
  return {skill:s(o.skill,PSI_LIMITS.skill)||"Psionics",
    pct:Number.isFinite(pct)?Math.max(0,Math.min(PSI_LIMITS.pct,pct)):0,
    powers:(Array.isArray(o.powers)?o.powers:[]).slice(0,PSI_LIMITS.powers)
      .map(p=>{const o={name:s(p&&p.name,PSI_LIMITS.power),notes:s(p&&p.notes,PSI_LIMITS.powerNotes)},v=psiPct(p&&p.pct);if(v!==null)o.pct=v;return o;}),
    notes:s(o.notes,PSI_LIMITS.notes)};
}
// Each power has its own value. Cards saved before 2026-12-27 have one shared value and none here.
function psiPct(v){if(v===undefined||v===null||v==="")return null;const n=Math.round(Number(v));return Number.isFinite(n)?Math.max(0,Math.min(PSI_LIMITS.pct,n)):null;}
function psiStart(){const c=effectiveChars();return (Number(c.POW)||0)*2;}
function psiHasContent(d){const n=psiNormalize(d);return n.pct>0||!!n.notes.trim()||n.powers.some(p=>p.name.trim()||p.notes.trim());}
// Is this text worth asking the server about? Nation names and short text are not.
function psiPhraseCandidate(t){
  const v=String(t||"").trim();
  return v.length>=4&&v.length<=200&&!(typeof homelandNation==="function"&&homelandNation(v));
}

// ----- whose character, and what may be shown -----
function psiState(){
  const uid=(typeof AUTH_USER!=="undefined"&&AUTH_USER&&AUTH_USER.id)||null;
  if(PSI.user!==uid){Object.values(PSI.timers).forEach(clearTimeout);PSI=psiBlank(uid);if(uid)psiLoadUnlock();}
  return PSI;
}
function psiCloud(){return typeof cloudActive==="function"&&cloudActive()&&!!sb;}
function psiOwnChar(){
  return psiCloud()&&!VIEW_ONLY&&(S._ownerId==null||S._ownerId===AUTH_USER.id);
}
async function psiLoadUnlock(){
  const uid=PSI.user;if(!uid||!psiCloud())return;
  let on=false;
  try{
    const {data,error}=await sb.from("user_secret_unlocks").select("feature_key").eq("user_id",uid).eq("feature_key",PSI_FEATURE).maybeSingle();
    on=!error&&!!data;   // before the migration runs the table is missing: stays locked
  }catch(e){}
  if(PSI.user!==uid)return;
  PSI.checked=true;
  if(on&&!PSI.unlocked){PSI.unlocked=true;render();}
}
function psiRow(id){
  const st=psiState();
  if(!st.rows[id]){st.rows[id]={status:"loading",data:null};psiLoadRow(id);}
  return st.rows[id];
}
async function psiLoadRow(id){
  const uid=PSI.user;let row={status:"error",data:null};
  try{
    const {data,error}=await sb.from("character_secret_data").select("data").eq("character_id",id).maybeSingle();
    if(!error)row={status:"ready",data:data?psiNormalize(data.data):null};
  }catch(e){}
  if(PSI.user!==uid||!PSI.rows[id]||PSI.rows[id].status!=="loading")return;
  PSI.rows[id]=row;
  if(typeof APPVIEW!=="undefined"&&(APPVIEW==="character"||APPVIEW==="play"))render();
}

// ----- the unlock, from the Homeland "Other" box -----
// Returns true when it has taken the text over (it then stores it itself, or
// not at all if it was the phrase); false to let the caller store it now.
function psiCheckHomeland(text,actor,store){
  if(!psiCloud()||!psiPhraseCandidate(text))return false;
  psiState();
  const uid=PSI.user;
  psiAsk(text).then(ok=>{
    if(PSI.user!==uid)return;
    // No answer from the server: the text might be the phrase, so it is not
    // stored as the homeland (site audit, 2026-12-07). The box keeps it to retry.
    if(ok===null){if(actor===S&&typeof builderNote==="function")builderNote("Homeland not saved: the server could not be reached to check it. Try again in a moment.");return;}
    if(ok===true){
      PSI.unlocked=true;PSI.checked=true;
      const box=typeof document!=="undefined"&&document.getElementById("homelandOther");
      if(box&&actor===S)box.value=actor.concept.homeland||"";
      psiReveal();render();
    }else store();
  });
  return true;
}
// true: the phrase. false: not the phrase (or the server has no unlock yet,
// so there is no phrase to leak). null: no answer, so nothing is stored.
async function psiAsk(text){
  try{const {data,error}=await sb.rpc("check_secret_unlock",{p_phrase:String(text)});
    if(error)return typeof isMissingFunctionError==="function"&&isMissingFunctionError(error)?false:null;
    return data===true;}
  catch(e){return null;}
}

// ----- editing (owner only; the database refuses anyone else) -----
function psiEditable(){return psiOwnChar()&&psiState().unlocked&&isUuid(S._libId);}
function psiMutate(fn){
  if(!psiEditable())return;
  const id=S._libId,row=psiRow(id);if(row.status!=="ready")return;
  const d=psiNormalize(row.data);fn(d);row.data=psiNormalize(d);
  psiQueueSave(id);render();
}
function psiQueueSave(id){
  clearTimeout(PSI.timers[id]);
  PSI.msg={id,text:"Saving…"};
  PSI.timers[id]=setTimeout(()=>psiSave(id),600);
}
async function psiSave(id){
  const uid=PSI.user,row=PSI.rows[id];if(!row||!uid)return;
  let text="Saved";
  try{
    const {error}=await sb.from("character_secret_data").upsert({character_id:id,data:psiNormalize(row.data)},{onConflict:"character_id"});
    if(error)text="Not saved: "+(error.message||"try again");
  }catch(e){text="Not saved: you seem to be offline";}
  if(PSI.user!==uid)return;
  PSI.msg={id,text};
  const el=typeof document!=="undefined"&&document.getElementById("psiStatus");
  if(el)el.textContent=text;else render();
}
const PSIA={
  skill(v){psiMutate(d=>{d.skill=String(v||"").trim()||"Psionics";});},
  pct(v){psiMutate(d=>{d.pct=v;});},
  notes(v){psiMutate(d=>{d.notes=String(v||"");});},
  addPower(){psiMutate(d=>{if(d.powers.length<PSI_LIMITS.powers)d.powers.push({name:"",notes:"",pct:psiStart()});});},
  power(i,f,v){psiMutate(d=>{if(!d.powers[i])return;if(f==="name"||f==="notes")d.powers[i][f]=String(v||"");else if(f==="pct")d.powers[i].pct=psiPct(v);});},
  removePower(i){psiMutate(d=>{d.powers.splice(i,1);});},
  closeReveal(){const el=typeof document!=="undefined"&&document.getElementById("psiReveal");if(el)el.remove();}
};

// ----- the card -----
// where: "career" (builder) or "play" (Play Mode, Spells tab)
function psiCardHTML(where){
  if(!psiCloud())return "";
  const st=psiState(),own=psiOwnChar();
  if(own&&!st.unlocked)return "";
  if(!isUuid(S._libId)){
    return own?'<div class="psi-card psi-card-dream"><h3 class="psi-title">Psionics</h3><p class="psi-note">Your mind has opened. Psionics are kept on the server, so they appear once this character has been saved to your account.</p></div>':"";
  }
  const row=psiRow(S._libId);
  if(!own){
    if(row.status!=="ready"||!row.data||!psiHasContent(row.data))return "";
    return psiReadOnlyHTML(row.data);
  }
  if(row.status==="loading")return '<div class="psi-card psi-card-dream"><h3 class="psi-title">Psionics</h3><p class="psi-note">Reaching into the dream…</p></div>';
  if(row.status==="error")return '<div class="psi-card psi-card-dream"><h3 class="psi-title">Psionics</h3><p class="psi-note">Psionics could not be loaded. Check your connection and reopen the character.</p></div>';
  const d=psiNormalize(row.data),msg=st.msg&&st.msg.id===S._libId?st.msg.text:"";
  const i=(id,label,html)=>'<div class="psi-field"><label for="'+id+'">'+label+'</label>'+html+'</div>';
  return '<section class="psi-card psi-card-dream" aria-label="Psionics">'
   +'<h3 class="psi-title">Psionics</h3>'
   +'<p class="psi-note">Only you and your GM can see this. Each power is a skill of its own, starting at POW &times; 2 ('+psiStart()+'%) plus any points you add; a new character has three. You have '+(Number(effectiveChars().POW)||0)+' Power Points. What each power does, and its cost, is agreed with your GM.</p>'
   +'<div class="psi-row">'
   +i("psiSkill","Skill",'<input type="text" id="psiSkill" maxlength="'+PSI_LIMITS.skill+'" value="'+esc(d.skill)+'" onchange="PSIA.skill(this.value)">')
   +(d.pct>0?i("psiPct","Shared value % (older cards)",'<input type="number" id="psiPct" min="0" max="'+PSI_LIMITS.pct+'" inputmode="numeric" value="'+d.pct+'" onchange="PSIA.pct(this.value)">'):'')
   +'</div>'
   +'<h4 class="psi-sub">Powers</h4>'
   +(d.powers.length?'<ol class="psi-powers">'+d.powers.map((p,n)=>'<li class="psi-power">'
     +'<input type="text" aria-label="Power '+(n+1)+' name" placeholder="Power name" maxlength="'+PSI_LIMITS.power+'" value="'+esc(p.name)+'" onchange="PSIA.power('+n+',\'name\',this.value)">'
     +'<label class="psi-powerpct">Value % <input type="number" aria-label="Power '+(n+1)+' value %" min="0" max="'+PSI_LIMITS.pct+'" inputmode="numeric" value="'+(p.pct??'')+'" onchange="PSIA.power('+n+',\'pct\',this.value)"></label>'
     +'<textarea rows="2" aria-label="Power '+(n+1)+' notes" placeholder="What it does, range, cost" maxlength="'+PSI_LIMITS.powerNotes+'" onchange="PSIA.power('+n+',\'notes\',this.value)">'+esc(p.notes)+'</textarea>'
     +'<button type="button" class="chip psi-remove" aria-label="Remove power '+(n+1)+'" onclick="PSIA.removePower('+n+')">Remove</button></li>').join("")+'</ol>'
     :'<p class="psi-note">No powers yet.</p>')
   +(d.powers.length<PSI_LIMITS.powers?'<button type="button" class="chip actionchip psi-add" onclick="PSIA.addPower()">Add a power</button>':'')
   +i("psiNotes","Notes",'<textarea id="psiNotes" rows="3" maxlength="'+PSI_LIMITS.notes+'" onchange="PSIA.notes(this.value)">'+esc(d.notes)+'</textarea>')
   +'<p class="psi-status" id="psiStatus" role="status">'+esc(msg)+'</p>'
   +'</section>';
}
function psiReadOnlyHTML(d){
  d=psiNormalize(d);
  return '<section class="psi-card psi-card-gm" aria-label="Psionics">'
   +'<h3 class="psi-title">Psionics <span class="psi-tag">GM only</span></h3>'
   +'<p class="psi-note">Hidden from the other players.</p>'
   +'<p class="psi-skill"><b>'+esc(d.skill)+'</b>'+(d.pct>0?' '+d.pct+'%':'')+'</p>'
   +(d.powers.length?'<ul class="psi-powers-ro">'+d.powers.filter(p=>p.name.trim()||p.notes.trim()).map(p=>'<li><b>'+esc(p.name||"Unnamed power")+'</b>'+(p.pct===undefined?'':' '+p.pct+'%')+(p.notes.trim()?' &mdash; '+esc(p.notes):'')+'</li>').join("")+'</ul>':'')
   +(d.notes.trim()?'<p class="psi-ro-notes">'+esc(d.notes)+'</p>':'')
   +'</section>';
}

// ----- the dreamlike background (the unlocked owner, on their own character) -----
function psiDreamOn(){
  return typeof APPVIEW!=="undefined"&&(APPVIEW==="character"||APPVIEW==="play")&&psiOwnChar()&&psiState().unlocked;
}
function psiSkyHTML(){
  // fixed positions, so every render draws the same sky
  let h='<div class="psi-glow psi-glow-a"></div><div class="psi-glow psi-glow-b"></div><div class="psi-glow psi-glow-c"></div>';
  for(let n=0;n<28;n++)h+='<i class="psi-star" style="left:'+((n*37+11)%100)+'%;top:'+((n*53+7)%100)+'%;animation-delay:-'+((n*0.71)%6).toFixed(2)+'s"></i>';
  for(let n=0;n<14;n++)h+='<i class="psi-mote" style="left:'+((n*29+5)%100)+'%;animation-delay:-'+((n*1.9)%22).toFixed(1)+'s;animation-duration:'+(18+(n*3)%11)+'s"></i>';
  for(let n=0;n<3;n++)h+='<i class="psi-ripple" style="animation-delay:-'+(n*4)+'s"></i>';
  return h;
}
function psiDreamSync(){
  if(typeof document==="undefined"||!document.body||!document.body.classList)return;
  const on=psiDreamOn();
  document.body.classList.toggle("psi-dream",on);
  let layer=document.getElementById("psiDream");
  if(on&&!layer&&typeof document.createElement==="function"){
    layer=document.createElement("div");layer.id="psiDream";layer.className="psi-dream-layer";
    layer.setAttribute("aria-hidden","true");layer.innerHTML=psiSkyHTML();
    document.body.insertBefore(layer,document.body.firstChild);
  }
  if(layer)layer.hidden=!on;
}
// The moment of unlocking: a full-screen dream that fades by itself.
function psiReveal(){
  if(typeof document==="undefined"||!document.body||document.getElementById("psiReveal"))return;
  const el=document.createElement("div");
  el.id="psiReveal";el.className="psi-reveal";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");
  el.setAttribute("aria-labelledby","psiRevealTitle");
  el.innerHTML='<div class="psi-reveal-sky" aria-hidden="true">'+psiSkyHTML()+'</div>'
   +'<div class="psi-reveal-text"><p class="psi-reveal-kicker">Something stirs behind your eyes</p>'
   +'<h2 id="psiRevealTitle">Psionics awaken</h2>'
   +'<p>Your mind has opened. Psionics now appear on your own characters: on the Career step and in Play Mode&rsquo;s Spells tab. Only you and your GM can see them.</p>'
   +'<button type="button" class="psi-reveal-btn" onclick="PSIA.closeReveal()">Wake</button></div>';
  document.body.appendChild(el);
  const btn=el.querySelector("button");if(btn&&btn.focus)btn.focus();
  el.addEventListener("keydown",e=>{if(e.key==="Escape")PSIA.closeReveal();});
}
