"use strict";
/* ================= COMBAT STYLE CREATOR =================
   Owner, 2026-12-26: "Emphasis on combat style creator", PC first. A
   full-width window over the character builder, in three parts: start from a
   ready-made style, compare and pick weapons, choose a trait. A live preview
   stays beside them.

   Saved data is unchanged: the same S.styleDefs[key] = {weapons, traits} and
   the same name fields, so older characters open as they were. The step
   itself shows a summary (combatStyleBuilderHTML, render.js) with the button
   that opens this window. CS below is window state only, never saved. */

/* Ready-made styles. The culture examples' NAMES are the ones each culture
   already listed; the weapons and trait in every set are the Forge's own
   suggestions, not rulebook text, and the window says so. The two marked
   core are the book's worked example, weapons and trait included (p.89). */
const CS_STARTERS=[
 {name:"Meerish Infantry",core:true,blurb:"Spear and big shield, shoulder to shoulder.",weapons:["Shortspear","Hoplite","Javelin"],trait:"Formation Fighting"},
 {name:"Meerish Slinger",core:true,blurb:"Slings on the run, with a sword for close work.",weapons:["Sling","Shortsword","Peltast"],trait:"Skirmishing"},
 {name:"Barbarian Fyrdman",culture:"Barbarian",blurb:"Farmer-soldier who stands in the shield line.",weapons:["Shortspear","Hatchet","Viking"],trait:"Shield Wall"},
 {name:"Berserker",culture:"Barbarian",blurb:"Big axe, loud voice, no shield.",weapons:["Great axe","Battleaxe","Hatchet"],trait:"Intimidating Scream"},
 {name:"Horse Eater",culture:"Barbarian",blurb:"Rides down other riders.",weapons:["Battleaxe","Shortspear","Target"],trait:"Mounted Combat"},
 {name:"Seaborne Reiver",culture:"Barbarian",blurb:"Fights on decks and beaches.",weapons:["Battleaxe","Broadsword","Viking"],trait:"Excellent Footwork"},
 {name:"Weapon Thegn",culture:"Barbarian",blurb:"A lord's sworn fighter, well armed.",weapons:["Broadsword","Battleaxe (2H)","Shortspear","Viking"],trait:"Shield Splitter"},
 {name:"Wolf Hunter",culture:"Barbarian",blurb:"Bow at range, spear up close.",weapons:["Longspear","Knife","Short bow"],trait:"Trained Beast"},
 {name:"Citizen Legionary",culture:"Civilised",blurb:"Drilled infantry behind a big shield.",weapons:["Shortsword","Javelin","Scutum"],trait:"Formation Fighting"},
 {name:"City-state Phalangite",culture:"Civilised",blurb:"Long spears in ranks.",weapons:["Shortspear","Shortsword","Hoplite"],trait:"Shield Wall"},
 {name:"Levied Archer",culture:"Civilised",blurb:"A bow, and a blade for emergencies.",weapons:["Short bow","Dagger"],trait:"Ranged Marksman"},
 {name:"Light Skirmisher",culture:"Civilised",blurb:"Throws, runs, throws again.",weapons:["Javelin","Shortsword","Peltast"],trait:"Skirmishing"},
 {name:"Street Thug",culture:"Civilised",blurb:"Alley weapons, used from behind.",weapons:["Club","Knife"],trait:"Knockout Blow"},
 {name:"Town Militia",culture:"Civilised",blurb:"Polearm on the wall, sidearm at the hip.",weapons:["Halberd / Poleaxe","Shortsword","Light crossbow"],trait:"Formation Fighting"},
 {name:"Camel Cavalry",culture:"Nomadic",blurb:"Fights from the saddle.",weapons:["Shortspear","Scimitar","Target"],trait:"Mounted Combat"},
 {name:"Feathered Death Flinger",culture:"Nomadic",blurb:"Darts and slings, always moving.",weapons:["Dart","Sling","Hatchet"],trait:"Skirmishing"},
 {name:"Horse Lord",culture:"Nomadic",blurb:"Horse archer with a sabre.",weapons:["Recurve bow","Sabre","Lance"],trait:"Mounted Combat"},
 {name:"Whale Hunter",culture:"Nomadic",blurb:"Barbed and thrown weapons, sure in the water.",weapons:["Trident","Trident (thrown)","Knife"],trait:"Water Combat"},
 {name:"Wheeled Warrior",culture:"Nomadic",blurb:"Fights from a moving chariot.",weapons:["Shortspear","Javelin","Short bow"],trait:"Chariot Fighting"},
 {name:"Wolf Runner",culture:"Nomadic",blurb:"Hunts on foot beside a pack.",weapons:["Shortspear","Hatchet","Javelin"],trait:"Trained Beast"},
 {name:"Flint Death Dealer",culture:"Primitive",blurb:"Silent, close, and quick.",weapons:["Knife","Hatchet","Blowgun"],trait:"Assassination"},
 {name:"Ghost Warrior",culture:"Primitive",blurb:"Fights in the dark.",weapons:["Club","Knife","Shortspear"],trait:"Blind Fighting"},
 {name:"Head Hunter",culture:"Primitive",blurb:"Heavy blows and a war cry.",weapons:["Great club","Hatchet","Knife"],trait:"Intimidating Scream"},
 {name:"Jaguar Brother",culture:"Primitive",blurb:"Springs in, strikes, slips away.",weapons:["Club","Knife","Shortspear"],trait:"Daredevil"},
 {name:"Jungle Savage",culture:"Primitive",blurb:"Blowgun and spear under the trees.",weapons:["Blowgun","Shortspear","Club"],trait:"Skirmishing"},
 {name:"Savannah Hunter",culture:"Primitive",blurb:"Thrown spears on open ground.",weapons:["Shortspear","Shortspear (thrown)","Knife"],trait:"Ranged Marksman"},
 {name:"Sword and Board",blurb:"The all-rounder: solid attack, solid defence.",weapons:["Broadsword","Mace","Heater"],trait:"Defensive Minded"},
 {name:"Duellist",blurb:"Long blade in one hand, parrying dagger in the other.",weapons:["Rapier","Main Gauche"],trait:"Do or Die"},
 {name:"Greatsword Fighter",blurb:"Reach and heavy damage, no shield.",weapons:["Greatsword","Longsword (2H)","Dagger"],trait:"Batter Aside"},
 {name:"Net Fighter",blurb:"Entangle them, then finish it.",weapons:["Net","Trident","Shortsword"],trait:"Mancatcher"},
 {name:"Knife in the Dark",blurb:"Small, hidden, and over quickly.",weapons:["Dagger","Knife","Garrotte"],trait:"Assassination"},
 {name:"Crossbowman",blurb:"One hard shot, then a blade.",weapons:["Light crossbow","Heavy crossbow","Shortsword"],trait:"Ranged Marksman"},
 {name:"Staff Fighter",blurb:"Long, defensive, and allowed in town.",weapons:["Quarterstaff","Club","Knife"],trait:"Defensive Minded"},
 {name:"Swashbuckler",blurb:"Swings in on a rope, blade first.",weapons:["Sabre","Buckler","Dagger"],trait:"Swashbuckling"},
];

