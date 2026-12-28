"use strict";
/* ================= STARTING EQUIPMENT & WEAPON SHOP (Money & Gear step) =================
   Owner, 2026-12-26: creator clean-up. Two parts:
   1. Starting equipment (Core pp.34-35, Background Equipment Table): what a
      character owns before spending any silver, by social class.
   2. The weapon shop as a table with prices, sharing the Combat Style
      creator's rows (js/combat-style.js).

   Saved: S.money.kit={className,sets,weapons,ap,locs,free,transport}. It only
   counts while className is still the character's social class, so changing
   class never needs to clear it. Characters without a kit are unchanged. */

// Core p.35, the book's own wording. `dice` are [count, sides, plus].
// The book's "Exile" row is the Outcast class of p.24.
const BACKGROUND_EQUIPMENT={
 "Outcast":{clothing:"One set of ragged, probably dirty clothes",weapons:"One well used weapon of a provenance suitable to the character's origin",
  armour:"Roll 1d6-3. If the result is greater than zero the outworn armour is worth that many AP, and covers 1d3 locations. Otherwise no armour is owned",
  transport:[],dice:{sets:[0,0,1],weapons:[0,0,1],ap:[1,6,-3],locs:[1,3,0]}},
 "Slave":{clothing:"One or two sets of clothes of a quality suitable for the position and type of work performed by the slave",weapons:"None",armour:"None",
  transport:[],dice:{sets:[1,2,0],weapons:[0,0,0],ap:[0,0,0],locs:[0,0,0]}},
 "Freeman":{clothing:"Two sets of common, undecorated clothes suitable to the freeman's occupation",
  weapons:"1d2 simple weapons suited to the culture. Axes, clubs, knives, spears, slings, and the like",
  armour:"Roll 1d3. This represents the Armour Points for the armour the character has. Armour is available to cover 1d6 locations",
  transport:["Own back","Raft","Handcart","Beast of Burden"],dice:{sets:[0,0,2],weapons:[1,2,0],ap:[1,3,0],locs:[1,6,0]}},
 "Gentry":{clothing:"1d6+1 sets of clothing, made of good quality fabrics and a modest level of decoration",
  weapons:"1d3+1 weapons of higher status, and/or quality. Swords, maces, shields, bows, great weapons, and so on",armour:"Full set of protection worth 1d2+2 Armour Points",
  transport:["Hired or Slave Porter","Boat","Wagon","Riding Mount"],dice:{sets:[1,6,1],weapons:[1,3,1],ap:[1,2,2],locs:[0,0,7]}},
 "Aristocracy":{clothing:"1d6+3 sets of clothing, made of expensive fabrics and sporting lots of decoration",
  weapons:"1d3+3 weapons of expensive quality, decorated with precious substances",armour:"Full set of protection worth 1d2+3 Armour Points",
  transport:["Palanquin","Ship","Chariot","Several Fine Mounts"],dice:{sets:[1,6,3],weapons:[1,3,3],ap:[1,2,3],locs:[0,0,7]}},
 "Ruling":{clothing:"1d6+6 sets of clothing, made of rare, priceless materials and as opulent as good taste allows",
  weapons:"1d3+6 weapons of exquisite craftsmanship, each of which are priceless due to heredity or materials",armour:"Full set of protection worth 1d2+4 Armour Points",
  transport:["Expensive Palanquin with matched Bearers","Warship","Exquisite Carriage","Several Magnificent Mounts"],dice:{sets:[1,6,6],weapons:[1,3,6],ap:[1,2,4],locs:[0,0,7]}}
};
// The Freeman row names simple weapons, so only these are taken as part of
// the kit by themselves; a player can still tick another with the GM.
const SIMPLE_WEAPON=/^(Battleaxe$|Hatchet|Club$|Knife$|Dagger|Shortspear|Longspear$|Javelin$|Sling$|Quarterstaff$|Stone)/;
const KIT_WEAR_ORDER=["Chest","Abdomen","Head","Right Leg","Left Leg","Right Arm","Left Arm"];

