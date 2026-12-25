"use strict";
// Build a small, disposable arena profile using the sheet's own calculations.
// The legacy calculators read S, so run them synchronously on a detached copy
// and restore the editor even when normalization or a calculation throws.
function practiceSnapshot(entry){
  const original=S;
  try{
    S=Object.assign(freshState(),JSON.parse(JSON.stringify(entry.state)));
    S.campaignId=entry.campaignId||null;
    normalizeState();
    if(S.species==="creature")throw Error("The Pits uses the human hit-location table, so a creature character can't fight here yet.");
    const chars=effectiveChars();
    if(!CHARS.every(k=>Number.isFinite(chars[k])&&chars[k]>0))throw Error("Finish this character's characteristics before practicing.");
    if(chars.STR+chars.SIZ>130)throw Error("This character's Damage Modifier is outside the arena's current supported range.");
    // Every Core weapon and shield the arena supports (shared table) that the
    // Combat Style trains. Practice is a disposable bout, so the character
    // does not need to carry it; carried ones are listed first.
    const owned=typeof pmCarriedWeapons==="function"?pmCarriedWeapons():(S.gearWeapons||[]);
    const usable=n=>{const w=WEAPON_MAP[n];return !!w&&!practiceUnsupportedReason(w);};
    const styles=stylesList().map(style=>{
      const def=S.styleDefs[style.key]||{weapons:[],traits:[]};
      const trained=[...new Set(Array.isArray(def.weapons)?def.weapons:[])].filter(usable);
      const ordered=[...trained.filter(n=>owned.includes(n)),...trained.filter(n=>!owned.includes(n))];
      const pick=shield=>ordered.filter(n=>(WEAPON_MAP[n].group==="Shield")===shield).map(n=>({name:n,key:practiceWeaponKey(n)}));
      return {key:style.key,name:style.name,percent:finalPct(style.key),traits:def.traits||[],weapons:pick(false),shields:pick(true)};
    });
    const vitals=charVitals(S);
    return {version:1,name:S.concept.name||entry.name||"Unnamed character",player:AUTH_PROFILE?.display_name||S.concept.player||"Player",
      chars,styles,skills:{...Object.fromEntries(["Evade","Brawn","Endurance","Athletics","First Aid","Willpower"].map(n=>[n,finalPct("std:"+n)])),Acrobatics:finalPct(profKey("Acrobatics"))},
      apMax:vitals.baseAP,init:initBonus(chars.INT,chars.DEX),armourInitPenalty:armourPenaltyToInit(),
      hp:Object.fromEntries(vitals.locs.map(l=>[l.loc,l.max])),
      armour:Object.fromEntries(vitals.locs.map(l=>[l.loc,armorApAt(l.loc)])),
      unsupportedGear:owned.filter(n=>!usable(n)),
      species:S.species||"human"};
  }finally{S=original;}
}
let practiceOpening=false;
APP.openCharToPractice=async function(id){
  if(practiceOpening)return;
  practiceOpening=true;
  const owner=AUTH_USER?.id||(MOCK_AUTH?"local":null);
  try{
    if(!owner)throw Error("Sign in to practice with a saved character.");
    const entry=await openCharUnified(id);
    if(!entry||entry.ownerId!==owner||owner!==(AUTH_USER?.id||(MOCK_AUTH?"local":null)))throw Error("That character is not available. Reload the page and try again.");
    const snapshot=practiceSnapshot(entry);
    sessionStorage.setItem("sitota-practice-character-v1",JSON.stringify(snapshot));
    location.assign("experiments/practice-combat.html?forge=1");
  }catch(e){PITS_MSG=e.message||"Could not open The Pits.";render();}
  finally{practiceOpening=false;}
};

