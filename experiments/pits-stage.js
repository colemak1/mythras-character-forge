// The Pits stage: the animated stick-figure arena (from the "the-pits-mythras"
// prototype, adapted to the Forge's own combat engine).
// PRESENTATION ONLY. It reads the engine's log entries (their meta carries the
// resolved facts of each blow) and fighter state, and draws them. It never
// rolls, spends AP, changes HP or decides anything: every rule, die and choice
// comes from the engine in practice-combat.html.

// ---------------------------------------------------------------------------
// Pure part (no DOM): cues, outcomes, weapon drawing kinds, rig geometry, aim.
// Tested in tests/pits-stage.cjs.
// ---------------------------------------------------------------------------
const PSTAGE_LOCS={Head:'head',Chest:'chest',Abdomen:'abdomen','Right Arm':'rarm','Left Arm':'larm','Right Leg':'rleg','Left Leg':'lleg'};
const PSTAGE_LOCNAME={head:'head',chest:'chest',abdomen:'abdomen',rarm:'right arm',larm:'left arm',rleg:'right leg',lleg:'left leg'};
const PSTAGE_LOCRE='(Head|Chest|Abdomen|Right Arm|Left Arm|Right Leg|Left Leg)';
// names: {a:'Kethan', b:'Marek'}. Returns null when an entry needs no animation.
function pitsStageCue(entry,names){
  if(!entry)return null;
  const t=String(entry.title||''),b=String(entry.body||''),m=entry.meta||{};
  const other=id=>id==='a'?'b':'a';
  const idOf=text=>['a','b'].find(id=>names[id]&&String(text).startsWith(names[id]))||null;
  const actor=m.actor||idOf(t)||idOf(b);
  const grade=((/[—-]\s*(CRITICAL|SUCCESS|FAILURE|FUMBLE)\b/.exec(b)||/\(\s*(CRITICAL|SUCCESS|FAILURE|FUMBLE)\b/.exec(b)||[])[1]||'').toLowerCase();
  const good=grade==='success'||grade==='critical';
  let r;
  if(/(?: attacks| makes a Remise attack| strikes with the shield)$/.test(t))
    return {type:'attack',actor,grade,good,shield:/shield$/.test(t)||m.tool==='shield',exid:m.exid||0};
  if(/ parries( with shield)?$/.test(t))return {type:'parry',actor,grade,good,shield:/shield$/.test(t)||m.tool==='shield',exid:m.exid||0};
  if(/ evades$/.test(t))return {type:'evade',actor,grade,good,exid:m.exid||0};
  if((r=new RegExp(' hits '+PSTAGE_LOCRE+'$').exec(t))&&m.impact)
    return {type:'hit',actor:m.actor||actor,target:m.impact.target,loc:PSTAGE_LOCS[m.impact.location]||PSTAGE_LOCS[r[1]],lost:m.impact.hpLost||0,px:m.px||null};
  // contacts that are not a blow to the body (audit CA-08): the weapon is struck (Damage Weapon, or a longer weapon
  // attacked, Core p.106), an Impale is withdrawn and the withdrawal's own injury; and a fighter's own Accidental
  // Injury (CL-04)
  if(t==='Weapon struck')return {type:'weapon',actor:m.actor||null,px:m.px||null};
  if(t==='Withdraw Impale')return {type:'withdraw',actor,ok:/weapon withdrawn/.test(b)};
  if(t==='Withdrawal injury'&&m.impact)
    return {type:'withdrawHit',actor:m.actor||actor,target:m.impact.target,loc:PSTAGE_LOCS[m.impact.location]||'chest',lost:m.impact.hpLost||0};
  if(t==='Accidental Injury'&&m.impact)return {type:'selfhit',actor:m.impact.target,target:m.impact.target,loc:PSTAGE_LOCS[m.impact.location]||'chest',lost:m.impact.hpLost||0};
  if(t==='No Damaging Hit')return {type:'deflect',actor:m.actor||null,evaded:/evades/.test(b),px:m.px||null};
  if((t==='Hit Location'||t==='Choose Location')&&m.location)
    return {type:'locate',target:m.target||other(actor),loc:PSTAGE_LOCS[m.location],chosen:t==='Choose Location'};
  if(t==='Choose Location'&&(r=new RegExp("targets .*?'s "+PSTAGE_LOCRE+'\\.').exec(b)))
    return {type:'locate',target:other(actor),loc:PSTAGE_LOCS[r[1]],chosen:true};
  if(t==='Trip Opponent'&&/falls prone|remains standing/.test(b))return {type:'trip',actor,target:other(actor),fell:/falls prone/.test(b)};
  if(t==='Disarm Opponent'&&/lands \d+m away|drops the weapon/.test(b))
    return {type:'disarm',actor:m.actor||actor,target:m.target||other(actor),metres:+((/lands (\d+)m/.exec(b)||[])[1]||0)};
  if(t==='Regain Footing'&&/Stands up|stands unopposed/.test(b))return {type:'stand',actor:actor};
  // the Arise effect (Core p.96): the defender is on its feet again as part of the exchange it was won in
  if(t==='Arise'&&actor)return {type:'arise',actor};
  if((r=new RegExp('^(SERIOUS|MAJOR) WOUND · '+PSTAGE_LOCRE+'$').exec(t)))return {type:'wound',level:r[1].toLowerCase(),loc:PSTAGE_LOCS[r[2]]};
  if(t==='Limb Disabled'){const lr=new RegExp(PSTAGE_LOCRE).exec(b);return {type:'limb',leg:/Leg/.test(b),loc:lr?PSTAGE_LOCS[lr[1]]:null,who:idOf(b)};}
  if(t==='Weapon Dropped')return {type:'drop',actor:m.actor||idOf(b)};
  // tied Initiative: the fighter this blow has finished still acts once this cycle before it goes down (Core p.90)
  if(t==='Falling'&&/is going down/.test(b))return {type:'falling',actor:m.actor||idOf(b)};
  if(t==='Press Advantage')return {type:'press',actor,target:other(actor),name:t};
  // (the engine's line names the one overextended first: "X cannot attack on the next Turn")
  if(t==='Overextend Opponent'){const tg=idOf(b)||(m.actor?other(m.actor):null);return tg?{type:'overextend',actor:other(tg),target:tg}:null;}
  if(t==='Impaled Weapon')return {type:'lodge',actor};
  if(t==='FIGHT ENDS'){
    // only what the engine's own wording says: a concession, an injury, or blood loss/exhaustion; nothing is inferred from the damage
    // (a wound is checked first: a Major Limb Wound's text also mentions blood loss, as a deadline after the fight)
    // (Compel Surrender: "surrenders under threat", or "capitulates" after Force Failure; drawn with a white flag)
    const how=/surrenders under threat|capitulates/i.test(b)?'surrender':/concede/i.test(b)?'concede':/\bWound to\b/.test(b)?'injury':/blood loss|fatigue|exertion|exhaustion|neither fighter/i.test(b)?'fatigue':'injury';
    return {type:'end',winner:idOf(b),how};
  }
  return null;
}
// What a resolved blow looked like, from the engine's own facts (px). One of:
// wound, partial-parry, partial-ward, full-parry, full-ward, armour, zero (hits);
// evaded, parried, miss, fumble (no damaging hit).
function pitsStageOutcome(cue,ex){
  const px=cue.px||{};
  if(cue.type==='hit'){
    if(cue.lost>0)return px.blocked>0?(px.blockedBy==='ward'?'partial-ward':'partial-parry'):'wound';
    if(px.blocked>0&&px.afterParry===0)return px.blockedBy==='ward'?'full-ward':'full-parry';
    if(px.armour>0)return 'armour';
    return 'zero';
  }
  if(px.evaded||cue.evaded)return 'evaded';
  const react=px.react||(ex&&ex.react),grade=px.reactGrade!=null?px.reactGrade:(ex?ex.reactGrade:null);
  if(react==='parry'&&grade>=2)return 'parried';
  return (px.aGrade===0||(ex&&ex.aGrade===0))?'fumble':'miss';
}
// How long the replay should stay on a beat so its animation can finish (ms).
// Windup and guard are held through the dice (exPose), so a beat only needs its own motion plus a short read;
// the dice tray is the reading pause. Targets follow the prototype: strike ~120ms, hit 100+170ms, recover ~250ms.
const PSTAGE_HOLD={weapon:1100,withdraw:600,withdrawHit:1100,selfhit:900,attack:350,parry:350,evade:650,hit:1100,deflect:1100,locate:500,trip:900,disarm:1000,stand:500,wound:600,limb:600,lodge:600,end:1800};
function pitsStageHold(entry,names,fallback){
  const c=pitsStageCue(entry,names);return c&&PSTAGE_HOLD[c.type]?PSTAGE_HOLD[c.type]:fallback;
}
// How a weapon (an engine ARENA_WEAPONS key) is drawn. Unknown keys get a
// plain haft rather than a wrong blade.
function pitsStageWeaponKind(key,reach){
  const k=String(key||'');
  if(/^(dagger|knife|main-gauche)$/.test(k))return {kind:'blade',len:50};
  if(/^(shortsword|hatchet)$/.test(k))return /hatchet/.test(k)?{kind:'axe',len:58}:{kind:'blade',len:68};
  if(/^(falchion|sabre|scimitar)$/.test(k))return {kind:'blade',len:84};
  if(/^rapier$/.test(k))return {kind:'blade',len:112,thin:1};
  if(/^(sword|longsword)$/.test(k))return {kind:'blade',len:k==='sword'?92:104};
  if(/^(greatsword|longsword-2h)$/.test(k))return {kind:'blade',len:k==='greatsword'?130:118};
  if(k==='battleaxe-2h')return {kind:'axe',len:90,two:1};
  if(/axe/.test(k)&&!/halberd/.test(k))return {kind:'axe',len:/great/.test(k)?120:84};
  if(/^(halberd-poleaxe|glaive-rhomphaia)$/.test(k))return {kind:'polearm',len:176};
  if(/^trident$/.test(k))return {kind:'trident',len:150};
  if(/^(spear)$/.test(k))return {kind:'spear',len:150};
  if(/^(longspear|xyston)$/.test(k))return {kind:'spear',len:190};
  if(/^pike-sarissa$/.test(k))return {kind:'spear',len:230};
  if(/^quarterstaff$/.test(k))return {kind:'staff',len:132};
  if(/^(club|mace)$/.test(k))return {kind:'club',len:k==='club'?66:70};
  if(/^(great-club|great-hammer)$/.test(k))return {kind:'club',len:118};
  if(/^military-pick$/.test(k))return {kind:'pick',len:82};
  if(/^(flail|military-flail|ball-chain|chain)$/.test(k))return {kind:'chain',len:/military/.test(k)?110:84};
  if(/^whip$/.test(k))return {kind:'whip',len:150};
  if(/^net$/.test(k))return {kind:'net',len:70};
  return {kind:'staff',len:Math.max(60,Math.min(150,(+reach||2)*40+30))};
}
// Plain description of what to draw for one fighter (pure). f is an engine
// fighter (or a clone of one from the replay).
function pitsStageLook(f){
  const w=(typeof ARENA_WEAPONS!=='undefined'&&ARENA_WEAPONS[f.weapon])||{};
  const hand=f.weaponHand||'Right Arm';
  const level=loc=>CombatRules.woundLevel(f.hp[loc],f.maxHp[loc]);
  const out=loc=>(f.disabled||[]).includes(loc)&&!(f.partialLimbs&&f.partialLimbs[loc]);
  const parts={};
  for(const [name,key] of Object.entries(PSTAGE_LOCS))parts[key]=level(name);
  // (with the engine's handedness: the movement holds the weapon in one hand or two as the rules say, CA-05)
  const wk={...pitsStageWeaponKind(f.weapon,w.reach),hands:w.twoHanded?2:1};
  return {weapon:wk.kind,wk,swap:hand==='Left Arm',
    armed:!f.disarmed,prone:!!f.prone,parts,shield:!!f.shield&&f.shield!=='none'&&!f.shieldLost,
    // which shield (the engine's key: buckler, heater, kite...), so it is drawn and meets blows at its own size
    shieldKey:f.shield&&f.shield!=='none'?String(f.shield):null,
    // an arm hangs limp only when the engine has disabled it (a failed Endurance test), not just because its hit points are low
    limp:{rarm:out('Right Arm'),larm:out('Left Arm')},
    // a weapon or shield the other has pinned (Pin Weapon, Core p.97): held down until freed (audit CA-12)
    pinned:f.pinnedGear==='weapon'||f.pinnedGear==='shield'?f.pinnedGear:null,pressed:(f.pressedTurns||0)>0,scale:Math.max(.92,Math.min(1.1,.95+((+f.siz||13)-13)*.012))};
}
// What the engine says is stuck in, or wrapped around, a fighter right now (pure).
// lodged: [{loc,weapon,holder,held}] from impaledWounds; held when the wielder
// still has hold of it (their impaledWeapon points at this wound).
function pitsStageLodged(fighters,id){
  const v=fighters[id];if(!v)return [];
  return (v.impaledWounds||[]).filter(w=>w&&w.loc).map(w=>{
    const h=fighters[w.attacker],held=!!(h&&h.impaledWeapon&&h.impaledWeapon.target===id&&h.impaledWeapon.loc===w.loc);
    return {loc:PSTAGE_LOCS[w.loc]||'chest',weapon:w.weapon||(h&&h.weapon)||'sword',holder:w.attacker,held};
  });
}
function pitsStageEntangle(fighters,id){
  const v=fighters[id];return v&&v.entangled&&v.entangled.by?{loc:PSTAGE_LOCS[v.entangled.loc]||'rarm',by:v.entangled.by}:null;
}

// ----- Rig geometry (units are the drawing's own; y grows downward) -----
const PS_IDLE={t:5,hd:0,a1:58,a2:46,w:128,ba1:-18,ba2:-34,l1:30,l2:-34,bl1:-28,bl2:16,dx:0,lift:0};
const PS_KEYS=Object.keys(PS_IDLE);
const psRad=a=>a*Math.PI/180,psDeg=r=>r*180/Math.PI;
const psDir=(a,l)=>[Math.sin(psRad(a))*l,Math.cos(psRad(a))*l];
const psAdd=(p,q)=>[p[0]+q[0],p[1]+q[1]];
// An axe head (owner, 2026-11-16: "the ax drawing ... doesn't really look like an ax at all"): a bearded blade on the
// leading side of the haft, its curved edge facing the way a downward cut goes, and a short poll behind. Points are
// [along the haft from the hand, out from it] in the weapon's own units, scaled with the weapon (hatchet to great axe).
// The landing point (PitsCine.profile reachAt) sits inside the blade at every length.
function psAxeHead(len){
  const k=Math.max(.75,Math.min(1.3,len/84)),P=(u,v)=>[len+u*k,v*k];
  return {blade:[P(-2,2.5),P(3,15),P(0,20),P(-6,23.5),P(-13,24.5),P(-20,23),P(-26,18),P(-29,13),P(-18,7),P(-14,2.5)],
    poll:[P(-3,-2.5),P(-3,-7),P(-11,-7),P(-11,-2.5)]};
}
const PS_ARM=[32,30];                       // upper arm, forearm
// Geometry of a pose c for a fighter whose weapon is wk (all in the fighter's own
// frame: x forward, y down, feet at y 0, before dx and facing are applied).
function pitsStageGeom(c,wk,swap){
  const t=c.t;
  const Sh=[Math.sin(psRad(t))*58,-Math.cos(psRad(t))*58],M=[Sh[0]*.5,Sh[1]*.5],H=[0,0];
  const hd=psAdd(Sh,[Math.sin(psRad(t+c.hd))*23,-Math.cos(psRad(t+c.hd))*23]);
  // poses are role based: the weapon arm takes the (a1,a2) pair, the other arm the (ba1,ba2) pair
  const wa=[c.a1,c.a2],oa=[c.ba1,c.ba2];
  const E=psAdd(Sh,psDir(wa[0],PS_ARM[0])),Hn=psAdd(E,psDir(wa[0]+wa[1],PS_ARM[1]));
  const bE=psAdd(Sh,psDir(oa[0],PS_ARM[0])),bHn=psAdd(bE,psDir(oa[0]+oa[1],PS_ARM[1]));
  const K=psDir(c.l1,46),F=psAdd(K,psDir(c.l1+c.l2,46)),bK=psDir(c.bl1,46),bF=psAdd(bK,psDir(c.bl1+c.bl2,46));
  const low=Math.max(F[1],bF[1],hd[1]+13,Hn[1],bHn[1],K[1],bK[1],Sh[1]);
  const off=-low-4-c.lift,q=p=>[p[0],p[1]+off];
  const len=wk?wk.len:92;
  const wAng=c.w;                           // weapon angle is absolute
  const tip=psAdd(q(Hn),psDir(wAng,len));
  return {Sh:q(Sh),M:q(M),H:q(H),hd:q(hd),E:q(E),Hn:q(Hn),bE:q(bE),bHn:q(bHn),K:q(K),bK:q(bK),F:q(F),bF:q(bF),tip,off};
}
// Body-part points in a fighter's own frame (for aiming and effects).
function pitsStagePart(g,loc){
  const mid=(x,y)=>[(x[0]+y[0])/2,(x[1]+y[1])/2];
  return {head:g.hd,chest:mid(g.Sh,g.M),abdomen:mid(g.M,g.H),rarm:g.E,larm:g.bE,rleg:g.K,lleg:g.bK}[loc]||g.M;
}
// Aim a strike: solve the lunge (dx) and the arm and weapon angles so the tip ends
// at `target` (the fighter's own frame, x forward from its standing point, y down
// from the ground line). base is the pose to start from (stance). arm 'weapon'
// uses the weapon arm; 'off' the shield arm (a shield bash). pen is how far the
// tip goes into the target. Returns {pose, tip, reach, ok}.
function pitsStageAim(base,wk,swap,target,opts){
  opts=opts||{};
  const arm=opts.arm||'weapon',pen=opts.pen==null?6:opts.pen,minDx=opts.minDx==null?0:opts.minDx,maxDx=opts.maxDx==null?260:opts.maxDx;
  const g=pitsStageGeom({...base,dx:0},wk,swap);
  const WL=arm==='off'?(opts.shieldR||16):(wk?wk.len:92),R=PS_ARM[0]+PS_ARM[1]+WL;
  const want=Math.max(10,R-pen),vy=target[1]-g.Sh[1];
  const ux=Math.sqrt(Math.max(0,want*want-vy*vy));
  const raw=target[0]-g.Sh[0]-ux;
  let dx=Math.max(minDx,Math.min(maxDx,raw));
  const pair=arm==='off'?['ba1','ba2']:['a1','a2'];
  const pose={...base,dx};
  let tip,clamped=raw>maxDx;
  const Sx=dx+g.Sh[0];
  if(raw<minDx){
    // the target is nearer than the full reach: keep the lunge and bend the arm so the tip still lands on it
    const w=psDeg(Math.atan2(target[0]-Sx,vy)),hand=[target[0]-Math.sin(psRad(w))*(WL-pen),target[1]-Math.cos(psRad(w))*(WL-pen)];
    const hv=[hand[0]-Sx,hand[1]-g.Sh[1]],d=Math.max(Math.abs(PS_ARM[0]-PS_ARM[1])+2,Math.min(PS_ARM[0]+PS_ARM[1],Math.hypot(hv[0],hv[1])));
    const th=psDeg(Math.atan2(hv[0],hv[1])),al=psDeg(Math.acos(Math.max(-1,Math.min(1,(PS_ARM[0]*PS_ARM[0]+d*d-PS_ARM[1]*PS_ARM[1])/(2*PS_ARM[0]*d)))));
    let best=null;
    for(const a1 of [th-al,th+al]){
      const E=psDir(a1,PS_ARM[0]),f=psDeg(Math.atan2(hv[0]-E[0],hv[1]-E[1]));
      if(!best||E[1]>best.ey)best={a1,a2:f-a1,ey:E[1]};
    }
    pose[pair[0]]=best.a1;pose[pair[1]]=best.a2;if(arm==='weapon')pose.w=w;
  }else{
    const vx=target[0]-Sx,ang=psDeg(Math.atan2(vx,vy));
    pose[pair[0]]=ang;pose[pair[1]]=0;if(arm==='weapon')pose.w=ang;
  }
  const gg=pitsStageGeom(pose,wk,swap);
  const sd=psDir(pose.ba1+pose.ba2,opts.shieldR||16);
  tip=arm==='off'?[gg.bHn[0]+sd[0]+dx,gg.bHn[1]+sd[1]]:[gg.tip[0]+dx,gg.tip[1]];
  return {pose,tip,reach:R,ok:!clamped&&Math.hypot(tip[0]-target[0],tip[1]-target[1])<=pen+8,angle:pose[pair[0]]};
}

// ----- One exchange as one record (pure; tested in tests/pits-stage.cjs) -----
// The beats of a batch (log entries, dice and checkpoints) arrive in the order the engine produced them. A blow is
// presented only once its whole exchange is resolved: any resistance roll or decision that follows the contact is
// finished first, so the contact flows straight into its real consequence. Dice are always shown at once.
const PSTAGE_BLOW=['hit','deflect','weapon','withdrawHit'];
const PSTAGE_AFTER=['wound','limb','drop','lodge','end','falling'];
// the engine's names of the Special Effects that choose a finishing blow's finish
const PSTAGE_FX={'Bash':'bash','Stun Location':'stun','Bleed':'bleed','Choose Location':'choose','Circumvent Parry':'circumvent',
  'Entangle':'entangle','Maximise Damage':'maximise','Bypass Armour':'bypass','Sunder':'sunder'};
const PSTAGE_EFFECT=['trip','disarm'];
function pitsStageKind(e,names){
  if(!e)return 'none';if(e.roll)return 'roll';if(e.checkpoint)return 'checkpoint';
  const c=pitsStageCue(e,names);return c?c.type:'other';
}
// events: this batch. held: non-dice beats already held back for the exchange in progress.
// waiting: the engine is waiting on a person (a roll or a choice) at the end of the batch.
// Returns {play, hold}: the beats to present now, in order, and the beats still held back.
function pitsStageArrange(events,held,waiting,names){
  events=events||[];held=held||[];
  const kinds=events.map(e=>pitsStageKind(e,names));
  // where the last exchange of the batch starts: its attack entry, with the dice of that attack just before it
  // (a new attack's roll must not be shown, and so declared, before the exchange before it has been drawn)
  let s=-1;kinds.forEach((k,i)=>{if(k==='attack')s=i;});
  const atkRoll=e=>!!(e&&e.roll&&/^(Attack|Shield strike)/.test(String(e.roll.label||'')));
  if(s>=0)for(let i=s-1;i>=0&&(events[i].roll||events[i].checkpoint);i--)if(atkRoll(events[i])){s=i;break;}
  const dice=i=>events.filter((e,k)=>i(k)&&e.roll),rest=i=>events.filter((e,k)=>i(k)&&!e.roll);
  const play=[];let hold=[],list=events;
  if(held.length){
    if(s>=0){
      // the next exchange begins in this batch: the held one is over first (its own late dice, then its beats)
      const before=i=>i<s;
      play.push(...dice(before),...held,...rest(before));list=events.slice(s);
    }else if(!waiting){
      return {play:pitsStageOrder([...dice(()=>true),...held,...rest(()=>true)],names),hold:[]};
    }else{
      return {play:dice(()=>true),hold:[...held,...rest(()=>true)]};
    }
  }else if(waiting&&s>0){
    // exchanges that are over (a new attack has begun after them) play whole; only the last one can wait
    play.push(...events.slice(0,s));list=events.slice(s);
  }
  if(list.length){
    const ks=list.map(e=>pitsStageKind(e,names));
    // (a Trip or a Disarm can be resolved before the blow, while the engine still waits for the location and damage:
    // it is held with the blow, so nothing of the exchange is drawn before the whole of it is known)
    // (a withdrawal that worked is drawn by its injury: held with it, so the weapon stays in the wound until the
    // injury's dice are shown, report 20261118-213426)
    const b=ks.findIndex((k,i)=>PSTAGE_BLOW.includes(k)||PSTAGE_EFFECT.includes(k)||k==='withdraw'&&(pitsStageCue(list[i],names)||{}).ok);
    if(waiting&&b>=0){
      play.push(...list.slice(0,b),...list.slice(b).filter(e=>e.roll));
      hold=list.slice(b).filter(e=>!e.roll);
    }else play.push(...list);
  }
  return {play:pitsStageOrder(play,names),hold};
}
// The engine logs a defender's Trip or Disarm (a Special Effect won by the defence) before the blow it answered. On the
// stage the blow comes first: the parry, then the sweep. So within an exchange a blow that follows a trip or a disarm
// is moved to just before that effect (and the dice of the effect, just before it).
// The attacker's own Trip is not moved (report review FR-03, 2026-11-14): its resistance roll, the hit location and the
// damage are all rolled before the blow is drawn, and the blow carries the trip (pitsStageBeat), so the one attack is
// seen once, after every roll it needs. (The attacker's Disarm keeps the older order: its blow carries the disarm.)
function pitsStageOrder(list,names){
  const out=list.slice(),k=e=>pitsStageKind(e,names),cue=e=>pitsStageCue(e,names)||{};
  for(let i=0;i<out.length;i++){
    if(!/^(trip|disarm)$/.test(k(out[i])))continue;
    let j=-1;for(let n=i+1;n<out.length;n++){const kn=k(out[n]);if(kn==='attack')break;if(PSTAGE_BLOW.includes(kn)){j=n;break;}}
    if(j<0)continue;
    if(k(out[i])==='trip'&&cue(out[i]).actor&&cue(out[i]).actor===pitsStageBlowActor(out[j],names))continue;
    // (the cinematic stage: a defender's Trip is drawn in the blow it answers, one movement, so it stays where it is
    // and its dice are rolled before the blow, as for the attacker's; owner, 2026-11-18)
    if(k(out[i])==='trip'&&PS_CINE)continue;
    // (likewise a Disarm, the attacker's or the defender's: the blow carries it, so the blow stays after the Disarm's
    // dice and the location and damage dice that follow them; moving the blow first drew the hit before those dice were
    // shown, report 20261118-212902)
    if(k(out[i])==='disarm'&&PS_CINE)continue;
    let at=i;while(at>0&&(out[at-1].roll||out[at-1].checkpoint))at--;
    const [blow]=out.splice(j,1);out.splice(at,0,blow);i++;
  }
  // The dice of a blow's consequences (a Serious Wound's stunned turns, the Endurance roll against it, ...) are shown
  // before the blow, so the blow lands with its outcome already rolled: the fall and the end follow from what the
  // dice showed. A person's rolls already come first (the engine waits for them, and the blow is held); an automatic
  // fighter's rolls arrive in the same batch after the blow, and were shown after the knockout they caused (owner,
  // 2026-11-14). Only the rolls up to the blow's own consequences move; anything after (a new turn) stays where it is.
  for(let i=0;i<out.length;i++){
    if(!PSTAGE_BLOW.includes(k(out[i])))continue;
    // (dice move only when a consequence of this blow follows them: dice that lead into anything else, such as a
    // Trip's or the next attack's, belong to that and stay where they are)
    const moved=[];let pend=[];
    for(let n=i+1;n<out.length;n++){const e=out[n];
      if(e.roll){pend.push(n);continue;}
      if(e.checkpoint)break;
      if(PSTAGE_AFTER.includes(k(e))||PSTAGE_CONSEQUENCE.test(String(e.title||''))){moved.push(...pend);pend=[];continue;}
      break;}
    if(!moved.length)continue;
    const dice=moved.map(m=>out[m]);for(let m=moved.length-1;m>=0;m--)out.splice(moved[m],1);
    out.splice(i,0,...dice);i+=dice.length;
  }
  return out;
}
// who struck a blow (a hit carries the engine's actor; a no-damage blow may carry it in its meta)
function pitsStageBlowActor(e,names){const c=pitsStageCue(e,names);return c&&(c.actor||(c.target?(c.target==='a'?'b':'a'):null))||null;}
// log entries that are part of a blow's consequences (not a new action): the dice between them belong to the blow
const PSTAGE_CONSEQUENCE=/^(Serious Wound|Major Wound|Wound Resisted|Stunned|Knockback|Bash|Bleed|Impale|Weapon Dropped|Limb Disabled|Unconscious)/i;
// What one beat is, given the beats around it. A blow takes its exchange's effects (Press Advantage) and consequences
// (wound, disabled limb, dropped weapon, the end of the fight) into one record, and those beats then have no motion of their own.
// Returns {cue, consumed}.
function pitsStageBeat(events,step,names){
  const e=events[step],cue=pitsStageCue(e,names);
  if(!cue)return {cue:null,consumed:false};
  const k=i=>pitsStageKind(events[i],names);
  let a0=-1,a1=events.length;
  // A withdrawal starts its own action even though it has no attack roll.
  const startsAction=i=>['attack','withdraw'].includes(k(i));
  for(let i=step;i>=0;i--)if(startsAction(i)){a0=i;break;}
  for(let i=step+1;i<events.length;i++)if(startsAction(i)){a1=i;break;}
  const inEx=(lo,hi,types)=>{const out=[];for(let i=lo;i<hi;i++){const c=pitsStageCue(events[i],names);if(c&&types.includes(c.type)&&!events[i].roll&&!events[i].checkpoint)out.push(c);}return out;};
  // who attacked in this exchange (its attack entry)
  // (the attack entry can be in an earlier batch than its blow: then the blow's own actor, the engine's attacker)
  const blowActor=i0=>{for(let i=i0;i>a0&&i>=0;i--){const c=pitsStageCue(events[i],names);if(c&&PSTAGE_BLOW.includes(c.type)&&c.actor)return c.actor;}return null;};
  const attacker=a0>=0?(pitsStageCue(events[a0],names)||{}).actor:PSTAGE_BLOW.includes(cue.type)?cue.actor:blowActor(step-1);
  if(PSTAGE_BLOW.includes(cue.type)){
    const arise=inEx(a0+1,a1,['arise'])[0];
    // a Disarm in this exchange is part of its blow, no second swing: the attacker's takes the weapon from the defender's
    // hand at the contact; the defender's (won on the parry) takes it from the attacker's at the parry (owner, 2026-11-16:
    // "it should be the same hit that disarms")
    // (on the cinematic stage the Disarm's entry stays before the blow, after its dice: see pitsStageOrder)
    const disarm=inEx(PS_CINE?a0+1:step+1,a1,['disarm'])[0]||null;
    // the attacker's Trip (resolved before the location and the damage): the blow carries it, one movement (FR-03)
    const striker=pitsStageBlowActor(e,names)||attacker;
    const trip=striker?inEx(a0+1,step,['trip']).find(c=>c.actor===striker)||null:null;
    // the defender's Trip or Disarm (won on the defence), drawn by the cinematic stage as the end of this blow's own
    // movement: the miss or the parry, then the counter, no pause (owner, 2026-11-18)
    const dTrip=PS_CINE&&striker?inEx(a0+1,step,['trip']).find(c=>c.actor&&c.actor!==striker)||null:null;
    const counter=!PS_CINE||!striker?null:dTrip?{kind:'trip',actor:dTrip.actor,fell:!!dTrip.fell}
      :disarm&&disarm.actor&&disarm.actor!==striker?{kind:'disarm',actor:disarm.actor,metres:disarm.metres}:null;
    // Impale: the weapon lodges in this blow's wound (the engine's entry comes before the blow); kept hold of unless the
    // wielder chose to leave it in the wound (a computer keeps hold)
    let impale=null;
    if(striker&&inEx(a0+1,a1,['lodge']).some(c=>c.actor===striker)){
      let left=false;for(let i=a0+1;i<a1;i++){const x=events[i];if(x&&!x.roll&&!x.checkpoint&&x.title==='Impale · Left in the wound')left=true;}
      impale={held:!left};
    }
    // the Special Effects the striker chose for this blow (they choose its finish, if it ends the fight)
    const fx=[];
    for(let i=a0+1;i<a1;i++){const x=events[i];if(!x||x.roll||x.checkpoint||!x.meta||x.meta.actor!==striker)continue;
      const k=PSTAGE_FX[x.title];if(k&&!fx.includes(k))fx.push(k);}
    return {cue:{...cue,record:{press:inEx(a0+1,step,['press'])[0]||null,overextend:inEx(a0+1,a1,['overextend'])[0]||null,after:inEx(step+1,a1,PSTAGE_AFTER),arise:arise?arise.actor:null,disarm,trip,counter,impale,fx}},consumed:false};
  }
  // the attacker's Trip has no movement of its own when a blow of its exchange follows: that blow draws it
  if(cue.type==='trip'){
    for(let i=step+1;i<a1;i++){const c=pitsStageCue(events[i],names);
      if(c&&PSTAGE_BLOW.includes(c.type)&&!events[i].roll&&!events[i].checkpoint)return pitsStageBlowActor(events[i],names)===cue.actor||PS_CINE?{cue,consumed:true}:{cue,consumed:false};}
    return {cue,consumed:false};
  }
  if(cue.type==='disarm'&&inEx(a0+1,step,PSTAGE_BLOW).length)return {cue,consumed:true};
  // (carried: a later blow draws it, so the picture keeps the state before it until that blow lands: the weapon is
  // still in the hand, or in the wound, until then)
  if(cue.type==='disarm'&&PS_CINE&&inEx(step+1,a1,PSTAGE_BLOW).length)return {cue,consumed:true,carried:true};
  // Arise has no movement of its own: the blow of its exchange draws it (the evader keeps its feet; a fighter already
  // down gets up as the exchange ends)
  if(cue.type==='arise')return {cue,consumed:true};
  // a withdrawal that worked has no movement of its own when its injury follows: that blow is the one pull
  if(cue.type==='withdraw'&&cue.ok&&inEx(step+1,a1,['withdrawHit']).length)return {cue,consumed:true,carried:true};
  if(cue.type==='press'||cue.type==='overextend'){
    const later=inEx(step+1,a1,PSTAGE_BLOW).length>0;
    return later?{cue,consumed:true}:{cue,consumed:false};
  }
  if(PSTAGE_AFTER.includes(cue.type)){
    // a consequence after a blow of the same exchange is part of that blow's motion
    const earlier=inEx(a0+1,step,PSTAGE_BLOW).length>0;
    return earlier?{cue,consumed:true}:{cue,consumed:false};
  }
  return {cue,consumed:false};
}

// ---------------------------------------------------------------------------
// Browser part
// ---------------------------------------------------------------------------
const PSTAGE_DUEL=(()=>{try{return /[?&]stage=duel\b/.test(location.search);}catch(e){return false;}})();
// The movement language of docs/pits-animation-direction.md drives the figures; ?stage=poses keeps the earlier pose
// library for comparison until the owner has judged the new movement at the table.
// ?stage=spring: the trial of the spring movement and the exchange writer (pits-spring-live.js), for bouts where both
// fighters' weapons have a family; any other bout keeps the movement below. Nothing released (owner, 2026-11-13).
const PS_SPRING=(()=>{try{return /[?&]stage=spring\b/.test(location.search)&&typeof PitsSpringLive!=='undefined';}catch(e){return false;}})();
// the cinematic movement (pits-cine.js) is the Pits' own; ?stage=spring and ?stage=classic keep the earlier two for comparison
const PS_CINE=(()=>{try{return typeof PitsCine!=='undefined'&&!/[?&]stage=(spring|classic|poses)\b/.test(location.search);}catch(e){return false;}})();
const PS_MOTION=(()=>{try{return typeof PitsMotion!=='undefined'&&!/[?&]stage=poses\b/.test(location.search);}catch(e){return false;}})();
const PS={clock:0,M:{},gap:0,busyUntil:0,paused:false,cuePromise:null,cueFor:0,fig:{},lastId:0,epoch:0,raf:0,ready:false,seeded:false,ex:null,run:null,wasBusy:false,fighters:{},lodge:{},tether:{},events:[],lodgeAhead:{}};
const PS_GROUND=450,PS_SPACING={apart:440,even:300,short:220,long:390},PS_M=22;
const psP=o=>({...PS_IDLE,...o});
const PS_POSE={
  idle:psP({}),
  windup:psP({t:-8,a1:18,a2:122,w:190,ba1:-40,ba2:-20,l1:16,l2:-20,bl1:-36,bl2:10,dx:-16}),
  cock:psP({t:-10,a1:40,a2:70,w:84,ba1:-40,ba2:-20,l1:16,l2:-20,bl1:-36,bl2:10,dx:-24}),
  lunge:psP({t:20,hd:4,ba1:-72,ba2:-10,l1:52,l2:-52,bl1:-46,bl2:-8}),
  whiff:psP({t:26,a1:92,a2:0,w:92,ba1:-70,ba2:-10,l1:56,l2:-48,bl1:-48,bl2:-6}),
  guard:psP({t:0,a1:46,a2:80,w:176,ba1:-30,ba2:-40,l1:26,l2:-28,bl1:-22,bl2:10}),
  brace:psP({t:4,a1:60,a2:30,w:150,l1:34,l2:-34,bl1:-26,bl2:12}),
  evade:psP({t:-24,hd:-10,a1:30,a2:40,w:112,l1:8,l2:-12,bl1:-40,bl2:20,dx:-80,lift:30}),
  hit:psP({t:-28,hd:-18,a1:20,a2:50,w:72,ba1:-60,ba2:-10,l1:14,l2:-8,bl1:-30,bl2:8,dx:-38}),
  step1:psP({t:6,l1:36,l2:-22,bl1:-30,bl2:12}),
  step2:psP({t:2,l1:-8,l2:-14,bl1:-54,bl2:6}),
  stagger:psP({t:-8,hd:-6,dx:-12}),
  recoil:psP({t:-14,hd:-6,a1:70,a2:50,w:150,ba1:-50,ba2:-10,dx:-30}),
  crouch:psP({t:-14,a1:30,a2:70,w:150,l1:60,l2:-98,bl1:-70,bl2:60,dx:-10}),
  prone:psP({t:-90,hd:-12,a1:-104,a2:-8,w:-80,ba1:-120,ba2:-8,l1:86,l2:0,bl1:80,bl2:6,dx:-8}),
  trip:psP({t:-38,hd:-14,a1:168,a2:-12,w:200,ba1:120,ba2:30,l1:-64,l2:30,bl1:56,bl2:-40,dx:-34,lift:34}),
  flinch:psP({t:-14,hd:-10,a1:100,a2:-60,w:40,ba1:-60,ba2:-10,dx:-22}),
  ko:psP({t:-92,hd:-20,a1:-70,a2:-30,w:-40,ba1:-110,ba2:-20,l1:78,l2:10,bl1:70,bl2:16,dx:-50}),
  win:psP({t:-6,a1:160,a2:14,w:176,ba1:-24,ba2:-30}),
  // a leg gives way: the front (right) or back (left) knee drops
  buckleR:psP({t:-16,hd:-8,a1:30,a2:60,w:120,l1:64,l2:-108,bl1:-22,bl2:36,dx:-24}),
  buckleL:psP({t:-16,hd:-8,a1:30,a2:60,w:120,l1:20,l2:-30,bl1:-74,bl2:96,dx:-22}),
  // yielding: the weapon lowered, the head and shoulders bowed
  yield:psP({t:16,hd:14,a1:22,a2:24,w:166,ba1:-18,ba2:-32,l1:34,l2:-44,bl1:-30,bl2:28,dx:-10}),
  // Press Advantage: the aggressor keeps the weapon up and forward and leans in; the opponent covers up and takes their weight back
  press:psP({t:4,a1:56,a2:58,w:78,ba1:-44,ba2:-20,l1:30,l2:-30,bl1:-30,bl2:14,dx:14}),
  cover:psP({t:-12,hd:-8,a1:40,a2:92,w:182,ba1:-30,ba2:-50,l1:20,l2:-30,bl1:-34,bl2:20,dx:-14})
};
// A pose part-way between two (a ready stance is between idle and guard: a fighter in combat is not at ease).
const psMix=(a,b,k)=>{const o={};for(const key of PS_KEYS)o[key]=a[key]+(b[key]-a[key])*k;return o;};
const psReady=()=>psMix(PS_POSE.idle,PS_POSE.guard,.5);
const psPts=a=>a.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ');
const psEase=p=>p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
const psEaseOut=p=>1-Math.pow(1-p,3);
const psEaseAcc=p=>Math.pow(Math.max(0,Math.min(1,p)),1.8);   // a strike accelerates into contact
// Joints do not all move on one curve: the legs and hips lead, the shoulder, elbow and finally the weapon follow.
const PS_LAG={t:0,hd:.06,dx:0,lift:0,l1:0,l2:.05,bl1:0,bl2:.05,a1:.08,ba1:.08,a2:.16,ba2:.16,w:.24};
const psKey=(key,p,ease)=>{const d=PS_LAG[key]||0;return ease(Math.max(0,Math.min(1,(p-d)/(1-d))));};
// Momentum: the speed a joint had when a new motion replaces the old one is not thrown away; it decays out as a short
// overshoot, so a reversal shows visible braking instead of a dead stop.
const PS_TAU=40;
function psMomentum(f,now){
  const m=f.mom;if(!m)return null;const tm=(now-m.t0);if(tm>PS_TAU*7){f.mom=null;return null;}
  const k=tm*Math.exp(-tm/PS_TAU),o={};for(const key of PS_KEYS)o[key]=(m.v[key]||0)*k;return o;
}
const psSvg=(tag,attrs,parent)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const k in attrs)e.setAttribute(k,attrs[k]);if(parent)parent.appendChild(e);return e;};
const psReduced=()=>typeof V!=='undefined'&&V.reduced;
const psSpeed=()=>typeof V!=='undefined'&&V.quick?2.2:1;
const psSleep=ms=>{const e=PS.epoch;return new Promise((res,rej)=>setTimeout(()=>e===PS.epoch?res():rej(0),ms/psSpeed()));};
const psSfx=k=>{if(PS_CINE&&typeof Ringside!=='undefined')return;try{if(typeof pitsSfx==='function')pitsSfx(k);}catch(e){}};
const psLayer=c=>document.querySelector('#pitsStage .'+c);
// Test and review hook: every stage event is recorded when a page asks for it.
function psEmit(type,data){
  if(PS_CINE&&typeof Ringside!=='undefined')try{
    Ringside.note(type,data);
    if(typeof PitsLegend!=='undefined'&&PitsLegend.enabled)PitsLegend.note(type,data);
  }catch{}
  // (the spring trial keeps its own record for the Report fight button (pits-report.js): what was drawn, in order, on the stage clock)
  try{if((PS_SPRING||PS_CINE)&&!window.__psRecord)window.__psRecord=[];}catch(e){}
  try{if(window.__psRecord){window.__psRecord.push({t:Math.round(performance.now()),c:Math.round(PS.clock),type,...data});
    if(window.__psRecord.length>6000)window.__psRecord.splice(0,1000);
    // a review page may freeze the picture at the moment of contact (window.__psFreeze) and thaw it after the screenshot
    if(type==='contact'&&window.__psFreeze)psFreeze();}}catch(e){}
  // the plates take the damage when the blade reaches the body, not at the guard of a partial parry
  if(type==='contact'&&data.kind!=='deflect'){try{if(typeof pitsStageOnContact==='function')pitsStageOnContact();}catch(e){}}
}
const psFigs=()=>[PS.fig.a,PS.fig.b];
function psFreeze(){
  if(PS.freeze)return;PS.freeze=performance.now();
  try{document.getAnimations().forEach(a=>a.pause());}catch(e){}
  setTimeout(psThaw,2500);
}
function psThaw(){
  if(!PS.freeze)return;const gap=performance.now()-PS.freeze;PS.freeze=0;
  for(const f of psFigs()){if(f.anim)f.anim.t0+=gap;if(f.slide)f.slide.t0+=gap;}
  try{document.getAnimations().forEach(a=>a.play());}catch(e){}
}
window.__psThaw=()=>psThaw();

