"use strict";
/* ================= RENDER: FRAME ================= */
// Replacing #main blurs a focused field, and its onchange can call render()
// while the first render is still writing the page (live batch 2026-11-09:
// the GM tracker's creature form). Such a nested call waits and runs once,
// right after.
let RENDER_BUSY=false,RENDER_AGAIN=false,RENDER_DEFERRED=false,POINTER_DOWN=null;
// A typed field commits on blur, while focus is moving to the next field.
// Rebuilding the page then replaces that next field, and whatever the player
// types into it was lost (live batch 2026-11-10: culture points typed box by
// box stuck at 50/100; with Tab, 10/100). So after such a render, focus goes
// back to the matching field in the new page:
// - with the mouse, the render waits until the click is over (a render
//   between press and click lost the click), then focus moves to the new
//   copy of the field that was pressed;
// - with Tab or a script moving focus, the render waits until focus has
//   landed, then moves it to the new copy of that field.
function afterPointer(pd){
  if(!pd||!pd.pending)return;
  pd.pending=false;renderNow();refocus(pd.sig,false);
}
if(typeof document!=="undefined"&&typeof document.addEventListener==="function"){
  document.addEventListener("mousedown",e=>{
    let t=e.target&&e.target.closest?e.target.closest("input,textarea,select,button,a,label,[tabindex]"):null;
    if(t&&t.tagName==="LABEL")t=t.control||null;
    const pd=POINTER_DOWN={sig:focusSig(t),pending:false};
    setTimeout(()=>{if(POINTER_DOWN===pd)POINTER_DOWN=null;afterPointer(pd);},2000);},true);
  // The click follows mouseup in the same task, so this runs after it.
  document.addEventListener("mouseup",()=>{const pd=POINTER_DOWN;POINTER_DOWN=null;
    if(pd&&pd.pending)setTimeout(()=>afterPointer(pd),0);},true);
}
function typedChange(){
  const ev=typeof window!=="undefined"?window.event:null,t=ev&&ev.target;
  if(!ev||ev.type!=="change"||!t||!t.tagName)return false;
  return t.tagName==="TEXTAREA"||(t.tagName==="INPUT"&&!/^(checkbox|radio|file|range|color|button|submit|reset)$/i.test(t.type||""));
}
const FOCUS_SIG_ATTRS=["id","data-fk","name","onchange","oninput","onclick","aria-label","placeholder"];
function focusSig(el){
  if(!el||!el.tagName||el===document.body||el===document.documentElement)return null;
  const sig=FOCUS_SIG_ATTRS.map(k=>el.getAttribute(k)||"").join("\u0001");
  if(!sig.replace(/\u0001/g,""))return null;
  const same=n=>FOCUS_SIG_ATTRS.map(k=>n.getAttribute(k)||"").join("\u0001")===sig;
  const index=[...document.querySelectorAll(el.tagName)].filter(same).indexOf(el);
  let sel=null;try{if(typeof el.selectionStart==="number")sel=[el.selectionStart,el.selectionEnd];}catch(e){}
  return {tag:el.tagName,same,index:Math.max(0,index),sel};
}
// Focus the new copy of a field, unless focus already sits somewhere live.
function refocus(sig,keepSel){
  const a=document.activeElement;
  if(!sig||a&&a!==document.body&&a!==document.documentElement&&(!document.contains||document.contains(a)))return;
  const n=[...document.querySelectorAll(sig.tag)].filter(sig.same)[sig.index];
  if(!n||typeof n.focus!=="function")return;
  n.focus();
  try{
    if(keepSel&&sig.sel)n.setSelectionRange(sig.sel[0],sig.sel[1]);
    else if(n.tagName==="INPUT"&&n.type==="number")n.select();
    else if(typeof n.value==="string"&&typeof n.setSelectionRange==="function")n.setSelectionRange(n.value.length,n.value.length);
  }catch(e){}
}
function render(){
  if(typedChange()){
    if(POINTER_DOWN){POINTER_DOWN.pending=true;return;}
    if(!RENDER_DEFERRED){RENDER_DEFERRED=true;
      setTimeout(()=>{RENDER_DEFERRED=false;const sig=focusSig(document.activeElement);renderNow();refocus(sig,true);},0);}
    return;
  }
  renderNow();
}
function renderNow(){
  if(RENDER_BUSY){RENDER_AGAIN=true;return;}
  RENDER_BUSY=true;
  try{renderFrame();}finally{RENDER_BUSY=false;}
  if(RENDER_AGAIN){RENDER_AGAIN=false;renderNow();}
}
function renderFrame(){
  renderInner();
  if(typeof updateSiteHeader==="function")updateSiteHeader();
  // Keep the URL in sync with whatever was just drawn -- see router.js. Runs
  // after renderInner(), not before: several branches below call
  // saveAutosave() as their last step, and in local/signed-out mode that's
  // what actually assigns S._libId (see saveCurrentToLibraryLocal in
  // cloud.js) the first time a brand-new character is touched. Syncing
  // before that would still be reading the old, not-yet-identified state.
  syncRouteFromState();
  updateSaveStatus();
  if(typeof psiDreamSync==="function")psiDreamSync();
}
function renderInner(){
  // Characters, Campaign and The Pits render their own sign-in gate.
  if(!AUTH_USER&&!MOCK_AUTH&&!["menu","account","wiki","world","library","campaigns","pits"].includes(APPVIEW)){
    APPVIEW="account";
    AUTH_MSG={text:"Sign in to create and manage your characters and campaigns."};
  }
  // The Difficulty Grade popover lives outside #main (see toggleGradePop),
  // so it isn't wiped by the innerHTML rebuild below — close it explicitly
  // on every render so it can never go stale against whatever just changed
  // (e.g. a dropdown onchange that fires without a bubbling document click).
  if($("#gradePop"))APP._closeGradePop();
  if(APPVIEW!=="play"&&typeof pmDiceHide==="function")pmDiceHide();
  // Only Play Mode fits the window (see play-clean.css); every other view scrolls.
  document.body.classList.remove("pm-fit");
  // The atlas fills the window too; renderWorldView sets it again.
  document.body.classList.remove("atlas-mode");
  // Party Board runs a realtime subscription + a couple of timers for as
  // long as it's on screen — tear all of that down the instant navigation
  // moves anywhere else, so a stale subscription never keeps polling/pushing
  // renders after the user has left the page.
  if(APPVIEW!=="board")boardUnsubscribe();
  // AQ-13: the messages connection lives only while the campaign page is open.
  if(APPVIEW!=="campaign"&&typeof msgDetach==="function")msgDetach();
  if(APPVIEW==="menu"){renderMenuView();return;}
  if(APPVIEW==="world"){renderWorldView();return;}
  if(APPVIEW==="library"){renderLibraryView();return;}
  if(APPVIEW==="account"){renderAccountView();return;}
  if(APPVIEW==="campaigns"){renderCampaignsView();return;}
  if(APPVIEW==="pits"){renderPitsView();return;}
  if(APPVIEW==="campaign-setup"){renderCampaignSetupView();return;}
  if(APPVIEW==="campaign"){renderCampaignView();return;}
  if(APPVIEW==="board"){renderBoardView();return;}
  if(APPVIEW==="play"){renderPlayView();saveAutosave();return;}
  if(APPVIEW==="sheet"){renderSheetView();return;}
  if(APPVIEW==="wiki"){renderWikiView();return;}
  document.body.classList.remove("menu-mode","play-mode","sheet-mode");
  renderRail();renderMain();renderLedger();renderFoot();saveAutosave();
  document.title=(S.concept.name?S.concept.name+" — ":"")+"Mythras Character Forge";}
function renderRail(){
  $("#rail").innerHTML='<button class="railstep menuback" onclick="APP.toMenu()"><span class="n">&#9776;</span><span class="lbl">Main Menu</span></button>'
   +currentSteps().map((s,i)=>{
    const cls=["railstep"];if(i===S.step)cls.push("active");
    if(i<S.step&&stepPassed(i))cls.push("done");
    return '<button class="'+cls.join(" ")+'"'+(i===S.step?' aria-current="step"':'')+' aria-label="Step '+(i+1)+' of '+currentSteps().length+': '+s+'" onclick="APP.go('+i+')"><span class="n">'+(i+1)+'</span><span class="lbl">'+s+'</span></button>';
  }).join("");
  // Phones show the steps as a sideways strip: keep the current one in view.
  const rail=$("#rail"),on=rail.querySelector&&rail.querySelector(".railstep.active");
  if(on&&rail.scrollWidth>rail.clientWidth)rail.scrollLeft=on.offsetLeft-rail.offsetLeft-(rail.clientWidth-on.offsetWidth)/2;
}
function renderLedger(){
  let h='<h3>Characteristics</h3><div class="ledchars">'+CHARS.map(c=>'<div class="lc"><b>'+(effectiveChars()[c]??"&mdash;")+'</b><span>'+c+'</span></div>').join("")+'</div>';
  if(charsReady()){
    const c=effectiveChars();
    h+='<h3>Attributes</h3>'
      +led("Action Points",apFinal(c.INT,c.DEX,S.fixedAP))
      +led("Damage Mod",dmCalc(c.STR,c.SIZ))
      +led("Initiative",initBonus(c.INT,c.DEX))
      +led("Luck Points",luckFinal(c.POW))
      +led("Magic Points",c.POW)
      +led("Healing Rate",healRate(c.CON))
      +led("Exp. Modifier",(xpMod(c.CHA)>=0?"+":"")+xpMod(c.CHA))
      +led("Movement",moveText()+(moveRate().m!==moveBase()?' <span class="note">(base '+moveBase()+'m)</span>':""))
      +led("Height / Weight",heightWeightText());
    h+='<h3>Hit Points</h3><table class="ledhp">'+(speciesDef()&&speciesDef().creature?playStateHPMax(S):hpLocsFinal(c.CON,c.SIZ)).map(([l,v])=>'<tr><td>'+l+'</td><td>'+v+'</td></tr>').join("")+'</table>';
  }
  const stepName=currentSteps()[S.step];
  const poolByName={"Culture":["culture",100,"Cultural"],"Career":["career",100,"Career"],
    "Bonus Skills":["bonus",bonusPool(),"Bonus"],"Quick Skills":["quick",100,"Quick"]};
  const p=poolByName[stepName];
  if(p){const sp=aSum(p[0]);h+='<h3>'+p[2]+' points</h3>'+led("Spent",sp+" / "+p[1])+led("Remaining",p[1]-sp);}
  if(S.money.dice.length){h+='<h3>Silver</h3>'+led("Starting",moneyTotal()+" sp")+led("Remaining",moneyRemaining()+" sp");}
  if(stepName==="Money & Gear"){h+='<h3>Gear</h3>'+led("Total ENC",gearEncTotal())+led("Unencumbered limit",encLimit()??"—");}
  $("#ledger").innerHTML=h;
}
const led=(k,v)=>'<div class="ledrow"><span>'+k+'</span><b>'+v+'</b></div>';
function renderFoot(){
  const v=validate(S.step);
  const steps=currentSteps();
  const last=S.step===steps.length-1;
  const overridable=["Characteristics","Attributes","Culture","Career","Bonus Skills","Quick Skills"].includes(steps[S.step]);
  const foot=$("#foot");
  foot.innerHTML=
   '<button class="nav" onclick="APP.go('+(S.step-1)+')" '+(S.step===0?"disabled":"")+'>&#8592; Back</button>'
  +'<span class="vmsg '+(v.ok?"okmsg":"warn")+'">'+esc(v.msg||(v.ok&&!last?(steps[S.step]==="Concept"&&!String(S.concept.name||"").trim()?"No name yet. You can add one later.":"Step complete."):""))+'</span>'
  +(overridable&&!v.ok?'<label><input type="checkbox" '+(S.overrides[S.step]?"checked":"")+' onchange="APP.override('+S.step+',this.checked)"> GM override &mdash; proceed anyway</label>':"")
  +(last?'':'<button class="nav primary" onclick="APP.go('+(S.step+1)+')" '+(stepPassed(S.step)?"":"disabled")+'>Next &#8594;</button>');
  // Footer height varies with wrapping (long validation messages, GM override
  // checkbox, narrow screens). Measure it and feed #main's bottom clearance
  // from actual layout instead of a guessed constant, so content is never
  // hidden behind the fixed footer.
  requestAnimationFrame(()=>{
    document.documentElement.style.setProperty("--foot-h",foot.offsetHeight+"px");
  });
}

/* ================= RENDER: STEPS ================= */
// Inline replacement for the Builder's former alert() calls that don't fit
// any one step (the Concept step's campaign-assignment select, the Sheet
// step's "Save to Library" button, the Age step's "Apply" life-event
// button) -- rendered once here so it shows up regardless of which step
// triggered it, cleared on the next successful render of whichever action
// set it.
let BUILDER_MSG=null;
function renderMain(){
  const f=stepFns()[S.step];
  $("#main").innerHTML=(BUILDER_MSG?'<p class="warn" style="margin-bottom:10px">'+esc(BUILDER_MSG)+'</p>':'')+f();
}
function head(t,l){return '<h2 class="stephead">'+t+'</h2><p class="steplede">'+l+'</p>';}
function fld(label,inner){return '<div class="field"><label>'+label+'</label>'+inner+'</div>';}
function tIn(obj,f,val,ph){return '<input type="text" value="'+esc(val)+'" placeholder="'+esc(ph||"")+'" onchange="APP.set(\''+obj+'\',\''+f+'\',this.value)">';}

