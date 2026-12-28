"use strict";
/* ================= APP HANDLERS ================= */
// Guards a handler against firing twice for one user interaction when it's
// bound to both pointerdown and click (see addPas below) -- pointerdown is
// the one that actually does the work, click is a same-tick echo of the
// same press plus the keyboard-activation path, both landing well within
// this window.
let _lastFireAt={};
function debounceFire(key,fn){const now=Date.now();if(now-(_lastFireAt[key]||0)<400)return;_lastFireAt[key]=now;fn();}
// Character import, shared by Import character backup, a pick from a
// campaign file and campaign restore (D-S6). The import never reuses an id
// from the file, so it can't overwrite another character.
let CHAR_PICK=null,CAMP_RESTORE=null;
// Builder steps show problems inline (BUILDER_MSG), never in a browser alert.
function builderNote(msg){BUILDER_MSG=msg;render();}
// Shows a problem inline on the page in view. Several handlers called this
// before it existed, so their errors threw instead (site audit, 2026-12-07).
function showError(msg){
  if(APPVIEW==="account")AUTH_MSG={level:"warn",text:msg};
  else if(APPVIEW==="library"||APPVIEW==="campaign")CAMP_MSG=msg;
  else if(APPVIEW==="play")PM_MSG=msg;
  else if(APPVIEW==="character")BUILDER_MSG=msg;
  else MENU_MSG=msg;
  render();
}
function importErrorShower(){
  const fromLibrary=APPVIEW==="library",fromAccount=APPVIEW==="account";
  return msg=>{if(fromAccount)AUTH_MSG={level:"warn",text:msg};else if(fromLibrary)CAMP_MSG=msg;else MENU_MSG=msg;render();};
}
function importedCharacterState(imported,campaignId){
  const blank=freshState(),restored=freshState();
  for(const key of Object.keys(blank))if(Object.prototype.hasOwnProperty.call(imported,key)){
    // Older exports may omit fields added in subsequent releases. Keep
    // newer defaults without discarding values the player actually saved.
    const incoming=imported[key],defaults=blank[key];
    restored[key]=(incoming&&defaults&&typeof incoming==="object"&&typeof defaults==="object"&&!Array.isArray(incoming)&&!Array.isArray(defaults))
      ?Object.assign({},defaults,incoming):incoming;
  }
  if(!Object.prototype.hasOwnProperty.call(imported,"_creationFlowVersion"))restored._creationFlowVersion=1;
  // Never reuse an identity from the export: that could overwrite another
  // character or make a browser guest appear to own a cloud row.
  restored._libId=null;restored._ownerId=null;restored.campaignId=campaignId||null;
  restored._libLastSaved=null;restored._pendingClaim=true;
  const previous=S;
  try{S=restored;normalizeState();return S;}finally{S=previous;}
}
// Saves a new character for the signed-in person and returns its new id.
async function saveImportedCharacter(imported,campaignId){
  const problem=characterImportProblem(imported);if(problem)throw new Error(problem);
  const normalized=importedCharacterState(imported,campaignId);
  if(cloudActive()){
    const row=await cloudUpsertCharacter({name:normalized.concept.name||"Unnamed Character",tier:normalized.archetype,culture:normalized.culture||"",
      career:(normalized.customCareer&&normalized.customCareer.isCustom?normalized.customCareer.name:normalized.career)||"",
      campaignId:campaignId||null,state:JSON.parse(JSON.stringify(normalized))});
    return row&&row.id;
  }
  const previous=S;S=normalized;
  try{return saveCurrentToLibraryLocal().id;}finally{S=previous;}
}
async function importOneCharacter(imported,owner,showError){
  const problem=characterImportProblem(imported);
  if(problem){showError("Import failed: "+problem);return;}
  try{
    await saveImportedCharacter(imported,null);
    if((AUTH_USER?AUTH_USER.id:MOCK_AUTH?"local":null)!==owner)return;
    ACCOUNT_BACKUPS=null;AUTH_MSG=null;MENU_MSG=null;CAMP_MSG=null;
    APPVIEW="library";LIB_CACHE=null;render();await loadLibraryUnified();window.scrollTo(0,0);
  }catch(e){
    // Failed imports must preserve the character already open on screen.
    showError("Import failed: the data was invalid or could not be saved. Your previous character was preserved.");
  }
}
window.APP={
 fold(k,open){FOLDS[k]=!!open;},
 go(i){if(i<0||i>=currentSteps().length)return;
   if(i>S.step){for(let s=S.step;s<i;s++){if(!stepPassed(s)){S.step=s;render();window.scrollTo(0,0);return;}}}
   S.step=i;render();window.scrollTo(0,0);},
 override(step,v){S.overrides[step]=v;render();},
 set(obj,f,v){S[obj][f]=v;renderLedger();saveAutosave();},
 // Homeland dropdown (AQ-11): a nation, blank, or "Other" with a text box.
 setHomeland(v){
   if(v==="__other"){HOMELAND_OTHER_FOR=S.concept;if(homelandNation(S.concept.homeland))S.concept.homeland="";}
   else{HOMELAND_OTHER_FOR=null;S.concept.homeland=homelandNation(v)||"";}
   saveAutosave();render();},
 setHomelandOther(v){
   const t=String(v||"").trim(),actor=S;HOMELAND_OTHER_FOR=actor.concept;
   const store=()=>{actor.concept.homeland=homelandNation(t)||t;if(actor===S){saveAutosave();render();}};
   // AQ-12: the server checks the text first; the secret phrase is never stored as a homeland (js/psionics.js).
   if(typeof psiCheckHomeland==="function"&&psiCheckHomeland(t,actor,store))return;
   store();},
 async setPortrait(input){
   const file=input.files&&input.files[0];if(!file)return;
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){builderNote("Choose a JPEG, PNG, or WebP image under 5 MB.");input.value="";return;}
   const actor=S;
   try{
     const image=await createImageBitmap(file);
     const scale=Math.min(1,512/Math.max(image.width,image.height));
     const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
     const ctx=canvas.getContext("2d");ctx.fillStyle="#e4d6b9";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);image.close();
     const portrait=canvas.toDataURL("image/jpeg",.76);
     if(portrait.length>200024)throw Error("Image is too large after resizing. Try a smaller image.");
     if(actor!==S)return;
     S.concept.portrait=portrait;BUILDER_MSG=null;saveAutosave();render();
     if(cloudActive())await flushCloudSaves();
   }catch(e){builderNote("Portrait could not be saved: "+e.message);input.value="";}
 },
 async clearPortrait(){
   S.concept.portrait="";saveAutosave();render();
   if(cloudActive())try{await flushCloudSaves();}catch(e){showError("Portrait removal could not be saved: "+e.message);}
 },
 set2(f,v){S[f]=v;render();},
 /* characteristics */
 mode(m){S.charMode=m;
   if(m==="pb"){CHARS.forEach(c=>{if(!Number.isFinite(S.chars[c]))S.chars[c]=charMin(c);});}
   render();},
 rollPools(){
   const tier=ARCHETYPES[S.archetype], ord=S.archetype==="ordinary";
   const rollMain=()=>ord?(d(6)+d(6)+d(6)):(()=>{const dice=[d(6),d(6),d(6),d(6)].sort((a,b)=>a-b);return dice[1]+dice[2]+dice[3];})();
   const rollSizInt=()=>ord?(d(6)+d(6)+6):(()=>{const dice=[d(6),d(6),d(6)].sort((a,b)=>a-b);return dice[1]+dice[2]+6;})();
   S.poolA=Array.from({length:tier.mainRolls},rollMain);
   S.poolB=Array.from({length:tier.sizintRolls},rollSizInt);
   S.assignA={};S.assignB={};CHARS.forEach(c=>S.chars[c]=null);render();},
 assignRolledOrder(){
   if(S.archetype!=="ordinary"||S.poolA.length<5||S.poolB.length<2)return;
   S.assignA={};S.assignB={};
   ["STR","CON","DEX","POW","CHA"].forEach((c,i)=>{S.assignA[c]=i;S.chars[c]=S.poolA[i];});
   ["SIZ","INT"].forEach((c,i)=>{S.assignB[c]=i;S.chars[c]=S.poolB[i];});
   render();},
 assignInOrder(){
   const idxByValDesc=pool=>pool.map((v,i)=>i).sort((a,b)=>pool[b]-pool[a]);
   const orderA=idxByValDesc(S.poolA),orderB=idxByValDesc(S.poolB);
   S.assignA={};S.assignB={};
   ROLL_3D6.forEach((c,i)=>{if(i<orderA.length){S.assignA[c]=orderA[i];S.chars[c]=S.poolA[orderA[i]];}});
   ROLL_2D6.forEach((c,i)=>{if(i<orderB.length){S.assignB[c]=orderB[i];S.chars[c]=S.poolB[orderB[i]];}});
   render();},
 assign(c,idx){
   if(!CHARS.includes(c))return;
   const isB=ROLL_2D6.includes(c);const asg=isB?S.assignB:S.assignA;const pool=isB?S.poolB:S.poolA;
   if(idx===""){delete asg[c];S.chars[c]=null;}
   else{const index=Number(idx);
     if(!Number.isInteger(index)||index<0||index>=pool.length||Object.entries(asg).some(([name,used])=>name!==c&&used===index))return;
     asg[c]=index;S.chars[c]=pool[index];}
   render();},
 pb(c,dir){const mnOf=charMin;const mn=mnOf(c);
   const pool=pbPool();
   const cur=S.chars[c];
   // First "+" on an unset characteristic lands on its minimum, not min+1.
   const v=(cur==null)?(dir>0?mn:mn-1):cur+dir;
   if(v<mn||v>charMax(c))return;
   const otherReserved=CHARS.reduce((a,k)=>a+(k===c?0:(S.chars[k]??mnOf(k))),0);
   if(otherReserved+v>pool)return;
   S.chars[c]=v;render();},
 pbSet(c,target){const mnOf=charMin;
   const pool=pbPool();
   // Budget against the pool minus what every OTHER characteristic already
   // reserves — unset ones reserve their own minimum, not 0 — so clicking
   // "max"/"fill" on one stat can never push the total over the pool by
   // starving stats that haven't been touched yet. The pool ceiling always
   // wins here; it's never re-floored back up to mn afterward (that was the
   // bug: mn could be applied after the pool clamp and silently overspend).
   const otherReserved=CHARS.reduce((a,k)=>a+(k===c?0:(S.chars[k]??mnOf(k))),0);
   const avail=Math.max(0,pool-otherReserved);
   S.chars[c]=Math.max(0,Math.min(charMax(c),target,avail));
   render();},
 manual(c,v){if(!CHARS.includes(c))return;const n=String(v).trim()===''?NaN:Number(v);S.chars[c]=Number.isFinite(n)?n:null;render();},
 fap(v){S.fixedAP=v;render();},
 /* character tier & creation method */
 /* ---- magic ---- */
 toggleFolkSpell(name){
   const i=S.magic.folk.findIndex(f=>f.name===name);
   if(i>=0)S.magic.folk.splice(i,1);
   else S.magic.folk.push({name,spec:""});
   render();},
 folkSpec(name,v){const f=S.magic.folk.find(x=>x.name===name);if(f)f.spec=v;render();},
 addFolkManual(){const input=document.getElementById("folkManualName");const name=String(input?.value||"").trim().slice(0,120);if(!name)return;
   if(S.magic.folk.some(f=>f.name.toLowerCase()===name.toLowerCase())){PM_MSG="That Folk Magic spell is already listed.";render();return;}
   S.magic.folk.push({name,spec:""});render();},
 clearFolk(){S.magic.folk=[];render();},
 // Same stale-DOM-click race addPas() guards against below (a click
 // landing right after a preceding field's onchange/blur already tore down
 // and rebuilt this button) -- these sit right next to Miracle/spell name
 // and stat fields, so they're just as exposed to it.
 addMagic(tradition){debounceFire('addMagic',()=>{
   S.magic.known.push({tradition,name:"",notes:"",cost:1,intensity:1,pow:0,cha:0,spiritStatus:"unbound",spiritAcquired:"",spiritContact:"unknown",spiritAttitude:"neutral",spiritMP:null,spiritCombatNote:"",bindingType:"none",shapings:[],shapingLevels:{},combineExtra:0,combinedSpells:[],combineSharedTargets:false,talentLearned:false,active:false,durationTurns:0,remainingTurns:0});
   // SO-C01 / TH-C02: a new spell or miracle is not castable until its acquisition is recorded.
   const added=S.magic.known[S.magic.known.length-1];if(magicTracksAcquisition(added))added.acquired="";
   render();});},
 // Update 17: Spirit negotiation, ritual outcome and spirit-combat bookkeeping.
 // The GM confirms contact, bargains and bindings; these controls never invent a successful ritual.
 spiritSelect(i,field,value){if(viewOnlyBlock())return;const m=S.magic.known[i];
   if(!m||m.tradition!=="animism")return;
   const allowed={spiritContact:["unknown","located","contacted"],spiritAttitude:["friendly","neutral","hostile"],bindingType:["none","fetish","location","creature"]};
   if(!allowed[field]||!allowed[field].includes(value))return;
   m[field]=value;render();},
 spiritMP(i,raw){if(viewOnlyBlock())return;const m=S.magic.known[i];
   if(!m||m.tradition!=="animism")return;
   const n=Number(String(raw).trim());
   if(!String(raw).trim()||!Number.isSafeInteger(n)||n<0||n>999){PM_MSG="Spirit Magic Points must be a whole number from 0 to 999.";render();return;}
   m.spiritMP=n;render();},
 spiritMPAdjust(idx,delta){if(viewOnlyBlock())return;
   const m=spiritRecordByMagicIndex(idx);
   if(!m){PM_MSG="Select a recorded spirit.";render();return;}
   if(!Number.isSafeInteger(m.spiritMP)){PM_MSG="Enter the spirit's current Magic Points on its Magic entry first.";render();return;}
   const next=m.spiritMP+delta;
   if(!Number.isSafeInteger(delta)||next<0||next>999){PM_MSG="Spirit Magic Points must remain between 0 and 999.";render();return;}
   m.spiritMP=next;PM_MSG="Spirit combat bookkeeping: "+m.name+" has "+next+" MP. Resolve attacks, defense and effects with your GM (Core pp.137–139).";render();},
 spiritCombatNote(i,v){if(viewOnlyBlock())return;const m=S.magic.known[i];if(m&&m.tradition==="animism"){m.spiritCombatNote=String(v).slice(0,800);render();}},
 spiritStatus(i,status){if(viewOnlyBlock())return;const m=S.magic.known[i];
   if(!m||m.tradition!=="animism"||!["bound","unbound"].includes(status))return;
   if(status==="bound"&&m.spiritStatus!=="bound"){const err=spiritBindCheck(m);if(err){PM_MSG=err;render();return;}}
   m.spiritStatus=status;render();},
 // MAG-N09: acquisition, animist rank and the GM-confirmed slot limit.
 spiritAcquired(i,v){if(viewOnlyBlock())return;const m=S.magic.known[i];
   if(!m||m.tradition!=="animism"||!["","bargain","combat"].includes(v))return;m.spiritAcquired=v;render();},
 animistRank(v){if(viewOnlyBlock()||!(v===""||Object.hasOwn(ANIMIST_RANK_FRACTION,v)))return;S.magic.animistRank=v;delete S.magic.boundLimitGM;render();},
 boundLimitGM(raw){if(viewOnlyBlock())return;const x=boundSpiritFormula(),str=String(raw).trim(),n=Number(str);
   if(str===""){delete S.magic.boundLimitGM;render();return;}
   if(x==null||Number.isInteger(x)||!Number.isSafeInteger(n)||n<Math.floor(x)||n>Math.ceil(x)){PM_MSG="The GM-confirmed limit must be "+(x==null?"set after the rank":Math.floor(x)+" or "+Math.ceil(x))+".";render();return;}
   S.magic.boundLimitGM=n;render();},
 releaseOverflowSpirits(){if(viewOnlyBlock())return;const out=boundSpiritOverflow();if(!out.length)return;
   if(!confirm("Has your GM confirmed that "+out.map(m=>m.name||"unnamed spirit").join(", ")+" are the strongest and break free? They will be marked not bound."))return;
   out.forEach(m=>{m.spiritStatus="unbound";});
   PM_MSG="Broke free (GM confirmed): "+out.map(m=>m.name||"unnamed spirit").join(", ")+". Resolve what they do next with your GM (Core p.136).";render();},
 magicField(i,f,v){const m=S.magic.known[i];if(!m)return;
   if(f==="name"||f==="notes")m[f]=v;
   else {const raw=String(v).trim();const n=Number(raw);
     if(!raw||!Number.isInteger(n)||n<0){PM_MSG="Magic values must be non-negative whole numbers.";render();return;}
     if(m.tradition==="animism"&&f==="intensity"&&n<1){PM_MSG="Spirit Intensity must be at least 1.";render();return;}
     m[f]=n;}
   render();},
 talentCategory(i,value){if(viewOnlyBlock())return;const m=S.magic.known[i];
   if(!m||m.tradition!=="mysticism"||!["","augment","invoke","enhance"].includes(value))return;
   m.talentCategory=value;render();},
 startingMagicMode(mode){if(viewOnlyBlock()||!["","new","experienced"].includes(mode))return;
   S.magic.startingReviewMode=mode;S.magic.startingReviewSignature=null;render();},
 startingMagicConfirm(){if(viewOnlyBlock()||S.magic.startingReviewMode!=="new")return;
   S.magic.startingReviewSignature=startingMagicReviewSignature();render();},
 // SO-C01 / TH-C02 (Core pp.118, 161, 179–181): starting or reference-only,
 // set by hand; "learned" only through magicLearn, which spends the rolls.
 magicAcquired(i,v){if(viewOnlyBlock())return;const m=S.magic.known[i];
   if(!magicTracksAcquisition(m)||!["starting","reference"].includes(v))return;
   if(m.acquired==="learned"){magicLearnMsg(i,"This was learned in play; its record is kept.");render();return;}
   if(v==="starting"&&m.tradition==="theism"&&m.acquired!=="starting"){const c=theismStartingCheck(m);
     if(c?.error){magicLearnMsg(i,c.error);render();return;}
     if(c?.over){const ok=confirm("This would be starting miracle "+c.over.count+" for this cult; Devotion allows "+c.over.allowance+" (one per 20%, Core p.179). Has your GM approved the extra miracle?");
       if(!ok){magicLearnMsg(i,"Not changed: Devotion allows "+c.over.allowance+" starting miracle"+(c.over.allowance===1?"":"s")+" for this cult. Learn more in play, or ask your GM.");render();return;}
       m.startingGM=true;}}
   m.acquired=v;if(v!=="starting")delete m.startingGM;magicLearnMsg(i,"");render();},
 magicLearn(i,source,gmOk){if(viewOnlyBlock())return;const m=S.magic.known[i];
   const err=magicLearnCheck(m,source,gmOk);if(err){magicLearnMsg(i,err);render();return;}
   const src=String(source).trim().slice(0,160),name=String(m.name).trim();
   S.xp.pool-=MAGIC_LEARN_COST;m.acquired="learned";
   m.learning={date:new Date().toISOString().slice(0,10),source:src,cost:MAGIC_LEARN_COST};
   S.xp.history.unshift({type:"magic-learn",label:(m.tradition==="theism"?"Miracle: ":"Sorcery spell: ")+name+" (from "+src+")",cost:MAGIC_LEARN_COST});
   S.xp.history=S.xp.history.slice(0,25);
   magicLearnMsg(i,"Learned "+name+" from "+src+". Spent "+MAGIC_LEARN_COST+" Experience Rolls.");render();},
 miracleLevel(i,raw){const m=S.magic.known[i],n=Number(raw);if(!m||m.tradition!=="theism"||![1,2,3].includes(n))return;
   m.miracleLevel=n;if(!Number.isInteger(m.miracleInstances)||m.miracleInstances<1)m.miracleInstances=1;render();},
 miracleInstances(i,raw){const m=S.magic.known[i],n=Number(raw);if(!m||m.tradition!=="theism"||!Number.isInteger(n)||n<1||n>100)return;
   m.miracleInstances=n;render();},
 shapingLevel(i,name,raw){const m=S.magic.known[i];if(!m||m.tradition!=="sorcery")return;
   if(!["Combine","Duration","Range","Targets","Magnitude"].includes(name))return;
   if(Number(m.combineExtra)>0){PM_MSG="Review the legacy combined-spell count before editing Shaping.";render();return;}
   const n=Number(raw);if(!Number.isInteger(n)||n<0||n>100){PM_MSG="Shaping level must be a whole number from 0 to 100.";render();return;}
   const legacy=m.shapingLevels?.Intensity;m.shapingLevels=sorceryLevels(m);if(legacy)m.shapingLevels.Intensity=legacy;if(n)m.shapingLevels[name]=n;else delete m.shapingLevels[name];
   m.combineExtra=0;if(name==="Combine"&&!n)m.shapingLevels.Combine=0;
   m.shapings=Object.keys(m.shapingLevels);render();},
 clearLegacyIntensity(i){const m=S.magic.known[i];if(!m||m.tradition!=="sorcery")return;if(!confirm("Remove the old Intensity Shaping value after reviewing it?"))return;if(m.shapingLevels)delete m.shapingLevels.Intensity;m.shapings=(m.shapings||[]).filter(x=>x!=="Intensity");render();},
 reviewLegacyCombine(i){const m=S.magic.known[i];if(!m||m.tradition!=="sorcery"||!m.combineExtra)return;if(Number(m.shapingLevels?.Combine)>0){PM_MSG="This entry contains both a legacy combined-spell count and Combine points. Export it and review with the GM before resolving the conflict.";render();return;}if(!confirm("Use the old additional-spell count as Combine points? Review the resulting allocation."))return;m.shapingLevels=m.shapingLevels||{};m.shapingLevels.Combine=m.combineExtra;m.combineExtra=0;render();},
 talentDuration(i,raw){const m=S.magic.known[i];if(!m||m.tradition!=="mysticism")return;
   const str=String(raw).trim(),n=Number(str);
   if(str===""||!Number.isSafeInteger(n)||n<0||n>9999){PM_MSG="Talent duration must be a whole number of turns (0 means GM-managed).";render();return;}
   m.durationTurns=n;if(m.active)m.remainingTurns=n;render();},
 talentTurn(i){if(viewOnlyBlock())return;const m=S.magic.known[i];if(!m||m.tradition!=="mysticism"||!m.active)return;
   if(m.durationTurns===0){PM_MSG="Duration is GM-managed for this Talent.";render();return;}
   m.remainingTurns=Math.max(0,(m.remainingTurns||0)-1);
   if(m.remainingTurns===0)m.active=false;
   render();},
 combineExtra(i,raw){const m=S.magic.known[i];if(!m||m.tradition!=="sorcery")return;
   const n=Number(raw);if(!Number.isInteger(n)||n<0||n>20){PM_MSG="Extra combined spells must be a whole number from 0 to 20.";render();return;}
   m.combineExtra=n;render();},
 toggleTalent(i){if(viewOnlyBlock())return;const m=S.magic.known[i];if(!m||m.tradition!=="mysticism")return;
   if(m.active){m.active=false;m.remainingTurns=0;render();return;}
   const ready=mysticismTalentReady(S.magic.known,i,Number(effectiveChars().POW));
   if(ready){mysticMsg(ready);render();return;}
   const limits=mysticismLimits(magicSkillPct("Mysticism"),magicSkillPct("Meditation"));
   const err=mysticismActivationCheck(S.magic.known,i,limits.individual,limits.combined);
   if(err){mysticMsg(err);render();return;}
   m.active=true;m.remainingTurns=m.durationTurns||0;mysticMsg("");render();},
 // SO-C02: after a parry or evade while casting, the GM may make the final roll harder.
 sorceryGmHarder(raw){if(viewOnlyBlock())return;const p=S.play.sorceryCasting,n=Number(raw);if(!p||![0,1,2].includes(n))return;
   p.gmHarder=n;PM_MSG=n?"The final Invocation roll will be "+n+" Grade"+(n>1?"s":"")+" harder (GM, Core p.119).":"No extra difficulty from the reaction.";render();},
 // ---- Spirit Combat (AN-F06/F07, Core pp.131, 137–138) ----
 spiritCombatStart(name,skill,mp,index,canPossess){if(viewOnlyBlock())return;
   const s=Number(skill),p=Number(mp),i=index===""||index==null?null:Number(index);
   if(!Number.isSafeInteger(s)||s<0||s>999||!Number.isSafeInteger(p)||p<1||p>999){PM_MSG="Enter the spirit's Spectral Combat % (0–999) and its Magic Points (1–999).";render();return;}
   const m=i===null?null:allMagic()[i];
   S.play.spiritCombat={foe:{name:String(name||m?.name||"Spirit").trim().slice(0,120)||"Spirit",skill:s,mp:p,index:m&&m.tradition==="animism"?i:null,canPossess:canPossess===true},log:[],pending:null,over:null};
   PM_MSG="Spirit Combat begins. Each exchange: one side attacks, the other defends (Core p.137).";render();},
 spiritCombatExchange(attacker,foeRollRaw){if(viewOnlyBlock())return;const c=S.play.spiritCombat;
   if(!c||c.over||c.pending||!["pc","spirit"].includes(attacker))return;
   const fr=Number(foeRollRaw);if(!Number.isInteger(fr)||fr<1||fr>100){PM_MSG="Enter the spirit's d100 roll (1–100; 00 is 100).";render();return;}
   const me=spiritCombatSkill(),g=gradedPct(me.key,me.pct);
   if(g.pct===null){PM_MSG="At this Grade the roll is "+(g.grade==="automatic"?"automatic":"hopeless")+"; settle the exchange with the GM.";render();return;}
   const r=d100(),pcTier=resolveRoll(r,g.pct),foeTier=resolveRoll(fr,c.foe.skill);
   const att=attacker==="pc"?pcTier:foeTier,def=attacker==="pc"?foeTier:pcTier;
   const hit=/^(Critical|Success)$/.test(att)&&/^(Failure|Fumble)$/.test(def);
   const won=CombatRules.effectsWon(att,def);
   c.pending={attacker,pcRoll:r===100?"00":r,pcPct:g.pct,pcTier,foeRoll:fr,foeTier,hit,effects:Math.abs(won),winner:won>0?attacker:won<0?(attacker==="pc"?"spirit":"pc"):null};
   PM_MSG=null;render();},
 spiritCombatApply(picked){if(viewOnlyBlock())return;const c=S.play.spiritCombat,p=c?.pending;if(!p)return;
   picked=Array.isArray(picked)?[...new Set(picked)]:[];
   const opts=spiritCombatPendingOptions();
   if(picked.length>p.effects||picked.some(x=>!opts.includes(x))){PM_MSG="Choose up to "+p.effects+" of the listed Spirit Combat effects.";render();return;}
   const lines=[(p.attacker==="pc"?"You attack":c.foe.name+" attacks")+": you "+p.pcTier+" ("+p.pcRoll+" vs "+p.pcPct+"%), "+c.foe.name+" "+p.foeTier+" ("+p.foeRoll+" vs "+c.foe.skill+"%)."];
   if(p.hit){
     const pct=p.attacker==="pc"?spiritCombatSkill().pct:c.foe.skill,dice=spiritDamageDice(pct);
     const roll=()=>dice?dice.reduce((t,s)=>t+d(s),0):0;
     let dmg=roll();if(p.winner===p.attacker&&picked.includes("Spirit Lance"))dmg=Math.max(dmg,roll());
     if(p.attacker==="pc"){c.foe.mp=Math.max(0,c.foe.mp-dmg);const m=c.foe.index===null?null:S.magic.known[c.foe.index-S.magic.folk.length];if(m&&m.tradition==="animism")m.spiritMP=c.foe.mp;}
     else S.play.magic=Math.max(0,playCurMagic()-dmg);
     lines.push("Unparried hit: "+spiritDiceLabel(dice)+" = "+dmg+" MP from "+(p.attacker==="pc"?c.foe.name+" (now "+c.foe.mp+")":"you (now "+playCurMagic()+")")+".");
   }else lines.push("No psychic damage (parried or missed).");
   if(picked.length)lines.push((p.winner==="pc"?"You":c.foe.name)+" chose: "+picked.join(", ")+(picked.some(x=>x!=="Spirit Lance")?" (the GM applies these)":"")+".");
   c.log=c.log.concat(lines.join(" ")).slice(-40);c.pending=null;
   if(c.foe.mp<=0||playCurMagic()<=0){c.over={loser:c.foe.mp<=0?"spirit":"pc",consequence:"",note:""};
     PM_MSG=(c.over.loser==="pc"?"You have":c.foe.name+" has")+" no Magic Points left and is helpless. The GM decides what follows (Core p.138).";}
   else PM_MSG=lines.join(" ");render();},
 spiritCombatConsequence(choice,note,gmOk){if(viewOnlyBlock())return;const c=S.play.spiritCombat;if(!c?.over)return;
   if(!SPIRIT_COMBAT_ENDINGS.includes(choice)){PM_MSG="Choose what the GM rules happens.";render();return;}
   if(!gmOk){PM_MSG="Tick that the GM has decided the outcome.";render();return;}
   c.over.consequence=choice;c.over.note=String(note||"").slice(0,300);
   c.log=c.log.concat("Ended: "+(c.over.loser==="pc"?"you are":c.foe.name+" is")+" helpless. GM: "+choice+(c.over.note?" ("+c.over.note+")":"")+".").slice(-40);
   PM_MSG="Recorded. Resolve "+choice+" with the GM.";render();},
 spiritCombatEnd(){if(viewOnlyBlock()||!S.play.spiritCombat)return;
   if(S.play.spiritCombat.over&&!S.play.spiritCombat.over.consequence&&!confirm("The GM hasn't recorded what follows the defeat. End the Spirit Combat anyway?"))return;
   S.play.spiritCombat=null;PM_MSG="Spirit Combat closed.";render();},
 sorceryCancel(){if(viewOnlyBlock())return;S.play.sorceryCasting=null;PM_MSG="Sorcery invocation cancelled; no Invocation roll was made.";render();},
 mysticismCancel(){if(viewOnlyBlock())return;S.play.mysticismCasting=null;PM_MSG="Talent preparation cancelled; no Mysticism roll was made.";render();},
 theismCancel(){if(viewOnlyBlock())return;S.play.theismCasting=null;PM_MSG="Miracle exhortation cancelled; no Exhort roll was made.";render();},
 delMagic(i){debounceFire('delMagic'+i,()=>{S.magic.known.splice(i,1);MAGIC_LEARN_MSG=null;render();});},
 devotionalRank(v,p=0){if(viewOnlyBlock())return;
   if(!DEVOTIONAL_RANKS.includes(v)||!devotionalPool(p))return;
   setDevotionalPool(p,{rank:v});DEVOTIONAL_MSG="";render();},
 devotionalCult(p,v){if(viewOnlyBlock()||!devotionalPool(p))return;
   setDevotionalPool(p,{cult:String(v||"").trim().slice(0,120)});render();},
 devotional(v,p=0){if(viewOnlyBlock())return;const pool=devotionalPool(p);if(!pool)return;
   const raw=String(v).trim(),n=Number(raw),limit=devotionalRankLimit(p),old=pool.max;
   if(!raw||!Number.isSafeInteger(n)||n<0){DEVOTIONAL_MSG="Enter a non-negative whole number.";render();return;}
   if(Number.isInteger(limit)&&n>limit&&n>old){DEVOTIONAL_MSG="This exceeds the confirmed rank limit of "+limit+"; reduce the amount or review the rank.";render();return;}
   const used=Math.min(pool.used,n),held=devotionalHeldCheck(p,n-used);
   if(held&&n>old){DEVOTIONAL_MSG=held;render();return;}
   DEVOTIONAL_MSG="";setDevotionalPool(p,{max:n,used});render();},
 devotionalAdj(n,p=0){if(viewOnlyBlock())return;const pool=devotionalPool(p);if(!pool)return;
   const used=Math.max(0,Math.min(pool.max,pool.used-n));
   if(n>0){const held=devotionalHeldCheck(p,pool.max-used);if(held){PM_MSG=held;render();return;}}
   setDevotionalPool(p,{used});render();},
 devotionalDonate(raw,confirmed,p=0){if(viewOnlyBlock())return;
   const pool=devotionalPool(p);if(!pool)return;
   const text=String(raw).trim(),n=Number(text),limit=devotionalRankLimit(p),current=devotionalCur(p);
   const fail=msg=>{PM_MSG=msg;render();};
   if(!confirmed)return fail("Confirm the holy place and donation with your GM.");
   if(!/^\d+$/.test(text)||!Number.isSafeInteger(n)||n<1)return fail("Enter a positive whole-number donation.");
   if(!Number.isInteger(limit))return fail("Confirm an unambiguous cult rank limit in the builder before transferring points.");
   if(pool.max>limit)return fail("Review the recorded pool above its rank limit before donating.");
   if(n>playCurMagic())return fail("Not enough personal Magic Points for that donation.");
   if(n>pool.max)return fail("The donation exceeds the recorded Devotional Pool maximum.");
   if(n<=current)return fail("Under the Core suggested donation rule, this donation would not increase the pool; consult your GM.");
   const held=devotionalHeldCheck(p,n);if(held)return fail(held);
   S.play.magic=playCurMagic()-n;setDevotionalPool(p,{used:pool.max-n});
   PM_MSG="Donated "+n+" personal Magic Points; the "+devotionalPoolLabel(p)+" now has "+n+" points (Core p.180).";render();},
 devotionalReset(p=0){if(viewOnlyBlock())return;const pool=devotionalPool(p);if(!pool)return;
   const held=devotionalHeldCheck(p,pool.max);if(held){PM_MSG=held;render();return;}
   setDevotionalPool(p,{used:0});render();},
 // MAG-N05: another cult's separate pool. Every miracle then names its cult;
 // none is reassigned silently.
 addDevotionalPool(){if(viewOnlyBlock())return;
   if(devotionalPoolCount()>=MAX_DEVOTIONAL_POOLS){DEVOTIONAL_MSG="At most "+MAX_DEVOTIONAL_POOLS+" cult pools can be recorded.";render();return;}
   S.magic.extraPools.push({cult:"",rank:"",max:0,used:0});DEVOTIONAL_MSG="";render();},
 removeDevotionalPool(p){if(viewOnlyBlock())return;
   if(!Number.isInteger(p)||p<1||!devotionalPool(p))return;
   if(devotionalMax(p)>0&&!confirm("Remove "+devotionalPoolLabel(p)+" and its "+devotionalCur(p)+" held points?"))return;
   S.magic.extraPools.splice(p-1,1);
   for(const m of S.magic.known)if(m.tradition==="theism"&&Number.isInteger(m.pool)){if(m.pool===p)delete m.pool;else if(m.pool>p)m.pool--;}
   S.play.theismCasting=null;render();},
 miraclePool(i,raw){const m=S.magic.known[i],n=Number(raw);if(!m||m.tradition!=="theism")return;
   if(raw===""){delete m.pool;delete m.cult;render();return;}
   if(!Number.isInteger(n)||!devotionalPool(n))return;m.pool=n;m.cult=devotionalPool(n).cult;render();},
 poolExhort(p,key){if(viewOnlyBlock()||!devotionalPool(p))return;
   if(key===""){if(p===0)delete S.magic.devotionalExhortKey;else delete S.magic.extraPools[p-1].exhortKey;render();return;}
   if(exhortOptions().some(o=>o.key===key))setDevotionalPool(p,{exhortKey:key});render();},
 // MAG-N02: the spells a Combine casting joins, the shared-target check and
 // which Invocation skill the spell comes from.
 combinedSpell(i,slot,name){const m=S.magic.known[i];if(!m||m.tradition!=="sorcery")return;
   if(!Number.isInteger(slot)||slot<0||slot>19)return;
   const list=Array.isArray(m.combinedSpells)?m.combinedSpells.slice():[];
   while(list.length<=slot)list.push("");
   list[slot]=String(name||"").slice(0,120);
   while(list.length&&!list[list.length-1])list.pop();
   m.combinedSpells=list;render();},
 combineTargets(i,on){const m=S.magic.known[i];if(!m||m.tradition!=="sorcery")return;m.combineSharedTargets=!!on;render();},
 invocationSource(i,key){const m=S.magic.known[i];if(!m||m.tradition!=="sorcery")return;
   if(key==="")delete m.invocationKey;else if(invocationOptions().some(o=>o.key===key))m.invocationKey=key;render();},
 // MY-C01 (Core p.157): changing which Talents are in regular practice is a
 // GM-confirmed meditation and retraining, recorded in S.magic.talentSwaps.
 // Stopping practice keeps the recorded Talent; nothing is deleted.
 talentLearned(i,on){if(viewOnlyBlock())return;const m=S.magic.known[i];if(!m||m.tradition!=="mysticism")return;
   TALENT_SWAP=null;
   if(!on){
     if(m.talentLearned&&!confirm("Stop practising "+(m.name||"this Talent")+"? It stays recorded, and is ended if active. Taking up a different Talent in its place needs the meditation and retraining in Core p.157, confirmed with your GM."))return render();
     const was=m.talentLearned;m.talentLearned=false;m.active=false;m.remainingTurns=0;
     if(was&&String(m.name||"").trim()&&!mysticismLearnedNames(S.magic.known).has(magicNameKey(m.name)))
       (S.magic.talentSwaps||(S.magic.talentSwaps=[])).push({date:new Date().toISOString().slice(0,10),from:String(m.name).trim().slice(0,120),to:""});
     mysticMsg("");render();return;}
   const pow=Number(effectiveChars().POW),err=mysticismLearnCheck(S.magic.known,i,pow);
   if(err){mysticMsg(err+(mysticismAtPracticeCap(S.magic.known,i,pow)?" To take it up, choose the Talent it replaces below.":""));
     if(mysticismAtPracticeCap(S.magic.known,i,pow))TALENT_SWAP=i;render();return;}
   m.talentLearned=true;mysticMsg("");render();},
 talentSwapCancel(){TALENT_SWAP=null;mysticMsg("");render();},
 talentSwap(i,fromName,confirmed){if(viewOnlyBlock())return;const m=S.magic.known[i];
   if(!m||m.tradition!=="mysticism"||m.talentLearned)return;
   const from=magicNameKey(fromName||"");
   if(!from||!mysticismLearnedNames(S.magic.known).has(from)){mysticMsg("Choose the practised Talent this one replaces.");render();return;}
   if(!confirmed){mysticMsg("Confirm with your GM that the meditation and retraining in Core p.157 is done before switching Talents.");render();return;}
   const dropped=S.magic.known.filter(x=>x.tradition==="mysticism"&&x.talentLearned===true&&magicNameKey(x.name)===from);
   const fromLabel=String(dropped[0].name).trim();
   for(const x of dropped){x.talentLearned=false;x.active=false;x.remainingTurns=0;}
   const err=mysticismLearnCheck(S.magic.known,i,Number(effectiveChars().POW));
   if(err){for(const x of dropped)x.talentLearned=true;mysticMsg(err);render();return;}
   m.talentLearned=true;TALENT_SWAP=null;
   (S.magic.talentSwaps||(S.magic.talentSwaps=[])).push({date:new Date().toISOString().slice(0,10),from:fromLabel.slice(0,120),to:String(m.name).trim().slice(0,120)});
   mysticMsg(fromLabel+" is no longer in practice (still recorded); "+String(m.name).trim()+" now is. The switch is logged.");render();},
 // MY-C02 (Core p.157): a disruption while Talents are active asks for an
 // opposed Willpower roll for each one; only those that fail end.
 talentDisrupted(){if(viewOnlyBlock())return;
   const talents=S.magic.known.map((m,index)=>({m,index})).filter(x=>x.m.tradition==="mysticism"&&x.m.active).map(x=>({index:x.index,name:String(x.m.name||"")}));
   if(!talents.length){PM_MSG="No Talent is active, so there is no concentration to test.";render();return;}
   S.play.talentDisruption={talents};
   PM_MSG="Disrupted: make an opposed Willpower roll for each active Talent separately; only those that lose end (Core p.157). The GM decides what counts as a disruption.";render();},
 talentDisruptionRoll(pos){if(viewOnlyBlock())return;const t=S.play.talentDisruption?.talents?.[pos];if(!t)return;
   if(!entryMap()["std:Willpower"]){PM_MSG="This character has no Willpower skill to roll.";render();return;}
   const before=S.rollLog.length?S.rollLog[0]:null;APP.roll("std:Willpower");
   if(S.rollLog[0]&&S.rollLog[0]!==before)S.rollLog[0].magic="concentration on "+(t.name||"Talent")+": compare with the opposing roll, then mark it held or lost";},
 talentDisruptionResolve(pos,held){if(viewOnlyBlock())return;const d=S.play.talentDisruption,t=d?.talents?.[pos];if(!t)return;
   const m=S.magic.known[t.index],same=m&&m.tradition==="mysticism"&&String(m.name||"")===t.name;
   d.talents.splice(pos,1);
   if(!held&&same&&m.active){m.active=false;m.remainingTurns=0;}
   PM_MSG=(t.name||"Talent")+(held?" holds.":same?" ends; its Magic Points can begin to recover.":" was changed or removed; nothing ended.");
   if(!d.talents.length)S.play.talentDisruption=null;render();},
 talentDisruptionCancel(){if(viewOnlyBlock())return;S.play.talentDisruption=null;PM_MSG=null;render();},
 talentAugmentSkill(i,key){if(viewOnlyBlock())return;const m=S.magic.known[i];if(!m||m.tradition!=="mysticism")return;
   if(!key){delete m.augmentSkill;render();return;}
   if(!entryMap()[key])return;m.augmentSkill=key;render();},
 // Core p.136: Calling upon a bound spirit is its own Binding action.
 // GM still adjudicates the spirit's action and possible
 // continued resistance. No generic spell or spirit combat automation.
 commandSpirit(idx){
   if(viewOnlyBlock())return;
   PM_MSG=null;
   const m=spiritRecordByMagicIndex(idx);
   const key=magicSkillKey("Binding");
   if(!key){PM_MSG="Binding is not available on this character's sheet.";render();return;}
   if(spiritGivenAway(m)){PM_MSG=m.name+" was bound for "+m.vessel.recipient+"; they command it.";render();return;}
   const err=spiritCommandPreflight(m,playCurMagic(),finalPct(key));
   if(err){PM_MSG=err;render();return;}
   const g=gradedPct(key,finalPct(key));
   if(g.pct===null){PM_MSG="Resolve this Binding action with your GM at the selected difficulty.";render();return;}
   const r=d100(),tier=resolveRoll(r,g.pct),out=spiritCommandOutcome(tier);
   if(!out){PM_MSG="Unknown Binding result; resolve with your GM.";render();return;}
   if(out.cost)S.play.magic=playCurMagic()-out.cost;
   if(out.broken)m.spiritStatus="unbound";
   if(tier==="Fumble"&&!S.xp.fumbled.includes(key))S.xp.fumbled.push(key);
   if(tier==="Critical")APP.markChecked(key);
   S.rollLog.unshift({label:"Bound spirit: "+m.name+" — Binding",pct:g.pct,roll:r===100?"00":r,tier,combat:false,oppTier:null,magic:"Command "+(out.obeyed?"succeeded":"failed")+", "+out.cost+" MP"+(out.broken?"; binding broken":"")});
   S.rollLog=S.rollLog.slice(0,8);
   PM_MSG=out.broken?"Fumble: the binding is broken. The spirit is now marked unbound; resolve its departure or hostility with the GM (Core p.136).":out.obeyed?"Binding succeeded. Resolve the spirit's specific action with the GM (Core p.136).":"Binding failed. The spirit ignores the command; resolve any consequences with the GM (Core p.136).";
   render();
 },
 // Cast a known piece of magic: roll the tradition's casting skill through
 // the same graded pipeline as any other roll, then apply the cost.
 //
 // Folk Magic's cost is the book's own result table — Critical costs nothing,
 // Success and Failure both cost 1 Magic Point (failure still burns the
 // point), Fumble costs 1d3. The other traditions use the entry's own
 // recorded cost where specific failure tables are unverified; Sorcery
 // specifically uses the Core Invocation cost table on p.165.
 // D-5: mark (or clear) being hurt while a spell is being cast.
 castingHurtSet(kind){if(viewOnlyBlock())return;
   S.play.castingHurt=["minor","serious","major","domination"].includes(kind)?{kind,willpower:null}:null;render();},
 castingHurtWillpower(result){if(viewOnlyBlock()||!S.play.castingHurt)return;
   if(["minor","serious"].includes(S.play.castingHurt.kind))S.play.castingHurt.willpower=["success","failure"].includes(result)?result:null;render();},
 // AN-C01 (Core p.131): Trance is its own action, not a spell or a bound-
 // spirit command. 1 MP; a fumble bars entering the Spirit Plane for a day.
 animistTrance(purpose){if(viewOnlyBlock())return;
   purpose=purpose||"Observe";
   if(!TRANCE_PURPOSE_MAP[purpose]){PM_MSG="Choose what the Trance is for.";render();return;}
   const key=magicSkillKey("Trance");
   if(!key){PM_MSG="This character doesn't have the Trance skill.";render();return;}
   if(S.play.tranceBarred){PM_MSG="A fumbled Trance bars entering the Spirit Plane for a day. Use “Rest one day” (Advance time) when it has.";render();return;}
   if(!S.magic.animistRank){PM_MSG="Confirm the animist rank in the builder first: it sets how long the Trance takes (Core p.131).";render();return;}
   if(!trancePrep(S.magic.animistRank,false,purpose)){PM_MSG=TRANCE_PURPOSE_MAP[purpose].label+" needs a higher animist rank (Core p.131).";render();return;}
   if(playCurMagic()<1){PM_MSG="Trance needs 1 Magic Point.";render();return;}
   const g=gradedPct(key,finalPct(key));
   if(g.pct===null){PM_MSG=g.grade==="automatic"?"Automatic: the Trance simply works.":"Hopeless: no Trance can be attempted at this Grade.";render();return;}
   const r=d100(),tier=resolveRoll(r,g.pct);
   if(tier==="Fumble"&&!S.xp.fumbled.includes(key))S.xp.fumbled.push(key);
   if(tier==="Critical")APP.markChecked(key);
   S.play.magic=playCurMagic()-1;
   const prep=trancePrep(S.magic.animistRank,tier==="Critical",purpose);
   if(tier==="Fumble")S.play.tranceBarred=true;
   // AN-F01: keep the outcome with the character (purpose, preparation).
   S.play.trance=(tier==="Critical"||tier==="Success")?{purpose,prep,critical:tier==="Critical"}:null;
   const out=tier==="Critical"?"Trance, quickened: "+purpose+" after "+prep
     :tier==="Success"?"Trance: "+purpose+" after "+prep
     :tier==="Fumble"?"Trance fumbled: no entry to the Spirit Plane for a day":"Trance failed";
   S.rollLog.unshift({label:"Trance"+(g.grade!=="standard"?" ("+GRADE_LABEL[g.grade]+")":""),pct:g.pct,roll:r===100?"00":r,tier,combat:false,oppTier:null,magic:out+", 1 MP"});
   S.rollLog=S.rollLog.slice(0,8);
   PM_MSG=purpose!=="Observe"&&(tier==="Critical"||tier==="Success")?"If the spirit or soul you reach is unwilling, the GM calls for opposed Willpower (Core p.131).":null;
   render();},
 // AN-F02 (Core pp.131, 134–135, 137): summon a known spirit. Intensity MP is
 // spent on the attempt; the spirit is never marked bound by this.
 summonSpirit(idx,distanceKm){if(viewOnlyBlock())return;PM_MSG=null;
   const m=spiritRecordByMagicIndex(idx),key=magicSkillKey("Binding");
   const err=spiritSummonPreflight(m,playCurMagic(),key?finalPct(key):0,distanceKm);
   if(err){PM_MSG=err;render();return;}
   const g=gradedPct(key,finalPct(key));
   if(g.pct===null){PM_MSG="Resolve this summoning with your GM at the selected difficulty.";render();return;}
   const r=d100(),tier=resolveRoll(r,g.pct),out=spiritSummonOutcome(tier),cost=Number(m.intensity)||1;
   S.play.magic=playCurMagic()-cost;
   if(tier==="Fumble"&&!S.xp.fumbled.includes(key))S.xp.fumbled.push(key);
   if(tier==="Critical")APP.markChecked(key);
   let text;
   if(out.arrives){const n=rollDice({n:1,sides:out.sides,mod:0}),arrival=n+" "+out.unit+(n>1?"s":"");
     m.summon={tier,roll:r,arrival,attitude:"",winner:"",service:""};
     text=m.name+" arrives in "+arrival;
     PM_MSG=text+". When it arrives: record its attitude, then its Willpower opposed to this roll ("+(r===100?"00":r)+", "+tier+"), and apply Core p.137.";}
   else if(out.retryTomorrow){m.summonRetryBarred=true;text="no answer; try again the following day";PM_MSG="The summoning fails: "+m.name+" doesn't come. Try again the following day.";}
   else {m.bondSuspended=true;text="fumble: the bond is suspended until amends are made";PM_MSG="Fumble: "+m.name+"'s bond is suspended until you make amends, with the GM (Core p.137).";}
   S.rollLog.unshift({label:"Summon "+m.name+" — Binding",pct:g.pct,roll:r===100?"00":r,tier,combat:false,oppTier:null,magic:text+", "+cost+" MP"});
   S.rollLog=S.rollLog.slice(0,8);render();},
 // AN-F03 (Core pp.134, 137): the GM records the arrived spirit's attitude, who
 // won the opposed roll and the service agreed. No effect is automated.
 summonRecord(idx,field,value){if(viewOnlyBlock())return;const m=spiritRecordByMagicIndex(idx);
   if(!m||!m.summon)return;
   if(field==="attitude"&&(value===""||SPIRIT_ARRIVAL_ATTITUDES.includes(value)))m.summon.attitude=value;
   else if(field==="winner"&&["","animist","spirit"].includes(value))m.summon.winner=value;
   else if(field==="service")m.summon.service=String(value||"").slice(0,400);
   else return;
   render();},
 summonEnd(idx){if(viewOnlyBlock())return;const m=spiritRecordByMagicIndex(idx);if(!m||!m.summon)return;
   m.summon=null;PM_MSG=m.name+" has gone. Its binding status is unchanged.";render();},
 spiritAmends(idx,confirmed){if(viewOnlyBlock())return;const m=spiritRecordByMagicIndex(idx);if(!m||!m.bondSuspended)return;
   if(!confirmed){PM_MSG="Tick that the GM confirms the amends first.";render();return;}
   m.bondSuspended=false;PM_MSG="Amends made: "+m.name+" can be summoned again.";render();},
 // AN-F04 (Core pp.135–136): create or upgrade a binding. The Experience Roll
 // cost is shown at the start and charged only when the GM confirms completion.
 vesselStart(idx,type,recipient){if(viewOnlyBlock())return;const m=spiritRecordByMagicIndex(idx);
   recipient=String(recipient||"").trim();
   const err=bindingVesselPreflight(m,type,recipient);if(err){PM_MSG=err;render();return;}
   const intensity=Number(m.intensity)||1,cost=bindingVesselCost(m,type,intensity);
   m.vesselWork={type,intensity,cost,recipient};
   PM_MSG="Binding "+m.name+" into a "+type+(recipient?" for "+recipient:"")+": "+cost+" Experience Roll"+(cost===1?"":"s")+" when complete, normally after a week of work.";render();},
 vesselComplete(idx,confirmed){if(viewOnlyBlock())return;const m=spiritRecordByMagicIndex(idx);if(!m||!m.vesselWork)return;
   if(!confirmed){PM_MSG="Tick that the GM confirms the binding is complete.";render();return;}
   const w=m.vesselWork;
   if(xpRollsAvailable()<w.cost){PM_MSG="Completing this binding needs "+w.cost+" Experience Roll"+(w.cost===1?"":"s")+"; you have "+xpRollsAvailable()+".";render();return;}
   S.xp.pool-=w.cost;
   m.vessel={type:w.type,intensity:w.intensity,recipient:w.recipient};m.bindingType=w.type;m.vesselWork=null;
   if(w.type!=="fetish")m.manifested=false;
   S.xp.history.unshift({type:"binding",label:"Binding: "+m.name+" ("+w.type+(w.recipient?", for "+w.recipient:"")+")",cost:w.cost});S.xp.history=S.xp.history.slice(0,25);
   PM_MSG="Binding complete: "+m.name+" is held in a "+w.type+". Spent "+w.cost+" Experience Roll"+(w.cost===1?"":"s")+"."+(w.recipient?" It uses "+w.recipient+"'s spirit slot, not yours (Core p.136).":"");render();},
 vesselCancel(idx){if(viewOnlyBlock())return;const m=spiritRecordByMagicIndex(idx);if(!m||!m.vesselWork)return;
   m.vesselWork=null;PM_MSG="Binding work cancelled. No Experience Rolls spent.";render();},
 // AN-F05 (Core p.136): a fetish-bound spirit is released as a Free Action and
 // returned for one Action Point, with no MP. A neutral or hostile spirit
 // resists: roll Binding.
 fetishRelease(idx){if(viewOnlyBlock())return;const m=spiritRecordByMagicIndex(idx);
   if(!m||m.bindingType!=="fetish"||m.spiritStatus!=="bound"||m.manifested)return;
   m.manifested=true;PM_MSG=m.name+" is out of its fetish (Free Action). It can go up to "+(Number(m.pow)||0)+" m from the fetish (its POW).";render();},
 fetishReturn(idx){if(viewOnlyBlock())return;const m=spiritRecordByMagicIndex(idx);
   if(!m||!m.manifested)return;
   const inFight=!!S.play.initiative;
   if(inFight&&playMaxAP()-S.play.apUsed<1){PM_MSG="Returning a spirit to its fetish takes 1 Action Point; none left this round.";render();return;}
   let ok=true,note="";
   if(m.spiritAttitude!=="friendly"){
     const key=magicSkillKey("Binding");
     if(!key){PM_MSG="A "+m.spiritAttitude+" spirit resists: you need the Binding skill to return it.";render();return;}
     const g=gradedPct(key,finalPct(key));
     if(g.pct===null){PM_MSG="Resolve this Binding test with your GM at the selected difficulty.";render();return;}
     const r=d100(),tier=resolveRoll(r,g.pct);ok=tier==="Critical"||tier==="Success";
     if(tier==="Fumble"&&!S.xp.fumbled.includes(key))S.xp.fumbled.push(key);
     if(tier==="Critical")APP.markChecked(key);
     S.rollLog.unshift({label:"Return "+m.name+" — Binding",pct:g.pct,roll:r===100?"00":r,tier,combat:false,oppTier:null,magic:ok?"back in its fetish":"refuses to return"});
     S.rollLog=S.rollLog.slice(0,8);note=ok?"":" It refuses; resolve with your GM.";
   }
   if(inFight)S.play.apUsed++;
   if(ok)m.manifested=false;
   PM_MSG=(ok?m.name+" is back in its fetish.":m.name+" stays out.")+(inFight?" 1 Action Point spent.":"")+note;render();},
 castMagic(idx){
   if(viewOnlyBlock())return;
   PM_MSG=null;
   const m=allMagic()[idx];if(!m)return;
   const trad=MAGIC_TRAD_MAP[m.tradition];if(!trad)return;
   // SO-C02: only the Invocation under way may continue while it is pending.
   if(S.play.sorceryCasting&&S.play.sorceryCasting.index!==idx){PM_MSG=sorceryCastingGuard("spell");render();return;}
   if(m.tradition==="animism"){
     PM_MSG="Animism requires a specific action: Trance, summoning (Core p.137), Binding, or spirit combat. Use the recorded spirit as a reference and resolve the action with your GM; generic spell casting is disabled to avoid inaccurate results.";
     render();return;
   }
   if(m.tradition==="mysticism"){
     const knownIndex=idx-S.magic.folk.length,record=S.magic.known[knownIndex];
     if(!record||record.tradition!=="mysticism"){PM_MSG="Talent record changed; cancel preparation and review it.";render();return;}
     const err=magicCastPreflight(m,playCurMagic(),devotionalCur());
     if(err){PM_MSG=err;render();return;}
     if(!magicSkillKey("Mysticism")){PM_MSG="Add the Mysticism skill before preparing a Talent.";render();return;}
     if(record.active){PM_MSG="This Talent is already marked active. End it before preparing it again.";render();return;}
     const ready=mysticismTalentReady(S.magic.known,knownIndex,Number(effectiveChars().POW));
     if(ready){PM_MSG=ready;render();return;}
     const limits=mysticismLimits(magicSkillPct("Mysticism"),magicSkillPct("Meditation"));
     const limitError=mysticismActivationCheck(S.magic.known,knownIndex,limits.individual,limits.combined);
     if(limitError){PM_MSG=limitError;render();return;}
     const total=Number(record.intensity),signature=JSON.stringify([record.name,record.intensity,record.talentCategory]);
     const pending=S.play.mysticismCasting;
     if(pending&&(pending.index!==idx||pending.signature!==signature||pending.total!==total)){
       PM_MSG="A Talent is already being prepared or its details changed. Cancel preparation before continuing.";render();return;
     }
     if(total>1&&!pending){S.play.mysticismCasting={index:idx,total,completed:1,signature};PM_MSG="Talent preparation turn 1 of "+total+" recorded. Roll Mysticism on the final turn (Core p.156).";render();return;}
     if(pending&&pending.completed+1<pending.total){pending.completed++;PM_MSG="Talent preparation turn "+pending.completed+" of "+pending.total+" recorded. No roll yet.";render();return;}
   }
   if(m.tradition==="theism"){
     const pi=theismPoolIndex(m),poolLimit=pi===null?null:devotionalRankLimit(pi);
     if(Number.isInteger(poolLimit)&&devotionalMax(pi)>poolLimit){PM_MSG="The recorded "+devotionalPoolLabel(pi)+" exceeds its confirmed rank limit ("+poolLimit+"). Review the pool in the builder before casting; saved points are unchanged.";render();return;}
     const pow=Number(effectiveChars().POW);
     if(Number.isSafeInteger(pow)&&pow>=1&&devotionalHeldTotal()>pow){PM_MSG="Your Devotional Pools together hold "+devotionalHeldTotal()+" points, more than POW ("+pow+"). Review them in the builder before casting (Core p.180).";render();return;}
     const assoc=theismDetails(m)?theismAssociationCheck(m):null;
     if(assoc){PM_MSG=assoc;render();return;}
     const err=magicCastPreflight(m,playCurMagic(),devotionalCur(pi??0));
     if(err){PM_MSG=err;render();return;}
     const details=theismDetails(m),pending=S.play.theismCasting;
     const signature=JSON.stringify([m.name,m.miracleLevel,m.miracleInstances,pi,magicNameKey(m.cult),exhortKeyForPool(pi)]);
     if(pending&&(pending.index!==idx||pending.signature!==signature||pending.total!==details.turns)){PM_MSG="A miracle is underway or its details changed. Cancel the exhortation before continuing.";render();return;}
     if(details.turns>1&&!pending){S.play.theismCasting={index:idx,total:details.turns,completed:1,signature};PM_MSG="Exhortation turn 1 of "+details.turns+" recorded. Roll on the final turn (Core p.181).";render();return;}
     if(pending&&pending.completed+1<pending.total){pending.completed++;PM_MSG="Exhortation turn "+pending.completed+" of "+pending.total+" recorded. No roll yet.";render();return;}
   }
   // Core p.165: Invocation roll takes place on the final turn of casting.
   // A Sorcery click starts/advances a tracker until that final turn. It does
   // not automatically spend action points or assume uninterrupted casting.
   if(m.tradition==="sorcery"){
     const err=magicCastPreflight(m,playCurMagic(),0)||sorceryCombineCheck(m);
     if(err){PM_MSG=err;render();return;}
     if(!sorceryRollKey(m)){PM_MSG=invocationOptions().length>1?"Choose which Invocation skill each spell in this casting comes from, in the builder.":"This character doesn't have the Invocation skill, so there's nothing to roll. Add it as a Professional Skill first.";render();return;}
     const total=sorceryCost(m).turns;
     const pending=S.play.sorceryCasting;
     const shaping=JSON.stringify(sorceryLevels(m)),combo=sorceryPendingCombo(m);
     if(pending && (pending.index!==idx || pending.name!==m.name || pending.total!==total || pending.shaping!==shaping || (pending.combo!==undefined&&pending.combo!==combo))){
       PM_MSG="Another Sorcery invocation is underway. Cancel it before changing spells or shaping.";render();return;
     }
     if(total>1 && !pending){
       S.play.sorceryCasting={index:idx,name:m.name,total,completed:1,shaping,combo};
       PM_MSG="Sorcery casting turn 1 of "+total+" recorded. Advance on the next casting turn; roll Invocation only on the last turn (Core p.165).";render();return;
     }
     if(pending && pending.completed+1<pending.total){
       pending.completed++;PM_MSG="Sorcery casting turn "+pending.completed+" of "+pending.total+" recorded. No Invocation roll yet.";render();return;
     }
   }
   const poolIdx=m.tradition==="theism"?theismPoolIndex(m):null;
   const blocking=magicCastPreflight(m,playCurMagic(),devotionalCur(poolIdx??0))||(m.tradition==="sorcery"?sorceryCombineCheck(m):null);
   if(blocking){PM_MSG=blocking;render();return;}
   const key=m.tradition==="sorcery"?sorceryRollKey(m):m.tradition==="theism"?exhortKeyForPool(poolIdx):magicSkillKey(trad.castSkill);
   if(!key){PM_MSG="This character doesn't have the "+trad.castSkill+" skill, so there's nothing to roll. Add it as a Professional Skill first.";render();return;}
   // D-5 (Core p.119): hurt while casting, as marked by the player or GM.
   const hurt=castingHurtEffect(S.play.castingHurt);
   if(hurt.pending){PM_MSG="Hurt while casting: record the Willpower result before the casting roll (Core p.119).";render();return;}
   if(hurt.fails){
     const what=S.play.castingHurt.kind==="major"?"a Major Wound":"mental domination";
     if(m.tradition==="sorcery")S.play.sorceryCasting=null;
     if(m.tradition==="mysticism")S.play.mysticismCasting=null;
     if(m.tradition==="theism")S.play.theismCasting=null;
     S.play.castingHurt=null;
     S.rollLog.unshift({label:magicLabel(m)+" — interrupted",pct:0,roll:"—",tier:"Failure",combat:false,oppTier:null,
       magic:"failed: "+what+" while casting (Core p.119); no roll, nothing spent automatically"});
     S.rollLog=S.rollLog.slice(0,8);PM_MSG="The casting fails because of "+what+" (Core p.119). Ask the GM about any cost.";render();return;
   }
   const extra=hurt.extra+(m.tradition==="sorcery"?(sorceryCost(m).combinedSpells||0)+(S.play.sorceryCasting?.gmHarder||0):0);
   const base=finalPct(key);let g=extra?sorceryInvocationGrade(key,base,extra):gradedPct(key,base);
   if(g.pct===null){PM_MSG=g.grade==="automatic"?"Automatic — the magic simply works.":"Hopeless — no casting can be attempted at this Grade.";render();return;}
   const r=d100();const tier=resolveRoll(r,g.pct);
   if(tier==="Fumble"&&!S.xp.fumbled.includes(key))S.xp.fumbled.push(key);
   if(tier==="Critical")APP.markChecked(key);
   let costTxt="",worked=(tier==="Critical"||tier==="Success");
   if(m.tradition==="folk"){
     const mp=tier==="Critical"?0:(tier==="Fumble"?d(3):1);
     // A fumble may demand more MP than remain; only deduct points owned.
     const paid=Math.min(mp,playCurMagic());
     if(paid>0)S.play.magic=playCurMagic()-paid;
     costTxt=mp===0?"no Magic Points (Critical)":paid+" Magic Point"+(paid!==1?"s":"")
       +(paid<mp?" ("+mp+" indicated by fumble; only "+paid+" available)":"");
   }else if(m.tradition!=="animism"){
     // Each tradition has its own spending outcome (Core pp.156, 165, 181).
     // Animism is not modeled as a generic spell cast; its Binding roll and
     // any spirit-summoning costs require the actual ritual context.
     const cost=m.tradition==="sorcery"?sorceryOutcomeCost(m,tier)
       :m.tradition==="theism"?theismOutcomeCost(m,tier)
       :m.tradition==="mysticism"?mysticismOutcomeCost(m,tier)
       :magicEntryCost(m);
     if(trad.pool==="devotional"){
       const pi=poolIdx??0;
       if(cost>devotionalCur(pi)){PM_MSG="Not enough left in the "+devotionalPoolLabel(pi)+" ("+devotionalCur(pi)+" of "+devotionalMax(pi)+") to invoke that.";render();return;}
       setDevotionalPool(pi,{used:devotionalPool(pi).used+cost});
       costTxt=cost+" from the "+devotionalPoolLabel(pi);
     }else if(trad.pool==="mp"&&cost>0){
       S.play.magic=playCurMagic()-cost;
       costTxt=cost+" Magic Point"+(cost>1?"s":"");
     }else costTxt="no point cost";
   }else costTxt="nothing spent";
   const tag=g.grade!=="standard"?" ("+GRADE_LABEL[g.grade]+")":"";
   if(m.tradition==="sorcery")S.play.sorceryCasting=null;
   if(m.tradition==="mysticism")S.play.mysticismCasting=null;
   if(m.tradition==="theism")S.play.theismCasting=null;
   S.play.castingHurt=null;
   S.rollLog.unshift({label:magicLabel(m)+" — "+trad.castSkill+tag,pct:g.pct,
     roll:r===100?"00":r,tier,combat:false,oppTier:null,
     magic:(worked?"cast":"failed")+", "+costTxt});
   S.rollLog=S.rollLog.slice(0,8);render();},
 /* age bands (Experience Table) */
 // Changing band changes the Bonus Skill Points pool, so warn if points are
 // already sitting in it rather than silently invalidating that step.
 pickAge(key){
   if(!AGE_MAP[key]||S.age.category===key)return;
   const prev=S.age.category, spent=aSum("bonus"), oldPool=bonusPool();
   S.age.category=key;
   const nwPool=bonusPool();
   if(spent>0&&nwPool!==oldPool
      &&!confirm("This age band changes your Bonus Skill Points from "+oldPool+" to "+nwPool
        +". The "+spent+" points you have already allocated stay where they are, but the Bonus Skills step will need rebalancing to the new total. Continue?")){
     S.age.category=prev;render();return;}
   // Keep the entered age; a mismatch needs correction or a GM exception.
   render();},
 rollAge(){const a=ageBand();let t=a.base;for(let i=0;i<a.n;i++)t+=d(6);
   S.age.years=t;S.concept.age=String(t);render();},
 ageYears(v){const n=v===""?null:Number(v);S.age.years=n;
   S.concept.age=n==null?"":String(n);render();},
 approveAgeRange(){if(ageRangeIssue()&&Number.isInteger(S.age.years)&&S.age.years>=0)S.age.rangeApproval=ageRangeKey();render();},
 recordAgeing(band,endResult,endTable,endLoss,willResult,willTable,willLoss,confirmed){
   if(viewOnlyBlock())return;
   const fail=msg=>{AGE_RECORD_MSG=msg;render();};
   const info=humanAgeingInfo(),n=Number(band),bands={40:["Early Middle Age","Easy"],50:["Middle Age","Standard"],60:["Late Middle Age","Hard"],70:["Old Age","Formidable"],80:["Advanced Old Age","Herculean"],90:["Dotage","Hopeless"]};
   if(!confirmed)return fail("Confirm the GM review and that these results were not previously applied.");
   if(!info||!bands[n]||n>info.age||!charsReady())return fail("Enter a valid human age and select an eligible band.");
   if(!["success","failure"].includes(endResult)||!["success","failure"].includes(willResult))return fail("Select both check outcomes.");
   const events=Array.isArray(S.age.ageingEvents)?S.age.ageingEvents:[];
   if(events.some(e=>e.band===bands[n][0]))return fail("This ageing band is already recorded.");
   const effects=[];
   for(const [result,table,loss,keys] of [[endResult,endTable,endLoss,["STR","CON","DEX"]],[willResult,willTable,willLoss,["INT","POW","CHA"]]]){
     if(result==="success")continue;
     const t=String(table).trim(),l=String(loss).trim();
     if(!/^[1-6]$/.test(t)||!/^[1-3]$/.test(l))return fail("For every failed check enter a 1d6 result (1–6) and a 1d3 loss (1–3).");
     effects.push({key:keys[Math.floor((Number(t)-1)/2)],table:Number(t),loss:Number(l)});
   }
   const before=effectiveChars();
   const terminal=effects.some(e=>before[e.key]-e.loss<=0);
   S.age.ageingEvents=events;events.push({band:bands[n][0],grade:bands[n][1],endurance:endResult,willpower:willResult,effects,terminal});
   AGE_RECORD_MSG=terminal?"Ageing recorded. A characteristic reached zero; discuss terminal frailty with the GM.":"Ageing results recorded; current characteristics and derived values have been updated.";render();},
 undoAgeing(){if(viewOnlyBlock())return;const events=S.age?.ageingEvents;
   if(!Array.isArray(events)||!events.length)return;
   if(!confirm("Remove the most recently recorded ageing band? This recalculates current characteristics; later training and improvements remain."))return;
   events.pop();AGE_RECORD_MSG="The most recently recorded ageing band was removed.";render();},
 ageingReview(status,note){if(viewOnlyBlock()||!["resolved","override"].includes(status))return;
   S.age.ageingReview={key:ageingReviewKey(),status,note:String(note||"").slice(0,300)};render();},
 // Official Core Background Events: keep rolled d100 results and a player's
 // brief summary, rather than reproducing the copyrighted table in the app.
 rollCoreBackgroundEvents(){
   if(VIEW_ONLY)return;
   const count=coreBackgroundRollCount();
   const saved=S.age.coreEvents||[];
   if(saved.length && !confirm("Replace your existing official Background Event rolls and notes?"))return;
   S.age.coreEventsSkipped=false;
   S.age.coreEvents=Array.from({length:count},()=>({roll:d100(),summary:""}));render();
 },
 skipCoreBackgroundEvents(){if(VIEW_ONLY)return;S.age.coreEventsSkipped=true;render();},
 editCoreBackgroundEvent(i,v){
   if(!S.age.coreEvents||!S.age.coreEvents[i])return;
   S.age.coreEvents[i].summary=String(v).slice(0,500);render();
 },
 clearCoreBackgroundEvents(){
   if(S.age.coreEvents?.length && !confirm("Clear official Background Event rolls and notes?"))return;
   S.age.coreEvents=[];render();
 },
 // Life Events: one per age band above Young (a Young character has barely
 // had time for any). House content, clearly flagged as such in the UI.
 rollLifeEvents(){
   const n=AGE_CATEGORIES.findIndex(a=>a.key===S.age.category);
   const count=Math.max(0,n);
   const pool=LIFE_EVENTS.slice();const picked=[];
   for(let i=0;i<count&&pool.length;i++)picked.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
   S.age.events=picked.map(e=>({t:e.t,effect:e.effect,applied:false}));
   render();},
 clearLifeEvents(){S.age.events=[];render();},
 delLifeEvent(i){S.age.events.splice(i,1);render();},
 // Apply an event's mechanical consequence through the app's existing
 // systems — a real Passion at its correct starting value, a real inventory
 // row, a real change to starting silver. Nothing bespoke.
 applyLifeEvent(i){
   const ev=S.age.events[i];if(!ev||ev.applied||!ev.effect)return;
   const f=ev.effect;
   if(f.type==="passion"){
     if(!S.passions.some(p=>p.name===f.name))
       S.passions.push({name:f.name,type:f.ptype||"org",subjPOW:"",subjCHA:""});
   }else if(f.type==="item"){
     S.inventory.push({name:f.name,qty:1,enc:f.enc||0});
   }else if(f.type==="silver"){
     // Expressed as a percentage of starting money so it scales with culture
     // and social class instead of being a flat number that means something
     // different to a Primitive and a Civilised character.
     const t=baseStartingMoney();
     if(!t){BUILDER_MSG="Roll your starting money on the Money & Gear step first — this event adjusts it by "+f.pct+"%.";render();return;}
     S.money.eventAdjustment=(S.money.eventAdjustment??0)+Math.round(t*f.pct/100);
   }
   ev.applied=true;render();},
 /* species (non-human characters) */
 // Switching species changes the characteristic dice, so anything already
 // rolled or built is meaningless afterwards — same reasoning, and the same
 // confirmation, as switching character tier.
 pickSpecies(key){
   if(key==="creature"&&S.species==="creature")return;
   if(key!=="human" && key!=="" && key!==null && S.species!==key && !(Object.hasOwn(SPECIES_MAP,key)&&SPECIES_MAP[key].playable)){alert("That species can't be chosen for new characters.");return;}
   const nw=(key==="human"||!key)?(key||null):key;
   if(S.species===nw)return;
   if(charsReady()&&!confirm("Switching species resets your characteristics — each species rolls its own characteristic dice. Continue?")){render();return;}
   S.species=nw;S.creaturePc=null;
   CHARS.forEach(c=>S.chars[c]=null);S.poolA=[];S.poolB=[];S.assignA={};S.assignB={};
   render();},
 // CRTR-B18: play a creature the GM approved (Core pp.218–219). The player
 // pastes its stat block (the GM tracker can copy it) and confirms approval.
 creaturePcDraft(v){CREATURE_PC_DRAFT=String(v||"").slice(0,6000);CREATURE_PC_MSG=[];render();},
 creaturePcApproved(v){CREATURE_PC_APPROVED=!!v;},
 useCreaturePc(){
   if(viewOnlyBlock())return;
   const el=$("#creaturePcText"),ok=$("#creaturePcApproved");
   if(el)CREATURE_PC_DRAFT=String(el.value||"").slice(0,6000);
   const p=parseCreatureStatBlock(CREATURE_PC_DRAFT);
   const problems=[...p.errors,...(p.unread.length?["Lines not understood: "+p.unread.join(" · ")]:[])];
   if(ok)CREATURE_PC_APPROVED=!!ok.checked;
   if(!problems.length)problems.push(...creaturePcProblems(p.creature,CREATURE_PC_APPROVED));
   if(problems.length){CREATURE_PC_MSG=problems;render();return;}
   if(charsReady()&&!confirm("Playing this creature resets your characteristics — it rolls its own characteristic dice. Continue?"))return;
   S.species="creature";S.creaturePc={...p.creature,gmApproved:true,approvedOn:new Date().toISOString().slice(0,10)};
   CHARS.forEach(c=>S.chars[c]=null);S.poolA=[];S.poolB=[];S.assignA={};S.assignB={};
   CREATURE_PC_DRAFT="";CREATURE_PC_MSG=[];CREATURE_PC_APPROVED=false;render();},
 // Non-human characteristics are rolled per characteristic off that species'
 // own dice, not from the two shared human pools (a dwarf's STR 2d6+9 and DEX
 // 3d6 aren't interchangeable, so there is nothing to allocate between).
 // Pulp/Paragon still get the book's "roll one extra die and drop the lowest"
 // treatment, generalised to whatever die the species uses.
 rollSpeciesAll(){const sp=speciesDef();if(!sp)return;
   CHARS.forEach(c=>{S.chars[c]=rollSpeciesChar(sp,c);});render();},
 rollSpeciesOne(c){const sp=speciesDef();if(!sp)return;
   S.chars[c]=rollSpeciesChar(sp,c);render();},
 speciesAverages(){const sp=speciesDef();if(!sp)return;
   CHARS.forEach(c=>{S.chars[c]=sp.avg[c];});render();},
 archetype(name){
   if(S.archetype===name)return;
   if(charsReady()&&!confirm("Switching character tier resets your characteristics — the dice and point-build pools differ by tier. Continue?"))return;
   S.archetype=name;S.archAdvantages=[];
   CHARS.forEach(c=>S.chars[c]=null);S.poolA=[];S.poolB=[];S.assignA={};S.assignB={};
   render();},
 toggleAdv(key){
   const n=ARCHETYPES[S.archetype].advantages;
   const i=S.archAdvantages.indexOf(key);
   if(i>=0)S.archAdvantages.splice(i,1);
   else{if(S.archAdvantages.length>=n)return;S.archAdvantages.push(key);}
   render();},
 setMode(mode){
   if(S.creationMode===mode)return;
   const hasWork=S.culture||S.career||S.qProf.some(Boolean)||aSum("culture")||aSum("career")||aSum("bonus")||aSum("quick");
   if(hasWork&&!confirm("Switching between Full Creation and Quick Character resets Culture/Career/Skill allocations made so far. Continue?"))return;
   S.creationMode=mode;
   // Skill-step indices change between Full and Quick. A Culture override
   // must not become permission to bypass Quick Skills after its reset.
   S.overrides=Object.fromEntries(Object.entries(S.overrides||{}).filter(([step])=>Number(step)<2));
   S.culture=null;S.cultChoice=[];S.cultProf=[null,null,null];S.cultProfSpec=["","",""];S.cultStyleOn=false;S.cultStyleName="";
   S.career=null;S.carProf=[null,null,null];S.carProfSpec=["","",""];S.carStyles=[];
   S.customCareer={isCustom:false,name:"",std:[],prof:[],styleSlots:0};
   S.hobby=null;S.hobbySpec="";
   S.qProf=[null,null,null];S.qProfSpec=["","",""];S.qStyleOn=false;S.qStyleName="";
   S.alloc={culture:{},career:{},bonus:{},quick:{}};
   // Creation choices were reset. Retain links only for skills that still
   // exist (for example, Literacy learned through advancement).
   if(S.literacyLinks){const em=entryMap();
     for(const [key,language] of Object.entries(S.literacyLinks))
       if(!em[key]||!em[language])delete S.literacyLinks[key];}
   S.step=0;render();window.scrollTo(0,0);},
 qStyle(on){S.qStyleOn=on;if(on)S.alloc.quick["style:quick"]=5;else delete S.alloc.quick["style:quick"];this.skillsChanged();},
 /* culture */
 pickCulture(n){if(!Object.hasOwn(CULTURES,n)||S.culture===n)return;
   // The initial five points per standard skill are seeded automatically;
   // do not warn about those alone before the player has made changes.
   const base=S.culture&&Object.hasOwn(CULTURES,S.culture)?new Set(CULTURES[S.culture].std.map(sk=>"std:"+sk)):new Set();
   const changed=!!S.culture&&(S.cultChoice.length>0||S.cultProf.some(Boolean)||
     Object.entries(S.alloc.culture).some(([key,value])=>base.has(key)?value!==5:value!==0));
   if(changed&&!confirm("Changing culture resets your cultural skill choices and cultural point allocations. Some bonus points on removed professional skills may also return to the pool. Continue?"))return;
   S.culture=n;S.cultChoice=[];
   S.cultProf=[null,null,null];S.cultProfSpec=["","",""];S.alloc.culture={};
   CULTURES[n].std.forEach(sk=>{S.alloc.culture["std:"+sk]=5;});
   this.skillsChanged();},
 cultChoice(sk){const c=CULTURES[S.culture];const i=S.cultChoice.indexOf(sk);
   if(i>=0){S.cultChoice.splice(i,1);delete S.alloc.culture["std:"+sk];}
   else{if(S.cultChoice.length>=c.choice.pick){const removed=S.cultChoice.shift();delete S.alloc.culture["std:"+removed];}
     S.cultChoice.push(sk);S.alloc.culture["std:"+sk]=5;}
   this.skillsChanged();},
 cultStyle(on){
   if(on===S.cultStyleOn)return;
   if(!on){
     const def=S.styleDefs["style:cult"];
     const hasWork=!!(S.cultStyleName||"").trim()||["culture","career","bonus"].some(ph=>aGet(ph,"style:cult")>0)||
       S.carStyles.some(cs=>cs&&cs.mode==="link")||!!(def&&((def.weapons||[]).length||(def.traits||[]).length));
     if(hasWork&&!confirm("Removing the cultural Combat Style returns its allocated points to their pools and unlinks career styles. Continue?")){render();return;}
   }
   S.cultStyleOn=on;if(!on){delete S.alloc.culture["style:cult"];delete S.alloc.career["style:cult"];delete S.alloc.bonus["style:cult"];
   S.carStyles.forEach(cs=>{if(cs&&cs.mode==="link")cs.mode="new";});}
   else S.alloc.culture["style:cult"]=0;
   this.skillsChanged();},
 pickProf(which,i,name){
   const picks=which==="cult"?S.cultProf:(which==="car"?S.carProf:S.qProf),
     specs=which==="cult"?S.cultProfSpec:(which==="car"?S.carProfSpec:S.qProfSpec);
   const ph=which==="cult"?"culture":(which==="car"?"career":"quick");
   // Repeated offers can share a base name; reselecting the same skill must
   // not erase its existing speciality and points.
   if((picks[i]||"")===(name||""))return;
   // Reconciliation returns points only if no remaining choice uses the skill.
   picks[i]=name||null;specs[i]="";
   if(name&&(which==="cult"||which==="quick")&&S.alloc[ph][profKey(name,"")]===undefined)S.alloc[ph][profKey(name,"")]=5;
   this.skillsChanged();},
 profSpec(which,i,v){
   const picks=which==="cult"?S.cultProf:(which==="car"?S.carProf:S.qProf),
     specs=which==="cult"?S.cultProfSpec:(which==="car"?S.carProfSpec:S.qProfSpec);
   const ph=which==="cult"?"culture":(which==="car"?"career":"quick");
   const old=profKey(picks[i],specs[i]);const nw=profKey(picks[i],v);
   const wasBlank=!String(specs[i]||"").trim();specs[i]=v;
   const oldStillSelected=picks.some((p,j)=>p&&profKey(p,specs[j])===old);
   if(S.alloc[ph][old]!==undefined&&old!==nw&&!oldStillSelected){S.alloc[ph][nw]=(S.alloc[ph][nw]||0)+S.alloc[ph][old];delete S.alloc[ph][old];}
   // Naming a previously unspecialised legacy skill should carry its bonus
   // points with it when no other source still owns the old skill.
   if(wasBlank&&old!==nw&&S.alloc.bonus[old]!==undefined&&!acquiredProfs().some(p=>p.key===old)){
     S.alloc.bonus[nw]=(S.alloc.bonus[nw]||0)+S.alloc.bonus[old];delete S.alloc.bonus[old];
   }
   this.skillsChanged();},
 /* career */
 pickCareer(n){
   if(n!=="__custom__"&&!Object.hasOwn(CAREERS,n))return;
   if(n==="__custom__"&&S.customCareer.isCustom)return;
   if(n!=="__custom__"&&S.career===n&&!S.customCareer.isCustom)return;
   const hasCareerWork=aSum("career")>0||S.carProf.some(Boolean)||S.carStyles.some(cs=>cs&&(cs.name||"").trim());
   if(hasCareerWork&&!confirm("Changing career resets your career skill choices, Combat Style details and career point allocations. Continue?"))return;
   if(n==="__custom__"){
     S.customCareer.isCustom=true;S.career=null;
     if(!Array.isArray(S.customCareer.profOffers))S.customCareer.profOffers=[];
     S.carProf=[null,null,null];S.carProfSpec=["","",""];S.alloc.career={};
     S.carStyles=Array(S.customCareer.styleSlots).fill(null).map(()=>({mode:"new",name:""}));
     this.skillsChanged();
   }else{
     S.customCareer.isCustom=false;S.career=n;
     S.carProf=[null,null,null];S.carProfSpec=["","",""];S.alloc.career={};
     // A slot the book calls "Cultural Style" is the style learned from the
     // culture (Warrior, Core p.33 note 6; Mystic, p.31), if there is one.
     S.carStyles=CAREERS[n].styleSlots.map(slot=>slot==="Cultural Style"&&S.cultStyleOn?{mode:"link",link:"style:cult",name:""}:{mode:"new",name:""});this.skillsChanged();
   }
 },
 customCareerName(v){S.customCareer.name=v;
   const button=document.getElementById("custom-career-continue");
   if(button)button.disabled=!v.trim()||S.customCareer.std.length+S.customCareer.styleSlots>7;},
 confirmCustomCareer(){
   if(!S.customCareer.name.trim()||S.customCareer.std.length+S.customCareer.styleSlots>7)return;
   S.career="__custom__";this.skillsChanged();},
 editCustomCareer(){if(S.customCareer.isCustom){
   if(!Array.isArray(S.customCareer.profOffers))S.customCareer.profOffers=S.carProf.filter(Boolean);
   S.career=null;}render();window.scrollTo(0,0);},
 customCareerOffer(i,v){if(i<0||i>=7)return;
   if(!Array.isArray(S.customCareer.profOffers))S.customCareer.profOffers=[];
   S.customCareer.profOffers[i]=v;render();},
 customCareerStd(skill){const i=S.customCareer.std.indexOf(skill);
   if(i>=0)S.customCareer.std.splice(i,1);
   else S.customCareer.std.push(skill);
   this.skillsChanged();},
 customCareerStyles(n){
   if(!Number.isInteger(n)||n<0||n>7)return;
   const old=S.carStyles.length;
   if(n<old){
     const hasWork=S.carStyles.slice(n).some((cs,j)=>{
       const key="style:k"+(n+j),def=S.styleDefs[key];
       return !!(cs&&((cs.name||"").trim()||cs.mode==="link"))||
         aGet("career",key)>0||aGet("bonus",key)>0||!!(def&&((def.weapons||[]).length||(def.traits||[]).length));
     });
     if(hasWork&&!confirm("Reducing Combat Style slots removes the affected career styles and may return their points to the pool. Continue?")){render();return;}
   }
   S.customCareer.styleSlots=n;
   if(n<old)S.carStyles=S.carStyles.slice(0,n);
   else for(let i=old;i<n;i++)S.carStyles.push({mode:"new",name:""});
   this.skillsChanged();},
 carStyleMode(i,m){const cs=S.carStyles[i];
   if(!cs||cs.mode===m)return;
   // Reconciliation keeps allocations for a cultural style still used by
   // another career slot and returns genuinely unavailable points to the pool.
   cs.mode=m;this.skillsChanged();},
 carStyleName(i,v){S.carStyles[i].name=v;this.skillsChanged();},
 skillsChanged(){reconcileSkillAllocations();render();},
 literacyLink(key,language){
   if(VIEW_ONLY)return;
   const em=entryMap();
   if(!key.startsWith("prof:Literacy|")||!em[key])return;
   if(language&&(!em[language]||(language!=="std:Native Tongue"&&!language.startsWith("prof:Language|"))))return;
   if(!S.literacyLinks||typeof S.literacyLinks!=="object")S.literacyLinks={};
   if(language)S.literacyLinks[key]=language;else delete S.literacyLinks[key];
   render();},
 hobbySpec(v){const old=profKey(S.hobby,S.hobbySpec),wasBlank=!String(S.hobbySpec||"").trim();
   S.hobbySpec=v;const nw=profKey(S.hobby,v);
   if(S.hobby!=="__combat_style__"&&wasBlank&&old!==nw&&S.alloc.bonus[old]!==undefined&&!acquiredProfs().some(p=>p.key===old)){
     S.alloc.bonus[nw]=(S.alloc.bonus[nw]||0)+S.alloc.bonus[old];delete S.alloc.bonus[old];
   }
   this.skillsChanged();},
 clearAllocation(phase,key){if(VIEW_ONLY)return;delete S.alloc[phase][key];render();},
 /* allocations */
 aAdj(ph,key,dir){const {pool,max}=phaseLimits(ph);
   const v=aGet(ph,key)+dir;
   if(v<0||v>max)return;
   if(dir>0&&aSum(ph)>=pool)return;
   S.alloc[ph][key]=v;render();},
 cultStyleSmallAlloc(v){S.cultStyleSmallAlloc=!!v;render();},
 aSet(ph,key,val){const {pool,max}=phaseLimits(ph);
   let v=Math.max(0,Math.min(max,parseInt(val,10)||0));
   const others=aSum(ph)-aGet(ph,key);
   v=Math.min(v,pool-others);
   S.alloc[ph][key]=v;render();},
 /* bonus */
 hobby(name){if(S.hobby){delete S.alloc.bonus[S.hobby==="__combat_style__"?"style:hobby":profKey(S.hobby,S.hobbySpec)];}
   S.hobby=name||null;S.hobbySpec="";this.skillsChanged();},
 /* Core Culture & Community, pp.21–25: narrative choices, not free mechanical bonuses. */
 communityField(key,value){
   if(!["family","parents","siblings","reputation","partyTie","resources","household"].includes(key))return;
   S.community[key]=String(value).slice(0,2000);render();
 },
 rollFamily(table){debounceFire("rollFamily:"+table,()=>{
   if(VIEW_ONLY||!Object.hasOwn(FAMILY_TABLES,table))return;
   S.community.rolls=S.community.rolls||{};
   if(S.community.rolls[table]&&!confirm("Replace the saved "+FAMILY_TABLES[table].toLowerCase()+" roll? Your written notes and named connections will remain."))return;
   S.community.rolls[table]=familyTableResult(table,d(100));render();
 });},
 rollHousehold(which){debounceFire("rollHousehold:"+which,()=>{
   if(VIEW_ONLY||!["marriage","children"].includes(which))return;
   const key=which==="marriage"?"marriageRoll":"childrenRoll";
   if(S.community[key]&&!confirm("Replace the saved "+which+" roll? Your household notes will remain."))return;
   if(which==="marriage"){
     const cha=effectiveChars().CHA;if(!Number.isSafeInteger(cha)||cha<0)return;
     S.community[key]=marriageResult(d(100),cha*2);
   }else S.community[key]=childrenResult(ageBand().key);
   render();
 });},
 communityAdd(){debounceFire("communityAdd",()=>{S.community.connections.push({type:"Contact",name:"",notes:""});render();});},
 communityRemove(i){debounceFire("communityRemove"+i,()=>{if(i>=0&&i<S.community.connections.length)S.community.connections.splice(i,1);render();});},
 communityConnection(i,key,value){
   const row=S.community.connections[i];if(!row)return;
   if(key==="type")row.type=["Ally","Contact","Rival","Enemy"].includes(value)?value:"Contact";
   else if(key==="name"||key==="notes")row[key]=String(value).slice(0,key==="name"?160:1000);
   render();
 },
 /* cult & community */
 // Membership changes are logged on the Cult step.
 // (cultLog/cultPromoted live in play.js beside CULT_MSG.)
 // OR-C03: switching or leaving records the old membership; nothing learned is lost.
 pickCult(key){if(viewOnlyBlock()||!CULT_ARCHETYPES.some(a=>a.key===key))return;
   const cur=S.cultMembership.archetype;
   if(cur===key){this.leaveCult();return;}
   if(cur&&!this.leaveCult())return;
   const rejoin=(S.cultFormer||[]).some(f=>f.archetype===key);
   S.cultMembership={archetype:key,name:"",rank:0,rankYears:0,cultSkills:[],startingRankGM:false,history:S.cultMembership.history||[]};
   cultLog("Joined "+cultDisplayName(S.cultMembership)+" at "+cultRankTitle(cultArch(),0)+(rejoin?" (rejoined)":""));
   CULT_MSG=(S.cultFormer||[]).length?"Joined. Anything from former organisations stays recorded; their discounts and new miracles don't carry over unless the GM approves.":"";render();},
 cultField(f,v){if(viewOnlyBlock()||!S.cultMembership.archetype)return;
   if(f==="name"){S.cultMembership.name=String(v).slice(0,160);render();return;}
   if(f!=="rank")return;
   const n=Number(v);if(!Number.isInteger(n)||n<0||n>=CULT_TIERS.length)return;
   // OR-C01: the picker sets a starting rank only; later ranks come by promotion.
   if(cultPromoted()){CULT_MSG="Rank now changes by promotion only; the starting rank is fixed once promoted.";render();return;}
   if(n>0&&!confirm("Start at "+cultRankTitle(cultArch(),n)+"? The cult's own professional magicians may start one rank up (Core p.195); anything more is for a veteran. Either way your GM agrees it.")){CULT_MSG="Starting rank not changed.";render();return;}
   S.cultMembership.rank=n;S.cultMembership.startingRankGM=n>0;CULT_MSG=n>0?"GM-approved starting rank recorded.":"";render();},
 cultYears(v){if(viewOnlyBlock()||!S.cultMembership.archetype)return;const n=Number(String(v).trim());
   if(!Number.isSafeInteger(n)||n<0||n>200){CULT_MSG="Years must be a whole number from 0 to 200.";render();return;}
   S.cultMembership.rankYears=n;CULT_MSG="";render();},
 cultSkill(key,on){if(viewOnlyBlock()||!S.cultMembership.archetype||typeof key!=="string")return;
   const set=new Set(S.cultMembership.cultSkills||[]);if(on)set.add(key);else set.delete(key);
   S.cultMembership.cultSkills=[...set].slice(0,40);render();},
 cultPromote(gmOk,override){if(viewOnlyBlock())return;const c=cultPromotionCheck();
   if(!c||!c.next){CULT_MSG="There is no higher rank.";render();return;}
   if(!c.eligible&&!override){CULT_MSG="Not yet: "+c.missing.join("; ")+". Promotion stays the organisation's decision (Core pp.196–198).";render();return;}
   if(!gmOk){CULT_MSG="Tick that the GM (for the organisation) approves the promotion"+(c.rule.deed?", including "+c.rule.deed:"")+".";render();return;}
   const a=cultArch(),from=cultRankTitle(a,S.cultMembership.rank);
   S.cultMembership.rank=c.next;S.cultMembership.rankYears=0;
   cultLog("Promoted "+from+" → "+cultRankTitle(a,c.next)+(c.eligible?"":" (GM override: "+c.missing.join("; ")+")"));
   CULT_MSG="Promoted to "+cultRankTitle(a,c.next)+". Years at rank reset to 0.";render();},
 leaveCult(){if(viewOnlyBlock()||!S.cultMembership.archetype)return false;
   const name=cultDisplayName(S.cultMembership);
   // A same-day pick with nothing recorded since is a correction, not a departure.
   if(cultUntouchedPick()){const h=S.cultMembership.history||[];h.pop();
     S.cultMembership={archetype:null,name:"",rank:0,rankYears:0,cultSkills:[],startingRankGM:false,history:h};CULT_MSG="";render();return true;}
   if(!confirm("Leave "+name+"? Its skill and your history stay; its training discount and new miracles stop (Core pp.196–200)."))return false;
   const date=new Date().toISOString().slice(0,10);
   S.cultFormer=(S.cultFormer||[]).concat([{archetype:S.cultMembership.archetype,name:S.cultMembership.name||"",rank:S.cultMembership.rank||0,left:date}]).slice(-20);
   cultLog("Left "+name+" as "+cultRankTitle(cultArch(),S.cultMembership.rank||0));
   S.cultMembership={archetype:null,name:"",rank:0,rankYears:0,cultSkills:[],startingRankGM:false,history:S.cultMembership.history};
   CULT_MSG="Left "+name+". Its skill stays on the sheet.";render();return true;},
 /* passions */
 // Bound to both pointerdown and click in render.js (see the button markup
 // in stepPassions): a click immediately following an edit in another field
 // (e.g. typing a passion name then clicking "+ add passion" without
 // clicking elsewhere first) can have its click event resolve against a
 // stale button reference -- the preceding field's onchange fires on blur,
 // which calls render() and replaces the whole step's DOM, including this
 // button, before the click actually dispatches. pointerdown fires
 // immediately on press, before that blur/render cycle, so it isn't
 // affected; debounceFire absorbs the click that (still) follows it so a
 // normal press only ever adds one passion.
 addPas(){debounceFire('addPas',()=>{S.passions.push({name:"",type:"org",subjPOW:"",subjCHA:""});render();});},
 delPas(i){debounceFire('delPas'+i,()=>{S.passions.splice(i,1);render();});},
 pas(i,f,v){
   if(VIEW_ONLY||!S.passions[i])return;
   if(f==="startingOverride"){
     if(String(v).trim()==="")delete S.passions[i].startingOverride;
     else {const n=Number(v);if(!Number.isSafeInteger(n)||n<0)return;S.passions[i].startingOverride=n;}
   }else if(f==="type"){if(!Object.hasOwn(PASSION_TYPES,v))return;S.passions[i][f]=v;}
   else if(["name","subjPOW","subjCHA"].includes(f))S.passions[i][f]=String(v).slice(0,2000);
   else return;
   render();
 },
 pasFromCulture(){if(!S.culture)return;const c=CULTURES[S.culture];
   // Loyalty to a chief is person-based; Loyalty to a town is place-based.
   // Love and Hate suggestions still need the player to select a target type.
   const types=[S.culture==="Civilised"?"place":"platonic","romantic","averse"];
   c.passions.forEach((name,i)=>{if(!S.passions.some(p=>p.name===name))
     S.passions.push({name,type:types[i]||"org",subjPOW:"",subjCHA:""});});
   render();},
 pasFromCult(){const a=cultArch();if(!a)return;
   const name=(a.passion||"Loyalty to ")+(S.cultMembership.name||a.name);
   if(!S.passions.some(p=>p.name===name))S.passions.push({name,type:"org",subjPOW:"",subjCHA:""});
   render();},
 /* money & inventory */
 rollMoney(){S.money.dice=[d(6),d(6),d(6),d(6)];render();},
 mon(f,v){
   if(f==="socialClass"){S.money[f]=v;S.money.classRoll=null;render();return;}
   const n=Number(v);
   // Refuse invalid, negative or implausible currency entries rather than
   // silently converting them to zero and losing the player's input.
   if(!Number.isFinite(n)||n<0||(f==="mod"&&n===0))return;
   S.money[f]=n;render();},
 pickSocialClass(name){if(!name)return;const list=SOCIAL_CLASSES[S.culture]||[];
   const opt=list.find(([n])=>n===name);if(!opt)return;
   S.money.socialClass=opt[0];S.money.mod=opt[1];S.money.classRoll=null;render();},
 rollSocialClass(){
   if(!SOCIAL_CLASS_ROLL_BOUNDS[S.culture])return;
   if(S.money.socialClass&&!confirm("Rolling will replace the selected social class and money modifier. Continue?"))return;
   const roll=d100(),result=socialClassForRoll(S.culture,roll);
   S.money.socialClass=result[0];S.money.mod=result[1];S.money.classRoll={roll,culture:S.culture,className:result[0]};render();},
 // Same stale-DOM-click race addPas() guards against below -- these sit
 // right next to the item name/qty/enc fields in the Inventory table.
 addCoreTool(index){
   if(index==="")return;
   const i=Number(index);
   if(!Number.isInteger(i)||i<0||i>=CORE_TOOLS.length)return;
   const [name,enc,cost]=CORE_TOOLS[i];
   S.inventory.push({name,qty:1,enc,cost});
   render();
 },
 invAdd(){debounceFire('invAdd',()=>{S.inventory.push({name:"",qty:1,enc:0,cost:0});render();});},
 invDel(i){debounceFire('invDel'+i,()=>{S.inventory.splice(i,1);render();});},
 inv(i,f,v){
   const it=S.inventory[i];if(!it)return;
   if(f==="name")it.name=v;
   else if(f==="wornClothing")it.wornClothing=v===true;
   else{const n=Number(v);if(!Number.isFinite(n)||n<0||(f==="qty"&&!Number.isInteger(n)))return;it[f]=n;}
   render();},
 /* weapons & armour */
 toggleWeapon(name){const i=S.gearWeapons.indexOf(name);
   if(i>=0)S.gearWeapons.splice(i,1);else S.gearWeapons.push(name);render();},
 // One armour for every place that can take it.
 armorSuit(material){
   S.armorSubstance??={};
   for(const l of ARMOR_LOCATIONS)if(allArmorMaterialsFor(l).some(m=>m.name===material)){if(armorNameAt(l)!==material)delete S.armorSubstance[l];S.armor[l]=material;}
   render();},
 setArmor(loc,material){
   const locations=loc==="Each Arm"||loc==="Each Leg"?["Right "+loc.slice(5),"Left "+loc.slice(5)]:[loc];
   S.armorSubstance??={};
   for(const location of locations){
     if(armorNameAt(location)!==material)delete S.armorSubstance[location];
     S.armor[location]=material;
   }
   render();
 },
 setArmorSubstance(loc,material){
   if(!ARMOR_LOCATIONS.includes(loc)||armorNameAt(loc)==="None"||!Object.hasOwn(ARMOR_MAP,armorNameAt(loc)))return;
   S.armorSubstance??={};
   if(Object.hasOwn(MATERIAL_ENC_MULT,material))S.armorSubstance[loc]=material;
   else delete S.armorSubstance[loc];
   render();
 },
 /* combat style composition — any number of weapons/traits, Character Builder only */
 toggleStyleWeapon(key,name){toggleInList(styleDef(key).weapons,name);render();},
 toggleStyleTrait(key,name){const list=styleDef(key).traits;
   // Removing always works; adding offers every trait in the list (owner, 2026-12-26).
   if(!list.includes(name)&&!offeredCombatTraits().some(t=>t.name===name))return;
   toggleInList(list,name);render();},
 /* roller */
 roll(key){const em=entryMap();const e=em[key];if(!e)return;
   if(fatigueNoActivity()){PM_MSG=fatigueNoActivity();render();return;}
   // SO-C02 (Core p.119): an evade is a Reactive Action; other skills break an Invocation.
   {const g=sorceryCastingGuard(key==="std:Evade"?"reactive":key.startsWith("style:")?"attack":"skill");if(g){PM_MSG=g;render();return;}
    if(key==="std:Evade"&&S.play.sorceryCasting)S.play.sorceryCasting.reacted=true;}
   if(isSpokenLanguage(key)){PM_MSG="Spoken language measures fluency. Roll the relevant skill, capped by fluency if the GM calls for it.";render();return;}
   PM_MSG=null;
   const base=finalPct(key);const g=gradedPct(key,base);
   if(g.pct===null){PM_MSG=g.grade==="automatic"?"Automatic — no roll needed, it just succeeds.":"Hopeless — no attempt can be made at this Grade.";render();return;}
   const pct=g.pct;const r=d100();
   const tag=g.grade!=="standard"?" ("+GRADE_LABEL[g.grade]+")":"";
   const tier=resolveRoll(r,pct);
   // Experience Rolls (core rulebook pp.71-73): a Fumble flags this skill
   // for a free +1% next time the player runs Improve Skills — automatic
   // here so nobody has to remember to mark it by hand. A Critical does NOT
   // grant that same automatic +1% (verified against the book — a common
   // misconception carried over from other d100 games); it DOES mark the
   // skill "checked" under the separate, newer checked-skill/Experience
   // Modifier system (Myth's reconstruction, not book-verified yet — see
   // xpBonusRolls() in engine.js) -- a different mechanic, not a
   // contradiction of the note above.
   if(tier==="Fumble"&&!S.xp.fumbled.includes(key))S.xp.fumbled.push(key);
   if(tier==="Critical")APP.markChecked(key);
   PM_EFFECT_ROLL_REF=null;
   S.rollLog.unshift({label:e.label+tag,pct,roll:r===100?"00":r,tier,combat:key.startsWith("style:")||key==="std:Evade"||key==="std:Unarmed",combatKind:key==="std:Evade"?"evade":"style",oppTier:null,...(key==="std:Evade"?{combatRole:"defence"}:{}),...(key.startsWith("style:")?{styleKey:key}:{})});
   S.rollLog=S.rollLog.slice(0,8);render();},
 // The Combat tab's Evade buttons: a Reactive Action, so it costs 1 AP (Core
 // p.92). Evade in the skill list stays free: it is also rolled out of combat.
 playEvade(){if(viewOnlyBlock())return;
   const before=S.rollLog[0],used=S.play.apUsed;
   if(!pmPayCombatAP("evade"))return;
   APP.roll("std:Evade");
   if(S.rollLog[0]===before&&S.play.apUsed!==used){S.play.apUsed=used;render();}},
 // A combat roll made with a specific weapon (Core pp.88, 100): the weapon is
 // recorded so weapon-specific Special Effects can be filtered.
 // paid: the Combat Companion has already taken the Action Point.
 rollWithWeapon(weapon,key,fam,role,paid){if(viewOnlyBlock())return;
   if(fatigueNoActivity()){PM_MSG=fatigueNoActivity();render();return;}
   {const g=sorceryCastingGuard(role==="defence"?"reactive":"attack");if(g){PM_MSG=g;render();return;}
    if(role==="defence"&&S.play.sorceryCasting)S.play.sorceryCasting.reacted=true;}
   if(weapon!=="Unarmed"&&!weaponByName(weapon))return;
   const em=entryMap(),e=key?em[key]:null;if(key&&!e)return;
   let g,label;
   if(fam){g=familiarityPct(key||null,fam);if(!g)return;
     label=weapon+" — "+(fam==="substantially"||!e?"base Combat Style (STR+DEX)":e.label+" ("+WEAPON_FAMILIARITY.find(f=>f[0]===fam)[1].split(":")[0]+")");}
   else{g=gradedPct(key,finalPct(key));label=weapon+" — "+e.label;}
   if(g.pct===null){PM_MSG=g.grade==="automatic"?"Automatic — no roll needed, it just succeeds.":"Hopeless — no attempt can be made at this Grade.";render();return;}
   if((role==="attack"||role==="defence")&&!paid&&!pmPayCombatAP(role+":"+weapon))return;
   PM_MSG=null;const r=d100(),tier=resolveRoll(r,g.pct),tag=g.grade!=="standard"?" ("+GRADE_LABEL[g.grade]+")":"";
   // A weapon like one you know is still rolled on your own style, so its fumble counts for that skill (Core pp.72, 88).
   if(key&&fam!=="substantially"){if(tier==="Fumble"&&!S.xp.fumbled.includes(key))S.xp.fumbled.push(key);if(tier==="Critical")APP.markChecked(key);}
   PM_EFFECT_ROLL_REF=null;
   const entry={label:label+tag,pct:g.pct,roll:r===100?"00":r,tier,combat:true,combatKind:"style",oppTier:null,weapon,styleKey:key||null,fam:fam||""};
   // Attack/Parry buttons on a weapon card record the role up front (Core pp.91–92).
   if(role==="attack"||role==="defence")entry.combatRole=role;
   S.rollLog.unshift(entry);
   S.rollLog=S.rollLog.slice(0,8);render();},
 rollUnfamiliarWeapon(weapon,role){if(viewOnlyBlock())return;
   const id=String(weapon).replace(/\W+/g,"_"),fam=document.getElementById("fam-"+id)?.value||"substantially";
   const styles=stylesList(),pick=document.getElementById("famstyle-"+id)?.value;
   const key=styles.some(s=>s.key===pick)?pick:(styles[0]?.key||null);
   APP.rollWithWeapon(weapon,key,fam,role);},
 playSetRollWeapon(i,name){if(VIEW_ONLY)return;const r=S.rollLog[i];if(!r?.combat||r.combatKind==="evade")return;
   if(name&&name!=="Unarmed"&&!pmCarriedWeapons().includes(name))return;
   r.weapon=name||undefined;r.effectsPicked=[];render();},
 // Core p.62: a thrown javelin's Pin Weapon needs no Critical against a shield.
 // Core p.105: the first successful attack on a Surprised target earns +1 Special Effect.
 playSetTargetSurprised(i,on){if(VIEW_ONLY||!S.rollLog[i]?.combat||S.rollLog[i].combatRole!=="attack")return;const r=S.rollLog[i];r.targetSurprised=!!on;r.effectsPicked=[];render();},
 playSetVsShield(i,on){if(VIEW_ONLY||!S.rollLog[i]?.combat)return;const r=S.rollLog[i];r.vsShield=!!on;r.effectsPicked=[];render();},
 playSetSurprised(on){if(viewOnlyBlock())return;S.play.surprised=!!on;render();},
 playSetCombatRole(i,role){if(VIEW_ONLY||!S.rollLog[i]?.combat||!["attack","defence"].includes(role))return;
   const r=S.rollLog[i];if(r.combatKind==="evade"&&role!=="defence")return;
   if(r.combatRole!==role){r.combatRole=role;r.effectsPicked=[];if(r.opponentAction==="no-parry"){r.oppTier=null;r.opponentAction=null;}}render();},
 playNoParry(i){if(VIEW_ONLY||!S.rollLog[i]?.combat||S.rollLog[i].combatRole!=="attack")return;
   const r=S.rollLog[i];r.oppTier="Failure";r.opponentAction="no-parry";r.effectsPicked=[];delete r.damage;render();},
 playClearOpponent(i){if(VIEW_ONLY||!S.rollLog[i])return;const r=S.rollLog[i];r.oppTier=null;r.opponentAction=null;r.effectsPicked=[];delete r.damage;render();},
 playSetOpponentTier(i,tier){if(VIEW_ONLY||!S.rollLog[i]||!["Critical","Success","Failure","Fumble"].includes(tier))return;
   S.rollLog[i].oppTier=tier;S.rollLog[i].opponentAction="rolled";S.rollLog[i].effectsPicked=[];delete S.rollLog[i].damage;render();},
 playChooseEffect(i){if(VIEW_ONLY)return;
   const r=selectedEffectRoll(), effect=SPECIAL_EFFECTS[i];if(!canPickEffectForRoll(effect,r))return;
   const picked=r.effectsPicked||[];
   if(picked.length>=rollEffectsWon(r)||(!effect[5]&&picked.includes(effect[0])))return;
   r.effectsPicked=[...picked,effect[0]];delete r.damage;render();},
 playRemoveEffectChoice(i){if(VIEW_ONLY)return;
   const r=selectedEffectRoll();if(!r||!Number.isInteger(i)||i<0||i>=(r.effectsPicked||[]).length)return;
   r.effectsPicked.splice(i,1);delete r.damage;render();},
 /* ---- Experience Rolls / Improve Skills (core rulebook pp.71-73) ---- */
 openXP(){XP_LEARN_MSG="";XP_TRAIN_MSG="";XP_CHAR_MSG="";XP_OPEN=true;
   const current=S,id=S.campaignId;
   if(id){CHARACTER_CAMPAIGN_RULES={id,status:"loading",rules:null};render();
     refreshCharacterCampaignRules(id).catch(e=>{if(S===current)CHARACTER_CAMPAIGN_RULES={id,status:"error",rules:null,error:String(e&&e.message||e||"").slice(0,200)};}).finally(()=>{if(S===current&&XP_OPEN)render();});
   }else render();},
 closeXP(){XP_OPEN=false;render();},
 xpAward(v,applyModifier=false){if(VIEW_ONLY)return;const text=String(v).trim(),n=Number(text);if(!/^-?\d+$/.test(text)||!Number.isSafeInteger(n)||n===0)return;
   if(n<0){S.xp.pool=Math.max(0,S.xp.pool+n);render();return;}
   const training=characteristicTraining(S),maintained=training.filter(t=>t.active).length;
   const award=Math.max(0,n+(applyModifier?xpMod(effectiveChars().CHA):0));
   if(award<maintained){XP_CHAR_MSG="Award is too small to cover maintained training; stop training or check the award with your GM.";render();return;}
   S.xp.pool+=award-maintained;
   // One atrophy step for each characteristic whose training has stopped.
   for(const key of CHARS){for(let i=training.length-1;i>=0;i--){if(training[i].key===key&&!training[i].active){training.splice(i,1);break;}}}
   XP_CHAR_MSG="Award recorded: "+award+" rolls, "+maintained+" used to maintain training.";render();},
 xpCharacteristicTrain(key,confirmed,verified){if(VIEW_ONLY)return;
   if(S.campaignId&&!verified){const current=S,id=S.campaignId;
     CHARACTER_CAMPAIGN_RULES={id,status:"loading",rules:null};render();
     return refreshCharacterCampaignRules(id).then(rules=>{
       if(S!==current||S.campaignId!==id)return;
       if(rules?.characteristicImprovement&&rules.characteristicImprovement!=="training"){XP_CHAR_MSG="Your GM has selected the other characteristic improvement method for this campaign.";render();return;}
       APP.xpCharacteristicTrain(key,confirmed,true);
     }).catch(()=>{if(S===current){CHARACTER_CAMPAIGN_RULES={id,status:"error",rules:null};XP_CHAR_MSG="Campaign rules could not be loaded. Try again when connected.";render();}});
   }
   const fail=m=>{XP_CHAR_MSG=m;render();};
   if(!confirmed)return fail("Confirm GM approval first.");
   if(!charsReady()||!CHARS.includes(key)||key==="SIZ")return fail("Choose an eligible characteristic.");
   if(xpRollsAvailable()<1)return fail("Training requires one banked Experience Roll.");
   const cur=effectiveChars()[key],max=charMax(key),gain=Math.min(Math.ceil(max/10),max-cur);
   if(gain<=0)return fail("This characteristic is already at its species maximum.");
   if(!S.xp.characteristics)S.xp.characteristics={permanent:{},training:[]};
   S.xp.characteristics.training.push({key,bonus:gain,active:true});S.xp.pool--;
   XP_CHAR_MSG=key+" training added +"+gain+"; future awards require one roll to maintain this step.";render();},
 xpCharacteristicPermanent(key,confirmed,verified){if(VIEW_ONLY)return;
   if(S.campaignId&&!verified){const current=S,id=S.campaignId;
     CHARACTER_CAMPAIGN_RULES={id,status:"loading",rules:null};render();
     return refreshCharacterCampaignRules(id).then(rules=>{
       if(S!==current||S.campaignId!==id)return;
       if(rules?.characteristicImprovement&&rules.characteristicImprovement!=="permanent"){XP_CHAR_MSG="Your GM has selected the other characteristic improvement method for this campaign.";render();return;}
       APP.xpCharacteristicPermanent(key,confirmed,true);
     }).catch(()=>{if(S===current){CHARACTER_CAMPAIGN_RULES={id,status:"error",rules:null};XP_CHAR_MSG="Campaign rules could not be loaded. Try again when connected.";render();}});
   }
   const fail=m=>{XP_CHAR_MSG=m;render();};
   if(!confirmed)return fail("Confirm GM approval for the optional permanent rule first.");
   if(!charsReady()||!CHARS.includes(key)||key==="SIZ")return fail("Choose an eligible characteristic.");
   const cur=effectiveChars()[key],cost=1+cur-charMin(key);
   if(cur>=charMax(key))return fail("This characteristic is already at its species maximum.");
   if(cost<1||xpRollsAvailable()<cost)return fail("Permanent improvement requires "+cost+" banked Experience Rolls.");
   if(!S.xp.characteristics)S.xp.characteristics={permanent:{},training:[]};
   const p=S.xp.characteristics.permanent;p[key]=(p[key]||0)+1;S.xp.pool-=cost;
   XP_CHAR_MSG=key+" permanently increased by 1 for "+cost+" Experience Rolls.";render();},
 xpCharacteristicToggle(i){if(VIEW_ONLY||!Number.isInteger(i))return;const t=characteristicTraining(S)[i];if(!t)return;t.active=!t.active;XP_CHAR_MSG=t.key+" training "+(t.active?"resumed":"stopped; it will atrophy on the next award")+".";render();},
 xpLearnProfessional(name,spec,confirmed){
   if(VIEW_ONLY)return;
   const fail=msg=>{XP_LEARN_MSG=msg;render();};
   if(!confirmed)return fail("Confirm the source of education, completed month and GM approval first.");
   if(!Object.hasOwn(PROF,name))return fail("Choose a Professional Skill from the list.");
   spec=typeof spec==="string"?spec.trim():"";
   if(QUICK_SPEC_HINTS[name]&&!spec)return fail("Enter the skill’s speciality or tradition.");
   if(!QUICK_SPEC_HINTS[name]&&spec)return fail("This skill does not use a speciality here; clear the speciality field.");
   if(spec.length>100)return fail("Keep the speciality to 100 characters or fewer.");
   if(acquiredProfs().some(p=>p.key===profKey(name,spec)))return fail("This skill and speciality are already acquired.");
   if(xpRollsAvailable()<3)return fail("Learning a new skill requires 3 banked Experience Rolls.");
   if(!Array.isArray(S.xp.learnedProfs))S.xp.learnedProfs=[];
   S.xp.learnedProfs.push({name,spec});S.xp.pool-=3;
   S.xp.history.unshift({type:"learn",label:profLabel(name,spec),newPct:finalPct(profKey(name,spec))});
   S.xp.history=S.xp.history.slice(0,25);XP_LEARN_MSG="Learned "+profLabel(name,spec)+" at its characteristic base; spent 3 Experience Rolls.";render();},
 xpTrain(key,mentorValue,teachResult,confirmed){
   if(VIEW_ONLY)return;
   const fail=msg=>{XP_TRAIN_MSG=msg;render();};
   const e=entryMap()[key],value=String(mentorValue).trim(),mentor=Number(value);
   if(!confirmed)return fail("Confirm the completed week and GM approval first.");
   if(!e)return fail("Choose an acquired skill.");
   if(literacyHeadroom(key)<=0)return fail("Literacy is at its linked language limit; improve the spoken language first.");
   if(!/^\d+$/.test(value)||!Number.isSafeInteger(mentor))return fail("Enter the mentor’s whole-number skill percentage.");
   if((S.xp.trainingPending||[]).includes(key))return fail("Improve this skill with an Experience Roll before training it again.");
   const diff=mentor-finalPct(key);
   if(diff<20)return fail("The mentor needs at least 20 percentage points more than the student.");
   const step=trainingStep(diff,teachResult);if(step===null)return fail("Choose the trainer or teacher result.");
   const die=trainingDie(step),gain=Math.min(literacyHeadroom(key),die.sides?d(die.sides)+die.bonus:0);
   S.xp.bonus[key]=(S.xp.bonus[key]||0)+gain;
   if(!Array.isArray(S.xp.trainingPending))S.xp.trainingPending=[];
   S.xp.trainingPending.push(key);
   S.xp.history.unshift({type:"training",label:e.label,gain,newPct:finalPct(key)});
   S.xp.history=S.xp.history.slice(0,25);XP_TRAIN_MSG="Training complete: "+e.label+" gained "+gain+"%. An Experience Roll must improve it before training again.";render();},
 xpToggleFumble(key){if(VIEW_ONLY)return;const i=S.xp.fumbled.indexOf(key);
   if(i>=0)S.xp.fumbled.splice(i,1);else S.xp.fumbled.push(key);render();},
 // Manual "checked" toggle for a dramatic non-crit success the app can't
 // detect algorithmically -- same interaction as xpToggleFumble above, just
 // a different flag. See markChecked() for the auto-set path (a Critical,
 // in-app or manually logged) and xpSpend() for how a checked skill's own
 // flag clears when its Experience Roll gets spent.
 xpToggleChecked(key){if(VIEW_ONLY)return;const i=S.xp.checked.indexOf(key);
   if(i>=0)S.xp.checked.splice(i,1);else S.xp.checked.push(key);render();},
 // Auto-set path for a Critical on the app's own roller (roll()/castMagic()
 // below) -- the ✓ flag itself is also directly toggleable by hand
 // (xpToggleChecked above) for a physical-dice Critical or a dramatic
 // non-crit success the app can't detect on its own.
 markChecked(key){if(!S.xp.checked.includes(key))S.xp.checked.push(key);},
 // Apply a flagged skill's free Fumble +1% on its own, without spending an
 // Experience Roll (the book grants this unconditionally, not just when a
 // roll happens to also be spent on that skill).
 xpApplyFumble(key){if(VIEW_ONLY||!S.xp.fumbled.includes(key))return;
   const e=entryMap()[key];if(!e)return;
   if(literacyHeadroom(key)<=0){showError("Literacy is at its spoken language limit. Improve that language first.");return;}
   S.xp.bonus[key]=(S.xp.bonus[key]||0)+1;
   S.xp.fumbled=S.xp.fumbled.filter(k=>k!==key);
   S.xp.history.unshift({type:"fumble",key,label:e.label,newPct:finalPct(key)});
   S.xp.history=S.xp.history.slice(0,25);render();},
 // Core p.72: each banked roll buys an improvement attempt at the current %.
 // Apply a pending fumble bonus before determining that current percentage.
 xpSpend(key){if(VIEW_ONLY||xpRollsAvailable()<=0)return;
   const e=entryMap()[key];if(!e)return;
   const die=skillImprovementDie();
   if(!die){showError(xpRulesWaitText());return;}
   // Resolve a free fumble improvement separately if it would consume the
   // last point of headroom; do not also spend a roll for a zero gain.
   if(literacyHeadroom(key)<=0){showError("Literacy is at its spoken language limit. Improve that language first; no Experience Roll was spent.");return;}
   if(S.xp.fumbled.includes(key)&&literacyHeadroom(key)===1){this.xpApplyFumble(key);showError("The free fumble improvement reached the language limit; no Experience Roll was spent.");return;}
   let fumbleApplied=false;
   if(S.xp.fumbled.includes(key)){
     S.xp.bonus[key]=(S.xp.bonus[key]||0)+1;
     S.xp.fumbled=S.xp.fumbled.filter(k=>k!==key);
     fumbleApplied=true;
   }
   const target=finalPct(key);
   const r=d100();const total=r+effectiveChars().INT;
   const success=total>=target;
   const gain=Math.min(literacyHeadroom(key),success?(d(die)+1):1);
   S.xp.bonus[key]=(S.xp.bonus[key]||0)+gain;
   S.xp.trainingPending=(S.xp.trainingPending||[]).filter(k=>k!==key);
   S.xp.checked=S.xp.checked.filter(k=>k!==key);
   S.xp.pool=Math.max(0,S.xp.pool-1);
   S.xp.history.unshift({type:"roll",key,label:e.label,roll:r===100?"00":r,int:effectiveChars().INT,total,target,success,gain,fumbleApplied,newPct:finalPct(key)});
   S.xp.history=S.xp.history.slice(0,25);render();},
 // A Passion is rolled like a skill against its percentage (Core p.81-82);
 // any augmentation or Grade is the GM's call and applied at the table.
 rollPassion(i){if(viewOnlyBlock()||!Number.isInteger(i))return;
   if(fatigueNoActivity()){PM_MSG=fatigueNoActivity();render();return;}const p=S.passions[i];if(!p)return;
   const pct=passionVal(p);if(typeof pct!=="number"||!Number.isFinite(pct)){PM_MSG="Set this Passion's percentage first.";render();return;}
   PM_MSG=null;PM_EFFECT_ROLL_REF=null;const r=d100();
   S.rollLog.unshift({label:(p.name||"Passion")+" (Passion)",pct,roll:r===100?"00":r,tier:resolveRoll(r,pct),combat:false,oppTier:null});
   S.rollLog=S.rollLog.slice(0,8);render();},
 // Core p.72: Passions improve using the same experience roll as skills.
 xpSpendPassion(i){if(VIEW_ONLY||xpRollsAvailable()<=0||!Number.isInteger(i))return;
   const p=S.passions[i];if(!p)return;
   const target=passionVal(p);if(typeof target!=="number"||!Number.isFinite(target))return;
   const die=skillImprovementDie();if(!die){showError(xpRulesWaitText());return;}
   const r=d100(),total=r+effectiveChars().INT,success=total>=target,gain=success?(d(die)+1):1;
   p.xpBonus=(Number(p.xpBonus)||0)+gain;
   S.xp.pool=Math.max(0,S.xp.pool-1);
   S.xp.history.unshift({type:"roll",label:p.name||"(unnamed Passion)",roll:r===100?"00":r,int:effectiveChars().INT,total,target,success,gain,newPct:passionVal(p)});
   S.xp.history=S.xp.history.slice(0,25);render();},
 // Core p.82: the GM may change a Passion as a result of events in play.
 // Core p.82 Deepening and Waning: Weak 1d10, Moderate 1d10+5, Strong 1d10+10.
 // The GM decides the strength and direction; a fall stops at 0.
 passionShift(i,strength,dir){if(VIEW_ONLY||!Number.isInteger(i))return;
   const bonus={weak:0,moderate:5,strong:10}[strength];if(bonus===undefined||![1,-1].includes(dir))return;
   const p=S.passions[i];if(!p)return;const current=passionVal(p);if(typeof current!=="number")return;
   const roll=d(10),amount=roll+bonus,delta=dir>0?amount:-Math.min(amount,current);
   p.xpBonus=(Number(p.xpBonus)||0)+delta;
   S.xp.history.unshift({type:"passion-adjustment",label:p.name||"(unnamed Passion)",delta,shift:strength,roll,newPct:passionVal(p)});
   S.xp.history=S.xp.history.slice(0,25);render();},
 adjustPassion(i,value){if(VIEW_ONLY||!Number.isInteger(i))return;
   const p=S.passions[i],delta=Number(value);
   if(!p||String(value).trim()===""||!Number.isSafeInteger(delta)||delta===0)return;
   const current=passionVal(p);
   if(typeof current!=="number"||!Number.isSafeInteger(current+delta)||current+delta<0)return;
   p.xpBonus=(Number(p.xpBonus)||0)+delta;
   S.xp.history.unshift({type:"passion-adjustment",label:p.name||"(unnamed Passion)",delta,newPct:passionVal(p)});
   S.xp.history=S.xp.history.slice(0,25);render();},
 // On-demand Difficulty Grade reference popover (Play Mode). Deliberately
 // bypasses render() — it's transient UI state, not character state, so it's
 // built/positioned/torn down directly against the DOM rather than round-
 // tripping through the full re-render. A second click on the same %, a
 // click anywhere else, or Escape all close it.
 toggleGradePop(key,label,ev){
   ev.stopPropagation();
   const old=$("#gradePop");
   const wasThis=old&&old.dataset.key===key;
   if(old)APP._closeGradePop();
   if(wasThis)return;
   const rows=gradeRefRows(key);
   const cur=gradeForEntry(key);
   let h='<div class="pm-gradepop-hd">'+esc(label)+'</div><table>'
    +rows.map(r=>'<tr class="'+(r.g===cur?"cur":"")+'"><td class="g">'+esc(r.label)+'</td><td class="p">'+r.text+'</td></tr>').join("")
    +'</table>';
   const why=gradeReasons(key);
   if(cur!==ACTIVE_GRADE)h+='<div class="pm-gradepop-note">&#9733; You roll the highlighted row.'+(why.length?' '+why.map(w=>esc(w.text)).join(". ")+'.':'')+'</div>';
   const pop=document.createElement("div");
   pop.id="gradePop";pop.className="pm-gradepop";pop.dataset.key=key;
   pop.innerHTML=h;
   document.body.appendChild(pop);
   const r=ev.currentTarget.getBoundingClientRect();
   const pw=pop.offsetWidth,ph=pop.offsetHeight;
   let left=Math.min(r.left,window.innerWidth-pw-8);
   let top=r.bottom+6;
   if(top+ph>window.innerHeight-8)top=r.top-ph-6;
   pop.style.left=Math.max(8,left)+"px";
   pop.style.top=Math.max(8,top)+"px";
   setTimeout(()=>{
     document.addEventListener("click",APP._gradePopOutside);
     document.addEventListener("keydown",APP._gradePopEsc);
   },0);
 },
 _closeGradePop(){
   const pop=$("#gradePop");if(pop)pop.remove();
   document.removeEventListener("click",APP._gradePopOutside);
   document.removeEventListener("keydown",APP._gradePopEsc);
 },
 _gradePopOutside(e){const pop=$("#gradePop");if(pop&&!pop.contains(e.target))APP._closeGradePop();},
 _gradePopEsc(e){if(e.key==="Escape")APP._closeGradePop();},
 setGrade(g){ACTIVE_GRADE=g;render();},
 /* play mode */
 toPlay(){
   if(APPVIEW==='character'){
     const correction=creationReview().find(r=>r.status==='error');
     if(correction){S.step=currentSteps().indexOf(correction.step);render();window.scrollTo(0,0);return;}
   }
   APPVIEW="play";XP_OPEN=false;render();window.scrollTo(0,0);
 },
 backFromPlay(){
   if(VIEW_ONLY||PLAY_RETURN_VIEW==="board"){APP.toBoard(CURRENT_CAMPAIGN_ID);return;}
   APPVIEW="character";render();window.scrollTo(0,0);},
 /* standalone Character Sheet view (print/reference) */
 toSheet(returnTo){SHEET_RETURN_VIEW=returnTo||"play";APPVIEW="sheet";render();window.scrollTo(0,0);},
 backFromSheet(){APPVIEW=SHEET_RETURN_VIEW;render();window.scrollTo(0,0);},
 // My Characters card → Print: loads the character (same loader as Play/Edit)
 // then jumps straight to the sheet view instead of Play Mode or the builder.
 openCharToSheet(id){
   openCharUnified(id).then(entry=>{if(!entry)return;S=Object.assign(freshState(),entry.state);if(!Object.prototype.hasOwnProperty.call(entry.state,"_creationFlowVersion"))S._creationFlowVersion=1;normalizeState();
     S._libId=entry.id;S.campaignId=entry.campaignId;S._ownerId=entry.ownerId;
     S._pendingClaim=(entry.ownerId==="local");
     SHEET_RETURN_VIEW="library";APPVIEW="sheet";render();window.scrollTo(0,0);});},
 // Primary damage flow (see pmLocDetail in play.js): takes damage after parry
 // an attack rolled and subtracts this location's armour AP automatically
 // (core p.27) before applying it to HP, instead of making the player look
 // up the AP and do that subtraction by hand every single hit. Sets
 // PM_DMG_NOTE so the panel can show its work ("12 dealt − 4 AP → 8 taken")
 // rather than just silently updating the HP number.
 playApplyDamage(loc){if(viewOnlyBlock())return;const el=$("#playdmg-"+loc.replace(/\s+/g,"_"));const raw=el?Number(el.value):NaN;
   if(!Number.isSafeInteger(raw)||raw<=0)return;
   const ap=playLocAP(loc);
   const applied=Math.max(0,raw-ap);
   // Preserve all damage below the Major Wound threshold (Core p.110).
   S.play.hp[loc]=playCurHP(loc)-applied;
   // Each new damaging hit at Serious/Major severity prompts its own opposed
   // check (Core p.110). Do not infer the dice outcome or apply conditions.
   const severity=playHPState(loc).cls;
   if(applied>0&&(severity==="serious"||severity==="major")){
     if(!Array.isArray(S.play.woundEvents))S.play.woundEvents=[];
     S.play.woundEvents.push({loc,severity,damage:applied,outcome:"pending",interruptionTurns:null,treated:false,resolved:false,notes:""});
   }
   PM_DMG_NOTE={loc,raw,ap,applied};
   if(el)el.value="";render();},
 woundEventUpdate(i,field,value){if(viewOnlyBlock()||!Number.isInteger(i))return;
   const e=S.play.woundEvents?.[i];if(!e||e.resolved)return;
   if(field==="outcome"&&["pending","success","failure"].includes(value))e.outcome=value;
   else if(field==="interruptionTurns"&&e.severity==="serious"&&(value===""||["1","2","3"].includes(String(value))))e.interruptionTurns=value===""?null:Number(value);
   else if(field==="treated")e.treated=value===true;
   else if(field==="notes")e.notes=String(value).slice(0,500);
   else return;
   render();},
 woundEventResolve(i){if(viewOnlyBlock()||!Number.isInteger(i))return;const e=S.play.woundEvents?.[i];if(!e||e.resolved)return;e.resolved=true;render();},
 woundEventReopen(i){if(viewOnlyBlock()||!Number.isInteger(i))return;const e=S.play.woundEvents?.[i];if(!e||!e.resolved)return;e.resolved=false;render();},
 playHeal(loc){if(viewOnlyBlock())return;const el=$("#playdmg-"+loc.replace(/\s+/g,"_"));const n=el?Number(el.value):NaN;
   if(!Number.isSafeInteger(n)||n<=0)return;
   S.play.hp[loc]=Math.min(playMaxHP(loc),playCurHP(loc)+n);if(el)el.value="";render();},
 playNaturalRecovery(loc,rawReduction,treated){if(viewOnlyBlock())return;
   const info=naturalRecoveryInfo(loc),raw=String(rawReduction).trim(),reduction=Number(raw);
   if(!info||!raw||!Number.isInteger(reduction)||reduction<0||reduction>3||info.rate<1)return;
   if(info.cls==="major"&&!treated){PM_MSG="Confirm successful treatment before natural Major Wound recovery (Core p.80).";render();return;}
   const current=playCurHP(loc),gain=Math.min(playMaxHP(loc)-current,Math.max(0,info.rate-reduction));
   S.play.hp[loc]=current+gain;
   PM_MSG="After one "+info.interval+", "+loc+" recovers "+gain+" HP. Recheck the wound before another interval.";render();},
 playFatigueCause(cause){if(viewOnlyBlock()||!["","exertion","blood","asphyxiation"].includes(cause))return;S.play.fatigueCause=cause;render();},
 playSetMaxHP(loc,raw,confirmed){if(viewOnlyBlock()||!confirmed||!playHPLocs().includes(loc))return;
   const text=String(raw).trim(),n=Number(text),base=playStateHPMax(S).find(x=>x[0]===playHPBaseKey(loc))?.[1];
   if(!/^\d+$/.test(text)||!Number.isSafeInteger(n)||n<1||n>base){PM_MSG="Enter a whole-number maximum between 1 and the calculated maximum ("+base+").";render();return;}
   S.play.hpMaxOverride=S.play.hpMaxOverride||{};S.play.hpMaxOverride[loc]=n;
   PM_MSG=loc+" maximum set to "+n+" HP. The original wound and incident records are preserved.";render();},
 playClearMaxHP(loc,confirmed){if(viewOnlyBlock()||!confirmed||!playHPLocs().includes(loc))return;
   if(S.play.hpMaxOverride)delete S.play.hpMaxOverride[loc];PM_MSG=loc+" maximum restored to its calculated value.";render();},
 playSetHP(loc,v){if(viewOnlyBlock())return;S.play.hp[loc]=playValidHP(v,playMaxHP(loc));render();},
 // Fixed-amount direct HP adjustment (−1/−3), deliberately bypassing armour
 // entirely -- for damage that was never subject to AP in the first place
 // (poison, fire, GM fiat), not a shortcut for a
 // weapon hit. See the "Ignores armour" row in pmLocDetail.
 // CRTR-C03-W: record the GM's ruling on a nonhuman location's wound class.
 playSetLocClass(loc,v){if(viewOnlyBlock()||!playHPLocs().includes(loc))return;
   S.play.locClass=S.play.locClass||{};
   if(PLAY_LOC_CLASSES.includes(v))S.play.locClass[loc]=v;else delete S.play.locClass[loc];render();},
 playQuickDamage(loc,n){if(viewOnlyBlock()||!playHPLocs().includes(loc)||!Number.isSafeInteger(n)||n<=0)return;S.play.hp[loc]=playCurHP(loc)-n;render();},
 // Selecting a location just opens the detail panel — read-only navigation,
 // always allowed even in a VIEW_ONLY session. Clears any damage-math note
 // left over from a different location so it can never show under the
 // wrong one.
 playSelectLoc(loc){S.play.selectedLoc=(S.play.selectedLoc===loc)?null:loc;PM_DMG_NOTE=null;render();},
 // Clickable pip trackers (Action/Luck Points) — click a filled pip to spend
 // it and every pip after it; click a hollow pip to restore it and every pip
 // before it. Same "slide the boundary" interaction as HP-dot trackers in
 // other VTT/sheet tools, translated onto the existing apUsed-count /
 // remaining-value state (no new per-pip identity needed since the points
 // are fungible).
 playApSetPip(i){if(viewOnlyBlock())return;const max=playMaxAP();const remain=max-Math.min(S.play.apUsed,max);
   const newRemain=i<remain?i:i+1;
   S.play.apUsed=Math.max(0,Math.min(max,max-newRemain));render();},
 // Actions tab: clicking an action button actually spends its AP cost
 // instead of just displaying it — clamped so it can never go past max
 // (a button is disabled client-side once there isn't enough left, but
 // this clamp is the real backstop).
 playSpendAP(cost){if(viewOnlyBlock())return;const max=playMaxAP();
   S.play.apUsed=Math.max(0,Math.min(max,S.play.apUsed+cost));render();},
 // "New Round" — Action Points refresh to max at the start of every
 // Combat Round in Mythras; this is that reset, since nothing else in
 // Play Mode currently tracks round boundaries.
 playNewRound(){if(viewOnlyBlock())return;PM_AP_WARN=null;S.play.apUsed=0;S.play.surprised=false;render();},
 // Core p.90: initiative is 1d10 + Initiative Bonus, rolled once at the start
 // of a fight and kept until an event forces a reroll.
 playRollInitiative(){if(viewOnlyBlock())return;if(fatigueNoActivity()){PM_MSG=fatigueNoActivity();render();return;}APP._setInitiative(d(10));},
 playSetInitiative(){if(viewOnlyBlock())return;const el=document.getElementById("playInitD10");const v=Number(el?.value);
   if(!Number.isInteger(v)||v<1||v>10){PM_MSG="Enter a d10 result from 1 to 10.";render();return;}APP._setInitiative(v);},
 _setInitiative(roll){const bonus=playInitiativeBonusNow().total;S.play.initiative={roll,bonus,total:roll+bonus};PM_MSG=null;render();},
 // End fight: one reset everywhere it appears (initiative, AP, own Surprised).
 // The initiative "End fight" button and Advance time → End the fight both
 // use it, so they can't drift apart (final fight step 8, #155).
 _endFight(){S.play.initiative=null;S.play.apUsed=0;S.play.surprised=false;},
 playClearInitiative(){if(viewOnlyBlock())return;APP._endFight();PM_MSG="Fight over: initiative cleared and Action Points restored.";render();},
 // Advance Time menu (owner, 2026-11-06). Each option is one explicit step;
 // nothing happens on a timer. MP recovery stays manual (D-2).
 advanceTime(kind){if(viewOnlyBlock())return;
   if(kind==="day"){
     if(S.play.tranceBarred){S.play.tranceBarred=false;}
     S.play.trance=null;
     for(const m of S.magic.known)if(m.tradition==="animism")m.summonRetryBarred=false;
     // Core p.80: natural healing restores the Healing Rate once per interval,
     // which is a day only for Minor Wounds; Serious takes a week, Major a month after treatment.
     const healed=[],waiting=[];
     for(const loc of playHPLocs()){const info=naturalRecoveryInfo(loc);if(!info)continue;
       if(info.interval==="day"&&info.rate>0){const cur=playCurHP(loc),gain=Math.min(playMaxHP(loc)-cur,info.rate);S.play.hp[loc]=cur+gain;healed.push(loc+" +"+gain);}
       else waiting.push(loc+" ("+(info.cls==="serious"?"Serious: heals per week":"Major: needs treatment, then heals per month")+")");}
     PM_MSG=(healed.length?"One day of rest: "+healed.join(", ")+" HP.":"One day of rest: no Minor Wounds to heal.")+(waiting.length?" Not healed by a day: "+waiting.join("; ")+". Use the location panel for those.":"");
   }else if(kind==="fatigue"){
     const before=S.play.fatigue||"Fresh";APP.playFatigueAdj(-1);
     PM_MSG=before==="Fresh"?"Already Fresh.":"Fatigue: "+before+" → "+S.play.fatigue+". Recovery time depends on the cause (Core p.71).";
   }else if(kind==="fight"){
     APP._endFight();PM_MSG="Fight over: initiative cleared and Action Points restored.";
   }else if(kind==="session"){
     S.play.luck=playMaxLuck();PM_MSG="New session: Luck Points refilled to "+playMaxLuck()+".";
   }else return;
   PM_POPUP=null;render();},
 playLuckSetPip(i){if(viewOnlyBlock())return;const max=playMaxLuck();const cur=playCurLuck();
   const newCur=i<cur?i:i+1;
   S.play.luck=Math.max(0,Math.min(max,newCur));render();},
 playMagicAdj(d){if(viewOnlyBlock())return;S.play.magic=Math.max(0,Math.min(playMaxMagic(),playCurMagic()+d));render();},
 playSetFatigue(v){if(viewOnlyBlock())return;if(!FATIGUE_MAP[v])return;S.play.fatigue=v;render();},
 // Step one level up or down the Fatigue track — the common case in play is
 // "failed an Endurance roll, take a level", not picking off a dropdown.
 playFatigueAdj(d){if(viewOnlyBlock())return;
   const i=FATIGUE_LEVELS.indexOf(S.play.fatigue||"Fresh");
   S.play.fatigue=FATIGUE_LEVELS[Math.max(0,Math.min(FATIGUE_LEVELS.length-1,(i<0?0:i)+d))];render();},
 // Inventory edits in Play Mode — allowed for the owner (VIEW_ONLY is false)
 // and, as a narrow exception, for the campaign DM (VIEW_ONLY_IS_DM), for
 // loot distribution / adding or removing gear mid-session. Blocked for a
 // plain party member looking at a teammate's sheet. See inventoryBlock().
 // GM gives an item to the viewed player's character (narrow inventory
 // exception; saved through dm_update_character_inventory).
 gmGiveItem(){if(!VIEW_ONLY_IS_DM)return;
   const val=id=>document.getElementById(id)?.value??"";
   const name=String(val("giftName")).trim().slice(0,120),note=String(val("giftNote")).trim().slice(0,200);
   const qty=Number(val("giftQty")),enc=Number(val("giftEnc")),cost=Number(val("giftCost"));
   if(!name){GIFT_MSG="Name the item first.";render();return;}
   if(!Number.isSafeInteger(qty)||qty<1||!Number.isFinite(enc)||enc<0||!Number.isFinite(cost)||cost<0){GIFT_MSG="Quantity must be a whole number of at least 1; ENC and cost can't be negative.";render();return;}
   const reveal=document.getElementById("giftReveal")?.checked===true;
   S.inventory.push({name,qty,enc,cost,gift:{id:genId(),reveal,note,at:new Date().toISOString()}});
   GIFT_MSG="Given: "+name+(reveal?" (full reveal)":"")+". The player sees it next time their sheet saves or loads.";render();},
 giftSeen(id){if(VIEW_ONLY)return;const it=(S.inventory||[]).find(x=>giftValid(x.gift)&&x.gift.id===id);if(!it)return;it.gift.seen=true;render();},
 playAddCatalogItem(kind,name){if(inventoryBlock())return;
   const it=pmItemCatalog().find(x=>x.kind===kind&&x.name===name);if(!it)return;
   const label=it.name,cost=PM_ITEM_PAY?it.cost:0;
   const same=S.inventory.find(x=>x.name===label&&Number(x.cost||0)===cost&&!!x.weapon===(kind==="weapon")&&!giftValid(x.gift));
   if(same)same.qty=(Number(same.qty)||0)+1;
   else S.inventory.push({name:label,qty:1,enc:it.enc,cost,...(kind==="weapon"?{weapon:true}:{})});
   PM_MSG="Added "+label+(kind==="weapon"?" (also on the Combat tab)":"")+(cost?", paid "+cost+" sp.":", found (free).");
   render();},
 playInvAdd(){if(inventoryBlock())return;S.inventory.push({name:"",qty:1,enc:0,cost:0});render();},
 playInvDel(i){if(inventoryBlock())return;S.inventory.splice(i,1);render();},
 playInv(i,f,v){if(inventoryBlock())return;this.inv(i,f,v);},
 // Switching tabs (Actions/Special Effects/Inventory/Features/Notes) is
 // read-only navigation, always allowed even in a VIEW_ONLY session.
 // Phones show one area at a time: stats, skills, or the tabbed panel.
 playTab(t){if(t==="skills"||t==="stats"||t==="body"){PM_VIEW=t;}else if(t==="more"){if(pmActiveTab()==="combat")S.play.tab="magic";PM_VIEW="right";}else{S.play.tab=t;PM_VIEW="right";}render();},
 // Descriptions and secondary detail open in one pop-up (see pmPopupHTML).
 pmModal(k){PM_MODAL=k==="settings"?"settings":null;render();},
 pmModalClose(){PM_MODAL=null;render();},
 pmSkillInfo(key){if(!allEntries().some(e=>e.key===key))return;PM_POPUP={k:"skill",key:String(key)};render();},
 pmPopup(k,i){PM_POPUP={k:String(k),i:Number.isInteger(i)?i:null};render();},
 pmPopupClose(){PM_POPUP=null;render();},
 pmOpenLoc(loc){if(!playHPLocs().includes(loc))return;S.play.selectedLoc=loc;PM_DMG_NOTE=null;PM_POPUP={k:"loc"};render();},
 playTogglePin(key){if(viewOnlyBlock())return;if(typeof key!=="string"||!entryMap()[key])return;
   const p=S.play.pinned||(S.play.pinned=[]),i=p.indexOf(key);if(i>=0)p.splice(i,1);else if(p.length<30)p.push(key);render();},
 // Keep the next step of a combat roll visible after the sheet redraws.
 playJumpToEffects(i=null){PM_EFFECT_ROLL_REF=Number.isInteger(i)?S.rollLog[i]||null:null;PM_FX_SEARCH="";S.play.tab="combat";PM_VIEW="right";if(PM_POPUP&&PM_POPUP.k==="log")PM_POPUP=null;render();requestAnimationFrame(()=>{
   const panel=$("#pm-resolve")||$("#pm-actions");if(panel)panel.scrollIntoView({block:"start"});
 });},
 // The hit location diagram lives on the Body tab.
 playImpaleChoice(i,which){if(VIEW_ONLY)return;const d=S.rollLog[i]&&S.rollLog[i].damage;if(!d||d.impaleRoll==null||!["first","second"].includes(which))return;d.impaleUse=which;d.total=pmDamageTotal(d);render();},
 playSetDamageLoc(i,loc){if(VIEW_ONLY)return;const d=S.rollLog[i]&&S.rollLog[i].damage;if(!d||!d.chooseLocation)return;d.loc=PLAY_HP_LOCS.includes(loc)?loc:null;render();},
 // Ranged Marksman / the Marksman effect: the rolled location or one next to it.
 playShiftDamageLoc(i,loc){if(VIEW_ONLY)return;const r=S.rollLog[i],s=hitLocationShift(r);if(!s||!s.options.includes(loc))return;r.damage.locRolled=s.rolled;r.damage.loc=loc;render();},
 playSetAtShield(i,on){if(VIEW_ONLY||!canSplitShield(S.rollLog[i]))return;const r=S.rollLog[i];r.atShield=!!on;delete r.damage;render();},
 playRollDamage(i){if(VIEW_ONLY)return;const r=S.rollLog[i];const d=pmRollDamageFor(r);if(!d)return;r.damage=d;PM_DICE_DAMAGE=r;render();},
 playJumpToInjury(){PM_VIEW="body";if(PM_POPUP&&PM_POPUP.k==="log")PM_POPUP=null;render();requestAnimationFrame(()=>{
   const panel=$("#pm-vitals");if(panel)panel.scrollIntoView({block:"start"});
 });},
 /* export / import */
 exportJSON(){const data=JSON.stringify(S,null,2);
   dl((S.concept.name||"character").replace(/\s+/g,"_")+".mythras.json",data,"application/json");},
 async loadAccountBackups(){
   if(!AUTH_USER&&!MOCK_AUTH){APP.toAccount();return;}
   const owner=AUTH_USER?AUTH_USER.id:"local";ACCOUNT_BACKUPS=null;ACCOUNT_BACKUP_MSG="Loading saved characters…";render();
   try{if(cloudActive())await flushCloudSaves();const rows=cloudActive()?await cloudFetchCharacters({mine:true}):loadCharLibLocal().map(localCharShape);
     if((AUTH_USER?AUTH_USER.id:MOCK_AUTH?"local":null)!==owner)return;
     ACCOUNT_BACKUPS={owner,rows};ACCOUNT_BACKUP_MSG="";
   }catch(e){if((AUTH_USER?AUTH_USER.id:MOCK_AUTH?"local":null)!==owner)return;ACCOUNT_BACKUP_MSG="Could not load saved characters: "+e.message;}
   if(APPVIEW==="account")render();
 },
 exportAccountCharacter(id){
   const owner=AUTH_USER?AUTH_USER.id:MOCK_AUTH?"local":null;
   const entry=owner&&ACCOUNT_BACKUPS?.owner===owner?ACCOUNT_BACKUPS.rows.find(c=>c.id===id):null;
   if(!entry||!entry.state||typeof entry.state!=="object"||(cloudActive()&&entry.owner_id!==owner)){showError("Character backup is unavailable. Load your saved characters and try again.");return;}
   dl((entry.state.concept?.name||entry.name||"character").replace(/\s+/g,"_")+".mythras.json",JSON.stringify(entry.state,null,2),"application/json");
 },
 exportSavedCharacter(id){
   if(!AUTH_USER&&!MOCK_AUTH){APP.toAccount();return;}
   const entry=(LIB_CACHE||[]).find(c=>c.id===id);
   if(!entry||!entry.state||typeof entry.state!=="object"){showError("Character backup is unavailable. Reload your library and try again.");return;}
   if(cloudActive()&&entry.owner_id!==AUTH_USER.id){showError("Only your own characters can be exported here.");return;}
   dl((entry.state.concept?.name||entry.name||"character").replace(/\s+/g,"_")+".mythras.json",JSON.stringify(entry.state,null,2),"application/json");
 },
 exportMD(){dl((S.concept.name||"character").replace(/\s+/g,"_")+".md",buildMD(),"text/markdown");},
 // A downloaded JSON file is a portable backup. Import creates a separate
 // character, never silently claims an existing cloud or local library ID.
 chooseImport(){if(!AUTH_USER&&!MOCK_AUTH){APP.toAccount();return;}const input=document.getElementById("characterImportFile");if(input){input.value="";input.click();}},
 async importCharacterFile(input){
   if(!AUTH_USER&&!MOCK_AUTH){APP.toAccount();return;}
   const file=input&&input.files&&input.files[0];if(!file)return;
   const owner=AUTH_USER?AUTH_USER.id:"local";
   const showError=importErrorShower();
   // A campaign backup (D-S6) may be larger; a single character stays at 2 MB.
   if(file.size>CAMPAIGN_BACKUP_MAX_BYTES){showError("Import failed: file exceeds the 2 MB character limit.");return;}
   let imported;
   try{imported=JSON.parse(await file.text());}catch(e){showError("Import failed: this is not valid JSON.");return;}
   if((AUTH_USER?AUTH_USER.id:MOCK_AUTH?"local":null)!==owner)return;
   if(isCampaignBackup(imported)){
     const p=campaignBackupProblem(imported);
     if(p){showError("Import failed: "+p+".");return;}
     if(!imported.characters.length){showError("Import failed: this campaign backup holds no characters.");return;}
     CHAR_PICK={owner,backup:imported};AUTH_MSG=null;MENU_MSG=null;CAMP_MSG=null;
     APPVIEW="library";render();if(LIB_CACHE==null)loadLibraryUnified();window.scrollTo(0,0);return;
   }
   if(file.size>2*1024*1024){showError("Import failed: file exceeds the 2 MB character limit.");return;}
   await importOneCharacter(imported,owner,showError);
 },
 // Import character backup given a campaign file: the player picks one.
 async importPickedCharacter(i){
   const pick=CHAR_PICK;if(!pick)return;
   const owner=AUTH_USER?AUTH_USER.id:MOCK_AUTH?"local":null;
   if(owner!==pick.owner){CHAR_PICK=null;render();return;}
   const entry=pick.backup.characters[i];if(!entry)return;
   CHAR_PICK=null;
   await importOneCharacter(entry.state,owner,importErrorShower());
 },
 cancelCharacterPick(){CHAR_PICK=null;render();},
 /* D-S6: Restore campaign from backup (a new campaign; never overwrites). */
 chooseCampaignRestore(){if(!AUTH_USER&&!MOCK_AUTH){APP.toAccount();return;}const input=document.getElementById("campaignRestoreFile");if(input){input.value="";input.click();}},
 async campaignRestoreFile(input){
   if(!AUTH_USER&&!MOCK_AUTH){APP.toAccount();return;}
   const file=input&&input.files&&input.files[0];if(!file)return;
   const owner=AUTH_USER?AUTH_USER.id:"local";
   const fail=msg=>{CAMP_RESTORE=null;CAMP_MSG="Restore failed: "+msg;APPVIEW="campaigns";render();};
   if(file.size>CAMPAIGN_BACKUP_MAX_BYTES){fail("the file is larger than the 20 MB campaign backup limit.");return;}
   let backup;
   try{backup=JSON.parse(await file.text());}catch(e){fail("this is not valid JSON.");return;}
   if((AUTH_USER?AUTH_USER.id:MOCK_AUTH?"local":null)!==owner)return;
   const problem=campaignBackupProblem(backup);
   if(problem){fail(problem+". Nothing was restored.");return;}
   CAMP_RESTORE={owner,backup,fileName:String(file.name||""),picks:backup.characters.map((_,i)=>i),busy:false};
   CAMP_MSG=null;APPVIEW="campaigns";render();if(CAMP_CACHE==null)loadCampaignsUnified();window.scrollTo(0,0);
 },
 toggleRestorePick(i,on){
   const r=CAMP_RESTORE;if(!r||r.busy)return;
   const set=new Set(r.picks);if(on)set.add(i);else set.delete(i);
   r.picks=[...set].sort((a,b)=>a-b);
 },
 cancelCampaignRestore(){CAMP_RESTORE=null;render();},
 async confirmCampaignRestore(){
   const r=CAMP_RESTORE;if(!r||r.busy)return;
   const owner=AUTH_USER?AUTH_USER.id:MOCK_AUTH?"local":null;
   if(owner!==r.owner){CAMP_RESTORE=null;render();return;}
   r.busy=true;render();
   try{
     const out=await restoreCampaignFromBackup(r.backup,r.picks,saveImportedCharacter);
     CAMP_RESTORE=null;CAMP_CACHE=null;LIB_CACHE=null;
     CURRENT_CAMPAIGN_ID=out.campaign.id;APPVIEW="campaign";CAMPAIGN_VIEW=null;
     CAMP_MSG="Restored as a new campaign: \""+out.campaign.name+"\" with "+out.characters+" character"+(out.characters===1?"":"s")+" (your copies) and "+out.customContent+" custom item"+(out.customContent===1?"":"s")+". Players rejoin with this campaign's invite code.";
     render();await loadCampaignViewUnified(out.campaign.id);window.scrollTo(0,0);
   }catch(e){
     CAMP_RESTORE=null;CAMP_CACHE=null;LIB_CACHE=null;
     CAMP_MSG=String(e&&e.message||"Restore failed.");
     if(e&&e.campaignId){CURRENT_CAMPAIGN_ID=e.campaignId;APPVIEW="campaign";CAMPAIGN_VIEW=null;render();await loadCampaignViewUnified(e.campaignId);}
     else{CAMP_MSG="Restore failed: "+CAMP_MSG+" Nothing was restored.";APPVIEW="campaigns";render();loadCampaignsUnified();}
   }
 },
 chooseGuestBackupImport(){const input=document.getElementById("guestBackupImportFile");if(input){input.value="";input.click();}},
 async importGuestBackupFile(input){
   const file=input&&input.files&&input.files[0];if(!file)return;
   const fail=msg=>{MENU_MSG=msg;APPVIEW="menu";render();};
   if(cloudActive()){fail("Guest backups cannot be imported during a signed-in cloud session.");return;}
   if(file.size>10*1024*1024){fail("Guest backup is larger than the 10 MB limit.");return;}
   let backup;
   try{backup=JSON.parse(await file.text());}catch(e){fail("Guest backup is not valid JSON.");return;}
   if(!backup||backup.format!=="mythras-forge-guest-backup"||backup.version!==1||!Array.isArray(backup.characters)){
     fail("That file is not a supported Forge guest backup.");return;
   }
   if(backup.characters.length>100){fail("Backup contains more than 100 characters; split it into smaller backups.");return;}
   for(const entry of backup.characters){
     if(!entry||typeof entry!=="object"||characterImportProblem(entry.state)){
       fail("The backup contains an invalid character; nothing was imported.");return;
     }
   }
   if(!confirm("Restore "+backup.characters.length+" guest characters? They will be added as NEW local copies; existing characters will not be replaced."))return;
   const oldLib=loadCharLibLocal();
   const added=backup.characters.map(e=>{
     const state=JSON.parse(JSON.stringify(e.state));
     state._libId=null;state._ownerId=null;state.campaignId=null;state._libLastSaved=null;state._pendingClaim=true;
     const id=genId();state._libId=id;
     return {id,campaignId:null,name:state.concept.name||"Unnamed Character",tier:state.archetype||"ordinary",
       culture:state.culture||"",career:state.career||"",savedAt:Date.now(),state};
   });
   try{saveCharLibListLocal(oldLib.concat(added));
     // Verify persistence before promising restore succeeded (Safari private
     // mode and storage quotas can reject or discard large writes).
     if(loadCharLibLocal().length!==oldLib.length+added.length)throw new Error("storage rejected backup");
     MENU_MSG="Imported "+added.length+" guest characters into My Characters. Existing characters were preserved.";
   }catch(e){fail("Restore failed: browser storage may be full or disabled. Your previous characters remain intact.");return;}
   APPVIEW="menu";render();
 },
 exportGuestBackup(){
   if(cloudActive()){MENU_MSG="Use character Export JSON for cloud characters. Guest backups only include local characters.";render();return;}
   const chars=loadCharLibLocal();
   if(!chars.length){MENU_MSG="No locally saved characters to back up yet.";render();return;}
   dl("mythras-guest-backup-"+new Date().toISOString().slice(0,10)+".json",JSON.stringify({format:"mythras-forge-guest-backup",version:1,exportedAt:new Date().toISOString(),characters:chars},null,2),"application/json");
 },
 newCharacter(){
   const hasWork=S.concept.name||charsReady()||S.culture||S.career;
   if(hasWork&&!confirm("Start a new character? This clears the current one from the screen (autosave and any exported files are unaffected until overwritten)."))return;
   S=freshState();render();window.scrollTo(0,0);},
 clearAutosave(){try{localStorage.removeItem(autosaveKey());}catch(e){}updateAutosaveTag();},
 /* main menu */
 toMenu(){APPVIEW="menu";MENU_MSG=null;render();window.scrollTo(0,0);},
 /* Rules page: see wiki.js/wiki-data.js. wikiOpen with just a chapterId
    opens that chapter at the top; passed a sectionId too (from a search
    result) it also scrolls to that heading once
    the chapter's HTML has actually landed in the DOM. */
 toWiki(){APPVIEW="wiki";WIKI_CHAPTER=null;render();window.scrollTo(0,0);},
 wikiOpen(chapterId,sectionId){
   WIKI_CHAPTER=chapterId;if(sectionId)WIKI_VIEW="quick";APPVIEW="wiki";render();
   if(sectionId&&sectionId!==chapterId){
     window.scrollTo(0,0);
     setTimeout(()=>{const el=document.getElementById("wsec-"+sectionId);if(el)el.scrollIntoView({block:"start"});},30);
   }else window.scrollTo(0,0);
 },
 wikiBack(){WIKI_CHAPTER=null;render();window.scrollTo(0,0);},
 fromMenuNew(){
   // Character creation requires a real account once cloud sync is
   // configured -- no more "build anonymously, sign in later" limbo (see
   // signOut's local-data wipe below, which is what this gate exists to
   // keep meaningful). MOCK_AUTH still bypasses it, matching the carve-out
   // newCampaign()/homeJoinCampaign() already give the local-only test
   // identity elsewhere in this file.
   // This handler is reachable from two views -- the Main Menu's own
   // button (reads MENU_MSG) and My Characters' "Create New Character"
   // empty-state button (reads CAMP_MSG, same as its delete-error
   // messages) -- so the gate has to set whichever message variable the
   // CURRENT view actually renders, or clicking it from My Characters
   // silently does nothing: the message lands in a variable nobody's
   // reading, no navigation happens either. Setting both costs nothing.
   if(!AUTH_USER&&!MOCK_AUTH){MENU_MSG="Sign in first — creating a character needs an account.";CAMP_MSG=MENU_MSG;render();return;}
   if(hasUnsavedWork()&&!confirm("Start a new character? This clears the one currently loaded (autosave and exports are unaffected until overwritten)."))return;
   S=freshState();APPVIEW="character";render();window.scrollTo(0,0);},
 fromMenuContinue(){
   // Same account gate as fromMenuNew() -- this was the actual hole: the
   // "Continue as X" link reads the autosave slot directly and never
   // checked auth state, so it bypassed the Main Menu's sign-in requirement
   // entirely. Left unfixed, it's also self-sustaining -- landing in the
   // builder this way still calls saveAutosave() on every render, which
   // re-writes the very ":local" slot this reads from (see cloud.js), so
   // the loophole would keep recreating itself even after a sign-out wipe.
   if(!AUTH_USER&&!MOCK_AUTH){MENU_MSG="Sign in first — creating a character needs an account.";render();return;}
   const info=getAutosaveInfo();if(!info)return;
   if(hasUnsavedWork()&&!confirm("Load the autosaved character? This replaces what's currently loaded."))return;
   try{const raw=localStorage.getItem(autosaveKey());const saved=JSON.parse(raw);
     S=Object.assign(freshState(),saved.S);if(!Object.prototype.hasOwnProperty.call(saved.S,"_creationFlowVersion"))S._creationFlowVersion=1;normalizeState();S._pendingClaim=true;APPVIEW="character";render();window.scrollTo(0,0);
   }catch(e){MENU_MSG="Could not load the autosaved character.";render();}},
 /* my characters */
 toLibrary(){APPVIEW="library";LIB_CACHE=null;CAMP_MSG=null;render();loadLibraryUnified();window.scrollTo(0,0);},
 openCharToPlay(id,opts){
   openCharUnified(id).then(async entry=>{if(!entry)return;S=Object.assign(freshState(),entry.state);if(!Object.prototype.hasOwnProperty.call(entry.state,"_creationFlowVersion"))S._creationFlowVersion=1;normalizeState();
     S._libId=entry.id;S.campaignId=entry.campaignId;S._ownerId=entry.ownerId;
     S._pendingClaim=(entry.ownerId==="local");
     const viewingOther=cloudActive()&&entry.ownerId!=null&&entry.ownerId!==AUTH_USER.id;
     VIEW_ONLY=viewingOther;
     VIEW_ONLY_IS_DM=viewingOther?await isDmOfCampaign(entry.campaignId):false;
     VIEW_ONLY_OWNER_NAME=(opts&&opts.ownerName)||null;
     PLAY_RETURN_VIEW=(opts&&opts.returnTo)||"menu";
     APPVIEW="play";XP_OPEN=false;render();window.scrollTo(0,0);});},
 openCharToEdit(id){
   openCharUnified(id).then(entry=>{if(!entry)return;S=Object.assign(freshState(),entry.state);if(!Object.prototype.hasOwnProperty.call(entry.state,"_creationFlowVersion"))S._creationFlowVersion=1;normalizeState();
     S._libId=entry.id;S.campaignId=entry.campaignId;S._ownerId=entry.ownerId;
     S._pendingClaim=(entry.ownerId==="local");
     APPVIEW="character";render();window.scrollTo(0,0);});},
 // opts.confirmed: the Characters page's Undo toast already gave the player a
 // way back, so no second confirm() (owner menu redesign, 2026-11-07).
 deleteLibChar(id,name,opts){
   if(!(opts&&opts.confirmed)&&!confirm('Delete "'+name+'"? This can\'t be undone — Export JSON first if you want a copy.'))return;
   deleteCharUnified(id).then(()=>{forgetDeletedCharacter(id);LIB_CACHE=null;if(APPVIEW==='menu'&&typeof loadHomeCharacters==='function')loadHomeCharacters();render();loadLibraryUnified();})
     .catch(e=>{CAMP_MSG="Could not delete character: "+e.message;render();});},
 /* account */
 toAccount(){APPVIEW="account";AUTH_MSG=null;render();window.scrollTo(0,0);},
 mockSignIn(){
   if(!GUEST_TEST_ENABLED){APP.toAccount();return;}
   // This is a browser-only guest, not a Supabase user or fake cloud identity.
   MOCK_AUTH={id:"guest-local",display_name:"Guest"};
   try{localStorage.setItem(GUEST_SESSION_KEY,"1");}catch(e){}
   MENU_MSG=null;CAMP_MSG=null;CAMP_CACHE=null;
   APPVIEW="menu";render();},
 mockSignOut(){
   // Leave locally saved characters intact; exiting guest mode isn't deletion.
   MOCK_AUTH=null;
   try{localStorage.removeItem(GUEST_SESSION_KEY);}catch(e){}
   CAMP_CACHE=null;APPVIEW="menu";render();},
 /* campaigns */
 toCampaigns(){APPVIEW="campaigns";CAMP_CACHE=null;CAMP_MSG=null;render();loadCampaignsUnified();window.scrollTo(0,0);},
 newCampaign(){
   if(!AUTH_USER&&!MOCK_AUTH){CAMP_MSG="Sign in first — campaigns need an account.";MENU_MSG=CAMP_MSG;render();return;}
   CAMPAIGN_SETUP_EDIT=false;CAMPAIGN_SETUP_DRAFT=null;CAMP_MSG=null;APPVIEW="campaign-setup";render();window.scrollTo(0,0);},
 editCampaignRules(){
   const camp=CAMPAIGN_VIEW?.campaign;if(!camp||!campIsGm(camp))return;
   CAMPAIGN_SETUP_EDIT=true;CAMPAIGN_SETUP_DRAFT=null;CAMP_MSG=null;APPVIEW="campaign-setup";render();window.scrollTo(0,0);},
 async saveCampaignSetup(){
   if(CAMPAIGN_SETUP_BUSY)return;
   const camp=CAMPAIGN_SETUP_EDIT?CAMPAIGN_VIEW?.campaign:null;
   if(CAMPAIGN_SETUP_EDIT&&(!camp||!campIsGm(camp))){CAMP_MSG="Only the GM can change campaign settings.";render();return;}
   const name=camp?.name||String(document.getElementById("setupCampaignName")?.value||"").trim();
   const choice=document.getElementById("setupImprovement")?.value;
   const selected=Array.from(document.querySelectorAll('input[name="setupBook"]:checked')).map(el=>el.value);
   const others=String(document.getElementById("setupOtherBooks")?.value||"").split(",").map(x=>x.trim()).filter(Boolean);
   const skillChoice=document.getElementById("setupSkillImprovement")?.value;
   const rules=normalizedCampaignRules({characteristicImprovement:choice,skillImprovement:skillChoice,books:[...selected,...others]});
   CAMPAIGN_SETUP_DRAFT={name,rules};
   if(!name||name.length>100||!rules?.characteristicImprovement){CAMP_MSG="Enter a campaign name and choose a characteristic rule.";render();return;}
   CAMPAIGN_SETUP_BUSY=true;CAMP_MSG=null;render();
   try{
     // Keep the Home page quote and next session saved alongside the rules.
     if(camp){const saved=await saveCampaignRulesUnified(camp,campaignSettingsWith(camp.rules_settings,{rules}));camp.rules_settings=saved;CURRENT_CAMPAIGN_ID=camp.id;}
     else {const created=await createCampaignUnified(name,rules);CURRENT_CAMPAIGN_ID=created.id;}
     // A new or renamed campaign must show in the builder's "Assign to
     // campaign" picker (live check #174): drop the cached list.
     CAMP_CACHE=null;
     CAMPAIGN_SETUP_DRAFT=null;CAMPAIGN_SETUP_EDIT=false;APPVIEW="campaign";CAMPAIGN_VIEW=null;render();await loadCampaignViewUnified(CURRENT_CAMPAIGN_ID);window.scrollTo(0,0);
   }catch(e){CAMP_MSG="Could not save campaign setup: "+(e?.message||"Unknown error");render();}
   finally{CAMPAIGN_SETUP_BUSY=false;if(APPVIEW==="campaign-setup")render();}
 },
 openCampaign(id){CURRENT_CAMPAIGN_ID=id;APPVIEW="campaign";CAMPAIGN_VIEW=null;CAMP_MSG=null;CAMP_NOTES_SAVED=false;render();
   loadCampaignViewUnified(id);window.scrollTo(0,0);},
 campField(f,v){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   camp[f]=v;render(); // optimistic — reflect the edit immediately
   const fn=f==="name"?renameCampaignUnified:noteCampaignUnified;
   CAMP_NOTES_SAVED=false;
   fn(camp.id,v).then(()=>{if(f==="notes"){CAMP_NOTES_SAVED=true;render();}})
     .catch(e=>{CAMP_MSG="Could not save: "+e.message;render();});},
 // Home page quote and next session (GM only, owner 2026-11-09).
 async saveCampaignHome(){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   if(!campIsGm(camp)){CAMP_MSG="Only the GM can change the Home page.";render();return;}
   const val=id=>String(document.getElementById(id)?.value||"");
   const home={quote:val("cmHomeQuote"),cite:val("cmHomeCite"),nextTitle:val("cmHomeNextTitle"),nextDate:val("cmHomeNextDate"),nextWhere:val("cmHomeNextWhere"),
     session:campaignSessionOf(camp)}; // AQ-9: the Home form doesn't edit the session number, so keep it
   const before=camp.rules_settings;
   CAMP_HOME_SAVED=false;
   try{
     camp.rules_settings=await saveCampaignRulesUnified(camp,campaignSettingsWith(before,{home}));
     CAMP_HOME_SAVED=true;
     const listed=Array.isArray(CAMP_CACHE)&&CAMP_CACHE.find(c=>c.id===camp.id);if(listed)listed.rules_settings=camp.rules_settings;
   }catch(e){camp.rules_settings=before;CAMP_MSG="Could not save the Home page: "+(e?.message||"Unknown error");}
   render();},
 // AQ-9: the GM steps the session number (Next session / back one). Saved
 // with the Home settings; shown on the campaign page, list, board and Home.
 async stepCampaignSession(delta){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   if(!campIsGm(camp)){CAMP_MSG="Only the GM can change the session number.";render();return;}
   const n=Math.max(0,Math.min(CAMPAIGN_SESSION_MAX,campaignSessionOf(camp)+(delta<0?-1:1)));
   const before=camp.rules_settings;
   const next=campaignSettingsWith(before,{home:Object.assign({},campaignHomeOf(camp)||{},{session:n})});
   camp.rules_settings=next;render(); // optimistic
   try{
     camp.rules_settings=await saveCampaignRulesUnified(camp,next);
     const listed=Array.isArray(CAMP_CACHE)&&CAMP_CACHE.find(c=>c.id===camp.id);if(listed)listed.rules_settings=camp.rules_settings;
   }catch(e){camp.rules_settings=before;CAMP_MSG="Could not save the session number: "+(e?.message||"Unknown error");}
   render();},
 deleteCampaign(){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   if(!stTakeConfirmed()&&!confirm("Delete campaign \""+camp.name+"\"? Linked characters stay in place, just unassigned."))return;
   deleteCampaignUnified(camp.id).then(()=>{APPVIEW="campaigns";CAMP_CACHE=null;render();loadCampaignsUnified();})
     .catch(e=>{CAMP_MSG="Could not delete campaign: "+e.message;render();});},
 newCharacterForCampaign(){
   if(!AUTH_USER&&!MOCK_AUTH){CAMP_MSG="Sign in first — creating a character needs an account.";render();return;}
   if(hasUnsavedWork()&&!confirm("Start a new character for this campaign? This clears the one currently loaded (autosave and exports are unaffected until overwritten)."))return;
   const cid=CURRENT_CAMPAIGN_ID;S=freshState();S.campaignId=cid;APPVIEW="character";render();window.scrollTo(0,0);},
 assignChar(id){
   if(!id)return;
   assignCharUnified(id,CURRENT_CAMPAIGN_ID)
     .then(()=>loadCampaignViewUnified(CURRENT_CAMPAIGN_ID))
     .catch(e=>{CAMP_MSG="Could not assign character: "+e.message;render();});},
 assignPicked(){
   const sel=$("#assignPicker");if(!sel||!sel.value)return;
   assignCharUnified(sel.value,CURRENT_CAMPAIGN_ID)
     .then(()=>loadCampaignViewUnified(CURRENT_CAMPAIGN_ID))
     .catch(e=>{CAMP_MSG="Could not assign character: "+e.message;render();});},
 openLibChar(id){
   if(hasUnsavedWork()&&!confirm("Open this character? This replaces what's currently loaded."))return;
   openCharUnified(id).then(entry=>{
     if(!entry)return;
     S=Object.assign(freshState(),entry.state);if(!Object.prototype.hasOwnProperty.call(entry.state,"_creationFlowVersion"))S._creationFlowVersion=1;normalizeState();
     S._libId=entry.id;S.campaignId=entry.campaignId;S._ownerId=entry.ownerId;
     APPVIEW="character";render();window.scrollTo(0,0);
   }).catch(e=>{CAMP_MSG="Could not open character: "+e.message;render();});},
 unassignChar(id){
   unassignCharUnified(id).then(()=>loadCampaignViewUnified(CURRENT_CAMPAIGN_ID))
     .catch(e=>{CAMP_MSG="Could not unassign character: "+e.message;render();});},
 // DM detaching a PLAYER's character (not their own) from the campaign —
 // routes through the dm_unassign_character RPC, never a direct table
 // write. The DM can only do this, never delete the character outright.
 // D-S1: replace the invite code; the old code and #/join/ link stop working.
 rotateInvite(){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   if(!stTakeConfirmed()&&!confirm("Make a new invite code? The current code and invite link stop working at once. Players already in the campaign are not affected."))return;
   cloudRotateInvite(camp.id).then(code=>{camp.invite_code=code;CAMP_MSG="New invite code: "+code+". Send the new link to anyone still to join.";render();})
     .catch(e=>{CAMP_MSG="Could not change the invite code: "+campaignActionError(e);render();});},
 // D-S4: remove a member. Their characters are unassigned, never deleted.
 removeMember(userId){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   const m=(CAMPAIGN_VIEW.members||[]).find(x=>x.userId===userId);const name=m?m.name:"this player";
   if(!stTakeConfirmed()&&!confirm("Remove "+name+" from \""+camp.name+"\"? Their characters are unassigned from this campaign but stay in their library. They can only rejoin with the invite code; make a new code to stop that."))return;
   cloudRemoveMember(camp.id,userId).then(()=>{CAMP_MSG=name+" was removed.";return loadCampaignViewUnified(camp.id);})
     .catch(e=>{CAMP_MSG="Could not remove member: "+campaignActionError(e);render();});},
 // D-S4: hand the GM role to another member; the old GM stays as a player.
 transferGm(userId){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   const m=(CAMPAIGN_VIEW.members||[]).find(x=>x.userId===userId);const name=m?m.name:"this player";
   if(!stTakeConfirmed()&&!confirm("Make "+name+" the GM of \""+camp.name+"\"? They get the campaign settings, Combat Tracker and GM notes. You stay as a player and can't undo this yourself."))return;
   cloudTransferCampaign(camp.id,userId).then(()=>{CAMP_MSG=name+" is now the GM.";CAMP_CACHE=null;return loadCampaignViewUnified(camp.id);})
     .catch(e=>{CAMP_MSG="Could not hand over the campaign: "+campaignActionError(e);render();});},
 // AQ-10: the owner makes a member a co-GM or a player again.
 setMemberRole(userId,role){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp||!campIsOwner(camp))return;
   const m=(CAMPAIGN_VIEW.members||[]).find(x=>x.userId===userId);const name=m?m.name:"This member";
   cloudSetMemberRole(camp.id,userId,role).then(()=>{CAMP_MSG=name+(role==="co_gm"?" is now a co-GM.":" is now a player.");return loadCampaignViewUnified(camp.id);})
     .catch(e=>{CAMP_MSG="Could not change the role: "+campaignActionError(e);render();});},
 // AQ-10: a player or co-GM leaves; their characters here are unassigned.
 leaveCampaign(){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp||campIsOwner(camp))return;
   if(!stTakeConfirmed()&&!confirm("Leave \""+camp.name+"\"? Your characters here are unassigned but stay in your library. You can rejoin with the invite code."))return;
   cloudLeaveCampaign(camp.id).then(()=>{CAMP_MSG="You left "+camp.name+".";APPVIEW="campaigns";CAMP_CACHE=null;CAMPAIGN_VIEW=null;render();loadCampaignsUnified();})
     .catch(e=>{CAMP_MSG="Could not leave the campaign: "+campaignActionError(e);render();});},
 // D-S4: the whole campaign as one backup file.
 downloadCampaignBackup(){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   buildCampaignBackup(camp.id).then(backup=>{
     dl(String(camp.name||"campaign").replace(/[^\w-]+/g,"_")+"-"+backup.exportedAt.slice(0,10)+".campaign.json",JSON.stringify(backup,null,2),"application/json");
     CAMP_MSG="Campaign backup downloaded: "+backup.characters.length+" character"+(backup.characters.length===1?"":"s")+".";render();
   }).catch(e=>{CAMP_MSG="Could not build the campaign backup: "+e.message;render();});},
 // D-S2: after a save conflict, keep the player's copy as a file and/or
 // load the newer account copy.
 exportConflictCopy(){
   dl((S.concept.name||"character").replace(/\s+/g,"_")+"-my-version.mythras.json",JSON.stringify(S,null,2),"application/json");},
 reloadAfterConflict(){
   reloadConflictedCharacter().then(ok=>{if(!ok){showError("Could not reload the character. Check your connection and try again.");return;}render();})
     .catch(e=>showError("Could not reload the character: "+e.message));},
 dmUnassignChar(id){
   if(!confirm("Unassign this character from the campaign? The character itself is untouched, just no longer linked here."))return;
   cloudDmUnassignCharacter(id).then(()=>loadCampaignViewUnified(CURRENT_CAMPAIGN_ID))
     .catch(e=>{CAMP_MSG="Could not unassign character: "+e.message;render();});},
 /* party board */
 toBoard(campaignId){
   if(campaignId)CURRENT_CAMPAIGN_ID=campaignId;
   APPVIEW="board";BOARD_CHARS=null;BOARD_TAB="status";render();window.scrollTo(0,0);
   boardLoad(CURRENT_CAMPAIGN_ID);},
 refreshBoard(){if(CURRENT_CAMPAIGN_ID)boardRefetch(CURRENT_CAMPAIGN_ID);},
 boardOpenChar(id,ownerName){
   APP.openCharToPlay(id,{ownerName:ownerName||null,returnTo:"board"});},
 /* GM Combat Tracker (see cloud.js: sessionStateOf/combatantFromPc/
    combatantFromNpc/COMBAT_EFFECT_TYPES/tickCombatEffects) + session notes —
    one shared optimistic mutate-then-save helper, same pattern as
    campField() above: mutate the in-memory session_state, render()
    immediately, fire the write in the background, surface a failure inline
    rather than losing the edit. */
 setBoardTab(tab){BOARD_TAB=tab;render();},
 gmSessionMutate(mutatorFn){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   const st=sessionStateOf(camp);
   const before=st.combatants.slice().sort((a,b)=>b.init-a.init);
   if(!st.activeId&&before.length)st.activeId=before[Math.min(st.turnIdx,before.length-1)].id;
   mutatorFn(st);
   const after=st.combatants.slice().sort((a,b)=>b.init-a.init);
   if(!after.some(c=>c.id===st.activeId))st.activeId=after.length?after[0].id:null;
   st.turnIdx=Math.max(0,after.findIndex(c=>c.id===st.activeId));
   camp.session_state=st;
   GM_SESSION_ERROR=null;render();
   sessionStateCampaignUnified(camp.id,st).catch(e=>{GM_SESSION_ERROR="Could not save: "+e.message;render();});
 },
 gmFindCombatant(st,id){return st.combatants.find(c=>c.id===id);},
 gmAddPcInit(){
   const sel=$("#gmPcPicker");if(!sel||!sel.value)return;
   const charId=sel.value;
   APP.gmSessionMutate(st=>st.combatants.push(combatantFromPc(charId,0)));},
 // Nice-to-have: add every party member not already in the fight, in one
 // click, instead of picking them one at a time.
 gmAddAllPcs(){
   const inFight=new Set(); // recomputed fresh, not reused from render, since this can run right after gmAddPcInit
   APP.gmSessionMutate(st=>{
     st.combatants.forEach(c=>{if(c.kind==="pc")inFight.add(c.ref);});
     (BOARD_CHARS||[]).forEach(c=>{if(!inFight.has(c.id))st.combatants.push(combatantFromPc(c.id,0));});
   });},
 gmAddNpcInit(){
   const nameEl=$("#gmNpcInitName"),valEl=$("#gmNpcInitVal");
   const name=(nameEl&&nameEl.value&&nameEl.value.trim())||"";
   if(!name)return;
   const init=(valEl&&parseInt(valEl.value,10))||0;
   APP.gmSessionMutate(st=>st.combatants.push(combatantFromNpc(name,init)));},
 gmCreatureDraft(v){CREATURE_DRAFT=String(v||"").slice(0,6000);render();},
 gmAddCreature(){
   const el=$("#gmCreatureText");if(el)CREATURE_DRAFT=String(el.value||"").slice(0,6000);
   const parsed=parseCreatureStatBlock(CREATURE_DRAFT);
   if(parsed.errors.length||parsed.unread.length){render();return;}
   const cnt=$("#gmCreatureCount"),n=Math.min(20,Math.max(1,parseInt(cnt&&cnt.value,10)||1));
   APP.gmSessionMutate(st=>{for(let i=1;i<=n;i++){let cid=genId();while(st.combatants.some(x=>x.id===cid))cid+=i;
     const c=combatantFromCreature(JSON.parse(JSON.stringify(parsed.creature)),0,cid);
     if(n>1)c.name=parsed.creature.name+" "+i;st.combatants.push(c);}});
   CREATURE_DRAFT="";render();},
 // CRTR-C21/C24 (Core p.111, optional): the GM picks Rabble or Underling for
 // one creature; choosing again (or Normal) starts its record afresh.
 gmCreatureMinion(id,mode){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature)return;const cs=c.cs=c.cs||{};
     if(!MINION_MODES[mode]){delete cs.minion;CREATURE_MSG[id]="Fights as a normal creature, with per-location HP.";return;}
     const thr=minionThreshold(c.creature);if(!thr){CREATURE_MSG[id]="Add CON and SIZ to use "+MINION_MODES[mode]+".";return;}
     cs.minion={mode,hp:thr,injuries:[],status:null};
     CREATURE_MSG[id]=MINION_MODES[mode]+": HP "+thr+" for every location (one fifth of average CON+SIZ, rounded up).";});},
 // CRTR-B04: roll on the creature's own d20 table, never the human one.
 gmCreatureRollLoc(id){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   const c=sessionStateOf(camp).combatants.find(x=>x.id===id);if(!c||!c.creature)return;
   const roll=d(20),l=creatureHitLocation(c.creature,roll);if(!l)return;
   CREATURE_HIT[id]={roll,loc:l.name,armour:(l.natural||0)+(l.worn||0)};render();},
 gmCreatureHit(id){
   const hit=CREATURE_HIT[id],el=$("#cbtraw-"+id),raw=el?parseInt(el.value,10):NaN;
   const srcEl=$("#cbtsrc-"+id),source=srcEl?String(srcEl.value||"").slice(0,60):"";
   if(!hit||!Number.isFinite(raw)||raw<0)return;
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature||!c.hp[hit.loc])return;
     const res=creatureResolveHit(c.creature,hit.loc,raw,source),dmg=res.damage;
     const mn=c.cs&&c.cs.minion;
     if(mn&&MINION_MODES[mn.mode]){
       if(mn.status==="dead"){CREATURE_MSG[id]="Already dead.";return;}
       const key=m=>m.creature&&m.cs&&m.cs.minion&&m.cs.minion.mode===mn.mode&&m.creature.name===c.creature.name;
       const grp=()=>minionGroupState(mn.mode,st.combatants.filter(key).map(m=>({injuries:m.cs.minion.injuries.length,status:m.cs.minion.status})));
       const before=grp().broken,r=minionHit(mn.mode,mn.hp,mn.injuries.length,dmg);
       if(r.injured){mn.injuries.push({loc:hit.loc,dmg});if(r.status&&mn.status!=="dead")mn.status=r.status;}
       const g=grp();
       CREATURE_MSG[id]=hit.loc+": "+dmg+" damage"+(res.note?". "+res.note:" after armour.")+" "+r.text
         +(g.broken&&!before?" "+g.down+" of "+g.n+" "+c.creature.name+" "+MINION_MODES[mn.mode]+" are down: the rest "+(mn.mode==="rabble"?"flee":"withdraw")+" (Core p.111).":"");
       return;}
     c.hp[hit.loc].cur=Math.max(-c.hp[hit.loc].max,c.hp[hit.loc].cur-dmg);
     creatureSyncAp(c);
     CREATURE_MSG[id]=hit.loc+": "+dmg+" damage"+(res.note?". "+res.note:" after armour.")+(creatureTrait(c.creature,"Venomous")?" An ordinary hit injects no venom.":"");});
   delete CREATURE_HIT[id];if(el)el.value="";render();},
 // CRTR-B06–B14 trait state on a creature combatant.
 gmCreatureState(id,key,v){
   if(!["airborne","frenzied","bindingLoc","destroyWhen","breathRecovery","pcPermitted"].includes(key))return;
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature)return;const cs=c.cs=c.cs||{};
     if(key==="pcPermitted")cs.pcPermitted=v===true;
     else if(key==="airborne"||key==="frenzied"){const was=!!cs[key];cs[key]=!!v;
       if(key==="frenzied"&&was&&!v)CREATURE_MSG[id]="Frenzy ended: apply the fatigue the trait gives (Core p.216).";}
     else if(key==="breathRecovery"){const n=parseInt(v,10);if(Number.isInteger(n)&&n>=1&&n<=99)cs.breathRecovery=n;else delete cs.breathRecovery;}
     else if(key==="bindingLoc")cs.bindingLoc=(c.locations||[]).includes(v)?v:"";
     else cs.destroyWhen=String(v||"").slice(0,200);});},
 // B09: the GM marks a head incapacitated or severed; only that removes its action.
 gmCreatureHead(id,name,out){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature)return;
     if(!creatureHeads(c.creature,c.hp,[]).heads.includes(name))return;
     const cs=c.cs=c.cs||{},set=new Set(cs.headsOut||[]);
     if(out)set.add(name);else set.delete(name);
     cs.headsOut=[...set];creatureSyncAp(c);});},
 // B12: Inject Venom chosen on a successful attack delivers the poison in
 // place of damage, armour or not.
 gmCreatureVenom(id){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature)return;
     if(!creatureVenomEligible(c.creature,true))return;
     CREATURE_MSG[id]="Inject Venom: no attack damage; the poison is delivered whatever the armour. Resolve "+c.name+"'s own poison with the GM (Core pp.97, 218).";});},
 // B17: one target's Willpower result against this creature's Intimidate.
 // CRTR-B04 option: append a Core body plan's location rows to the draft.
 gmCreatureAnatomy(name){
   const lines=creatureAnatomyLines(name);if(!lines)return;
   const el=$("#gmCreatureText");if(el)CREATURE_DRAFT=String(el.value||"");
   CREATURE_DRAFT=(CREATURE_DRAFT.replace(/\s+$/,"")+(CREATURE_DRAFT.trim()?"\n":"")+lines).slice(0,6000);render();},
 // CRTR-B19: roll a Chaos Feature and keep it with the creature.
 gmCreatureChaos(id,rng){
   const roll=Math.floor((rng||Math.random)()*100)+1,f=chaosFeatureFor(roll);if(!f)return;
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature)return;
     if(!creatureTrait(c.creature,"Chaos Feature")&&!creatureTrait(c.creature,"Chaos Features"))return;
     const cs=c.cs=c.cs||{};cs.chaos=(cs.chaos||[]).concat([{roll}]).slice(0,12);
     CREATURE_MSG[id]="Chaos Feature "+f.range+": "+f.name+" (Core pp.274–276).";});},
 // CRTR-B18: hand a permitted creature to its player as stat-block text.
 gmCreatureCopyForPlayer(id){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   const c=sessionStateOf(camp).combatants.find(x=>x.id===id);if(!c||!c.creature)return;
   if(!creaturePcEligibility(c.creature,c.cs&&c.cs.pcPermitted===true).ok)return;
   const text=creatureStatBlockText(c.creature);
   const done=ok=>{CREATURE_MSG[id]=ok?"Stat block copied. The player pastes it on the Concept step under “Play a creature your GM approved”.":"Couldn't copy automatically: select the stat block text and copy it.";render();};
   try{navigator.clipboard.writeText(text).then(()=>done(true),()=>done(false));}catch(e){done(false);}},
 gmCreatureChaosRemove(id,i){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature||!c.cs||!Array.isArray(c.cs.chaos))return;
     c.cs.chaos.splice(Number(i),1);});},
 gmCreatureIntimidate(id,tier){
   const el=$("#cbtintim-"+id),target=el?String(el.value||"").trim().slice(0,60):"";
   const out=intimidateOutcome(tier);if(!out)return;
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature||!creatureTrait(c.creature,"Intimidate"))return;
     if(!target){CREATURE_MSG[id]="Name the target first.";return;}
     const cs=c.cs=c.cs||{},log=cs.intimidated=cs.intimidated||{};
     if(log[target]==="immune"){CREATURE_MSG[id]=target+" already ignores its intimidation this encounter.";return;}
     log[target]=out.key;
     // Core p.216: a Critical ignores this creature and its brethren (same creature name).
     if(out.key==="immune")st.combatants.forEach(o=>{if(o!==c&&o.creature&&o.creature.name===c.creature.name&&creatureTrait(o.creature,"Intimidate")){
       const ocs=o.cs=o.cs||{};(ocs.intimidated=ocs.intimidated||{})[target]="immune";}});
     CREATURE_MSG[id]=target+" "+out.text+(out.key==="immune"?" (and its brethren's)":"")+". The effect lasts while the creature keeps acting threateningly (Core p.216).";});
   if(el)el.value="";},
 gmCreatureIntimidateClear(id){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.cs)return;delete c.cs.intimidated;CREATURE_MSG[id]="Intimidation results cleared (encounter over).";});},
 // Core p.216: the fear lasts only while the creature keeps threatening; a
 // Critical's immunity still lasts the encounter.
 gmCreatureThreatEnded(id){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.cs||!c.cs.intimidated)return;const log=c.cs.intimidated;
     Object.keys(log).forEach(k=>{if(log[k]!=="immune")delete log[k];});
     CREATURE_MSG[id]="It stopped acting threateningly: holding, falling back and fleeing end. Critical results still ignore it this encounter.";});},
 gmCreatureLeap(id,won){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature)return;
     const w=creatureLeapBonus(c.creature,!!won);
     CREATURE_MSG[id]=won?(w?"Leap won: it also lands one "+w.name+" hit ("+w.damage+").":"Leap won, but no natural weapon is recorded."):"Leap lost: no bonus hit.";});},
 gmCreatureTrample(id){
   const el=$("#cbttrample-"+id),t=el?parseInt(el.value,10):NaN;
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature)return;
     const err=creatureTrampleCheck(c.creature,t);
     CREATURE_MSG[id]=err||"Can trample SIZ "+t+": roll Athletics; damage uses the doubled base Damage Modifier.";});},
 gmCreatureBreath(id){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.creature)return;const cs=c.cs=c.cs||{};
     if(!(c.creature.traits||[]).some(t=>/^breathe\b/i.test(t)))return;
     if((c.effects||[]).some(e=>e.type==="breath"&&e.value>0)){CREATURE_MSG[id]="Still recovering its breath.";return;}
     if(!Number.isInteger(cs.breathRecovery)){CREATURE_MSG[id]="Enter the breath recovery from the creature's entry first.";return;}
     if(c.ap.max-c.ap.used<1){CREATURE_MSG[id]="No Action Points left to breathe.";return;}
     c.ap.used++;(c.effects=c.effects||[]).push({id:genId(),type:"breath",loc:null,mode:"duration",value:cs.breathRecovery,unit:"turn"});
     CREATURE_MSG[id]="Breath used (1 AP). Each target in the cone rolls Evade to halve the damage (Core p.215).";});},
 gmSetInit(id,val){
   const n=parseInt(val,10)||0;
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(c)c.init=n;});},
 // Nice-to-have: 1d10 + Initiative Bonus for every PC (computed off their
 // own live INT/DEX via the state actually on their combatant entry --
 // this doesn't re-fetch BOARD_CHARS, so it stays correct even for a PC
 // whose sheet changed since they were added), flat 1d10 for NPCs (no
 // characteristics on file to derive a bonus from -- the GM can still nudge
 // it by hand afterward same as any manually-entered initiative).
 gmRollAllInit(){
   APP.gmSessionMutate(st=>{
     st.combatants.forEach(c=>{
       const row=c.kind==="pc"?(BOARD_CHARS||[]).find(b=>b.id===c.ref):null;
       const pc=row&&row.state&&row.state.chars?effectiveChars(row.state):null;
       const bonus=pc?initBonus(pc.INT,pc.DEX):c.creature?creatureAttributes(c.creature).initBonus:0;
       c.init=d(10)+bonus;
     });
   });},
 gmRemoveCombatant(id){
   APP.gmSessionMutate(st=>{
     const order=st.combatants.slice().sort((a,b)=>b.init-a.init);
     if(st.activeId===id){const i=order.findIndex(c=>c.id===id);
       st.activeId=order.length>1?order[(i+1)%order.length].id:null;}
     st.combatants=st.combatants.filter(c=>c.id!==id);
   });},
 gmAdvanceTurn(){
   APP.gmSessionMutate(st=>{
     if(!st.combatants.length)return;
     const order=st.combatants.slice().sort((a,b)=>b.init-a.init);
     const current=Math.max(0,order.findIndex(c=>c.id===st.activeId));
     tickCombatEffects([order[current]],"turn");
     const next=(current+1)%order.length;
     if(next===0)st.cycle=(st.cycle||1)+1;
     st.activeId=order[next].id;
   });},
 gmNewRound(){APP.gmSessionMutate(st=>{
   st.round=(st.round||1)+1;st.cycle=1;st.turnIdx=0;
   const order=st.combatants.slice().sort((a,b)=>b.init-a.init);st.activeId=order.length?order[0].id:null;
   st.combatants.forEach(c=>{c.ap.used=0;});
   tickCombatEffects(st.combatants,"round");
 });},
 gmResetRound(){APP.gmSessionMutate(st=>{st.round=1;st.cycle=1;st.turnIdx=0;
   const order=st.combatants.slice().sort((a,b)=>b.init-a.init);st.activeId=order.length?order[0].id:null;});},
 gmApAdj(id,delta){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c)return;
     c.ap.used=Math.max(0,Math.min(c.ap.max,c.ap.used-delta));});},
 gmSetApMax(id,val){
   const n=Math.max(0,parseInt(val,10)||0);
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(c){c.ap.max=n;c.ap.used=Math.min(c.ap.used,n);}});},
 gmDamageLoc(id,loc,inputId){
   const el=$("#"+inputId);const n=el?parseInt(el.value,10):NaN;
   if(!Number.isFinite(n)||n<=0)return;
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||!c.hp[loc])return;
     c.hp[loc].cur=Math.max(-c.hp[loc].max,c.hp[loc].cur-n);creatureSyncAp(c);});
   if(el)el.value="";},
 gmAddLoc(id){
   const nameEl=$("#cbtlocname-"+id),hpEl=$("#cbtlochp-"+id);
   const name=(nameEl&&nameEl.value&&nameEl.value.trim())||"";if(!name)return;
   const max=Math.max(1,parseInt(hpEl&&hpEl.value,10)||10);
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c||c.locations.includes(name))return;
     c.locations.push(name);c.hp[name]={cur:max,max};});
   if(nameEl)nameEl.value="";if(hpEl)hpEl.value="";},
 // Removing a location also drops any effect anchored to it -- an effect
 // referencing a hit location that no longer exists on this combatant has
 // nothing left to mean.
 gmRemoveLoc(id,loc){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c)return;
     c.locations=c.locations.filter(l=>l!==loc);delete c.hp[loc];
     c.effects=(c.effects||[]).filter(e=>e.loc!==loc);});},
 gmAddEffect(id){
   const typeEl=$("#cbtfxtype-"+id),locEl=$("#cbtfxloc-"+id),modeEl=$("#cbtfxmode-"+id),valEl=$("#cbtfxval-"+id);
   const type=typeEl&&typeEl.value;if(!type)return;
   const loc=(locEl&&locEl.value)||null;
   const mode=(modeEl&&modeEl.value)==="counter"?"counter":"duration";
   const value=Math.max(1,parseInt(valEl&&valEl.value,10)||1);
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(!c)return;
     const unitEl=$("#cbtfxunit-"+id);
     const unit=unitEl&&unitEl.value==="round"?"round":"turn";
     (c.effects=c.effects||[]).push({id:genId(),type,loc,mode,value,unit});});},
 gmRemoveEffect(combatantId,effectId){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,combatantId);if(!c)return;
     c.effects=(c.effects||[]).filter(e=>e.id!==effectId);});},
 gmCombatantField(id,f,v){
   APP.gmSessionMutate(st=>{const c=APP.gmFindCombatant(st,id);if(c)c[f]=v;});},
 gmNotes(v){APP.gmSessionMutate(st=>{st.sessionNotes=v;});},
 /* Homebrew (campaign custom content) -- see cloud.js: HB_DRAFT/
    freshHbDraft/customContentByType/allWeapons/allArmorMaterialsFor/
    allFolkSpells. Drafts are plain in-memory form state until hbSubmit
    persists them; hbDelete removes a saved row outright (no in-place edit
    in this first pass -- delete and re-add covers mistakes). */
 hbField(type,field,v){
   const d=HB_DRAFT[type];if(!d)return;
   const numFields={weapon:["enc","cost"],armor:["ap","encPerLoc"],spell:[]};
   if((numFields[type]||[]).includes(field))d[field]=Math.max(0,parseFloat(v)||0);
   else if(field==="hasSpec")d[field]=!!v;
   else d[field]=v;
   render();},
 hbDiceAdj(die,delta){
   const dice=HB_DRAFT.weapon.dice;dice["d"+die]=Math.max(0,(dice["d"+die]||0)+delta);render();},
 hbFlatAdj(delta){HB_DRAFT.weapon.flatMod=(HB_DRAFT.weapon.flatMod||0)+delta;render();},
 hbToggleArmorLoc(loc){
   const locs=HB_DRAFT.armor.locations;const i=locs.indexOf(loc);
   if(i>=0)locs.splice(i,1);else locs.push(loc);render();},
 hbToggleSpellTrait(t){
   const tr=HB_DRAFT.spell.traits;const i=tr.indexOf(t);
   if(i>=0)tr.splice(i,1);else tr.push(t);render();},
 hbSubmit(type){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   const d=HB_DRAFT[type];const name=(d.name||"").trim();if(!name)return;
   const data=type==="weapon"?{group:d.group,dice:d.dice,flatMod:d.flatMod,size:d.size,reach:d.reach,effects:d.effects,enc:d.enc,apHp:d.apHp,traits:d.traits,cost:d.cost}
    :type==="armor"?{ap:d.ap,encPerLoc:d.encPerLoc,locations:d.locations.slice()}
    :{traits:d.traits.slice(),hasSpec:d.hasSpec,specLabel:d.specLabel,desc:d.desc};
   HB_ERROR=null;
   createCustomContentUnified(camp.id,type,name,data).then(()=>{
     HB_DRAFT[type]=freshHbDraft(type);
     return refreshCustomContent(camp.id);
   }).catch(e=>{HB_ERROR="Could not save: "+e.message;render();});},
 hbDelete(id,type){
   const camp=CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign;if(!camp)return;
   HB_ERROR=null;
   deleteCustomContentUnified(id,camp.id).then(()=>refreshCustomContent(camp.id))
    .catch(e=>{HB_ERROR="Could not delete: "+e.message;render();});},
 setCampaign(id){
   // cloudUpsertCharacter()'s UPDATE path deliberately never writes
   // campaign_id (see the comment there) to stop the debounced autosave
   // from clobbering a DM (re)assignment with a stale in-memory value. But
   // that meant picking a campaign here and clicking "Save to Library"
   // NEVER actually persisted the assignment for a character that already
   // had a cloud row — the general save path is blind to campaign_id by
   // design, and nothing else wrote it. Route the actual persistence
   // through the same dedicated single-field update the Campaign page's
   // own assign/unassign actions use, immediately on change, instead of
   // hoping a later generic save will carry it — it won't.
   const cid=id||null;S.campaignId=cid;BUILDER_MSG=null;render();
   if(cloudActive()&&isUuid(S._libId)){
     (cid?assignCharUnified(S._libId,cid):unassignCharUnified(S._libId))
       .catch(e=>{BUILDER_MSG="Could not update campaign assignment: "+e.message;render();});
   }
 },
 saveToLibrary(){
   BUILDER_MSG=null;
   saveToLibraryUnified(true).then(()=>{S._libLastSaved=Date.now();render();})
     .catch(e=>{BUILDER_MSG="Could not save to library: "+e.message;render();});},
 // Takes the code directly rather than reading a specific DOM element —
 // the home screen's "Join a campaign" button (homeJoinCampaign below)
 // has no visible input field of its own, per the approved design.
 joinCampaign(code){
   code=(code||"").trim();
   if(!code)return;
   cloudJoinCampaign(code).then(res=>{
     if(!res){MENU_MSG="Invalid invite code.";render();return;}
     CURRENT_CAMPAIGN_ID=res.id;APPVIEW="campaign";CAMPAIGN_VIEW=null;render();
     loadCampaignViewUnified(res.id);window.scrollTo(0,0);
   }).catch(e=>{MENU_MSG="Could not join campaign: "+e.message;render();});},
 homeJoinCampaign(){
   if(!AUTH_USER&&!MOCK_AUTH){MENU_MSG="Sign in first — joining a campaign needs an account.";render();return;}
   // The Campaigns page has the invite-code form; no browser prompt.
   APP.toCampaigns();
   setTimeout(()=>{const el=document.getElementById("stJoinCode");if(el)el.focus();},0);},
 // Builds the same #/join/<code> URL the router's "join" case parses (see
 // router.js), so a clicked link lands a player directly on the join flow
 // instead of them having to copy/retype the bare invite code. btnEl gets
 // transient "Copied!"/"Copy failed" feedback rather than a global message,
 // since this is a one-off per-click confirmation, not app state worth
 // surviving a re-render.
 copyInviteLink(code,btnEl){
   const url=location.origin+location.pathname+"#/join/"+encodeURIComponent(code);
   const flash=(text)=>{if(!btnEl)return;const orig=btnEl.textContent;btnEl.textContent=text;btnEl.disabled=true;
     setTimeout(()=>{btnEl.textContent=orig;btnEl.disabled=false;},1500);};
   if(navigator.clipboard&&navigator.clipboard.writeText){
     navigator.clipboard.writeText(url).then(()=>flash("Copied!")).catch(()=>flash("Copy failed"));
   }else{
     try{
       const ta=document.createElement("textarea");ta.value=url;ta.style.position="fixed";ta.style.opacity="0";
       document.body.appendChild(ta);ta.select();document.execCommand("copy");document.body.removeChild(ta);
       flash("Copied!");
     }catch(e){flash("Copy failed");}
   }},
 /* account */
 signIn(){
   AUTH_MSG=null;
   const email=($("#authEmail")&&$("#authEmail").value||"").trim();
   const pw=$("#authPw")&&$("#authPw").value||"";
   if(!email||!pw){AUTH_MSG={text:"Enter your email and password."};render();return;}
   sb.auth.signInWithPassword({email,password:pw}).then(({error})=>{
     if(error){AUTH_MSG={text:"Sign-in failed: "+error.message};render();}
   });},
 signUp(){
   AUTH_MSG=null;
   const email=($("#authEmail")&&$("#authEmail").value||"").trim();
   const pw=$("#authPw")&&$("#authPw").value||"";
   if(!email){AUTH_MSG={text:"Enter your email first."};render();return;}
   if(pw.length<8){AUTH_MSG={text:"Password must be at least 8 characters."};render();return;}
   sb.auth.signUp({email,password:pw,options:{emailRedirectTo:window.location.href}}).then(({data,error})=>{
     if(error){AUTH_MSG={text:"Sign-up failed: "+error.message};render();return;}
     // If email confirmation is required, Supabase returns a user but no
     // session yet — nothing to do here but wait; onAuthStateChange fires
     // once they click the confirmation link. If confirmation is off,
     // data.session is already populated and onAuthStateChange fires
     // immediately on its own.
     if(!data.session){AUTH_PENDING="signup";render();}
   });},
 forgotPassword(){
   AUTH_MSG=null;
   const email=($("#authEmail")&&$("#authEmail").value||"").trim();
   if(!email){AUTH_MSG={text:"Enter your email first."};render();return;}
   sb.auth.resetPasswordForEmail(email,{redirectTo:window.location.href}).then(({error})=>{
     AUTH_MSG=error?{text:"Could not send reset email: "+error.message}:{text:"Reset email sent — check your inbox.",level:"okmsg"};
     render();
   });},
 setNewPassword(){
   AUTH_MSG=null;
   const pw=$("#authNewPw")&&$("#authNewPw").value||"";
   if(pw.length<8){AUTH_MSG={text:"Password must be at least 8 characters."};render();return;}
   sb.auth.updateUser({password:pw}).then(({error})=>{
     if(error){AUTH_MSG={text:"Could not set new password: "+error.message};render();return;}
     AUTH_RECOVERY=false;AUTH_MSG={text:"Password updated.",level:"okmsg"};render();
   });},
 setDisplayName(){
   AUTH_MSG=null;
   const el=$("#authName");const name=el&&el.value&&el.value.trim();
   if(!name)return;
   ensureProfile(name).then(render).catch(e=>{AUTH_MSG={text:"Could not save name: "+e.message};render();});},
 retryCloudSave(){
   CLOUD_SEEN_STATE.delete(S);
   flushCloudSaves().then(()=>{if(cloudActive()&&!VIEW_ONLY&&hasUnsavedWork())return saveToLibraryUnified(false);}).catch(()=>{});
 },
 signOut(){
   const uid=AUTH_USER&&AUTH_USER.id;
   // Never erase a recovery draft after a failed final upload.
   flushCloudSaves().then(()=>{
     if(!VIEW_ONLY&&hasUnsavedWork())return saveToLibraryUnified(false);
   }).then(()=>sb.auth.signOut()).then(result=>{
     if(result&&result.error)throw result.error;
     clearLocalCharacterData(uid);
     AUTH_USER=null;AUTH_PROFILE=null;AUTH_PENDING=false;CAMP_CACHE=null;clearAccountMessages();
     CLOUD_SAVE_ERROR="";CLOUD_LAST_SAVED=null;
     S=freshState();APPVIEW="menu";render();
   }).catch(e=>{
     AUTH_MSG={text:"Sign-out paused because saving failed: "+e.message+". Your draft is retained. Retry or export your character first."};
     render();
   });}

};
function dl(name,content,type){const b=new Blob([content],{type});const u=URL.createObjectURL(b);
  const a=document.createElement("a");a.href=u;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(u),2000);}
