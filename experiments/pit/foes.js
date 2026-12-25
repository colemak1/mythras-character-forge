// The Pits, rebuilt: who you can be, who you meet, and what each of them teaches.
// Every number is an ordinary Mythras characteristic, skill or Armour Point; the engine derives the rest (Core pp.8-10).
// Prizes between bouts belong to the Pits, not to Mythras, and the screen says so.
(function(root){
'use strict';
const HOUSE=[
  {id:'rook',name:'Rook',line:'Sword and shield. Forgiving, and good at everything.',skill:68,evade:50,brawn:58,endurance:62,willpower:55,str:14,con:13,siz:13,dex:13,int:13,
    weapon:'sword',shield:'heater',side:'dagger',luck:3,armour:{Head:2,Chest:3,Abdomen:2,'Right Arm':1,'Left Arm':1,'Right Leg':1,'Left Leg':1}},
  {id:'sable',name:'Sable',line:'Longspear. Keeps people at arm’s length, and hates it when they get inside.',skill:70,evade:54,brawn:52,endurance:58,willpower:58,str:13,con:12,siz:12,dex:15,int:14,
    weapon:'longspear',shield:null,side:'shortsword',luck:3,armour:{Head:2,Chest:2,Abdomen:2,'Right Arm':1,'Left Arm':1,'Right Leg':1,'Left Leg':1}},
  {id:'wasp',name:'Wasp',line:'Shortsword and buckler. Four actions a round, and no meat on her at all.',skill:72,evade:66,brawn:44,endurance:50,willpower:60,acrobatics:60,str:10,con:11,siz:9,dex:19,int:18,
    weapon:'shortsword',shield:'buckler',side:'dagger',luck:3,armour:{Chest:1,Abdomen:1}},
  {id:'odo',name:'Odo',line:'Great axe. Two actions a round. He only needs one of them.',skill:66,evade:38,brawn:76,endurance:74,willpower:52,str:18,con:16,siz:18,dex:9,int:11,
    weapon:'great-axe',shield:null,side:'hatchet',luck:3,armour:{Head:3,Chest:4,Abdomen:4,'Right Arm':2,'Left Arm':2,'Right Leg':2,'Left Leg':2}}
];
const all=n=>({Head:n,Chest:n,Abdomen:n,'Right Arm':n,'Left Arm':n,'Right Leg':n,'Left Leg':n});
// teach: the one idea. trick: the dare, worth coin. watch(log) reads the finished bout.
// sky: which hour the pit is painted in (stage.js).
const LADDER=[
  {id:'grub',name:'Grub',title:'the Ditch-Digger',sky:'dawn',weapon:'club',skill:34,evade:28,brawn:50,endurance:42,willpower:30,str:13,con:11,siz:13,dex:9,int:8,tactic:'wild',
    say:'“They told me to hit you till you stop.”',
    teach:'Roll low, but not too low',lesson:'Everything is a d100 under your skill. Rolling a tenth of your skill or less is a critical. If you both succeed, the higher roll is the better one: like blackjack, you want close without going over.',
    trick:'Land a critical',watch:x=>x.crits>0},
  {id:'pell',name:'Pell',title:'Two-Breaths',sky:'dawn',weapon:'shortsword',skill:52,evade:44,brawn:46,endurance:46,willpower:44,str:11,con:11,siz:11,dex:12,int:10,tactic:'careful',armour:{Chest:1},
    say:'“I can stop two of anything.”',
    teach:'Actions are everything',lesson:'Attacking costs an Action Point. So does parrying. Pell has two a round: once they are spent, he cannot stop the next one.',
    trick:'Hit him when he has no actions left',watch:x=>x.hitAtZero>0},
  {id:'quill',name:'Mother Quill',title:'of the Long Stick',sky:'noon',weapon:'quarterstaff',skill:58,evade:56,brawn:52,endurance:54,willpower:62,str:12,con:12,siz:12,dex:14,int:14,tactic:'wrestler',
    say:'“Down you go, love. Everyone does, once.”',
    teach:'Better success wins a Special Effect',lesson:'Beat the other roll by a level and you pick a Special Effect, even when you were the one defending. Parry her misses: a success against a failure is a free trick.',
    trick:'Win an effect while defending',watch:x=>x.defEffects>0},
  {id:'gorran',name:'Gorran',title:'Who Breaks Doors',sky:'noon',weapon:'great-hammer',skill:54,evade:30,brawn:78,endurance:66,willpower:46,str:18,con:15,siz:17,dex:9,int:9,tactic:'breaker',armour:{Chest:2,Abdomen:2},
    say:'“Block it. Go on.”',
    teach:'Size decides what a parry stops',lesson:'A parry blocks everything only if your weapon is as big as theirs. One Size smaller stops half. Two smaller stops nothing. His hammer is Huge, so get out of the way: but evading leaves you on the ground.',
    trick:'Evade one of his swings',watch:x=>x.evades>0},
  {id:'tallow',name:'Tallow',title:'the Tin Man',sky:'noon',weapon:'mace',shield:null,skill:58,evade:26,brawn:62,endurance:60,willpower:50,str:14,con:14,siz:14,dex:10,int:11,tactic:'steady',armour:{Head:0,Chest:6,Abdomen:6,'Right Arm':5,'Left Arm':5,'Right Leg':5,'Left Leg':5},initPenalty:4,
    say:'“Lost the helmet at cards.”',
    teach:'Armour has holes in it',lesson:'Armour takes its points off every hit, by location. Six points of plate eats most swords whole. Choose Location puts the blow where the armour is not. Look at his head.',
    trick:'Use Choose Location or Bypass Armour',watch:x=>x.used.has('choose')||x.used.has('bypassArmour')},
  {id:'needle',name:'Needle',title:'the Far Away',sky:'dusk',weapon:'longspear',side:'dagger',skill:64,evade:48,brawn:52,endurance:54,willpower:52,str:12,con:12,siz:13,dex:13,int:12,tactic:'spear',armour:{Chest:2,Abdomen:2},
    say:'“Come here and say that.”',
    teach:'Reach is a wall. Get past it.',lesson:'When one weapon is much longer, the short one can only hit the shaft. Spend an action to get inside, and it flips: now his spear cannot parry and only bludgeons for 1d3+1.',
    trick:'Win with him boxed in, or keep him out',watch:x=>x.wonRange},
  {id:'brask',name:'Brask',title:'the Shut Gate',sky:'dusk',weapon:'spear',shield:'hoplite',side:'shortsword',skill:62,evade:36,brawn:64,endurance:62,willpower:58,str:14,con:14,siz:14,dex:11,int:11,tactic:'careful',armour:all(2),
    say:'“…”',
    teach:'A shield works even when nobody is using it',lesson:'A raised shield passively covers a few locations, all the time, for free, until it is used to parry. Make him parry with it, hit what it does not cover, or take the shield out of the fight.',
    trick:'Pin, trip or disarm him',watch:x=>['pinWeapon','trip','disarm'].some(e=>x.used.has(e))},
  {id:'anise',name:'Red Anise',title:'Slow Knife',sky:'dusk',weapon:'scimitar',side:'dagger',skill:74,evade:62,brawn:50,endurance:58,willpower:64,str:13,con:12,siz:12,dex:16,int:15,tactic:'butcher',armour:{Chest:2,Abdomen:2,'Right Arm':1,'Left Arm':1},
    say:'“I only need to cut you once. Then I wait.”',
    teach:'Bleeding is a clock',lesson:'A Bleed costs you a level of Fatigue every round. First your skills get harder, then your actions go, then you do. Finish fast, or never get cut.',
    trick:'Win without bleeding',watch:x=>!x.bled},
  {id:'hook',name:'Hook',title:'and Chain',sky:'night',weapon:'ball-chain',side:'knife',skill:70,evade:52,brawn:74,endurance:64,willpower:56,str:16,con:14,siz:15,dex:13,int:12,tactic:'wrestler',armour:{Head:2,Chest:3,Abdomen:3,'Right Arm':1,'Left Arm':1},
    say:'“Hold still.”',
    teach:'Being stuck is worse than being hurt',lesson:'Entangled, pinned, prone: every one of these is a problem you can spend an action to fix. Fix it. And you have Luck Points: reroll, find one more action, or turn a Major Wound into a Serious one.',
    trick:'Win with a Luck Point to spare',watch:x=>x.luckLeft>0},
  {id:'vael',name:'Vael',title:'Queen of the Sand',sky:'night',weapon:'longsword',shield:'viking',side:'shortsword',skill:88,evade:70,brawn:66,endurance:72,willpower:80,str:15,con:15,siz:13,dex:16,int:15,tactic:'master',armour:{Head:4,Chest:4,Abdomen:4,'Right Arm':3,'Left Arm':3,'Right Leg':3,'Left Leg':3},initPenalty:3,
    say:'“You learned. Good. Show me.”',
    teach:'No lesson. Just her.',lesson:'She knows everything you know, and she is better at it. Spend everything.',
    trick:'Use four different effects',watch:x=>x.used.size>=4}
];

// the rank you hold after beating that many of them
const RANKS=['Nobody','Meat','Sandfoot','Regular','Bruiser','Known Name','Favourite','Blooded','Dreaded','Contender','Champion'];

/* ---------- after the crown: challengers, worse each time, for ever ---------- */
// what a challenger's dare can be (the ten ranked fighters bring their own)
const DARES=[['Land a critical',x=>x.crits>0],['Win an effect while defending',x=>x.defEffects>0],['Use three different effects',x=>x.used.size>=3],['Win without a Serious Wound',x=>!x.serious],
  ['Hit them when they have no actions left',x=>x.hitAtZero>0],['Win without spending Luck',x=>!x.luckSpent],['Win within three rounds',x=>x.rounds<=3],['Trip or disarm them',x=>x.used.has('trip')||x.used.has('disarm')]];
const NAMES=['Ash','Bodkin','Crane','Dredge','Ember','Fenn','Gant','Harrow','Isk','Jorren','Kestrel','Lark','Mool','Nettle','Orrin','Pike','Quarrel','Rasp','Sedge','Thorn','Ulla','Vetch','Wren','Yarrow'];
const TWISTS=[
  {id:'giant',say:'Huge',apply:s=>{s.siz+=6;s.str+=4;s.dex-=2;s.evade-=10;}},
  {id:'quick',say:'Quick',apply:s=>{s.dex+=4;s.int+=3;s.evade+=14;s.siz-=2;}},
  {id:'plated',say:'In plate',apply:s=>{s.armour=all(5);s.armour[['Head','Right Leg','Left Leg'][s.skill%3]]=0;s.initPenalty=4;s.evade-=8;}},
  {id:'hardy',say:'Will not drop',apply:s=>{s.con+=5;s.endurance+=22;s.brawn+=10;}},
  {id:'gifted',say:'Gifted',apply:s=>{s.skill+=12;}},
  {id:'reckless',say:'Reckless',apply:s=>{s.skill+=6;s.tactic='wild';s.str+=2;}}
];
const KITS=[
  {weapon:'sword',shield:'heater',tactic:'steady'},{weapon:'spear',shield:'target',tactic:'careful'},{weapon:'battleaxe-2h',tactic:'butcher'},
  {weapon:'mace',shield:'buckler',tactic:'breaker'},{weapon:'longspear',side:'dagger',tactic:'spear'},{weapon:'dagger',tactic:'dancer'},
  {weapon:'greatsword',tactic:'wild'},{weapon:'quarterstaff',tactic:'wrestler'},{weapon:'rapier',shield:'buckler',tactic:'dancer'},
  {weapon:'halberd-poleaxe',side:'shortsword',tactic:'spear'},{weapon:'falchion',shield:'viking',tactic:'butcher'},{weapon:'military-flail',tactic:'breaker'},
  {weapon:'ball-chain',side:'knife',tactic:'wrestler'},{weapon:'trident',tactic:'spear'},{weapon:'great-club',tactic:'breaker'}
];
const SKIES=['dusk','night','night','dawn','noon'];
function stranger(n,rnd){
  const pick=l=>l[Math.floor(rnd()*l.length)],roll=()=>1+Math.floor(rnd()*6),k=pick(KITS),up=Math.min(n-1,14),past=Math.max(0,n-15);
  const s={name:pick(NAMES),skill:42+up*4+past*2+roll(),evade:34+up*2+roll()*2,brawn:44+up*2+roll()*2,endurance:44+up*2+roll()*2,willpower:42+up*2+roll()*2,
    str:9+roll(),con:9+roll(),siz:9+roll(),dex:8+roll(),int:8+roll(),...k,armour:all(Math.min(4,Math.floor(up/3)))};
  s.twist=null;
  if(n%3===0||n>7&&rnd()<.5){const t=pick(TWISTS);t.apply(s);s.twist=t.say;s.twistId=t.id;}
  if(past>2){const t=pick(TWISTS.filter(x=>x.id!==s.twistId));t.apply(s);s.twist=s.twist?s.twist+', '+t.say.toLowerCase():t.say;}
  if(up>=4)s.dex+=2;if(up>=8)s.int+=3;
  s.str=Math.min(24,s.str);s.siz=Math.min(26,s.siz);s.dex=Math.max(6,s.dex);
  s.title=s.twist?s.twist.toLowerCase():'the '+['Third','Quiet','Unpaid','Sleepless','Owed','Smiling','Second','Late'][Math.floor(rnd()*8)];
  s.sky=SKIES[n%SKIES.length];s.purse=10+n*5+(s.twist?10:0);const d=pick(DARES);s.trick=d[0];s.watch=d[1];
  return s;
}
// what is on the table after a win: three of these. can: is it any use to this fighter
const PRIZES=[
  {id:'surgeon',name:'The good surgeon',text:'Every wound closed, every limb working.',can:h=>hurt(h)>0,apply:h=>{h.nowHp=null;h.disabled=[];h.fatigue=0;}},
  {id:'stitch',name:'Needle and thread',text:'Every location gets back 3 Hit Points. Fatigue is slept off.',can:h=>hurt(h)>0||h.fatigue>0,apply:(h,max)=>{if(h.nowHp)for(const l in h.nowHp)h.nowHp[l]=Math.min(max[l],h.nowHp[l]+3);h.disabled=(h.disabled||[]).filter(l=>h.nowHp[l]<=0);h.fatigue=0;}},
  {id:'drill',name:'A night of drills',text:'+5% Combat Style, for good.',can:()=>true,apply:h=>{h.skill+=5;}},
  {id:'feet',name:'Quick feet',text:'+10% Evade, for good.',can:h=>h.evade<100,apply:h=>{h.evade+=10;}},
  {id:'iron',name:'Iron stomach',text:'+10% Endurance and Willpower. Wounds put you out less often.',can:h=>h.endurance<110,apply:h=>{h.endurance+=10;h.willpower+=10;}},
  {id:'helm',name:'A real helmet',text:'2 more Armour Points on the head.',can:h=>(h.armour.Head||0)<7,apply:h=>{h.armour.Head=(h.armour.Head||0)+2;}},
  {id:'mail',name:'Somebody else’s mail',text:'1 more Armour Point on the chest, abdomen and arms.',can:h=>(h.armour.Chest||0)<7,apply:h=>{for(const l of ['Chest','Abdomen','Right Arm','Left Arm'])h.armour[l]=(h.armour[l]||0)+1;}},
  {id:'greaves',name:'Greaves',text:'2 more Armour Points on both legs.',can:h=>(h.armour['Left Leg']||0)<6,apply:h=>{for(const l of ['Right Leg','Left Leg'])h.armour[l]=(h.armour[l]||0)+2;}},
  {id:'charm',name:'A lucky tooth',text:'One more Luck Point, now and after every fight.',can:h=>h.luckMax<5,apply:h=>{h.luckMax++;h.luck++;}},
  {id:'coin',name:'Take the coin',text:'40 coin, straight onto your score.',can:()=>true,apply:(h,max,run)=>{run.coin+=40;}},
  {id:'weapon',name:'Their weapon',text:'Leave yours. Take theirs.',can:(h,foe)=>foe&&foe.weapon!==h.weapon,apply:(h,max,run,foe)=>{h.weapon=foe.weapon;if(foe.shield)h.shield=foe.shield;}}
];
function hurt(h){return h.nowHp&&h.maxHp?Object.keys(h.nowHp).filter(l=>h.nowHp[l]<h.maxHp[l]).length:0;}

/* ---------- the trick book: every melee Special Effect, in plain words ---------- */
// [id, what it does, when to want it, page]
const BOOK=[
  ['choose','You pick where the hit lands instead of rolling.','They have a bare head, or a leg already hanging off.','p.96'],
  ['trip','They resist with Brawn, Evade or Acrobatics or go down. On the ground their fighting skill is halved.','Nearly always. A fighter on the ground is half a fighter.','pp.100-101'],
  ['disarm','They resist with their Combat Style or lose the weapon.','Their weapon is the scary part, or yours is bigger.','p.97'],
  ['bleed','If the cut goes in and they fail Endurance, they lose a level of Fatigue every round.','You can afford to wait.','p.96'],
  ['impale','Roll damage twice, keep the better. The weapon stays in them.','You want the big number now.','p.97'],
  ['stun','A wounded location that fails Endurance stops working for as many turns as the damage.','Heads and weapon arms.','p.99'],
  ['bash','Knocks them back, by the damage before armour.','You need room, or there is a wall behind them.','p.96'],
  ['sunder','What gets past the parry chews up armour instead of them.','You will be here a while and they are wearing plate.','p.99'],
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
  ['pinWeapon','Their weapon or shield is stuck until they spend an action and win at Brawn. Criticals only, or an entrapping weapon.','It costs them actions, and actions are everything.','pp.97-98'],
  ['damageWeapon','Your damage goes into their weapon. At zero it breaks.','Spear shafts and axe hafts.','p.97'],
  ['compel','They resist with Willpower or surrender. No blood. Only when they are already beaten.','They are disarmed, crippled or stuck on the ground.','p.97'],
  ['remise','A second attack on their next turn, before they act. Small weapons only.','You have a dagger. This is why.','p.99'],
  ['entangle','Wraps an arm (they cannot use it), a leg (they cannot move) or the body (every roll is harder).','Chains, nets and whips.','p.97'],
  ['slip','Escape a pin or a tangle. Critical defence only.','You are stuck.','pp.99-100'],
  ['prepareCounter','Name an effect. If they pick it, yours happens instead.','You know what they are going to do.','p.98'],
  ['accidental','They fumbled: they hit themselves, and armour does not help.','Always. It is hilarious.','p.96'],
  ['forceFailure','They fumbled: the next resistance roll fails on its own.','With Trip, Disarm or Compel Surrender behind it.','p.97'],
  ['standFast','You will not be knocked back by this.','Hammers and shields.','p.99'],
  ['scar','A mark they carry for life. Nothing else.','Style.','p.99']
];
LADDER.forEach((f,i)=>{f.purse=10+i*5;});
const api={HOUSE,LADDER,RANKS,stranger,PRIZES,BOOK,hurt,KITS,all};
root.PitFoes=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
