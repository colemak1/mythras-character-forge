// The Pits, rebuilt: who you can borrow, who you meet, and the one rule each rank teaches.
// Every number is an ordinary Mythras characteristic, skill or Armour Point; the engine derives the rest (Core pp.8-10).
// Fighters are named for what they carry. There is no invented cast (owner, 2026-12-25).
(function(root){
'use strict';
const HOUSE=[
  {id:'soldier',name:'Soldier',line:'Good at everything, and forgiving.',skill:68,evade:50,brawn:58,endurance:62,willpower:55,str:14,con:13,siz:13,dex:13,int:13,
    weapon:'sword',shield:'heater',side:'dagger',luck:3,armour:{Head:2,Chest:3,Abdomen:2,'Right Arm':1,'Left Arm':1,'Right Leg':1,'Left Leg':1}},
  {id:'spear',name:'Spear fighter',line:'Long reach. In trouble when somebody gets inside it.',skill:70,evade:54,brawn:52,endurance:58,willpower:58,str:13,con:12,siz:12,dex:15,int:14,
    weapon:'longspear',shield:null,side:'shortsword',luck:3,armour:{Head:2,Chest:2,Abdomen:2,'Right Arm':1,'Left Arm':1,'Right Leg':1,'Left Leg':1}},
  {id:'scout',name:'Scout',line:'Quick and hard to hit, but light and easily hurt.',skill:72,evade:66,brawn:44,endurance:50,willpower:60,acrobatics:60,str:10,con:11,siz:9,dex:18,int:18,
    weapon:'shortsword',shield:'buckler',side:'dagger',luck:3,armour:{Chest:1,Abdomen:1}},
  {id:'axe',name:'Axe fighter',line:'Only two actions a round, and the heaviest hits.',skill:66,evade:38,brawn:76,endurance:74,willpower:52,str:18,con:16,siz:18,dex:9,int:11,
    weapon:'great-axe',shield:null,side:'hatchet',luck:3,armour:{Head:3,Chest:4,Abdomen:4,'Right Arm':2,'Left Arm':2,'Right Leg':2,'Left Leg':2}},
  {id:'twin',name:'Two-weapon fighter',line:'A blade in each hand. Hit with one and the other can follow.',skill:72,evade:60,brawn:46,endurance:52,willpower:58,str:11,con:12,siz:11,dex:18,int:15,
    weapon:'rapier',shield:null,off:'main-gauche',side:null,luck:3,traits:['Do or Die','Cross Parry'],armour:{Head:1,Chest:2,Abdomen:1,'Right Arm':1,'Left Arm':1}}
];
// Armour Penalty (Core p.58): the ENC of all the armour worn, divided by 5 and rounded up. ENC by Armour Points, from
// the armour table: hides, padded, laminated, scaled, half plate, mail, plated mail, articulated plate.
const ARMOUR_ENC=[0,2,1,2,3,4,5,6,7];
const armourPenalty=armour=>Math.ceil(Object.values(armour||{}).reduce((n,ap)=>n+ARMOUR_ENC[ap],0)/5);
const all=n=>({Head:n,Chest:n,Abdomen:n,'Right Arm':n,'Left Arm':n,'Right Leg':n,'Left Leg':n});
// teach: the one idea of that rank, and lesson: why.
// sky: which hour the pit is painted in (stage.js).
const LADDER=[
  {id:'novice',name:'Novice',sky:'dawn',weapon:'club',skill:34,evade:28,brawn:50,endurance:42,willpower:30,str:13,con:11,siz:13,dex:9,int:8,tactic:'wild',
    teach:'Roll low, but not too low',lesson:'Everything is a d100 under your skill. Rolling a tenth of your skill or less is a critical. When you attack and they parry, only the level counts: a critical beats a success, and two successes cancel out. When somebody evades or resists and you both succeed, the higher roll wins, so there you want close without going over.'},
  {id:'guard',name:'Guard',sky:'dawn',weapon:'shortsword',skill:52,evade:44,brawn:46,endurance:46,willpower:44,str:11,con:11,siz:11,dex:12,int:10,tactic:'careful',armour:{Chest:1},
    teach:'Actions are everything',lesson:'Attacking costs an Action Point. So does parrying. This one has two a round. Once they are spent, nothing stops your next attack.'},
  {id:'staff',name:'Staff fighter',sky:'noon',weapon:'quarterstaff',skill:58,evade:56,brawn:52,endurance:54,willpower:62,str:12,con:12,siz:12,dex:14,int:14,tactic:'wrestler',
    teach:'Better success wins a Special Effect',lesson:'Beat the other roll by a level and you pick a Special Effect, even when you were the one defending. Parry a miss too: your success against their failure still wins an effect.'},
  {id:'hammer',name:'Hammer fighter',sky:'noon',weapon:'great-hammer',skill:54,evade:30,brawn:78,endurance:66,willpower:46,str:18,con:15,siz:17,dex:9,int:9,tactic:'breaker',armour:{Chest:2,Abdomen:2},
    teach:'Size decides what a parry stops',lesson:'A parry blocks everything only if your weapon is as big as theirs. One Size smaller stops half. Two smaller stops nothing. A great hammer is Huge, so evade it. Evading leaves you on the ground.'},
  {id:'plate',name:'Armoured fighter',sky:'noon',weapon:'mace',shield:null,skill:58,evade:26,brawn:62,endurance:60,willpower:50,str:14,con:14,siz:14,dex:10,int:11,tactic:'steady',armour:{Head:0,Chest:6,Abdomen:6,'Right Arm':5,'Left Arm':5,'Right Leg':5,'Left Leg':5},
    teach:'Armour has holes in it',lesson:'Armour takes its points off every hit, by location. Six points of plate eats most swords whole. Choose Location puts the blow where the armour is not. This one has no helmet.'},
  {id:'sentry',name:'Sentry',sky:'dusk',weapon:'longspear',side:'dagger',skill:64,evade:48,brawn:52,endurance:54,willpower:52,str:12,con:12,siz:13,dex:13,int:12,tactic:'spear',armour:{Chest:2,Abdomen:2},
    teach:'Reach is a wall. Get past it.',lesson:'When one weapon is much longer, the short one can only hit the shaft. Spend an action to get inside, and it flips: now the long weapon cannot parry and only does 1d3+1.'},
  {id:'shield',name:'Shield fighter',sky:'dusk',weapon:'spear',shield:'hoplite',side:'shortsword',skill:62,evade:36,brawn:64,endurance:62,willpower:58,str:14,con:14,siz:14,dex:11,int:11,tactic:'careful',armour:all(2),
    teach:'A shield works even when nobody is using it',lesson:'A raised shield passively covers a few locations, all the time, for free, until it is used to parry. The places it covers must be next to each other. Make them parry with it, hit what it does not cover, or take the shield out of the fight.'},
  {id:'scimitar',name:'Scimitar fighter',sky:'dusk',weapon:'scimitar',side:'dagger',skill:74,evade:62,brawn:50,endurance:58,willpower:64,str:13,con:12,siz:12,dex:16,int:15,tactic:'butcher',armour:{Chest:2,Abdomen:2,'Right Arm':1,'Left Arm':1},
    teach:'Bleeding is a clock',lesson:'A Bleed costs you a level of Fatigue every round. First your skills get harder, then your actions go, then you do. Finish fast, or never get cut.'},
  {id:'chain',name:'Chain fighter',sky:'night',weapon:'ball-chain',side:'knife',skill:70,evade:52,brawn:74,endurance:64,willpower:56,str:16,con:14,siz:15,dex:13,int:12,tactic:'wrestler',armour:{Head:2,Chest:3,Abdomen:3,'Right Arm':1,'Left Arm':1},
    teach:'Being stuck is worse than being hurt',lesson:'Entangled, pinned, prone: every one of these is a problem you can spend an action to fix. Fix it. And you have Luck Points: reroll, find one more action, or turn a Major Wound into a Serious one.'},
  {id:'master',name:'Longsword master',sky:'finale',weapon:'longsword',shield:'viking',side:'shortsword',skill:88,evade:70,brawn:66,endurance:72,willpower:80,str:15,con:15,siz:13,dex:16,int:15,tactic:'master',armour:{Head:4,Chest:4,Abdomen:4,'Right Arm':3,'Left Arm':3,'Right Leg':3,'Left Leg':3},
    teach:'Everything at once',lesson:'Skilled, armoured, and uses every rule you have met so far. The pits would rather keep you, so this is the best fighter they could find.'}
];

// a High Warden has to take on anyone, and this one is from near the bottom
const LOW={id:'twin',name:'Two-weapon fighter',sky:'dusk',weapon:'shortsword',off:'dagger',skill:60,evade:56,brawn:46,endurance:50,willpower:60,str:11,con:12,siz:11,dex:16,int:13,tactic:'dancer',traits:['Do or Die'],armour:{Chest:1,Abdomen:1},
  teach:'A lower rank can still kill you',lesson:'Every roll is a d100, whoever is rolling it. Two weapons mean a second swing can follow the first at once, for another action. Keep an action back for it.'};
const FOES=Object.fromEntries([...LADDER,LOW].map(f=>[f.id,f]));

/* ---------- the celebration: weak to begin with, better each time, for ever ---------- */
const TWISTS=[
  {id:'giant',say:'Huge',apply:s=>{s.siz+=6;s.str+=4;s.dex-=2;s.evade-=10;}},
  {id:'quick',say:'Quick',apply:s=>{s.dex+=4;s.int+=3;s.evade+=14;s.siz-=2;}},
  {id:'plated',say:'In plate',apply:s=>{s.armour=all(5);s.armour[['Head','Right Leg','Left Leg'][s.skill%3]]=0;s.evade-=8;}},
  {id:'hardy',say:'Will not drop',apply:s=>{s.con+=5;s.endurance+=22;s.brawn+=10;}},
  {id:'gifted',say:'Gifted',apply:s=>{s.skill+=12;}},
  {id:'reckless',say:'Reckless',apply:s=>{s.skill+=6;s.tactic='wild';s.str+=2;}}
];
const KITS=[
  {name:'Sword fighter',weapon:'sword',shield:'heater',tactic:'steady'},{name:'Spear fighter',weapon:'spear',shield:'target',tactic:'careful'},{name:'Battleaxe fighter',weapon:'battleaxe-2h',tactic:'butcher'},
  {name:'Mace fighter',weapon:'mace',shield:'buckler',tactic:'breaker'},{name:'Longspear fighter',weapon:'longspear',side:'dagger',tactic:'spear'},{name:'Knife fighter',weapon:'dagger',tactic:'dancer'},
  {name:'Greatsword fighter',weapon:'greatsword',tactic:'wild'},{name:'Staff fighter',weapon:'quarterstaff',tactic:'wrestler'},{name:'Rapier fighter',weapon:'rapier',shield:'buckler',tactic:'dancer'},
  {name:'Halberd fighter',weapon:'halberd-poleaxe',side:'shortsword',tactic:'spear'},{name:'Falchion fighter',weapon:'falchion',shield:'viking',tactic:'butcher'},{name:'Flail fighter',weapon:'military-flail',tactic:'breaker'},
  {name:'Chain fighter',weapon:'ball-chain',side:'knife',tactic:'wrestler'},{name:'Trident fighter',weapon:'trident',tactic:'spear'},{name:'Club fighter',weapon:'great-club',tactic:'breaker'}
];
const SKIES=['dusk','night','night','dawn','noon'];
function stranger(n,rnd){
  const pick=l=>l[Math.floor(rnd()*l.length)],roll=()=>1+Math.floor(rnd()*6),k=pick(KITS),up=Math.min(n-1,14),past=Math.max(0,n-15);
  const s={skill:42+up*4+past*2+roll(),evade:34+up*2+roll()*2,brawn:44+up*2+roll()*2,endurance:44+up*2+roll()*2,willpower:42+up*2+roll()*2,
    str:9+roll(),con:9+roll(),siz:9+roll(),dex:8+roll(),int:8+roll(),...k,armour:all(Math.min(4,Math.floor(up/3)))};
  s.twist=null;
  if(n%3===0||n>7&&rnd()<.5){const t=pick(TWISTS);t.apply(s);s.twist=t.say;s.twistId=t.id;}
  if(past>2){const t=pick(TWISTS.filter(x=>x.id!==s.twistId));t.apply(s);s.twist=s.twist?s.twist+', '+t.say.toLowerCase():t.say;}
  if(up>=4)s.dex+=2;if(up>=8)s.int+=3;
  s.str=Math.min(24,s.str);s.siz=Math.min(26,s.siz);s.dex=Math.max(6,s.dex);
  s.initPenalty=armourPenalty(s.armour);
  s.sky=SKIES[n%SKIES.length];
  return s;
}

/* ---------- the list of effects: every melee Special Effect, in plain words ---------- */
// [id, what it does, when to want it, page]
const BOOK=[
  ['choose','You pick where the hit lands instead of rolling.','They have a bare head, or a leg already hanging off.','p.96'],
  ['trip','They resist with Brawn, Evade or Acrobatics or go down. On the ground their fighting skill is halved.','Nearly always. A fighter on the ground is half a fighter.','p.101'],
  ['disarm','They resist with their Combat Style or lose the weapon.','Their weapon is the scary part, or yours is bigger.','p.97'],
  ['bleed','If the cut goes in and they fail Endurance, they lose a level of Fatigue every round.','You can afford to wait.','p.96'],
  ['impale','Roll damage twice, keep the better. The weapon stays in them.','You want the big number now.','p.97'],
  ['stun','A wounded location that fails Endurance stops working for as many turns as the damage.','Heads and weapon arms.','p.99'],
  ['bash','Knocks them back, by the damage before armour.','You need room, or there is a wall behind them.','p.96'],
  ['sunder','What gets past the parry breaks up their armour. When the armour is gone, the rest hurts them.','You will be here a while and they are wearing plate.','pp.99, 101'],
  ['press','They cannot attack on their next turn.','They have more actions than you.','p.98'],
  ['overextend','You defended so well they stumble: no attack on their next turn.','To buy a turn from a hard hitter.','p.98'],
  ['maximize','One damage die counts as its highest face. Critical attacks only, and it stacks.','Big single dice.','p.98'],
  ['bypassArmour','Their armour does nothing against this hit. Critical attacks only.','Plate.','p.96'],
  ['circumventParry','Their successful parry does nothing. Critical attacks only.','They parried with something huge.','p.97'],
  ['enhance','Your parry stops everything, whatever the Size. Critical parries only.','A hammer is coming at your dagger.','p.97'],
  ['blind','They resist with Evade or a shield, or fight blinded for 1d3 turns. Critical parries only.','Any time you can get it.','p.96'],
  ['close','Slip inside a longer weapon, free.','They have a spear and you do not.','p.97'],
  ['open','Get back out to your weapon’s own distance, free.','You have the spear.','p.98'],
  ['withdraw','Step out of the fight, free.','You need a moment to stand, draw or pull something out.','p.101'],
  ['arise','Get up, free, no contest.','You are on the ground. Take it.','p.96'],
  ['pinWeapon','Their weapon or shield is stuck until they spend an action and win at Brawn. Criticals only, or an entrapping weapon.','It costs them actions, and actions are everything.','p.98'],
  ['damageWeapon','Your damage goes into their weapon. At zero it breaks.','Spear shafts and axe hafts.','p.97'],
  ['compel','They resist with Willpower or surrender. No blood. Only when they are already beaten.','They are disarmed, crippled or stuck on the ground.','p.97'],
  ['remise','A second attack on their next turn, before they act. It costs 1 Action Point. Small weapons only.','You have a dagger. This is why.','p.99'],
  ['entangle','Wraps an arm (they cannot use it), a leg (they cannot move) or the body (every roll is harder).','Chains, nets and whips.','p.97'],
  ['slip','Escape a pin or a tangle. Critical defence only.','You are stuck.','p.99'],
  ['prepareCounter','Name an effect. If they pick it, yours happens instead.','You know what they are going to do.','p.98'],
  ['accidental','They fumbled: they hit themselves. Their own armour still counts.','Always.','p.96'],
  ['forceFailure','They fumbled: the next resistance roll fails on its own.','With Trip, Disarm or Compel Surrender behind it.','p.97'],
  ['standFast','You will not be knocked back by this.','Hammers and shields.','p.99'],
  ['scar','A mark they carry for life. Nothing else.','Style.','p.99']
];
for(const s of [...HOUSE,...LADDER,LOW])s.initPenalty=armourPenalty(s.armour);
const api={armourPenalty,HOUSE,LADDER,FOES,stranger,BOOK,KITS,all};
root.PitFoes=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