function buildMD(){
  const c=effectiveChars(),n=S.concept.name||"Unnamed Character";
  const es=allEntries();
  const careerName=S.customCareer.isCustom?S.customCareer.name:S.career||"";
  const yaml=["---","type: character","name: "+n,
   "culture: "+(S.culture||""),"career: "+careerName,
   ...(S.cultMembership.archetype?["cult: "+(S.cultMembership.name||cultArch().name)+" ("+cultRankTitle(cultArch(),S.cultMembership.rank)+")"]:[]),
   "social_class: "+(S.money.socialClass||""),
   "tier: "+S.archetype,
   ...(S.archetype!=="ordinary"&&S.archAdvantages.length?["advantages: "+S.archAdvantages.join(", ")]:[]),
   ...CHARS.map(k=>k.toLowerCase()+": "+(c[k]??"")),
   "action_points: "+(charsReady()?apFinal(c.INT,c.DEX,S.fixedAP):""),
   "damage_modifier: \""+(charsReady()?dmCalc(c.STR,c.SIZ):"")+"\"",
   "initiative: "+(charsReady()?(initBonus(c.INT,c.DEX)-armourPenaltyToInit()):""),
   "luck_points: "+(charsReady()?luckFinal(c.POW):""),
   "magic_points: "+(charsReady()?c.POW:""),
   "healing_rate: "+(charsReady()?healRate(c.CON):""),
   "movement: "+(charsReady()?moveText():"6m"),
   ...(charsReady()?["height_m: "+heightWeight().m.toFixed(2),"weight_kg: "+heightWeight().kg]:[]),
   ...(S.species?["species: "+JSON.stringify(speciesDef()?speciesDef().label:S.species)]:[]),
   "tags:","  - character","---"].join("\n");
  let md=yaml+"\n\n# "+n+"\n\n";
  if(S.concept.homeland)md+="*"+[S.culture,S.career,S.concept.homeland].filter(Boolean).join(" · ")+"*\n\n";
  if(charsReady()){
    md+="## Characteristics\n\n| "+CHARS.join(" | ")+" |\n|"+CHARS.map(()=>"---").join("|")+"|\n| "+CHARS.map(k=>c[k]).join(" | ")+" |\n\n";
    md+="## Hit Locations\n\n| d20 | Location | HP | AP |\n|---|---|---|---|\n"
      +playHitLocationRows().map(([r,loc,hp])=>"| "+r+" | "+loc+" | "+hp+" | "+playLocAP(loc)+" |").join("\n")+"\n\n";
  }
  const grp=(g,t)=>{const list=es.filter(e=>e.grp===g).sort((a,b)=>a.label.localeCompare(b.label));
    if(!list.length)return "";
    return "## "+t+"\n\n| Skill | % |\n|---|---|\n"+list.map(e=>"| "+e.label+" | "+finalPct(e.key)+"% |").join("\n")+"\n\n";};
  md+=grp("Standard","Standard Skills")+grp("Professional","Professional Skills")+grp("Magic","Magic Skills")+grp("Combat Style","Combat Styles");
  const magicKnown=allMagic();
  if(magicKnown.length)md+="## Magic Known\n\n"
    +Array.from({length:devotionalPoolCount()},(_,p)=>devotionalMax(p)?(devotionalPoolCount()>1?devotionalPoolLabel(p):"Devotional Pool")+": "+devotionalCur(p)+" / "+devotionalMax(p)+" MP\n\n":"").join("")
    +"| Magic | Tradition | Cast with | Cost |\n|---|---|---|---|\n"
    +magicKnown.map(m=>{const t=MAGIC_TRAD_MAP[m.tradition];
      const cost=m.tradition==="folk"?"1 MP (0 on a Critical)"
        :m.tradition==="sorcery"?(sorceryCost(m).mp+" MP / "+sorceryCost(m).turns+" turns")
        :m.tradition==="theism"?theismCostLabel(m)
        :m.tradition==="animism"?("POW "+(m.pow||0)+", CHA "+(m.cha||0))
        :((m.cost||0)+(t.pool==="devotional"?" pool":" MP"));
      return "| "+magicLabel(m)+" | "+t.label+" | "+t.castSkill+" | "+cost+" |";}).join("\n")+"\n\n";
  if(S.community){
    const c=S.community;
    const fields=[["Family",c.family],["Parents",c.parents],["Siblings",c.siblings],["Family reputation",c.reputation],["Background resources",c.resources],["Party connection",c.partyTie],["Marriage / children",c.household]];
    const nonempty=fields.filter(([,value])=>String(value||"").trim());
    if(nonempty.length||c.connections.length||familyRollLines(c).length||householdRollLines(c).length){
      md+="## Community\n\n"+nonempty.map(([key,value])=>"**"+key+":** "+String(value).replace(/\n/g," ")).join("\n\n")+"\n\n";
      if(familyRollLines(c).length)md+="### Optional family rolls (Core p.25)\n\n"+familyRollLines(c).map(x=>"- "+x).join("\n")+"\n\n";
      if(householdRollLines(c).length)md+="### Optional household rolls (Core p.23)\n\n"+householdRollLines(c).map(x=>"- "+x).join("\n")+"\n\n";
      if(c.connections.length)md+="### Allies, Contacts, Rivals and Enemies\n\n"+c.connections.map(x=>"- **"+x.type+":** "+x.name+(x.notes?" — "+x.notes.replace(/\n/g," "):"")).join("\n")+"\n\n";
    }
  }
  if(coreBackgroundLines().length)md+="## Optional Core Background Events\n\n"+coreBackgroundLines().map(x=>'- '+x).join('\n')+'\n\n';
  if(S.passions.length)md+="## Passions\n\n| Passion | % |\n|---|---|\n"+S.passions.map(p=>"| "+(p.name||"(unnamed)")+" | "+passionVal(p)+"% |").join("\n")+"\n\n";
  if(S.gearWeapons.length)md+="## Weapons\n\n| Weapon | Damage | Reach | Effects | ENC | AP/HP |\n|---|---|---|---|---|---|\n"
    +S.gearWeapons.map(nm=>{const w=weaponByName(nm);return w?"| "+w.name+" | "+w.dmg+" | "+w.reach+" | "+w.effects+" | "+w.enc+" | "+w.apHp+" |":"";}).filter(Boolean).join("\n")+"\n\n";
  md+="## Armour\n\n| Location | Construction | AP |\n|---|---|---|\n"+ARMOR_LOCATIONS.map(l=>"| "+l+" | "+armorDisplayName(l)+" | "+armorApAt(l)+" |").join("\n")
    +"\n\nArmour Penalty to Initiative: -"+armourPenaltyToInit()+"\n\n";
  if(S.money.dice.length)md+="## Money\n\nStarting: "+moneyTotal()+" sp — remaining: "+moneyRemaining()+" sp\n\n";
  if(S.inventory.length)md+="## Equipment\n\n"+S.inventory.map(it=>"- "+it.name+" ×"+it.qty+" (ENC "+inventoryItemEnc(it)+")").join("\n")+"\n\n";
  if(S.concept.notes)md+="## Notes\n\n"+S.concept.notes+"\n";
  return md;
}
boot();