function psBuildFig(id,svg){
  const parent=svg.querySelector('.ps-figs');
  const g=psSvg('g',{class:'ps-fig ps-'+(id==='a'?'left':'right')},parent);
  const shadow=psSvg('ellipse',{class:'ps-shadow',cy:PS_GROUND+3,ry:7},parent);
  const body=psSvg('g',{class:'ps-body'},psSvg('g',{},g));
  const back=psSvg('g',{class:'ps-back'},body);
  const e={
    lleg:psSvg('polyline',{'stroke-width':9},back),larm:psSvg('polyline',{'stroke-width':8},back),
    shield:psSvg('circle',{r:19,class:'ps-shield'},back),
    abdomen:psSvg('line',{'stroke-width':12},body),chest:psSvg('line',{'stroke-width':12},body),
    rleg:psSvg('polyline',{'stroke-width':10},body),head:psSvg('circle',{r:13,'stroke-width':5,class:'ps-head'},body),
    rarm:psSvg('polyline',{'stroke-width':8},body),
    shaft:psSvg('line',{'stroke-width':4,class:'ps-shaft'},body),
    guard:psSvg('line',{'stroke-width':4,class:'ps-guard'},body),
    knob:psSvg('circle',{r:9,class:'ps-knob'},body),
    wh:psSvg('polygon',{class:'ps-head-blade'},body),
    wh2:psSvg('polygon',{class:'ps-head-blade'},body),
    wire:psSvg('polyline',{class:'ps-wire',fill:'none'},body),
    mesh:psSvg('path',{class:'ps-net-mesh',fill:'none'},body)};
  const f={id,g,shadow,e,cur:{...PS_IDLE},anim:null,done:null,hx:600,tx:600,face:id==='a'?1:-1,scale:1,
    look:null,pts:null,flash:null,flashUntil:0,dropEl:null,dropping:false,end:null,classes:{},trailOn:false,trailPts:[],holdPose:null,slide:null,X:600};
  f.trail=psSvg('polyline',{class:'ps-trail',opacity:0},svg.querySelector('.ps-fx'));
  if(PS_CINE){for(const k of ['lleg','rleg'])e[k].setAttribute('stroke-width',14);for(const k of ['larm','rarm'])e[k].setAttribute('stroke-width',11);
    for(const k of ['abdomen','chest'])e[k].setAttribute('stroke-width',18);e.head.setAttribute('r',15);e.head.setAttribute('stroke-width',2);}
  return f;
}
// Supporting feet stay planted while the body travels; a foot steps (one at a time, with a small lift) only when the
// pose has carried it out of reach, so a lunge reads as steps, not sliding. Legs are solved two-bone from the hip.
function psPlantFeet(f,g,pose,L,now){
  const down=L.prone||f.end==='ko'||pose.lift>8||Math.abs(pose.t)>36;
  if(down){f.plant=null;return;}
  const sc=f.scale,fc=f.face,X=f.hx+fc*pose.dx*sc,P=f.plant=f.plant||{};
  const stepping=n=>P[n]&&P[n].d&&now<P[n].t0+P[n].d;
  for(const [foot,knee,other] of [['F','K','bF'],['bF','bK','F']]){
    const want=X+fc*sc*g[foot][0];
    let st=P[foot];if(!st)st=P[foot]={x:want,from:want,to:want,t0:0,d:0};
    if(st.d&&now>=st.t0+st.d){st.x=st.to;st.d=0;}
    if(!st.d&&Math.abs(st.x-want)>30*sc&&!stepping(other)){st.from=st.x;st.to=want+(want>st.x?1:-1)*8*sc;st.t0=now;st.d=130/psSpeed();}
    let fx=st.x,lift=0;
    if(st.d){const u=Math.min(1,(now-st.t0)/st.d);fx=st.from+(st.to-st.from)*psEase(u);lift=Math.sin(u*Math.PI)*12;}
    const ox=(fx-X)/(fc*sc),hip=g.H,tx=ox-hip[0],ty=g[foot][1]-lift-hip[1],d0=Math.hypot(tx,ty)||1,d=Math.min(90,d0),ux=tx/d0,uy=ty/d0;
    const half=d/2,h=Math.sqrt(Math.max(0,46*46-half*half)),kx=hip[0]+ux*half,ky=hip[1]+uy*half;
    const c1=[kx-uy*h,ky+ux*h],c2=[kx+uy*h,ky-ux*h],k0=g[knee];
    g[knee]=Math.hypot(c1[0]-k0[0],c1[1]-k0[1])<Math.hypot(c2[0]-k0[0],c2[1]-k0[1])?c1:c2;
    g[foot]=[hip[0]+ux*d,hip[1]+uy*d];
  }
}
// Draw one fighter from its current pose (cur) and look.
function psDraw(f,now){
  const L=f.look;if(!L)return;
  if(f.forceLimp)L.limp[f.forceLimp]=true;
  if(PS_MOTION&&PS.M[f.id]){psDrawMotion(f,L,now);return;}
  const mo=psMomentum(f,now),c=mo?Object.fromEntries(PS_KEYS.map(k=>[k,f.cur[k]+mo[k]])):f.cur,down=L.prone||f.end==='ko';
  const br=!down&&!f.anim&&!f.holdPose&&!f.exPose&&!f.pressRole?Math.sin(now/480+(f.id==='b'?1.7:0)):0;
  const pose={...c,t:c.t+br*1.6,a1:c.a1+br*2,w:c.w+br*2};
  if(f.pressRole==='press'&&!f.anim)pose.w+=Math.sin(now/230)*6;   // a threat, never a resolved blow
  if(f.pressRole==='cover'&&!f.anim)pose.t+=Math.sin(now/340)*2;
  // anatomy: a disabled arm hangs limp (the engine says so)
  const wLimp=L.swap?L.limp.larm:L.limp.rarm,oLimp=L.swap?L.limp.rarm:L.limp.larm;
  if(wLimp){pose.a1=6+Math.sin(now/650)*3;pose.a2=5;}
  if(oLimp){pose.ba1=-6+Math.sin(now/700)*3;pose.ba2=-4;}
  const g=pitsStageGeom(pose,L.wk,L.swap);
  psPlantFeet(f,g,pose,L,now);
  psPaint(f,L,g,pose.w,c.dx,c.lift,pose,now);
}
// The movement language (pits-motion.js): the figure is a function of the stage clock. Its joints are measured with y up
// from the floor; the drawing below has y down, and its weapon angle is measured from straight down.
// what the rig is told about the fighter's arms and equipment (also used for the afterimages, CL-03)
function psPoseOpt(f,L){
  const wLimp=L.swap?L.limp.larm:L.limp.rarm,oLimp=L.swap?L.limp.rarm:L.limp.larm,armed=!!L.armed&&!f.dropEl;
  // (an arm going limp or pinned gets there over PS_ARM_TO ms from where the movement has it, instead of in one frame:
  // report 20261120-214809, a pinned weapon snapped down)
  const os=f.armSince||(f.armSince={}),to=(k,on)=>{if(!on){delete os[k];return false;}if(os[k]==null||PS.clock<os[k])os[k]=PS.clock;
    return Math.max(.001,Math.min(1,(PS.clock-os[k])/PS_ARM_TO));};
  return {weapon:to('w',wLimp),off:to('o',oLimp),unarmed:!armed,pinW:to('pw',L.pinned==='weapon'&&armed),pinS:to('ps',L.pinned==='shield'&&!!L.shield)};
}
const PS_ARM_TO=280;
function psDrawMotion(f,L,now){
  const m=PS.M[f.id],wLimp=L.swap?L.limp.larm:L.limp.rarm,oLimp=L.swap?L.limp.rarm:L.limp.larm;
  // (unarmed: a two-handed grip lets go too)
  const opt=psPoseOpt(f,L);
  if(PS.cine&&typeof PitsLegend!=='undefined'&&PitsLegend.enabled)opt.rest=PitsLegend.rest(f,m,L,now);
  const j=PL().pose(m,PS.clock,opt),q=p=>[p[0],-p[1]];
  f.restWorld=opt.rest?j.world:null;
  const g={Sh:q(j.S),wSh:q(j.wS),oSh:q(j.oS),M:q(j.M),H:q(j.P),hd:q(j.Hd),E:q(j.E),Hn:q(j.Hn),bE:q(j.oE),bHn:q(j.oHn),K:q(j.K),bK:q(j.bK),F:q(j.F),bF:q(j.bF)};
  f.scale=1;f.hx=m.hx;if(PS.cine)f.face=m.face;
  // Impale, "Keep hold": the weapon is in the other's wound and still in this hand. It is drawn once, as the lodged
  // weapon, and the weapon hand reaches to its grip as far as the arm goes (Work's check B6, 2026-11-14: a second blade
  // was drawn in the hand, with the arm pulled back)
  let Lp=L;const held=psHeldLodge(f);
  if(held){
    const wound=psBodyPt(held.v,held.loc),Sh=g.wSh||g.Sh,len=pitsStageWeaponKind(held.weapon,3).len;
    let W=psLocal(f,wound);
    // The shaft and arm have fixed lengths. Follow the wound only as far as needed
    // to bring the grip within reach, keeping the feet on the floor.
    const arm=62*.98,shaft=len-PS_LODGE_IN;
    const dx=W[0]-Sh[0],dy=W[1]-Sh[1];
    const separation=Math.hypot(dx,dy);
    const reachable=Math.max(shaft-arm,Math.min(shaft+arm,separation));
    if(reachable!==separation){
      const forward=Math.sign(dx)||1;
      const lateral=Math.sqrt(Math.max(0,reachable*reachable-dy*dy));
      f.hx+=f.face*(dx-forward*lateral);
      W=psLocal(f,wound);
    }
    const d=psUnit([Sh[0]-W[0],Sh[1]-W[1]]),G=[W[0]+d[0]*(len-PS_LODGE_IN),W[1]+d[1]*(len-PS_LODGE_IN)];
    const u=psUnit([G[0]-Sh[0],G[1]-Sh[1]]),dist=Math.min(Math.hypot(G[0]-Sh[0],G[1]-Sh[1]),arm);
    g.Hn=[Sh[0]+u[0]*dist,Sh[1]+u[1]*dist];g.E=psElbow(Sh,g.Hn,32,30);
    f.heldPose={clock:PS.clock,offset:f.hx-m.hx,hand:g.Hn};
    Lp={...L,armed:false};
  }else if(f.heldPose){
    // Blend out the constraint from the last painted hold, including during a withdrawal.
    const previous=f.heldPose,u=Math.min(1,Math.max(0,(PS.clock-previous.clock)/180));
    if(u===1)f.heldPose=null;
    else{
      const weight=1-u*u*(3-2*u);
      f.hx+=previous.offset*weight;
      g.Hn=g.Hn.map((v,i)=>v+(previous.hand[i]-v)*weight);
      g.E=psElbow(g.wSh||g.Sh,g.Hn,32,30);
    }
  }
  // the shadow lifts with the hips when the figure is on the floor
  psPaint(f,Lp,g,j.w+90,0,Math.max(0,Math.min(40,(70-j.P[1])*.5)),null,now,j.blen);
  if(held)f.pts.hand=g.Hn;
  // the spring trial moves the whole stance (the writer's steps), so the shadow goes under the feet, not the station
  if(PS.springOn){f.standX=f.hx+m.face*(j.F[0]+j.bF[0])/2;f.shadow.setAttribute('cx',f.standX);}
  if(PS.cine){const up=Math.min(j.F[1],j.bF[1]),k=Math.max(.35,1-up/160);f.shadow.setAttribute('cx',f.hx);f.shadow.setAttribute('rx',52*k);f.shadow.setAttribute('opacity',.34*k);}
}
// The Special Effects the striker chose in this blow's exchange. The blow's batch may not hold them all: an effect the
// engine waited on a person for (Choose Location) was shown in an earlier batch, so the fight's log is read back from
// the blow's own entry to its exchange's attack.
function psExchangeFx(cue,striker){
  const fx=((cue.record&&cue.record.fx)||[]).slice();
  if(typeof S==='undefined'||!S||!S.logs||!S.fighters)return fx;
  const logs=S.logs,names={a:S.fighters.a.name,b:S.fighters.b.name};
  let i=logs.findIndex(l=>l.id===PS.cueFor);if(i<0)return fx;
  for(i=i-1;i>=0;i--){const l=logs[i];if(pitsStageKind(l,names)==='attack')break;
    const k=l.meta&&l.meta.actor===striker&&PSTAGE_FX[l.title];if(k&&!fx.includes(k))fx.push(k);}
  return fx;
}
// Press Advantage waits for its blow: true while the newest Press Advantage shown has a blow in its exchange that has
// not been drawn yet (or not logged yet: the location and damage dice come after the choice). A new exchange ends it.
function psPressWaits(names){
  if(typeof S==='undefined'||!S||!S.logs)return false;
  const upto=pitsPresenting()&&PS.cueFor?PS.cueFor:Infinity,logs=S.logs;
  let i=logs.length-1;while(i>=0&&!(logs[i].id<=upto&&logs[i].title==='Press Advantage'))i--;
  if(i<0)return false;
  for(let j=i+1;j<logs.length;j++){const k=pitsStageKind(logs[j],names);
    if(PSTAGE_BLOW.includes(k))return (PS.blowDrawn||0)<logs[j].id;
    if(k==='attack'||k==='withdraw')return false;}
  return true;
}
// a weapon in a wound with its wielder's hand still on it: the two are joined by it
function psTiedByLodge(){for(const list of Object.values(PS.fighters.lodged||{}))for(const w of list||[])if(w.held)return true;return false;}
// a fighter still blinded by an earlier Blind Opponent (engine state)
function psBlinded(id){const f=PS.fighters&&PS.fighters[id];return !!(f&&f.blindedTurns>0);}
// the stage's own lodged weapon (an Impale drawn at its contact, before the engine's state is shown) merged into the
// engine's list: one entry per wielder; the stage's let-go wins over the engine's hold
function psMergeLodge(list,la){
  list=(list||[]).slice();const i=list.findIndex(w=>w.holder===la.holder);
  if(i<0)list.push({...la});else list[i]={...list[i],held:list[i].held&&la.held};
  return list;
}
// the held lodged weapon of this fighter on the spring stage, if any: {v (the impaled figure), loc, weapon}
function psHeldLodge(f){
  if(!PS.springOn)return null;
  for(const [vid,list] of Object.entries(PS.fighters.lodged||{}))for(const w of list||[]){
    // (not once the bout is over: the winner has let go, the finishing Impale)
    if(w.holder!==f.id||!w.held||f.mEnd)continue;const v=PS.fig[vid];if(v&&v.pts)return {v,loc:w.loc,weapon:w.weapon};}
  return null;
}
const psUnit=v=>{const l=Math.hypot(v[0],v[1])||1;return [v[0]/l,v[1]/l];};
// the elbow between a shoulder and a hand (drawing frame, y down): bent downward
function psElbow(S,H,l1,l2){
  const dx=H[0]-S[0],dy=H[1]-S[1],d=Math.min(Math.hypot(dx,dy)||1e-6,l1+l2-1e-6);
  const a=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-a*a)),ux=dx/d,uy=dy/d;
  const m=[S[0]+ux*a,S[1]+uy*a],e1=[m[0]-uy*h,m[1]+ux*h],e2=[m[0]+uy*h,m[1]-ux*h];
  return e1[1]>=e2[1]?e1:e2;
}
function psPaint(f,L,g,w1,dx,lift,pose,now,blen){
  const e=f.e,c={dx,lift};
  const ln=(el,a,b)=>{el.setAttribute('x1',a[0]);el.setAttribute('y1',a[1]);el.setAttribute('x2',b[0]);el.setAttribute('y2',b[1]);};
  ln(e.chest,g.Sh,g.M);ln(e.abdomen,g.M,g.H);
  e.head.setAttribute('cx',g.hd[0]);e.head.setAttribute('cy',g.hd[1]);
  e.rleg.setAttribute('points',psPts([g.H,g.K,g.F]));e.lleg.setAttribute('points',psPts([g.H,g.bK,g.bF]));
  // the weapon arm draws as 'rarm' unless the engine's weapon hand is the left
  const frontArm=L.swap?'larm':'rarm',backArm=L.swap?'rarm':'larm';
  e[frontArm].setAttribute('points',psPts([g.wSh||g.Sh,g.E,g.Hn]));e[backArm].setAttribute('points',psPts([g.oSh||g.Sh,g.bE,g.bHn]));
  for(const key of Object.keys(L.parts)){
    const cls='ps-part ps-w-'+L.parts[key]+(f.flash===key&&now<f.flashUntil?' ps-flash':'');
    if(f.classes[key]!==cls){f.classes[key]=cls;e[key].setAttribute('class',cls);}
  }
  const oLimp=L.swap?L.limp.rarm:L.limp.larm;
  e.shield.style.display=L.shield&&!oLimp?'':'none';
  if(L.shield){e.shield.setAttribute('cx',g.bHn[0]);e.shield.setAttribute('cy',g.bHn[1]);
    const r=psShieldR(L.shieldKey);if(f.shieldDrawnR!==r){f.shieldDrawnR=r;e.shield.setAttribute('r',r);}}
  const hand=g.Hn;let tip=hand;
  const show=L.armed&&!f.dropping;
  for(const k of ['shaft','guard','knob','wh','wh2','wire','mesh'])e[k].style.display='none';
  if(show){
    // (what is drawn of the weapon: the extent the movement aims and lands with, PitsCine.extent; blen is the drawn end
    // the movement gives, shorter where the point rests on the floor)
    const kind=L.wk.kind,ex=typeof PitsCine!=='undefined'&&PitsCine.extent?PitsCine.extent(L.wk):{from:kind==='staff'?-30:/spear|trident|polearm/.test(kind)?-36:0,to:kind==='staff'?L.wk.len-30:L.wk.len};
    const len=blen||ex.to;tip=psAdd(hand,psDir(w1,len));
    const perp=psDir(w1+90,1),at=(d)=>psAdd(hand,psDir(w1,d));
    e.shaft.style.display='';e.shaft.setAttribute('class','ps-shaft'+(L.wk.thin?' thin':''));
    if(kind==='blade'){
      ln(e.shaft,at(ex.from),tip);const g1=at(10);
      ln(e.guard,[g1[0]-perp[0]*9,g1[1]-perp[1]*9],[g1[0]+perp[0]*9,g1[1]+perp[1]*9]);e.guard.style.display='';
    }else if(kind==='spear'||kind==='trident'||kind==='polearm'){
      const base=at(len-(kind==='polearm'?20:24));
      ln(e.shaft,at(ex.from),base);e.shaft.setAttribute('class','ps-shaft ps-wood');
      e.wh.setAttribute('points',psPts([tip,[base[0]+perp[0]*6,base[1]+perp[1]*6],[base[0]-perp[0]*6,base[1]-perp[1]*6]]));e.wh.style.display='';
      if(kind==='trident'){const p1=at(len-26),p2=psAdd(p1,psDir(w1,26));
        e.guard.setAttribute('class','ps-guard');ln(e.guard,[p1[0]-perp[0]*9,p1[1]-perp[1]*9],[p1[0]+perp[0]*9,p1[1]+perp[1]*9]);e.guard.style.display='';
        e.wh2.setAttribute('points',psPts([psAdd(p2,[-perp[0]*9,-perp[1]*9]),[p1[0]-perp[0]*9,p1[1]-perp[1]*9],[p1[0]-perp[0]*7,p1[1]-perp[1]*7]]));e.wh2.style.display='';}
      if(kind==='polearm'){const a2=psAdd(at(len-26),[perp[0]*18,perp[1]*18]);
        e.wh2.setAttribute('points',psPts([at(len-4),at(len-34),a2]));e.wh2.style.display='';}
    }else if(kind==='staff'){ln(e.shaft,at(ex.from),tip);e.shaft.setAttribute('class','ps-shaft ps-wood');}
    else if(kind==='axe'){
      // (the haft runs to the top of the head; the edge is on the side away from perp, which leads a downward cut)
      const hd=psAxeHead(L.wk.len),on=([u,v])=>{const a=at(len+u-L.wk.len);return [a[0]-perp[0]*v,a[1]-perp[1]*v];};
      ln(e.shaft,at(ex.from),tip);e.shaft.setAttribute('class','ps-shaft ps-wood');
      e.wh.setAttribute('points',psPts(hd.blade.map(on)));e.wh.style.display='';
      e.wh2.setAttribute('points',psPts(hd.poll.map(on)));e.wh2.style.display='';
    }else if(kind==='club'||kind==='pick'){
      ln(e.shaft,at(ex.from),tip);e.shaft.setAttribute('class','ps-shaft ps-wood');
      if(kind==='club'){e.knob.setAttribute('cx',tip[0]);e.knob.setAttribute('cy',tip[1]);e.knob.setAttribute('r',len>100?13:9);e.knob.style.display='';}
      else{e.wh.setAttribute('points',psPts([psAdd(tip,psDir(w1,12)),[tip[0]+perp[0]*8,tip[1]+perp[1]*8],[tip[0]-perp[0]*8,tip[1]-perp[1]*8]]));e.wh.style.display='';}
    }else if(kind==='chain'||kind==='whip'||kind==='net'){
      // flexible weapons (batch (d)): a short handle and a rope that trails the hand (pits-flex.js)
      tip=psFlex(f,L,kind,L.wk.len,hand,w1,c.dx,now);
    }
  }
  const X=f.hx+f.face*c.dx*f.scale;f.X=X;
  f.pts={...g,tip,hand,pose:pose||{w:w1,dx,lift}};
  f.g.setAttribute('transform','translate('+X+','+PS_GROUND+') scale('+(f.face*f.scale)+','+f.scale+')');
  f.shadow.setAttribute('cx',X);f.shadow.setAttribute('rx',(50-Math.min(c.lift,40)*.5)*f.scale);
  f.shadow.setAttribute('opacity',Math.max(.12,.4-c.lift/110));
  if(f.trailOn){f.trailPts.push([X+f.face*f.scale*tip[0],PS_GROUND+f.scale*tip[1]]);if(f.trailPts.length>9)f.trailPts.shift();}
  else if(f.trailPts.length)f.trailPts.shift();
  if(f.trailPts.length>2){f.trail.setAttribute('points',psPts(f.trailPts));f.trail.setAttribute('opacity',.7*f.trailPts.length/9);}
  else f.trail.setAttribute('opacity',0);
}
// the contacts of the movement just written: a flexible weapon is laid straight onto each (both fighters: a chain that
// parries meets the blow on its straight line too)
function psFlexHits(r){const hits=(r&&r.contacts||[]).map(c=>c.t);
  for(const id of ['a','b']){const f=PS.fig[id];if(f)f.flexHits=(f.flexHits||[]).filter(t=>t>=PS.clock-200&&t<=PS.clock+5000).concat(hits);}}