// ---- The Pits (owner, 2026-11-07): Practice Combat as its own top-bar tab ----
// Pick one of your characters here, instead of a button on every character card.
let PITS_MSG="";
APP.toPits=function(){APPVIEW="pits";PITS_MSG="";if(AUTH_USER||MOCK_AUTH){LIB_CACHE=null;render();loadLibraryUnified();}else render();window.scrollTo(0,0);};
// AQ-6 (site idea 20261128-180804-93c08182): one setup page. Once your characters load, every one of them goes to the
// arena as a disposable profile, and the arena's setup picks fighter, loadout and challenge together.
const PITS_ROSTER_MAX=40;
function pitsRoster(chars,owner){
  let prev="";try{prev=String(JSON.parse(sessionStorage.getItem("sitota-practice-roster-v1")||"{}").pick||"");}catch(e){}
  const fighters=chars.filter(c=>c&&c.id!=null&&c.owner_id===owner).slice(0,PITS_ROSTER_MAX).map(c=>{
    const id=String(c.id),name=String(c.name||c.state?.concept?.name||"Unnamed Character").slice(0,200);
    try{return {id,name,profile:practiceSnapshot({state:c.state||{},campaignId:c.campaign_id||null,name:c.name})};}
    catch(e){return {id,name,error:String(e.message||"This character can't fight here yet.").slice(0,200)};}
  });
  const pick=(fighters.find(f=>f.id===prev&&f.profile)||fighters.find(f=>f.profile)||fighters[0]||{}).id||"";
  return {version:1,pick,fighters};
}
let pitsLaunching=false;
// The rebuilt Pits (owner, 2026-12-25) open with ?pits=new until the owner has played them (AGENTS.md, "Forwards, not
// backwards", rule 5); the arena that has been there since November stays the default.
const pitsPage=()=>/[?&]pits=new(&|$)/.test(typeof location!=='undefined'&&location.search||'')?"experiments/pit.html":"experiments/practice-combat.html";
function pitsLaunch(chars){
  const owner=AUTH_USER?.id||(MOCK_AUTH?"local":null);
  const roster=pitsRoster(chars,owner);
  if(!roster.fighters.length)return false;
  try{
    const chosen=roster.fighters.find(f=>f.id===roster.pick);
    sessionStorage.setItem("sitota-practice-roster-v1",JSON.stringify(roster));
    if(chosen&&chosen.profile)sessionStorage.setItem("sitota-practice-character-v1",JSON.stringify(chosen.profile));
    else sessionStorage.removeItem?.("sitota-practice-character-v1");
  }catch(e){PITS_MSG="Could not open The Pits: "+(e.message||"storage is unavailable")+".";return false;}
  // replace(), not assign(): Back from the arena returns to the page before The Pits instead of bouncing here again.
  if(!pitsLaunching){pitsLaunching=true;location.replace(pitsPage()+"?forge=1");}
  return true;
}
function renderPitsView(){
  document.body.classList.remove("play-mode","sheet-mode");document.body.classList.add("menu-mode");
  document.title="The Pits — Sit’ota";
  const signedIn=!!(AUTH_USER||MOCK_AUTH),chars=Array.isArray(LIB_CACHE)?LIB_CACHE:null;
  let h='<div class="menuwrap pits-page st-page">'+stPageHead({eyebrow:'Training arena',title:'The Pits',h1Class:'pits-title',
    sub:'Fight your character against escalating opponents to learn Mythras combat before the campaign.'});
  const fightFree='<p class="st-pits-free"><a class="st-btn" href="'+pitsPage()+'">Fight without a character</a><span>A ready-made fighter, no character needed.</span></p>';
  if(signedIn&&chars&&chars.length&&!PITS_MSG&&pitsLaunch(chars)){$("#main").innerHTML=h+'<p class="note" role="status">Opening the arena&hellip;</p></div>';return;}
  if(PITS_MSG)h+='<p class="warn" role="alert">'+esc(PITS_MSG)+'</p>';
  h+=pitsRecordHTML();
  if(!signedIn){$("#main").innerHTML=h+stGateHTML('pits')+fightFree+'</div>';return;}
  if(chars===null){$("#main").innerHTML=h+'<p class="note" role="status">Loading your characters&hellip;</p>'+fightFree+'</div>';return;}
  if(!chars.length){$("#main").innerHTML=h+'<div class="st-empty">You have no saved characters yet. <button type="button" class="st-btn st-btn-sm" onclick="APP.fromMenuNew()">Create a character</button></div>'+fightFree+'</div>';return;}
  $("#main").innerHTML=h+fightFree+'</div>';
}
// Record strip from the arena's local leaderboard (only when runs exist).
function pitsRecordHTML(){
  let rows=[];try{rows=JSON.parse(localStorage.getItem('sitota-practice-score-v1')||'[]');}catch(e){}
  rows=(Array.isArray(rows)?rows:[]).filter(r=>r&&r.wins>0);if(!rows.length)return '';
  const best=m=>Math.max(0,...rows.filter(r=>r.mode===m).map(r=>r.wins));
  const cell=(k,v)=>'<div><span>'+k+'</span><b>'+v+'</b></div>';
  return '<div class="st-record" aria-label="Your arena record on this device">'+cell('Best run',best('normal')||'—')+cell('Best hardcore run',best('hardcore')||'—')+cell('Fighters on the board',new Set(rows.map(r=>r.charname)).size)+'</div>';
}