/* What a trait needs from the style's weapons before it can do anything.
   Each line follows from the trait's own text; a trait not listed here works
   with any weapons. */
const csMelee=w=>w.group!=="Ranged";
const CS_TRAIT_NEEDS={
 "Assassination":{test:ws=>ws.some(w=>csMelee(w)&&w.size==="S"),need:"a Small weapon"},
 "Defensive Minded":{test:ws=>ws.some(weaponCanParry),need:"a weapon that can parry"},
 "Do or Die":{test:ws=>ws.filter(w=>w.group==="One-Handed").length>1,need:"two one-handed weapons"},
 "Ranged Marksman":{test:ws=>ws.some(w=>w.group==="Ranged"),need:"a ranged weapon"},
 "Shield Splitter":{test:ws=>ws.some(w=>csMelee(w)&&/axe|hatchet|club/i.test(w.name)),need:"a club or an axe"},
 "Shield Wall":{test:ws=>ws.some(w=>w.group==="Shield"),need:"a shield"},
 "Skirmishing":{test:ws=>ws.some(w=>w.group==="Ranged"),need:"a ranged weapon"},
 "Throw Weapons":{test:ws=>ws.some(w=>csMelee(w)&&w.group!=="Shield"),need:"a melee weapon"},
};
// Traits Play Mode acts on by itself; the rest are reminders for the table.
const CS_TRAITS_AUTOMATIC={"Assassination":"Play Mode offers Kill Silently with this style"};
// Core pp.87-88 suggests two to three weapons for a cult or school's style and
// three or four for a career's; broader styles (a whole weapon class, or
// everything) are a campaign choice. A style "may gain one or more traits"
// (p.88), which the GM grants (p.89). So above these the window says to ask
// the GM. It never blocks anything.
const CS_ASK_GM_WEAPONS=4,CS_ASK_GM_TRAITS=1;

