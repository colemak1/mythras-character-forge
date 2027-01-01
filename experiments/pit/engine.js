// The Pits, rebuilt: the fight itself. No page, no pictures, no timers.
//
// A bout is one async function. Whenever a fighter has a choice it awaits ask(id, question); whenever something has
// happened it awaits emit(event). The screen answers with buttons and draws the events; the tests answer with the
// computer's own choices and check them. Every number comes from js/combat-rules.js (CombatRules, Core page
// references there), and all dice come from one seeded stream, so a seed and the same choices give the same bout.
//
// The procedure follows the existing arena (experiments/practice-combat.html) and docs/decisions.md. Conventions that
// are the arena's and not Core's are marked "arena:".
(function(root){
'use strict';
const CR=typeof CombatRules!=='undefined'?CombatRules:require('../../js/combat-rules.js');
const LOCS=CR.HUMAN_LOCATION_ORDER.slice();
const ARMS=['Right Arm','Left Arm'],LEGS=['Right Leg','Left Leg'];
const GRADE=['Fumble','Failure','Success','Critical'];
const TRAIT={Bleed:'bleed',Impale:'impale',Bash:'bash','Stun Location':'stun',Sunder:'sunder',Entangle:'entangle'};
const clone=x=>JSON.parse(JSON.stringify(x));
// Core p.61: the locations a shield passively blocks must be next to one another
const NEXT={Head:['Chest'],Chest:['Head','Abdomen',...ARMS],Abdomen:['Chest',...LEGS],'Right Arm':['Chest'],'Left Arm':['Chest'],'Right Leg':['Abdomen'],'Left Leg':['Abdomen']};
// the part of a list of locations that is joined up to one of them
function joinedTo(from,list){const got=[from];for(const l of got)for(const m of NEXT[l])if(list.includes(m)&&!got.includes(m))got.push(m);return list.filter(l=>got.includes(l));}
const joined=list=>!list.length||joinedTo(list[0],list).length===list.length;

/* ---------- weapons and shields, from the shared Core tables in js/data.js ---------- */
function tables(src){
  const W={},SH={},step={hard:1,formidable:2,herculean:3,hopeless:4};
  for(const w of src.WEAPONS){
    if(src.unsupported(w))continue;
    const m=/^(\d+)d(\d+)(?:\+(\d+))?$/.exec(w.dmg),[ap,hp]=String(w.apHp||'6/8').split('/').map(Number);
    const p={key:src.key(w.name),name:w.name,dice:[+m[1],+m[2]],bonus:+(m[3]||0),dmg:w.dmg,size:CR.SIZE_STEP[w.size]||2,
      reach:CR.REACH_STEP[w.reach]??2,ap,hp,traits:String(w.effects||'').split(/,\s*/).map(e=>TRAIT[e]).filter(Boolean),
      barbed:/\bBarbed\b/.test(w.traits||''),entrapping:/\bEntrapping\b/.test(w.traits||''),noParry:/\bOffensive\b/.test(w.traits||''),flexible:/\bFlexible\b/.test(w.traits||''),defensive:/\b(Defensive|Entrapping)\b/.test(w.traits||''),
      two:w.group==='Two-Handed',shield:w.group==='Shield'};
    if(p.shield){p.cover=+((/Passive Blocks (\d+)/.exec(w.traits)||[])[1]||0);SH[p.key]=p;}else W[p.key]=p;
  }
  const fatigue=src.FATIGUE_TABLE.map(r=>({name:r.name,grade:step[r.grade]||0,ap:-(r.ap??-3)||0,init:-(r.init??-8)||0}));
  return {W,SH,fatigue};
}
function pageTables(){
  /* global WEAPONS,FATIGUE_TABLE,practiceWeaponKey,practiceUnsupportedReason */
  return tables({WEAPONS,FATIGUE_TABLE,key:practiceWeaponKey,unsupported:practiceUnsupportedReason});
}

/* ---------- Combat Style Traits (owner, 2026-12-26) ---------- */
// The ones that mean something between two people on foot with melee weapons. The names and rules text are
// COMBAT_TRAITS in js/data.js; here: what each does in the pit, and when it needs a certain weapon. s: a fighter's
// spec. Rulings that are the arena's are in docs/decisions.md.
const armed=re=>s=>[s.weapon,s.side,s.off].some(k=>!!k&&re.test(k)),twin=s=>!!s.off;
const AXE=/(^|-)(great-club|club|hatchet|[a-z]*axe)(-|$)/,BLADE=/^(sword|shortsword|longsword|sabre|scimitar|falchion|rapier)$/,KNIFE=/^(dagger|knife|main-gauche)$/;
const splits=['Shield Splitter','Bison Tribe Combat Style'],sighted=['Blind Fighting','Blind Fighting (Weird of Hali)'];
const splitText='Damage Weapon can go for the shield: damage is rolled twice and the better one counts.',blindText='Being blinded does not make your skills harder.';
const TRAITS={
  'Batter Aside':{say:'If your Damage Modifier is two steps above theirs, your weapon counts one Size larger against a parry.'},
  'Batter Down':{say:'If your Damage Modifier is above theirs, it counts double for Knockback.'},
  'Bison Tribe Combat Style':{say:splitText,when:armed(AXE),need:'a club or an axe'},
  'Blind Fighting':{say:blindText},'Blind Fighting (Weird of Hali)':{say:blindText},
  'Cautious Fighter':{say:'Break away always works. They cannot follow or swing.'},
  'Claymore':{say:'A longsword without a shield is held in both hands: +1 damage and one Size larger.',when:s=>armed(/^longsword$/)(s)&&!s.shield,need:'a longsword and no shield'},
  'Dagger Prowess':{say:'Your dagger or knife parries as Medium.',when:armed(KNIFE),need:'a dagger or knife'},
  'Create Opening':{say:'After a blow with one weapon you can pick Flurry: the other strikes at once, for another action.',when:twin,need:'a weapon in the off hand'},
  'Cross Parry':{say:'Parry with both weapons crossed: one grade harder, but one Size larger than the bigger of them.',when:twin,need:'a weapon in the off hand'},
  'Daredevil':{say:'Evade without ending up on the ground.'},
  'Defensive Minded':{say:'You parry one Size larger until you attack that round.'},
  'Do or Die':{say:'After a blow with one weapon you can pick Flurry: the other strikes at once, for another action.',when:twin,need:'a weapon in the off hand'},
  'Flurry':{say:'After a shield parry, spend another action to strike at once with your sword.',when:s=>!!s.shield&&armed(BLADE)(s),need:'a shield and a sword'},
  'Hooker':{say:'Pin Weapon on a plain success, not only a critical.'},
  'Intimidating Scream':{say:'Their Willpower against Compel Surrender is one grade harder.'},
  'Lunge':{say:'With a rapier you can pick Flurry: another attack at once, for another action.',when:armed(/^rapier$/),need:'a rapier'},
  'Mancatcher':{say:'Breaking free of your pin or tangle is one grade harder.'},
  'Shield Splitter':{say:splitText,when:armed(AXE),need:'a club or an axe'},
  'Solid Stance':{say:'You are always braced against Knockback and Bash.'},
  'Street Fighter':{say:'Getting away from you when you are in close is one grade harder.'}
};
// Core p.88: a second weapon is at least one Size smaller than the main one, unless both are Small
function offHandFits(T,main,off){const a=T.W[main],b=T.W[off];return !!a&&!!b&&!a.two&&!b.two&&(b.size<a.size||a.size===1&&b.size===1);}
const traitWorks=(name,s)=>Object.hasOwn(TRAITS,name)&&(!TRAITS[name].when||TRAITS[name].when(s));
// how many steps up the Damage Modifier table a fighter is
function modSteps(f){const n=f.str+f.siz,i=CR.DAMAGE_MODIFIER_STEPS.findIndex(x=>n<=x[0]);return i<0?CR.DAMAGE_MODIFIER_STEPS.length-1+CR.damageModifier(n).extraSteps:i;}

function rngFrom(seed){
  let a=seed|0;
  return ()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
}
function hashSeed(text){let h=2166136261;for(const c of String(text)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h|0;}

/* ---------- a fighter ---------- */
// spec: name, skill (Combat Style), evade, brawn, endurance, willpower, athletics, acrobatics, str con siz dex int,
// weapon, shield, off (a weapon in the off hand instead of a shield), side (another weapon to draw), armour {location: AP}, luck, kind 'ai'|'human', tactic; and, for a
// character from the Forge, apMax, init, initPenalty and hp, which its own sheet has already worked out. swing, guarded and
// heavy are what a run's shop can add (run.js): points on attacks, points on parries, and damage on every blow.
function makeFighter(id,s,T){
  const maxHp=s.hp?clone(s.hp):CR.hitPointsByLocation(s.con+s.siz);
  const w=T.W[s.weapon],shield=w.two?null:(s.shield&&s.shield!=='none'&&T.SH[s.shield]?s.shield:null),off=!shield&&s.off&&offHandFits(T,s.weapon,s.off)?s.off:null;
  return {id,name:s.name,kind:s.kind||'ai',tactic:s.tactic||'steady',skill:s.skill,evade:s.evade,brawn:s.brawn,endurance:s.endurance,
    willpower:s.willpower,athletics:s.athletics??s.str+s.dex,acrobatics:s.acrobatics||0,str:s.str,con:s.con,siz:s.siz,dex:s.dex,int:s.int,
    apMax:s.apMax??CR.actionPoints(s.int+s.dex),init:s.init??CR.initiativeBonus(s.int+s.dex),initPenalty:s.initPenalty||0,rate:CR.healingRate(s.con),load:s.load||0,
    maxHp,hp:clone(s.nowHp||maxHp),armour:Object.fromEntries(LOCS.map(l=>[l,(s.armour||{})[l]||0])),
    weapon:s.weapon,shield:shield||(off?'off':null),...(off?{off}:{}),side:s.side||null,guard:{ap:w.ap,hp:w.hp},luck:s.luck||0,luckMax:s.luck||0,luckAt:-1,
    ap:0,prone:false,skipAttack:0,pressed:0,overextended:0,disabled:(s.disabled||[]).slice(),stunned:{},blinded:0,blindFresh:false,
    bleeding:false,fatigue:s.fatigue||0,exertion:0,lodged:[],stuck:null,disarmed:false,dropped:0,recovering:false,shieldLost:false,
    pinned:null,entangled:null,counters:[],remiseFrom:null,ward:[],delaying:false,scars:0,
    traits:(s.traits||[]).slice(),swing:s.swing||0,guarded:s.guarded||0,heavy:s.heavy||0,struck:false,shieldGuard:shield?{ap:T.SH[shield].ap,hp:T.SH[shield].hp}:off?{ap:T.W[off].ap,hp:T.W[off].hp}:null};
}

function createBout(o){
  const T=o.tables,rnd=rngFrom(o.seed),F={a:makeFighter('a',o.a,T),b:makeFighter('b',o.b,T)};
  const ask=o.ask,emitTo=o.emit||(async()=>{});
  const S={round:0,cycle:0,range:'even',apart:false,metres:0,room:{a:6,b:6},over:null,action:0,turn:null,exchange:0};
  let deferring=null;
  const other=f=>F[f.id==='a'?'b':'a'];
  const die=n=>1+Math.floor(rnd()*n);
  const emit=e=>emitTo(e);
  const has=(f,...names)=>names.some(n=>f.traits.includes(n));
  // Claymore: the same longsword in two hands, while both hands are good
  const LONG=T.W.longsword,TWO=LONG&&{...LONG,bonus:LONG.bonus+1,dmg:LONG.dmg+'+1',size:LONG.size+1,two:true};
  const W=f=>f.weapon==='longsword'&&!f.shield&&has(f,'Claymore')&&!f.disabled.includes('Left Arm')&&!f.stunned['Left Arm']?TWO:T.W[f.weapon];
  // what the left hand holds: a shield, or a second weapon, which attacks and parries through the same 'shield' tool
  const slot=f=>f.off?{...T.W[f.off],off:true,cover:0}:T.SH[f.shield],sh=f=>f.shield&&!f.shieldLost?slot(f):null;
  const real=f=>{const s=sh(f);return s&&!s.off?s:null;},offName=f=>f.off?T.W[f.off].name.toLowerCase():'shield';

  /* ---------- what a fighter can do now ---------- */
  const wound=(f,l)=>CR.woundLevel(f.hp[l],f.maxHp[l]);
  const caught=f=>f.entangled&&!S.apart&&(f.entangled.tool?!!sh(other(f)):!other(f).disarmed&&other(f).guard.hp>0)?f.entangled.loc:null;
  const useless=(f,l)=>f.disabled.includes(l)||!!f.stunned[l]||caught(f)===l;
  const shieldArm='Left Arm',weaponArm='Right Arm';
  const cannotAct=f=>f.fatigue>=7||!!f.stunned.Head;
  const winded=f=>!!(f.stunned.Head||f.stunned.Chest||f.stunned.Abdomen);
  const canUseWeapon=f=>f.pinned!=='weapon'&&!f.disarmed&&!(f.stuck&&f.stuck.tool==='weapon')&&f.guard.hp>0&&!useless(f,weaponArm)&&!(W(f).two&&useless(f,shieldArm));
  const canUseShield=f=>!!sh(f)&&!W(f).two&&f.pinned!=='shield'&&!(f.stuck&&f.stuck.tool==='shield')&&!useless(f,shieldArm);
  const legsStuck=f=>LEGS.some(l=>f.stunned[l]||caught(f)===l);
  const canStand=f=>f.prone&&!LEGS.some(l=>f.disabled.includes(l)||f.stunned[l]);
  const barred=f=>Math.max(f.skipAttack,f.pressed,f.overextended);
  // Reach (Core pp.106-107): only a difference of two steps or more matters
  const reachOf=f=>!f.disarmed&&f.guard.hp>0?W(f).reach:sh(f)&&canUseShield(f)?sh(f).reach:0;
  function reach(){
    const a=reachOf(F.a),b=reachOf(F.b),gap=Math.abs(a-b);
    return {active:gap>=2,gap,longer:gap?a>b?'a':'b':null};
  }
  const atLong=()=>S.range!=='short';
  const reachesBody=f=>{const r=reach();return !S.apart&&(!r.active||S.range==='short'||r.longer===f.id);};
  const cramped=f=>{const r=reach();return r.active&&S.range==='short'&&r.longer===f.id;};
  function shieldReaches(f){
    const s=sh(f);if(!s||S.apart)return false;
    const x=reachOf(f),y=reachOf(other(f)),d=s.off&&S.range==='even'?y:S.range==='short'?Math.min(x,y):Math.max(x,y);
    return d-s.reach<2;
  }
  const canAttack=f=>!S.apart&&!cannotAct(f)&&!winded(f)&&!barred(f)&&canUseWeapon(f);
  const canShieldStrike=f=>!S.apart&&!cannotAct(f)&&!winded(f)&&!barred(f)&&canUseShield(f)&&(!f.stuck||sh(f).off)&&shieldReaches(f);
  const canParry=f=>!S.apart&&!cannotAct(f)&&canUseWeapon(f)&&!W(f).noParry&&!cramped(f);
  const canBlock=f=>!cannotAct(f)&&canUseShield(f)&&!(sh(f).off&&sh(f).noParry);
  const canCross=f=>has(f,'Cross Parry')&&!!sh(f)&&!!sh(f).off&&canParry(f)&&canBlock(f)&&W(f).size<3&&sh(f).size<3;

  /* ---------- skills: the hardest grade that applies, never two added (Core p.38) ---------- */
  function general(f){
    const list=[[T.fatigue[Math.min(9,f.fatigue)].grade,T.fatigue[Math.min(9,f.fatigue)].name]];
    for(const w of f.lodged){const g=CR.impaleGrades(f.siz,w.size);if(g<CR.IMPALE_INCAPACITATED)list.push([g,'a weapon stuck in the '+w.loc]);}
    if(['Head','Chest','Abdomen'].includes(caught(f)))list.push([1,'tangled up']);
    return list;
  }
  function graded(f,base,extra){
    const list=general(f).concat(extra||[]).filter(x=>x[0]>0),steps=CR.mostSevereGrade(list.map(x=>x[0]));
    const why=list.filter(x=>x[0]===steps).map(x=>x[1])[0]||null;
    let pct=CR.skillAtGrade(base,steps);
    return {pct,base,steps,why};
  }
  const laden=f=>[f.load,'carrying too much'];                     // Core p.77: Burdened or Overloaded, for skills that use STR or DEX
  function styleOf(f,tool,attacking){
    const arms=tool==='shield'?[shieldArm]:W(f).two||tool==='cross'?ARMS:[weaponArm];
    const r=graded(f,Math.max(1,f.skill+(attacking?f.swing:f.guarded)),[[f.prone?2:0,'on the ground'],[arms.some(a=>wound(f,a)==='serious')?1:0,'a badly hurt arm'],[f.blinded&&!has(f,...sighted)?3:0,'blinded'],[tool==='cross'?1:0,'both weapons at once'],laden(f)]);
    if(r.steps===3)r.pct=Math.max(1,r.pct);return r;
  }
  function evadeOf(f,extra){
    const r=graded(f,f.evade,[[f.prone?2:0,'on the ground'],[LEGS.some(a=>wound(f,a)==='serious')?1:0,'a badly hurt leg'],[f.blinded&&!has(f,...sighted)?3:0,'blinded'],laden(f)].concat(extra||[]));
    if(r.steps===3)r.pct=Math.max(1,r.pct);return r;
  }
  const BODY=['brawn','athletics','acrobatics'];
  const plain=(f,n,extra)=>graded(f,f[n],(extra||[]).concat(BODY.includes(n)?[laden(f)]:[]));
  // Core p.39: in a contest of Brawn, each step a Damage Modifier is behind makes the roll a grade harder
  const brawnOf=(f,extra)=>plain(f,'brawn',[[Math.max(0,modSteps(other(f))-modSteps(f)),'a stronger opponent']].concat(extra||[]));
  // rolls a foe's trait makes one grade harder
  const breakFree=f=>brawnOf(f,[[has(other(f),'Mancatcher')?1:0,'Mancatcher']]);
  const willOf=f=>graded(f,f.willpower,[[has(other(f),'Intimidating Scream')?1:0,'Intimidating Scream']]);
  const getOut=(f,to)=>evadeOf(f,to!=='short'&&has(other(f),'Street Fighter')&&(S.range==='short'||S.range==='even'&&reachOf(other(f))<=1)?[[1,'Street Fighter']]:[]);
  // the Size that counts when a weapon or shield parries, and when a blow meets that parry
  function guardSize(f,tool){
    const prof=tool==='shield'?sh(f):W(f);let n=tool==='cross'?Math.max(W(f).size,sh(f).size)+1:prof.size;const by=[];
    if(tool!=='cross'&&KNIFE.test(prof.key)&&n<2&&has(f,'Dagger Prowess')){n=2;by.push('Dagger Prowess');}
    if(!f.struck&&n<5&&has(f,'Defensive Minded')){n++;by.push('Defensive Minded');}
    return {size:n,by};
  }
  function blowSize(p){
    const f=F[p.atk],prof=attackProfile(p);let n=p.cramped?CR.crampedSize(prof.size,reach().gap):prof.size;const by=[];
    if(n<5&&has(f,'Batter Aside')&&modSteps(f)-modSteps(other(f))>=2){n++;by.push('Batter Aside');}
    return {size:n,by};
  }
  // The two Sizes that meet in a parry, with the weapon traits that change them (Core p.61): a shield parrying a
  // Flexible weapon counts one Size smaller, and so does a weapon that a Defensive or Entrapping one parries.
  function meet(p,tool){
    const D=F[p.def],G=guardSize(D,tool),B=blowSize(p),notes=[...B.by.map(n=>n+' made the blow count one Size larger.'),
      ...G.by.map(n=>n+(n==='Dagger Prowess'?' made the parry count as Medium.':' made the parry count one Size larger.'))];
    let size=B.size,guard=G.size;const by=tool==='cross'?[W(D),sh(D)]:[tool==='shield'?sh(D):W(D)];
    if(tool==='shield'&&!D.off&&!p.cramped&&attackProfile(p).flexible&&guard>1){guard--;notes.push('A flexible weapon wraps around it, so the shield counts one Size smaller (Core p.61).');}
    const catcher=by.find(x=>x.defensive);
    if(catcher&&size>1){size--;notes.push('The '+catcher.name.toLowerCase()+' is made for parrying, so the blow counts one Size smaller (Core p.61).');}
    return {size,guard,less:B.size-size,notes};
  }
  // Core p.97: Damage Weapon goes into what parried, or, chosen by a defender, into what attacked
  function targetOf(p){
    const foe=F[p.owner===p.atk?p.def:p.atk],used=p.owner===p.atk?p.reaction==='parry'&&!p.cross?p.parryTool:'weapon':p.tool;
    const whole={shield:!!sh(foe)&&foe.shieldGuard.hp>0,weapon:!foe.disarmed&&foe.guard.hp>0};
    return used==='shield'?whole.shield&&'shield':whole.weapon?'weapon':p.owner===p.atk&&whole.shield&&'shield';
  }
  const canSplit=(f,prof)=>has(f,...splits)&&!prof.shield&&AXE.test(prof.key)&&!!real(other(f));

  /* ---------- rolling ---------- */
  function read(roll,pct){const g=CR.GRADE_VALUE[CR.gradeAttempt(roll,pct)];return {roll,pct,grade:g,name:GRADE[g]};}
  const luckFree=f=>f.luck>0&&f.luckAt!==S.action;
  async function spendLuck(f,how){f.luck--;f.luckAt=S.action;await emit({t:'luck',id:f.id,how,say:f.name+' spends a Luck Point: '+how+'.',rule:'Core p.81'});}
  // a skill roll of the exchange (attack, parry, evade). Cheat Fate (Core p.81): reroll your own, or make a foe reroll
  async function skill(f,label,s,kind){
    let r=read(die(100),s.pct);
    const show=again=>emit({t:'roll',id:f.id,label,kind,...r,base:s.base,steps:s.steps,why:s.why,again});
    await show(false);
    const foe=other(f);
    if(r.grade<2&&luckFree(f)&&await ask(f.id,{k:'luck',for:'own',label,roll:r})==='yes'){
      await spendLuck(f,'rerolls the '+label.toLowerCase());r=read(die(100),s.pct);await show(true);
    }else if(r.grade===3&&luckFree(foe)&&await ask(foe.id,{k:'luck',for:'foe',label,roll:r})==='yes'){
      await spendLuck(foe,'makes '+f.name+' reroll the '+label.toLowerCase());r=read(die(100),s.pct);await show(true);
    }
    return r;
  }
  function verdict(mine,theirs){
    const wins=CR.opposedWins(mine,theirs);
    const why=mine.grade!==theirs.grade?(wins?mine.name+' beats '+theirs.name:theirs.name+' beats '+mine.name)
      :mine.grade<2?'both failed, so nothing changes':wins?'same result, and '+mine.roll+' is higher than '+theirs.roll
      :mine.roll===theirs.roll?'a dead tie, so nothing changes':'same result, but '+theirs.roll+' is higher than '+mine.roll;
    return {wins,why};
  }
  // resist something against a roll already made (Core pp.50-51)
  async function resist(f,label,s,origin,force,rule){
    if(force){await emit({t:'say',id:f.id,say:'Force Failure: '+f.name+' cannot resist.',rule:'Core p.97'});return false;}
    let against=origin,r,v,pct=s.pct;
    // Core p.51: whichever skill is highest, what it has over 100 comes off both
    if(origin.pct!=null){const t=CR.opposedTargets(s.pct,origin.raw??origin.pct);if(t.reduction){pct=t.a;against=read(origin.roll,t.b);}}
    for(let again=false;;again=true){
      r=read(die(100),pct);v=verdict(r,against);
      await emit({t:'oppose',id:f.id,label,...r,base:s.base,steps:s.steps,whyHard:s.why,against:{roll:against.roll,name:against.name,grade:against.grade},wins:v.wins,why:v.why,again,rule});
      if(v.wins||again||!luckFree(f)||await ask(f.id,{k:'luck',for:'own',label,roll:r})!=='yes')return v.wins;
      await spendLuck(f,'rerolls '+label);
    }
  }
  async function check(f,label,s,rule){
    const r=read(die(100),s.pct);
    await emit({t:'check',id:f.id,label,...r,base:s.base,steps:s.steps,whyHard:s.why,rule});return r.grade>=2;
  }
  async function contest(a,la,sa,b,lb,sb,rule){
    const t=CR.opposedTargets(sa.pct,sb.pct),x=read(die(100),t.a),y=read(die(100),t.b),v=verdict(x,y);
    await emit({t:'contest',a:{id:a.id,label:la,...x},b:{id:b.id,label:lb,...y},wins:v.wins,why:v.why,rule});
    return {wins:v.wins,x,y};
  }

  /* ---------- the end ---------- */
  function finish(winner,reason,how){if(!S.over)S.over={winner,reason,how};}

  // something that lasts "the next N turns" and happens on their own turn: this turn is not one of them
  const mine=f=>S.turn===f.id?1:0;
  // A grip lost on a weapon that is still in the foe: it stays in the wound (Core p.97), never both held and dropped
  function loosen(f){
    const tool=f.stuck.tool;f.stuck=null;
    if(tool==='shield')f.shieldLost=true;else{f.disarmed=true;f.recovering=false;f.dropped=0;f.lost=true;}
  }
  const armsFor=(f,tool)=>tool==='shield'?[shieldArm]:W(f).two?ARMS:[weaponArm];
  /* ---------- wounds (Core pp.109-110) ---------- */
  async function injure(f,loc,amount,origin,by){
    f.hp[loc]-=amount;
    let level=wound(f,loc);
    if(amount<=0||level==='minor'||level==='ok')return {level:amount>0?level:null};
    if(level==='major'&&luckFree(f)&&await ask(f.id,{k:'mitigate',loc})==='yes'){
      await spendLuck(f,'turns a Major Wound into a Serious one');f.hp[loc]=1-f.maxHp[loc];level='serious';
    }
    const out={level,loc};
    if(level==='serious'){
      const n=die(3);f.skipAttack=Math.max(f.skipAttack,n+mine(f));
      await emit({t:'say',dice:[{sides:3,value:n}],id:f.id,tone:'bad',say:'Serious Wound to the '+loc+'. '+f.name+' is too shaken to attack for '+n+' turn'+(n>1?'s':'')+'.',rule:'Core p.110'});
    }else await emit({t:'say',id:f.id,tone:'bad',say:'Major Wound to the '+loc+'!',rule:'Core p.110'});
    const holds=await resist(f,'Endurance',plain(f,'endurance'),origin,false,'Core p.110: opposed by the attack roll');
    const w=CR.woundOutcome({level,limb:CR.isLimb(loc),leg:/Leg$/.test(loc),resisted:holds,healingRate:f.rate});
    out.outcome=w.outcome;
    if(w.fightEnds){
      if(w.prone)f.prone=true;
      finish(by.id,{majorLimb:f.name+' goes down with a Major Wound to the '+loc+'.',majorDying:f.name+' is out cold and dying: '+w.deadline?.value+' rounds to get help.',
        majorDead:f.name+' is killed outright.',unconscious:f.name+' blacks out from the wound to the '+loc+'.'}[w.outcome],'injury');
      out.ends=true;
    }else if(w.outcome==='limbDisabled'){
      if(!f.disabled.includes(loc))f.disabled.push(loc);
      out.limb=loc;
      if(w.prone)f.prone=true;
      const let_go=f.stuck&&armsFor(f,f.stuck.tool).includes(loc);
      if(let_go)loosen(f);
      if(!let_go&&loc===weaponArm&&!W(f).two&&!f.disarmed&&f.weapon){f.disarmed=true;f.recovering=false;f.dropped=0;out.drops=true;}
      await emit({t:'say',id:f.id,tone:'bad',say:f.name+"'s "+loc+' is useless'+(let_go?', and they lose their grip: the weapon stays in the wound.':w.prone?', and they fall.':out.drops?', and the weapon falls.':'.'),rule:'Core p.110'});
    }
    return out;
  }

  /* ---------- damage dice ---------- */
  function damageDice(f,prof,x){
    x=x||{};
    const src=x.cramped?CR.CRAMPED_STRIKE:prof,copies=x.impale?2:1,sets=[];
    for(let c=0;c<copies;c++)sets.push(Array.from({length:src.dice[0]},(_,i)=>i<(x.max||0)?src.dice[1]:die(src.dice[1])));
    const sum=s=>s.reduce((p,q)=>p+q,0),best=sets.length>1&&sum(sets[1])>sum(sets[0])?1:0;
    const mod=CR.damageModifier(f.str+f.siz),md=mod.dice.map(d=>die(d)),mv=CR.damageModifierValue(mod,md),bonus=src.bonus+f.heavy,weapon=sum(sets[best])+bonus;
    return {sets,best,weapon,mod:mod.label,mods:mod.dice.map((d,i)=>({sides:d,value:md[i]})),mv,total:CR.totalDamage(weapon,mv),sides:src.dice[1],bonus};
  }

  // the same dice as a plain list, for the page to throw
  const thrown=d=>[...d.sets.flat().map(v=>({sides:d.sides,value:v})),...d.mods];

  /* ---------- Special Effects (Core pp.95-101) ---------- */
  const attackProfile=p=>p.tool==='shield'?slot(F[p.atk]):W(F[p.atk]);
  const guardProfile=p=>p.parryTool==='shield'&&F[p.def].off?slot(F[p.def]):W(F[p.def]);
  // the hand that would strike next if this attack picks Flurry
  function flurryHand(me,p){
    const next=p.tool==='weapon'?'shield':'weapon';
    if(me.off&&has(me,'Do or Die','Create Opening')&&(next==='shield'?canUseShield(me)&&shieldReaches(me):canUseWeapon(me)))return next;
    return p.tool==='weapon'&&!p.cramped&&me.weapon==='rapier'&&has(me,'Lunge')&&canUseWeapon(me)?'weapon':null;
  }
  function effectList(p){
    const off=p.owner===p.atk,me=F[p.owner],foe=other(me),prof=off?attackProfile(p):guardProfile(p),cr=off&&p.cramped,r=reach();
    const plated=f=>LOCS.some(l=>f.armour[l]>0),hook=has(me,'Hooker')&&(off?p.ar:p.dr).grade>=2;
    const ids=CR.meleeEffectOptions({offense:off,attackGrade:p.ar.grade,defenceGrade:p.dr?p.dr.grade:null,reaction:p.reaction,parryTool:me.off&&!off?'weapon':p.parryTool,
      weaponTargeted:!!p.weaponTargeted,vsWeapon:!!p.vsWeapon,isRemise:!!p.remise,maximize:p.maximize,effectsLeft:p.left,forceFailure:!!p.force,chosen:p.chosen,
      unstackable:['bypassArmour'],                 // arena: one layer of armour, so once an exchange (D-CE3)
      weapon:cr?{traits:CR.CRAMPED_STRIKE.traits,size:prof.size,shield:false,entrapping:hook}:{traits:prof.traits,size:prof.size,shield:prof.shield,entrapping:prof.entrapping||hook},
      attackDice:cr?1:prof.dice[0],
      actor:{siz:me.siz,str:me.str,prone:me.prone,canUseWeapon:canUseWeapon(me),pinned:!!me.pinned,entangled:!!caught(me),legsEntangled:LEGS.includes(caught(me))},
      target:{siz:foe.siz*(has(foe,'Solid Stance')?2:1),      // braced: SIZ counts double against Bash (Core p.91)
        str:foe.str,prone:foe.prone,disarmed:foe.disarmed,weaponIntact:!!targetOf(p)||canSplit(me,prof),pinned:!!foe.pinned,canUseWeapon:canUseWeapon(foe),
        hasShield:!!sh(foe),entangled:!!caught(foe),armoured:plated(foe),disadvantaged:beaten(foe)},
      disengaged:S.apart,reach:{active:r.active,engagement:atLong()?'long':'short',ownerHasLonger:p.owner===r.longer}});
    if(off&&me.ap>0&&!p.flurry&&flurryHand(me,p))ids.push('flurry');
    return me.ap<1&&foe.ap>0?ids.filter(i=>i!=='remise'):ids;   // nothing left to pay for it with when it would come
  }
  const beaten=f=>f.disarmed||f.prone&&!canStand(f)||LOCS.some(l=>['serious','major'].includes(wound(f,l)));
  const COUNTERABLE=['choose','press','trip','disarm','bleed','impale','bash','stun','sunder','damageWeapon','maximize','bypassArmour','circumventParry'];
  function hold(f,key){                               // no attack on their next turn; their own current turn does not count
    const now=S.turn===f.id;
    if(key==='overextended')f.overextended+=1+(now&&f.overextended===0?1:0);else f.pressed=Math.max(f.pressed,now?2:1);
  }
  function fling(by,f){                               // Core p.97: a disarmed weapon travels the disarmer's Damage Modifier in metres
    const m=CR.damageModifier(by.str+by.siz),d=m.sign>0?m.dice.reduce((s,n)=>s+die(n),0):0;
    f.disarmed=true;f.recovering=false;f.dropped=d;return d;
  }
  // Resisting Disarm (Core p.97): a bigger weapon taking it is a grade harder for each Size, and never adds to
  // another penalty (Core p.38). A smaller one makes it easier.
  function disarmOf(p){
    const me=F[p.owner],foe=other(me),mySize=(p.owner===p.atk?attackProfile(p):p.parryTool==='shield'?sh(me):W(me)).size,steps=mySize-W(foe).size;
    const g=plain(foe,'skill',[[Math.max(0,Math.min(3,steps)),'a bigger weapon taking it'],laden(foe)]);
    if(steps<0&&!g.steps){g.pct=CR.disarmResistSkill(foe.skill,mySize,W(foe).size);g.why='a bigger weapon to hold';}
    return g;
  }
  async function applyEffect(p,id){
    const me=F[p.owner],foe=other(me),off=p.owner===p.atk,origin=off?p.ar:p.dr,name=CR.specialEffect(id).name;
    p.chosen.push(id);p.left--;
    if(off){
      const i=foe.counters.findIndex(c=>c.watch===id);
      if(i>=0){
        const c=foe.counters.splice(i,1)[0];
        await emit({t:'effect',id:foe.id,fx:'prepareCounter',say:foe.name+' saw the '+name+' coming, and turns it into '+CR.specialEffect(c.back).name+'.',rule:'Core p.98'});
        if(c.back==='trip'){me.prone=true;p.trip={by:foe.id,fell:true};}
        if(c.back==='disarm')p.disarm={by:foe.id,metres:fling(foe,me)};
        if(c.back==='press'){hold(me,'pressed');p.press=foe.id;}
        return;
      }
    }
    const tell=(say,extra)=>emit({t:'effect',id:me.id,fx:id,name,say,...extra});
    if((id==='disarm'||id==='damageWeapon')&&caught(me)){me.entangled=null;}
    const force=()=>{const v=p.force;p.force=false;return v;};
    switch(id){
      case 'choose':p.loc=await ask(me.id,{k:'loc',foe:foe.id,p});await tell(me.name+' picks the spot: '+p.loc+'.');break;
      case 'bleed':case 'impale':case 'bash':case 'stun':case 'sunder':case 'bypassArmour':case 'standFast':case 'enhance':
        p[id]=true;await tell(me.name+' chooses '+name+'.');break;
      case 'forceFailure':p.force=true;await tell(foe.name+"'s next resistance roll fails on its own.");break;
      case 'circumventParry':p.slip=true;await tell(me.name+' slips the blow around the parry.');break;
      case 'maximize':p.maximize++;await tell('One damage die will count as its highest face.');break;
      case 'entangle':
        if(off){p.entangle=true;await tell(me.name+' will wrap whatever this hits.');}
        else{foe.entangled={by:me.id,loc:weaponArm,origin:p.dr,...(me.off&&p.parryTool==='shield'?{tool:'shield'}:{})};await tell(me.name+"'s weapon wraps "+foe.name+"'s weapon arm.");}break;
      case 'flurry':p.flurry=flurryHand(me,p);await tell(me.name+(p.flurry===p.tool?' lunges again as soon as this is done.':' will follow up with the '+(p.flurry==='shield'?offName(me):W(me).name.toLowerCase())+'.'));break;
      case 'press':hold(foe,'pressed');p.press=me.id;await tell(foe.name+' is on the back foot: no attack on their next turn.');break;
      case 'overextend':hold(foe,'overextended');p.overextend=foe.id;await tell(foe.name+' stumbles past: no attack on their next turn.');break;
      case 'close':p.rangeAfter='short';await tell(me.name+' will slip inside after this.');break;
      case 'open':p.rangeAfter='long';await tell(me.name+' will open the distance after this.');break;
      case 'withdraw':p.apartAfter=me.id;await tell(me.name+' will break away after this.');break;
      case 'arise':me.prone=false;p.arise=me.id;await tell(me.name+' uses the opening to get up.');break;
      case 'slip':me.pinned=null;me.entangled=null;await tell(me.name+' slips free.');break;
      case 'remise':foe.remiseFrom=me.id;foe.remiseTool=p.tool;await tell(me.name+' will strike again on '+foe.name+"'s next turn, before they can act.");break;
      case 'scar':foe.scars++;await tell(foe.name+' will remember this one. A scar, for life.');break;
      case 'pinWeapon':{
        const list=[canUseWeapon(foe)&&'weapon',sh(foe)&&foe.pinned!=='shield'&&'shield'].filter(Boolean);
        const g=list.length>1?await ask(me.id,{k:'pin',list,foe:foe.id}):list[0];
        if(g){foe.pinned=g;if(g==='shield')foe.ward=[];await tell(foe.name+"'s "+(g==='shield'?offName(foe):g)+' is pinned. It takes an action and a Brawn contest to free it.');}break;}
      case 'prepareCounter':{
        const watch=await ask(me.id,{k:'watch',list:COUNTERABLE,foe:foe.id}),back=await ask(me.id,{k:'back',list:['trip','disarm','press'],foe:foe.id});
        me.counters.push({watch,back});await emit({t:'effect',id:me.id,fx:id,name,say:me.name+' is waiting for something.'});break;}
      case 'trip':{
        await tell(me.name+' goes for the legs.');
        const opts=CR.tripResistSkills(foe.acrobatics>0).sort((x,y)=>foe[y]-foe[x]);
        const up=await resist(foe,{brawn:'Brawn',evade:'Evade',acrobatics:'Acrobatics'}[opts[0]],plain(foe,opts[0]),origin,force(),'Core p.101');
        if(!up)foe.prone=true;p.trip={by:me.id,fell:!up};break;}
      case 'disarm':{
        await tell(me.name+' goes for the weapon.');
        const g=disarmOf(p);
        const kept=await resist(foe,'Combat Style',g,origin,force(),'Core p.97');
        if(!kept&&foe.stuck&&foe.stuck.tool==='weapon'){loosen(foe);
          await emit({t:'say',id:foe.id,tone:'bad',say:foe.name+' is torn from their grip. The weapon stays in the wound.',rule:'Core p.97'});}
        else if(!kept)p.disarm={by:me.id,metres:fling(me,foe)};break;}
      case 'blind':{
        await tell(me.name+' goes for the eyes.');
        const e=evadeOf(foe),s=real(foe)&&canBlock(foe)?styleOf(foe,'shield'):null,use=s&&s.pct>e.pct?s:e;
        const ok=await resist(foe,use===e?'Evade':'Shield',use,origin,force(),'Core p.96');
        if(!ok){const n=die(3);foe.blinded=Math.max(foe.blinded,n);foe.blindFresh=!!mine(foe);p.blind=foe.id;await emit({t:'say',dice:[{sides:3,value:n}],id:foe.id,tone:'bad',say:foe.name+' is blinded for '+n+' turn'+(n>1?'s':'')+'.',rule:'Core p.96'});}break;}
      case 'compel':{
        await tell(me.name+' puts the point to them: yield.');
        const no=await resist(foe,'Willpower',willOf(foe),origin,force(),'Core p.97');
        p.compel=true;if(!no)finish(me.id,foe.name+' surrenders.','surrender');break;}
      case 'damageWeapon':{
        const prof=off?attackProfile(p):p.parryTool==='shield'?slot(me):W(me),x={cramped:off&&p.cramped};
        const split=canSplit(me,prof)&&(foe.guard.hp<=0||foe.disarmed||await ask(me.id,{k:'smash',list:['shield','weapon'],foe:foe.id})!=='weapon');
        const at=split?'shield':canSplit(me,prof)?'weapon':targetOf(p),d=damageDice(me,prof,split?{...x,impale:true}:x);
        const g=at==='shield'?foe.shieldGuard:foe.guard,name=at==='shield'?foe.off?offName(foe):sh(foe).name+' shield':W(foe).name,k=CR.strikeWeapon(d.total,g.ap,g.hp);
        g.hp=k.hp;
        if(k.broken&&foe.stuck&&foe.stuck.tool===(at==='shield'?'shield':'weapon'))loosen(foe);
        if(k.broken&&at==='shield'){foe.shieldLost=true;foe.ward=[];if(foe.pinned==='shield')foe.pinned=null;}
        else if(k.broken){foe.disarmed=true;p.broke=foe.id;}
        if(off)p.weaponTargeted=true;
        await tell(d.total+' damage to the '+name+(split?', the better of two rolls':'')+', less '+g.ap+' for its armour: '+(k.broken?at==='shield'&&!foe.off?'it splits!':'it breaks!':k.lost+' lost, '+k.hp+' left.'),{dice:thrown(d)});break;}
      case 'accidental':{
        const roll=die(20),loc=CR.hitLocation(roll),d=damageDice(foe,attackProfile(p));
        const lost=Math.max(0,d.total-foe.armour[loc]);     // only an unarmed attacker's armour is ignored (Core p.96)
        await tell(foe.name+' hits their own '+loc+' for '+d.total+(foe.armour[loc]?', less '+foe.armour[loc]+' armour: '+(lost||'nothing')+(lost?' gets through.':' gets through it.'):'.'),{dice:[{sides:20,value:roll,tint:'where'},...thrown(d)]});
        p.self={loc,lost};const r=await injure(foe,loc,lost,p.dr,me);p.selfEnds=!!r.ends;p.selfWound=r;break;}
      default:await tell(name);
    }
  }
  async function effects(p){
    const n=CR.effectsWon(CR.GRADE_VALUE?GRADE[p.ar.grade]:'',GRADE[p.dr?p.dr.grade:1]);
    const won=p.dr?n:Math.max(0,n);
    await emit({t:'compare',atk:p.atk,def:p.def,ar:p.ar,dr:p.dr,reaction:p.reaction,won,evaded:p.evaded});
    if(!won)return;
    p.owner=won>0?p.atk:p.def;p.left=Math.abs(won);
    while(p.left>0&&!S.over&&!p.compel){
      const list=effectList(p);if(!list.length)break;
      let id=await ask(p.owner,{k:'effect',list,left:p.left,p});
      if(id==='pass')break;if(!list.includes(id))id=list[0];
      await applyEffect(p,id);
    }
  }

  /* ---------- one attack ---------- */
  async function attack(f,tool,x){
    x=x||{};const d=other(f);
    if(caught(d)&&d.entangled.by===f.id&&tool===(d.entangled.tool||'weapon'))d.entangled=null;   // arena: attacking with the entangling weapon lets go
    f.ap--;                                          // Remise too: a sequential attack costs an action, like Flurry (Core p.97; owner's ruling)
    f.struck=true;
    S.exchange++;
    if(tool==='shield')f.ward=[];                    // the ward lasts until the shield attacks or parries (Core p.93)
    const p={atk:f.id,def:d.id,tool,remise:!!x.remise,reaction:'none',parryTool:null,chosen:[],maximize:0,left:0,cramped:tool==='weapon'&&cramped(f),
      vsWeapon:tool==='weapon'&&!reachesBody(f)};
    await emit({t:'declare',id:f.id,tool,vsWeapon:p.vsWeapon,cramped:p.cramped,remise:p.remise,...(x.again?{again:x.again}:{})});
    p.ar=await skill(f,'Attack',styleOf(f,tool,true),'attack');
    let choice='none';
    for(;;){
      const opts=defences(d);
      if(opts.length<2&&!(d.ap<1&&luckFree(d)))break;
      choice=await ask(d.id,{k:'react',opts,p,foe:f.id,canLuck:d.ap<1&&luckFree(d)});
      if(choice==='luck'&&d.ap<1&&luckFree(d)){await spendLuck(d,'finds one more Action Point');d.ap++;continue;}
      if(!opts.some(q=>q.id===choice))choice='none';break;
    }
    if(choice!=='none'){
      d.ap--;d.delaying=false;p.reaction=choice==='evade'?'evade':'parry';p.parryTool=choice==='shield'?'shield':'weapon';p.cross=choice==='cross';
      if(choice==='shield')d.ward=[];
      await emit({t:'defend',id:d.id,...(p.cross?{how:'parry',cross:true}:{how:choice})});
      const s=choice==='evade'?evadeOf(d):styleOf(d,choice==='parry'?'weapon':choice);
      p.dr=await skill(d,choice==='evade'?'Evade':'Parry',s,p.cross?'parry':choice);
      over100(p);
      if(choice==='evade'){if(has(d,'Daredevil'))p.stays=!d.prone;else d.prone=true;p.evaded=CR.opposedWins(p.dr,p.ar);}
    }else await emit({t:'defend',id:d.id,how:'none',noAp:d.ap<1});
    await effects(p);
    await land(p);
    // Lunge: the Flurry picked above. Flurry (Shores of Korantia): a shield parry followed by the sword. An action each
    if(p.flurry&&!S.over&&f.ap>0&&(p.flurry==='shield'?canShieldStrike(f):canAttack(f)))await attack(f,p.flurry,{again:p.flurry===p.tool?'Lunge':'Flurry'});
    if(choice==='shield'&&!d.off&&!S.over&&has(d,'Flurry')&&d.ap>0&&canAttack(d)&&BLADE.test(d.weapon)&&await ask(d.id,{k:'riposte',foe:f.id})==='yes')
      await attack(d,'weapon',{again:'Flurry'});
  }
  // Core pp.51, 95: an attacker's skill over 100% cuts both rolls. A defender's does only if they declared the parry
  // before the attack was rolled, and here you always see the attack first.
  function over100(p){
    const raw=[p.ar.pct,p.dr.pct],t=CR.opposedTargets(...raw);
    if(t.reduction&&raw[0]>=raw[1]){p.ar=read(p.ar.roll,t.a);p.dr=read(p.dr.roll,t.b);p.cut=t.reduction;}
    p.ar.raw=raw[0];p.dr.raw=raw[1];
  }
  function defences(d){
    const list=[];
    if(d.ap>0&&!cannotAct(d)){
      if(canBlock(d)&&styleOf(d,'shield').pct>0)list.push({id:'shield',...styleOf(d,'shield')});
      if(canParry(d)&&styleOf(d,'weapon').pct>0)list.push({id:'parry',...styleOf(d,'weapon')});
      if(canCross(d)&&styleOf(d,'cross').pct>0)list.push({id:'cross',...styleOf(d,'cross')});
      if(!LEGS.includes(caught(d))&&evadeOf(d).pct>0)list.push({id:'evade',...evadeOf(d)});
    }
    if(d.off)list.sort((x,y)=>(y.id==='parry')-(x.id==='parry'));       // the bigger weapon first
    list.push({id:'none'});return list;
  }

  /* ---------- the blow lands, or does not ---------- */
  async function land(p){
    const A=F[p.atk],D=F[p.def],prof=attackProfile(p),e={t:'blow',atk:A.id,def:D.id,strike:p.tool,defend:p.reaction==='parry'?p.parryTool==='shield'?'shield':'parry':p.reaction,
      defGrade:p.dr?p.dr.grade:null,loc:p.loc||'Chest',lost:0,blocked:0,absorbed:0,damage:0,fx:p.chosen.slice(),cramped:p.cramped,aGrade:p.ar.grade,...(p.stays?{stays:true}:{})};
    const send=async out=>{
      Object.assign(e,{outcome:out,trip:p.trip||null,disarm:p.disarm||null,press:p.press||null,overextend:p.overextend||null,arise:p.arise||null,self:p.self||null,broke:p.broke||null,
        rangeAfter:p.rangeAfter||null,apart:p.apartAfter||null,defeated:!!(S.over&&S.over.how==='injury'&&S.over.winner===A.id&&!deferring)});
      if(e.defeated||S.over)e.over=true;
      if(p.rangeAfter&&!S.over)S.range=p.rangeAfter;
      if(p.apartAfter&&!S.over){S.apart=true;S.metres=Math.max(1,S.metres);freePins();}
      await emit(e);await emit({t:'state'});
    };
    if(p.compel)return send('threat');
    if(S.over)return send(p.ar.grade?'miss':'fumble');
    if(p.weaponTargeted)return send('weapon');
    if(p.evaded)return send('evaded');
    if(p.ar.grade<2)return send(p.ar.grade===0?'fumble':'miss');
    if(p.vsWeapon){                                   // Core p.106: held off by the longer weapon, the blow lands on it
      const d=damageDice(A,prof),M=p.reaction==='parry'&&p.dr.grade>=2&&!p.slip?meet(p,p.cross?'cross':p.parryTool):null;
      const stopped=!M?0:p.enhance?d.total:CR.parryReduction(d.total,M.size,M.guard).blocked;       // Core p.94, step 6
      const k=CR.strikeWeapon(d.total-stopped,D.guard.ap,D.guard.hp);D.guard.hp=k.hp;
      if(k.broken){if(D.stuck&&D.stuck.tool==='weapon')loosen(D);D.disarmed=true;p.broke=D.id;}
      e.struck={name:W(D).name,...k};e.dice=thrown(d);
      await emit({t:'say',id:A.id,say:'Held off by the longer reach, the blow hits the '+W(D).name+' instead: '+d.total+(stopped?', '+stopped+' of it parried,':'')+' less '+D.guard.ap+' armour, '+(k.broken?'and it snaps!':k.hp+' Hit Points left.'),rule:'Core p.106'});
      return send('weapon');
    }
    const parried=p.reaction==='parry'&&p.dr.grade>=2&&!p.slip,def=parried?p.cross?{name:W(D).name+' and '+offName(D)+' crossed'}:p.parryTool==='shield'?slot(D):W(D):null;
    let roll=null;
    if(!p.loc){roll=die(20);p.loc=CR.hitLocation(roll);}
    e.loc=p.loc;
    const dm=damageDice(A,prof,{cramped:p.cramped,impale:p.impale,max:p.maximize});
    const M=parried?meet(p,p.cross?'cross':p.parryTool==='shield'?'shield':'weapon'):null;
    const size=M?M.size:p.cramped?CR.crampedSize(prof.size,reach().gap):prof.size,warded=D.ward.includes(p.loc)&&!p.slip&&sh(D)&&!useless(D,shieldArm);
    const b=CR.resolveBlow({damage:dm.total,attackSize:size,parry:M?{size:M.guard,enhanced:!!p.enhance}:null,wardSize:warded?sh(D).size-(M?M.less:0):null,
      armour:D.armour[p.loc],bypassArmour:!!p.bypassArmour,sunder:!!p.sunder});
    e.damage=dm.total;e.blocked=b.blocked;e.absorbed=b.absorbed;e.lost=b.wound;e.by=b.blockedBy;
    const why=M?CR.parryReason({attackSize:size,parrySize:M.guard,attackName:prof.name,parryName:def.name,enhanced:!!p.enhance})+(p.enhance?'':M.notes.map(n=>' '+n).join('')):null;
    await emit({t:'ledger',atk:A.id,def:D.id,roll,loc:p.loc,dice:dm,damage:dm.total,blocked:b.blocked,by:b.blockedBy,why,sizes:[size,M?M.guard:warded?sh(D).size:null],
      absorbed:b.absorbed,armour:D.armour[p.loc],bypass:!!p.bypassArmour,sunder:p.sunder?b.armourLost:0,wound:b.wound,before:D.hp[p.loc],max:D.maxHp[p.loc],
      weapon:p.cramped?'a cramped blow with the '+prof.name:prof.name,cramped:p.cramped,ward:b.blockedBy==='ward'});
    if(p.sunder)D.armour[p.loc]=Math.max(0,D.armour[p.loc]-b.armourLost);
    if(p.entangle)D.entangled={by:A.id,loc:p.loc,origin:p.ar,...(p.tool==='shield'?{tool:'shield'}:{})};
    const hurt=b.wound>0;let inj=null;
    if(p.bleed){
      if(hurt){if(!await resist(D,'Endurance',plain(D,'endurance'),p.ar,p.force&&!(p.force=false),'Core p.96: Bleed'))D.bleeding=e.bled=true;}
      else await emit({t:'say',id:A.id,say:'No blood without a wound: the Bleed is wasted.',rule:'Core p.96'});
    }
    if(p.stun&&hurt&&!await resist(D,'Endurance',plain(D,'endurance'),p.ar,p.force&&!(p.force=false),'Core p.99: Stun Location')){
      D.stunned[p.loc]=Math.max(D.stunned[p.loc]||0,b.wound+mine(D));e.stunned=true;
      await emit({t:'say',id:D.id,tone:'bad',say:D.name+"'s "+p.loc+' is stunned for '+b.wound+' turn'+(b.wound>1?'s':'')+'.',rule:'Core p.99'});
    }
    if(hurt)inj=await injure(D,p.loc,b.wound,p.ar,A);
    if(inj){e.level=inj.level;e.limb=inj.limb||null;e.drops=!!inj.drops;}
    if(p.impale&&hurt){
      const tool=p.tool,size0=prof.size;
      D.lodged.push({by:A.id,loc:p.loc,size:size0,key:prof.key,tool,guard:tool==='shield'?A.shieldGuard:A.guard});e.impale=true;
      if(!S.over&&CR.impaleIncapacitates(D.siz,size0))finish(A.id,D.name+' is run through and cannot go on: a '+prof.name+' is too big to fight with inside you.','injury');
      if(!S.over){
        const keep=await ask(A.id,{k:'impale',loc:p.loc,weapon:prof.name})!=='leave';e.held=keep;
        if(keep)A.stuck={tool,loc:p.loc};
        else if(tool==='shield')A.shieldLost=true;else{A.disarmed=true;A.dropped=0;A.lost=true;}
        await emit({t:'say',id:A.id,say:keep?'The '+prof.name+' stays in the wound, still in '+A.name+"'s hand. Pulling it out will hurt.":A.name+' leaves the '+prof.name+' in the wound.',rule:'Core p.97'});
      }else e.held=false;
    }else if(p.impale)await emit({t:'say',id:A.id,say:'Nothing got through, so nothing lodges.',rule:'Core p.97'});
    if(!S.over)await shove(p,e,prof,dm,A,D);
    const all=b.blocked>=dm.total&&dm.total>0;
    await send(hurt?b.blocked>0?b.blockedBy==='ward'?'partial-ward':'partial-parry':'wound':all?b.blockedBy==='ward'?'full-ward':'full-parry':dm.total===0?'zero':'armour');
  }
  // Bash (Core p.96) and Knockback (Core p.104), both from the damage before anything reduces it
  async function shove(p,e,prof,dm,A,D){
    const extra=dm.mv>0&&has(A,'Batter Down')&&modSteps(A)>modSteps(D)?dm.mv:0;        // braced: SIZ counts half again (Core p.91)
    const kb=CR.knockbackDistance(dm.total+extra,has(D,'Solid Stance')?Math.ceil(D.siz*1.5):D.siz),m=Math.max(kb,p.bash?CR.bashDistance(dm.total,prof.shield):0);
    if(m<=0)return;
    if(p.standFast)return emit({t:'say',id:D.id,say:D.name+' stands fast and is not moved.',rule:'Core p.99'});
    const go=Math.min(S.room[D.id],m),wall=p.bash&&m>S.room[D.id];S.room[D.id]-=go;
    if(go>0){S.apart=true;S.metres=Math.max(S.metres,go);freePins();}
    e.shoved=go;
    await emit({t:'say',id:D.id,say:D.name+' is knocked back '+go+' metre'+(go===1?'':'s')+(wall?' into the wall':'')+'.',rule:p.bash?'Core p.96':'Core p.104'});
    if((kb||wall)&&!D.prone){
      // Athletics, or Acrobatics, which is Easy against knockback alone (Core p.104). Both are Hard against a wall (p.96)
      const ath=plain(D,'athletics',[[wall?1:0,'the wall']]),acro=plain(D,'acrobatics',[[wall?1:0,'the wall']]);if(!acro.steps)acro.pct=Math.ceil(acro.pct*1.5);
      const tumble=acro.pct>ath.pct,s=tumble?acro:ath;
      if(!await check(D,(tumble?'Acrobatics':'Athletics')+' to stay up',s,wall?'Core p.96':'Core p.104')){D.prone=true;e.felled=true;}
    }
  }
  function freePins(){for(const f of [F.a,F.b]){f.pinned=null;f.entangled=null;}}

  /* ---------- the other things a turn can be ---------- */
  // getting up with an enemy on you: Brawn or Athletics against theirs (Core p.92)
  const standOf=f=>{const b=brawnOf(f),a=plain(f,'athletics');return a.pct>b.pct?{...a,skill:'Athletics'}:{...b,skill:'Brawn'};};
  // A weapon left in the wound can be taken hold of again while that hand is still empty (Core p.97)
  function leftIn(f){
    if(f.stuck)return null;
    return other(f).lodged.find(w=>w.by===f.id&&(w.tool==='shield'
      ?f.off&&f.shieldLost&&!useless(f,shieldArm)
      :(f.disarmed||f.guard.hp<=0)&&w.guard.hp>0&&!useless(f,weaponArm)&&!(T.W[w.key].two&&useless(f,shieldArm))))||null;
  }
  function turnOptions(f){
    const d=other(f),r=reach(),list=[],add=(id,label,cost,x)=>list.push({id,label,cost,...x});
    if(cannotAct(f))return [{id:'wait',label:'Lose the turn',cost:1}];
    if(S.apart){
      if(!f.prone)add('engage',S.metres>3?'Close the distance':'Step back in',S.metres>3?1:0);
    }else{
      if(canAttack(f))add('attack','Attack',1,{...styleOf(f,'weapon',true),vsWeapon:!reachesBody(f),cramped:cramped(f)});
      if(canShieldStrike(f))add('shield',f.off?'Strike with your '+offName(f):'Shield strike',1,styleOf(f,'shield',true));
      if(r.active&&!legsStuck(f)&&!f.stuck&&!d.stuck){
        if(r.longer!==f.id&&S.range!=='short')add('close','Get inside',1,evadeOf(f));
        if(r.longer===f.id&&S.range==='short')add('open','Get some distance',1,getOut(f,'long'));
      }
    }
    if(canStand(f))add('stand','Get up',1,S.apart?{}:standOf(f));
    if(f.stuck&&!S.apart&&!armsFor(f,f.stuck.tool).some(l=>useless(f,l)))add('pull','Pull the weapon out',1,brawnOf(f));
    else if(leftIn(f)&&!S.apart)add('pull','Grab your weapon and pull it out',1,brawnOf(f));
    if(f.pinned)add('unpin','Wrench your '+(f.pinned==='shield'?offName(f):f.pinned)+' free',1,breakFree(f));
    if(caught(f))add('untangle','Break free',1,breakFree(f));
    if(caught(d)&&d.entangled.by===f.id&&!d.prone&&!f.disarmed)add('yank','Yank them off their feet',1);
    if(f.disarmed||f.guard.hp<=0){
      const hand=!useless(f,weaponArm)&&!(W(f).two&&useless(f,shieldArm));
      if(f.guard.hp>0&&!f.lost&&hand)add('pickup',f.dropped>3?'Go after your weapon':f.recovering?'Ready your weapon':'Grab your weapon',1);
      if(f.side&&f.side!==f.weapon&&!useless(f,weaponArm))add('draw','Draw your '+T.W[f.side].name.toLowerCase(),1);
    }else if(f.stuck&&f.stuck.tool==='weapon'&&f.side&&f.side!==f.weapon)add('letgo','Let go and draw your '+T.W[f.side].name.toLowerCase(),1);
    if(real(f)&&canUseShield(f)&&!S.apart)add('ward',f.ward.length?'Move your ward':'Ward with your shield',0);
    if(!S.apart&&!f.prone&&!legsStuck(f)&&!f.stuck&&!d.stuck)add('apart','Break away',1,has(f,'Cautious Fighter')?{sure:true}:getOut(f,'apart'));
    if(!S.apart)add('hold','Hold, and save the action for defence',0);else add('wait','Catch your breath',1);
    return list;
  }
  async function changeRange(f,to){
    const d=other(f);f.ap--;
    await emit({t:'move',id:f.id,to,say:f.name+(to==='short'?' tries to get inside.':to==='long'?' tries to open the distance.':' tries to break away.'),rule:'Core pp.106-107'});
    const sure=to==='apart'&&has(f,'Cautious Fighter');
    if(sure)await emit({t:'say',id:f.id,say:'Cautious Fighter: '+f.name+' is away before anyone can stop it.',rule:'Core p.89'});
    const opts=[{id:'permit'}];
    if(!sure&&d.ap>0&&!cannotAct(d)){opts.push({id:'oppose',...evadeOf(d)});if(canUseWeapon(d)&&!winded(d)&&!barred(d))opts.push({id:'intercept',...styleOf(d,'weapon',true)});}
    let c=opts.length>1?await ask(d.id,{k:'range',opts,foe:f.id,to}):'permit';if(!opts.some(q=>q.id===c))c='permit';
    const shift=()=>{if(to==='apart'){S.apart=true;S.metres=Math.max(1,S.metres);freePins();}else S.range=to;};
    if(c==='permit'){shift();if(!sure)await emit({t:'say',id:d.id,say:d.name+' lets them.'});return emit({t:'state',moved:f.id});}
    d.ap--;d.delaying=false;
    if(c==='oppose'){
      const r=await contest(f,'Evade',getOut(f,to),d,'Evade',evadeOf(d),'Core p.107');
      if(r.wins)shift();
      return emit({t:'state',moved:r.wins?f.id:null});
    }
    // intercept: a free swing at the one moving, who gets there whatever happens
    const p={atk:d.id,def:f.id,tool:'weapon',reaction:'evade',parryTool:null,chosen:[],maximize:0,left:0,cramped:cramped(d),vsWeapon:to==='apart'&&!reachesBody(d),intercept:true};
    d.struck=true;
    await emit({t:'declare',id:d.id,tool:'weapon',intercept:true});
    p.ar=await skill(d,'Attack',styleOf(d,'weapon',true),'attack');
    await emit({t:'defend',id:f.id,how:'evade',intercept:true});
    p.dr=await skill(f,'Evade',getOut(f,to),'evade');over100(p);
    p.evaded=CR.opposedWins(p.dr,p.ar);
    if(to==='apart')p.apartAfter=f.id;else p.rangeAfter=to;
    await effects(p);await land(p);
  }
  async function pullFree(f){
    const w=leftIn(f);
    if(w){f.stuck={tool:w.tool,loc:w.loc};if(w.tool==='shield')f.shieldLost=false;else{f.weapon=w.key;f.guard=w.guard;if(f.side===w.key)f.side=null;f.lost=false;f.disarmed=false;}
      await emit({t:'say',id:f.id,say:f.name+' takes hold of the weapon again.',rule:'Core p.97'});await emit({t:'state'});}
    const d=other(f),s=f.stuck,prof=s.tool==='shield'?slot(f):W(f);f.ap--;
    await emit({t:'move',id:f.id,to:'pull',say:f.name+' heaves on the '+prof.name+'.',rule:'Core p.97'});
    // Core p.97: unopposed unless they resist, and someone who cannot act (insensible, or too tired) cannot
    let r;
    if(cannotAct(d)){const s=brawnOf(f),x=read(die(100),s.pct);r={x,wins:x.grade>=2};
      await emit({t:'check',id:f.id,label:'Brawn',...x,base:s.base,steps:s.steps,whyHard:s.why,rule:'Core p.97'});}
    else r=await contest(f,'Brawn',brawnOf(f),d,'Brawn',brawnOf(d),'Core pp.39, 97');
    if(!r.wins)return emit({t:'state'});
    f.stuck=null;const mineIn=d.lodged.findIndex(w=>w.by===f.id&&w.loc===s.loc&&w.tool===s.tool&&w.key===prof.key);if(mineIn>=0)d.lodged.splice(mineIn,1);
    const out=Array.from({length:prof.dice[0]},()=>die(prof.dice[1])),raw=out.reduce((x,y)=>x+y,0)+prof.bonus,lost=CR.withdrawalDamage(raw,prof.barbed);
    await emit({t:'say',dice:out.map(v=>({sides:prof.dice[1],value:v})),id:d.id,tone:'bad',say:'It tears out: '+raw+(prof.barbed?' in full, because it is barbed':', halved to '+lost)+'. Armour does not help.',rule:'Core p.97'});
    const inj=await injure(d,s.loc,lost,r.x,f);
    await emit({t:'withdraw',atk:f.id,def:d.id,loc:s.loc,lost,level:inj.level,limb:inj.limb||null,drops:!!inj.drops,defeated:!!S.over&&!deferring});await emit({t:'state'});
  }
  async function act(f,c){
    const d=other(f);
    switch(c){
      case 'attack':await attack(f,'weapon');return true;
      case 'shield':await attack(f,'shield');return true;
      case 'close':await changeRange(f,'short');return true;
      case 'open':await changeRange(f,'long');return true;
      case 'apart':await changeRange(f,'apart');return true;
      case 'engage':{const cost=S.metres>3?1:0;f.ap-=cost;S.apart=false;S.metres=0;S.range=reach().active?'long':'even';
        await emit({t:'state',moved:f.id,say:f.name+' closes in.'});return cost>0;}
      case 'ward':{const got=await ask(f.id,{k:'ward',n:sh(f).cover,now:f.ward.slice()});const want=(got||[]).filter(l=>LOCS.includes(l)).slice(0,sh(f).cover);f.ward=want.length?joinedTo(want[0],want):[];
        await emit({t:'say',id:f.id,say:f.name+(f.ward.length?' sets the shield over: '+f.ward.join(', ')+'.':' drops the ward.'),rule:'Core pp.93, 105'});await emit({t:'state'});return false;}
      case 'stand':{
        f.ap--;
        if(S.apart){f.prone=false;await emit({t:'say',id:f.id,say:f.name+' gets up.',rule:'Core p.92'});}
        else{const x=standOf(f),y=standOf(d);
          const r=await contest(f,x.skill,x,d,y.skill,y,'Core p.92');if(r.wins)f.prone=false;}
        await emit({t:'state'});return true;}
      case 'pull':await pullFree(f);return true;
      case 'unpin':case 'untangle':{
        f.ap--;const r=await contest(f,'Brawn',breakFree(f),d,'Brawn',brawnOf(d),'Core pp.39, 97-98');
        if(r.wins){if(c==='unpin')f.pinned=null;else f.entangled=null;}
        await emit({t:'say',id:f.id,say:r.wins?f.name+' is free.':f.name+' is still stuck.'});await emit({t:'state'});return true;}
      case 'yank':{
        f.ap--;const k=CR.tripResistSkills(d.acrobatics>0).sort((x,y)=>d[y]-d[x])[0];
        await emit({t:'say',id:f.id,say:f.name+' hauls on the tangled '+d.entangled.loc+'.',rule:'Core p.97'});
        const up=await resist(d,k[0].toUpperCase()+k.slice(1),plain(d,k),d.entangled.origin,false,'Core pp.97, 101');if(!up)d.prone=true;
        await emit({t:'trip',by:f.id,on:d.id,fell:!up});await emit({t:'state'});return true;}
      case 'pickup':
        f.ap--;
        if(f.dropped>3){f.dropped=0;await emit({t:'say',id:f.id,say:f.name+' goes after the weapon.'});}
        else if(f.recovering){f.recovering=false;f.disarmed=false;await emit({t:'say',id:f.id,say:f.name+' has the '+W(f).name+' ready again.',rule:'Core p.92'});}
        else{f.recovering=true;f.dropped=0;await emit({t:'say',id:f.id,say:f.name+' has a hand on it. Readying it takes another action.',rule:'Core p.92'});}
        await emit({t:'state'});return true;
      case 'letgo':f.stuck=null;f.lost=true; // falls through to drawing the second weapon
      case 'draw':
        f.ap--;f.weapon=f.side;f.side=null;f.guard={ap:W(f).ap,hp:W(f).hp};f.disarmed=false;f.recovering=false;f.dropped=0;f.lost=false;f.pinned=f.pinned==='weapon'?null:f.pinned;
        S.range=reach().active?(S.range==='short'?'short':'long'):'even';
        await emit({t:'say',id:f.id,say:f.name+' draws a '+W(f).name.toLowerCase()+'.',rule:'Core p.92: Ready Weapon'});await emit({t:'state'});return true;
      case 'hold':f.delaying=true;await emit({t:'say',id:f.id,say:f.name+' waits, saving the action to defend with.',rule:'Core p.91: Delay'});return true;
      case 'yield':finish(d.id,f.name+' yields.','concede');return true;
      default:f.ap--;await emit({t:'say',id:f.id,say:f.name+(cannotAct(f)?' is reeling and loses the turn.':' catches a breath.')});return true;
    }
  }
  function tick(f){                                   // what lasts "turns" counts the fighter's own turns
    for(const k of ['skipAttack','pressed','overextended'])if(f[k]>0)f[k]--;
    for(const l of Object.keys(f.stunned))if(--f.stunned[l]<=0)delete f.stunned[l];
    if(f.blindFresh)f.blindFresh=false;else if(f.blinded>0)f.blinded--;
  }
  async function turn(f){
    S.turn=f.id;S.action++;
    if(f.delaying){f.delaying=false;f.ap=Math.max(0,f.ap-1);await emit({t:'say',id:f.id,say:f.name+' never needed the saved action. It is gone.',rule:'Core p.91'});}
    if(f.ap<=0)return;
    if(f.remiseFrom){
      const s=F[f.remiseFrom],hand=f.remiseTool||'weapon';f.remiseFrom=null;
      if(hand==='shield'?canShieldStrike(s):canAttack(s)){
        if(s.ap>0){await emit({t:'turn',id:f.id,remise:s.id});await attack(s,hand,{remise:true});if(!S.over)tick(f);return;}
        await emit({t:'say',id:s.id,say:s.name+' has no Action Point left for the Remise.',rule:'Core p.91'});}
    }
    await emit({t:'turn',id:f.id});
    for(let guard=0;guard<6&&!S.over;guard++){
      const opts=turnOptions(f);let c=await ask(f.id,{k:'turn',opts});
      if(c!=='yield'&&!opts.some(q=>q.id===c))c=opts[0].id;
      if(guard===5&&opts.find(q=>q.id===c).cost===0&&c!=='hold')c=S.apart?'wait':'hold';
      if(await act(f,c))break;
    }
    if(!S.over)tick(f);
  }

  /* ---------- rounds (Core pp.78-79, 90) ---------- */
  function setOrder(){
    for(const f of [F.a,F.b])f.initiative=f.init+f.initRoll-f.initPenalty-T.fatigue[Math.min(9,f.fatigue)].init;
    S.tie=F.a.initiative===F.b.initiative;S.order=F.a.initiative>=F.b.initiative?['a','b']:['b','a'];
  }
  async function endRound(){
    for(const f of [F.a,F.b]){
      if(++f.exertion<Math.ceil(Math.max(1,f.con)/5))continue;
      f.exertion=0;
      if(!await check(f,'Endurance against tiring',plain(f,'endurance'),'Core pp.78-79')){f.fatigue=Math.min(9,f.fatigue+1);
        await emit({t:'say',id:f.id,tone:'bad',say:f.name+' is '+T.fatigue[f.fatigue].name+'.',rule:'Core p.79'});}
      if(f.fatigue>=7){finish(other(f).id,f.name+' collapses, spent.','exhaustion');return;}
    }
    for(const f of [F.a,F.b])if(f.bleeding){
      f.fatigue=Math.min(9,f.fatigue+1);
      await emit({t:'say',id:f.id,tone:'bad',say:f.name+' is bleeding: now '+T.fatigue[f.fatigue].name+'.',rule:'Core pp.71, 96'});
      if(f.fatigue>=7){finish(other(f).id,f.name+' collapses from blood loss.','exhaustion');return;}
    }
  }
  async function run(){
    for(const f of [F.a,F.b])f.initRoll=die(10);
    setOrder();S.range=reach().active?'long':'even';
    if(F.b.kind==='ai')for(const f of [F.a,F.b])if(f.kind==='ai'&&real(f)&&canUseShield(f))f.ward=LOCS.slice(0,sh(f).cover);
    await emit({t:'start',rolls:{a:F.a.initRoll,b:F.b.initRoll},init:{a:F.a.initiative,b:F.b.initiative},first:S.tie?null:S.order[0]});
    while(!S.over&&S.round<60){
      S.round++;S.cycle=0;
      for(const f of [F.a,F.b])f.struck=false;
      for(const f of [F.a,F.b])f.ap=Math.max(0,f.apMax-T.fatigue[Math.min(9,f.fatigue)].ap);
      setOrder();await emit({t:'round',n:S.round,tie:S.tie,first:S.order[0]});
      if(F.a.ap<=0&&F.b.ap<=0){finish(null,'Neither fighter can lift an arm.','exhaustion');break;}
      while(!S.over&&(F.a.ap>0||F.b.ap>0)){
        S.cycle++;
        const o=S.tie&&S.cycle%2===0?['b','a']:S.order.slice();
        // Core p.90: tied Initiative acts at the same moment. arena: they are played one after the other, taking turns
        // to go first, and a fighter dropped by the first still gets the turn they were taking (as they were before it).
        const second=F[o[1]],before=S.tie&&second.ap>0?clone(second):null;
        if(before)deferring=second.id;
        await turn(F[o[0]]);deferring=null;
        if(S.over&&before&&S.over.winner===o[0]&&S.over.how!=='concede'){
          const held=S.over;S.over=null;
          await emit({t:'say',id:second.id,tone:'bad',say:'They moved at the same moment: '+second.name+' still gets this turn.',rule:'Core p.90'});
          const after=clone(second);Object.assign(second,before);
          await turn(second);
          const both=S.over&&S.over.winner===second.id;
          Object.assign(second,after);
          S.over=both?{winner:null,reason:'Both go down together.',how:'injury',both:true}:held;S.over.late=second.id;
          break;
        }
        if(!S.over)await turn(second);
      }
      if(!S.over)await endRound();
    }
    if(!S.over)finish(null,'The bell goes. Nobody has won.','time');
    await emit({t:'end',...S.over});
    return S.over;
  }
  const api={run,F,S,T,other,reach,reachOf,turnOptions,styleOf,evadeOf,plain,wound,caught,canUseWeapon,canUseShield,cramped,reachesBody,effectList,beaten,barred,rnd,W,sh,real,offName,guardSize,blowSize,meet,disarmOf,willOf,has};
  return api;
}

/* ---------- the computer's choices: only ever picks from the legal list it is given ---------- */
// tactic: small leanings, so opponents feel different
const TACTIC={
  steady:{},
  wild:{defend:-22,effects:{maximize:14,bash:10,bleed:10,trip:4}},
  careful:{defend:16,effects:{overextend:14,press:12,withdraw:4,pinWeapon:8}},
  dancer:{evade:.55,effects:{trip:14,blind:14,remise:12,choose:8}},
  butcher:{defend:-6,effects:{bleed:24,choose:10}},
  wrestler:{defend:4,effects:{trip:26,disarm:14,entangle:24,pinWeapon:12}},
  spear:{defend:4,effects:{impale:18,open:24,press:12},intercept:.85},
  breaker:{defend:-14,effects:{stun:18,bash:18,damageWeapon:14}},
  master:{defend:10,effects:{choose:14,disarm:10,overextend:10,trip:10,bypassArmour:10}}
};
// the effects on offer, best first, as this fighter would see them. With no r there is no spread: what the coach shows
function rank(bout,id,list,r){
  const f=bout.F[id],d=bout.other(f),t=TACTIC[f.tactic]||{},low=Math.min(...LOCS.map(l=>d.hp[l])),arm=LOCS.some(l=>d.armour[l]>0);
  const w={bleed:67,impale:76,bash:52,stun:68,choose:46+(low<=2?29:0),press:40+(d.ap>=2?20:0),trip:44+f.brawn/12,maximize:64,bypassArmour:arm?75:16,circumventParry:90,
    overextend:44+(d.ap>=2?18:0),close:78,open:74,arise:88,compel:84,remise:d.ap>0?60:30,withdraw:20,disarm:68,damageWeapon:d.guard.hp<=4?72:26,enhance:85,blind:73,
    standFast:18,accidental:92,scar:8,flurry:f.ap>1?72:50,sunder:arm?46:4,forceFailure:52,pinWeapon:70,prepareCounter:24,entangle:72,slip:95};
  return list.map(x=>[x,(w[x]??12)+(r?((t.effects||{})[x]||0)+r()*16:0)]).sort((x,y)=>y[1]-x[1]).map(x=>x[0]);
}
function computer(bout,id,q,rnd){
  const f=bout.F[id],d=bout.other(f),t=TACTIC[f.tactic]||{},r=rnd||bout.rnd,chance=x=>r()<x;
  switch(q.k){
    case 'turn':{
      const has=n=>q.opts.some(o=>o.id===n);
      if(has('engage'))return 'engage';
      if(has('stand')&&(bout.S.apart||f.ap>1||!has('attack')))return 'stand';
      if(has('unpin')&&f.pinned==='weapon')return 'unpin';
      if(has('untangle')&&(!bout.canUseWeapon(f)||chance(.5)))return 'untangle';
      if(has('yank')&&chance(.7))return 'yank';
      if(has('pull')&&(f.stuck||!has('draw')))return 'pull';
      if(has('draw'))return 'draw';
      if(has('pickup'))return 'pickup';
      const c=has('close')?'close':has('open')?'open':null;
      if(c&&!f.prone&&chance(has('attack')&&bout.reachesBody(f)?.45:.8))return c;
      if(has('ward')&&!f.ward.length&&f.kind==='ai')return 'ward';
      const at=q.opts.find(o=>o.id==='attack');
      if(f.off&&has('shield')&&(!at||at.cramped||at.vsWeapon))return 'shield';
      if(has('attack'))return 'attack';
      if(has('shield'))return 'shield';
      if(has('stand'))return 'stand';
      return !bout.canUseWeapon(f)&&!bout.canUseShield(f)&&!Object.keys(f.stunned).length&&!bout.barred(f)&&!has('unpin')&&!has('untangle')?'yield':has('hold')?'hold':'wait';
    }
    case 'react':{
      const has=n=>q.opts.find(o=>o.id===n),g=q.p.ar.grade;
      const worry=(g>=3?80:g===2?62:g===0?34:12)+(f.ap>1?14:-10)+(LOCS.some(l=>f.hp[l]<=2)?10:0)+(t.defend||0)+r()*14;
      if(g>=2&&!f.prone&&has('evade')&&chance(t.evade||0))return 'evade';
      if(worry<50)return 'none';
      if(f.off){const n=0,big=x=>{const m=bout.meet(q.p,x==='parry'?'weapon':x);return Math.min(0,m.guard-m.size);},l=['parry','shield','cross'].filter(has).sort((x,y)=>(big(y)>=n)-(big(x)>=n)||(x==='cross')-(y==='cross')||big(y)-big(x));if(l.length)return l[0];}
      return has('shield')?'shield':has('parry')?'parry':g>=2&&has('evade')?'evade':'none';
    }
    case 'effect':return rank(bout,id,q.list,r)[0];
    case 'loc':return LOCS.slice().sort((x,y)=>(d.hp[x]+d.armour[x]*1.5+(d.ward.includes(x)?4:0))-(d.hp[y]+d.armour[y]*1.5+(d.ward.includes(y)?4:0)))[0];
    case 'range':{const has=n=>q.opts.some(o=>o.id===n);return has('intercept')&&chance(t.intercept??.55)?'intercept':has('oppose')?'oppose':'permit';}
    case 'ward':{                                     // the weakest set of neighbouring locations
      let best=[],low=Infinity;
      for(let m=1;m<1<<LOCS.length;m++){const l=LOCS.filter((_,i)=>m>>i&1);if(l.length!==q.n||!joined(l))continue;
        const v=l.reduce((n,x)=>n+f.hp[x]+f.armour[x],0);if(v<low){low=v;best=l;}}
      return best;}
    case 'pin':return q.list[0];
    case 'smash':return 'shield';
    case 'riposte':return f.ap>1||chance(.5)?'yes':'no';
    case 'watch':{const tr=bout.W(d).traits;return tr.includes('bleed')?'bleed':tr.includes('impale')?'impale':'choose';}
    case 'back':return 'trip';
    case 'impale':return f.side&&chance(.4)?'leave':'keep';
    case 'luck':return q.for==='own'&&chance(.6)?'yes':'no';
    case 'mitigate':return 'yes';
  }
  return null;
}
const api={createBout,computer,rank,tables,pageTables,rngFrom,hashSeed,LOCS,GRADE,TACTIC,TRAITS,traitWorks,offHandFits,joined,joinedTo};
root.PitEngine=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
