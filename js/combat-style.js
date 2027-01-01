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

/* Which traits suit which weapons. Each rule follows from the trait's own
   text; the strengths are the Forge's judgement, not rulebook text, and the
   window says so. A trait with no rule here is still offered: it depends on
   the situation (ships, dark, crowds), not on the weapons.
   pick   the style's weapons that make the trait useful ([] = none)
   need   set when the trait does nothing without such a weapon
   why    the reason shown, given those weapons' names
   score  0-10, how well it suits them
   family traits that do much the same thing: only one is suggested */
const csMelee=w=>w.group!=="Ranged";
const csArm=w=>csMelee(w)&&w.group!=="Shield";
const csNamed=re=>w=>re.test(w.name);
const csHas=(w,trait)=>weaponTraits(w).includes(trait);
const csLoad=w=>Number(w.load)||0;
const csBow=w=>w.group==="Ranged"&&/\bbow\b/i.test(w.name),csCrossbow=csNamed(/crossbow/i);
const csThrown=w=>w.group==="Ranged"&&!csLoad(w)&&/\d/.test(w.dmg);
const csSword=w=>csArm(w)&&w.group==="One-Handed"&&/sword|sabre|scimitar|falchion|rapier/i.test(w.name);
const csSpear=w=>csArm(w)&&/spear|pike|xyston/i.test(w.name),csPike=csNamed(/\bpike\b/i);
const csLance=w=>csHas(w,"Mount");
const csStun=w=>csArm(w)&&/Stun Location/.test(w.effects||"");
const csKnife=csNamed(/^(dagger|knife|main gauche)$/i);
const csPair=ws=>dualWeapons(ws);   // Core p.88 decides which weapons go together
const csShielded=ws=>ws.some(w=>w.group==="Shield");
const csBoth=(ws,a,b)=>{const x=ws.filter(a),y=ws.filter(b);return x.length&&y.length?[...new Set([...x,...y])]:[];};
const csOf=test=>ws=>ws.filter(test);
const csAny=names=>names.length>2?names[0]+" and "+(names.length-1)+" others":names.join(" and ");
// A spare knife or hatchet should not decide the trait. The weapons a trait picked are a backup when they are the
// smaller part of the style, or all Small beside something bigger or ranged. A Large or Huge one never is.
const csBackup=(m,ws)=>{
  if(m.some(w=>csMelee(w)&&/^[LH]$/.test(w.size)))return false;
  const arms=ws.filter(w=>w.group!=="Shield");
  return m.length*2<arms.length||m.every(w=>w.size==="S")&&arms.some(w=>!m.includes(w)&&(w.group==="Ranged"||/^[MLH]$/.test(w.size)));
};
const csLead=(score,m,ws)=>csBackup(m,ws)?score-4:score;
// A style built to fight with a weapon in each hand: just the pair, or one with a parrying dagger.
const csTwin=ws=>!ws.some(w=>w.group!=="One-Handed")&&(ws.length===2||ws.some(w=>/^main gauche$/i.test(w.name)));
const CS_TRAIT_FIT={
 // Two weapons
 "Do or Die":{pick:csPair,need:"two one-handed weapons of different Sizes, or both Small",family:"flurry",score:(m,ws)=>csTwin(ws)?9:4,why:n=>"alternate "+n+" with Flurry"},
 "Create Opening":{pick:csPair,need:"two one-handed weapons of different Sizes, or both Small",family:"flurry",score:(m,ws)=>csTwin(ws)?8:3,why:n=>"follow up with the other weapon using Flurry: "+n},
 "Cross Parry":{pick:ws=>csPair(ws.filter(w=>/^[SM]$/.test(w.size)&&weaponCanParry(w))),need:"two one-handed weapons of different Sizes, none over Medium",score:(m,ws)=>csTwin(ws)?7:2,why:n=>"cross "+n+" to stop bigger weapons"},
 // Blades
 "Lunge":{pick:csOf(csNamed(/^rapier$/i)),need:"a rapier",family:"flurry",score:()=>10,why:()=>"your rapier can use Flurry"},
 "Claymore":{pick:csOf(csNamed(/^longsword$/i)),need:"a longsword",score:()=>7,why:()=>"swing your longsword two-handed for +1 damage"},
 "Dagger Prowess":{pick:csOf(csKnife),need:"a dagger or knife",score:(m,ws)=>csLead(7,m,ws),why:n=>"parry as Medium, not Small, with "+n},
 "Flurry":{pick:ws=>csBoth(ws,w=>w.group==="Shield",csSword),need:"a shield and a one-handed sword",family:"flurry",score:()=>8,why:()=>"parry with the shield, then pay 1 AP to strike with the sword"},
 "Swashbuckling":{pick:csOf(csNamed(/^(rapier|sabre|main gauche|buckler)$/i)),score:()=>4.5,why:n=>n+" suits a fighter who leaps into combat"},
 // Small and quiet
 "Assassination":{pick:csOf(w=>csArm(w)&&w.size==="S"&&!csHas(w,"Entrapping")),need:"a Small weapon",score:(m,ws)=>ws.some(w=>csHas(w,"Stealth")||/^blowgun$/i.test(w.name))?m.some(w=>csHas(w,"Stealth"))?10:7.5:csLead(m.some(csKnife)?7.5:4,m,ws),why:n=>"Kill Silently works with "+n},
 "Poisoner":{pick:csOf(w=>/^(blowgun|dart)$/i.test(w.name)||csKnife(w)),score:m=>m.some(w=>w.group==="Ranged")?9:4.5,why:n=>n+" can carry poison past armour"},
 "Sucker Punch":{pick:csOf(w=>csArm(w)&&w.size==="S"),score:(m,ws)=>csLead(4.5,m,ws),why:n=>"criticals with "+n+" count as a surprise attack"},
 "Street Fighter":{pick:ws=>{const a=ws.filter(csArm);return a.length&&a.every(w=>/^[TS]$/.test(w.reach))?a:[];},score:()=>6,why:()=>"all your weapons are short, so keeping foes close matters"},
 "Impromptu Weapons":{pick:csOf(csNamed(/^club$/i)),score:()=>4,why:()=>"anything to hand counts as your club"},
 // Heavy weapons
 "Shield Splitter":{pick:csOf(w=>csMelee(w)&&weaponIsClubOrAxe(w)),need:"a club or an axe",family:"split",score:(m,ws)=>csLead(8,m,ws),why:n=>"break shields with "+n},
 "Batter Aside":{pick:csOf(w=>csArm(w)&&w.group==="Two-Handed"&&/^[LH]$/.test(w.size)),family:"batter",score:()=>csStrong()?8:4.5,why:n=>csStrong()?"your Damage Modifier helps "+n+" smash through parries":n+" smashes through parries if you out-muscle them"},
 "Batter Down":{pick:csOf(w=>csArm(w)&&w.size==="H"&&!csLance(w)),family:"batter",score:()=>csStrong()?6.5:4,why:n=>"knock people flying with "+n},
 "Berserker":{pick:ws=>csShielded(ws)?[]:ws.filter(w=>csArm(w)&&(w.size==="H"||/axe/i.test(w.name))),score:()=>5.5,why:n=>"more damage with "+n+", and you have no shield to neglect"},
 "Knockout Blow":{pick:csOf(csStun),need:"a weapon with Stun Location",score:(m,ws)=>csLead(m.some(w=>/^club$/i.test(w.name))?7:5.5,m,ws),why:n=>"ambush with "+n+" and the stun lasts minutes"},
 "Hooker":{pick:csOf(csNamed(/halberd|trident/i)),score:()=>7,why:n=>n+" can pin a weapon without a critical"},
 // Entangling
 "Mancatcher":{pick:csOf(w=>/Entangle/.test(w.effects||"")),score:()=>9,why:n=>"harder to break free from "+n},
 // Defence and footing
 "Defensive Minded":{pick:csOf(weaponCanParry),need:"a weapon that can parry",score:m=>m.some(w=>w.group==="Shield"||csHas(w,"Defensive"))?6:3.5,why:(n,m)=>{const b=m.find(w=>w.group==="Shield"||csHas(w,"Defensive"))||m[0];return b.name+" parries one size larger when you hold back";}},
 "Daredevil":{pick:ws=>csShielded(ws)?[]:ws.filter(w=>csArm(w)&&/^[SM]$/.test(w.size)),family:"evade",score:(m,ws)=>ws.some(w=>weaponCanParry(w)&&/^[LH]$/.test(w.size))?3:6,why:()=>"with no shield, dodge big weapons and stay on your feet"},
 "Dodge":{pick:ws=>csShielded(ws)?[]:ws.filter(w=>csArm(w)&&/^[SM]$/.test(w.size)),family:"evade",score:()=>5,why:()=>"with no shield, a dodge can stand in for a parry"},
 "Cautious Fighter":{pick:csOf(w=>csArm(w)&&w.reach==="VL"&&!csLance(w)),score:()=>4.5,why:n=>"step away and keep "+n+" at its best range"},
 "Solid Stance":{pick:csOf(w=>w.group==="Shield"&&/^[LH]$/.test(w.size)),score:()=>4.5,why:n=>"hold your ground behind "+n},
 // Ranks
 "Shield Wall":{pick:csOf(w=>w.group==="Shield"),need:"a shield",family:"ranks",score:()=>6.5,why:n=>"overlap "+n+" with two allies who also have it"},
 "Formation Fighting":{pick:ws=>csBoth(ws,w=>w.group==="Shield",csSpear),family:"ranks",score:()=>6,why:()=>"spear and shield in a line of three costs each foe an Action Point"},
 "Pike-and-Shield":{pick:ws=>csBoth(ws,csPike,csNamed(/^buckler$/i)),need:"a pike and a buckler",family:"ranks",score:()=>10,why:()=>"made for exactly this pike and buckler"},
 "Pike Phalanx":{pick:csOf(csPike),need:"a pike",family:"ranks",score:()=>9,why:()=>"your second and third ranks can strike with their pikes"},
 "Diadochi Pike":{pick:ws=>csBoth(ws,csPike,w=>w.group==="Shield"),family:"ranks",score:()=>8,why:()=>"pikes and shields in one line"},
 "Spear Phalanx":{pick:ws=>csBoth(ws,csSpear,w=>w.group==="Shield"),family:"ranks",score:()=>7,why:()=>"overlapping shields, with the second rank’s spears in reach"},
 "Phalanx":{pick:ws=>csBoth(ws,csSpear,w=>w.group==="Shield"),family:"ranks",score:()=>5.5,why:()=>"hedged spears and shields blunt incoming missiles"},
 "Testudo":{pick:csOf(w=>w.group==="Shield"&&w.size==="H"),need:"a heavy shield",family:"ranks",score:()=>6,why:n=>n+" is big enough to roof the whole unit"},
 "Press Home":{pick:csOf(w=>csArm(w)&&w.reach==="S"),family:"ranks",score:()=>4.5,why:n=>"force foes into Short reach, where "+n+" works best"},
 // Ranged
 "Ranged Marksman":{pick:csOf(w=>w.group==="Ranged"&&/\d/.test(w.dmg)),need:"a ranged weapon",family:"aim",score:()=>7,why:n=>"nudge hits from "+n+" to the next location"},
 "Marksmanship":{pick:csOf(w=>w.group==="Ranged"&&/\d/.test(w.dmg)),need:"a ranged weapon",family:"aim",score:()=>6,why:n=>"nudge hits from "+n+" to the next location"},
 "Sagittan Peltast":{pick:csOf(csThrown),need:"a ranged weapon",needs:csOf(w=>w.group==="Ranged"),family:"aim",score:()=>6.5,why:n=>"throw "+n+" on the run and choose where it lands"},
 "Skirmishing":{pick:csOf(w=>w.group==="Ranged"&&csLoad(w)<3&&/\d/.test(w.dmg)||/^sling$/i.test(w.name)),need:"a ranged weapon",needs:csOf(w=>w.group==="Ranged"),score:m=>m.some(csThrown)?8:5.5,why:n=>"use "+n+" at a run"},
 "Throw Weapons":{pick:ws=>ws.some(w=>w.group==="Ranged"||csHas(w,"Thrown"))?[]:ws.filter(w=>csArm(w)&&w.group==="One-Handed"&&!csLance(w)),need:"a melee weapon",needs:csOf(csArm),score:()=>5,why:n=>"you have nothing for range, and this lets you throw "+n},
 "Crossbow Handling":{pick:csOf(csCrossbow),need:"a crossbow",score:()=>10,why:n=>"unpenalised shots with "+n+" become Easy"},
 "Reload Drill":{pick:csOf(w=>w.group==="Ranged"&&csLoad(w)>1),need:"a weapon that takes time to load",family:"reload",score:m=>Math.max(...m.map(csLoad))>2?9:6.5,why:n=>n+" loads one action faster"},
 "Rapid Fire":{pick:csOf(csBow),need:"a bow",family:"reload",score:()=>7.5,why:n=>"up to three arrows from "+n+" in one action"},
 "Kuschile Archery":{pick:csOf(csBow),need:"a bow",family:"reload",score:()=>6,why:n=>"hold three arrows and loose them without reloading "+n},
 "Longbow":{pick:csOf(csNamed(/^long bow$/i)),need:"a long bow",score:()=>9,why:()=>"+1 damage with your long bow"},
 "Strong Pull":{pick:csOf(csBow),need:"a bow",score:()=>7,why:n=>"raises your Damage Modifier one step with "+n},
 "Longshot":{pick:csOf(w=>csBow(w)||csCrossbow(w)),need:"a ranged weapon",needs:csOf(w=>w.group==="Ranged"),score:()=>5,why:n=>"smaller distance penalties with "+n},
 "Hawkeye":{pick:csOf(w=>csBow(w)||csCrossbow(w)),need:"a ranged weapon",needs:csOf(w=>w.group==="Ranged"),score:()=>4.5,why:n=>"hit small targets more easily with "+n},
 "On the Fly":{pick:csOf(w=>w.group==="Ranged"&&/\d/.test(w.dmg)),need:"a ranged weapon",score:()=>4,why:n=>"hit fast targets more easily with "+n},
 "Windage":{pick:csOf(csBow),need:"a ranged weapon",needs:csOf(w=>w.group==="Ranged"),score:()=>4,why:n=>"wind matters less to "+n},
 "Volley Fire":{pick:csOf(w=>csBow(w)||csCrossbow(w)),need:"a ranged weapon",needs:csOf(w=>w.group==="Ranged"),score:()=>4.5,why:()=>"three of you shooting together pin the enemy down"},
 "Pavisier":{pick:csOf(csCrossbow),score:()=>5,why:()=>"reload behind a shield you carry on your back"},
 // Mounted: a lance or xyston says this fighter rides
 "Beast-back Lancer":{pick:csOf(w=>csLance(w)||/xyston/i.test(w.name)),family:"charge",score:()=>9.5,why:n=>"charge with "+n+" at no penalty"},
 "Lancer":{pick:csOf(w=>csLance(w)||/xyston/i.test(w.name)),family:"charge",score:()=>8,why:n=>"charge with "+n+" at no penalty"},
 "Bison Tribe Combat Style":{pick:ws=>csBoth(ws,csLance,w=>csMelee(w)&&weaponIsClubOrAxe(w)),family:"charge",score:()=>10,why:n=>"charge with the lance, then split shields"},
 "Antelope Lancer":{pick:ws=>csBoth(ws,csLance,w=>w.group==="Ranged"),family:"charge",score:()=>10,why:()=>"charge with the lance and place your shots"},
 "Pelorian Cavalry":{pick:ws=>csBoth(ws,csLance,w=>w.group==="Ranged"),family:"charge",score:()=>9.5,why:()=>"charge with the lance and shoot while riding"},
 "Mounted Combat":{pick:csOf(w=>csLance(w)||/xyston/i.test(w.name)),score:()=>8.5,why:()=>"your Ride skill stops capping your attacks"},
 "Horse Archery":{pick:csOf(csBow),need:"a bow",score:(m,ws)=>ws.some(csLance)?8:3,why:n=>"shoot "+n+" at a gallop"},
 "Mounted Skirmisher":{pick:csOf(w=>w.group==="Ranged"&&/\d/.test(w.dmg)),need:"a ranged weapon",score:(m,ws)=>ws.some(csLance)?6:2,why:n=>"use "+n+" while riding fast"},
};
// STR+SIZ over 30 is a Damage Modifier of +1d4 or better.
const csStrong=()=>csHasNumbers()&&effectiveChars().STR+effectiveChars().SIZ>30;
// The weapon a trait still needs before it can do anything, or "".
function csTraitUnmet(name,ws){
  const f=CS_TRAIT_FIT[name];
  return f&&f.need&&ws.length&&!(f.needs||f.pick)(ws).length?f.need:"";
}
// Every trait that suits these weapons, best first: [{name,score,why,family}]
function csTraitMatches(ws){
  const out=[];
  if(ws.length)for(const [name,f] of Object.entries(CS_TRAIT_FIT)){
    const m=f.pick(ws);if(!m.length)continue;
    const t=COMBAT_TRAITS.find(x=>x.name===name);
    // Suiting more of the style counts a little; the campaign's own book breaks ties.
    out.push({name,family:f.family||name,score:f.score(m,ws)+m.length/ws.length+(t.source==="Mythras"?.25:0),why:f.why(csAny(m.map(w=>w.name)),m)});
  }
  return out.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
}
// The short list: strong fits only, nothing chosen, one of each family.
const CS_SUGGEST_MIN=5,CS_SUGGEST_MAX=4;
function csSuggest(key){
  const chosen=styleDef(key).traits,used=new Set(chosen.map(n=>CS_TRAIT_FIT[n]?.family||n)),out=[];
  for(const m of csTraitMatches(csWeapons(key))){
    if(out.length>=CS_SUGGEST_MAX||m.score<CS_SUGGEST_MIN)break;
    if(used.has(m.family)||chosen.includes(m.name))continue;
    used.add(m.family);out.push(m);
  }
  return out;
}
const CS_MOUNTED=/^(Antelope Lancer|Beast-back Lancer|Bison Tribe Combat Style|Chariot Fighting|Horse Archery|Lancer|Mounted Combat|Mounted Skirmisher|Pelorian Cavalry|Prancing)$/;
const CS_TRAIT_TABS=[["fit","Suits your weapons"],["all","All"],["core","Core book"],["unarmed","Unarmed"],["ranged","Ranged"],["mounted","Mounted"],["ranks","Formation"]];
function csTraitInTab(t,tab){
  return tab==="all"||tab==="core"&&t.source==="Mythras"||tab==="unarmed"&&/Unarmed/.test(t.category)||tab==="mounted"&&CS_MOUNTED.test(t.name)
    ||tab==="ranks"&&/^Formation/.test(t.category)||tab==="ranged"&&(/Ranged/.test(t.category)||/^(Marksmanship|Skirmishing|Pavisier|Mounted Skirmisher|Volley Fire)$/.test(t.name));
}
// Traits Play Mode acts on by itself; the rest are reminders for the table.
const CS_TRAITS_AUTOMATIC={"Assassination":"Play Mode offers Kill Silently with this style",
 ...Object.fromEntries(TRAITS_SHIFT_LOCATION.map(n=>[n,"Play Mode lets you move the hit location"])),
 ...Object.fromEntries(TRAITS_SPLIT_SHIELD.map(n=>[n,"Play Mode rolls the damage twice"])),
 ...Object.fromEntries([...TRAITS_DUAL_FLURRY,"Lunge"].map(n=>[n,"Play Mode offers Flurry"])),
 "Hooker":"Play Mode offers Pin Weapon on a normal success"};