// A flexible weapon (batch (d), 2026-11-17): the handle, then a flail's chain and head, a whip's lash or a net, stepped
// by PitsFlex on the stage clock (still while the scene is held, slow in slow motion). The movement aims it straight;
// near each contact of the blow (f.flexHits, the stage clock) it is laid onto that straight line, so the head is
// where the sparks are. A flail's whirl (the movement's m.whirl) swings the straight line once round over the head.
// Returns the drawn tip, in the fighter's frame.
function psFlex(f,L,kind,len,hand,w1,dx,now){
  const e=f.e,F=typeof PitsFlex!=='undefined'?PitsFlex:null,c=F?F.cfg(kind):{hl:30,n:2},hl=c.hl;
  const at=d=>psAdd(hand,psDir(w1,d)),h2=at(hl);
  e.knob.setAttribute('class','ps-knob');
  if(kind!=='net'){ln2(e.shaft,hand,h2);e.shaft.setAttribute('class','ps-shaft ps-wood');}else e.shaft.style.display='none';
  let pts;
  if(!F){pts=[h2,at(len)];}
  else{
    const X=f.hx+f.face*dx*f.scale,toW=p=>[X+f.face*f.scale*p[0],PS_GROUND+f.scale*p[1]],toL=p=>[f.face*(p[0]-X)/f.scale,(p[1]-PS_GROUND)/f.scale];
    const clk=PS_MOTION?PS.clock:now,m=PS.M&&PS.M[f.id];
    let w=w1,tension=null;
    // the whirl: one turn over the head, back over the top, gathering speed into the blow's own line (it does not
    // stop before the blow)
    if(kind==='chain'&&m&&m.whirl&&clk>=m.whirl.t0&&clk<=m.whirl.t1){const u=(clk-m.whirl.t0)/(m.whirl.t1-m.whirl.t0);w=w1-360*u*u;tension=1;}
    const d=psDir(w,1),root=toW(h2),dir=[f.face*d[0],d[1]];
    const st=f.flex||(f.flex={});
    F.step(st,{kind,len,root,dir,clk,tension,pin:F.pinAt(f.flexHits,clk),floor:PS_GROUND-2,stiff:psReduced()});
    pts=st.pts.map(toL);f.flexOpen=st.open;
  }
  const end=pts[pts.length-1];
  e.wire.setAttribute('points',psPts(pts));e.wire.style.display='';
  e.wire.setAttribute('class','ps-wire ps-'+(kind==='chain'?'chain':kind==='whip'?'lash':'cord'));
  if(kind==='chain'){e.knob.setAttribute('cx',end[0]);e.knob.setAttribute('cy',end[1]);e.knob.setAttribute('r',len>100?11:9);e.knob.style.display='';}
  if(kind==='net'){e.mesh.setAttribute('d',psNetPath(hand,pts,f.flexOpen||0));e.mesh.style.display='';}
  return end;
}
function ln2(el,a,b){el.setAttribute('x1',a[0]);el.setAttribute('y1',a[1]);el.setAttribute('x2',b[0]);el.setAttribute('y2',b[1]);el.style.display='';}
// A net: bunched in the hand at rest, spread wide as it is cast (open 0..1). Its cord runs along pts; the mesh is
// drawn either side of it, widest in the middle, as diamonds.
function psNetPath(hand,pts,open){
  const n=pts.length-1,A=[],B=[],w=4+30*Math.min(1,open);
  for(let i=0;i<=n;i++){
    const p=pts[i],q=pts[Math.min(n,i+1)],o=pts[Math.max(0,i-1)],t=psUnit([q[0]-o[0],q[1]-o[1]]),s=w*Math.sin(Math.PI*(i+.6)/(n+1.2));
    A.push([p[0]-t[1]*s,p[1]+t[0]*s]);B.push([p[0]+t[1]*s,p[1]-t[0]*s]);
  }
  const P=p=>p[0].toFixed(1)+' '+p[1].toFixed(1);
  let d='M'+P(hand)+' L'+A.map(P).join(' L')+' L'+B.slice().reverse().map(P).join(' L')+' Z';
  for(let i=0;i<n;i++)d+=' M'+P(A[i])+' L'+P(B[i+1])+' M'+P(B[i])+' L'+P(A[i+1]);
  return d;
}
// The pose a fighter settles into when nothing is playing.
function psRest(f){
  if(f.end==='ko')return PS_POSE.ko;
  if(f.end==='win')return PS_POSE.win;
  if(f.endPose)return f.endPose;       // a collapse or a yield from the finishing contact stays where it ended
  if(f.exPose)return f.exPose;         // mid-exchange: hold the windup or guard until the blow resolves
  if(f.pressRole==='press')return PS_POSE.press;   // Press Advantage lasts exactly as long as the engine says it does
  if(f.pressRole==='cover')return PS_POSE.cover;
  if(f.holdPose)return f.holdPose;
  return f.look&&f.look.prone?PS_POSE.prone:PS_POSE.idle;
}
const psWorld=(f,p)=>[f.X+f.face*f.scale*p[0],PS_GROUND+f.scale*p[1]];
// world point -> a fighter's own frame measured from its standing point hx
const psLocal=(f,w)=>[f.face*(w[0]-f.hx)/f.scale,(w[1]-PS_GROUND)/f.scale];
// A body part of fighter f as it stands at rest (not mid-animation), in world coordinates.
function psPartRest(f,loc){
  const g=pitsStageGeom(psRest(f),f.look.wk,f.look.swap);
  const p=pitsStagePart(g,loc),dx=psRest(f).dx||0;
  return [f.hx+f.face*f.scale*(dx+p[0]),PS_GROUND+f.scale*p[1]];
}
// While a person is deciding or rolling, the scene is paused as one: figures, trails, particles and camera stay exactly
// where they are (the interface and the dice stay live). It resumes from the same physical moment.
function psSetPaused(on){
  if(!!on===PS.paused)return;PS.paused=!!on;
  try{for(const a of document.getAnimations()){
    const t=a.effect&&a.effect.target;if(!t||!t.closest)continue;
    // text overlays (banner, numbers) keep finishing
    if(t.closest('.ps-fx,.ps-ghost,.ps-scene')||t.classList.contains('ps-stage')){if(on)a.pause();else a.play();}
  }}catch(e){}
}
// the spring stage's clock runs on its own only outside the fight (the result screen) and in the replay of a whole fight
const psFreeRun=()=>!PS.paused&&(typeof S==='undefined'||!S||S.phase!=='fight'||psReplaying());
const PS_RELAX=1600;   // a real lull (nothing moving for this long) lets a figure ease back to its ready stance
function psFrame(now){
  if(!PS.ready)return;
  if(PS.freeze){PS.raf=requestAnimationFrame(psFrame);return;}
  const dt=PS.lastFrame?Math.min(100,now-PS.lastFrame):0;PS.lastFrame=now;
  const stopped=PS.stopUntil&&now<PS.stopUntil;   // hit-stop: a few frames of stillness at contact
  if(PS_MOTION){
    // one clock for the whole bout: a decision stops it, a contact holds it for a moment, nothing else moves the picture
    if(PS.springOn&&!psFreeRun()){
      // the spring stage: the picture moves only while written movement is owed (a declared action getting to its
      // hold, a resolved exchange playing to its end). Otherwise both figures are completely still: while a person
      // chooses an action or a reaction, and while the dice roll. The clock stops exactly where the movement ends.
      const owed=Math.max(PS.go||0,PS.busyUntil),moving=PS.clock<owed;
      if(!stopped&&moving)PS.clock=Math.min(owed,PS.clock+dt*psSpeed()*(PS.rate||1));
      // (when the movement comes to rest, the range marker is drawn where the two now stand)
      if(PS.wasMoving&&!moving){try{psDrawRange(psRangeKey());}catch(e){}}PS.wasMoving=moving;
      psLull();
    }else{
      if(!PS.paused&&!stopped)PS.clock+=dt*psSpeed()*(PS.rate||1);
      if(!PS.paused)psLull();
    }
    // Sample the wound before drawing its holder, on either side of the arena.
    const order=PS.fighters.lodged?.b?.some(w=>w.held&&w.holder==='a')?['b','a']:['a','b'];
    for(const id of order)if(PS.fig[id])psDraw(PS.fig[id],now);
    {const X=psFx();if(X)try{X.film(psReplaying());X.frame(now,dt,!!stopped);}catch(e){psEmit('cue-error',{cue:'fx',message:String(e&&e.message||e)});}}
    if(PS.cine)try{psDrawReach();}catch(e){}
    psFollowReticles();psDrawLodged(now);psDrawFlag(now);PS.raf=requestAnimationFrame(psFrame);return;
  }
  for(const id of ['a','b']){
    const f=PS.fig[id];if(!f)continue;
    if(PS.paused||stopped){
      // time stands still: nothing advances and nothing drifts (a paused picture is not redrawn at all)
      if(f.anim)f.anim.t0+=dt;if(f.slide)f.slide.t0+=dt;if(f.relaxAt)f.relaxAt+=dt;if(f.mom)f.mom.t0+=dt;
      if(!PS.paused)psDraw(f,now);continue;
    }
    const before={...f.cur};
    if(f.slide){const s=f.slide,p=Math.min(1,(now-s.t0)/s.d);f.hx=s.a+(s.b-s.a)*psEase(p);if(p>=1)f.slide=null;}
    if(f.anim){
      const a=f.anim,s=a.steps[a.i];const p=s.d>0?(now-a.t0)/s.d:1;
      if(p>=1){f.cur={...s.to};a.i++;
        if(a.i>=a.steps.length){f.anim=null;f.trailOn=false;f.relaxAt=now+PS_RELAX/psSpeed();const r=f.done;f.done=null;if(r)r();}
        else{a.from={...f.cur};a.t0=now;f.trailOn=!!a.steps[a.i].trail;}
      }else{for(const key of PS_KEYS)f.cur[key]=a.from[key]+(s.to[key]-a.from[key])*psKey(key,Math.max(0,p),s.ease);}
    }else{
      // no motion playing: hold the last pose through a lull instead of snapping back to a common stance
      const lull=f.relaxAt&&now<f.relaxAt,duringDice=typeof V!=='undefined'&&V.busy&&V.roll;
      const tg=psRest(f);
      if(!lull&&!duringDice||tg===f.exPose||f.end||f.endPose){const k=psReduced()?1:.16;for(const key of PS_KEYS)f.cur[key]+=(tg[key]-f.cur[key])*k;}
    }
    // speed of each joint, for the next motion to inherit
    f.vel=f.vel||{};if(dt>0)for(const key of PS_KEYS){const v=(f.cur[key]-before[key])/dt;f.vel[key]=(f.vel[key]||0)*.5+v*.5;}
    psDraw(f,now);
  }
  psFollowReticles();psDrawLodged(now);psDrawFlag(now);
  PS.raf=requestAnimationFrame(psFrame);
}
// psPlay(f,[pose,ms,{trail,out}],[pose,ms],...): one or more frames in order; resolves when
// the sequence ends (or is replaced). pose is a PS_POSE name or a pose object.
function psPlay(f,...frames){
  return new Promise(res=>{
    if(f.done){const r=f.done;f.done=null;r();}
    const sp=psSpeed(),rd=psReduced();
    const steps=frames.map(([pose,d,o])=>{o=o||{};
      const to=typeof pose==='string'?{...PS_POSE[pose]}:{...PS_IDLE,...pose};
      if(typeof pose==='string'&&o.dx!=null)to.dx=o.dx;
      return {to,d:rd?0:d/sp,trail:!!o.trail,ease:o.acc?psEaseAcc:o.out?psEaseOut:psEase};});
    // carry the speed of the motion this one replaces (position is continuous already: it starts from where the figure is)
    if(f.vel&&!psReduced()){const v={};let any=false;for(const key of PS_KEYS){const x=Math.max(-.45,Math.min(.45,f.vel[key]||0));v[key]=x;if(Math.abs(x)>.02)any=true;}
      f.mom=any?{v,t0:performance.now()}:null;}
    f.anim={steps,i:0,t0:performance.now(),from:{...f.cur}};f.relaxAt=0;f.trailOn=steps[0].trail;f.done=res;
  });
}