// The kit in force: only while it matches the social class, and only if sane.
function kitNow(){
  const k=S.money&&S.money.kit,row=k&&Object.hasOwn(BACKGROUND_EQUIPMENT,k.className)?BACKGROUND_EQUIPMENT[k.className]:null;
  if(!row||k.className!==S.money.socialClass)return null;
  for(const [f,[n,sides,plus]] of Object.entries(row.dice)){
    const lo=Math.max(0,n+plus),hi=n*sides+plus;
    if(!Number.isInteger(k[f])||k[f]<lo||k[f]>hi)return null;
  }
  return k;
}
function kitFreeWeapons(){
  const k=kitNow();if(!k)return [];
  return [...new Set(Array.isArray(k.free)?k.free:[])].filter(n=>S.gearWeapons.includes(n)).slice(0,k.weapons);
}
// Armour worth no more than the kit's AP is covered, dearest locations first.
function kitFreeArmour(){
  const k=kitNow();if(!k||!k.ap||!k.locs)return [];
  return ARMOR_LOCATIONS.filter(l=>{const m=armorMaterialByName(armorNameAt(l));return m.ap>0&&m.ap<=k.ap;})
    .sort((a,b)=>armorCostAt(b)-armorCostAt(a)).slice(0,k.locs);
}
// Silver value of what the character already owns (taken off the gear total).
function kitFreeValue(){
  return kitFreeWeapons().reduce((a,n)=>a+(weaponByName(n)?.cost||0),0)+kitFreeArmour().reduce((a,l)=>a+armorCostAt(l),0);
}
function kitCardHTML(){
  const cls=S.money.socialClass,row=Object.hasOwn(BACKGROUND_EQUIPMENT,cls)?BACKGROUND_EQUIPMENT[cls]:null;
  let h='<div class="card"><h3>What you already own</h3>';
  if(!row)return h+'<p class="note">Choose a social class first (Core p.35).</p></div>';
  const k=kitNow(),free=kitFreeWeapons(),armour=kitFreeArmour(),line=(name,text,act)=>'<div class="gearline"><div><b>'+name+'</b><span class="note">'+text+'</span></div>'+(act?'<div class="gearline-do">'+act+'</div>':'')+'</div>';
  const book='<details class="gearmore"><summary>What the book says</summary><p class="note"><b>Clothing:</b> '+esc(row.clothing)+'.<br><b>Weapons:</b> '+esc(row.weapons)+'.<br><b>Armour:</b> '+esc(row.armour)+'.<br><b>Transport:</b> '+(esc(row.transport.join(", "))||'None')+'. Core pp.34–35; your GM can change any of it.</p></details>';
  if(!k)return h+line(esc(cls)+' belongings','Free clothes, weapons and armour to suit your class.','<button type="button" class="chip actionchip" onclick="APP.kitRoll()">Roll starting equipment</button>')+book+'</div>';
  h+=line('Clothes',k.sets+' set'+(k.sets===1?'':'s'),k.sets&&!S.inventory.some(i=>i.name==="Clothes (worn)")?'<button type="button" class="chip" onclick="APP.kitClothes()">Add to my gear</button>':'')
   +line('Weapons',k.weapons?free.length+' of '+k.weapons+' free '+(k.weapons===1?'weapon':'weapons')+' chosen'+(free.length?': '+free.map(esc).join(", "):''):'None',k.weapons>free.length?'<button type="button" class="chip" onclick="gearTab(\'weapons\')">Pick</button>':'')
   +line('Armour',k.ap&&k.locs?'Up to AP '+k.ap+' on '+(k.locs===7?'every location':k.locs+' location'+(k.locs===1?'':'s'))+(armour.length?'. Free now: '+armour.map(esc).join(", "):''):'None',k.ap&&k.locs?'<button type="button" class="chip" onclick="APP.kitWear()">Put it on</button>':'')
   +(row.transport.length?line('Transport','Agree it with your GM.','<select aria-label="Transport" onchange="APP.kitTransport(this.value)"><option value="">&mdash; choose &mdash;</option>'
      +row.transport.map(t=>'<option'+(k.transport===t?' selected':'')+'>'+esc(t)+'</option>').join("")+'</select>'):'')
   +'<p class="btnrow"><button type="button" class="chip" onclick="APP.kitRoll()">Roll again (ask your GM)</button></p>'+book;
  return h+'</div>';
}