const csFresh=()=>({key:null,tab:"All",find:"",traitFind:"",undo:null,msg:""});
let CS=csFresh();
const csWeapons=key=>styleDef(key).weapons.map(weaponByName).filter(Boolean);
const csHasNumbers=()=>charsReady();

function csName(key){
  if(key==="style:cult")return S.cultStyleName||"";
  if(key==="style:quick")return S.qStyleName||"";
  if(key==="style:hobby")return S.hobbySpec||"";
  const cs=S.carStyles[Number(key.slice(7))];return cs&&cs.name||"";
}
function csSetName(key,v){
  if(key==="style:cult")S.cultStyleName=v;
  else if(key==="style:quick")S.qStyleName=v;
  else if(key==="style:hobby")S.hobbySpec=v;
  else{const cs=S.carStyles[Number(key.slice(7))];if(cs)cs.name=v;}
}
// The step where this style's points are spent.
const csStep=key=>({"style:cult":"Culture","style:quick":"Quick Skills","style:hobby":"Bonus Skills"})[key]||"Career";

// Weapon damage with this character's Damage Modifier where the weapon uses it.
function csDamage(w){
  const dmg=String(w.dmg||"");
  if(!/\d/.test(dmg))return "—";
  if(!csHasNumbers()||(w.group==="Ranged"&&w.dmgMod!=="Y"))return dmg;
  const c=effectiveChars(),dm=String(dmCalc(c.STR,c.SIZ)).trim();
  return /^[+-]?0$/.test(dm)?dmg:dmg+(/^[+-]/.test(dm)?dm:"+"+dm);
}
const csEffects=w=>String(w.effects||"").split(/,\s*/).filter(e=>/[a-z]/i.test(e));

/* Things to know about the style as it stands. kind: "need" (unfinished),
   "gm" (unusual, ask first) or "tip". Advice only: nothing here blocks. */
function csAdvice(key){
  const d=styleDef(key),ws=csWeapons(key),out=[];
  if(!d.weapons.length)out.push({kind:"need",text:"Pick at least one weapon. The book suggests two to four for most styles (Core pp.87–88)."});
  if(d.weapons.length>CS_ASK_GM_WEAPONS)out.push({kind:"gm",text:d.weapons.length+" weapons. The book suggests two to four for most styles (Core pp.87–88). Broader ones depend on the campaign."});
  if(d.traits.length>CS_ASK_GM_TRAITS)out.push({kind:"gm",text:d.traits.length+" traits. A style may have more than one if your GM grants them (Core pp.88–89)."});
  if(ws.length&&!ws.some(weaponCanParry))out.push({kind:"tip",text:"Nothing here can parry. Up close you’d rely on Evade."});
  // Core pp.87, 284: avoid the same weapon in two styles.
  for(const s of stylesList())if(s.key!==key){
    const both=d.weapons.filter(n=>styleDef(s.key).weapons.includes(n));
    if(both.length)out.push({kind:"tip",text:both.join(" and ")+(both.length>1?" are":" is")+" also in "+(s.name||"another style")+". The book suggests not putting the same weapon in two styles (Core pp.87, 284)."});
  }
  for(const t of d.traits){
    const n=CS_TRAIT_NEEDS[t];
    if(n&&ws.length&&!n.test(ws))out.push({kind:"need",text:t+" does nothing yet: it needs "+n.need+"."});
    const def=COMBAT_TRAITS.find(x=>x.name===t);
    if(def&&/^Formation/.test(def.category))out.push({kind:"tip",text:t+" needs three or more fighters who all have it. Check with your party."});
  }
  return out;
}

/* Trying the style in The Pits: "" when it can, else why not. */
function csPitsBlock(key){
  if(!charsReady())return "Set your characteristics first, then you can try it in the Pits.";
  if(S.species==="creature")return "Creature characters can’t fight in the Pits yet.";
  if(!csName(key).trim())return "Name the style to try it in the Pits.";
  if(!csWeapons(key).some(w=>w.group!=="Shield"&&WEAPON_MAP[w.name]&&!practiceUnsupportedReason(w)))
    return "The Pits needs a melee weapon from this style.";
  return "";
}