function modeCard(){
  return '<div class="card"><h3>Creation method</h3><div class="modeseg">'
   +'<button class="'+(S.creationMode==="full"?"on":"")+'" onclick="APP.setMode(\'full\')">Full Creation</button>'
   +'<button class="'+(S.creationMode==="quick"?"on":"")+'" onclick="APP.setMode(\'quick\')">Quick Character</button>'
   +'</div><p class="note">'+(S.creationMode==="full"
     ?"Culture (100 pts) + Career (100 pts) + Bonus (150 pts) &mdash; full customisation."
     :"The Workbook&rsquo;s fast alternative: skip Culture and Career, pick three Professional Skills and an optional Combat Style, then spend a flat 100 points (5&ndash;15 per skill). Characteristics are generated the normal way either way.")
   +'</p></div>';
}
function archetypeCard(){
  const tiers=[["ordinary","Ordinary"],["pulp","Pulp Hero"],["paragon","Paragon"]];
  let h='<div class="card"><h3>Character tier</h3><div class="modeseg">'
   +tiers.map(([k,l])=>'<button class="'+(S.archetype===k?"on":"")+'" onclick="APP.archetype(\''+k+'\')">'+l+'</button>').join("")+'</div>';
  if(S.archetype==="ordinary"){
    h+='<p class="note">Standard Mythras characters &mdash; the default for most campaigns.</p>';
  }else{
    const t=ARCHETYPES[S.archetype];
    h+='<div class="rulequote">'+t.quote+'</div>'
     +'<p class="note">Characteristics: '+t.charNote+'. Bonus Skill Points: +'+t.bonusExtra+' (cap '+t.bonusCap+'% per skill, set on the Bonus Skills step). Advantages: choose '+t.advantages+' (set on the Attributes step). Healing Rate is doubled for Minor or Serious Wounds &mdash; Major Wounds heal at the standard rate.</p>';
  }
  return h+'</div>';
}
// Species picker. Non-human characters were previously impossible — there was
// no path at all, and Movement was the literal string "6m". Picking a species
// swaps in its characteristic dice (which drives the roller, the Points Build
// bounds and the pool), its Movement Rate, and its racial traits.
function speciesCard(){
  const cur=S.species||"human";
  let h='<div class="card"><h3>Species</h3>'
   +'<p class="note">Core-first mode: only the Core human template is available for new characters. Non-Core species templates are preserved for existing saves but are not offered as standard options.</p>'
   +'<div class="pickgrid pickgrid-sm">'+SPECIES.filter(sp=>sp.key==="human"||sp.key===cur).map(sp=>
     '<button class="pick '+(cur===sp.key?"on":"")+'" onclick="APP.pickSpecies(\''+sp.key+'\')">'
     +'<span class="pn">'+esc(sp.label)+'</span>'
     +'<div class="pd">'+esc(sp.blurb)+'</div>'
     +'<div class="pmeta">Move '+sp.move+'m &middot; '+esc(sp.lifespan)+'</div></button>').join("")
   +(cur==="creature"&&speciesDef()?'<button class="pick on" type="button" aria-pressed="true"><span class="pn">'+esc(speciesDef().label)+'</span><div class="pd">GM-approved creature'+(S.creaturePc.approvedOn?' (approved '+esc(S.creaturePc.approvedOn)+')':'')+'</div><div class="pmeta">Move '+speciesDef().move+'m</div></button>':'')
   +'</div>';
  const sp=speciesDef()||SPECIES_MAP.human;
  h+='<table class="rt speciestbl"><tr><th>&nbsp;</th>'+CHARS.map(c=>'<th class="num">'+c+'</th>').join("")+'</tr>'
   +'<tr><td>Dice</td>'+CHARS.map(c=>'<td class="num">'+esc(sp.dice[c])+'</td>').join("")+'</tr>'
   +'<tr><td>Range</td>'+CHARS.map(c=>'<td class="num">'+sp.bounds[c][0]+'&ndash;'+sp.bounds[c][1]+'</td>').join("")+'</tr>'
   +'<tr><td>Average</td>'+CHARS.map(c=>'<td class="num">'+sp.avg[c]+'</td>').join("")+'</tr></table>';
  h+='<p class="note">Points Build pool for a '+esc(sp.label)+(S.archetype!=="ordinary"?" "+ARCHETYPES[S.archetype].label:"")+': <b>'+pbPool()+'</b> points.'
   +(sp.key==="human"
     ?' (Core rulebook&rsquo;s flat pool.)'
     :sp.creature
     ?' (Its average characteristics added up and rounded up; spend every point, each within its dice range, Core pp.8, 219'+(S.archetype!=="ordinary"?", + this tier&rsquo;s increment":"")+'. INT can&rsquo;t go below '+CREATURE_PC_MIN_INT+', p.218.)'
     :' (Racial averages '+sp.avgTotal+' + 6, per the species rules'+(S.archetype!=="ordinary"?", + this tier&rsquo;s increment":"")+'.)')+'</p>';
  if(sp.creature)h+=creatureAnatomyTableHTML(sp.locations)
   +'<p class="note">Culture and career are chosen as normal (Core p.218). Play Mode tracks this body&rsquo;s own locations with the entry HP above. The Pits uses the human hit-location table, so a creature character can&rsquo;t fight there yet.</p>';
  if(sp.traits.length&&sp.creature){
    h+='<div class="field"><label>Creature traits and abilities</label>'
     +sp.traits.map(([n,d])=>'<p class="note"><b>'+esc(n)+'</b> &mdash; '+esc(d)+'</p>').join("")+'</div>';
  }else if(sp.traits.length){
    h+='<div class="field"><label>Racial traits</label>'
     +sp.traits.map(([n,d])=>'<p class="note"><b>'+esc(n)+'</b> &mdash; '+esc(d)+'</p>').join("")
     +'<p class="note"><i>These are situational Grade shifts and narrative rules, so &mdash; exactly as with the Pulp/Paragon Grade-easier Advantages &mdash; they are recorded on your sheet rather than folded into a percentage. Characteristic dice and Movement Rate are applied automatically.</i></p></div>';
  }
  h+=creaturePcPickerHTML();
  h+='<p class="note rulesrc">Default human characteristics and Movement: Mythras Core pp. 7&ndash;10. Existing non-human saves are legacy, non-Core content and require GM review.</p>';
  return h+'</div>';
}
// CRTR-B18 (Core pp.218–219): a sapient creature with INT 8+ that the GM
// approved. The GM tracker's "Copy stat block for the player" gives the text.
function creaturePcPickerHTML(){
  const open=CREATURE_PC_DRAFT||CREATURE_PC_MSG.length;
  return '<details class="lifeev"'+(open?' open':'')+'><summary>Play a creature your GM approved (Core pp.218&ndash;219)</summary>'
   +'<p class="note">Any creature with INT '+CREATURE_PC_MIN_INT+' or more can be a character if the GM allows it. Paste its stat block (your GM can copy it from the Combat Tracker), with dice for all seven characteristics, its Move and its hit locations. An instinctive (INS) creature can&rsquo;t be a character.</p>'
   +'<textarea id="creaturePcText" rows="7" style="width:100%;box-sizing:border-box" aria-label="Creature stat block" placeholder="Name: ...\nSTR 2d6+6 13\n...\nINT 2d6+6 13\nCHA 3d6 11\nMove 6\n1-3 Right Leg 1/5\n..." onchange="APP.creaturePcDraft(this.value)">'+esc(CREATURE_PC_DRAFT)+'</textarea>'
   +'<p><label><input type="checkbox" id="creaturePcApproved" '+(CREATURE_PC_APPROVED?"checked":"")+' onchange="APP.creaturePcApproved(this.checked)"> My GM approved this creature as my character</label></p>'
   +(CREATURE_PC_MSG.length?'<ul class="warn" role="alert" style="padding-left:18px">'+CREATURE_PC_MSG.map(m=>'<li>'+esc(m)+'</li>').join("")+'</ul>':'')
   +'<button class="chip actionchip" type="button" onclick="APP.useCreaturePc()">Use this creature</button></details>';
}
// A creature character's own hit-location table (d20, natural armour, HP
// from its entry). Shared by the Concept step and the character sheet.
function creatureAnatomyTableHTML(locs){
  if(!Array.isArray(locs)||!locs.length)return "";
  return '<table class="rt"><tr><th>d20</th><th>Location</th><th class="num">Natural armour</th><th class="num">HP (entry)</th></tr>'
   +locs.map(l=>'<tr><td>'+(l.lo===l.hi?l.lo:l.lo+'&ndash;'+l.hi)+'</td><td>'+esc(l.name)+'</td><td class="num">'+(l.natural||0)+'</td><td class="num">'+l.hp+'</td></tr>').join("")
   +'</table><p class="note">HP are the entry&rsquo;s figures; the GM confirms them for this character&rsquo;s CON and SIZ (Core p.219).</p>';
}
// Age band (Experience Table). Age used to be a free-text box with no
// mechanical effect at all; the band now sets the Bonus Skill Points pool and
// the per-skill cap on the Bonus Skills step.
function ageCard(){
  const cur=ageBand();
  const sp=speciesDef();
  const tierExtra=ARCHETYPES[S.archetype].bonusExtra||0;
  let h='<div class="card"><h3>Age</h3>'
   +'<p class="note">Age is not flavour in Mythras: it sets how many Bonus Skill Points the character has lived long enough to accumulate, and how much of that may go into any single skill.</p>'
   +'<table class="rt agetbl"><tr><th>Category</th><th>Age</th><th class="num">Bonus Skill Points</th><th class="num">Max per skill</th><th></th></tr>'
   +AGE_CATEGORIES.map(a=>'<tr class="'+(cur.key===a.key?"agesel":"")+'">'
     +'<td><b>'+esc(a.label)+'</b><div class="note">'+esc(a.blurb)+'</div></td>'
     +'<td class="num">'+esc(a.dice)+'</td><td class="num">'+a.bonus+(tierExtra?' <span class="note">+'+tierExtra+'</span>':"")+'</td>'
     +'<td class="num">+'+a.cap+'</td>'
     +'<td><button class="chip '+(cur.key===a.key?"on":"")+'" onclick="APP.pickAge(\''+a.key+'\')">'+(cur.key===a.key?"selected":"choose")+'</button></td></tr>').join("")
   +'</table>';
  h+='<div class="grid2" style="margin-top:10px">'
   +fld("Exact age (years)",'<div style="display:flex;gap:6px"><input type="number" min="0" value="'+esc(S.age.years==null?"":S.age.years)+'" placeholder="'+esc(cur.dice)+'" onchange="APP.ageYears(this.value)">'
     +'<button class="chip actionchip" onclick="APP.rollAge()">roll '+esc(cur.dice)+'</button></div>')
   +fld("Resulting Bonus Skill Points",'<div class="agetotal">'+bonusPool()+' points &middot; max '+bonusCap()+' per skill</div>')
   +'</div>';
  const ageIssue=ageRangeIssue();
  if(ageIssue){
    h+='<p class="'+(ageRangeApproved()?'note':'warn')+'" role="status">'+esc(ageIssue)+(ageRangeApproved()?' GM exception recorded for this age and category.':'')+'</p>';
    if(Number.isInteger(S.age.years)&&S.age.years>=0&&!ageRangeApproved())h+='<button class="chip" onclick="APP.approveAgeRange()">Record GM exception for this age</button>';
  }
  if(sp)h+='<p class="note">A '+esc(sp.label)+' lives '+esc(sp.lifespan)+', so these bands describe a very different span of life than they do for a human &mdash; the categories are about accumulated experience, not calendar years. Adjust the exact age to suit.</p>';
  h+='<p class="note rulesrc">Age and Bonus Skill Points: Mythras Core p.34. Senior and Old starting characters are subject to ageing; the human ageing bands begin at 40 (Core pp.70–71).</p>';
  h+=ageingReviewBlock();
  h+=coreBackgroundEventsBlock();
  h+=lifeEventsBlock();
  return h+'</div>';
}
let AGE_RECORD_MSG="";
function ageingReviewBlock(){
  const info=humanAgeingInfo(),old=S.age.category==="senior"||S.age.category==="old";
  if(!info&&!old)return "";
  const human=!S.species||S.species==="human",review=S.age.ageingReview;
  const current=review&&review.key===ageingReviewKey()?review:null;
  let h='<div class="lifeev"><h4>Ageing review <span class="rulesrc">Core pp.34, 70–71</span></h4>';
  if(!human)h+='<p class="note">Human age bands may not apply to this species. Confirm the bands and effects with your GM.</p>';
  else if(info)h+='<p class="note">At age '+info.age+', the current human ageing band is '+esc(info.label)+'; its Endurance and Willpower tests are '+esc(info.grade)+'. Discuss any earlier bands with your GM.</p>';
  else h+='<p class="note">Enter the exact age to identify the human ageing band.</p>';
  h+='<p class="note">Each new ageing band calls for Endurance and Willpower tests. Record the results below; no effects are applied automatically. Prior GM reviews may already include ageing effects, so check them before recording a band.</p>';
  const events=Array.isArray(S.age.ageingEvents)?S.age.ageingEvents:[];
  if(events.length)h+='<p class="note">Recorded ageing bands: '+events.map(e=>esc(e.band)+(e.effects?.length?' ('+e.effects.map(x=>esc(x.key)+' −'+x.loss).join(', ')+')':' (no loss)')).join('; ')+'.</p>';
  if(events.length)h+='<button class="chip" type="button" onclick="APP.undoAgeing()">Remove last ageing record</button>';
  if(events.some(e=>e.terminal))h+='<p class="warn" role="alert">An ageing effect reduced a characteristic to zero; Core p.71 describes death from terminal frailty. Discuss the recorded result with the GM.</p>';
  if(human&&info){
    const bands=[[40,"Early Middle Age","Easy"],[50,"Middle Age","Standard"],[60,"Late Middle Age","Hard"],[70,"Old Age","Formidable"],[80,"Advanced Old Age","Herculean"],[90,"Dotage","Hopeless"]];
    const available=bands.filter(b=>b[0]<=info.age&&!events.some(e=>e.band===b[1]));
    if(available.length){
      const outcomes='<option value="">Choose outcome</option><option value="success">Success or critical</option><option value="failure">Failure or fumble</option>';
      h+='<details class="lifeev"'+(AGE_RECORD_MSG?' open':'')+'><summary>Record an ageing band</summary><p class="note">Use the listed difficulty for both checks. For each failed check, enter the 1d6 table roll and 1d3 loss rolled at the table. The app updates current values and related skills; creation values stay intact.</p>'
       +'<label>Age band <select id="ageRecordBand">'+available.map(b=>'<option value="'+b[0]+'">'+b[1]+' — '+b[2]+'</option>').join("")+'</select></label><br>'
       +'<label>Endurance <select id="ageEndOutcome">'+outcomes+'</select></label> <label>1d6 <input id="ageEndTable" type="number" min="1" max="6" style="width:4em"></label> <label>1d3 <input id="ageEndLoss" type="number" min="1" max="3" style="width:4em"></label><br>'
       +'<label>Willpower <select id="ageWillOutcome">'+outcomes+'</select></label> <label>1d6 <input id="ageWillTable" type="number" min="1" max="6" style="width:4em"></label> <label>1d3 <input id="ageWillLoss" type="number" min="1" max="3" style="width:4em"></label><br>'
       +'<label><input id="ageRecordConfirm" type="checkbox"> GM confirms these results were not applied before</label> '
       +'<button class="chip" type="button" onclick="APP.recordAgeing(document.getElementById(\'ageRecordBand\').value,document.getElementById(\'ageEndOutcome\').value,document.getElementById(\'ageEndTable\').value,document.getElementById(\'ageEndLoss\').value,document.getElementById(\'ageWillOutcome\').value,document.getElementById(\'ageWillTable\').value,document.getElementById(\'ageWillLoss\').value,document.getElementById(\'ageRecordConfirm\').checked)">Record results</button></details>';
    }
  }
  if(AGE_RECORD_MSG)h+='<p role="status" class="note">'+esc(AGE_RECORD_MSG)+'</p>';

  if(current)h+='<p class="note">Recorded: <b>'+esc(current.status==="resolved"?"Reviewed with GM":"GM override")+'</b>'+(current.note?' — '+esc(current.note):'')+'</p>';
  else h+='<p class="warn">Ageing has not been reviewed for this age and species.</p>';
  h+='<label>GM / ageing notes <input type="text" maxlength="300" id="ageingReviewNote" value="'+esc(current?.note||"")+'"></label> '
   +'<button class="chip" onclick="APP.ageingReview(\'resolved\',document.getElementById(\'ageingReviewNote\').value)">Record GM review</button> '
   +'<button class="chip" onclick="APP.ageingReview(\'override\',document.getElementById(\'ageingReviewNote\').value)">Record GM override</button>';
  return h+'</div>';
}
// Core p.18 background-events table is copyrighted; the wizard generates
// accurate rolls and saves player-entered results without copying its text.
function coreBackgroundEventsBlock(){
  const count=coreBackgroundRollCount(),events=S.age.coreEvents||[];
  let h='<div class="lifeev"><h4>Background Events <span class="rulesrc">Mythras Core</span></h4>'
   +'<p class="note">Background Events are optional (Core p.17). If using them, your age category gives <b>'+count+'</b> official Background Event roll'+(count===1?'':'s')+' (pp.18–20,34). Roll d100 here, consult your copy of Core, and record a short summary. You may choose an event, reroll a duplicate or unsuitable result, or agree conflicting results with your GM. Effects are resolved manually. The separate generator below is house content.</p>';
  if(S.age.coreEventsSkipped)h+='<p class="note">Optional Background Events skipped. Saved rolls and notes are retained for reference; rolling again resumes this option.</p>';
  else if(count>0)h+='<button class="chip" onclick="APP.skipCoreBackgroundEvents()">Skip optional background events</button> ';
  if(events.length!==count){
    h+='<p class="note" role="status">'+(events.length?'Your age category changed; the saved rolls no longer match its required number. Re-roll when ready.':'No official rolls recorded yet.')+'</p>';
  }
  if(count>0)h+='<button class="chip actionchip" onclick="APP.rollCoreBackgroundEvents()">'+(events.length?'reroll official events':'roll '+count+' official event'+(count===1?'':'s'))+'</button>';
  if(events.length)h+=' <button class="chip" onclick="APP.clearCoreBackgroundEvents()">clear</button>';
  if(count===0&&!events.length)h+='<p class="note">Young characters receive no Background Event rolls.</p>';
  for(let i=0;i<events.length;i++){
    const ev=events[i];h+='<div class="lifeevrow"><div class="t">Roll '+(i+1)+': <b>'+Number(ev.roll)+'</b> (d100)</div>'
      +'<div class="fx"><label for="coreevent'+i+'">Result from Core table:</label> '
      +'<input id="coreevent'+i+'" type="text" maxlength="500" placeholder="Your short event summary" value="'+esc(ev.summary||'')+'" onchange="APP.editCoreBackgroundEvent('+i+',this.value)"></div></div>';
  }
  return h+'</div>';
}
// Life Events. Openly labelled house content — see the LIFE_EVENTS comment in
// data.js for why this isn't presented as a book table.
function lifeEventsBlock(){
  let h='<div class="lifeev"><h4>Life events <span class="housetag">house content</span></h4>'
   +'<p class="note">The Core Rulebook includes Background Events on page 18, with age-dependent roll counts on page 34. This custom generator is NOT that official table. So this is a backstory prompt generator, not a rules table. Every event that carries a mechanical consequence applies it through something the app already models properly: a Passion at its correct starting value, an inventory item, or a change to starting silver.</p>'
   +'<p><button class="chip actionchip" onclick="APP.rollLifeEvents()">'+(S.age.events.length?"reroll events":"roll life events")+'</button>'
   +(S.age.events.length?' <button class="chip" onclick="APP.clearLifeEvents()">clear</button>':"")+'</p>';
  if(!S.age.events.length)return h+'</div>';
  h+=S.age.events.map((ev,i)=>{
    const f=ev.effect;
    let fx="";
    if(f&&f.type==="passion")fx="Adds the Passion &ldquo;"+esc(f.name)+"&rdquo;";
    else if(f&&f.type==="item")fx="Adds &ldquo;"+esc(f.name)+"&rdquo; (ENC "+(f.enc||0)+") to your inventory";
    else if(f&&f.type==="silver")fx=(f.pct>0?"+":"")+f.pct+"% to your starting silver";
    else fx="Background colour only &mdash; no mechanical effect";
    return '<div class="lifeevrow"><div class="t">'+esc(ev.t)+'</div>'
     +'<div class="fx">'+fx+'</div>'
     +'<div class="a">'+(f&&f.type!=="note"
        ?(ev.applied?'<span class="applied">&#10003; applied</span>':'<button class="chip" onclick="APP.applyLifeEvent('+i+')">apply</button>')
        :"")
      +' <button class="chip" onclick="APP.delLifeEvent('+i+')" aria-label="remove event">&times;</button></div></div>';
  }).join("");
  return h+'</div>';
}
// Height & Weight, computed rather than the text reminder that used to sit
// here. Both figures are overridable — the point of the override boxes is
// that anyone with the printed Height & Weight table can enter its exact
// value and have it flow to the sheet and export like any other field.
function heightWeightCard(){
  const c=S.concept;
  const hw=heightWeight();
  let h='<div class="card"><h3>Height &amp; Weight</h3>';
  if(!hw){
    h+='<p class="note">Set characteristics first &mdash; height and weight are derived from SIZ, your species and your body frame. You can also type them in by hand once SIZ is known.</p>';
    return h+'</div>';
  }
  const sp=speciesDef();
  h+='<div class="hwreadout">'
   +'<div class="hwbig"><span class="hwv">'+hw.m.toFixed(2)+'<small>m</small></span><span class="hwsub">'+hw.ft+'</span><span class="hwlbl">Height</span></div>'
   +'<div class="hwbig"><span class="hwv">'+hw.kg+'<small>kg</small></span><span class="hwsub">'+hw.lb+' lb</span><span class="hwlbl">Weight</span></div>'
   +'<div class="hwfrom">from SIZ <b>'+S.chars.SIZ+'</b> &middot; '+esc(sp?sp.label:"Human")+' &middot; '+esc(hw.build)+' frame'
   +(hw.overriddenH||hw.overriddenW?'<br><span class="note">Hand-entered value in use (derived would be '+hw.derivedM.toFixed(2)+'m / '+hw.derivedKg+'kg).</span>':"")
   +'</div></div>';
  h+='<div class="grid2">'
   +fld("Height override (metres)",'<input type="number" step="0.01" min="0" value="'+esc(c.heightM)+'" placeholder="'+hw.derivedM.toFixed(2)+'" onchange="APP.set(\'concept\',\'heightM\',this.value)">')
   +fld("Weight override (kg)",'<input type="number" step="1" min="0" value="'+esc(c.weightKg)+'" placeholder="'+hw.derivedKg+'" onchange="APP.set(\'concept\',\'weightKg\',this.value)">')
   +'</div>';
  if(hw.ranges){
    h+='<p class="note rulesrc">Core p. 9: height '+hw.ranges.height.join('&ndash;')+' cm; '+esc(hw.build)+' weight '+hw.ranges.weight.join('&ndash;')+' kg. The default is the midpoint, rounded for display. Enter a value above to choose your character&rsquo;s measurements.</p>';
  }else{
    h+='<p class="note">These nonhuman measurements are estimates. Enter your own values above to use the measurements appropriate to your species and setting.</p>';
  }
  return h+'</div>';
}
/* Homeland (AQ-11): the 20 Sit'ota nations of assets/atlas/atlas-data.json
   (tests/homeland.cjs keeps this list in step with it), or "Other" with a
   text box. The saved value stays the plain string S.concept.homeland, so
   Play Mode, the printed sheet and older characters read it unchanged; a
   value that is not a nation shows under "Other". */