/* ---- weapon shop ---- */
let SHOP={tab:"All",find:""};
function shopList(){
  const q=SHOP.find.trim().toLowerCase();
  return allWeapons().filter(w=>(SHOP.tab==="All"||w.group===SHOP.tab||(SHOP.tab==="Homebrew"&&w.custom)||(SHOP.tab==="My styles"&&shopStyleWeapons().has(w.name)))
    &&(!q||[w.name,w.effects,w.traits].join(" ").toLowerCase().includes(q)));
}
const shopStyleWeapons=()=>new Set(stylesList().flatMap(s=>styleDef(s.key).weapons));
function shopHTML(){
  const list=shopList(),mine=shopStyleWeapons();
  const tabs=[...(mine.size?[["My styles","My styles"]]:[]),...CS_TABS,...(allWeapons().some(w=>w.custom)?[["Homebrew","Homebrew"]]:[])];
  return '<div class="cs-bar"><div class="cs-tabs" role="group" aria-label="Weapon type">'
   +tabs.map(([k,l])=>'<button type="button" data-f="shoptab:'+k+'" aria-pressed="'+(SHOP.tab===k)+'" onclick="APP.shopTab(\''+k+'\')">'+l+'</button>').join("")+'</div>'
   +'<input type="search" data-f="shopfind" aria-label="Search weapons to buy" placeholder="Search name or effect" value="'+esc(SHOP.find)+'" oninput="APP.shopFind(this.value)"></div>'
   +(list.length?'<div class="cs-tablewrap" data-scroll="shop" tabindex="0" role="region" aria-label="Weapons to buy"><table class="cs-table">'+csWeaponHead(true)+'<tbody>'
      +list.map(w=>csWeaponRow(w,S.gearWeapons.includes(w.name),"shopPick",true)).join("")+'</tbody></table></div>'
     :'<p class="cs-empty">No weapons match. Clear the search or pick another type.</p>');
}
function gearWeaponsCardHTML(){
  const k=kitNow(),free=kitFreeWeapons(),spare=k?k.weapons-free.length:0;
  let h='';
  if(S.gearWeapons.length)h+='<div class="card"><h3>Your weapons</h3><table class="alloc owned"><tr><th>Weapon</th><th>Damage</th><th>AP/HP</th><th class="num">ENC</th><th class="num">Cost</th>'+(k&&k.weapons?'<th>Free</th>':'')+'<th></th></tr>'
   +S.gearWeapons.map(n=>{const w=weaponByName(n);if(!w)return "";const on=free.includes(n);
     return '<tr><td>'+esc(w.name)+(w.group==="Ranged"?' <span class="note">Range '+esc(w.range||"—")+(Number(w.load)?', Load '+w.load:'')+(w.impaleSize&&w.impaleSize!=="—"?', Impale size '+esc(w.impaleSize):'')+'</span>':'')+'</td><td class="num">'+esc(csDamage(w))+'</td><td class="note">'+esc(w.apHp)+'</td><td class="num">'+w.enc+'</td>'
      +'<td class="num">'+(on?'<s>'+w.cost+'</s> 0':w.cost)+' sp</td>'
      +(k&&k.weapons?'<td><input type="checkbox" aria-label="'+esc(w.name)+' is part of my starting equipment" '+(on?'checked ':'')+(!on&&free.length>=k.weapons?'disabled ':'')+'onchange="APP.kitWeapon(\''+jsq(n)+'\',this.checked)"></td>':'')
      +'<td><button type="button" class="chip" aria-label="Remove '+esc(w.name)+'" onclick="APP.shopPick(\''+jsq(n)+'\')">×</button></td></tr>';}).join("")+'</table></div>';
  h+='<div class="card"><h3>'+(S.gearWeapons.length?'Add another':'Pick your weapons')+'</h3>'+(spare>0?'<p class="note">You can still take <b>'+spare+' free</b> from your starting equipment.</p>':'')+'<div id="gearShop">'+shopHTML()+'</div></div>';
  return h;
}
// Redraw only the table, keeping scroll, focus and the caret.
function shopDraw(){
  const box=document.getElementById("gearShop");if(!box)return;
  const a=document.activeElement,f=a&&box.contains(a)?a.getAttribute("data-f"):null,caret=f&&a.tagName==="INPUT"?a.selectionStart:null;
  box.innerHTML=shopHTML();
  const again=f&&[...box.querySelectorAll("[data-f]")].find(n=>n.getAttribute("data-f")===f);
  if(again){again.focus({preventScroll:true});if(caret!==null)try{again.setSelectionRange(caret,caret);}catch(e){}}
}