/* ---- drawing ---- */
const CS_TABS=[["All","All"],["One-Handed","One-handed"],["Two-Handed","Two-handed"],["Shield","Shields"],["Ranged","Ranged"]];
function csStartersHTML(key){
  const mine=CS_STARTERS.filter(s=>s.culture&&s.culture===S.culture&&S.creationMode!=="quick");
  const core=CS_STARTERS.filter(s=>s.core),general=CS_STARTERS.filter(s=>!s.culture&&!s.core);
  const others=CS_STARTERS.filter(s=>s.culture&&!mine.includes(s));
  const card=s=>'<button type="button" class="cs-start" data-f="start:'+esc(s.name)+'" onclick="APP.csStart(\''+jsq(s.name)+'\')">'
    +'<b>'+esc(s.name)+'</b><span>'+esc(s.blurb)+'</span><small>'+esc(s.weapons.join(", "))+'</small><small class="cs-start-trait">'+esc(s.trait)+'</small></button>';
  const grid=list=>'<div class="cs-starts">'+list.map(card).join("")+'</div>';
  return '<section class="cs-sec"><h3><span>1</span>Start from a ready-made style <i>optional</i></h3>'
   +'<p class="cs-note">Choosing one fills in the weapons and trait, and you can change anything after. Sets are Forge suggestions unless marked as the rulebook’s.</p>'
   +(mine.length?'<h4>'+esc(S.culture)+' styles</h4>'+grid(mine):"")
   +'<h4>By how you want to fight</h4>'+grid(general)
   +'<h4>From the rulebook (Core p.89)</h4>'+grid(core)
   +'<details class="cs-more"'+(CS.more?" open":"")+' ontoggle="APP.csMore(this.open)"><summary>'+(mine.length?"Styles from other cultures":"Styles by culture")+' ('+others.length+')</summary>'+grid(others)+'</details></section>';
}
// act: the APP action a click runs. The Money & Gear shop (js/gear.js) shares these rows, with prices.
function csWeaponRow(w,on,act,cost){
  const ranged=w.group==="Ranged",reach=ranged?esc(w.range||"—")+" m":esc(REACH_NAME[w.reach]||w.reach||"—");
  const size=ranged?(w.size?esc(w.size)+" force":"—"):esc(({S:"Small",M:"Medium",L:"Large",H:"Huge",E:"Enormous"})[w.size]||w.size||"—");
  const extra=[w.group==="Shield"?String(w.traits||"").replace(/Ranged Parry/,"Parries missiles").replace(/Passive Blocks (\d+) locations/,"covers $1 locations"):w.traits,ranged&&Number(w.load)?"Load "+w.load:""].filter(Boolean).join(" · ");
  return '<tr class="'+(on?"on":"")+'" onclick="APP.'+act+'(\''+jsq(w.name)+'\')">'
   +'<td><button type="button" class="cs-check" role="checkbox" aria-checked="'+on+'" aria-label="'+esc(w.name)+'" data-f="w:'+esc(w.name)+'" onclick="event.stopPropagation();APP.'+act+'(\''+jsq(w.name)+'\')">'+(on?"✓":"")+'</button></td>'
   +'<th scope="row">'+esc(w.name)+(w.custom?' <i class="cs-hb">homebrew</i>':"")+(extra?'<small>'+esc(extra)+'</small>':"")+'</th>'
   +'<td class="num">'+esc(csDamage(w))+'</td><td>'+size+'</td><td>'+reach+'</td>'
   +'<td>'+(csEffects(w).map(esc).join(", ")||"—")+'</td><td class="num">'+esc(w.enc??"—")+'</td>'+(cost?'<td class="num">'+esc(w.cost??"—")+' sp</td>':"")+'</tr>';
}
const csWeaponHead=cost=>'<thead><tr><th><span class="cs-sr">Chosen</span></th><th>Weapon</th><th>Damage</th><th>Size</th><th>Reach / range</th><th>Special Effects</th><th>ENC</th>'+(cost?'<th>Cost</th>':'')+'</tr></thead>';
function csWeaponsShown(){
  const q=CS.find.trim().toLowerCase();
  return allWeapons().filter(w=>(CS.tab==="All"||w.group===CS.tab||(CS.tab==="Homebrew"&&w.custom))
    &&(!q||[w.name,w.effects,w.traits].join(" ").toLowerCase().includes(q)));
}
function csWeaponsHTML(key){
  const d=styleDef(key),list=csWeaponsShown(),tabs=CS_TABS.concat(allWeapons().some(w=>w.custom)?[["Homebrew","Homebrew"]]:[]);
  return '<section class="cs-sec"><h3><span>2</span>Pick your weapons <i>'+d.weapons.length+' chosen</i></h3>'
   +'<p class="cs-note">This is what your fighter is trained with. You still buy the weapons on the Money &amp; Gear step.</p>'
   +'<div class="cs-bar"><div class="cs-tabs" role="group" aria-label="Weapon type">'
   +tabs.map(([k,l])=>'<button type="button" data-f="tab:'+k+'" aria-pressed="'+(CS.tab===k)+'" onclick="APP.csTab(\''+k+'\')">'+l+'</button>').join("")+'</div>'
   +'<input type="search" data-f="find" aria-label="Search weapons" placeholder="Search name or effect, e.g. Impale" value="'+esc(CS.find)+'" oninput="APP.csFind(this.value)"></div>'
   +(list.length?'<div class="cs-tablewrap" data-scroll="weapons" tabindex="0" role="region" aria-label="Weapons"><table class="cs-table">'+csWeaponHead()+'<tbody>'
     +list.map(w=>csWeaponRow(w,d.weapons.includes(w.name),"csWeapon")).join("")+'</tbody></table></div>'
    :'<p class="cs-empty">No weapons match. Clear the search or pick another type.</p>')
   +(csHasNumbers()?'<p class="cs-note">Damage includes your Damage Modifier where the weapon uses it.</p>':"")
   +'</section>';
}
function csTraitsHTML(key){
  const d=styleDef(key),ws=csWeapons(key),q=CS.traitFind.trim().toLowerCase(),offered=offeredCombatTraits();
  const list=offered.filter(t=>!q||t.name.toLowerCase().includes(q)||(t.desc+" "+(t.note||"")).toLowerCase().includes(q));
  const saved=d.traits.filter(n=>!offered.some(t=>t.name===n));
  return '<section class="cs-sec"><h3><span>3</span>Choose a trait <i>'+d.traits.length+' chosen</i></h3>'
   +'<p class="cs-note">Your GM decides which trait a style gets, and it only works with that style’s weapons (Core pp.88–89). Most are reminders you apply at the table.</p>'
   +(saved.length?'<p class="cs-saved">Kept from an older version: '+saved.map(n=>'<button type="button" onclick="APP.csTrait(\''+jsq(n)+'\')">'+esc(n)+' (supplement) ×</button>').join(" ")+'</p>':"")
   +'<div class="cs-bar"><input type="search" data-f="traitfind" aria-label="Search traits" placeholder="Search the '+offered.length+' Core Combat Style Traits by name or effect" value="'+esc(CS.traitFind)+'" oninput="APP.csTraitFind(this.value)"></div>'
   +(list.length?'<div class="cs-traits">'+list.map(t=>{
     const on=d.traits.includes(t.name),n=CS_TRAIT_NEEDS[t.name],unmet=n&&ws.length&&!n.test(ws);
     return '<button type="button" class="cs-trait'+(on?" on":"")+(unmet?" unmet":"")+'" role="checkbox" aria-checked="'+on+'" data-f="t:'+esc(t.name)+'" onclick="APP.csTrait(\''+jsq(t.name)+'\')">'
      +'<b>'+esc(t.name)+(on?' <em>✓</em>':"")+'</b><span>'+esc(t.desc)+'</span>'+(t.note?'<small>'+esc(t.note)+'</small>':"")
      +(CS_TRAITS_AUTOMATIC[t.name]?'<small class="auto">Built in: '+esc(CS_TRAITS_AUTOMATIC[t.name])+'</small>':"")
      +(unmet?'<small class="need">Needs '+esc(n.need)+'</small>':"")+'</button>';}).join("")+'</div>'
    :'<p class="cs-empty">No traits match that search.</p>')+'</section>';
}
function csPreviewHTML(key){
  const d=styleDef(key),ws=csWeapons(key),name=csName(key).trim(),e=entryMap()[key],ready=csHasNumbers();
  const pct=ready&&e?finalPct(key):null,advice=csAdvice(key),block=csPitsBlock(key);
  const effects=[...new Set(ws.flatMap(csEffects))].sort();
  const label={need:"To do",gm:"Ask your GM",tip:"Good to know"};
  let h='<h3>'+(name?esc(name):"Your style")+'</h3>';
  h+=pct!==null?'<p class="cs-pct"><b>'+pct+'%</b><span>STR + DEX '+e.base+(pct-e.base?' + '+(pct-e.base)+' points':"")+'. Spend more on the '+csStep(key)+' step.</span></p>'
    :'<p class="cs-note">'+(ready?"Name the style to see its percentage.":"Set your characteristics to see its percentage.")+'</p>';
  h+='<h4>Your weapons</h4>'+(ws.length?'<ul class="cs-hands">'+ws.map(w=>{
    const ranged=w.group==="Ranged",acts=ranged?"Attack at range":w.group==="Shield"?"Parry and bash":weaponCanParry(w)?"Attack and parry":"Attack only";
    return '<li><b>'+esc(w.name)+'</b><span>'+esc(csDamage(w))+'</span><small>'+acts+'</small><button type="button" aria-label="Remove '+esc(w.name)+'" onclick="APP.csWeapon(\''+jsq(w.name)+'\')">×</button></li>';}).join("")+'</ul>'
    :'<p class="cs-note">No weapons yet.</p>');
  if(effects.length)h+='<h4>Special Effects these weapons add</h4><p class="cs-fx">'+effects.map(x=>'<span>'+esc(x)+'</span>').join("")+'</p>';
  if(d.traits.length)h+='<h4>What your trait'+(d.traits.length>1?'s do':' does')+'</h4>'+d.traits.map(n=>{const t=COMBAT_TRAITS.find(x=>x.name===n);
    return '<p class="cs-does"><b>'+esc(n)+'.</b> '+esc(t?[t.desc,t.note].filter(Boolean).join(" "):"")+'</p>';}).join("");
  if(advice.length)h+='<ul class="cs-advice">'+advice.map(a=>'<li class="'+a.kind+'"><b>'+label[a.kind]+'</b>'+esc(a.text)+'</li>').join("")+'</ul>';
  h+='<div class="cs-try"><button type="button" class="cs-btn" data-f="pits" '+(block?"disabled ":"")+'onclick="APP.csPits()">Try it in the Pits</button>'
   +'<small>'+(block?esc(block):"Opens in a new tab with this character. Nothing that happens there changes your sheet.")+'</small></div>';
  return h;
}
function csHTML(){
  const key=CS.key;
  return '<header class="cs-head"><div><small>'+esc(csStep(key))+' step</small><h2 id="csTitle">Combat Style creator</h2></div>'
   +'<label>Style name<input type="text" data-f="name" value="'+esc(csName(key))+'" placeholder="e.g. Hill Raider" onchange="APP.csName(this.value)"></label>'
   +'<button type="button" class="cs-btn primary" data-f="done" onclick="APP.csClose()">Done</button></header>'
   +'<p class="cs-msg" role="status">'+(CS.msg?esc(CS.msg)+(CS.undo?' <button type="button" data-f="undo" onclick="APP.csUndo()">Undo</button>':""):"")+'</p>'
   +'<div class="cs-body"><div class="cs-main" data-scroll="main">'+csStartersHTML(key)+csWeaponsHTML(key)+csTraitsHTML(key)+'</div>'
   +'<aside class="cs-side" data-scroll="side" aria-label="Preview">'+csPreviewHTML(key)+'</aside></div>';
}
// Redraw in place, keeping scroll positions, the focused control and the caret.
function csDraw(){
  const dlg=document.getElementById("csCreator");
  if(!dlg||!CS.key)return;
  const a=document.activeElement,f=a&&dlg.contains(a)?a.getAttribute("data-f"):null;
  const caret=f&&a.tagName==="INPUT"?[a.selectionStart,a.selectionEnd]:null;
  const scroll=[...dlg.querySelectorAll("[data-scroll]")].map(n=>[n.dataset.scroll,n.scrollTop]);
  dlg.innerHTML=csHTML();
  for(const [k,top] of scroll){const n=dlg.querySelector('[data-scroll="'+k+'"]');if(n)n.scrollTop=top;}
  const again=f&&[...dlg.querySelectorAll("[data-f]")].find(n=>n.getAttribute("data-f")===f);
  if(again){again.focus({preventScroll:true});if(caret)try{again.setSelectionRange(caret[0],caret[1]);}catch(e){}}
}
function csChanged(){render();csDraw();}