// ---- Effects ----
function psBodyPt(f,loc){
  const p=f.pts;if(!p)return [f.X||600,PS_GROUND-90];
  return psWorld(f,pitsStagePart(p,loc));
}
function psDom(w,text,cls){
  const box=document.querySelector('#pitsStage .ps-stage');if(!box)return;
  const svg=box.querySelector('svg'),pt=svg.createSVGPoint();pt.x=w[0];pt.y=w[1];
  const s=pt.matrixTransform(svg.getScreenCTM()),r=box.getBoundingClientRect();
  const d=document.createElement('div');d.className='ps-num '+(cls||'');d.textContent=text;
  d.style.left=(s.x-r.left)+'px';d.style.top=(s.y-r.top)+'px';psLayer('ps-nums').appendChild(d);setTimeout(()=>d.remove(),1600);
}
function psBurst(w,kind,n){
  if(psReduced())return;if(psFx()){psFx().burst(w,kind,n);return;}
  const fx=psLayer('ps-fx');n=n||(kind==='blood'?10:8);
  for(let i=0;i<n;i++){
    const c=psSvg('circle',{cx:w[0],cy:w[1],r:2+Math.random()*3,class:'ps-'+kind+' ps-part-fx'},fx);
    const vx=(Math.random()-.5)*120,vy=-30-Math.random()*70;
    c.animate([{transform:'translate(0,0)',opacity:1},{transform:'translate('+vx*.55+'px,'+vy+'px)',opacity:1,offset:.38},
      {transform:'translate('+vx+'px,'+(vy+(kind==='blood'?130:60))+'px)',opacity:0}],
      {duration:(600+Math.random()*350)/psSpeed(),easing:'ease-in'}).onfinish=()=>c.remove();
  }
}
function psRing(w){
  if(psReduced())return;if(psFx()){psFx().ring(w);return;}
  const c=psSvg('circle',{cx:w[0],cy:w[1],r:6,class:'ps-ring ps-part-fx'},psLayer('ps-fx'));
  c.animate([{r:6,opacity:1},{r:46,opacity:0}],{duration:420/psSpeed(),easing:'ease-out'}).onfinish=()=>c.remove();
}
// The hit-location marker. Given the fighter and the location it stays on that body part for its whole life, redrawn
// with the figure every frame (psFrame), so a figure that moves, steps or is rescaled does not leave it behind (FR-05).
function psReticle(w,f,loc){
  const g=psSvg('g',{class:'ps-reticle ps-part-fx',transform:'translate('+w[0]+','+w[1]+')'},psLayer('ps-fx'));
  psSvg('circle',{cx:0,cy:0,r:20},g);
  [[-30,0,-12,0],[12,0,30,0],[0,-30,0,-12],[0,12,0,30]].forEach(l=>psSvg('line',{x1:l[0],y1:l[1],x2:l[2],y2:l[3]},g));
  const r={g,f,loc};if(f&&loc)(PS.reticles=PS.reticles||[]).push(r);
  const done=()=>{g.remove();if(PS.reticles)PS.reticles=PS.reticles.filter(x=>x!==r);};
  const a=g.animate([{opacity:0},{opacity:1,offset:.25},{opacity:1},{opacity:0}],{duration:psReduced()?500:900/psSpeed()});
  if(a)a.onfinish=done;else setTimeout(done,900);
  return g;
}
function psFollowReticles(){
  if(PS.reticles&&PS.reticles.some(r=>!r.g.isConnected))PS.reticles=PS.reticles.filter(r=>r.g.isConnected);
  for(const r of PS.reticles||[]){if(!r.f||!r.f.pts)continue;const w=psBodyPt(r.f,r.loc);r.g.setAttribute('transform','translate('+w[0].toFixed(1)+','+w[1].toFixed(1)+')');}
}
function psDust(f){
  if(psReduced())return;if(psFx()){psFx().dust(f.standX!=null?f.standX:f.X,7,0);return;}
  for(let i=0;i<5;i++){const c=psSvg('circle',{cx:f.X+(Math.random()-.5)*50,cy:PS_GROUND-4,r:5+Math.random()*4,class:'ps-dust ps-part-fx'},psLayer('ps-fx'));
    c.animate([{transform:'translate(0,0) scale(.6)',opacity:.5},{transform:'translate('+((Math.random()-.5)*60)+'px,-26px) scale(1.8)',opacity:0}],
      {duration:650/psSpeed(),easing:'ease-out'}).onfinish=()=>c.remove();}
}
function psGhost(f){
  if(psReduced())return;
  const wrap=psSvg('g',{class:'ps-part-fx'},psLayer('ps-ghost')),g=f.g.cloneNode(true);wrap.appendChild(g);
  g.setAttribute('transform',f.g.getAttribute('transform'));wrap.style.opacity=.5;
  wrap.animate([{opacity:.5},{opacity:0}],{duration:500/psSpeed()}).onfinish=()=>wrap.remove();
}
function psShake(k){
  if(psReduced())return;if(psFx()){psFx().shake(k||1);return;}const b=psLayer('ps-stage');if(!b)return;
  b.classList.remove('ps-shake');void b.offsetWidth;b.classList.add('ps-shake');
}
// Resolves when the first frame of a figure's current motion is complete (the strike has fully arrived), so contact is
// never timed by a guess.
const psStepDone=f=>new Promise((res,rej)=>{const e=PS.epoch;const tick=()=>{if(e!==PS.epoch)return rej(0);if(!f.anim||f.anim.i>=1)return res();requestAnimationFrame(tick);};tick();});
// A few frames of stillness at contact (the cue waits too), and a brief push-in on the whole scene.
function psHitStop(ms){
  if(psReduced()||!(ms>0))return Promise.resolve();
  PS.stopUntil=performance.now()+ms/psSpeed();return psSleep(ms);
}
function psPunch(power){
  if(psReduced())return;if(psFx()){psFx().punch(power);return;}const sc=document.querySelector('#pitsStage .ps-scene');if(!sc||!sc.animate)return;
  const k=1+Math.min(.05,.012+power*.004);
  sc.animate([{transform:'scale(1)'},{transform:'scale('+k+')',offset:.25},{transform:'scale(1)'}],{duration:260/psSpeed(),easing:'ease-out'});
}
function psBanner(text,cls){
  try{if(window.__psRecord)(window.__psBanners=window.__psBanners||[]).push(text);}catch(e){}
  const b=psLayer('ps-banner');if(!b)return;
  b.textContent=text;b.className='ps-banner';void b.offsetWidth;b.className='ps-banner ps-go '+(cls||'');
  b.onanimationend=()=>{b.className='ps-banner';};   // it clears itself, so nothing stale is left once it has played
}
// Remove every transient effect and stop every animation: used on Show results,
// a new bout, leaving the screen and any time the replay is cut short.
function psClearEffects(){
  for(const c of ['ps-fx','ps-ghost']){const g=psLayer(c);if(g)for(const n of [...g.children]){if(n.classList&&(n.classList.contains('ps-part-fx')||n.classList.contains('ps-dropped')||n.classList.contains('ps-tether')))n.remove();}}
  const nums=psLayer('ps-nums');if(nums)nums.innerHTML='';
  const b=psLayer('ps-banner');if(b){b.className='ps-banner';b.textContent='';}
  const st=psLayer('ps-stage');if(st)st.classList.remove('ps-shake');
}
// Snap everything to the authoritative state (no animation).
// keepExchange: an exchange is waiting on a person, so clear the effects but keep the held windup and guard.
function psSettle(keepExchange){
  PS.epoch++;if(!keepExchange)PS.ex=null;
  for(const id of ['a','b']){const f=PS.fig[id];if(!f)continue;
    if(f.done){const r=f.done;f.done=null;r();}
    f.anim=null;f.mom=null;f.vel=null;f.plant=null;f.relaxAt=0;f.endPose=null;f.forceLimp=null;if(!keepExchange)f.exPose=null;f.trailOn=false;f.trailPts=[];f.flash=null;f.dropping=false;f.slide=null;f.hx=f.tx;
    if(f.dropEl&&f.look&&f.look.armed){f.dropEl.remove();f.dropEl=null;}
    f.cur={...psRest(f)};}
  if(PS_MOTION){PS.busyUntil=PS.clock;for(const id of ['a','b']){const f=PS.fig[id];if(!f)continue;f.mEnd=null;f.flag=false;f.finishDrop=false;if(PS.M[id]&&f.look)psPlaceM(id);}}
  psClearEffects();{const b=psLayer('ps-banner');if(b)b.className='ps-banner';}if(psFx())psFx().reset();PS.rate=1;psEmit('settle',{});
}
// Weapon knocked away or dropped: fly it in an arc, then leave it on the floor
// until the engine says it was picked up again.
function psWeaponShape(parent,wk){
  const len=wk.len,inner=psSvg('g',{transform:'translate('+(-len/2)+',0)'},parent);
  const k=wk.kind;
  if(k==='spear'||k==='trident'||k==='polearm'){psSvg('line',{x1:-36,y1:0,x2:len-24,y2:0,class:'ps-shaft ps-wood','stroke-width':4},inner);
    psSvg('polygon',{points:len+',0 '+(len-24)+',6 '+(len-24)+',-6',class:'ps-head-blade'},inner);}
  else if(k==='blade'){psSvg('line',{x1:0,y1:0,x2:len,y2:0,class:'ps-shaft','stroke-width':4},inner);psSvg('line',{x1:10,y1:-9,x2:10,y2:9,class:'ps-guard','stroke-width':4},inner);}
  else if(k==='axe'){const hd=psAxeHead(len),pts=a=>a.map(([u,v])=>u+','+v).join(' ');
    psSvg('line',{x1:0,y1:0,x2:len,y2:0,class:'ps-shaft ps-wood','stroke-width':4},inner);
    psSvg('polygon',{points:pts(hd.blade),class:'ps-head-blade'},inner);psSvg('polygon',{points:pts(hd.poll),class:'ps-head-blade'},inner);}
  else if(k==='chain'||k==='whip'||k==='net'){
    // (a flexible weapon lies slack: the handle, then the chain, lash or net in a loose curve on the floor)
    const hl=k==='net'?8:30,rest=len-hl,pts=[[0,0]];for(let i=0;i<=8;i++){const u=i/8;pts.push([hl+u*rest*.82,Math.sin(u*Math.PI*1.4)*rest*.12]);}
    if(k!=='net')psSvg('line',{x1:0,y1:0,x2:hl,y2:0,class:'ps-shaft ps-wood','stroke-width':5},inner);
    psSvg('polyline',{points:psPts(pts.slice(1)),class:'ps-wire ps-'+(k==='chain'?'chain':k==='whip'?'lash':'cord'),fill:'none'},inner);
    const e=pts[pts.length-1];
    if(k==='chain')psSvg('circle',{cx:e[0],cy:e[1],r:len>100?11:9,class:'ps-knob'},inner);
    if(k==='net')psSvg('path',{d:psNetPath([0,0],pts.slice(1),.15),class:'ps-net-mesh',fill:'none'},inner);}
  else if(k==='club'||k==='pick'){psSvg('line',{x1:0,y1:0,x2:len,y2:0,class:'ps-shaft ps-wood','stroke-width':5},inner);psSvg('circle',{cx:len,cy:0,r:k==='club'&&len>100?13:9,class:'ps-knob'},inner);}
  else psSvg('line',{x1:0,y1:0,x2:len,y2:0,class:'ps-shaft ps-wood','stroke-width':4},inner);
  return inner;
}
// opt.stick: lands point down, stuck in the floor (the Disarm finish)
function psFlyWeapon(f,metres,opt){
  // (a flail, whip or net cannot stick point down: it lands slack)
  const stick=!!(opt&&opt.stick)&&!/^(chain|whip|net)$/.test(f.look.wk.kind);
  const from=f.pts?psWorld(f,f.pts.hand):[f.X,PS_GROUND-80];
  const to=[f.X-f.face*Math.max(60,metres*PS_M+50),PS_GROUND+2];
  const g=psSvg('g',{class:'ps-dropped'},psLayer('ps-fx'));psWeaponShape(g,f.look.wk);
  if(f.dropEl)f.dropEl.remove();
  f.dropEl=g;f.dropping=true;
  const t0=performance.now(),d=psReduced()?1:(stick?900:780)/psSpeed(),spin=stick?(Math.random()<.5?-630:810):(Math.random()<.5?-1:1)*540,tok=PS.epoch;
  // (stuck: the shape runs grip to point along x, so 90 degrees puts the point down; its middle sits half a length up)
  if(stick){const len=f.look.wk.len;to[1]=PS_GROUND+8-len/2;}
  const step=now=>{
    if(!g.isConnected){f.dropping=false;return;}
    const p=Math.min(1,(now-t0)/d),x=from[0]+(to[0]-from[0])*p,y=from[1]+(to[1]-from[1])*p-Math.sin(p*Math.PI)*190;
    g.setAttribute('transform','translate('+x+','+y+') rotate('+(spin*p%360)+')');
    if(p<1)requestAnimationFrame(step);else{g.setAttribute('transform','translate('+to[0]+','+to[1]+') rotate('+(stick?90:-4)+')');f.dropping=false;}
  };
  requestAnimationFrame(step);
}