// Core pp.87-88 suggests two to three weapons for a cult or school's style and
// three or four for a career's; broader styles (a whole weapon class, or
// everything) are a campaign choice. A style "may gain one or more traits"
// (p.88), which the GM grants (p.89). So above these the window says to ask
// the GM. It never blocks anything.
const CS_ASK_GM_WEAPONS=4,CS_ASK_GM_TRAITS=1;

const csFresh=()=>({key:null,tab:"All",find:"",traitFind:"",traitTab:"fit",undo:null,msg:""});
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
    const need=csTraitUnmet(t,ws);
    if(need)out.push({kind:"need",text:t+" does nothing yet: it needs "+need+"."});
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
  const fits=new Map(csTraitMatches(ws).map(m=>[m.name,m])),tab=CS.traitTab==="fit"&&!ws.length?"all":CS.traitTab;
  let list=q?offered.filter(t=>[t.name,t.desc,t.note,traitBook(t)].join(" ").toLowerCase().includes(q))
    :tab==="fit"?[...fits.keys()].map(n=>offered.find(t=>t.name===n)).filter(Boolean):offered.filter(t=>csTraitInTab(t,tab));
  // Whatever is chosen stays in sight, whichever list is open.
  if(!q)list=[...list,...offered.filter(t=>d.traits.includes(t.name)&&!list.includes(t))];
  const saved=d.traits.filter(n=>!offered.some(t=>t.name===n));
  return '<section class="cs-sec" id="csTraits"><h3><span>3</span>Choose a trait <i>'+d.traits.length+' chosen</i></h3>'
   +'<p class="cs-note">Your GM decides which trait a style gets, and it only works with that style’s weapons (Core pp.88–89). Most are reminders you apply at the table.</p>'
   +(saved.length?'<p class="cs-saved">Kept from an older version: '+saved.map(n=>'<button type="button" onclick="APP.csTrait(\''+jsq(n)+'\')">'+esc(n)+' ×</button>').join(" ")+'</p>':"")
   +'<div class="cs-bar cs-traitbar"><div class="cs-tabs" role="group" aria-label="Kind of trait">'
   +CS_TRAIT_TABS.map(([k,l])=>'<button type="button" data-f="ttab:'+k+'" aria-pressed="'+(!q&&tab===k)+'"'+(k==="fit"&&!ws.length?' disabled title="Pick a weapon first"':"")+' onclick="APP.csTraitTab(\''+k+'\')">'+l+'</button>').join("")+'</div>'
   +'<input type="search" data-f="traitfind" aria-label="Search traits" placeholder="Search all '+offered.length+' traits" value="'+esc(CS.traitFind)+'" oninput="APP.csTraitFind(this.value)"></div>'
   +(!q&&tab==="fit"?'<p class="cs-note">Best match first. The matching is the Forge’s own judgement, not a rule.</p>':"")
   +(list.length?'<div class="cs-traits">'+list.map(t=>{
     const on=d.traits.includes(t.name),unmet=csTraitUnmet(t.name,ws),fit=fits.get(t.name);
     return '<button type="button" class="cs-trait'+(on?" on":"")+(unmet?" unmet":"")+'" role="checkbox" aria-checked="'+on+'" data-f="t:'+esc(t.name)+'" onclick="APP.csTrait(\''+jsq(t.name)+'\')">'
      +'<b>'+esc(t.name)+(on?' <em>✓</em>':"")+'</b>'+(fit?'<small class="why">'+esc(csCap(fit.why))+'</small>':"")
      +'<span>'+esc(t.desc)+'</span>'+(t.note?'<small>'+esc(t.note)+'</small>':"")
      +(CS_TRAITS_AUTOMATIC[t.name]?'<small class="auto">Built in: '+esc(CS_TRAITS_AUTOMATIC[t.name])+'</small>':"")
      +(unmet?'<small class="need">Needs '+esc(unmet)+'</small>':"")+'<small class="book">'+esc(traitBook(t))+'</small></button>';}).join("")+'</div>'
    :'<p class="cs-empty">'+(q?"No traits match that search.":"No trait depends on these weapons. Look under All for ones that suit any fighter.")+'</p>')+'</section>';
}
const csCap=s=>s.charAt(0).toUpperCase()+s.slice(1);
// Beside the weapon table, so it changes as weapons are clicked.
function csSuggestHTML(key){
  const list=csSuggest(key);if(!list.length)return "";
  return '<h4>'+(styleDef(key).traits.length?"Would also suit these weapons":"Traits that suit these weapons")+'</h4><div class="cs-suggest">'+list.map(m=>
    '<button type="button" data-f="s:'+esc(m.name)+'" title="'+esc(COMBAT_TRAITS.find(t=>t.name===m.name).desc)+'" onclick="APP.csTrait(\''+jsq(m.name)+'\')"><b>'+esc(m.name)+'</b><span>'+esc(csCap(m.why))+'</span></button>').join("")+'</div>'
   +'<button type="button" class="cs-seeall" onclick="APP.csSeeTraits()">See every match</button>';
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
  h+=csSuggestHTML(key);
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
 csTraitTab(t){if(!CS_TRAIT_TABS.some(x=>x[0]===t))return;CS.traitTab=t;CS.traitFind="";csDraw();},
 csSeeTraits(){CS.traitTab="fit";CS.traitFind="";csDraw();const n=document.getElementById("csTraits");if(n)n.scrollIntoView({block:"start"});},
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
     const page=typeof pitsPage==="function"?pitsPage():"experiments/pit.html";
     CS.msg=window.open(page+"?forge=1","_blank")?"The Pits opened in a new tab.":"Your browser blocked the new tab. Allow pop-ups for this site and try again.";
   }catch(e){CS.msg=e.message||"Could not open the Pits.";}
   CS.undo=null;csDraw();},
});