Object.assign(APP,{
 csOpen(key){
   if(VIEW_ONLY)return;
   CS=csFresh();CS.key=key;
   let dlg=document.getElementById("csCreator");
   if(!dlg){
     dlg=document.createElement("dialog");dlg.id="csCreator";dlg.className="cs-dialog";dlg.setAttribute("aria-labelledby","csTitle");
     dlg.addEventListener("close",()=>{const k=CS.key;CS=csFresh();dlg.innerHTML="";render();
       const back=[...document.querySelectorAll("[data-cs-open]")].find(b=>b.getAttribute("data-cs-open")===k);if(back)back.focus();});
     document.body.appendChild(dlg);
     // Browser Back must not leave the window open over another page.
     window.addEventListener("hashchange",()=>{if(dlg.open)dlg.close();});
   }
   dlg.innerHTML=csHTML();dlg.showModal();},
 csClose(){const dlg=document.getElementById("csCreator");if(dlg&&dlg.open)dlg.close();},
 csName(v){if(VIEW_ONLY||!CS.key)return;csSetName(CS.key,v);
   // After the browser has moved focus on (Tab, or the button being pressed),
   // so typing a name and clicking straight away needs only one click.
   render();
   const side=document.querySelector("#csCreator .cs-side");if(side)side.innerHTML=csPreviewHTML(CS.key);},
 csStart(name){
   const st=CS_STARTERS.find(x=>x.name===name),key=CS.key;if(VIEW_ONLY||!st||!key)return;
   const d=styleDef(key),old=csName(key);
   CS.undo={weapons:d.weapons.slice(),traits:d.traits.slice(),name:old};
   // Keep a name the player typed; replace a blank or an earlier start's name.
   if(!old.trim()||CS_STARTERS.some(x=>x.name===old))csSetName(key,st.name);
   d.weapons=st.weapons.slice();d.traits=[st.trait];
   CS.msg=st.name+" filled in. Change anything you like below.";csChanged();},
 csUndo(){const u=CS.undo,key=CS.key;if(VIEW_ONLY||!u||!key)return;
   const d=styleDef(key);d.weapons=u.weapons;d.traits=u.traits;csSetName(key,u.name);
   CS.undo=null;CS.msg="Put back the way it was.";csChanged();},
 // Undo only ever reverses the start just applied, never later edits.
 csWeapon(name){if(VIEW_ONLY||!CS.key)return;CS.undo=null;CS.msg="";APP.toggleStyleWeapon(CS.key,name);csDraw();},
 csTrait(name){if(VIEW_ONLY||!CS.key)return;CS.undo=null;CS.msg="";APP.toggleStyleTrait(CS.key,name);csDraw();},
 csTab(t){CS.tab=t;csDraw();const w=document.querySelector('#csCreator [data-scroll="weapons"]');if(w)w.scrollTop=0;},
 csFind(v){CS.find=v;csDraw();},
 csTraitFind(v){CS.traitFind=v;csDraw();},
 csMore(open){CS.more=open;},
 csPits(){
   const key=CS.key;if(!key||csPitsBlock(key))return;
   try{
     const snap=practiceSnapshot({state:S,campaignId:S.campaignId||null,name:S.concept.name});
     // The arena starts with the first style that has a weapon.
     snap.styles.sort((a,b)=>(b.key===key)-(a.key===key));
     // The new tab gets a copy of this tab's sessionStorage. Both versions of
     // The Pits read a roster, so hand over one holding this character alone
     // ("new" is the route of a draft that has no saved id yet).
     const id=String(S._libId||"new");
     sessionStorage.setItem("sitota-practice-roster-v1",JSON.stringify({version:1,pick:id,fighters:[{id,name:snap.name,profile:snap}]}));
     sessionStorage.setItem("sitota-practice-character-v1",JSON.stringify(snap));
     const page=typeof pitsPage==="function"?pitsPage():"experiments/practice-combat.html";
     CS.msg=window.open(page+"?forge=1","_blank")?"The Pits opened in a new tab.":"Your browser blocked the new tab. Allow pop-ups for this site and try again.";
   }catch(e){CS.msg=e.message||"Could not open the Pits.";}
   CS.undo=null;csDraw();},
});