Object.assign(APP,{
 kitRoll(){
   const cls=S.money.socialClass;if(VIEW_ONLY||!Object.hasOwn(BACKGROUND_EQUIPMENT,cls))return;
   if(kitNow()&&!confirm("Rerolling replaces your starting equipment. Continue?"))return;
   const kit={className:cls,free:[],transport:""};
   for(const [f,[n,sides,plus]] of Object.entries(BACKGROUND_EQUIPMENT[cls].dice)){let v=plus;for(let i=0;i<n;i++)v+=d(sides);kit[f]=Math.max(0,v);}
   S.money.kit=kit;
   for(const n of S.gearWeapons)if(kit.free.length<kit.weapons&&(cls!=="Freeman"||SIMPLE_WEAPON.test(n)))kit.free.push(n);
   render();},
 kitWeapon(name,on){const k=kitNow();if(VIEW_ONLY||!k||!S.gearWeapons.includes(name))return;
   const free=kitFreeWeapons().filter(n=>n!==name);if(on&&free.length<k.weapons)free.push(name);
   k.free=free;render();},
 kitWear(){const k=kitNow();if(VIEW_ONLY||!k||!k.ap||!k.locs)return;
   const m=ARMOR_MATERIALS.find(x=>x.ap===k.ap);if(!m)return;
   for(const l of KIT_WEAR_ORDER.slice(0,k.locs)){S.armor[l]=m.name;if(S.armorSubstance)delete S.armorSubstance[l];}
   render();},
 // Transport goes in Background resources (Core p.24), never over the player's own words.
 kitTransport(v){const k=kitNow();if(VIEW_ONLY||!k)return;
   if(v&&!BACKGROUND_EQUIPMENT[k.className].transport.includes(v))return;
   const now=String(S.community.resources||"").trim();
   if(!now||now===k.transport)S.community.resources=v;
   k.transport=v;render();},
 kitClothes(){const k=kitNow();if(VIEW_ONLY||!k||!k.sets)return;
   if(!S.inventory.some(i=>i.name==="Clothes (worn)"))S.inventory.push({name:"Clothes (worn)",qty:1,enc:0,cost:0,wornClothing:true});
   if(k.sets>1&&!S.inventory.some(i=>i.name==="Spare set of clothes"))S.inventory.push({name:"Spare set of clothes",qty:k.sets-1,enc:0,cost:0});
   render();},
 shopPick(name){if(VIEW_ONLY||!weaponByName(name))return;
   const top=document.querySelector('#gearShop [data-scroll="shop"]')?.scrollTop||0,k=kitNow();
   if(!S.gearWeapons.includes(name)&&k&&kitFreeWeapons().length<k.weapons&&(k.className!=="Freeman"||SIMPLE_WEAPON.test(name)))k.free=[...kitFreeWeapons(),name];
   APP.toggleWeapon(name);
   const wrap=document.querySelector('#gearShop [data-scroll="shop"]');if(wrap)wrap.scrollTop=top;},
 shopTab(t){SHOP.tab=t;shopDraw();},
 shopFind(v){SHOP.find=v;shopDraw();},
});