const SITOTA_NATIONS=["Ba Riggelby", "Buffalo", "Desolice", "Eintritt", "Felindel", "Jazir", "Joda", "Katalli", "Khor", "Kioke", "Leefland", "L’zar", "Marett", "Menesha", "Satilan", "Telesco", "The Hix", "Valeshar", "Vish’ka", "Zhalin"];
// "Other" chosen with nothing typed yet: remembered for this character only.
let HOMELAND_OTHER_FOR=null;
function homelandKey(v){return String(v||"").trim().replace(/[\u2018\u2019'`]/g,"'").toLowerCase();}
function homelandNation(v){const k=homelandKey(v);return k?SITOTA_NATIONS.find(n=>homelandKey(n)===k)||"":"";}
function homelandField(c){
  const nation=homelandNation(c.homeland),other=!nation&&(!!String(c.homeland||"").trim()||HOMELAND_OTHER_FOR===c);
  const sel=nation||(other?"__other":"");
  return '<select id="homelandSelect" aria-label="Homeland" onchange="APP.setHomeland(this.value)">'
   +'<option value=""'+(sel===""?" selected":"")+'>Choose a nation&hellip;</option>'
   +SITOTA_NATIONS.map(n=>'<option value="'+esc(n)+'"'+(sel===n?" selected":"")+'>'+esc(n)+'</option>').join("")
   +'<option value="__other"'+(sel==="__other"?" selected":"")+'>Other&hellip;</option></select>'
   +(other?'<input type="text" id="homelandOther" class="homeland-other" aria-label="Other homeland" value="'+esc(c.homeland||"")+'" placeholder="e.g. a land beyond Sit\u2019ota" onchange="APP.setHomelandOther(this.value)">':"");
}
function stepConcept(){
  const c=S.concept;
  return head("Concept","Who is this character? Keep it simple for now &mdash; the numbers come next.")
  +'<div class="card"><div class="grid2">'
  +fld("Character name",tIn("concept","name",c.name,"e.g. Anathaym"))
  +fld("Player",tIn("concept","player",c.player,""))
  +'<div class="portrait-field"><label for="characterPortrait">Character portrait (optional)</label>'
  +(c.portrait?'<img class="character-portrait" src="'+esc(c.portrait)+'" alt="Portrait of '+esc(c.name||'this character')+'">':'')
  +'<input id="characterPortrait" type="file" accept="image/jpeg,image/png,image/webp" onchange="APP.setPortrait(this)">'
  +'<span class="note">Upload your own image. It is resized and saved with this character.</span>'
  +(c.portrait?'<button type="button" class="chip" onclick="APP.clearPortrait()">Remove portrait</button>':'')+'</div>'
  +fld("Gender",tIn("concept","gender",c.gender,""))
  +fld("Age",'<div class="agemini">'+esc(S.age.years==null?"—":String(S.age.years))+' <span class="note">'+esc(ageBand().label)+' &mdash; set in the Age card below</span></div>')
  +fld("Homeland",homelandField(c))
  +fld("Handedness",'<select onchange="APP.set(\'concept\',\'handed\',this.value)">'+["Right","Left","Ambidextrous"].map(o=>'<option '+(c.handed===o?"selected":"")+'>'+o+'</option>').join("")+'</select>')
  +fld("Body frame",'<select onchange="APP.set(\'concept\',\'frame\',this.value)">'+["Lithe","Medium","Heavy"].map(o=>'<option '+(c.frame===o?"selected":"")+'>'+o+'</option>').join("")+'</select>')
  +'</div>'+fld("Concept notes",'<textarea rows="3" onchange="APP.set(\'concept\',\'notes\',this.value)">'+esc(c.notes)+'</textarea>')
  +'</div>'+modeCard()+archetypeCard()+speciesCard()+ageCard()+heightWeightCard();
}

function stepChars(){
  let body="";
  const tier=ARCHETYPES[S.archetype];
  const isOrd=S.archetype==="ordinary";
  if(S.charMode==="roll"&&!usesHumanPools()){
    // Each characteristic has its own die for a non-human species, so there
    // is no shared pool to allocate between — roll them individually, with a
    // re-roll on each in case the GM allows it.
    const sp=speciesDef();
    body='<div class="card"><h3>Roll '+esc(sp.label)+' characteristics</h3>'
    +(sp.creature?'<p class="note">Roll each characteristic on the creature&rsquo;s own dice; culture, career and everything after are worked out as normal (Core p.218). INT can&rsquo;t go below '+CREATURE_PC_MIN_INT+'.</p>':'<div class="rulequote">&ldquo;Demi-human characters are created in almost the same way as humans. Characteristics are determined using the Characteristic dice for that species, which will result in different Characteristic values and ranges, but otherwise all the other elements: Attributes, Culture, Class and so on, are factored as normal.&rdquo;</div>')
    +(isOrd?"":'<p class="note">'+esc(ARCHETYPES[S.archetype].label)+': one extra die is rolled for each characteristic and the lowest discarded.</p>')
    +'<p><button class="chip actionchip" onclick="APP.rollSpeciesAll()" style="font-size:13.5px">Roll all seven</button> '
    +'<button class="nav" onclick="APP.speciesAverages()" style="border:1px solid var(--line);border-radius:5px;padding:6px 14px">'+(sp.creature?"Use the entry&rsquo;s values":"Use racial averages")+'</button></p>'
    +'<div class="charrow" style="margin-top:12px">'
    +CHARS.map(c=>'<div class="charbox"><div class="cname">'+c+'</div><div class="cval">'+(S.chars[c]??"&mdash;")+'</div>'
      +'<div class="cctl"><button class="chip actionchip" onclick="APP.rollSpeciesOne(\''+c+'\')">roll '+esc(sp.dice[c])+'</button></div>'
      +'<div class="crange">'+sp.bounds[c][0]+'&ndash;'+sp.bounds[c][1]+'</div></div>').join("")
    +'</div></div>';
  }else if(S.charMode==="roll"){
    const quote=isOrd
     ?"Human characteristics: roll 3d6 for STR, CON, DEX, POW and CHA, and 2d6+6 for INT and SIZ. Core offers rolling in order or assigning results within each matching dice group (p. 8)."
     :tier.quote;
    body='<div class="card"><h3>Roll the dice</h3>'
    +'<div class="rulequote">'+quote+'</div>'
    +'<p><button class="chip actionchip" onclick="APP.rollPools()" style="font-size:13.5px">Roll all pools</button> '
    +(S.poolA.length&&isOrd?'<button class="nav" onclick="APP.assignRolledOrder()" style="border:1px solid var(--line);border-radius:5px;padding:6px 14px">Assign in rolled order</button> ':'')
    +(S.poolA.length?'<button class="nav" onclick="APP.assignInOrder()" style="border:1px solid var(--line);border-radius:5px;padding:6px 14px">Assign highest first</button>':"")+'</p>'
    +(S.poolA.length?'<p style="margin-top:8px"><b>Main pool:</b> '+S.poolA.map(v=>'<span class="dicechip">'+v+'</span>').join("")+' &nbsp; <b>SIZ/INT pool:</b> '+S.poolB.map(v=>'<span class="dicechip">'+v+'</span>').join("")+(S.poolA.length>ROLL_3D6.length||S.poolB.length>ROLL_2D6.length?' <span class="note">(one spare in each pool to discard, per the book)</span>':"")+'</p>':"")
    +'<div class="charrow" style="margin-top:12px">'
    +CHARS.map(c=>{
      const isB=ROLL_2D6.includes(c);const pool=isB?S.poolB:S.poolA;const asg=isB?S.assignB:S.assignA;
      const opts=['<option value="">&mdash;</option>'].concat(pool.map((v,i)=>{
        const used=Object.entries(asg).some(([cc,ii])=>ii===i&&cc!==c);
        return '<option value="'+i+'" '+(asg[c]===i?"selected":"")+(used?" disabled":"")+'>'+v+'</option>';}));
      return '<div class="charbox"><div class="cname">'+c+'</div><div class="cval">'+(S.chars[c]??"&mdash;")+'</div><select onchange="APP.assign(\''+c+'\',this.value)">'+opts.join("")+'</select></div>';
    }).join("")+'</div></div>';
  }else if(S.charMode==="pb"){
    const total=CHARS.reduce((a,c)=>a+(S.chars[c]||0),0);
    const pool=pbPool();
    body='<div class="card"><h3>Points build &mdash; '+pool+' points</h3>'
    +'<div class="rulequote">'+(speciesDef()&&speciesDef().creature?"Core pp.8, 219: the pool is this creature's average characteristics added up, rounded up"+(isOrd?"":", plus this tier's increment")+". Spend every point, keeping each characteristic within its dice range.":isOrd
      ?"Core points build: allocate all 80 points, staying within each characteristic's possible human range (p. 8)."
      :"&ldquo;If using the Points Build method, players build their character from a pre-set pool of "+pool+" points.&rdquo; &mdash; Mythras Companion")+'</div>'
    +'<div class="pool"><span>Points</span><span class="pv '+(total===pool?"ok":(total>pool?"bad":""))+'">'+total+' / '+pool+'</span>'
     +'<div class="pbar"><i style="width:'+Math.min(100,total/pool*100)+'%"></i></div><span class="note">'+(pool-total)+' left</span></div>'
    +'<div class="charrow" style="margin-top:10px">'+CHARS.map(c=>{
      const {min:mn,max:mx}=charBounds(c);
      return '<div class="charbox"><div class="cname">'+c+'</div><div class="cval">'+(S.chars[c]??"&mdash;")+'</div><div class="cctl"><button aria-label="decrease '+c+'" onclick="APP.pb(\''+c+'\',-1)">&minus;</button><button aria-label="increase '+c+'" onclick="APP.pb(\''+c+'\',1)">+</button></div>'
       +'<div class="cctl" style="margin-top:3px"><button class="chip actionchip" onclick="APP.pbSet(\''+c+'\','+mn+')">min</button><button class="chip actionchip" onclick="APP.pbSet(\''+c+'\','+mx+')">max</button></div>'
       +'<div class="crange">'+mn+'&ndash;'+mx+'</div></div>';
    }).join("")+'</div></div>';
  }else{
    // Manual entry is still free-typing (it exists for pre-rolled/GM-supplied
    // numbers), but the input now advertises the same bound validate() will
    // actually enforce, instead of the old arbitrary max="21" that matched no
    // rule at all and let 19-21 through unchallenged.
    const rangeTxt=speciesDef()
      ? esc(speciesDef().label)+" range: "+CHARS.map(c=>c+" "+charMin(c)+"&ndash;"+charMax(c)).join(", ")
      : "Human range is 3&ndash;18 (INT and SIZ 8&ndash;18).";
    body='<div class="card"><h3>Manual entry</h3><p class="note">For pre-rolled or GM-supplied values. '+rangeTxt+' Out-of-range values are blocked on the Next button &mdash; use the GM override below if the character is deliberately superhuman.</p>'
    +'<div class="charrow" style="margin-top:10px">'+CHARS.map(c=>{
      const {min:mn,max:mx}=charBounds(c);const v=S.chars[c];
      const oob=Number.isFinite(v)&&(v<mn||v>mx);
      return '<div class="charbox'+(oob?" oob":"")+'"><div class="cname">'+c+'</div><input type="number" min="'+mn+'" max="'+mx+'" value="'+(v??"")+'" onchange="APP.manual(\''+c+'\',this.value)"><div class="crange">'+mn+'&ndash;'+mx+'</div></div>';
    }).join("")+'</div></div>';
  }
  const spNow=speciesDef();
  return head("Characteristics","Seven characteristics drive everything downstream &mdash; attributes, skill bases and hit points all cascade from these.")
  +(spNow&&spNow.key!=="human"?'<p class="note">Rolling as a <b>'+esc(spNow.label)+'</b> (Movement '+spNow.move+'m). Change species on the Concept step.</p>':"")
  +'<div class="modeseg">'
  +'<button class="'+(S.charMode==="roll"?"on":"")+'" onclick="APP.mode(\'roll\')">Roll dice</button>'
  +'<button class="'+(S.charMode==="pb"?"on":"")+'" onclick="APP.mode(\'pb\')">Points build ('+pbPool()+')</button>'
  +'<button class="'+(S.charMode==="manual"?"on":"")+'" onclick="APP.mode(\'manual\')">Manual</button>'
  +'</div>'+body;
}

function advCard(){
  if(S.archetype==="ordinary")return "";
  const t=ARCHETYPES[S.archetype];
  return '<div class="card"><h3>Advantages &mdash; choose '+t.advantages+'</h3>'
   +'<p class="note">Advantages cannot be stacked &mdash; pick each one at most once.</p>'
   +ADVANTAGE_DEFS.map(a=>{
     const label=a.label(S.archetype);
     const checked=S.archAdvantages.includes(a.key);
     const disabled=(!checked&&S.archAdvantages.length>=t.advantages);
     return '<label style="display:block;margin:4px 0"><input type="checkbox" '+(checked?"checked":"")+' '+(disabled?"disabled":"")+' onchange="APP.toggleAdv(\''+a.key+'\')"> '+label+'</label>';
   }).join("")+'</div>';
}
function stepAttrs(){
  if(!charsReady())return head("Attributes","Derived automatically from characteristics.")+'<div class="card"><p class="warn">Set all seven characteristics first.</p></div>';
  const c=effectiveChars();
  const rows=[
   ["Action Points",apFinal(c.INT,c.DEX,S.fixedAP)+(hasAdv("ap")?" (Advantage +1)":""),S.fixedAP?"fixed by house rule":"INT+DEX = "+(c.INT+c.DEX)],
   ["Damage Modifier",dmCalc(c.STR,c.SIZ),"STR+SIZ = "+(c.STR+c.SIZ)],
   ["Experience Modifier",(xpMod(c.CHA)>=0?"+":"")+xpMod(c.CHA),"CHA "+c.CHA],
   ["Healing Rate",healRate(c.CON)+(S.archetype!=="ordinary"?" (&times;2 vs Minor/Serious Wounds)":""),"CON "+c.CON],
   ["Initiative Bonus",initBonus(c.INT,c.DEX),"average of DEX &amp; INT, fractions up"],
   ["Luck Points",luckFinal(c.POW)+(hasAdv("luck")?" (Advantage +"+(S.archetype==="paragon"?2:1)+")":""),"POW "+c.POW],
   ["Magic Points",c.POW,"equal to POW"],
   ["Height",(()=>{const hw=heightWeight();return hw.ft;})(),(()=>{const hw=heightWeight();return hw.m.toFixed(2)+"m &mdash; SIZ "+c.SIZ+", "+esc(hw.build)+" frame";})()],
   ["Weight",(()=>{const hw=heightWeight();return hw.lb+" lb";})(),(()=>{const hw=heightWeight();return hw.kg+"kg &mdash; SIZ "+c.SIZ;})()],
   ["Movement Rate",moveText(),(()=>{const r=moveRate();const sp=speciesDef();
     const src=sp?sp.label+" base "+r.base+"m":"human base 6m";
     return r.notes.length?src+" &mdash; "+r.notes.join("; "):src;})()]];
  return head("Attributes","Nothing to enter here &mdash; every attribute is computed from the verified core tables and updates live if you revisit characteristics.")
  +'<div class="card"><div class="attrgrid">'+rows.map(r=>'<div class="attr"><div class="an">'+r[0]+'</div><div class="av">'+r[1]+'</div><div class="ah">'+r[2]+'</div></div>').join("")+'</div>'
  +'<p class="note" style="margin-top:10px"><b>GM-agreed table option &mdash; Fixed Action Points:</b> use 2 or 3 instead of the Core INT+DEX calculation. Leave off for standard Core creation. '
  +'<label><input type="radio" name="fap" '+(S.fixedAP===0?"checked":"")+' onchange="APP.fap(0)"> off</label> '
  +'<label><input type="radio" name="fap" '+(S.fixedAP===2?"checked":"")+' onchange="APP.fap(2)"> 2</label> '
  +'<label><input type="radio" name="fap" '+(S.fixedAP===3?"checked":"")+' onchange="APP.fap(3)"> 3</label></p></div>'
  +advCard()
  +(S.archetype!=="ordinary"&&(hasAdv("endurance")||hasAdv("stealth")||hasAdv("willpower"))
    ?'<div class="card"><h3>Grade-easier Advantages</h3><p class="note">'
     +["endurance","stealth","willpower"].filter(hasAdv).map(k=>k[0].toUpperCase()+k.slice(1)).join(", ")
     +' rolls are one Grade easier for this character. Grades are a situational roll modifier in Mythras, not a skill bonus, so this isn&rsquo;t folded into the % shown below &mdash; apply it at the table when the roll comes up.</p></div>'
    :"")
  +'<div class="card"><h3>Hit Points per Location</h3><p class="note">'+(speciesDef()&&speciesDef().creature?esc(speciesDef().label)+' locations and HP from its entry (Core p.219).':'CON+SIZ = '+(c.CON+c.SIZ)+'.')+' Locations rolled on 1d20 in play.'+(hasAdv("hp")?' Includes the Advantage bonus below.':"")+'</p>'
  +'<table class="rt"><tr><th>d20</th><th>Location</th><th class="num">HP</th></tr>'
  +playHitLocationRows().map(([r,loc,hp])=>'<tr><td>'+esc(r)+'</td><td>'+esc(loc)+'</td><td class="num">'+hp+'</td></tr>').join("")
  +'</table></div>';
}
/* ---- shared allocation table ---- */
function allocTable(phase,rows,pool,min,max,quote,groupOrder){
  const spent=aSum(phase),rem=pool-spent;
  const seen=new Set();rows=rows.filter(r=>!seen.has(r.key)&&seen.add(r.key));
  // Optional section grouping (Standard/Professional/Magic/Combat Style) —
  // used on the Bonus Skills step, which otherwise dumps 25+ rows into one
  // flat alphabetical list with no way to tell what kind of skill you're
  // looking at. Stable-sorts rows into groupOrder, then inserts a labelled
  // header row wherever the group changes. Culture/Career/Quick callers
  // don't pass groupOrder, so they render exactly as before.
  if(groupOrder)rows=rows.slice().sort((a,b)=>groupOrder.indexOf(a.grp)-groupOrder.indexOf(b.grp));
  return '<div class="pool"><span>Points</span><span class="pv '+(spent===pool?"ok":(spent>pool?"bad":""))+'">'+spent+' / '+pool+'</span>'
   +'<div class="pbar"><i style="width:'+Math.min(100,spent/pool*100)+'%"></i></div><span class="note">'+rem+' left'+(min?' &middot; '+min+'&ndash;'+max+' each':' &middot; max '+max+' each')+'</span></div>'
   +(quote?'<div class="rulequote">'+quote+'</div>':"")
   +Object.keys(S.alloc[phase]).filter(k=>aGet(phase,k)>0&&!seen.has(k)).map(k=>'<p class="note">Unavailable skill: '+esc(k)+' ('+aGet(phase,k)+' points). <button type="button" onclick="APP.clearAllocation(\''+phase+'\',\''+jsq(k)+'\')">Return points to pool</button></p>').join('')
   +'<table class="alloc allocpts"><tr><th>Skill</th><th class="num">Base</th><th>'+phase+' pts</th><th class="num">Total %</th></tr>'
   +rows.map((r,i)=>{
     const v=aGet(phase,r.key);
     const styleException=phase==="culture"&&r.key==="style:cult"&&S.cultStyleSmallAlloc;
     const bad=(v>max)||(min?((v>0||phase==="culture"&&r.required&&r.key!=="style:cult")&&v<min&&!styleException):(v<0));
     const groupHead=(groupOrder&&(i===0||rows[i-1].grp!==r.grp))
       ?'<tr class="allocgrp"><td colspan="4">'+esc(r.grp||"")+'</td></tr>':"";
     return groupHead+'<tr class="'+(bad?"bad ":"")+(r.required?"req":"")+'"><td>'+esc(r.label)+'</td><td class="num">'+r.base+(r.plus40?" +40":"")+'</td>'
      +'<td><span class="stp"><button aria-label="decrease points" onclick="APP.aAdj(\''+phase+'\',\''+jsq(r.key)+'\',-1)">&minus;</button>'
      +'<input type="number" value="'+v+'" min="0" max="'+max+'" onchange="APP.aSet(\''+phase+'\',\''+jsq(r.key)+'\',this.value)">'
      +'<button aria-label="increase points" onclick="APP.aAdj(\''+phase+'\',\''+jsq(r.key)+'\',1)">+</button>'
      +'<button class="chip actionchip" onclick="APP.aSet(\''+phase+'\',\''+jsq(r.key)+'\','+(min||0)+')">min</button>'
      +'<button class="chip actionchip" onclick="APP.aSet(\''+phase+'\',\''+jsq(r.key)+'\','+max+')">max</button>'
      +'</span></td>'
      +'<td class="num">'+finalPct(r.key)+'%</td></tr>';}).join("")
   +'</table>';
}
function rowFor(key,required){const em=entryMap();const e=em[key];if(!e)return null;
  return {key,label:e.label,base:e.base,required:!!required,plus40:(key==="std:Customs"||key==="std:Native Tongue")};}

/* ---- Combat Style builder (weapons + traits) ----
   Lives inline on whichever step actually names the style (Culture,
   Career, Quick Skills) -- it used to sit alone on the Finish step, after
   everything else was already decided, which read as a bolted-on chore
   instead of part of building the character. A linked Career style (see
   stepCareer) points back at the Culture step's editor instead of
   duplicating it -- there's only ever one real set of weapons/traits per
   style, however many places reference it.

   CSTYLE_UI is transient browser-session UI state (search text, which
   trait categories are expanded) -- not part of the character, never
   saved/exported, keyed by the same style key as S.styleDefs. */
let CSTYLE_UI={};
function cstyleUI(key){return CSTYLE_UI[key]||(CSTYLE_UI[key]={search:"",openCats:{}});}
function cstyleDomId(key){return "cstyleSearch_"+key.replace(/[^a-zA-Z0-9]/g,"_");}
// One trait as a full-width row: name, one-line summary and category tag
// all visible before it's ever selected. A native title tooltip used to be
// the only way to read the full rules text past the 100-char summary --
// invisible on touch devices, slow to appear, and easy to never discover.
// <details>/<summary> instead, matching the same click-to-expand pattern
// Play Mode's Special Effects tab already uses: clicking the row's body
// expands the full description inline; the pick/unpick toggle is its own
// button inside <summary> with stopPropagation so it fires without also
// expanding the row (identical trick to the "cast" button inside
// specialEffectsPanel's magic <details>, see play.js).
//
// The full description used to live in a <p> *after* </summary> -- but a
// <summary>'s own content never hides when its <details> opens (that's the
// whole mechanism <details> relies on), so that truncated one-line summary
// stayed on screen right above the newly-revealed full paragraph: for any
// trait long enough to actually get truncated, the reader saw the same
// opening text twice; for one short enough that the "summary" already was
// the full description, they saw it twice verbatim. It also sat at a
// different left indent than the summary text above it (a sibling of
// <summary> picking up only the row's own padding, not the flex offset
// .cstyle-traitbody gets from sitting after the checkbox+gap inside
// <summary>), which read as inconsistent indentation on top of the
// duplication. Fixed by making both spans genuine siblings inside the same
// .cstyle-traitbody flex column -- guaranteed identical left edge, no
// magic-number margin to keep in sync -- and letting CSS show exactly one
// of the two based on the <details>'s own [open] state (see
// .cstyle-traitrow[open] in styles.css) instead of showing both at once.
function cstyleTraitRow(styleKey,t,on){
  const summary=t.desc.length>100?t.desc.slice(0,97)+"…":t.desc;
  return '<details class="cstyle-traitrow'+(on?" on":"")+'">'
   +'<summary>'
   +'<button class="cstyle-traitcheck" onclick="event.preventDefault();event.stopPropagation();APP.toggleStyleTrait(\''+jsq(styleKey)+'\',\''+jsq(t.name)+'\')" aria-label="'+(on?"Remove":"Add")+' '+esc(t.name)+'">'+(on?"&#10003;":"")+'</button>'
   +'<span class="cstyle-traitbody"><b>'+esc(t.name)+'</b><span class="cstyle-traitcat">'+esc(t.category)+' &middot; '+esc(t.source)+'</span>'
   +'<span class="cstyle-traitsum">'+esc(summary)+'</span>'
   +'<span class="cstyle-traitfull">'+esc(t.desc)+'</span></span>'
   +'</summary>'
   +'</details>';
}
function combatStyleBuilderHTML(s){
  const d=styleDef(s.key),ui=cstyleUI(s.key),domId=cstyleDomId(s.key);
  let h='<div class="field"><label>Weapons ('+d.weapons.length+' selected)</label><div class="choicechips">'
   +allWeapons().map(w=>'<button class="chip '+(d.weapons.includes(w.name)?"on":"")+'" onclick="APP.toggleStyleWeapon(\''+jsq(s.key)+'\',\''+jsq(w.name)+'\')" title="'
     +esc(w.group+" · "+w.dmg+" · Size "+w.size+" · Reach "+w.reach+(w.traits?" · "+w.traits:""))+'">'+esc(w.name)+(w.custom?' <i class="hbmark" title="Homebrew">&#9733;</i>':"")+'</button>').join("")+'</div></div>';
  h+='<div class="field"><label>Combat Style Traits ('+d.traits.length+' selected)</label>';
  const offered=offeredCombatTraits(),core=new Set(offered.map(t=>t.name));
  if(d.traits.length)h+='<div class="cstyle-selectedbar">'+d.traits.map(tn=>'<button class="chip on sm" onclick="APP.toggleStyleTrait(\''+jsq(s.key)+'\',\''+jsq(tn)+'\')" title="Click to remove">'+esc(tn)+(core.has(tn)?'':' <i class="note">(supplement)</i>')+' &times;</button>').join("")+'</div>';
  h+='<input type="text" class="cstyle-search" id="'+domId+'" placeholder="Search the '+offered.length+' Core Combat Style Traits by name or effect&hellip;" value="'+esc(ui.search)+'" oninput="APP.cstyleSearch(\''+jsq(s.key)+'\',this.value)">';
  h+='<p class="note">Core traits only (Core p.89). Traits from supplements will come back as options per book.</p>';
  const q=ui.search.trim().toLowerCase();
  if(q){
    const matches=offered.filter(t=>t.name.toLowerCase().includes(q)||t.desc.toLowerCase().includes(q));
    h+='<div class="cstyle-searchresults">'+(matches.length?matches.map(t=>cstyleTraitRow(s.key,t,d.traits.includes(t.name))).join(""):'<p class="note" style="padding:8px">No traits match &ldquo;'+esc(ui.search)+'&rdquo;.</p>')+'</div>';
  }else{
    h+=[...new Set(offered.map(t=>t.category))].map(cat=>{
      const items=offered.filter(t=>t.category===cat);
      const selCount=items.filter(t=>d.traits.includes(t.name)).length;
      return '<details class="cstyle-traitgroup" '+(ui.openCats[cat]?"open":"")+' ontoggle="APP.cstyleToggleCat(\''+jsq(s.key)+'\',\''+jsq(cat)+'\',this.open)">'
       +'<summary><span>'+esc(cat)+'</span><span class="cstyle-catcount">'+items.length+(selCount?' &middot; '+selCount+' selected':'')+'</span></summary>'
       +'<div class="cstyle-traitlist">'+items.map(t=>cstyleTraitRow(s.key,t,d.traits.includes(t.name))).join("")+'</div></details>';
    }).join("");
  }
  h+='</div>';
  return h;
}
/* ---- step: culture ---- */
function stepCulture(){
  let h=head("Culture","Your cultural background: +40% to Customs and Native Tongue, three Professional Skills, an optional Combat Style, and 100 points across all of them.");
  h+='<div class="pickgrid">'+Object.keys(CULTURES).map(n=>'<button class="pick '+(S.culture===n?"on":"")+'" onclick="APP.pickCulture(\''+n+'\')"><span class="pn">'+n+'</span><div class="pd">'+CULTURES[n].blurb+'</div></button>').join("")+'</div>';
  if(!S.culture||!Object.hasOwn(CULTURES,S.culture))return h;
  const c=CULTURES[S.culture];
  h+='<div class="card"><h3>Standard skills</h3><p class="note">'+c.std.join(", ")+(c.choice?"; <i>"+esc(c.choice.text)+"</i>":"")+'</p>';
  if(c.choice){h+='<div class="choicechips">'+c.choice.from.map(sk=>'<button class="chip '+(S.cultChoice.includes(sk)?"on":"")+'" onclick="APP.cultChoice(\''+sk+'\')">'+sk+'</button>').join("")+'</div>';}
  h+='<p class="note">Customs and Native Tongue gain <b>+40%</b> each, irrespective of the culture chosen (applied automatically).</p></div>';
  h+='<div class="card"><h3>Three professional skills</h3>'+profPickers("cult",c.prof,3)+'</div>';
  h+='<div class="card"><h3>Combat style <span class="note">(optional &mdash; &ldquo;If desired, select a single Combat Style&rdquo;)</span></h3>'
   +'<p><label><input type="checkbox" '+(S.cultStyleOn?"checked":"")+' onchange="APP.cultStyle(this.checked)"> Take a cultural combat style</label></p>'
   +(S.cultStyleOn?fld("Style name",'<input type="text" value="'+esc(S.cultStyleName)+'" placeholder="e.g. '+esc(c.styles.split(",")[0].trim())+'" onchange="APP.set2(\'cultStyleName\',this.value)">'):"")
   +'<p class="note">Examples for '+S.culture+': '+esc(c.styles)+'</p>'
   +(S.cultStyleOn?combatStyleBuilderHTML({key:"style:cult",name:S.cultStyleName||"Cultural Combat Style"}):"")
   +'</div>';
  if(S.cultStyleOn)h+='<p class="note"><label><input type="checkbox" '+(S.cultStyleSmallAlloc?'checked':'')+' onchange="APP.cultStyleSmallAlloc(this.checked)"> Allow 1–4 cultural points in this Combat Style <b>(Sit’ota house rule)</b></label><br>Mythras Core p.13 requires a minimum 5 points when investing in a skill; zero points in a cultural Combat Style is expressly allowed. Uncheck for strict Core allocation.</p>';
  const rows=cultureReqKeys().map(k=>rowFor(k,true)).filter(Boolean);
  h+='<div class="card"><h3>Allocate 100 cultural points</h3>'
   +allocTable("culture",rows,100,5,15,"Mythras Core p.13: spend 100 points; developed skills receive 5–15 points, and a cultural Combat Style may receive zero. The optional Sit’ota house rule above also permits 1–4 style points.")+'</div>';
  h+='<div class="card"><h3>Cultural passions</h3><p class="note">Suggested for '+S.culture+': '+c.passions.map(esc).join(" &middot; ")+' &mdash; set values at the Passions step.</p></div>';
  return h;
}
// Ask explicitly instead of guessing which named language is native.
function literacyLinksHTML(){
  const em=entryMap(),literacy=acquiredProfs().filter(p=>p.name==="Literacy");
  if(!literacy.length)return "";
  const languages=[em["std:Native Tongue"],...acquiredProfs().filter(p=>p.name==="Language").map(p=>em[p.key])].filter(Boolean);
  return '<div class="field"><label>Literacy and spoken language</label><p class="note">Core p. 47: choose the spoken language for each Literacy skill. Its effective value cannot exceed that language. An unlinked skill is not capped automatically; stored points remain intact.</p>'
   +literacy.map(p=>{const current=(S.literacyLinks||{})[p.key]||"",valid=literacyLanguageKey(p.key,em);
     return '<div style="margin:6px 0"><span>'+esc(profLabel(p.name,p.spec))+'</span> <select onchange="APP.literacyLink(\''+jsq(p.key)+'\',this.value)"><option value="">&mdash; select spoken language &mdash;</option>'
      +languages.map(e=>'<option value="'+esc(e.key)+'" '+(valid===e.key?'selected':'')+'>'+esc(e.label)+'</option>').join("")+'</select>'
      +(current&&!valid?'<span class="warn"> Previous language is no longer available; select another.</span>':"")
      +(valid?'<span class="note"> Effective '+finalPct(p.key)+'% (uncapped '+rawSkillPct(p.key,em)+'%).</span>':'<span class="warn"> Choose a language to apply the cap.</span>')+'</div>';}).join("")+'</div>';
}
function profPickers(which,offers,slots){
  const picks=which==="cult"?S.cultProf:(which==="car"?S.carProf:S.qProf),
    specs=which==="cult"?S.cultProfSpec:(which==="car"?S.carProfSpec:S.qProfSpec);
  const parsed=offers.map(parseOffer);
  // One choice per base skill; list every printed context together. Multiple
  // options with the same value made the browser display the last context
  // even when the first was chosen, and always showed the first hint below.
  const options=[...new Set(parsed.map(o=>o.name))].map(name=>({name,hint:[...new Set(parsed.filter(o=>o.name===name).map(o=>o.hint).filter(Boolean))].join('; ')||null}));
  // Fallback to the generic speciality hints (used elsewhere for Quick
  // Character / custom careers) when an offer string has no "(hint)" of its
  // own — e.g. a custom career's flat, unparenthesised skill list — so a
  // speciality box still appears for skills that always need one (Craft,
  // Lore, Language, etc.) instead of silently skipping it.
  const hintFor=name=>{const o=options.find(x=>x.name===name);return (o&&o.hint)?o.hint:(QUICK_SPEC_HINTS[name]||null);};
  let h="";
  for(let i=0;i<slots;i++){
    const cur=picks[i]||"";
    const hint=cur?hintFor(cur):null;
    h+='<div style="display:flex;gap:8px;align-items:center;margin:5px 0;flex-wrap:wrap">'
     +'<span class="note" style="width:18px">'+(i+1)+'.</span>'
     +'<select onchange="APP.pickProf(\''+which+'\','+i+',this.value)"><option value="">&mdash; choose &mdash;</option>'
     +(cur&&!parsed.some(o=>o.name===cur)?'<option value="'+esc(cur)+'" selected>'+esc(cur)+' (no longer offered)</option>':'')
     +options.filter(o=>o.name===cur||hintFor(o.name)||!picks.some((p,j)=>j!==i&&p===o.name)).map(o=>'<option value="'+esc(o.name)+'" '+(cur===o.name?"selected":"")+'>'+esc(o.name+(o.hint?" ("+o.hint+")":""))+'</option>').join("")+'</select>'
     +(hint?'<input type="text" value="'+esc(specs[i])+'" placeholder="speciality: '+esc(hint)+'" style="flex:1;min-width:160px" onchange="APP.profSpec(\''+which+'\','+i+',this.value)">':"")
     +'</div>';
  }
  if(picks.includes("Literacy"))h+=literacyLinksHTML();
  return h;
}

/* ---- step: career ---- */
function stepCareer(){
  // AQ-12: the Psionics card (js/psionics.js) follows the career, for an unlocked owner.
  return stepCareerCore()+(typeof psiCardHTML==="function"?psiCardHTML("career"):"");
}
function stepCareerCore(){
  let h=head("Career","Your profession before adventuring: up to three Professional Skills and 100 points, no more than 15 to any one skill. Not every listed skill needs points.");
  h+='<div class="pickgrid">'+Object.keys(CAREERS).map(n=>'<button class="pick '+(S.career===n&&!S.customCareer.isCustom?"on":"")+'" onclick="APP.pickCareer(\''+n+'\')"><span class="pn">'+n+'</span></button>').join("");
  h+='<button class="pick '+(S.customCareer.isCustom?"on":"")+'" onclick="APP.pickCareer(\'__custom__\')"><span class="pn">Custom Career</span><div class="pd">Build your own using the core rules</div></button></div>';
  
  // If custom is being built and not yet named, show the builder
  if(S.customCareer.isCustom && !S.career){
    h+='<div class="card"><h3>Build your custom career</h3>'
     +'<div class="field" style="margin-bottom:12px"><label>Career name</label><input type="text" value="'+esc(S.customCareer.name)+'" placeholder="e.g. Mercenary, Scholar, Scout" oninput="APP.customCareerName(this.value)" style="width:100%;"></div>'
     +'<div class="field" style="margin-bottom:12px"><label>Standard skills (up to seven including Combat Styles)</label><div class="choicechips">'
     +STD.map(([sk,_])=>'<button class="chip '+(S.customCareer.std.includes(sk)?"on":"")+'" onclick="APP.customCareerStd(\''+sk+'\')">'+sk+'</button>').join("")
     +'</div></div>'
     +'<div class="field" style="margin-bottom:12px"><label>Professional skill options (up to seven)</label>'
     +'<p class="note">List the skills offered by this career; you can choose up to three for your character afterwards. A specialised skill may be chosen more than once with different specialities, subject to GM agreement.</p>'
     +Array.from({length:7},(_,i)=>'<div style="margin:5px 0"><span class="note">'+(i+1)+'. </span><select onchange="APP.customCareerOffer('+i+',this.value)"><option value="">&mdash; no option &mdash;</option>'
       +Object.keys(PROF).sort().map(n=>'<option value="'+esc(n)+'" '+((S.customCareer.profOffers||[])[i]===n?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>').join('')+'</div>'
     +'<div class="field"><label>Combat Style slots (0–7, included in the seven Standard Skills)</label>'
     +'<select onchange="APP.customCareerStyles(+this.value)" style="width:100%;">'
     +Array.from({length:8},(_,i)=>'<option value="'+i+'" '+(S.customCareer.styleSlots===i?'selected':'')+'>'+i+'</option>').join('')
     +'</select></div>'
     +'<p class="note" style="margin-top:10px">Agree this career and its skill options with your GM (Core p. 33).</p>'
     +'<p class="note">'+(S.customCareer.std.length+S.customCareer.styleSlots)+' / 7 Standard Skills and Combat Styles selected. '+(S.customCareer.std.length+S.customCareer.styleSlots>7?'Remove selections to continue.':'')+'</p>'
     +'<button id="custom-career-continue" class="chip actionchip" '+(!S.customCareer.name.trim()||S.customCareer.std.length+S.customCareer.styleSlots>7?'disabled ':'')+'onclick="APP.confirmCustomCareer()">Continue with custom career</button></div>';
    return h;
  }

  if(!S.career)return h;
  const k=S.customCareer.isCustom?{std:S.customCareer.std,styleSlots:Array(S.customCareer.styleSlots).fill(null)}:CAREERS[S.career];
  if(!k)return h;
  h+='<div class="card"><h3>Standard skills</h3><p class="note">'+k.std.join(", ")+(k.styleSlots.length?"; Combat Style: "+k.styleSlots.map((s,i)=>s||("Combat Style "+(i+1))).join("; Combat Style: "):"")+'</p>'
   +(S.customCareer.isCustom?'<p style="margin-top:8px"><button class="chip" onclick="APP.editCustomCareer()">Edit custom career options</button></p>':"")+'</div>';
  if(k.styleSlots.length){
    h+='<div class="card"><h3>Career combat style'+(k.styleSlots.length>1?"s":"")+'</h3>';
    k.styleSlots.forEach((slot,i)=>{
      const cs=S.carStyles[i]||{mode:"new",name:""};
      h+='<div style="margin:6px 0"><span class="note">'+(S.customCareer.isCustom?"Combat Style "+(i+1):esc(slot))+':</span> '
       +'<select onchange="APP.carStyleMode('+i+',this.value)">'
       +'<option value="new" '+(cs.mode==="new"?"selected":"")+'>new style</option>'
       +(S.cultStyleOn?'<option value="link" '+(cs.mode==="link"?"selected":"")+'>same as cultural style</option>':"")
       +'</select> '
       +(cs.mode==="new"?'<input type="text" value="'+esc(cs.name)+'" placeholder="style name" onchange="APP.carStyleName('+i+',this.value)">':'<span class="note">'+esc(S.cultStyleName||"Cultural Combat Style")+'</span>')
       +'</div>';
      if(cs.mode==="link")h+='<p class="note">Uses <b>'+esc(S.cultStyleName||"Cultural Combat Style")+'</b>&rsquo;s weapons &amp; traits &mdash; edit those back on the Culture step.</p>';
      else if((cs.name||"").trim())h+=combatStyleBuilderHTML({key:"style:k"+i,name:cs.name});
    });
    h+='<p class="note">&ldquo;Choosing a Style or Professional Skill previously gained via cultural background simply allows the character to further apply some of their career skill points.&rdquo;</p></div>';
  }
  const carProfOffers=S.customCareer.isCustom?(Array.isArray(S.customCareer.profOffers)?S.customCareer.profOffers.filter(Boolean):Object.keys(PROF).sort()):k.prof;
  h+='<div class="card"><h3>Up to three professional skills</h3><p class="note">Different specialities of Lore, Craft, or other specialised skills may be selected separately. The same skill and speciality cannot be selected twice. Use this career&rsquo;s listed subjects where specified; agree suitable names or substitutions with your GM. A broad offer may supply distinct specialities under this project&rsquo;s GM-reviewed interpretation of Core pp.28–29.</p>'+profPickers("car",carProfOffers,3)+'</div>';
  const rows=careerKeys().map(key=>rowFor(key,false)).filter(Boolean);
  h+='<div class="card"><h3>Allocate 100 career points</h3>'
   +allocTable("career",rows,100,0,15,"&ldquo;Distribute 100 points amongst the career&rsquo;s listed Standard Skills and whatever Professional Skills were chosen&hellip; Not all of the available skills need to be improved, but no individual skill can receive more than 15%.&rdquo;")+'</div>';
  return h;
}

/* ---- step: bonus ---- */
function stepBonus(){
  const pool=bonusPool(),cap=bonusCap(),tierExtra=ARCHETYPES[S.archetype].bonusExtra||0;
  let h=head("Bonus Skill Points","Free development: "+pool+" points across anything the character knows, no more than "+cap+"% to any one skill &mdash; and an optional extra Professional Skill or Combat Style as a hobby.");
  const hobOff=Object.keys(PROF).sort();
  const band=ageBand();
  h+='<div class="card"><h3>Hobby skill (optional)</h3>'
   +'<div class="rulequote">Adult characters normally have 150 bonus points and a 15-point per-skill cap. One new Professional Skill or Combat Style may be chosen as a hobby (Core p. 34).'
   +(tierExtra?' &mdash; '+ARCHETYPES[S.archetype].label+' adds +'+tierExtra+' points and raises the per-skill cap to '+cap+'% (Mythras Companion, pp.54&ndash;55).':"")+'</div>'
   +'<p class="note">Your pool comes from the Experience Table&rsquo;s age band: <b>'+esc(band.label)+'</b> gives <b>'+band.bonus+'</b> points at a cap of <b>+'+band.cap+'</b> per skill'
   +(tierExtra?', plus '+ARCHETYPES[S.archetype].label+'&rsquo;s +'+tierExtra+' (the more generous of the two caps applies, so '+cap+' here)':"")
   +'. Change it on the Concept step.</p>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'
   +'<select onchange="APP.hobby(this.value)"><option value="">&mdash; no hobby skill &mdash;</option>'
   +'<option value="__combat_style__" '+(S.hobby==="__combat_style__"?"selected":"")+'>Combat Style</option>'
   +hobOff.map(n=>'<option '+(S.hobby===n?"selected":"")+'>'+n+'</option>').join("")+'</select>'
   +(S.hobby?'<input type="text" value="'+esc(S.hobbySpec)+'" placeholder="speciality / combat style name" onchange="APP.hobbySpec(this.value)">':"")
   +'</div></div>';
  h+=literacyLinksHTML();
  const es=allEntries();
  h+='<div class="card"><h3>Allocate '+pool+' bonus points</h3>'
   +allocTable("bonus",es.map(e=>({key:e.key,label:(e.grp==="Combat Style"?"Combat Style: ":"")+e.label,base:e.base,plus40:(e.key==="std:Customs"||e.key==="std:Native Tongue"),grp:e.grp})),pool,0,cap,"",["Standard","Professional","Magic","Combat Style"])+'</div>';
  return h;
}
/* ---- step: quick skills (Workbook fast alternative to Culture/Career) ---- */
function stepQuickSkills(){
  let h=head("Quick Skills","The Workbook's fast alternative to Culture and Career: skip both, pick three Professional Skills and (optionally) one Combat Style, then spend a flat 100 points across whichever skills you want to raise &mdash; 5 to 15 on any skill you invest in; leave the rest at 0.");
  const offers=Object.keys(PROF).sort().map(n=>QUICK_SPEC_HINTS[n]?n+" ("+QUICK_SPEC_HINTS[n]+")":n);
  h+='<div class="card"><h3>Three professional skills</h3>'+profPickers("quick",offers,3)+'</div>';
  h+='<div class="card"><h3>Combat style <span class="note">(optional)</span></h3>'
   +'<p><label><input type="checkbox" '+(S.qStyleOn?"checked":"")+' onchange="APP.qStyle(this.checked)"> Take a Combat Style</label></p>'
   +(S.qStyleOn?fld("Style name",'<input type="text" value="'+esc(S.qStyleName)+'" placeholder="e.g. Pit Fighter" onchange="APP.set2(\'qStyleName\',this.value)">'):"")
   +(S.qStyleOn?combatStyleBuilderHTML({key:"style:quick",name:S.qStyleName||"Combat Style"}):"")
   +'</div>';
  h+='<p class="note">Customs and Native Tongue gain <b>+40%</b> each, irrespective of method, applied automatically below.</p>';
  if(!S.qProf.includes("Literacy"))h+=literacyLinksHTML();
  const rows=quickKeys().map(k=>rowFor(k,true)).filter(Boolean);
  h+='<div class="card"><h3>Allocate 100 points</h3>'
   +allocTable("quick",rows,100,5,15,"&ldquo;Distribute 100 points amongst the listed Standard Skills, the chosen Professional Skills, and the Combat Style (if selected)&hellip; each skill must receive a minimum of 5% and cannot receive more than 15%.&rdquo; &mdash; Character Creation Workbook")+'</div>';
  return h;
}

/* ---- step: magic ----
   The app has always had the magic skills but nothing to spend them on. This
   step is where a caster picks up actual magic. Folk Magic ships complete;
   the other four traditions ship as working mechanics with the content
   entered from the player's own rulebook (see the MAGIC block in data.js for
   why, at length). */
function stepMagic(){
  let h=head("Magic","Optional. If your character has a magic skill, this is where they get magic to use it on &mdash; picked here, then castable from Play Mode with the right skill rolled and the right cost deducted.");
  const mode=S.magic.startingReviewMode||"",reviewed=mode==="new"&&S.magic.startingReviewSignature===startingMagicReviewSignature();
  h+='<div class="card"><h3>Starting magic review</h3><label>Character status <select onchange="APP.startingMagicMode(this.value)"><option value="" '+(!mode?'selected':'')+'>Not specified</option><option value="new" '+(mode==='new'?'selected':'')+'>New character</option><option value="experienced" '+(mode==='experienced'?'selected':'')+'>Experienced character</option></select></label>'
   +(mode==='new'?'<p class="note">Review starting allowances, skill access, tradition and rank with the GM. Specialist or setting exceptions may apply. Existing entries are never removed. '+(reviewed?'GM review recorded for the current names and skills.':'GM review has not been recorded for the current names and skills.')+'</p><button type="button" class="chip" onclick="APP.startingMagicConfirm()">Record GM review / override</button>':mode==='experienced'?'<p class="note">Starting allowances are guidance; later abilities remain available for review with the GM.</p>':'<p class="note">Select a status to distinguish starting allowances from abilities learned later. Existing entries are preserved.</p>')+'</div>';
  const anyMagic=MAGIC_TRADITIONS.some(t=>traditionStatus(t).available);
  if(!anyMagic){
    h+='<div class="card"><h3>No magic skills yet</h3>'
     +'<p class="note">This character hasn&rsquo;t picked up any of the casting skills, so there&rsquo;s nothing to cast with. Magic skills are Professional Skills &mdash; take one on the Culture, Career, Bonus Skills or Quick Skills step and this page fills in:</p>'
     +'<table class="rt"><tr><th>Tradition</th><th>Casting skill</th><th>Also wants</th></tr>'
     +MAGIC_TRADITIONS.map(t=>'<tr><td>'+esc(t.label)+'</td><td>'+esc(t.castSkill)+'</td><td class="note">'
       +esc((TRADITION_SUPPORT[t.key]||[]).join(", ")||"—")+'</td></tr>').join("")+'</table>'
     +'<p class="note">Plenty of characters have no magic at all &mdash; skipping this step is a perfectly normal choice.</p></div>';
    return h;
  }
  MAGIC_TRADITIONS.forEach(t=>{
    const st=traditionStatus(t);
    if(!st.available)return;
    h+='<div class="card"><h3>'+esc(t.label)+' <span class="note">'+esc(t.castSkill)+' '+st.castPct+'%</span></h3>'
     +'<p class="note">'+esc(t.summary)+'</p>'
     +(st.support.length?'<p class="note">'+st.support.map(s=>esc(s.name)+": "+(s.has?s.pct+"%":"<i>not taken</i>")).join(" &middot; ")+'</p>':"")
     +'<div class="rulequote">'+esc(t.costRule)+'</div>';
    h+=t.key==="folk"?folkMagicPicker():knownMagicEditor(t);
    h+='</div>';
  });
  // Traditions whose skill the character lacks, listed compactly so the page
  // doesn't pretend the other four don't exist.
  const missing=MAGIC_TRADITIONS.filter(t=>!traditionStatus(t).available);
  if(missing.length){
    h+='<div class="card"><h3>Other traditions</h3><p class="note">Not available to this character &mdash; each needs its casting skill taken as a Professional Skill first: '
     +missing.map(t=>esc(t.label)+" ("+esc(t.castSkill)+")").join(" &middot; ")+'.</p></div>';
  }
  return h;
}
function folkMagicPicker(){
  const known=S.magic.folk;
  const pct=magicSkillPct("Folk Magic"),standard=pct==null?0:Math.ceil(Math.max(0,pct)/20);
  // D-4 (decisions.md, 2026-11-09): a specialist's one tenth rounds up.
  const specialist=pct==null?0:Math.ceil(Math.max(0,pct)/10);
  let h='<p class="note">Core pp.118, 121: starting characters normally know one spell per 20% (or part) of Folk Magic: '+standard+' at '+(pct==null?'no acquired skill':pct+'%')+'. A Folk Magic specialist career may start with one tenth of the skill, rounded up: '+specialist+' (D-4). The GM confirms the career counts as a specialist. Existing or later-learned spells are not removed.</p>'
   +'<div class="field"><label for="folkManualName">Add a GM-approved spell name</label><input id="folkManualName" type="text" maxlength="120"><button class="chip actionchip" onclick="APP.addFolkManual()">Add spell</button></div>'
   +(known.length?' <button class="chip" onclick="APP.clearFolk()">clear all</button>':"");
  const allSpells=allFolkSpells();
  h+='<div class="field"><label>Spells known ('+known.length+')</label><div class="choicechips">'
   +allSpells.map(s=>'<button class="chip '+(known.some(k=>k.name===s.n)?"on":"")+'" title="'
     +esc(s.t.join(", ")+" — "+s.d.slice(0,220)+(s.d.length>220?"…":""))+'" onclick="APP.toggleFolkSpell(\''+jsq(s.n)+'\')">'+esc(s.n)+(s.custom?' <i class="hbmark" title="Homebrew">&#9733;</i>':"")+'</button>').join("")
   +'</div></div>';
  if(known.length){
    h+='<div class="spelllist">'+known.map(k=>{
      const s=folkSpellByName(k.name);if(!s)return '<div class="spellrow"><div class="sh"><b>'+esc(k.name)+'</b><button class="chip" onclick="APP.toggleFolkSpell(\''+jsq(k.name)+'\')" aria-label="forget spell">&times;</button></div><div class="note">Player-recorded spell; consult the Core Rulebook and GM.</div></div>';
      return '<div class="spellrow"><div class="sh"><b>'+esc(magicLabel({tradition:"folk",name:k.name,spec:k.spec}))+'</b>'
       +s.t.map(tr=>'<span class="spelltrait" title="'+esc(MAGIC_TRAITS[tr]||"")+'">'+esc(tr)+'</span>').join("")
       +'<button class="chip" onclick="APP.toggleFolkSpell(\''+jsq(k.name)+'\')" aria-label="forget spell">&times;</button></div>'
       +(s.spec?'<div class="sspec"><input type="text" value="'+esc(k.spec)+'" placeholder="speciality: '+esc(s.spec)+'" onchange="APP.folkSpec(\''+jsq(k.name)+'\',this.value)"></div>':"")
       +'<div class="sd">'+esc(s.d)+(s.p?' <span class="rulesrc">(Core p.'+s.p+')</span>':'')+'</div></div>';
    }).join("")+'</div>';
  }
  h+='<p class="note rulesrc">Spells from Mythras Core pp.123&ndash;129. Your GM may add custom spells and decides which spells are available. Folk Magic chapter: Mythras Core pp.121&ndash;129.</p>'; 
  return h;
}
let DEVOTIONAL_MSG="";
// The cult select shows a pool only once the miracle's cult is confirmed and
// still matches it; a bare legacy pool index is not a confirmed choice.
function miracleCultChoice(m){
  const pi=theismPoolIndex(m);
  return pi!==null&&String(m.cult||"").trim()&&magicNameKey(m.cult)===magicNameKey(devotionalPool(pi).cult)?pi:null;
}
// MAG-N05: which Exhort skill a cult's miracles are requested with.
function exhortPoolEditor(p){
  const opts=exhortOptions(),key=exhortKeyForPool(p),pool=devotionalPool(p);
  if(opts.length<=1)return key?' <span class="note">Exhort '+finalPct(key)+'%</span>':'';
  return ' <label title="An app setting: Core does not require a separate Exhort for each cult (p.178).">Exhort used for this cult <select onchange="APP.poolExhort('+p+',this.value)"><option value="" '+(!pool.exhortKey?'selected':'')+'>'+(key&&!pool.exhortKey?'Matches the cult name':'Choose')+'</option>'
    +opts.map(o=>'<option value="'+esc(o.key)+'" '+(pool.exhortKey===o.key?'selected':'')+'>Exhort'+(o.spec?' ('+esc(o.spec)+')':'')+' '+finalPct(o.key)+'%</option>').join("")+'</select></label>';
}
// MAG-N02: choose the different spells a Combine casting joins, confirm they
// share target(s), and (with several schools) the Invocation skill to use.
function sorceryCombineEditor(m,i){
  let h="";const opts=invocationOptions();
  if(opts.length>1)h+='<label class="mnum">Invocation source<select aria-label="Invocation skill for this spell" onchange="APP.invocationSource('+i+',this.value)"><option value="">Choose</option>'
    +opts.map(o=>'<option value="'+esc(o.key)+'" '+(m.invocationKey===o.key?'selected':'')+'>Invocation ('+esc(o.spec||"unnamed")+') '+finalPct(o.key)+'%</option>').join("")+'</select></label>';
  const n=sorceryLevels(m).Combine||0;if(!n)return h;
  const others=S.magic.known.filter(x=>x.tradition==="sorcery"&&String(x.name||"").trim()&&magicNameKey(x.name)!==magicNameKey(m.name)).map(x=>String(x.name).trim());
  const chosen=Array.isArray(m.combinedSpells)?m.combinedSpells:[];
  for(let slot=0;slot<n;slot++)h+='<label class="mnum">Combined spell '+(slot+1)+'<select onchange="APP.combinedSpell('+i+','+slot+',this.value)"><option value="">Choose a different spell</option>'
    +[...new Set(others)].map(name=>'<option value="'+esc(name)+'" '+(chosen[slot]&&magicNameKey(chosen[slot])===magicNameKey(name)?'selected':'')+'>'+esc(name)+'</option>').join("")+'</select></label>';
  h+='<label class="mnum"><input type="checkbox" '+(m.combineSharedTargets?'checked':'')+' onchange="APP.combineTargets('+i+',this.checked)"> Combined spells share the same target(s)</label>';
  const err=sorceryCombineCheck(m);if(err)h+='<span class="warn">'+esc(err)+'</span>';
  return h;
}
// SO-C01 / TH-C02 (Core pp.118, 161, 179–181): starting, learned in play,
// reference only, or recorded before tracking. Learning spends the rolls.
function magicAcquisitionEditor(m,i){
  const theism=m.tradition==="theism",noun=theism?"miracle":"spell",a=m.acquired;
  let h='<div class="mshaping" role="group" aria-label="How this '+noun+' was acquired">';
  if(a==="learned"){
    const l=m.learning||{};
    h+='<span class="note">Learned in play'+(l.date?' on '+esc(l.date):'')+(l.source?' from '+esc(l.source):'')+' for '+(l.cost||MAGIC_LEARN_COST)+' Experience Rolls (Core p.118).</span>';
  }else{
    h+='<label class="mnum">Acquired<select aria-label="How this '+noun+' was acquired" onchange="APP.magicAcquired('+i+',this.value)">'
     +(a===""?'<option value="" selected>Choose</option>':'')
     +(a==="recorded"?'<option value="recorded" selected>Recorded before tracking</option>':'')
     +'<option value="starting" '+(a==="starting"?'selected':'')+'>Starting ability</option>'
     +'<option value="reference" '+(a==="reference"?'selected':'')+'>Reference only (not castable)</option></select></label>';
    if(a==="recorded")h+='<span class="note">Saved before learning was tracked: usable, nothing charged. Review with your GM.</span>';
    if(theism&&a==="starting"&&m.startingGM)h+='<span class="note">Starting miracle beyond the Devotion allowance, GM approved (Core p.179).</span>';
    if(theism&&a===""){const pi=theismPoolIndex(m),al=pi===null?null:theismStartingAllowance(pi);
      if(al!=null)h+='<span class="note">Starting miracles for this cult: '+S.magic.known.filter(x=>x.tradition==="theism"&&x.acquired==="starting"&&theismPoolIndex(x)===pi).length+' / '+al+' (one per 20% Devotion, at a level your rank grants, Core p.179).</span>';}
    if(a===""||a==="reference"){
      const pi=theism?theismPoolIndex(m):null,cult=pi===null?"":devotionalPool(pi).cult||"";
      h+='<span class="note">'+(a===""?'Choose Starting ability for a new character&rsquo;s starting '+noun+'s. ':'')+'Learning a new '+noun+' in play takes '+MAGIC_LEARN_COST+' Experience Rolls and a month of study, from '+(theism?'the cult, at a rank that grants it':'a grimoire, school or teacher')+', with GM approval (Core p.118'+(theism?', pp.179–181':', p.161')+'). You have '+xpRollsAvailable()+'.</span>'
       +'<label class="mnum" style="flex:1 1 16em">'+(theism?'Taught by (cult or priest)':'Learned from (grimoire, school or teacher)')+'<input type="text" maxlength="160" style="width:100%;min-width:10em" id="magicLearnSrc'+i+'" value="'+esc(cult)+'"></label>'
       +'<label class="mnum"><input type="checkbox" id="magicLearnOk'+i+'"> GM confirms the month of study and approves</label>'
       +'<button type="button" class="chip" onclick="APP.magicLearn('+i+',document.getElementById(\'magicLearnSrc'+i+'\').value,document.getElementById(\'magicLearnOk'+i+'\').checked)">Learn ('+MAGIC_LEARN_COST+' Experience Rolls)</button>';
    }
  }
  if(MAGIC_LEARN_MSG&&MAGIC_LEARN_MSG.index===i)h+='<span class="warn" role="status">'+esc(MAGIC_LEARN_MSG.text)+'</span>';
  return h+'</div>';
}
function knownMagicEditor(t){
  const rows=S.magic.known.map((m,i)=>({m,i})).filter(x=>x.m.tradition===t.key);
  let h='<div class="reservednote">'+esc(t.contentNote)+'</div>';
  const abilitySkill=t.key==="theism"?"Devotion":t.castSkill;
  const skill=magicSkillPct(abilitySkill),starting=skill==null?null:Math.ceil(Math.max(0,skill)/20);
  const named=rows.filter(({m})=>String(m.name||"").trim()).length;
  const restriction={mysticism:'Starting mystics choose one path; talents must be available to a novice of that path (Core p.155).',sorcery:'Starting sorcerers choose one school and its source; starting spells come from that school (Core p.163).',theism:'Starting theists choose one cult; miracles must be available at their cult rank (Core p.179).',animism:'Confirm starting spirit access with your GM; recorded spirits may include encounters or spirits acquired later.'}[t.key]||'';
  h+='<p class="note rulesrc">Core p.118: a starting magician normally knows one relevant ability per 20% (or part) of '+esc(abilitySkill)+': '+(starting===null?'confirm the skill with your GM':starting+' at '+skill+'%')+'. '+esc(restriction)+' This is starting-character guidance, not a limit on experienced or imported characters; GM decisions and later learning are not tracked here.</p>';
  if(S.magic.startingReviewMode!=="experienced"&&t.key!=="animism"&&starting!==null&&named>starting)h+='<p class="note">'+named+' named abilities are recorded, more than the general starting allowance of '+starting+'. If this is a new character, review the choices with the GM; existing abilities are preserved.</p>';
  if(t.key==="sorcery"){
    const int=effectiveChars().INT;
    h+='<p class="note rulesrc">Core p.165: INT caps memorised spells. A sorcerer can maintain several spells but focus on only one Concentration spell at a time. Swapping memorised spells takes a week in seclusion. The GM tracks which recorded spells are memorised.</p>';
    if(Number.isInteger(int)&&named>int)h+='<p class="warn">This character has '+named+' named Sorcery entries and can memorise '+int+'. Confirm which spells are memorised before casting.</p>';
  }
  if(t.key==="theism"){
    const pow=Number(effectiveChars().POW),count=devotionalPoolCount();
    const devotions=acquiredProfs().filter(x=>x.name==="Devotion"&&x.spec);
    h+='<p class="note rulesrc">Core p.180: each cult has its own Devotional Pool, with its own rank limit. All pools together may hold at most POW'+(Number.isSafeInteger(pow)&&pow>=1?' ('+pow+')':'')+' Magic Points; now held: '+devotionalHeldTotal()+'. A miracle draws only on its own cult&rsquo;s pool, never on personal Magic Points or another cult&rsquo;s pool. Confirm fractional rounding with the GM.</p>';
    if(devotions.length)h+='<datalist id="devotionCults">'+devotions.map(x=>'<option value="'+esc(x.spec)+'">').join("")+'</datalist>';
    if(DEVOTIONAL_MSG)h+='<p class="warn" role="alert">'+esc(DEVOTIONAL_MSG)+'</p>';
    for(let p=0;p<count;p++){
      const pool=devotionalPool(p),limit=devotionalRankLimit(p);
      const dev=devotions.find(x=>pool.cult&&x.spec.toLowerCase()===pool.cult.toLowerCase());
      h+='<div class="magicrow devpool"><label>Cult <input type="text" maxlength="120" list="devotionCults" aria-label="Cult for pool '+(p+1)+'" placeholder="cult or god" value="'+esc(pool.cult)+'" onchange="APP.devotionalCult('+p+',this.value)"></label>'
       +(dev?' <span class="note">Devotion ('+esc(dev.spec)+') '+finalPct(dev.key)+'%</span>':(pool.cult&&devotions.length?' <span class="note">No Devotion skill names this cult yet.</span>':''))
       +exhortPoolEditor(p)
       +' <label>Rank for this pool <select onchange="APP.devotionalRank(this.value,'+p+')">'
       +[["","Not confirmed"],["lay","Lay Member"],["initiate","Initiate"],["acolyte","Acolyte"],["priest","Priest"],["highpriest","High Priest"]].map(([v,label])=>'<option value="'+v+'" '+(pool.rank===v?'selected':'')+'>'+label+'</option>').join("")+'</select></label>'
       +'<p class="note">'+(limit===null?'Rank limit not confirmed.':Number.isInteger(limit)?'Confirmed rank limit: '+limit+' points.':'Rank formula gives '+limit+' points; confirm rounding with your GM.')+'</p>'
       +(Number.isInteger(limit)&&pool.max>limit?'<p class="warn" role="alert">The recorded pool exceeds the confirmed rank limit. Existing points are preserved; review this with your GM.</p>':'')
       +'<div class="grid2">'
       +fld("Devotional Pool (Magic Points offered up)",'<input type="number" min="0" value="'+pool.max+'" onchange="APP.devotional(this.value,'+p+')">')
       +fld("Currently available",'<div class="agetotal">'+devotionalCur(p)+' / '+pool.max+'</div>')
       +'</div>'
       +(p>0?'<button type="button" class="chip" onclick="APP.removeDevotionalPool('+p+')">Remove this cult&rsquo;s pool</button>':'')
       +'</div>';
    }
    if(Number.isSafeInteger(pow)&&pow>=1&&devotionalHeldTotal()>pow)h+='<p class="warn" role="alert">The pools together hold more than POW. Points are preserved; miracles are blocked until you review them.</p>';
    if(count<MAX_DEVOTIONAL_POOLS)h+='<p><button type="button" class="chip" onclick="APP.addDevotionalPool()">+ add another cult&rsquo;s pool</button></p>';
  }
  if(t.key==="animism"){
    const x=boundSpiritFormula(),limit=boundSpiritLimit(),over=boundSpiritOverflow();
    h+='<p class="note rulesrc">Core pp.135–136: bound-spirit slots by rank are ¼, ½, ¾ or all of CHA. A spirit must first be acquired through a bargain or by winning Spirit Combat, with the GM, before it is bound. Ranks: Follower ¼, Spirit Worshipper ½, Shaman ¾, High Shaman all (p.136). If more are bound than the rank allows, the strongest break free; the GM decides which are strongest. The app does not round a fractional limit: your GM confirms it.</p>'
     +'<label>Animist rank <select onchange="APP.animistRank(this.value)">'+ANIMIST_RANK_LABEL.map(([v,l])=>'<option value="'+v+'" '+((S.magic.animistRank||"")===v?'selected':'')+'>'+esc(l)+'</option>').join("")+'</select></label>'
     +'<p class="note">'+(x==null?'Confirm the rank (and CHA) to see the bound-spirit limit.':Number.isInteger(x)?'Bound spirits: '+boundSpirits().length+' / '+x+'.':'The rank gives '+x+' bound spirits.')+'</p>'
     +(x!=null&&!Number.isInteger(x)?'<label class="mnum">GM-confirmed limit<input type="number" min="'+Math.floor(x)+'" max="'+Math.ceil(x)+'" value="'+(Number.isInteger(S.magic.boundLimitGM)?S.magic.boundLimitGM:'')+'" onchange="APP.boundLimitGM(this.value)"></label>'+(limit!=null?' <span class="note">Bound spirits: '+boundSpirits().length+' / '+limit+'.</span>':''):'');
    if(over.length)h+='<p class="warn" role="alert">'+boundSpirits().length+' spirits are bound but the limit is '+limit+': '+over.length+' must break free, the strongest first (Core p.136). Commands are blocked until this is resolved. Ask your GM which are strongest, then set those to &ldquo;Not bound&rdquo;. App suggestion (highest Intensity, then POW): '+esc(over.map(m=>m.name||"unnamed").join(", "))+'. <button type="button" class="chip" onclick="APP.releaseOverflowSpirits()">GM agrees: mark these free</button></p>';
  }
  if(t.key==="mysticism"){
    const lim=mysticismLimits(magicSkillPct("Mysticism"),magicSkillPct("Meditation"));
    h+='<p class="note rulesrc">Core pp.155–157: One preparation turn per Intensity. Individual Intensity ceiling: '+lim.individual+'; combined active Intensity ceiling: '+lim.combined+'. The book confirms 34% permits Intensity 2; other rounding boundaries require GM confirmation. Currently active: '+mysticismActiveTotal(S.magic.known)+' / '+lim.combined+'. Activation is a tracking marker only; casting and effects still require normal resolution. An active, learned Augment Skill Talent linked to a skill makes that skill one Grade easier per Intensity, Very Easy at most, after any harder Grades (Core pp.156–157).</p>';
    const pow=Number(effectiveChars().POW),practised=mysticismPractisedNames(S.magic.known);
    h+='<p class="note">Talents in practice: '+practised.length+(Number.isSafeInteger(pow)&&pow>0?' / '+Math.floor(pow/2)+' (half POW)':'')+(practised.length?' &middot; '+esc(practised.join(", ")):'')+'. Switching one for another needs the meditation and retraining in Core p.157, confirmed with your GM.</p>';
    if(MYSTIC_MSG)h+='<p class="warn" role="status">'+esc(MYSTIC_MSG)+'</p>';
    if((S.magic.talentSwaps||[]).length)h+='<details class="note"><summary>Practice changes ('+S.magic.talentSwaps.length+')</summary><ul>'
      +S.magic.talentSwaps.slice().reverse().map(x=>'<li>'+esc(x.date)+': '+(x.to?esc(x.from)+' &rarr; '+esc(x.to):'stopped practising '+esc(x.from))+'</li>').join("")+'</ul></details>';
  }
  h+=rows.map(({m,i})=>{
    let r='<div class="magicrow">'
     +'<input type="text" class="mname" value="'+esc(m.name)+'" placeholder="'+esc(t.key==="animism"?"spirit name":t.key==="theism"?"miracle name":t.key==="mysticism"?"talent name":"spell name")+'" onchange="APP.magicField('+i+',\'name\',this.value)">';
    (t.fields||[]).forEach(([f,label])=>{
      if((t.key==="theism"||t.key==="mysticism")&&f==="cost")return;
      r+='<label class="mnum">'+esc(label)+'<input type="number" min="0" value="'+(m[f]||0)+'" onchange="APP.magicField('+i+',\''+f+'\',this.value)"></label>';
    });
    if(t.key==="theism"){
      const det=theismDetails(m);
      r+='<label class="mnum">Miracle level<select onchange="APP.miracleLevel('+i+',this.value)"><option value="" '+(!m.miracleLevel?'selected':'')+'>Confirm with GM</option>'
       +[[1,"Initiate"],[2,"Acolyte"],[3,"Priest"]].map(([v,label])=>'<option value="'+v+'" '+(Number(m.miracleLevel)===v?'selected':'')+'>'+label+'</option>').join("")+'</select></label>'
       +'<label class="mnum">Instances<input type="number" min="1" max="100" value="'+(m.miracleInstances||1)+'" onchange="APP.miracleInstances('+i+',this.value)"></label>'
       +(devotionalPoolCount()>1?'<label class="mnum">Cult<select aria-label="Cult this miracle comes from" onchange="APP.miraclePool('+i+',this.value)"><option value="" '+(miracleCultChoice(m)===null?'selected':'')+'>Choose a cult</option>'
         +Array.from({length:devotionalPoolCount()},(_,p)=>'<option value="'+p+'" '+(miracleCultChoice(m)===p?'selected':'')+'>'+esc(devotionalPool(p).cult||devotionalPoolLabel(p))+'</option>').join("")+'</select></label>':'')
       +(()=>{const err=theismAssociationCheck(m);return err&&(devotionalPoolCount()>1||/level \d miracle|Confirm your rank/.test(err))?'<span class="warn">'+esc(err)+'</span>':'';})()
       +(det?'<span class="mcost">'+det.cost+' pool points · '+det.turns+' turns</span>':'<span class="warn">Confirm the miracle level with your GM before casting. Previously recorded cost: '+esc(String(m.cost||0))+'; preserved for review.</span>');
    }
    if(t.shaping){
      const c=sorceryCost(m),levels=sorceryLevels(m);
      r+='<div class="mshaping"><span class="note">Core pp.162, 165: Allocate up to '+(magicSkillPct("Shaping")==null?0:Math.ceil(Math.max(0,magicSkillPct("Shaping"))/10))+' Shaping points. The app rounds fractions up; the book confirms 47% gives 5 points, but other rounding boundaries need GM confirmation. Each altered component adds 1 MP and 1 turn; each extra combined spell adds 1 MP and makes Invocation one grade harder. Combined spells must be different and share targets; use the lowest Invocation skill when sources differ.</span>'
       +t.shaping.map(sn=>'<label class="mnum">'+esc(sn)+'<input aria-label="'+esc(sn)+' Shaping points" type="number" min="0" max="100" value="'+(levels[sn]||0)+'" onchange="APP.shapingLevel('+i+',\''+jsq(sn)+'\',this.value)"></label>').join("")
       +(Number(m.combineExtra)>0?'<span class="warn">Legacy additional-spell count: '+esc(String(m.combineExtra))+'. Review before casting. <button type="button" onclick="APP.reviewLegacyCombine('+i+')">Use as Combine points</button></span>':'')
       +(Number(m.shapingLevels?.Intensity)>0||m.shapings?.includes("Intensity")?'<span class="warn">Legacy Intensity Shaping: '+esc(String(m.shapingLevels?.Intensity||1))+' points. Review with the GM; Intensity is not a Core Shaping component. <button type="button" onclick="APP.clearLegacyIntensity('+i+')">Remove legacy value</button></span>':'')
       +'<span class="mcost">'+c.mp+' MP &middot; '+c.turns+' turn'+(c.turns>1?"s":"")+' to cast · '+c.shapingPoints+' Shaping points</span>'
       +sorceryCombineEditor(m,i)+'</div>';
    }
    if(t.key==="animism"){
      r+='<label class="mnum">Spirit Intensity<input type="number" min="1" max="100" value="'+(m.intensity||1)+'" onchange="APP.magicField('+i+',\'intensity\',this.value)"></label>'
       +'<label class="mnum">Binding status<select aria-label="Spirit binding status" onchange="APP.spiritStatus('+i+',this.value)">'
       +'<option value="unbound" '+(m.spiritStatus!=="bound"?'selected':'')+'>Not bound / unconfirmed</option>'
       +'<option value="bound" '+(m.spiritStatus==="bound"?'selected':'')+'>Bound (GM confirmed)</option></select></label>'
       +'<label class="mnum">Acquired by<select aria-label="How the spirit was acquired" onchange="APP.spiritAcquired('+i+',this.value)">'
       +[["","Not recorded"],["bargain","Bargain (GM confirmed)"],["combat","Won Spirit Combat (GM confirmed)"]].map(([v,l])=>'<option value="'+v+'" '+((m.spiritAcquired||"")===v?'selected':'')+'>'+l+'</option>').join("")+'</select></label>'
       +(m.spiritStatus==="bound"&&!m.spiritAcquired?'<span class="note">Bound before acquisition was recorded; kept as bound. Record how it was acquired.</span>':'');
      r+='<label class="mnum">Spirit contact<select onchange="APP.spiritSelect('+i+',\'spiritContact\',this.value)">'
       +["unknown","located","contacted"].map(v=>'<option value="'+v+'" '+(m.spiritContact===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
       +'<label class="mnum">Attitude<select onchange="APP.spiritSelect('+i+',\'spiritAttitude\',this.value)">'
       +["friendly","neutral","hostile"].map(v=>'<option value="'+v+'" '+(m.spiritAttitude===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
       +'<label class="mnum">Binding vessel (GM confirmed)<select onchange="APP.spiritSelect('+i+',\'bindingType\',this.value)">'
       +["none","fetish","location","creature"].map(v=>'<option value="'+v+'" '+(m.bindingType===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
       +'<label class="mnum">Spirit current MP (manual)<input type="number" min="0" max="999" placeholder="not tracked" value="'+(Number.isInteger(m.spiritMP)?m.spiritMP:'')+'" onchange="APP.spiritMP('+i+',this.value)"></label>'
       +'<label class="mnum">Negotiation / spirit combat notes<input type="text" maxlength="800" value="'+esc(m.spiritCombatNote||'')+'" onchange="APP.spiritCombatNote('+i+',this.value)"></label>'
       +'<p class="note rulesrc">Core pp.131, 134–139: Spirit POW is required to command a bound spirit; it cannot exceed three times your Binding critical range. Locating, negotiation, binding and spirit combat have separate prerequisites. Recording a contact or vessel does not automatically bind the spirit.</p>';
    }
    if(t.key==="mysticism"){
      const details=mysticismDetails(m);
      r+='<label class="mnum">Talent category<select onchange="APP.talentCategory('+i+',this.value)"><option value="" '+(!m.talentCategory?'selected':'')+'>Confirm with GM</option>'
       +[["augment","Augment skill"],["invoke","Invoke trait"],["enhance","Enhance attribute"]].map(([v,label])=>'<option value="'+v+'" '+(m.talentCategory===v?'selected':'')+'>'+label+'</option>').join("")+'</select></label>'
       +(details?'<span class="mcost">'+details.cost+' MP base cost</span>':'<span class="warn">Select a category and valid Intensity before casting. Invoke traits use Intensity 1. Previously recorded cost: '+esc(String(m.cost??"not recorded"))+'; preserved for review.</span>');
      if(m.talentCategory==="augment"){
        const opts=allEntries(),linked=m.augmentSkill,missing=linked&&!opts.some(e=>e.key===linked);
        r+='<label class="mnum">Augments skill<select aria-label="Skill this Talent augments" onchange="APP.talentAugmentSkill('+i+',this.value)"><option value="">Not linked (GM applies it)</option>'
         +opts.map(e=>'<option value="'+esc(e.key)+'" '+(linked===e.key?'selected':'')+'>'+esc(e.label)+'</option>').join("")
         +(missing?'<option value="'+esc(linked)+'" selected>'+esc(linked)+' (skill not found)</option>':'')+'</select></label>';
      }
      r+='<label class="mnum"><input type="checkbox" '+(m.talentLearned?'checked':'')+' onchange="APP.talentLearned('+i+',this.checked)"> Learned / practised (GM confirmed)</label>';
      if(TALENT_SWAP===i&&!m.talentLearned){
        r+='<div class="mshaping" role="group" aria-label="Switch Talents in practice"><span class="note">Core p.157: at the half-POW limit a new Talent can only replace one in practice, after the meditation and retraining the GM confirms. The replaced Talent stays recorded.</span>'
         +'<label class="mnum">Replaces<select id="talentSwapFrom'+i+'"><option value="">Choose</option>'+mysticismPractisedNames(S.magic.known).map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join("")+'</select></label>'
         +'<label class="mnum"><input type="checkbox" id="talentSwapOk'+i+'"> GM confirms the retraining is done</label>'
         +'<button type="button" class="chip" onclick="APP.talentSwap('+i+',document.getElementById(\'talentSwapFrom'+i+'\').value,document.getElementById(\'talentSwapOk'+i+'\').checked)">Switch Talents</button>'
         +'<button type="button" class="chip" onclick="APP.talentSwapCancel()">Cancel</button></div>';
      }
      r+='<label class="mnum">Duration (turns; 0 = GM)<input type="number" min="0" max="9999" value="'+(m.durationTurns||0)+'" onchange="APP.talentDuration('+i+',this.value)"></label>'
       +'<button class="chip '+(m.active?'on':'')+'" onclick="APP.toggleTalent('+i+')">'+(m.active?'Active — end Talent':'Mark active')+'</button>'
       +(m.active&&m.durationTurns>0?'<span class="mcost">'+(m.remainingTurns||0)+' turns left</span><button class="chip" onclick="APP.talentTurn('+i+')">Advance 1 turn</button>':'');
    }
    if(magicTracksAcquisition(m))r+=magicAcquisitionEditor(m,i);
    r+='<button class="chip mdel" onpointerdown="APP.delMagic('+i+')" onclick="APP.delMagic('+i+')" aria-label="remove">&times;</button>'
     +'<textarea class="mnotes" rows="2" placeholder="effect / notes from your rulebook" onchange="APP.magicField('+i+',\'notes\',this.value)">'+esc(m.notes||"")+'</textarea>'
     +'</div>';
    return r;
  }).join("");
  const noun=t.key==="animism"?"spirit":t.key==="theism"?"Miracle":t.key==="mysticism"?"Talent":"spell";
  h+='<p><button class="chip actionchip" onpointerdown="APP.addMagic(\''+t.key+'\')" onclick="APP.addMagic(\''+t.key+'\')">+ add '+noun+'</button></p>';
  return h;
}
/* ---- step: Core Community (Core pp.21–25) ---- */
function stepCommunity(){
  const c=S.community||{connections:[]};
  let h=head("Community & Connections","Mythras Core, pp.21–25: develop your family, personal ties and resources. These are narrative records, not automatic bonuses. You can leave sections blank and develop them during play.");
  h+='<div class="card"><h3>Family & community</h3>'
    +'<p class="note">Roll any optional Core p.25 table, or agree on your background with the GM. Results are saved below; use them to develop your notes and named connections. Enemies/rivals and contacts/allies from reputation are choices to settle with the GM.</p>';
  for(const [key,label] of Object.entries(FAMILY_TABLES)){
    const r=c.rolls?.[key];
    h+='<div style="margin-bottom:10px"><button class="chip" onpointerdown="APP.rollFamily(\''+key+'\')" onclick="APP.rollFamily(\''+key+'\')">'+(r?'Reroll ':'Roll ')+label.toLowerCase()+'</button>';
    if(r)h+='<p class="note">'+esc(familyRollLines({rolls:{[key]:r}})[0])+'</p>';
    h+='</div>';
  }
  for(const [key,label,placeholder] of [
    ["family","Family / household","Family members, home, lineage"],
    ["parents","Parents","Family status or d100 result"],
    ["siblings","Siblings","Names or number of siblings"],
    ["reputation","Family reputation","Reputation, allies, family history"],
    ["resources","Background resources","Mounts, lodging, retainers or other available support"]
  ])h+=fld(label,'<input type="text" value="'+esc(c[key]||'')+'" placeholder="'+esc(placeholder)+'" onchange="APP.communityField(\''+key+'\',this.value)">');
  h+='<hr><h3>Marriage &amp; children (optional)</h3><p class="note">Core p.23: agree on these details with the GM, or roll marital status against base Influence (CHA × 2). For a married character, you may roll 1d4−1 children and their ages. For a Middle Aged or older parent, child ages use the next younger Core age category. Develop the relationship and any identical-age siblings with the GM.</p>'
    +'<button class="chip" onpointerdown="APP.rollHousehold(\'marriage\')" onclick="APP.rollHousehold(\'marriage\')" '+(!charsReady()?'disabled':'')+'>'+(c.marriageRoll?'Reroll':'Roll')+' marital status</button> '
    +'<button class="chip" onpointerdown="APP.rollHousehold(\'children\')" onclick="APP.rollHousehold(\'children\')">'+(c.childrenRoll?'Reroll':'Roll')+' children (married character)</button>';
  for(const line of householdRollLines(c))h+='<p class="note">'+esc(line)+'</p>';
  h+=fld('Marriage / children notes','<input type="text" value="'+esc(c.household||'')+'" placeholder="Agreed household details, names and relationships" onchange="APP.communityField(\'household\',this.value)">');
  h+='</div><div class="card"><h3>Allies, Contacts, Rivals & Enemies</h3>'
    +'<p class="note">Core p.22 distinguishes allies who actively help, contacts who might help, rivals who compete, and enemies who mean harm. Describe people or organisations without assigning mechanical bonuses.</p>';
  (c.connections||[]).forEach((x,i)=>{
    h+='<div style="border:1px solid var(--line-soft);border-radius:6px;padding:10px;margin-bottom:8px">'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap">'
      +'<select aria-label="Relationship type" onchange="APP.communityConnection('+i+',\'type\',this.value)">'
      +["Ally","Contact","Rival","Enemy"].map(t=>'<option value="'+t+'" '+(x.type===t?'selected':'')+'>'+t+'</option>').join('')+'</select>'
      +'<input type="text" aria-label="Name" style="flex:1;min-width:140px" maxlength="160" value="'+esc(x.name||'')+'" placeholder="Person or organisation" onchange="APP.communityConnection('+i+',\'name\',this.value)">'
      +'<button class="chip" onpointerdown="APP.communityRemove('+i+')" onclick="APP.communityRemove('+i+')">remove</button></div>'
      +'<input type="text" aria-label="Relationship notes" style="width:100%;margin-top:8px" value="'+esc(x.notes||'')+'" placeholder="How you know them, what they want" onchange="APP.communityConnection('+i+',\'notes\',this.value)">'
      +'</div>';
  });
  h+='<button class="chip" onpointerdown="APP.communityAdd()" onclick="APP.communityAdd()">+ Add a connection</button></div>';
  h+='<div class="card"><h3>Why this party?</h3>'
    +'<p class="note">Core p.22 suggests each character establish a relationship with another member of the party. If the group uses this option, Group Luck starts at 2 plus 1 per character with a personal connection. Track this shared pool with the GM; it is used when helping another character.</p>'
    +fld('Connection to a fellow PC','<input type="text" value="'+esc(c.partyTie||'')+'" placeholder="What brought your characters together?" onchange="APP.communityField(\'partyTie\',this.value)">')+'</div>';
  h+='<details class="card"><summary>Cults and brotherhoods (Core pp.196–199)</summary>'
    +'<p class="note">New members normally enter at Common rank after demonstrating suitability. Compatible groups can share a Common member. Dedicated membership usually takes a full-time commitment. The organisation decides promotion, even when a character meets the suggested requirements.</p>'
    +'<p class="note">The GM confirms duties, access to training and magic, and actual prices. These are the Core training guidelines.</p>'
    +'<table class="rt"><thead><tr><th scope="col">Rank</th><th scope="col">Suggested training discount</th></tr></thead><tbody>'
    +CULT_TIERS.map((tier,i)=>'<tr><th scope="row">'+esc(tier)+'</th><td>'+CULT_TIER_TRAINING_DISCOUNT[i]+'%</td></tr>').join("")
    +'</tbody></table></details>';
  return h;
}
/* ---- step: cult & community ---- */
function stepCult(){
  let h=head("Cult & Community","Optional: record a religious cult, order, guild or community affiliation. The Forge archetypes supply a skill and a Passion suggestion. Confirm the actual benefits and any magic access with your GM.");
  h+='<p class="note rulesrc">Core pp.196–199: new members normally enter at Common rank after demonstrating suitability. Common membership can coexist across compatible groups. Dedicated membership usually takes a full-time commitment. Promotion requires the organisation’s approval, even when the character meets the suggested thresholds. Forge tracks one affiliation.</p>';
  h+='<div class="pickgrid">'+CULT_ARCHETYPES.map(a=>'<button class="pick '+(S.cultMembership.archetype===a.key?"on":"")+'" onclick="APP.pickCult(\''+a.key+'\')"><span class="pn">'+esc(a.name)+'</span><div class="pd">'+esc(a.blurb)+' &mdash; '+esc(cultOrgType(a).label)+'</div></button>').join("")+'</div>';
  if(!S.cultMembership.archetype){
    h+='<p class="note">No affiliation selected &mdash; that&rsquo;s a fine choice for plenty of characters. Pick an archetype above only if it fits the concept.</p>';
    return h+cultHistoryCard();
  }
  const a=cultArch(),c=S.cultMembership,tier=c.rank||0,promoted=cultPromoted();
  h+='<div class="card"><h3>Details</h3>'
   +fld("Name it for Sit&#39;ota (deity, order, town, clan &mdash; your call)",'<input type="text" value="'+esc(c.name)+'" placeholder="e.g. '+esc(a.name)+'" onchange="APP.cultField(\'name\',this.value)">')
   +fld(promoted?"Rank ("+esc(cultOrgType(a).label)+")":"Starting rank ("+esc(cultOrgType(a).label)+"; above Common needs the GM)",'<select '+(promoted?'disabled ':'')+'onchange="APP.cultField(\'rank\',this.value)">'+CULT_TIERS.map((t,i)=>'<option value="'+i+'" '+(tier===i?"selected":"")+'>'+esc(cultRankTitle(a,i))+' ('+t+')</option>').join("")+'</select>')
   +(c.startingRankGM&&!promoted?'<p class="note">GM-approved veteran starting rank.</p>':'')
   +'<p class="note" style="margin-top:6px">Grants access to <b>'+esc(a.skill)+'</b> ('+esc(c.name||a.name)+'), shown on the Sheet step under Magic/Professional skills. Confirm access to training and rank-restricted magic with the GM. The Core training guideline for this rank is <b>'+CULT_TIER_TRAINING_DISCOUNT[tier]+'%</b> off the price of training from the organisation (p.199); it never changes skill % or Experience Rolls.</p>'
   +'<p class="note" style="margin-top:6px"><b>Requirements for '+esc(cultRankTitle(a,tier))+':</b> '+CULT_TIER_REQUIREMENTS[tier]+'</p>'
   +'<p style="margin-top:8px"><button class="chip" onclick="APP.leaveCult()">Leave this organisation</button></p>'
   +'</div>';
  // OR-C01: promotion. The app checks the numbers; the GM decides.
  const chk=cultPromotionCheck();
  h+='<div class="card"><h3>Promotion</h3>'
   +'<p class="note rulesrc">Core pp.196–198: each rank needs years at the rank below and cult skills at a set level, sometimes a gift or service. Meeting them never promotes by itself: the organisation decides. Mark which skills your GM counts as this organisation&rsquo;s cult skills.</p>'
   +fld("Years at "+esc(cultRankTitle(a,tier)),'<input type="number" min="0" max="200" value="'+(c.rankYears||0)+'" onchange="APP.cultYears(this.value)">')
   +'<details class="note"><summary>Cult skills ('+(c.cultSkills||[]).length+' marked)</summary>'
   +'<div role="group" aria-label="Cult skills" class="pickgrid" style="grid-template-columns:repeat(auto-fill,minmax(13em,1fr))">'+allEntries().map(e=>'<label class="note"><input type="checkbox" '+((c.cultSkills||[]).includes(e.key)?'checked ':'')+'onchange="APP.cultSkill(\''+jsq(e.key)+'\',this.checked)"> '+esc(e.label)+' ('+finalPct(e.key)+'%)</label>').join("")+'</div></details>';
  if(chk&&chk.next){
    const r=chk.rule;
    h+='<p class="note"><b>Next: '+esc(cultRankTitle(a,chk.next))+'.</b> '+(chk.qualifying.length>=r.skills?'&#10003;':'&#10007;')+' '+chk.qualifying.length+' / '+r.skills+' cult skills at '+r.pct+'%+'
     +(r.years?' &middot; '+((c.rankYears||0)>=r.years?'&#10003;':'&#10007;')+' '+(c.rankYears||0)+' / '+r.years+' years':'')
     +(r.deed?' &middot; GM judges '+esc(r.deed):'')+'</p>'
     +'<label class="note"><input type="checkbox" id="cultPromoteOk"> The GM approves this promotion for the organisation</label> '
     +(chk.eligible?'':'<label class="note"><input type="checkbox" id="cultPromoteOverride"> GM override: promote without the numbers</label> ')
     +'<button type="button" class="chip" onclick="APP.cultPromote(document.getElementById(\'cultPromoteOk\').checked,!!document.getElementById(\'cultPromoteOverride\')?.checked)">Promote</button>';
  }else h+='<p class="note">Highest rank reached.</p>';
  if(CULT_MSG)h+='<p class="warn" role="status">'+esc(CULT_MSG)+'</p>';
  h+='</div>';
  h+=cultHistoryCard();
  return h;
}
// OR-C03: former organisations and the membership log.
function cultHistoryCard(){
  const former=S.cultFormer||[],log=S.cultMembership.history||[];
  if(!former.length&&!log.length)return '';
  let h='<div class="card"><h3>Membership history</h3>';
  if(former.length)h+='<p class="note">Former: '+former.map(f=>{const a=CULT_ARCHETYPES.find(x=>x.key===f.archetype);return esc(cultDisplayName(f))+' ('+esc(cultRankTitle(a,f.rank))+(f.left?', left '+esc(f.left):'')+')';}).join("; ")+'. Skills learned there stay; their training discounts and new miracles don&rsquo;t apply unless the GM approves rejoining or a replacement (Core pp.196–200).</p>';
  if(log.length)h+='<details class="note"><summary>Log ('+log.length+')</summary><ul>'+log.slice().reverse().map(x=>'<li>'+esc(x.date)+': '+esc(x.text)+'</li>').join("")+'</ul></details>';
  return h+'</div>';
}
/* ---- step: passions ---- */
function stepPassions(){
  let h=head("Passions","Optional but recommended: a Loyalty, a Love and a Hate. Choose the target type for each Passion; starting values depend on what it is aimed at.");
  h+='<div class="card">';
  if(!S.passions.length)h+='<p class="note">No passions yet &mdash; add one below'+(S.culture?', or start from your culture&rsquo;s suggestions':"")+'.</p>';
  S.passions.forEach((p,i)=>{
    const t=PASSION_TYPES[p.type]||PASSION_TYPES.org;
    h+='<div style="border:1px solid var(--line-soft);border-radius:6px;padding:10px;margin-bottom:8px">'
     +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'
     +'<input type="text" value="'+esc(p.name)+'" placeholder="e.g. Loyalty to Clan Chieftain" style="flex:1;min-width:180px" onchange="APP.pas('+i+',\'name\',this.value)">'
     +'<select onchange="APP.pas('+i+',\'type\',this.value)">'+Object.entries(PASSION_TYPES).map(([k,v])=>'<option value="'+k+'" '+(p.type===k?"selected":"")+'>'+v.label+'</option>').join("")+'</select>'
     +'<button class="chip" onpointerdown="APP.delPas('+i+')" onclick="APP.delPas('+i+')">remove</button></div>'
     +'<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-top:6px" class="note">'
     +'Formula: '+t.calc
     +(t.needs.includes("subjPOW")?' &nbsp;subject POW <input type="number" value="'+(p.subjPOW||"")+'" onchange="APP.pas('+i+',\'subjPOW\',this.value)">':"")
     +(t.needs.includes("subjCHA")?' &nbsp;subject CHA <input type="number" value="'+(p.subjCHA||"")+'" onchange="APP.pas('+i+',\'subjCHA\',this.value)">':"")
     +' &nbsp;&rarr; <b style="font-family:var(--mono);color:var(--bronze-hi)">'+passionVal(p)+'%</b>'
      +(passionVal(p)==="?"?' <span class="note">Enter the subject characteristics to calculate this Passion.</span>':"")+'</div>'
     +'<label class="note" style="display:block;margin-top:8px">GM-agreed starting percentage (optional; Core p.23) <input type="number" min="0" step="1" value="'+esc(p.startingOverride??'')+'" placeholder="Use formula" onchange="APP.pas('+i+',\'startingOverride\',this.value)"></label>'
     +(p.startingOverride!=null?'<p class="note">Starting override replaces the formula; earned Passion changes still apply. Clear it to use the formula.</p>':'')+'</div>';
  });
  h+='<p><button class="chip" onpointerdown="APP.addPas()" onclick="APP.addPas()">+ add passion</button>'
   +(S.culture?' <button class="chip" onclick="APP.pasFromCulture()">use '+S.culture+' suggestions</button>':"")
   +(S.cultMembership.archetype?' <button class="chip" onclick="APP.pasFromCult()">use '+esc(S.cultMembership.name||cultArch().name)+' suggestion</button>':"")+'</p></div>';
  return h;
}
function passionVal(p){
  const override=p.startingOverride;
  if(override!==null&&override!==undefined&&String(override).trim()!==""&&Number.isSafeInteger(Number(override))&&Number(override)>=0)return Number(override)+(Number(p.xpBonus)||0);
  if(!charsReady())return "?";const c=effectiveChars();
  const needs=PASSION_TYPES[p.type]?.needs||[];
  if(needs.some(key=>p[key]==null||String(p[key]).trim()===""||!Number.isFinite(Number(p[key]))||!Number.isInteger(Number(p[key]))||Number(p[key])<0))return "?";
  let base;
  switch(p.type){
   case "romantic":base=30+(+p.subjPOW||0)+(+p.subjCHA||0);break;
   case "platonic":case "averse":base=30+c.POW+(+p.subjCHA||0);break;
   case "org":case "place":case "concept":base=30+c.POW+c.INT;break;
   case "species":case "object":base=30+c.POW*2;break;
   default:base=30;
  }return base+(Number(p.xpBonus)||0);
}

/* ---- weapons & armour helpers ---- */
// No STR/DEX minimum mechanic exists for weapons in Mythras (an earlier
// pass fabricated one) — real weapon stats are Damage, Size, Reach, Combat
// Effects, ENC, the weapon's own AP/HP, Traits, Milieu and Cost, all now
// transcribed from the book (see the WEAPONS data-block comment above).
function weaponsEnc(){return S.gearWeapons.reduce((a,n)=>{const w=weaponByName(n);return a+(w?w.enc:0);},0);}
function weaponsCost(){return S.gearWeapons.reduce((a,n)=>{const w=weaponByName(n);return a+(w?w.cost:0);},0);}
// Armour Table (Core p.58) explicitly lists cost PER LOCATION and also
// total suit cost. ARMOR_MATERIALS stores the printed full-suit totals,
// so divide the suit cost by seven to recover the printed per-location
// cost. "Each Arm"/"Each Leg" selections represent two locations.
function armorNameAt(loc){const old=loc.includes("Arm")?"Each Arm":loc.includes("Leg")?"Each Leg":loc;return S.armor[loc]??S.armor[old]??"None";}
function armorCostAt(loc){const m=armorMaterialByName(armorNameAt(loc));
  const suitCost=parseFloat((m.suit||"0/0/0").split("/")[1])||0;
  return suitCost/7;}
function armorCostTotal(){return ARMOR_LOCATIONS.reduce((a,l)=>a+armorCostAt(l)*armorLocWeight(l),0);}
// Weapons + armour cost, auto-summed the same way gearEncTotal() already
// auto-sums ENC -- inventory items have no known price (they're free-text),
// so those still rely on S.money.spent for whatever the player manually
// adds on top.
function gearCostTotal(){return Math.round(weaponsCost()+armorCostTotal());}
// Worn armour counts at half its packed ENC value while worn; carried
// (unworn) armour counts full ENC (core rulebook, Encumbrance section,
// confirmed against page image). "Each Arm"/"Each Leg" are single pickers
// covering two physical locations apiece, so they're weighted x2 here to
// match the book's 7-location totals (Head, Chest, Abdomen, R/L Arm, R/L Leg).
function armorSubstanceAt(loc){
  const material=S.armorSubstance?.[loc];
  const construction=armorNameAt(loc);
  return construction!=="None"&&Object.hasOwn(ARMOR_MAP,construction)&&Object.hasOwn(MATERIAL_ENC_MULT,material)?material:"";
}
function armorDisplayName(loc){
  const material=armorSubstanceAt(loc);
  return armorNameAt(loc)+(material?" — "+material:"");
}
function armorPackedEncAt(loc){
  const construction=armorMaterialByName(armorNameAt(loc));
  return construction.encPerLoc*(MATERIAL_ENC_MULT[armorSubstanceAt(loc)]??1);
}
function armorEncAt(loc){return armorPackedEncAt(loc)*0.5;}
function armorLocWeight(loc){return (loc==="Each Arm"||loc==="Each Leg")?2:1;}
function armorEncTotal(){return ARMOR_LOCATIONS.reduce((a,l)=>a+armorEncAt(l)*armorLocWeight(l),0);}
function armorApAt(loc){const m=armorMaterialByName(armorNameAt(loc));return m.ap;}
function inventoryItemEnc(it){return it.wornClothing===true?0:(it.qty||0)*(it.enc||0);}
function inventoryEncTotal(){return S.inventory.reduce((a,it)=>a+inventoryItemEnc(it),0);}
function inventoryCostTotal(){return Math.round(S.inventory.reduce((a,it)=>a+(it.qty||0)*(it.cost||0),0)*100)/100;}
// Core p.77: twenty zero-ENC items count as one ENC. Count individual
// quantities across inventory and the equipped weapon list, not empty
// armour slots; a partial group is not yet a full ENC.
function zeroEncItemCount(){
  const inventory=S.inventory.reduce((a,it)=>a+((it.wornClothing!==true&&typeof it.name==="string"&&it.name.trim()&&it.enc!==null&&it.enc!==undefined&&it.enc!==""&&Number(it.enc)===0&&Number.isSafeInteger(Number(it.qty))&&Number(it.qty)>0)?Number(it.qty):0),0);
  const weapons=S.gearWeapons.reduce((a,n)=>{const w=weaponByName(n);return a+(w&&w.enc===0?1:0);},0);
  return inventory+weapons;
}
function gearEncTotal(){return inventoryEncTotal()+weaponsEnc()+armorEncTotal()+Math.floor(zeroEncItemCount()/20);}
// Armour Penalty to Initiative (core rulebook, p.58, confirmed against page
// image): sum the FULL (unhalved) ENC of every worn armour location, divide
// by 5, round up, subtract from Initiative Bonus. Worked example in the book:
// a full Plated Mail suit (ENC 6/location x 7 locations = 42) => 42/5 = 8.4,
// rounded up to 9 => Initiative Penalty -9.
function armourPenaltyToInit(){
  const total=ARMOR_LOCATIONS.reduce((a,l)=>a+armorPackedEncAt(l)*armorLocWeight(l),0);
  return total<=0?0:Math.ceil(total/5);
}
// Encumbrance (core rulebook, Encumbrance section, confirmed against page
// image): unencumbered up to STR x2. Over STR x2 ("Burdened"): skills using
// STR or DEX (including Combat Styles) are one Grade harder, Movement -2m,
// no sprinting, counts as Medium activity for Fatigue. Over STR x3
// ("Overloaded"): two Grades harder, Movement halved and walk-only, counts
// as Strenuous activity for Fatigue. STR x4 is a hard cap — cannot be
// carried at all, encumbered or not.
function encLimit(){return charsReady()?effectiveChars().STR*2:null;}
// `steps` is the number of Difficulty Grades this load actually costs a
// STR/DEX-based skill. It used to exist only inside the message string, which
// is why the penalty was displayed but never applied — engine.js's
// encGradeSteps() reads it now and feeds it straight into gradeForEntry().
function encStatus(){
  if(!charsReady())return null;
  const total=gearEncTotal(),lim=effectiveChars().STR*2,over=effectiveChars().STR*3,cap=effectiveChars().STR*4;
  if(total<=lim)return {level:"ok",steps:0,label:"Unencumbered",msg:"Within your unencumbered limit."};
  if(total<=over)return {level:"warn",steps:1,label:"Burdened",msg:"Burdened &mdash; over STR&times;2 ("+lim+"): STR/DEX-based skills (including Combat Styles) are one Grade harder, Movement -2m, no sprinting."};
  if(total<=cap)return {level:"bad",steps:2,label:"Overloaded",msg:"Overloaded &mdash; over STR&times;3 ("+over+"): STR/DEX-based skills are two Grades harder, Movement halved, walk-only."};
  return {level:"bad",steps:2,label:"Over the hard cap",msg:"Over the STR&times;4 hard cap ("+cap+") &mdash; this much cannot physically be carried, per the book. Penalties shown are Overloaded&rsquo;s; the book simply does not allow this load at all."};
}
// Shows the encumbrance penalty as applied numbers rather than as a sentence
// describing a penalty that used to never happen: which skills are affected,
// what Grade they now roll at, and what the load does to Movement.
function encEffectPanel(){
  const st=encStatus();if(!st||st.level==="ok")return "";
  const affected=allEntries().filter(e=>skillUsesStrDex(e.key));
  const sample=affected.slice(0,6).map(e=>{
    const g=gradedPct(e.key,finalPct(e.key));
    return '<tr><td>'+esc(e.label)+'</td><td class="num">'+finalPct(e.key)+'%</td>'
      +'<td class="num">'+(g.pct===null?GRADE_LABEL[g.grade]:g.pct+"%")+'</td>'
      +'<td>'+GRADE_LABEL[g.grade]+'</td></tr>';}).join("");
  const r=moveRate();
  return '<div class="encfx"><b>Applied now:</b> '+affected.length+' STR/DEX-based skill'+(affected.length===1?"":"s")
   +' (Combat Styles included) roll at <b>'+GRADE_LABEL[gradeForEntry("std:Athletics")]+'</b>'
   +' &middot; Movement <b>'+r.m+'m</b>'+(r.noSprint?" (no sprinting)":"")+(r.walkOnly?" (walk only)":"")
   +'<table class="rt"><tr><th>Skill</th><th class="num">Base</th><th class="num">Encumbered</th><th>Grade</th></tr>'+sample+'</table>'
   +(affected.length>6?'<p class="note">&hellip;and '+(affected.length-6)+' more &mdash; every STR/DEX skill on the sheet now shows the reduced figure.</p>':"")
   +'</div>';
}
/* ---- step: money & gear ---- */
function baseMult(){
  if(S.creationMode==="quick")return S.money.quickMult||0;
  return S.culture&&Object.hasOwn(CULTURES,S.culture)?CULTURES[S.culture].money:0;
}
function baseStartingMoney(){const base=S.money.dice.reduce((a,b)=>a+b,0);
  return base*baseMult()*(S.money.mod||1);}
function moneyTotal(){return baseStartingMoney()+(S.money.eventAdjustment??0);}
// Total silver spent: auto-summed weapon/armour cost plus whatever's in
// S.money.spent (miscellaneous spending). Every "remaining silver" display
// in the app (ledger, Play Mode, sheet export) should read through this
// rather than re-deriving it, now that gear cost isn't purely manual.
function moneySpentTotal(){return gearCostTotal()+inventoryCostTotal()+(S.money.spent||0);}
function moneyRemaining(){return moneyTotal()-moneySpentTotal();}
function equipmentReference(){
  // Mythras Core p.64. These tables describe crew-operated gear and transport.
  const siege=CORE_SIEGE,vehicles=CORE_VEHICLES;
  const table=(caption,headers,rows)=>'<div class="pm-tablewrap"><table class="rt"><caption>'+caption+'</caption><thead><tr>'
    +headers.map(label=>'<th scope="col">'+label+'</th>').join("")+'</tr></thead><tbody>'
    +rows.map(([name,...values])=>'<tr><th scope="row">'+name+'</th>'+values.map(value=>'<td>'+value+'</td>').join("")+'</tr>').join("")
    +'</tbody></table></div>';
  return '<details class="card"><summary>Equipment reference and GM procedures</summary>'
    +'<h3>Ammunition and ordinary gear</h3><p>Core p.62 bundles: arrows 12 for 4 sp, quarrels 12 for 3 sp, sling bullets 20 for 1 sp, blowgun darts 6 for 2 sp, thrown darts 12 for 2 sp. Enter bundles as Inventory items using GM-approved ENC. For ordinary gear, services and upkeep, use the prices on pp.54–61 and apply local availability.</p>'
    +table("Siege weapons (Core p.64)",["Weapon","Damage","Range (m)","Load (rounds)","Crew min / max","Effects","AP / HP","Milieu","sp"],siege)
    +'<p>Siege projectiles are Beyond Enormous. Use effective and long ranges, and reduce loading by one Combat Round per crew member above the minimum, up to the listed maximum. Resolve shots and fortification damage with the GM (p.62).</p>'
    +table("Vehicles (Core p.64)",["Vehicle","Occupants","Cargo ENC","Draw","Milieu","sp"],vehicles)
    +'<p>Occupants include the driver. For animal-drawn transport, full draw gives the animals’ normal movement. With fewer animals, scale movement by the fraction of the listed draw. Sedan chairs and palanquins use human carriers (pp.62, 64). Track vehicle cargo separately from character ENC.</p>'
    +'<h3>Encumbrance exceptions</h3><p>Core p.77 excludes worn everyday clothing. List spare clothing and packed armour at their full carried ENC. For equipment proportionally sized for another species, enter the GM-adjusted values using average species SIZ divided by 13. Use the optional item-count method at the table if your group uses it.</p>'
    +'<h3>Manufacture and repair</h3><p>Use the applicable Craft, Engineering or Mechanisms skill. The GM sets the Task Round duration and decides whether the work is possible. Core p.65 lists Hopeless without tools, Herculean with improvised tools, and Formidable with poor or incomplete tools or missing key resources.</p>'
    +'<p>Per Task Round, critical adds 50%, success adds 25%, failure adds 0%, and fumble subtracts 25%. At 100% the result is acceptable. Use the quality and enhancement rules on pp.66–67 for substandard work, enhancements earned within four rounds and optional refinement. Track the result with the GM.</p>'
    +'<p>Use Additional silver spent for off-character purchases if they come out of these funds. The reference does not add cargo or crew equipment to personal ENC.</p></details>';
}
function stepMoney(){
  const mult=S.creationMode==="quick"?S.money.quickMult:(S.culture?CULTURES[S.culture].money:null);
  let h=head("Money & Gear","Starting silver comes from culture and social class; weapon and armour cost is totalled automatically as you pick gear. Encumbrance is calculated automatically; excessive load and the STR&times;4 carrying limit are validated before completion.");
  h+='<div class="card"><h3>Starting money</h3>'
   +'<div class="rulequote">&ldquo;Barbarians: 4d6 &times;50 &middot; Civilised: 4d6 &times;75 &middot; Nomadic: 4d6 &times;25 &middot; Primitive: 4d6 &times;10 silver pieces. Multiply the character&rsquo;s starting money by the Money Modifier to determine the available cash&hellip;&rdquo;</div>'
   +(S.creationMode==="quick"?fld("Money multiplier (no culture in Quick Character &mdash; pick one to match the concept, e.g. 50)",'<input type="number" value="'+mult+'" onchange="APP.mon(\'quickMult\',this.value)">'):"")
   +(mult===null?'<p class="warn">Pick a culture first &mdash; the multiplier depends on it.</p>':
   '<p><button class="chip" onclick="APP.rollMoney()">Roll 4d6</button> '
    +(S.money.dice.length?S.money.dice.map(v=>'<span class="dicechip">'+v+'</span>').join("")+' &times; '+mult+' &times; modifier':"")+'</p>'
   +(SOCIAL_CLASSES[S.culture]?fld("Social class (Culture &amp; Community, p.24)",'<select onchange="APP.pickSocialClass(this.value)"><option value="">&mdash; choose, or type your own below &mdash;</option>'
     +SOCIAL_CLASSES[S.culture].map(([nm,mod])=>'<option value="'+esc(nm)+'" '+(S.money.socialClass===nm?"selected":"")+'>'+esc(nm)+' (&times;'+mod+')</option>').join("")+'</select>'):"")
   +(SOCIAL_CLASSES[S.culture]?'<p><button class="chip" onclick="APP.rollSocialClass()">Roll social class (d100)</button> '+(S.money.classRoll&&S.money.classRoll.culture===S.culture&&S.money.classRoll.className===S.money.socialClass?'<span class="note">Rolled '+esc(String(S.money.classRoll.roll))+': '+esc(S.money.classRoll.className)+'.</span>':'')+'</p><p class="note">Core p.21: roll unless already determined; choosing or rerolling requires GM agreement. Background resources remain a GM decision.</p>':'')
   +'<div class="grid3" style="margin-top:8px">'
   +fld("Social class (free text, overrides the picker above)",'<input type="text" value="'+esc(S.money.socialClass)+'" placeholder="e.g. Freeman" onchange="APP.mon(\'socialClass\',this.value)">')
   +fld("Money modifier (from your social class table)",'<input type="number" step="any" value="'+S.money.mod+'" onchange="APP.mon(\'mod\',this.value)">')
   +fld("Additional silver spent (miscellaneous only; inventory costs below are automatic)",'<input type="number" step="any" value="'+S.money.spent+'" onchange="APP.mon(\'spent\',this.value)">')
   +'</div>'
   +(()=>{const gc=gearCostTotal(),ic=inventoryCostTotal(),extra=S.money.spent||0,spent=gc+ic+extra,total=moneyTotal(),remaining=total-spent,over=remaining<0;
     return (S.money.dice.length?'<p style="margin-top:6px">Starting money: <b style="font-family:var(--mono);color:var(--bronze-hi)">'+total+' sp</b>'
       +(S.money.eventAdjustment?' &nbsp;&middot;&nbsp;  includes '+S.money.eventAdjustment+' sp from background events':'')
       +' &nbsp;&middot;&nbsp; weapons &amp; armour: <b style="font-family:var(--mono)">'+gc+' sp</b>'+' &nbsp;&middot;&nbsp; inventory: <b style="font-family:var(--mono)">'+ic+' sp</b>'
       +(extra?' &nbsp;&middot;&nbsp; additional: <b style="font-family:var(--mono)">'+extra+' sp</b>':'')
       +' &nbsp;&middot;&nbsp; remaining: <b class="'+(over?"warn":"")+'" style="font-family:var(--mono)">'+remaining+' sp</b></p>':'')
     +(over?'<p class="warn" style="margin-top:4px">Over budget by '+(-remaining)+' sp &mdash; drop some gear or reduce additional spending before this step will pass.</p>':'');})()
   +'<p class="note">The 4d6 roll determines starting silver, not social class. The Core p.24 social-class tables use a separate d100 roll or GM-approved choice. Select a class above and check its modifier.</p>')
   +'</div>';
  h+='<div class="card"><h3>Weapons</h3><p class="note">One-Handed, Two-Handed, Shield and Ranged tables (Economics &amp; Equipment, pp.63&ndash;66). No weapon has a STR/DEX minimum in Mythras.</p>'
   +'<div class="choicechips">'+allWeapons().map(w=>'<button class="chip '+(S.gearWeapons.includes(w.name)?"on":"")+'" onclick="APP.toggleWeapon(\''+jsq(w.name)+'\')" title="'+esc(w.group+" · "+w.dmg+(w.group==="Ranged"?" · Range "+(w.range||"—")+" · Force "+w.reach+" · DM "+(w.dmgMod||"—")+" · Load "+(w.load??"—")+" · Impale "+(w.impaleSize||"—"):" · Size "+w.size+" · Reach "+w.reach)+" · "+w.effects+" · ENC "+w.enc+" · AP/HP "+w.apHp+(w.traits?" · "+w.traits:"")+" · "+w.cost+"sp")+'">'+esc(w.name)+(w.custom?' <i class="hbmark" title="Homebrew">&#9733;</i>':"")+'</button>').join("")+'</div>'
   +(S.gearWeapons.length?'<table class="alloc" style="margin-top:8px"><tr><th>Weapon</th><th>Damage</th><th>Reach</th><th>Effects</th><th class="num">ENC</th><th>AP/HP</th></tr>'
     +S.gearWeapons.map(n=>{const w=weaponByName(n);if(!w)return"";
       return '<tr><td>'+esc(w.name)+' <span class="note">('+esc(w.group)+')</span></td><td class="num">'+esc(w.dmg)+'</td><td>'+esc(w.reach)+'</td><td class="note">'+esc(w.effects)+'</td><td class="num">'+w.enc+'</td>'
        +'<td class="note">'+esc(w.apHp)+(w.group==="Ranged"?'<div class="note">Range '+esc(w.range||"—")+' · DM '+esc(w.dmgMod||"—")+' · Load '+esc(typeof w.load==="number"?String(w.load)+" AP":"—")+(w.impaleSize?' · Impale '+esc(w.impaleSize):'')+'</div>':'')+'</td></tr>';}).join("")+'</table>':"")
   +'</div>';
  h+='<div class="card"><h3>Armour</h3><p class="note">Armour Table (Economics &amp; Equipment, p.58). Armour Points (AP) reduce damage to that location; worn armour counts as half its packed ENC, and total worn ENC also reduces Initiative (see below).</p>'
   +'<div class="grid3">'+ARMOR_LOCATIONS.map(loc=>fld(loc,'<select onchange="APP.setArmor(\''+jsq(loc)+'\',this.value)">'
     +allArmorMaterialsFor(loc).map(m=>'<option value="'+esc(m.name)+'" '+(armorNameAt(loc)===m.name?"selected":"")+'>'+esc(m.name)+(m.custom?" ★":"")+' (AP '+m.ap+')</option>').join("")+'</select>')).join("")+'</div>'
   +'<p class="note">Set both limbs together:</p><div class="grid2">'+["Each Arm","Each Leg"].map(loc=>fld(loc,'<select onchange="APP.setArmor(\''+jsq(loc)+'\',this.value)"><option value="" selected disabled>Choose armour for both</option>'+allArmorMaterialsFor(loc).map(m=>'<option value="'+esc(m.name)+'">'+esc(m.name)+' (AP '+m.ap+')</option>').join("")+'</select>')).join("")+'</div>'
   +'<details'+(ARMOR_LOCATIONS.some(armorSubstanceAt)?' open':'')+'><summary>Armour material overrides (GM approved)</summary><p class="note">Core p.58. Choose a material when your GM confirms it is suitable for the construction. Changes apply to ENC and Initiative. Default uses the listed construction ENC.</p><div class="grid3">'
   +ARMOR_LOCATIONS.filter(loc=>armorNameAt(loc)!=="None"&&Object.hasOwn(ARMOR_MAP,armorNameAt(loc))).map(loc=>fld(loc+' material','<select onchange="APP.setArmorSubstance(\''+jsq(loc)+'\',this.value)"><option value="">Default</option>'
     +Object.entries(MATERIAL_ENC_MULT).map(([name,mult])=>'<option value="'+esc(name)+'" '+(armorSubstanceAt(loc)===name?'selected':'')+'>'+esc(name)+' (&times;'+mult+')</option>').join("")+'</select>')).join("")+'</div></details>'
   +'<p class="note" style="margin-top:6px">Armour ENC (worn, halved): <b style="font-family:var(--mono)">'+armorEncTotal()+'</b> &nbsp;&middot;&nbsp; Armour Penalty to Initiative: <b style="font-family:var(--mono)">-'+armourPenaltyToInit()+'</b></p></div>';
  h+='<div class="card"><h3>Inventory</h3><form onsubmit="event.preventDefault();APP.addCoreTool(this.elements.tool.value)"><label>Core tool <select name="tool" required><option value="">Choose a tool</option>'
   +CORE_TOOLS.map(([name,enc,cost],i)=>'<option value="'+i+'">'+esc(name)+' · '+enc+' ENC · '+cost+' sp</option>').join("")
   +'</select></label> <button class="chip" type="submit">Add tool</button></form><p class="note">Core pp.60–61. Confirm availability with the GM. Enter variable-price gear manually, including lockboxes (1–4 ENC, 75–250 sp). Mark only worn everyday clothing. Split worn and spare clothing into separate rows.</p><table class="alloc"><tr><th>Item</th><th class="num">Qty</th><th class="num">ENC each</th><th>Worn clothing</th><th class="num">sp each</th><th></th></tr>'
   +S.inventory.map((it,i)=>'<tr><td><input type="text" value="'+esc(it.name)+'" style="width:100%" onchange="APP.inv('+i+',\'name\',this.value)"></td>'
    +'<td class="num"><input type="number" value="'+it.qty+'" onchange="APP.inv('+i+',\'qty\',this.value)"></td>'
    +'<td class="num"><input type="number" min="0" step="0.5" value="'+it.enc+'" onchange="APP.inv('+i+',\'enc\',this.value)"></td>'
    +'<td><input type="checkbox" aria-label="Worn everyday clothing" '+(it.wornClothing===true?'checked':'')+' onchange="APP.inv('+i+',\'wornClothing\',this.checked)"></td>'
    +'<td class="num"><input type="number" min="0" step="0.01" value="'+(it.cost||0)+'" onchange="APP.inv('+i+',\'cost\',this.value)"></td>'
    +'<td><button class="chip" aria-label="remove item" onpointerdown="APP.invDel('+i+')" onclick="APP.invDel('+i+')">&times;</button></td></tr>').join("")
   +'</table><p style="margin-top:8px"><button class="chip" onpointerdown="APP.invAdd()" onclick="APP.invAdd()">+ add item</button> &nbsp;<span class="note">Inventory ENC: <b style="font-family:var(--mono)">'+inventoryEncTotal()+'</b> &nbsp;&middot;&nbsp; Total gear ENC (weapons + armour + inventory): <b style="font-family:var(--mono)">'+gearEncTotal()+'</b>'
   +(zeroEncItemCount()?' &nbsp;&middot;&nbsp; Zero-ENC items: '+zeroEncItemCount()+' ('+Math.floor(zeroEncItemCount()/20)+' ENC per complete group of 20)':'')
   +(encLimit()!==null?' &nbsp;&middot;&nbsp; Unencumbered limit (STR&times;2): <b style="font-family:var(--mono)">'+encLimit()+'</b>':"")+'</span>'
   +(encStatus()&&encStatus().level!=="ok"?'<p class="'+(encStatus().level==="bad"?"warn":"note")+'" style="margin-top:4px">'+encStatus().msg+'</p>'+encEffectPanel():"")+'</p></div>';
  return h+equipmentReference();
}
/* ---- step: sheet & export ---- */
// One key/value row for the dense sheet's small boxes (Player & Character,
// Background, Equipment, Money, etc). Value is expected pre-escaped/safe
// where it comes from esc() already; plain numbers pass through fine.
function mkv(k,v){return '<div class="mkv"><span>'+k+'</span><b>'+v+'</b></div>';}
// Small inline body-outline diagram for the Hit Locations box — seven dots
// (Head/Chest/Abdomen/R+L Arm/R+L Leg) each showing that location's current
// AP, echoing the dot-diagram most printed Mythras/BRP-family sheets use
// next to the Hit Location table.
function bodyDiagramSvg(){
  const pts=[["Head",30,9],["Chest",30,27],["Abdomen",30,43],
    ["Right Arm",13,29],["Left Arm",47,29],["Right Leg",22,70],["Left Leg",38,70]];
  return '<svg viewBox="0 0 60 90" class="mbodysvg" aria-hidden="true">'
   +pts.map(([lbl,x,y])=>{const ap=armorApAt(lbl);
     return '<circle cx="'+x+'" cy="'+y+'" r="7.5"><title>'+esc(lbl)+' — AP '+ap+'</title></circle>'
      +'<text x="'+x+'" y="'+(y+2.6)+'" text-anchor="middle">'+ap+'</text>';}).join("")
   +'</svg>';
}