// Surrender (Idea 20261118-164218: "when they surrender they should drop all weapons and shields before raising the
// white flag"): the weapon falls from the hand and the shield from the arm, then the flag goes up. Presentation only.
function psSurrenderDrop(f){
  if(!f||!f.look)return;
  if(f.look.armed&&!f.dropEl){f.finishDrop=true;f.look.armed=false;psFlyWeapon(f,0);psEmit('drop',{target:f.id,at:'surrender'});}
  if(f.look.shield&&!f.shieldDropEl){
    const r=psShieldR(f.look.shieldKey),from=f.pts&&f.pts.bHn?psWorld(f,f.pts.bHn):[f.X,PS_GROUND-80],to=[f.X+f.face*34,PS_GROUND-r*.3];
    const g=psSvg('g',{class:'ps-dropped'},psLayer('ps-fx'));psSvg('ellipse',{cx:0,cy:0,rx:r,ry:r,class:'ps-shield'},g);
    f.shieldDropEl=g;f.shieldDropped=true;f.look.shield=false;psEmit('drop',{target:f.id,at:'surrender',what:'shield'});
    const e=g.firstChild,t0=performance.now(),d=psReduced()?1:520/psSpeed(),tok=PS.epoch;
    const step=now=>{
      if(!g.isConnected||tok!==PS.epoch)return;
      const p=Math.min(1,(now-t0)/d),q=p*p,x=from[0]+(to[0]-from[0])*p,y=from[1]+(to[1]-from[1])*q;
      e.setAttribute('ry',(r*(1-.7*q)).toFixed(1));g.setAttribute('transform','translate('+x.toFixed(1)+','+y.toFixed(1)+')');
      if(p<1)requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

// ---- Lodged weapons and entanglement: drawn every frame from engine state ----
const PS_LODGE_IN=10;   // how far the point of a lodged weapon is drawn inside the body
function psDrawLodged(now){
  const fx=psLayer('ps-fx');if(!fx||!PS.fig.a||!PS.fig.a.look)return;
  const keep=new Set();
  for(const id of ['a','b']){
    const v=PS.fig[id];if(!v||!v.pts)continue;
    for(const w of (PS.fighters.lodged&&PS.fighters.lodged[id])||[]){
      const key='L:'+id+':'+w.loc+':'+w.holder;keep.add(key);
      const holder=PS.fig[w.holder];if(!holder||!holder.pts)continue;
      let el=PS.lodge[key];
      if(!el||!el.isConnected){el=PS.lodge[key]=psSvg('g',{class:'ps-lodged'},fx);psWeaponShape(el,pitsStageWeaponKind(w.weapon,3));}
      const P=psBodyPt(v,w.loc),len=pitsStageWeaponKind(w.weapon,3).len;
      // the weapon points back toward its wielder; if abandoned, out and slightly up
      const held=w.held&&!holder.mEnd;
      const H=held?holder.pts&&psWorld(holder,holder.pts.hand):[P[0]+(holder.X>v.X?1:-1)*len,P[1]-len*.35];
      // (let go: it stays at the angle it had in the hand, it does not swing to a new one, owner 2026-11-16)
      let ang=Math.atan2(H[1]-P[1],H[0]-P[0]);
      if(held)el.ang=ang;else if(el.ang!=null)ang=el.ang;
      // the point in the wound (a little way in), the grip toward the wielder: the shape runs grip (0) to point (len), so
      // it is turned half round (it used to put the grip in the wound, owner 2026-11-16)
      const half=len/2-PS_LODGE_IN;
      el.setAttribute('transform','translate('+(P[0]+Math.cos(ang)*half)+','+(P[1]+Math.sin(ang)*half)+') rotate('+(psDeg(ang)+180)+')');
    }
    const t=PS.fighters.tether&&PS.fighters.tether[id];
    if(t){
      const key='T:'+id;keep.add(key);const holder=PS.fig[t.by];if(!holder||!holder.pts)continue;
      let el=PS.tether[key];if(!el||!el.isConnected)el=PS.tether[key]=psSvg('path',{class:'ps-tether',fill:'none'},fx);
      const A=psWorld(holder,holder.pts.tip),B=psBodyPt(v,t.loc),sag=18+Math.sin(now/300)*3;
      el.setAttribute('d','M'+A[0]+','+A[1]+' Q'+(A[0]+B[0])/2+','+((A[1]+B[1])/2+sag)+' '+B[0]+','+B[1]);
    }
  }
  for(const reg of [PS.lodge,PS.tether])for(const k of Object.keys(reg)){if(!keep.has(k)){reg[k].remove();delete reg[k];}}
}
// Compel Surrender: a little white flag on a short stick in the off hand, the cloth stirring (owner, 2026-11-16).
// Drawn every frame from the hand, so it follows the raise; it shows only while the fighter is the one who surrendered.
function psDrawFlag(now){
  const fx=psLayer('ps-fx');if(!fx)return;
  for(const id of ['a','b']){
    const f=PS.fig[id];if(!f)continue;
    const on=!!(f.flag&&f.pts&&f.pts.bHn&&PS.clock>=(f.flagAt||0));
    if(!on){if(f.flagEl){f.flagEl.remove();f.flagEl=null;}continue;}
    if(!f.flagEl||!f.flagEl.isConnected){
      const g=f.flagEl=psSvg('g',{class:'ps-flag'},fx);
      psSvg('line',{class:'ps-flag-pole',x1:0,y1:8,x2:0,y2:-58},g);
      f.flagCloth=psSvg('path',{class:'ps-flag-cloth'},g);
    }
    const H=psWorld(f,f.pts.bHn),d=f.face||1,wv=Math.sin(now/170)*3,wv2=Math.sin(now/170+1.3)*3;
    // the cloth flies from the top of the stick, back over the fighter's own shoulder
    f.flagCloth.setAttribute('d','M0,-58 Q'+(-d*13)+','+(-61+wv)+' '+(-d*28)+','+(-57+wv2)+' L'+(-d*28)+','+(-37+wv2)+' Q'+(-d*13)+','+(-41+wv)+' 0,-38 Z');
    f.flagEl.setAttribute('transform','translate('+H[0].toFixed(1)+','+H[1].toFixed(1)+')');
  }
}
// When a wielder still holds a lodged weapon, keep their arm reaching into the wound.
function psHoldLodged(){
  for(const id of ['a','b']){
    const f=PS.fig[id];f.holdPose=null;
    for(const [vid,list] of Object.entries(PS.fighters.lodged||{}))for(const w of list){
      if(w.holder!==id||!w.held)continue;
      const v=PS.fig[vid];if(!v||!v.look||!f.look)continue;
      const T=psLocal(f,psPartRest(v,w.loc)),aim=pitsStageAim(PS_POSE.lunge,f.look.wk,f.look.swap,T,{pen:4,maxDx:240});
      f.holdPose=aim.pose;
    }
  }
}

function psReleaseExchange(){for(const f of psFigs())if(f)f.exPose=null;}
const psExchangeHeld=()=>psFigs().some(f=>f&&f.exPose);
// ---- One cue -> one scripted beat ----
const psOther=f=>PS.fig[f.id==='a'?'b':'a'];
// The target point of a strike in the attacker's frame, from the defender's body part.
function psStrikeTarget(atk,def,loc){return psLocal(atk,psPartRest(def,loc||'chest'));}
// Where a blow is stopped: in front of the struck part, along the line of the strike,
// within what the defender's guard can actually reach.
function psContactPoint(atk,def,loc,tool){
  const T=psPartRest(def,loc||'chest'),Sa=psWorld(atk,[atk.pts?atk.pts.Sh[0]:0,atk.pts?atk.pts.Sh[1]:-70]);
  const Sd=psWorld(def,[def.pts?def.pts.Sh[0]:0,def.pts?def.pts.Sh[1]:-70]);
  const ux=Sa[0]-T[0],uy=Sa[1]-T[1],ul=Math.hypot(ux,uy)||1;
  const R=tool==='shield'?62:62+def.look.wk.len;
  const k=Math.max(18,Math.min(64,R-14-Math.hypot(T[0]-Sd[0],T[1]-Sd[1])));
  return [T[0]+ux/ul*k,T[1]+uy/ul*k];
}
// The defender's guard raised so the weapon (or shield) meets point C.
function psGuardAt(def,C,tool){
  const local=psLocal(def,C),shield=tool==='shield'&&def.look.shield;
  const aim=pitsStageAim(PS_POSE.guard,def.look.wk,def.look.swap,local,shield?{arm:'off',pen:0,maxDx:60,minDx:-20,shieldR:14}:{pen:0,maxDx:60,minDx:-20});
  return aim.pose;
}
// A strike posed at a target, with windup matching the weapon (cut or thrust).
function psStrikePose(atk,target,opts){
  const aim=pitsStageAim(PS_POSE.lunge,atk.look.wk,atk.look.swap,target,{arm:opts&&opts.arm,pen:opts&&opts.pen,shieldR:16});
  return aim;
}
const psThrust=k=>/^(spear|trident|polearm|staff|whip|net|chain)$/.test(k);
const psWindupFor=wk=>psThrust(wk.kind)||wk.thin?PS_POSE.cock:PS_POSE.windup;

// a shield's drawn radius: the writer's sizes (Core p.63), so the drawing and the spring stage's contacts agree
const psShieldR=key=>typeof PitsWriter!=='undefined'&&PitsWriter.shieldR&&key?PitsWriter.shieldR(key):19;
const psReplaying=()=>typeof V!=='undefined'&&!!V.replaying;

async function psRunCue(cue){
  if(PS_MOTION&&PS.M.a&&PS.M.b)return psMotionCue(cue);
  const me=PS.fig[cue.actor]||null,tgt=PS.fig[cue.target]||null;
  // An exchange is one motion: the attacker stays wound up and the defender stays in guard
  // (exPose) through the dice and choices, and the blow releases from there. Anything that
  // is not part of that build-up lets go of the held poses.
  if(cue.type==='attack'||!['parry','evade','locate','hit','deflect'].includes(cue.type))psReleaseExchange();
  try{
    if(cue.type==='attack'&&me){
      PS.ex={exid:cue.exid,atk:me.id,aGrade:cue.grade==='fumble'?0:cue.grade==='failure'?1:cue.grade==='success'?2:3,shield:cue.shield,react:'none',reactGrade:null,reactTool:'weapon'};
      const shield=cue.shield&&me.look.shield;
      me.exPose=shield?PS_POSE.guard:psWindupFor(me.look.wk);psPlay(me,[me.exPose,230]);
      // the roll stage: a critical here is a critical ATTACK, not yet a hit
      if(cue.grade==='critical')psBanner('Critical attack','crit');
      else if(cue.grade==='fumble')psBanner('Fumble','bad');
      psEmit('attack',{actor:me.id,grade:cue.grade});await psSleep(300);
    }else if(cue.type==='parry'&&me){
      if(PS.ex){PS.ex.react='parry';PS.ex.reactGrade=cue.grade==='fumble'?0:cue.grade==='failure'?1:cue.grade==='success'?2:3;PS.ex.reactTool=cue.shield?'shield':'weapon';}
      me.exPose=PS_POSE.guard;psPlay(me,[PS_POSE.guard,200]);psEmit('guard',{actor:me.id,grade:cue.grade});await psSleep(260);
    }else if(cue.type==='evade'&&me){
      if(PS.ex){PS.ex.react='evade';PS.ex.reactGrade=cue.grade==='fumble'?0:cue.grade==='failure'?1:cue.grade==='success'?2:3;}
      me.exPose=PS_POSE.brace;psPlay(me,[PS_POSE.brace,200]);psEmit('brace',{actor:me.id,grade:cue.grade});await psSleep(260);
    }else if(cue.type==='locate'&&tgt){
      const w=psBodyPt(tgt,cue.loc);psReticle(w,tgt,cue.loc);
      if(cue.chosen)psDom(psWorld(tgt,tgt.pts?tgt.pts.hd:[0,-120]),'Chosen: '+(PSTAGE_LOCNAME[cue.loc]||''),'fx');
      psEmit('locate',{target:tgt.id,loc:cue.loc,point:w.map(Math.round)});await psSleep(420);
    }else if(cue.type==='hit'||cue.type==='deflect'){
      await psResolveBlow(cue);psReleaseExchange();
    }else if(cue.type==='trip'&&tgt&&me){
      psDom(psWorld(me,me.pts?me.pts.Sh:[0,-60]),'Trip Opponent','fx');
      const aim=psStrikePose(me,psLocal(me,psPartRest(tgt,'rleg')),{});
      psPlay(me,[psWindupFor(me.look.wk),130],[aim.pose,150,{acc:true}]);
      if(cue.fell){
        await psSleep(150);psEmit('contact',{kind:'trip',actor:me.id,target:tgt.id,point:psBodyPt(tgt,'rleg').map(Math.round)});
        {const leg=psBodyPt(tgt,'rleg');psBurst(leg,'spark',10);psRing(leg);}
        await psHitStop(60);
        await psPlay(tgt,[PS_POSE.trip,220,{out:true}],[PS_POSE.prone,300]);
        psDust(tgt);psShake();psPunch(4);psSfx('hit');psBanner('Tripped','crit');psDom(psWorld(tgt,tgt.pts.hd),'Tripped!','fx');
      }else{psPlay(tgt,[PS_POSE.crouch,200],[PS_POSE.idle,220]);psDom(psWorld(tgt,tgt.pts.Sh),'Stays up','blk');}
      await psSleep(500);
    }else if(cue.type==='disarm'&&tgt&&me){
      const hand=tgt.pts?psWorld(tgt,tgt.pts.hand):psBodyPt(tgt,'rarm');
      const aim=psStrikePose(me,psLocal(me,hand),{});
      psPlay(me,[psWindupFor(me.look.wk),130],[aim.pose,110,{trail:true,acc:true}]);await psSleep(240);
      psEmit('contact',{kind:'disarm',actor:me.id,target:tgt.id,point:hand.map(Math.round)});
      psBurst(hand,'spark',14);psRing(hand);psShake();psSfx('pick');
      await psHitStop(70);psPunch(5);
      psPlay(tgt,[PS_POSE.flinch,140]);
      psBanner('Disarmed','crit');psFlyWeapon(tgt,cue.metres);
      await psSleep(600);
    }else if(cue.type==='stand'&&me){
      await psPlay(me,[PS_POSE.crouch,220]);psDust(me);await psPlay(me,[PS_POSE.idle,220]);
    }else if(cue.type==='wound'||cue.type==='limb'){
      if(cue.type==='wound')psBanner(cue.level==='major'?'Major wound':'Serious wound','red');
      else psBanner(cue.leg?'Legs gone':'Useless arm','red');
      psSfx('crit');await psSleep(500);
    }else if(cue.type==='lodge'&&me){
      psBanner('Weapon lodged','red');psSfx('crit');psEmit('lodge',{actor:me.id});await psSleep(500);
    }else if(cue.type==='press'&&me&&tgt){
      await psPressFinish(me,tgt,{record:{press:cue}});
    }else if(cue.type==='drop'&&me){
      if(!me.dropEl&&me.look&&!me.look.armed)psFlyWeapon(me,0);await psSleep(300);
    }else if(cue.type==='end'){
      // Only what the engine's own wording says. A concession is a yield; an injury or exhaustion with no finishing contact is a
      // collapse straight from where the figure stands. Nothing is inferred about severing or death.
      const won=cue.winner==='a';
      psBanner(cue.winner?(won?'Victory':'Defeated'):'Draw',won?'vd':'bad');psSfx('crit');
      const lo=cue.winner&&PS.fig[cue.winner==='a'?'b':'a'],wi=cue.winner&&PS.fig[cue.winner];
      if(lo){
        if(cue.how==='concede'||cue.how==='surrender'){lo.endPose=PS_POSE.yield;psEmit('yield',{target:lo.id,how:cue.how});
          if(cue.how==='surrender'){psSurrenderDrop(lo);lo.flag=true;lo.flagAt=PS.clock+620;}await psPlay(lo,[PS_POSE.yield,480]);}
        else{lo.endPose=PS_POSE.ko;await psPlay(lo,[PS_POSE.ko,520]);}
      }
      if(wi){wi.endPose=PS_POSE.win;psPlay(wi,[PS_POSE.win,360]);}
      await psSleep(420);
    }
  }catch(e){/* a newer cue took over (it rejects with 0): fine. Anything else is a real error: record it for the tests */
    if(e!==0)psEmit('cue-error',{cue:cue.type,message:String(e&&e.message||e)});}
}

// The single strike of an exchange, once its result is known: anticipation was
// the windup, now contact (or avoidance), then the consequence, then settle.
async function psResolveBlow(cue){
  const ex=PS.ex||{},px=cue.px||{};
  const atkId=cue.actor||ex.atk||(cue.target?(cue.target==='a'?'b':'a'):null);
  const atk=PS.fig[atkId],def=atk&&psOther(atk);if(!atk||!def||!atk.pts||!def.pts)return;
  atk.exPose=null;                          // the strike releases from the windup; the defender keeps their guard until it lands
  if(!def.anim)def.cur={...psRest(def)};   // the defender is where the engine says they are before we aim at them
  const out=pitsStageOutcome(cue,ex),tool=(px.tool||(ex.shield?'shield':'weapon')),shield=tool==='shield'&&atk.look.shield;
  const loc=cue.loc||'chest',reactTool=px.reactTool||ex.reactTool||'weapon';
  const armKind=shield?'off':'weapon';
  const T=psStrikeTarget(atk,def,loc);
  const lift=out==='wound'||out==='partial-parry'||out==='partial-ward'||out==='armour'||out==='zero';
  psEmit('resolve',{outcome:out,loc,lost:cue.lost||0,actor:atk.id,target:def.id,px});
  // --- avoided: evade, a miss or a fumble ---
  if(out==='evaded'){
    // the engine puts an evader prone; the strike goes through where they were
    const aim=pitsStageAim(PS_POSE.lunge,atk.look.wk,atk.look.swap,T,{arm:armKind,pen:-10});
    psGhost(def);psPlay(atk,[aim.pose,130,{trail:true,acc:true}],[PS_POSE.whiff,170],[psReady(),260]);
    psPlay(def,[PS_POSE.evade,170,{out:true}]);psSfx('miss');psDust(def);
    await psStepDone(atk);psEmit('contact',{kind:'evaded',actor:atk.id,target:def.id,point:aim.tip.map(Math.round)});
    psBurst(aim.tip,'gray',6);psRing(aim.tip);
    psDom(psWorld(def,def.pts.Sh),'Evaded','blk');await psSleep(psReplaying()?300:420);
    psPlay(def,[def.look&&def.look.prone?PS_POSE.prone:psReady(),300]);   // the engine puts an evader prone; otherwise a ready stance, not idle
    return;
  }
  if(out==='miss'||out==='fumble'){
    // well wide of the body: over the shoulder (miss) or off balance (fumble)
    const wide=[T[0]+(out==='fumble'?-30:12),T[1]-(out==='fumble'?10:46)];
    const aim=pitsStageAim(PS_POSE.lunge,atk.look.wk,atk.look.swap,wide,{arm:armKind,pen:0});
    psPlay(atk,[aim.pose,130,{trail:true,acc:true}],[out==='fumble'?PS_POSE.whiff:psReady(),260]);
    psSfx('miss');await psStepDone(atk);psEmit('contact',{kind:out,actor:atk.id,target:def.id,point:aim.tip.map(Math.round)});
    psBurst(aim.tip,'gray',5);
    psDom(psWorld(atk,atk.pts.tip),out==='fumble'?'Fumble!':'Miss','miss');await psSleep(psReplaying()?300:420);
    return;
  }
  // --- contact with the defender's weapon or shield ---
  const parried=out==='parried'||out==='full-parry'||out==='full-ward'||out==='partial-parry'||out==='partial-ward';
  let C=null;
  if(parried){
    C=psContactPoint(atk,def,loc,out.endsWith('ward')?'shield':reactTool);
    psPlay(def,[psGuardAt(def,C,out.endsWith('ward')?'shield':reactTool),110,{out:true}]);
  }
  if(out==='parried'||out==='full-parry'||out==='full-ward'){
    // stopped at the guard: contact away from the body, then recoil
    const aim=pitsStageAim(PS_POSE.lunge,atk.look.wk,atk.look.swap,psLocal(atk,C),{arm:armKind,pen:0});
    psPlay(atk,[aim.pose,130,{trail:true,acc:true}]);await psStepDone(atk);
    psEmit('contact',{kind:out,actor:atk.id,target:def.id,point:C.map(Math.round),tip:psWorld(atk,atk.pts.tip).map(Math.round)});
    psBurst(C,'spark',16);psRing(C);psShake();psSfx('pick');psDom(C,out.endsWith('ward')?'Shield ward':'Parried','blk');
    psPlay(atk,[PS_POSE.recoil,160],[psReady(),300]);
    if(cue.type==='hit'&&px.blocked)psDom([C[0],C[1]+26],'−'+px.blocked,'blk');
    await psSleep(psReplaying()?380:520);await psPressFinish(atk,def,cue);return;
  }
  if(out==='partial-parry'||out==='partial-ward'){
    // stopped for a moment at the guard, then the rest drives through to the body
    const a1=pitsStageAim(PS_POSE.lunge,atk.look.wk,atk.look.swap,psLocal(atk,C),{arm:armKind,pen:0});
    psPlay(atk,[a1.pose,110,{trail:true,acc:true}]);await psStepDone(atk);
    psEmit('contact',{kind:'deflect',actor:atk.id,target:def.id,point:C.map(Math.round)});
    psBurst(C,'spark',12);psRing(C);psSfx('pick');psDom(C,(out.endsWith('ward')?'Ward':'Parry')+' −'+px.blocked,'blk');await psSleep(130);
  }
  // --- contact with the body part ---
  const a2=pitsStageAim(PS_POSE.lunge,atk.look.wk,atk.look.swap,T,{arm:armKind});
  // a failed parry: the guard is beaten aside as the blow goes through it (not the same picture as no defence at all)
  const failedParry=!parried&&ex.react==='parry'&&ex.reactGrade!=null&&ex.reactGrade<2;
  if(failedParry){const beaten={...PS_POSE.guard,w:PS_POSE.guard.w+52,a1:PS_POSE.guard.a1+22,t:8};psPlay(def,[beaten,95,{out:true}]);psSfx('miss');}
  if(!parried)psPlay(atk,[a2.pose,130,{trail:true,acc:true}]);else psPlay(atk,[a2.pose,120,{out:true}]);
  await psStepDone(atk);
  const w2=psBodyPt(def,loc);
  def.flash=cue.lost>0?loc:null;def.flashUntil=performance.now()+900;
  psEmit('contact',{kind:out,actor:atk.id,target:def.id,loc,point:w2.map(Math.round),tip:psWorld(atk,atk.pts.tip).map(Math.round),lost:cue.lost||0});
  if(cue.lost>0){
    psBurst(w2,'spark',10);psRing(w2);psShake();psBurst(w2,'blood',10+cue.lost*2);
    psDom(w2,'−'+cue.lost,'dmg');psSfx(cue.lost>=6?'crit':'hit');
    if(px.armour>0)psDom([w2[0],w2[1]+28],'Armour −'+px.armour,'blk');
    await psHitStop(45+Math.min(70,cue.lost*9));psPunch(cue.lost);
    // a harder blow throws the defender back further
    const rc={...PS_POSE.hit,dx:PS_POSE.hit.dx-Math.min(42,cue.lost*5)};
    // The finishing consequences come from the engine's resolved record, and flow directly from the contact.
    const after=(cue.record&&cue.record.after)||[],endC=after.find(c=>c.type==='end'),limbC=after.find(c=>c.type==='limb'),dropC=after.find(c=>c.type==='drop');
    const defeated=!!endC&&endC.winner===atk.id&&endC.how==='injury';
    if(limbC&&limbC.loc&&limbC.loc!=='leg'){
      const arm=limbC.loc==='larm'||limbC.loc==='rarm'?limbC.loc:null;
      if(arm){def.forceLimp=arm;       // a disabled arm hangs limp; a dropped weapon leaves the hand at the blow
        if(dropC&&!def.dropEl){psSleep(60).then(()=>{if(!def.dropEl)psFlyWeapon(def,0);}).catch(()=>{});}}
    }
    if(defeated){
      const leg=limbC&&(limbC.leg||/leg/.test(limbC.loc||''));
      psPlay(def,[rc,100,{out:true}],...(leg?[[limbC.loc==='rleg'?PS_POSE.buckleR:PS_POSE.buckleL,150]]:[]),[PS_POSE.ko,420]);
      def.endPose=PS_POSE.ko;psEmit('collapse',{target:def.id,actor:atk.id,how:endC.how});
      await psSleep(psReplaying()?330:420);
      const won=endC.winner==='a';psBanner(won?'Victory':'Defeated',won?'vd':'bad');psSfx('crit');
      atk.endPose=PS_POSE.win;psPlay(atk,[PS_POSE.win,360]);await psSleep(380);return;
    }
    if(limbC&&(limbC.leg||/leg/.test(limbC.loc||''))){
      // the leg gives way, and the engine puts them down
      psPlay(def,[rc,100,{out:true}],[limbC.loc==='rleg'?PS_POSE.buckleR:PS_POSE.buckleL,200],[PS_POSE.prone,240]);
      await psSleep(psReplaying()?420:540);await psPressFinish(atk,def,cue);return;
    }
    psPlay(def,[rc,110,{out:true}],[rc,170]);
  }else{
    // armour, or nothing got through: neutral feedback, no injury, no flinch
    psBurst(w2,'gray',8);psRing(w2);psSfx('pick');
    psDom(w2,out==='armour'?'Armour −'+px.armour:'No damage','blk');
    psPlay(def,[PS_POSE.stagger,100]);
  }
  await psSleep(psReplaying()?260:380);
  // the strike recovers toward a ready stance (not idle); the defender rides the blow out until their own action
  psPlay(atk,[psReady(),300]);
  await psPressFinish(atk,def,cue);
  if(!psReplaying())await psSleep(240);
}
// Press Advantage, paired: the aggressor carries the attack through (weapon up and forward, leaning in), the opponent covers
// up and shifts their weight back. A small coordinated advance and yield, within the engagement distance; no contact, no
// damage, no extra attack. The relationship holds while the engine says the effect is active (see psRest), then releases.
async function psPressFinish(atk,def,cue){
  const rec=cue&&cue.record;if(!rec||!rec.press)return;
  psPlay(atk,[PS_POSE.press,240,{out:true}]);psPlay(def,[PS_POSE.cover,260,{out:true}]);
  psDom(psWorld(atk,atk.pts?atk.pts.Sh:[0,-60]),'Press Advantage','fx');psEmit('press',{actor:atk.id,target:def.id});
  await psSleep(300);
}

// ---- The movement language: one exchange is one timeline for both fighters (pits-motion.js) ----
// Each cue writes phrases from the stage clock, starting from the pose the figure is in. The effects (sparks, numbers,
// sound, the plates) wait for the clock to reach the contact the phrase was written against.
const PL=()=>PS.cine?PitsCine:PS.springOn?PitsSpringLive:PitsMotion.LIVE;
const psFx=()=>PS.cine&&typeof PitsCineFx!=='undefined'?PitsCineFx:null;
// the point of a fighter's drawn weapon nearest to a world point (where the blades actually met)
function psOnBlade(f,w){
  if(!f.pts)return w;const a=psWorld(f,f.pts.hand),b=psWorld(f,f.pts.tip),vx=b[0]-a[0],vy=b[1]-a[1];
  const u=Math.max(0,Math.min(1,((w[0]-a[0])*vx+(w[1]-a[1])*vy)/((vx*vx+vy*vy)||1)));return [a[0]+vx*u,a[1]+vy*u];
}
const psW=p=>[p[0],PS_GROUND-p[1]];          // the rig's world (y up from the floor) -> the stage's (y down)
function psUntil(t){
  const e=PS.epoch;
  if(psReduced()){PS.clock=Math.max(PS.clock,t);return Promise.resolve();}
  PS.go=Math.max(PS.go||0,t);
  return new Promise((res,rej)=>{const tick=()=>{if(e!==PS.epoch)return rej(0);if(PS.clock>=t)return res();requestAnimationFrame(tick);};tick();});
}
const psHurt=f=>!!f.look&&Object.values(f.look.parts).some(v=>v&&v!=='none');
function psStateOf(f){return f.mEnd||(f.end==='ko'||(f.look&&f.look.prone)?'lying':f.end==='win'?'low':'guard');}
function psPlaceM(id){
  const f=PS.fig[id],m=PS.M[id];if(!f||!m)return;
  const st=psStateOf(f);PL().place(m,PS.clock,PS.gap,st);f.spent=false;f.mDown=st==='lying';
}
// a rig for each fighter, rebuilt (and placed) when the weapon or the weapon hand changes
// What the replay needs to repeat the live picture (CA-09): the bout's seed and, per blow (by its log entry), the move
// and the defence declared live. Kept for the bout; a replay rebuilds the figures and reads it back.
function psCineTape(){if(!PS.cineTape)PS.cineTape={seed:null,by:{}};return PS.cineTape;}
function psCineBlow(id,s){
  const L=PL();if(!PS.cine)return L.blow(PS.M,id,PS.clock,s);
  const key=PS.cueFor||null,tape=psCineTape(),kept=key!=null&&psReplaying()?tape.by[key]:null;
  const r=L.blow(PS.M,id,PS.clock,{...s,key:key==null?undefined:key,move:kept?kept.move:undefined,ward:kept?kept.ward:undefined});
  if(key!=null&&!psReplaying())tape.by[key]={move:r.move,ward:r.ward||null};
  psEmit('move',{actor:id,key,move:r.move,ward:r.ward||null,style:r.style||null,finish:r.finish||null,tried:r.tried||null,replay:psReplaying()});
  return r;
}
// Range stances on the cinematic stage (owner, 2026-11-16): who the range favours, from the engine's engagement
// rules (Core p.106). Returns the fighters whose stance changed.
function psRangeStances(){
  const L=PL();if(!PS.cine||!L.setRange||typeof engagementInfo!=='function')return [];
  const before={a:PS.M.a&&PS.M.a.stance,b:PS.M.b&&PS.M.b.stance},info=engagementInfo(psShownFighters());
  // (no reach stance while a weapon held in a wound joins the two: the holder kept its weight back for its Reach and its
  // hand came off the grip while it still held the weapon, report 20261117-184734)
  L.setRange(PS.M,psRangeKey(),info.active&&!psTiedByLodge()?info.longer:null);
  return ['a','b'].filter(id=>PS.M[id]&&PS.M[id].stance!==before[id]);
}
function psMotionFigs(){
  // a new bout chooses its movement once, when neither fighter has been made: the spring trial if it is switched on and
  // both weapons have a family
  if(!PS.M.a&&!PS.M.b){const la=PS.fig.a&&PS.fig.a.look,lb=PS.fig.b&&PS.fig.b.look;
    PS.cine=PS_CINE;
    PS.springOn=PS.cine||!!(PS_SPRING&&la&&lb&&PitsSpringLive.supports(la.wk)&&PitsSpringLive.supports(lb.wk));}
  for(const id of ['a','b']){
    const f=PS.fig[id];if(!f||!f.look)continue;const wk=f.look.wk,m=PS.M[id];
    // (in the spring trial the pair shares one world: a fighter is not remade mid-bout)
    // (the cinematic stage keeps each figure, but what the engine changed is passed on: a switched weapon hand, so
    // arm targets are the drawn arms, CL-01; another weapon, so aim and contact use the drawn one)
    if(PS.springOn&&m){
      if(PS.cine){m.swap=!!f.look.swap;if(m.weapon.len!==wk.len||m.weapon.key!==wk.kind||(m.wk&&m.wk.hands)!==wk.hands||m.shield!==!!f.look.shield){m.weapon={key:wk.kind,len:wk.len};m.wk=wk;m.shield=!!f.look.shield;m.prof=PL().profile(wk);if(m.shield)m.prof.two=0;}
        m.shield=!!f.look.shield;if(f.look.shieldKey)m.shieldKey=f.look.shieldKey;}
      continue;
    }
    if(!m||m.weapon.len!==wk.len||m.weapon.key!==wk.kind||m.swap!==!!f.look.swap){PS.M[id]=PL().fighter(id,wk,f.look.swap,f.look);PS.M[id].keep=20000;psRangeStances();psPlaceM(id);}
  }
  // (the bout's seed: kept live, given back to the figures a replay rebuilds)
  if(PS.cine&&PS.M.a&&PS.M.a.pair){const tape=psCineTape();if(psReplaying()&&tape.seed!=null)PS.M.a.pair.seed=tape.seed;else if(tape.seed==null)tape.seed=PS.M.a.pair.seed;}
}
// A lull: once nothing has moved for a while, footwork the engine asked for (a new range) is drawn, and a
// figure the engine has put on (or taken off) the floor without a motion of its own goes down or gets up.
function psLull(){
  const L=PL();
  if(PS.springOn){
    // The spring stage draws going down and getting up as part of the movement that causes it (an evade, a leg, a
    // trip, the end; Regain Footing). The engine's state can be ahead of the picture (an evader is prone from its roll,
    // before the blow is drawn), so it is only compared at a true rest: nothing playing, nothing held back, no
    // exchange open. Then a figure the engine has down, or up, with no movement of its own, goes there.
    if(PS.clock<PS.busyUntil||typeof V==='undefined'||typeof S==='undefined'||!S||S.phase!=='fight'||V.busy||V.hold||S.pending||(typeof R!=='undefined'&&R)||psReplaying())return;
    for(const id of ['a','b']){
      const f=PS.fig[id],m=PS.M[id],e=S.fighters[id];if(!f||!m||!e||f.end||f.mEnd)continue;
      // (the figure itself is compared too, not only the HUD's flag: audit CA-01)
      if(e.prone&&(!f.mDown||(PS.cine&&!m.down))){f.mDown=true;const d=L.fall(m,PS.clock);f.downAt=d;PS.busyUntil=Math.max(PS.busyUntil,d);psEmit('reconcile',{actor:id,kind:'down'});}
      else if(!e.prone&&(f.mDown||(PS.cine&&m.down))){f.mDown=false;PS.busyUntil=Math.max(PS.busyUntil,L.stand(m,PS.clock,PS.gap));psEmit('reconcile',{actor:id,kind:'up'});}
    }
    return;
  }
  for(const id of ['a','b']){
    const f=PS.fig[id],m=PS.M[id];if(!f||!m||!f.look||PS.clock<PS.busyUntil+300)continue;
    if(f.look.prone&&!f.mDown&&f.tripAhead&&(V.busy||V.hold))continue;
    if(f.look.prone&&!f.mDown){f.tripAhead=false;f.mDown=true;f.spent=false;const d=L.fall(m,PS.clock);f.downAt=d;PS.busyUntil=Math.max(PS.busyUntil,d);continue;}
    if(!f.look.prone&&f.mDown&&!f.end&&!f.mEnd){f.mDown=false;PS.busyUntil=Math.max(PS.busyUntil,L.stand(m,PS.clock,PS.gap));continue;}
    // No neutral reset between beats (report review FR-06, 2026-11-14: "they should never be resetting; the replay is
    // correct"): a fighter keeps the pose its last movement ended in, through every choice and roll, and the next
    // movement starts from it (liveBlow gathers the stance first), as in the replay. Only footwork the engine asks for
    // is drawn here: the new range after a range change that came while something was playing.
    if(!f.relocate||PS.clock<PS.busyUntil+300||f.end||f.mEnd||f.mDown||f.pressRole)continue;
    if(psTiedByLodge())continue;
    const why=f.relocate;f.relocate=false;PS.busyUntil=Math.max(PS.busyUntil,L.recover(m,PS.clock,PS.gap,psHurt(f)));psEmit('recover',{actor:id,why,replay:psReplaying()});
  }
}
// The spring stage: a declared action is drawn before its dice (owner, 2026-11-13). Attack chosen: the weapon is
// drawn back, the start of the swing, and held. Parry or evade chosen: the blade or shield comes across, or the body
// sinks back, and is held. The picture then stays completely still through the dice and the other's choice, and
// moves again when the whole exchange is resolved. Once per fighter and role in an exchange; not in the replay,
// which plays each exchange as one movement.
function psIntent(id,kind){
  const m=PS.M[id],f=PS.fig[id];
  if(!PS.springOn||!m||!f||f.end||f.mEnd||psReplaying()||!PL().intent)return PS.clock;
  const key=id+(/attack|strike/.test(kind)?':atk':':def');PS.intents=PS.intents||{};
  if(PS.intents[key]!=null)return PS.intents[key];
  const end=PL().intent(m,PS.clock,kind,Math.random());
  PS.intents[key]=end;PS.go=Math.max(PS.go||0,end);psEmit('intent',{actor:id,kind});return end;
}
// which declared action a roll belongs to, from the engine's own label for it (requestSkill in practice-combat.html)
// shield: the parry is the shield's (the engine's pending reaction, or the parry beat that follows the roll)
function psIntentForRoll(r,shield){
  if(!PS.springOn||!r||!r.actor)return;
  const lab=String(r.label||'');
  const kind=/^Shield strike/.test(lab)?'shield-strike':/^Attack/.test(lab)?'attack':/^Parry/.test(lab)?(shield?'shield':'parry'):/^Evade/.test(lab)?'evade':null;
  if(kind)psIntent(r.actor,kind);
}
async function psMotionCue(cue){
  const me=PS.fig[cue.actor]||null,tgt=PS.fig[cue.target]||null,L=PL();
  const g=x=>x==='fumble'?0:x==='failure'?1:x==='success'?2:3;
  try{
    if(cue.type==='attack'&&me){
      // nothing moves yet: the attack is drawn once its result is known, as one movement from load to follow-through
      PS.ex={exid:cue.exid,atk:me.id,aGrade:g(cue.grade),shield:cue.shield,react:'none',reactGrade:null,reactTool:'weapon'};
      if(cue.grade==='critical')psBanner('Critical attack','crit');else if(cue.grade==='fumble')psBanner('Fumble','bad');
      psEmit('attack',{actor:me.id,grade:cue.grade});
      if(PS.springOn)await psUntil(psIntent(me.id,cue.shield?'shield-strike':'attack'));else await psSleep(300);
    }else if(cue.type==='parry'&&me){
      if(PS.ex){PS.ex.react='parry';PS.ex.reactGrade=g(cue.grade);PS.ex.reactTool=cue.shield?'shield':'weapon';}
      psEmit('guard',{actor:me.id,grade:cue.grade});
      if(PS.springOn)await psUntil(psIntent(me.id,cue.shield?'shield':'parry'));else await psSleep(200);
    }else if(cue.type==='evade'&&me){
      if(PS.ex){PS.ex.react='evade';PS.ex.reactGrade=g(cue.grade);}
      psEmit('brace',{actor:me.id,grade:cue.grade});
      if(PS.springOn)await psUntil(psIntent(me.id,'evade'));else await psSleep(200);
    }else if(cue.type==='locate'&&tgt){
      const w=psBodyPt(tgt,cue.loc);psReticle(w,tgt,cue.loc);
      if(cue.chosen)psDom(psWorld(tgt,tgt.pts?tgt.pts.hd:[0,-120]),'Chosen: '+(PSTAGE_LOCNAME[cue.loc]||''),'fx');
      psEmit('locate',{target:tgt.id,loc:cue.loc,point:w.map(Math.round)});await psSleep(420);
    }else if(PSTAGE_BLOW.includes(cue.type)){
      await psMotionBlow(cue);psReleaseExchange();
    }else if(cue.type==='withdraw'&&me){
      // a withdrawal that worked is drawn by its injury (the blow that follows); one that failed: the weapon stays in
      psDom(psWorld(me,me.pts?me.pts.Sh:[0,-60]),cue.ok?'Withdraws the weapon':'The weapon stays in','fx');psEmit('withdraw',{actor:me.id,ok:!!cue.ok});
      if(!psReplaying())await psSleep(300);
    }else if(cue.type==='selfhit'&&me&&PS.M[me.id]){
      // Accidental Injury: the fighter's own blow, drawn on that fighter (CL-04)
      const m=PS.M[me.id],end=L.flinch(m,PS.clock,cue.loc);PS.busyUntil=Math.max(PS.busyUntil,end);
      const w=psW(PL().partAt(m,PS.clock+80,cue.loc));await psUntil(PS.clock+80);
      psEmit('contact',{kind:'self',actor:me.id,target:me.id,loc:cue.loc,point:w.map(Math.round),lost:cue.lost});
      if(cue.lost>0){psBurst(w,'blood',8+cue.lost*2);psDom(w,'−'+cue.lost,'dmg');psSfx('hit');if(psFx())psFx().impact(w,'hit',cue.lost,me.face);}
      psDom(psWorld(me,me.pts?me.pts.hd:[0,-120]),'Accidental Injury','fx');await psUntil(end);
    }else if(cue.type==='trip'&&tgt&&me){
      // the defender's Trip (won on its parry): its own phrase on the cinematic stage, a hook behind the ankle or a sweep
      // along the floor (L.trip); the spring stage keeps the stand-in, a blow at the front leg
      psDom(psWorld(me,me.pts?me.pts.Sh:[0,-60]),'Trip Opponent','fx');PS.intents={};
      const r=L.trip?L.trip(PS.M,me.id,PS.clock,{fell:!!cue.fell,key:PS.cueFor}):
        psCineBlow(me.id,{outcome:'armour',loc:'rleg',lost:0,fall:cue.fell?'sit':false,flow:psReplaying()});
      PS.busyUntil=r.end;psFlexHits(r);me.spent=tgt.spent=true;
      if(L.trip)psEmit('move',{actor:me.id,key:PS.cueFor||null,move:r.move,replay:psReplaying()});
      // (the Prone chip waits until the tripped fighter is sat down: Work's check B1, 2026-11-14)
      // (and only if the figure really goes down: the HUD follows the picture, audit CA-01)
      if(cue.fell&&!tgt.mDown&&(!PS.cine||PS.M[tgt.id].down)){tgt.mDown=true;tgt.downAt=r.end;}
      const c=r.contacts[r.contacts.length-1];
      if(c){const w=psW(c.at);await psUntil(c.t);
        psEmit('contact',{kind:'trip',actor:me.id,target:tgt.id,point:w.map(Math.round)});psBurst(w,'spark',10);psRing(w);
        await psHitStop(60);
        if(cue.fell){await psUntil(c.t+360);psDust(tgt);psShake();psPunch(4);psSfx('hit');psBanner('Tripped','crit');psDom(psWorld(tgt,tgt.pts.hd),'Tripped!','fx');}
        else psDom(psWorld(tgt,tgt.pts.Sh),'Stays up','blk');}
      await psUntil(r.end);
    }else if(cue.type==='disarm'&&tgt&&me){
      // the defender's Disarm: on the cinematic stage a bind and a wrench (L.disarm), the weapon thrown at the wrench;
      // the spring stage keeps the stand-in, a blow that meets the weapon
      PS.intents={};
      const r=L.disarm?L.disarm(PS.M,me.id,PS.clock,{key:PS.cueFor}):psCineBlow(me.id,{outcome:'parried',loc:'rarm',lost:0,flow:psReplaying()});
      PS.busyUntil=r.end;psFlexHits(r);me.spent=tgt.spent=true;
      if(L.disarm)psEmit('move',{actor:me.id,key:PS.cueFor||null,move:r.move,replay:psReplaying()});
      const cs=r.contacts.length>1?r.contacts:r.contacts.concat(r.contacts);
      for(let i=0;i<cs.length;i++){
        const c=cs[i],w=psW(c.at),last=i===cs.length-1;await psUntil(c.t);
        if(!last){psBurst(w,'spark',10);psSfx('pick');if(psFx())psFx().impact(w,'clash',.6,me.face);continue;}
        psEmit('contact',{kind:'disarm',actor:me.id,target:tgt.id,point:w.map(Math.round)});
        psBurst(w,'spark',14);psRing(w);psShake();psSfx('pick');
        await psHitStop(70);psPunch(5);psBanner('Disarmed','crit');psFlyWeapon(tgt,cue.metres);
      }
      await psUntil(r.end);
    }else if(cue.type==='stand'&&me){
      me.mDown=false;const end=L.stand(PS.M[me.id],PS.clock,PS.gap);PS.busyUntil=Math.max(PS.busyUntil,end);
      psDust(me);await psUntil(end);
    }else if(cue.type==='wound'||cue.type==='limb'){
      if(cue.type==='wound')psBanner(cue.level==='major'?'Major wound':'Serious wound','red');
      else psBanner(cue.leg?'Legs gone':'Useless arm','red');
      psSfx('crit');if(!psReplaying())await psSleep(500);
    }else if(cue.type==='lodge'&&me){
      psBanner('Weapon lodged','red');psSfx('crit');psEmit('lodge',{actor:me.id});if(!psReplaying())await psSleep(500);
    }else if(cue.type==='press'&&me&&tgt){
      await psMotionPress(me,tgt,{record:{press:cue}});
    }else if(cue.type==='overextend'){
      await psMotionOverextend(cue);
    }else if(cue.type==='drop'&&me){
      if(!me.dropEl&&me.look&&!me.look.armed)psFlyWeapon(me,0);if(!psReplaying())await psSleep(300);
    }else if(cue.type==='end'){
      // only what the engine's own wording says: a concession yields; an injury or exhaustion with no finishing contact
      // falls from where the figure stands
      const won=cue.winner==='a';
      psBanner(cue.winner?(won?'Victory':'Defeated'):'Draw',won?'vd':'bad');psSfx('crit');
      const lo=cue.winner&&PS.fig[cue.winner==='a'?'b':'a'],wi=cue.winner&&PS.fig[cue.winner];
      let end=PS.clock;
      if(lo){
        if(cue.how==='concede'){lo.mEnd='yield';psEmit('yield',{target:lo.id,how:cue.how});end=L.yieldTo(PS.M[lo.id],PS.clock);}
        // Compel Surrender (owner, 2026-11-16): the off hand goes up with a little white flag, once the weapon and shield
        // are down (psSurrenderDrop)
        else if(cue.how==='surrender'){lo.mEnd='yield';psEmit('yield',{target:lo.id,how:cue.how});
          psSurrenderDrop(lo);const t0=PS.clock+360;end=L.surrender?L.surrender(PS.M[lo.id],t0):L.yieldTo(PS.M[lo.id],t0);lo.flag=true;lo.flagAt=t0+260;}
        else{lo.mEnd='lying';if(!lo.mDown){lo.mDown=true;end=L.fall(PS.M[lo.id],PS.clock);lo.downAt=end;}}
      }
      if(wi){wi.mEnd='low';const e1=L.lower(PS.M[wi.id],PS.clock);end=Math.max(end,e1);if(L.celebrate)L.celebrate(PS.M[wi.id],e1);}
      PS.busyUntil=Math.max(PS.busyUntil,end);await psUntil(Math.min(end,PS.clock+700));
    }
  }catch(e){if(e!==0)psEmit('cue-error',{cue:cue.type,message:String(e&&e.message||e)});}
}
// The blow of an exchange, once its result is known: the phrases are chosen from the engine's facts, and the effects
// land when the drawn weapon gets there.
async function psMotionBlow(cue){
  const ex=PS.ex||{},px=cue.px||{},L=PL();
  const atkId=cue.actor||ex.atk||(cue.target?(cue.target==='a'?'b':'a'):null);
  const atk=PS.fig[atkId],def=atk&&psOther(atk);if(!atk||!def||!PS.M[atk.id]||!PS.M[def.id])return;
  // (the weapon struck, not the body: drawn as the blow meeting the weapon, and no body damage, CA-08)
  const weaponHit=cue.type==='weapon',pulled=cue.type==='withdrawHit';
  const out=weaponHit?'parried':pulled?(cue.lost>0?'wound':'zero'):pitsStageOutcome(cue,ex),loc=weaponHit?'rarm':cue.loc||'chest',lost=weaponHit?0:cue.lost||0;
  const reactTool=px.reactTool||ex.reactTool||'weapon',shield=out.endsWith('ward')||(reactTool==='shield'&&!!def.look.shield);
  const after=(cue.record&&cue.record.after)||[],endC=after.find(c=>c.type==='end'),limbC=after.find(c=>c.type==='limb'),dropC=after.find(c=>c.type==='drop');
  // (a fighter this blow has finished, who still acts once before going down: no Press Advantage hold on it, report FR-07)
  const finishing=after.some(c=>c.type==='falling'&&c.actor===def.id);
  const defeated=lost>0&&!!endC&&endC.winner===atk.id&&endC.how==='injury';
  const leg=lost>0&&!!limbC&&(limbC.leg||/leg/.test(limbC.loc||''));
  psEmit('resolve',{outcome:out,loc,lost,actor:atk.id,target:def.id,px});
  // (prone: the engine ends an evade on the ground, a successful one and one tried against a blow that missed anyway,
  // except while changing range; the spring trial draws a dodge to the ground, not a fall)
  // An evade that was tried but did not save the evader (the blow landed) still leaves it on the ground: it goes down
  // from the blow, as part of this movement, not before it and not after a pause.
  // (with the Arise effect the evader is on its feet again at once: drawn as a slip, not a dodge to the ground)
  const arise=(cue.record&&cue.record.arise)||null;
  const evading=((px.react||ex.react)==='evade'||out==='evaded')&&!px.rangeIntercept&&arise!==def.id;
  const tried=evading&&/^(evaded|miss|fumble)$/.test(out);
  // a parry that was rolled and failed, the blow landing (batch (c)): drawn tried, late or on the wrong line
  const pReact=px.react||ex.react,pGrade=px.reactGrade!=null?px.reactGrade:ex.reactGrade;
  const parryTried=!weaponHit&&!pulled&&pReact==='parry'&&pGrade!=null&&pGrade<2&&/^(wound|armour|zero)$/.test(out)?(reactTool==='shield'&&def.look.shield?'shield':'parry'):null;
  // the attacker's Trip, carried by this blow (FR-03): one attack, and the defender goes down from it if the trip worked
  const impale=(!pulled&&!weaponHit&&cue.record&&cue.record.impale)||null;
  const trip=(cue.record&&cue.record.trip)||null,tripFell=!!(trip&&trip.fell&&!defeated);def.tripAhead=false;
  PS.intents={};
  // the attacking tool (the engine's px.tool, or the attack beat's): a shield strike is drawn as one. Kept apart from
  // `shield`, which is the defender's
  const strike=(px.tool==='shield'||(px.tool==null&&ex.shield))&&atk.look&&atk.look.shield?'shield':null;
  // The replay repeats the live move (CA-09): each blow draws its choices from a stream keyed by its log entry, and
  // the move and the defence declared live are kept on the tape and given again.
  // (a weapon left in the wound is taken hold of first; one kept hold of is pulled at once)
  const lodgedBy=pulled?((PS.fighters.lodged&&PS.fighters.lodged[def.id])||[]).find(w=>w.holder===atk.id):null;
  // the pull takes the weapon out: the Impale drawn ahead of the engine's state at its contact is let go of here (a
  // replay is busy from start to end, so it was kept to the end, and the weapon was drawn in the wound and in the hand
  // pulling it: report 20261120-214648, "a duplicated sword"; Work's #382, kept in the wound through a later Disarm)
  // (and from the weapons drawn in wounds, which are rebuilt only at the next beat)
  if(pulled&&PS.lodgeAhead[def.id]&&PS.lodgeAhead[def.id].holder===atk.id){delete PS.lodgeAhead[def.id];
    if(PS.fighters.lodged&&PS.fighters.lodged[def.id])PS.fighters.lodged[def.id]=PS.fighters.lodged[def.id].filter(w=>w.holder!==atk.id);}
  // The defender's Trip or Disarm, drawn as the end of this blow's own movement (owner, 2026-11-18): an attack that
  // failed is a swing that goes by, and the defender strikes into the overcommitted attacker; a good attack met by a
  // better parry is the parry itself, driving on into the effect; after an evade, from where the evade left them.
  const counter=PS.cine&&!pulled&&!weaponHit&&!defeated&&cue.record&&cue.record.counter&&cue.record.counter.actor===def.id?cue.record.counter:null;
  const aGrade=px.aGrade!=null?px.aGrade:ex.aGrade;
  const via=!counter?null:evading?'evade':aGrade!=null&&aGrade<2?'miss':'parry';
  const bOut=via==='miss'&&/^(parried|full-parry|full-ward)$/.test(out)?'miss':out;
  const r=pulled?L.withdraw(PS.M,atk.id,PS.clock,{loc,lost,defeated,flow:psReplaying(),held:lodgedBy?!!lodgedBy.held:true}):
    psCineBlow(atk.id,{outcome:bOut,loc,lost,shield:weaponHit?false:shield,strike,fall:(leg||(evading&&!tried))&&!defeated,defeated,prone:tried,tried:parryTried,flow:psReplaying(),
      impale:!!impale&&lost>0&&!strike,held:!!(impale&&impale.held),fx:psExchangeFx(cue,atk.id).concat(
        trip&&trip.fell?['trip']:[],cue.record&&cue.record.disarm&&cue.record.disarm.actor===atk.id?['disarm']:[],
        // (Blind Opponent is a defender's effect: a blinded loser is drawn blind on the blow that ends it)
        psBlinded(def.id)?['blind']:[])});
  let rc=null;
  if(counter){
    const start=via==='evade'?r.end:(r.contacts.length?r.contacts[0].t:r.tc)+(via==='miss'?60:30);
    rc=counter.kind==='disarm'?L.counterDisarm(PS.M,def.id,start,{via,key:PS.cueFor})
      :L.trip(PS.M,def.id,start,{fell:!!counter.fell,after:true,counter:true,key:PS.cueFor});
    psEmit('move',{actor:def.id,key:PS.cueFor||null,move:rc.move,counter:counter.kind,via,replay:psReplaying()});
    r.contacts=r.contacts.filter(c=>c.t<start).concat(rc.contacts.map(c=>({...c,counter:true})));
    r.end=rc.end;atk.tripAhead=false;
  }
  PS.busyUntil=r.end;psFlexHits(r);atk.spent=def.spent=true;
  // (the trip's fall is drawn when the blow's own movement has played out, from the pose it left: written into the blow
  // it overlapped the struck fighter's reaction and the head jumped, measured 47 px in one frame)
  // (downAt: the HUD's Prone chip waits for the blow's contact, when the figure is seen to go down)
  // The HUD follows the figure: whoever the movement put on the ground (or left there) is shown down, from the
  // blow's contact (audit CA-01: the HUD said prone over a standing figure)
  if(PS.cine)for(const f of [def,atk]){const dn=!!PS.M[f.id].down;if(dn&&!f.mDown)f.downAt=f===def&&r.contacts.length?r.contacts[0].t:PS.clock;f.mDown=dn;}
  else if(defeated||leg||evading){if(!def.mDown)def.downAt=r.contacts.length?r.contacts[0].t:PS.clock;def.mDown=true;}
  // (a counter trip: the attacker is shown down when it is seen to fall, not when the movement is written)
  if(counter&&counter.kind==='trip'&&counter.fell&&rc&&rc.contacts.length)atk.downAt=rc.contacts[0].t+300;
  if(defeated)def.mEnd='lying';
  const disarm=cue.record&&cue.record.disarm;let flown=false,tripTold=false;
  // (on the cinematic stage the attacker's Trip is its own hook, straight after the blow: told at the ankle, not here)
  const hookAfter=!!(trip&&L.trip&&!defeated);
  for(const c of r.contacts){
    await psUntil(c.t);const w=psW(c.at);psHudConditions();
    if(c.counter){
      if(counter.kind==='disarm'){flown=true;atk.dropAhead=true;
        psEmit('contact',{kind:'disarm',actor:def.id,target:atk.id,via,point:w.map(Math.round)});
        psBurst(w,'spark',12);psRing(w);psSfx('pick');if(psFx())psFx().impact(w,'clash',.8,def.face);
        psBanner('Disarmed','crit');psFlyWeapon(atk,counter.metres||1);await psHitStop(90);
      }else{
        psEmit('contact',{kind:'trip',actor:def.id,target:atk.id,fell:!!counter.fell,via,point:w.map(Math.round)});psBurst(w,'spark',8);psRing(w);
        if(counter.fell){psBanner('Tripped','crit');psDom(psWorld(atk,atk.pts?atk.pts.hd:[0,-120]),'Tripped!','fx');
          psUntil(c.t+340).then(()=>{psDust(atk);psShake();psPunch(4);}).catch(()=>{});}
        else psDom(psWorld(atk,atk.pts?atk.pts.Sh:[0,-100]),'Resists the trip','blk');
      }
      continue;
    }
    // the trip is told at the blow's first contact: the same blow sweeps the leg (or fails to)
    if(trip&&!tripTold&&!hookAfter){tripTold=true;psEmit('contact',{kind:'trip',actor:atk.id,target:def.id,fell:!!trip.fell,point:w.map(Math.round)});
      if(trip.fell){psBanner('Tripped','crit');psDom(psWorld(def,def.pts?def.pts.hd:[0,-120]),'Tripped!','fx');}
      else psDom(psWorld(def,def.pts?def.pts.Sh:[0,-100]),'Resists the trip','blk');}
    // the attacker's Disarm: the weapon leaves the defender's hand at the blow's (first) contact. The defender's Disarm
    // (won on the parry): the attacker's weapon leaves its hand at the parry, the same contact
    if(disarm&&!flown&&!counter&&(c.kind!=='miss'||disarm.actor===def.id)){flown=true;
      const loser=disarm.target===atk.id?atk:def,winner=loser===atk?def:atk;loser.dropAhead=true;
      psEmit('contact',{kind:'disarm',actor:winner.id,target:loser.id,point:w.map(Math.round)});
      psBanner('Disarmed','crit');psFlyWeapon(loser,disarm.metres,{stick:r.finish==='disarmed'&&loser===def});}
    if(c.kind==='miss'){
      psEmit('contact',{kind:bOut,actor:atk.id,target:def.id,point:w.map(Math.round)});
      psBurst(w,'gray',5);psSfx('miss');if(psFx())psFx().impact(w,'miss',1,atk.face);
      if(out==='evaded'){psRing(w);psDom(psWorld(def,def.pts.Sh),'Evaded','blk');}
      else psDom(w,out==='fumble'?'Fumble!':'Miss','miss');
    }else if(c.kind==='clash'&&weaponHit){
      psEmit('contact',{kind:'weapon',actor:atk.id,target:def.id,point:w.map(Math.round)});
      psBurst(w,'spark',14);psRing(w);psSfx('pick');if(psFx())psFx().impact(w,'clash',.8,atk.face);
      psDom(w,'Weapon struck','blk');await psHitStop(PS.cine?100:60);
    }else if(c.kind==='clash'){
      const full=out==='parried'||out==='full-parry'||out==='full-ward';
      psEmit('contact',{kind:full?out:'deflect',blocked:px.blocked,actor:atk.id,target:def.id,point:w.map(Math.round),tip:psOnBlade(atk,w).map(Math.round)});
      psBurst(w,'spark',full?16:12);psRing(w);psSfx('pick');
      if(psFx())psFx().impact(w,'clash',full?1:.7,atk.face);
      if(full){psShake();psDom(w,out.endsWith('ward')?'Shield ward':'Parried','blk');if(cue.type==='hit'&&px.blocked)psDom([w[0],w[1]+26],'−'+px.blocked,'blk');}
      else psDom(w,(out.endsWith('ward')?'Ward':'Parry')+' −'+px.blocked,'blk');
      await psHitStop(PS.cine?(full?120:80):(full?70:50));
    }else{
      def.flash=lost>0?loc:null;def.flashUntil=performance.now()+(PS.cine?240:900);
      // Impale: from this contact the weapon is drawn in the wound, held (the hand on its grip), until the hand opens
      if(impale&&lost>0&&PS.cine&&!PS.lodgeAhead[def.id]){
        PS.lodgeAhead[def.id]={loc,weapon:(S.fighters[atk.id]||{}).weapon||'sword',holder:atk.id,held:true};
        PS.fighters.lodged[def.id]=psMergeLodge(PS.fighters.lodged[def.id],PS.lodgeAhead[def.id]);psEmit('lodge',{actor:atk.id,target:def.id,at:'contact'});}
      psEmit('contact',{kind:out,actor:atk.id,target:def.id,loc,point:w.map(Math.round),tip:psWorld(atk,atk.pts.tip).map(Math.round),lost,blocked:px.blocked,armour:px.armour});
      if(lost>0&&c.kind==='tear'){
        // torn out, not struck: no sparks or impact frame; the movement's own spurt carries the blood (owner, 2026-11-16)
        psShake(.6+lost/10);if(psFx())psFx().impact(w,defeated?'tearFinish':'tear',lost,-atk.face);
        psDom(w,'−'+lost,'dmg');psSfx('hit');
        if(defeated)psEmit('collapse',{target:def.id,actor:atk.id,how:endC.how});
      }else if(lost>0){
        psBurst(w,'spark',10);psRing(w);psShake(1+lost/6);psBurst(w,'blood',10+lost*2);
        if(psFx())psFx().impact(w,defeated?'finish':'hit',lost,atk.face);
        psDom(w,'−'+lost,'dmg');psSfx(lost>=6?'crit':'hit');
        if(px.armour>0)psDom([w[0],w[1]+28],'Armour −'+px.armour,'blk');
        // a disabled arm hangs from the blow on, and a dropped weapon leaves the hand
        const arm=limbC&&!leg&&(limbC.loc==='larm'||limbC.loc==='rarm')?limbC.loc:null;
        if(arm){def.forceLimp=arm;if(dropC&&!def.dropEl){def.dropAhead=true;psSleep(60).then(()=>{if(!def.dropEl)psFlyWeapon(def,0);}).catch(()=>{});}}
        if(defeated)psEmit('collapse',{target:def.id,actor:atk.id,how:endC.how});
        await psHitStop(PS.cine?(defeated?300:90+Math.min(130,lost*14)):45+Math.min(70,lost*9));psPunch(lost);
      }else{
        psBurst(w,'gray',8);psRing(w);psSfx('pick');if(psFx())psFx().impact(w,'clash',.5,atk.face);
        psDom(w,out==='armour'?'Armour −'+px.armour:'No damage','blk');
      }
    }
  }
  // a finish to the arm (Choose Location): the struck fighter's weapon falls from the hand first, and stays down
  if(r.drop&&def.look&&def.look.armed&&!def.dropEl){const td=r.drop;
    psUntil(td).then(()=>{if(def.dropEl)return;def.finishDrop=true;def.look.armed=false;psFlyWeapon(def,0);psEmit('drop',{target:def.id,at:'finish'});}).catch(()=>{});}
  // Impale, let go (left in the wound, or the finishing blow): the hand opens; the weapon stays where it is
  if(r.release&&PS.lodgeAhead[def.id]){await psUntil(r.release);const la=PS.lodgeAhead[def.id];la.held=false;
    PS.fighters.lodged[def.id]=psMergeLodge(PS.fighters.lodged[def.id],la);atk.look.armed=false;psEmit('release',{actor:atk.id});}
  await psUntil(r.end);
  PS.blowDrawn=Math.max(PS.blowDrawn||0,PS.cueFor||0);
  if(hookAfter&&PS.M[def.id]&&!PS.M[def.id].down&&!(tripFell&&def.mDown)){
    // the attacker's Trip: the hook behind the ankle, out of the blow's follow-through
    const h=L.trip(PS.M,atk.id,PS.clock,{fell:tripFell,after:true,key:PS.cueFor});PS.busyUntil=Math.max(PS.busyUntil,h.end);psFlexHits(h);
    const c=h.contacts[0];
    if(c){const w=psW(c.at);await psUntil(c.t);
      psEmit('contact',{kind:'trip',actor:atk.id,target:def.id,fell:!!trip.fell,point:w.map(Math.round)});psBurst(w,'spark',8);psRing(w);
      if(tripFell){def.mDown=true;def.downAt=h.end;await psUntil(c.t+360);psDust(def);psShake();psPunch(4);psBanner('Tripped','crit');psDom(psWorld(def,def.pts?def.pts.hd:[0,-120]),'Tripped!','fx');}
      else psDom(psWorld(def,def.pts?def.pts.Sh:[0,-100]),'Resists the trip','blk');}
    await psUntil(h.end);
  }else if(hookAfter&&!tripTold){
    // (already on the ground from the blow itself: the trip is told, nothing more is drawn)
    tripTold=true;psEmit('contact',{kind:'trip',actor:atk.id,target:def.id,fell:!!trip.fell,point:psBodyPt(def,'rleg').map(Math.round)});
    if(trip.fell)psBanner('Tripped','crit');
  }
  if(tripFell&&!def.mDown&&PS.M[def.id]){def.mDown=true;const e2=L.fall(PS.M[def.id],PS.clock,'sit');def.downAt=e2;PS.busyUntil=Math.max(PS.busyUntil,e2);psDust(def);await psUntil(e2);}
  if(arise&&PS.fig[arise]&&PS.fig[arise].mDown&&!PS.fig[arise].mEnd&&PS.M[arise]){
    PS.fig[arise].mDown=false;const e2=L.stand(PS.M[arise],PS.clock,PS.gap);PS.busyUntil=Math.max(PS.busyUntil,e2);psDust(PS.fig[arise]);await psUntil(e2);
  }
  if(defeated){
    const won=endC.winner==='a';psBanner(won?'Victory':'Defeated',won?'vd':'bad');psSfx('crit');
    atk.mEnd='low';const e2=L.lower(PS.M[atk.id],PS.clock);PS.busyUntil=Math.max(PS.busyUntil,e2);
    // (then the winner celebrates, Idea 20261118-164233; not waited on: the result shows while it plays)
    if(L.celebrate)L.celebrate(PS.M[atk.id],e2);
    await psUntil(Math.min(e2,PS.clock+380));return;
  }
  if(!finishing)await psMotionOverextend(cue);
  if(!finishing)await psMotionPress(atk,def,cue);
}
// Overextend Opponent: the one overextended stumbles on past its failed blow (pits-cine.js, overextend).
async function psMotionOverextend(cue){
  const o=cue&&(cue.type==='overextend'?cue:cue.record&&cue.record.overextend);if(!o)return;
  const f=PS.fig[o.target],m=PS.M[o.target];if(!f||!m)return;
  psDom(psWorld(f,f.pts?f.pts.Sh:[0,-100]),'Overextended','fx');psBanner('Overextended','crit');psEmit('overextend',{actor:o.actor,target:o.target});
  if(!PL().overextend||f.mEnd||f.mDown)return;
  const end=PL().overextend(m,Math.max(PS.clock,PS.busyUntil));PS.busyUntil=Math.max(PS.busyUntil,end);f.spent=true;
  await psUntil(end);
}
// Press Advantage: the attacker stays on the blade with the point in the face, held until the engine ends the effect.
async function psMotionPress(atk,def,cue){
  const rec=cue&&cue.record;if(!rec||!rec.press||!PS.M[atk.id]||!PS.M[def.id])return;
  const end=PL().press(PS.M[atk.id],PS.M[def.id],PS.clock);PS.busyUntil=Math.max(PS.busyUntil,end);atk.spent=def.spent=true;
  psDom(psWorld(atk,atk.pts?atk.pts.Sh:[0,-60]),'Press Advantage','fx');psEmit('press',{actor:atk.id,target:def.id});
  await psUntil(end);
}

// ---- Hooks the arena calls ----
function psMount(){
  if(document.getElementById('pitsStage'))return true;
  const root=document.getElementById('root');if(!root||!root.parentNode)return false;
  const sec=document.createElement('section');sec.id='pitsStage';sec.className='ps-wrap';sec.setAttribute('aria-label','Arena');
  sec.innerHTML='<div class="pa-bar"></div><div class="ps-stage"><svg class="ps-scene" viewBox="0 0 1200 520" preserveAspectRatio="xMidYMax meet" aria-hidden="true">'
    +'<rect class="ps-floorfill" x="-2400" y="'+PS_GROUND+'" width="6000" height="400"/>'
    +'<line class="ps-floor" x1="-2400" x2="3600" y1="'+PS_GROUND+'" y2="'+PS_GROUND+'"/>'
    +'<ellipse class="ps-ring-line" cx="600" cy="'+PS_GROUND+'" rx="470" ry="12"/>'
    +'<g class="ps-range"></g><g class="ps-ghost"></g><g class="ps-figs"></g><g class="ps-fx"></g></svg>'
    +'<div class="ps-hud"></div><div class="ps-nums" aria-hidden="true"></div><div class="ps-banner" aria-hidden="true"></div></div>';
  root.parentNode.insertBefore(sec,root);
  const svg=sec.querySelector('svg');
  PS.fig={a:psBuildFig('a',svg),b:psBuildFig('b',svg)};
  if(PS_CINE&&typeof PitsCineFx!=='undefined'){sec.classList.add('ps-cine');PitsCineFx.mount(sec,svg,PS,PS_GROUND);}
  PS.ready=true;PS.raf=requestAnimationFrame(psFrame);
  return true;
}
// The range state to draw: the one recorded with the beat being replayed, else the live one.
// the fighters as the picture shows them (a weapon lost mid-blow keeps its reach until the picture drops it)
const psShownFighters=()=>(typeof V!=='undefined'&&typeof pitsPresenting==='function'&&pitsPresenting()&&V.shown&&V.shown.a&&V.shown.b)?V.shown:null;
const psRng=()=>(typeof V!=='undefined'&&pitsPresenting()&&V.shown&&V.shownRange)||{disengaged:!!S.disengaged,engagement:S.engagement,gap:S.gapMetres||0};
function psRangeKey(){
  const info=typeof engagementInfo==='function'?engagementInfo(psShownFighters()):{active:false},r=psRng();
  return r.disengaged?'apart':!info.active?'even':r.engagement==='short'?'short':'long';
}
// The range meter names the range by weapon length: the longer weapon's reach while it controls the distance
// (or both are about even), Close once the shorter weapon has closed inside it.
const PS_REACH_WORD=['Touch','Close','Medium','Long','Very long'];
function psRangeWord(key,r){
  if(key==='apart')return 'Apart'+(r.gap?' · '+r.gap+' m':'');
  if(key==='short')return 'Close range';
  const F=psShownFighters()||S.fighters,w=id=>typeof heldReach==='function'?heldReach(F[id]):(typeof ARENA_WEAPONS!=='undefined'&&ARENA_WEAPONS[F[id].weapon]||{}).reach;
  const reach=Math.max(w('a')??2,w('b')??2);
  return (PS_REACH_WORD[reach]||'Medium')+' range';
}
// Reach on the floor (cinematic stage, owner 2026-11-16: "it's really hard to tell when you have an advantage or
// disadvantage because of range"). Each fighter has a band in its colour from its body out to as far as its weapon
// reaches as drawn, every frame, so one band visibly covers the other fighter while the other falls short. The tag
// under each says what the engine's engagement rules (Core p.106) make of it: IN REACH and OUT OF REACH while the
// longer weapon keeps the distance, INSIDE and CRAMPED once the shorter one has closed.
function psReachTags(){
  const out={a:'',b:''};if(typeof engagementInfo!=='function'||!S.fighters)return out;
  const r=psRng(),info=engagementInfo(psShownFighters());if(r.disengaged||!info.active||!info.longer)return out;
  const lo=info.longer,sh=lo==='a'?'b':'a';
  if(r.engagement==='short'){out[lo]='cramped';out[sh]='inside';}else{out[lo]='reach';out[sh]='out';}
  return out;
}
const PS_LUNGE=40;
const PS_REACH_TAG={reach:'In reach',out:'Out of reach',inside:'Inside',cramped:'Cramped'};
function psDrawReach(rebuild){
  const g=psLayer('ps-range');if(!g||!PS.cine||!PS.M.a||!PS.M.b)return;
  if(rebuild||!PS.reachEls||!PS.reachEls.word.isConnected){
    g.innerHTML='';const E={word:null};
    for(const id of ['a','b'])E[id]={band:psSvg('rect',{class:'ps-reach ps-reach-'+id,height:7,rx:3.5},g),
      end:psSvg('line',{class:'ps-reach-end ps-reach-'+id},g),tag:psSvg('text',{class:'ps-reach-tag'},g)};
    E.word=psSvg('text',{class:'ps-rtext'},g);PS.reachEls=E;
  }
  // (the tags change when the fighters get there, not when the engine rules the new range)
  if(!PS.reachTags||PS.clock>=PS.busyUntil)PS.reachTags=psReachTags();
  const E=PS.reachEls,L=PL(),y=PS_GROUND+14,tags=PS.reachTags,xs={};
  for(const id of ['a','b']){const m=PS.M[id],j=L.joints(m,PS.clock),f=m.face||(id==='a'?1:-1);
    // as far as the weapon can strike from here: its point as drawn (or the hand, if the weapon is held back past it)
    // and a lunge's step
    const reach=Math.max(f*(j.tip[0]-j.P[0]),f*(j.Hn[0]-j.P[0]),10)+PS_LUNGE,x0=j.P[0],x1=x0+f*reach;xs[id]=x0;
    const e=E[id],t=tags[id];
    e.band.setAttribute('x',Math.min(x0,x1));e.band.setAttribute('width',Math.abs(x1-x0));e.band.setAttribute('y',y-3.5);
    e.band.setAttribute('class','ps-reach ps-reach-'+id+(t?' is-'+t:''));
    e.end.setAttribute('x1',x1);e.end.setAttribute('x2',x1);e.end.setAttribute('y1',y-9);e.end.setAttribute('y2',y+9);
    e.end.setAttribute('class','ps-reach-end ps-reach-'+id+(t?' is-'+t:''));
    e.tag.setAttribute('x',x0);e.tag.setAttribute('y',y+24);e.tag.textContent=t?PS_REACH_TAG[t].toUpperCase():'';
    e.tag.setAttribute('class','ps-reach-tag'+(t?' is-'+t:''));}
  // (the range's name only when no tags say more: at close range the two tags fill the floor between the fighters)
  const key=psRangeKey();E.word.setAttribute('x',(xs.a+xs.b)/2);E.word.setAttribute('y',y+24);
  E.word.textContent=tags.a||tags.b?'':psRangeWord(key,psRng()).toUpperCase();
}
function psDrawRange(key){
  if(PS.cine&&PS.M.a&&PS.M.b){if(PS.clock>=PS.busyUntil)PS.reachTags=null;psDrawReach(true);return;}
  const g=psLayer('ps-range');if(!g)return;
  // (the spring stage: the marker lies between where the two actually stand, which moves with the fight)
  const at=f=>PS.springOn&&f.standX!=null?f.standX:f.tx;
  const a=at(PS.fig.a),b=at(PS.fig.b),y=PS_GROUND+26;g.innerHTML='';
  psSvg('line',{x1:a,x2:b,y1:y,y2:y,class:'ps-rline'},g);
  for(const x of [a,b])psSvg('line',{x1:x,x2:x,y1:y-8,y2:y+8,class:'ps-rline thick'},g);
  const word=psRangeWord(key,psRng());
  const t=psSvg('text',{x:(a+b)/2,y:y+26,class:'ps-rtext'},g);t.textContent=word.toUpperCase();
}
// A replay of the whole fight starts the stage from nothing (no old weapons on the floor, spacing re-seeded).
function pitsStageReset(){PS.run=null;}
function psSetSpacing(snap){
  if(PS_MOTION&&PS.fig.a.look&&PS.fig.b.look){
    // a change of range is footwork: the fighters step to their new places (no sliding)
    // (a new bout: the movement is chosen before the spacing, so the cinematic stage's own spacing is used from the start)
    if(!PS.M.a&&!PS.M.b)PS.cine=PS_CINE;
    const key=psRangeKey(),L=PL(),gap=L.gap(PS.fig.a.look.wk,PS.fig.b.look.wk,PS_CINE&&key==='long'?'keep':key),moved=gap!==PS.gap;PS.gap=gap;
    psMotionFigs();
    // (a new stance with no step to take: the fighter settles into it where it stands)
    const restance=psRangeStances();
    if(!moved&&!snap&&L.restance)for(const id of restance){const f=PS.fig[id];
      if(!f.mDown&&!f.mEnd&&PS.clock>=PS.busyUntil)PS.busyUntil=Math.max(PS.busyUntil,L.restance(PS.M[id],PS.clock));}
    // (both take their step together: the first one's step does not make the other wait for a lull)
    const free=PS.clock>=PS.busyUntil;
    for(const id of ['a','b']){const f=PS.fig[id],m=PS.M[id];
      if(moved&&snap)psPlaceM(id);
      // (not while a weapon held in a wound joins the two: they do not step apart round it, owner 2026-11-16)
      else if(moved&&!f.mDown&&!f.mEnd&&!psTiedByLodge()){if(free){f.relocate=false;PS.busyUntil=Math.max(PS.busyUntil,L.recover(m,PS.clock,gap,psHurt(f)));}else f.relocate='range';}
      f.tx=m.hx+m.face*(L.station(m,gap)-m.guard.ffx+m.guard.px);}
    psDrawRange(key);return;
  }
  const key=psRangeKey(),d=PS_SPACING[key],tx={a:600-d/2,b:600+d/2};
  for(const id of ['a','b']){const f=PS.fig[id];
    if(f.tx!==tx[id]||snap){f.tx=tx[id];
      if(snap||psReduced()){f.hx=tx[id];f.slide=null;}
      else{f.slide={a:f.hx,b:tx[id],t0:performance.now(),d:460/psSpeed()};
        // a step-in: alternate the legs while sliding, with dust at the push-off (prototype step1/step2)
        if(!f.exPose&&!f.dropping){psDust(f);psPlay(f,[PS_POSE.step1,150],[PS_POSE.step2,150],[PS_POSE.idle,160]);}}}}
  psDrawRange(key);
}
// Called at the end of every render(): sync state, then play the current beat.
function pitsStageSync(){
  const wrap=typeof document!=='undefined'&&document.getElementById&&document.getElementById('pitsStage');
  const fighting=typeof S!=='undefined'&&S&&S.fighters&&['fight','between','over'].includes(S.phase);
  if(!fighting){if(wrap&&!wrap.hidden){psSettle();PS.run=null;PS.seeded=false;}if(wrap)wrap.hidden=true;return;}
  if(typeof document==='undefined'||!psMount())return;
  const box=document.getElementById('pitsStage');box.hidden=false;
  // Frame the figures tighter on a phone.
  if(!PS_CINE)box.querySelector('svg').setAttribute('viewBox',window.innerWidth<=900?'250 0 700 520':'0 0 1200 520');
  const view=pitsPresenting()&&V.shown&&V.shown.a?V.shown:S.fighters;
  const names={a:S.fighters.a.name,b:S.fighters.b.name};
  // A new bout or a new opponent: forget the old one completely.
  const fresh=PS.run!==S||PS.fighters.b!==S.fighters.b;
  if(fresh){psSettle();for(const k of Object.keys(PS.lodge)){PS.lodge[k].remove();delete PS.lodge[k];}
    for(const id of ['a','b']){const f=PS.fig[id];if(f.dropEl){f.dropEl.remove();f.dropEl=null;}if(f.shieldDropEl){f.shieldDropEl.remove();f.shieldDropEl=null;}f.shieldDropped=false;f.look=null;}
    PS.run=S;PS.seeded=false;PS.lastId=0;PS.blowDrawn=0;PS.fighters={a:S.fighters.a,b:S.fighters.b};if(!psReplaying())PS.cineTape=null;
    PS.M={};PS.gap=0;PS.go=0;PS.intents={};PS.reachTags=null;for(const id of ['a','b']){const f=PS.fig[id];f.mEnd=null;f.heldPose=null;f.flag=false;f.finishDrop=false;f.mDown=false;f.downAt=0;f.spent=false;f.relocate=false;f.tripAhead=false;f.forceLimp=null;f.dropAhead=false;f.standX=null;}}
  for(const id of ['a','b']){
    const f=PS.fig[id];f.look=pitsStageLook(view[id]);
    // (the movement stage draws its figures at scale 1: a SIZ scale set here would put every marker placed before the next
    // frame off the drawn body, report review FR-05, 2026-11-14)
    f.scale=PS_MOTION&&PS.M[id]?1:f.look.scale;
    // a weapon the blow has already knocked from the hand (drawn at the contact, before the engine's own entry for it
    // is shown) stays out of the hand until the shown state has caught up: it does not jump back and drop again
    // (a finish to the arm dropped the weapon; the engine does not mark it, the picture keeps it on the floor)
    if(f.finishDrop)f.look.armed=false;
    if(f.shieldDropped)f.look.shield=false;   // (a surrender put the shield down, psSurrenderDrop)
    // (nor once the bout is over: a blow that disarms and ends the fight is resolved before the engine marks the weapon
    // dropped, and the weapon came back to the hand at the end, owner 2026-11-16, the Disarm finish)
    if(f.dropAhead){if(!f.look.armed)f.dropAhead=false;else if(V.busy||V.hold||S.phase!=='fight')f.look.armed=false;else f.dropAhead=false;}
    if(f.look.armed&&f.dropEl){f.dropEl.remove();f.dropEl=null;}
    // A weapon already on the floor (for example after Show results) stays there.
    // (not a weapon left in the other fighter's wound: Impale, "leave it in" marks the wielder disarmed, but the weapon
    // is drawn where it is lodged, not thrown to the floor as well)
    const lodgedIn=(view[id==='a'?'b':'a'].impaledWounds||[]).some(w=>w&&w.attacker===id);
    // (a weapon in the other's wound is not also in the hand: once the bout is over the winner of a finishing Impale has
    // let go, and the held weapon is drawn in the wound only, owner 2026-11-16)
    if(lodgedIn&&PS.cine&&f.mEnd)f.look.armed=false;
    // A Disarm the engine has resolved while its exchange still waits on a person (the throw distance, the hit location,
    // the damage): the engine marks the weapon lost before those rolls, but the blow that knocks it away has not been
    // drawn yet. The weapon stays in the hand until it is (Work's check B4, 2026-11-14). Not on a fresh bout.
    const waitingNow=!V.busy&&S.phase==='fight'&&!!(S.pending||(typeof R!=='undefined'&&R));
    const heldDisarm=!!(V.hold&&V.hold.events.some(e=>!e.roll&&e.title==='Disarm Opponent'&&e.meta&&e.meta.target===id));
    // A Disarm still to be drawn in this playback: the engine logs a defender's Disarm before the blow it answered and
    // the stage draws the blow first, so the blow's shown state already says disarmed. The weapon stays in the hand
    // until the Disarm's own wrench throws it; it used to fly at the parry and again at the wrench (owner, 2026-11-16).
    // (on the cinematic stage the Disarm's entry stays before the blow that carries it, pitsStageOrder: a Disarm earlier
    // in the exchange being played is still to be drawn too, until that blow throws the weapon)
    const isDisarm=e=>e&&!e.roll&&e.title==='Disarm Opponent'&&e.meta&&e.meta.target===id;
    let carried=false;
    if(PS_CINE&&V.busy&&Array.isArray(V.events))for(let i=Math.min(V.step||0,V.events.length-1);i>=0;i--){const e=V.events[i];
      if(isDisarm(e)){carried=true;break;}if(e&&!e.roll&&!e.checkpoint&&/ (attacks|strikes with the shield)$|^Withdraw Impale$/.test(e.title||''))break;}
    const comingDisarm=!!(V.busy&&Array.isArray(V.events)&&(carried||V.events.slice(V.step||0).some(isDisarm)));
    if(!f.look.armed&&!f.dropEl&&view[id].disarmed&&!lodgedIn&&!fresh&&f.armedSeen&&(heldDisarm||waitingNow||comingDisarm))f.look.armed=true;
    // (nor while a blow is about to throw it itself: dropAhead is set just before the blow's Disarm contact, whose shown
    // state already says disarmed; the weapon flew twice, once here and once from the blow)
    else if(!f.look.armed&&!f.dropEl&&view[id].disarmed&&!lodgedIn&&!f.dropAhead)psFlyWeapon(f,view[id].droppedMetres||2);
    f.armedSeen=f.look.armed;
    f.end=null;
  }
  // Press Advantage: the effect is active while the engine says the opponent still cannot attack (pressedTurns).
  // (not before the blow that wins it has been drawn: the press is chosen before the location and damage dice, and the
  // engine's state has it from then, so the pair took the press stance before the blow landed: report 20261120-215045)
  {const pr=['a','b'].filter(i=>view[i]&&(view[i].pressedTurns||0)>0),active=S.phase==='fight'&&pr.length===1&&!psPressWaits(names)?pr[0]:null;
   for(const id of ['a','b']){const f=PS.fig[id];f.pressRole=active?(id===active?'cover':'press'):null;
     // released: the pair stays where the press left it, and the next movement starts from there, as in the replay
     // (it used to walk both back to a neutral guard at the next lull: report review FR-06)
     f.pressWas=f.pressRole;}}
  PS.fighters.lodged={a:pitsStageLodged(view,'a'),b:pitsStageLodged(view,'b')};
  // an Impale drawn at its contact stays drawn while the shown state catches up; then the engine's state is the picture
  for(const id of ['a','b']){const la=PS.lodgeAhead[id];if(!la)continue;
    // (kept until playback has stopped and the engine's live state holds the wound, or the fight is over. A shown state
    // can go back in time: in a tied Initiative concurrent turn the victim is shown as before the blow, and the weapon
    // vanished from the wound for that turn; tests/visual/pits-smoke.cjs, 2026-11-19)
    const caught=pitsStageLodged(S.fighters,id).some(w=>w.holder===la.holder);
    if(fresh||(!V.busy&&!V.hold&&(caught||S.phase!=='fight'))){delete PS.lodgeAhead[id];continue;}
    PS.fighters.lodged[id]=psMergeLodge(PS.fighters.lodged[id],la);
    const hf=PS.fig[la.holder];if(hf&&hf.look&&!la.held)hf.look.armed=false;}
  PS.fighters.tether={a:pitsStageEntangle(view,'a'),b:pitsStageEntangle(view,'b')};
  const over=(S.phase==='over'||S.phase==='between')&&S.winnerId&&!V.busy;
  if(over){PS.fig[S.winnerId].end='win';PS.fig[S.winnerId==='a'?'b':'a'].end='ko';}
  const firstTime=!PS.seeded;PS.seeded=true;psSetSpacing(firstTime);
  // The playback ended. Cut short (Show results, Stop replay): snap to the real state. Played to its end: do not snap or
  // reset anything; the figures stay in the pose the motion left them in and relax only after a real lull.
  // While an exchange waits on a person (a reaction, a Special Effect, a roll) the windup and guard are held.
  const inExchange=S.phase==='fight'&&!!(S.pending||(typeof R!=='undefined'&&R));
  const waiting=!V.busy&&psExchangeHeld()&&inExchange;
  if(!V.busy&&!waiting)psReleaseExchange();
  if(PS.wasBusy&&!V.busy){
    if(V.skipped){psSettle(waiting);V.skipped=false;}
  }
  PS.wasBusy=!!V.busy;
  psHoldLodged();
  if(V.busy){
    const e=V.events[V.step];
    if(e&&!e.roll&&!e.checkpoint&&e.id!==PS.lastId){
      PS.lastId=e.id;
      const b=pitsStageBeat(V.events,V.step,names);
      PS.cueFor=e.id;
      // part of the blow's own motion: nothing to start, and nothing to cancel. (The else used to belong to the trip test
      // only, so a consumed Disarm, Press or Arise started its own movement as well: the weapon flew at the blow and
      // again in a second bind, owner 2026-11-16.)
      if(b.consumed){PS.cuePromise=null;
        // (a trip that worked: the blow still to come draws the fall, so the lull must not lay the figure down first,
        // while the location and damage dice play)
        if(b.cue&&b.cue.type==='trip'&&b.cue.fell&&PS.fig[b.cue.target])PS.fig[b.cue.target].tripAhead=true;}
      else{PS.epoch++;PS.cuePromise=b.cue?psRunCue(b.cue):null;}
    }
  }else{
    // entries held back for an unfinished exchange have not been presented yet: they must still start their cue when their turn comes
    PS.epoch++;PS.lastId=Math.max(PS.lastId,...(S.logs||[]).slice(0,V.hold?V.hold.visible:undefined).map(l=>Number(l.id)||0));
  }
  // The spring stage: a roll that is about to be made (a person's, waiting for the click) or is being shown (the
  // dice of an automatic action) declares its action first.
  if(PS.springOn&&S.phase==='fight'&&!psReplaying()){
    if(V.busy){const e=V.events[V.step];
      if(e&&e.roll){let sh=false;for(let i=V.step+1;i<V.events.length;i++){const n=V.events[i];if(n.roll||n.checkpoint)continue;
          const c=pitsStageCue(n,names);sh=!!(c&&c.type==='parry'&&c.shield);break;}
        psIntentForRoll(e.roll,sh);}}
    else if(typeof R!=='undefined'&&R)psIntentForRoll(R,!!(S.pending&&S.pending.kind==='reaction'&&S.pending.parryTool==='shield'));
  }
  // Decisions pause the scene as one; it stays exactly as it is until the person has answered.
  psSetPaused(!V.busy&&(inExchange||!!V.hold));
}
// The stage reports when the motion of a beat is done, so playback can be paced by the animation itself.
const pitsStageMounted=()=>!!PS.ready&&!!document.getElementById('pitsStage')&&!document.getElementById('pitsStage').hidden;
// What the picture shows, for the HUD. On the spring stage the engine's state can be ahead of the figures: an evader
// is prone from its roll, but is drawn going down only when the exchange is resolved and the blow plays. The HUD's
// Prone chip follows the figure, so a held scene and its plates agree. null: no opinion (the other stages, no bout).
function pitsStageShownProne(id){
  if(!PS.springOn||!PS.M[id]||!PS.fig[id])return null;
  const f=PS.fig[id];return !!f.mDown&&PS.clock>=(f.downAt||0);
}
function psHudConditions(){if(typeof pitsArenaConditions==='function')try{pitsArenaConditions();}catch(e){}}
function pitsStageCueDone(id){return PS.cueFor===id&&PS.cuePromise?PS.cuePromise:null;}
// The replay asks how long to stay on a beat (see playBeat in the arena).
function pitsStageBeatDelay(entry,fallback){
  try{return pitsStageHold(entry,{a:S.fighters.a.name,b:S.fighters.b.name},fallback);}catch(e){return fallback;}
}
// Replay filter: only entries that have something to show, and not the reticle beat (the strike already shows where it lands).
function pitsStageReplayable(entry,names){
  try{const c=pitsStageCue(entry,names);return !!c&&c.type!=='locate';}catch(e){return false;}
}
