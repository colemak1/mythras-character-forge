// The Pits, one run from Initiate to Freed and past it (owner, 2026-12-31). No page and no fighting in here: which fight
// comes next, what a win pays, what the shop sells, and what is carried from one fight to the next. ui.js shows it,
// engine.js fights it. Nothing bought here is a Mythras rule except the Combat Style Traits, and the page says so.
(function(root){
'use strict';
const E=root.PitEngine||require('./engine.js'),P=root.PitFoes||require('./foes.js'),CR=typeof CombatRules!=='undefined'?CombatRules:require('../../js/combat-rules.js');
const LOCS=E.LOCS,clone=x=>JSON.parse(JSON.stringify(x));

/* ---------- the way up ---------- */
// The rank is yours, not your opponent's: theirs can be lower. Ranks and order: owner, 2026-12-31.
const RANKS=['Initiate','Combatant','High Combatant','Warden','High Warden','Freed'];
// rank: what you are going in. theirs: what they are. kind: title (take the High Warden's place), hold (keep it), freedom.
const CHAIN=[
  {rank:0,foe:'novice',theirs:0},
  {rank:1,foe:'guard',theirs:1},{rank:1,foe:'staff',theirs:2},
  {rank:2,foe:'hammer',theirs:1},{rank:2,foe:'plate',theirs:2},
  {rank:3,foe:'sentry',theirs:2},{rank:3,foe:'shield',theirs:3},
  {rank:3,foe:'scimitar',theirs:4,kind:'title'},
  {rank:4,foe:'twin',theirs:1,kind:'hold'},{rank:4,foe:'chain',theirs:3,kind:'hold'},
  {rank:4,foe:'master',theirs:null,kind:'freedom'}
];
const LAST=CHAIN.length-1;
const foeAt=at=>P.FOES[CHAIN[at].foe];
// wins still needed to leave this rank
const toGo=at=>CHAIN.filter((c,i)=>i>=at&&c.rank===CHAIN[at].rank).length;

/* ---------- blood points ---------- */
const PAY={win:10,bonus:3,cap:6};
// using the rule each opponent teaches. can: whether this fighter's weapon makes it possible at all
const DEFEND={say:'Win a Special Effect while defending',test:w=>w.turned>0};
const GOALS={
  novice:{say:'Roll a critical',test:w=>w.crits>0},
  guard:{say:'Hit them when they have no actions left',test:w=>w.caughtThem>0},
  staff:DEFEND,
  hammer:{say:'Evade a hit',test:w=>w.evaded>0},
  plate:{say:'Wound them in the bare head',test:w=>w.head>0},
  sentry:{say:'Get inside the longspear’s Reach',can:(h,T)=>T.W.longspear.reach-T.W[h.weapon].reach>=2,test:w=>w.inside},
  shield:{say:'Use Choose Location to get round the shield',test:w=>!!w.fx.choose},
  scimitar:{say:'Win in three rounds or fewer',test:(w,f,n)=>n<=3},
  twin:{say:'Never be caught with no actions left',test:w=>!w.caughtMe},
  chain:{say:'Trip, tangle or pin them first',test:w=>!!(w.fx.trip||w.fx.entangle||w.fx.pinWeapon)}
};
const goalFor=(id,h,T)=>{const g=GOALS[id];return !g?null:g.can&&!g.can(h,T)?DEFEND:g;};
// what the bonuses need to know, gathered from the bout's own events. bout: a function, since it starts after this
function watcher(bout){
  const w={crits:0,caughtThem:0,turned:0,evaded:0,head:0,inside:false,fx:{},caughtMe:0,last:null};
  let open=false;
  w.see=e=>{
    const B=bout();
    if(e.t==='declare')open=false;
    if(e.t==='defend'&&e.how==='none'&&e.noAp){if(e.id==='b')open=true;else w.caughtMe++;}
    if(e.t==='compare'){const mine=e.atk==='a'?e.ar:e.dr;if(mine&&mine.grade===3)w.crits++;if(e.def==='a'){if(e.won<0)w.turned++;if(e.evaded&&e.ar.grade>=2)w.evaded++;}}
    if(e.t==='blow'&&e.atk==='a'){if(e.lost>0){w.last=e;if(open)w.caughtThem++;if(e.loc==='Head')w.head++;}}
    if(e.t==='effect'&&e.id==='a'&&e.fx)w.fx[e.fx]=1;
    if(B&&(e.t==='state'||e.t==='blow')){const r=B.reach();if(r.active&&r.longer==='b'&&B.S.range==='short'&&!B.S.apart)w.inside=true;}
  };
  return w;
}
const badly=f=>LOCS.some(l=>/serious|major/.test(CR.woundLevel(f.hp[l],f.maxHp[l])));
// what winning a fight pays: a list of [why, points], and the total
function purse(goal,w,bout){
  const f=bout.F.a,o=bout.S.over,list=[['Won the fight',PAY.win]];let extra=0;
  const add=(ok,say)=>{if(ok&&extra<PAY.cap){extra+=PAY.bonus;list.push([say,PAY.bonus]);}};
  add(goal&&goal.test(w,f,bout.S.round),goal&&goal.say);
  add(/surrender|concede/.test(o.how)||o.how==='injury'&&w.last&&w.last.aGrade===3,/surrender|concede/.test(o.how)?'Made them give up':'Finished it with a critical');
  add(badly(f),'Won with a Serious Wound');
  return {list,total:PAY.win+extra};
}

/* ---------- the shop ---------- */
// kind: stat, trait or gamble. max: how many times in one run. when(h): whether it does anything for this fighter
const every=(h,k,n,low)=>{h[k]=Object.fromEntries(LOCS.map(l=>[l,Math.max(low,((h[k]||{})[l]||0)+n)]));};
const COST={stat:10,gamble:10,trait:15,action:40,reroll:3};
const GOODS=[
  {id:'skill',kind:'stat',max:3,name:'+10% Combat Style',say:'Attacks and parries both.',apply:h=>{h.skill+=10;}},
  {id:'evade',kind:'stat',max:2,name:'+15% Evade',say:'Getting clear, and getting inside a longer weapon.',apply:h=>{h.evade+=15;}},
  {id:'armour',kind:'stat',max:2,name:'+1 armour everywhere',say:'Comes off every hit. No Initiative penalty.',apply:h=>every(h,'armour',1,0)},
  {id:'hp',kind:'stat',max:3,name:'+1 Hit Point everywhere',say:'In every location.',apply:h=>every(h,'maxHp',1,1)},
  {id:'endurance',kind:'stat',max:2,name:'+20% Endurance',say:'Resists bleeding, stuns and wounds.',apply:h=>{h.endurance+=20;}},
  {id:'brawn',kind:'stat',max:2,name:'+20% Brawn',say:'Resists trips, breaks holds and pulls weapons free.',apply:h=>{h.brawn+=20;}},
  {id:'luck',kind:'stat',max:2,name:'+1 Luck Point',say:'One more every fight. At the celebration, one more to last all of it.',apply:h=>{h.luck=(h.luck||0)+1;}},
  {id:'init',kind:'stat',max:1,name:'+5 Initiative',say:'You move first far more often.',apply:h=>{h.init=(h.init??CR.initiativeBonus(h.int+h.dex))+5;}},
  {id:'reckless',kind:'gamble',max:1,name:'+20% to attack, −15% to parry',say:'Hit first.',apply:h=>{h.swing=(h.swing||0)+20;h.guarded=(h.guarded||0)-15;}},
  {id:'guarded',kind:'gamble',max:1,name:'+20% to parry, −10% to attack',say:'Let them come to you.',apply:h=>{h.guarded=(h.guarded||0)+20;h.swing=(h.swing||0)-10;}},
  {id:'heavy',kind:'gamble',max:1,name:'+2 damage, −6 Initiative',say:'Harder, and later.',apply:h=>{h.heavy=(h.heavy||0)+2;h.init=(h.init??CR.initiativeBonus(h.int+h.dex))-6;}},
  {id:'shell',kind:'gamble',max:1,name:'+2 armour everywhere, −25% Evade',say:'You will not be diving out of the way.',apply:h=>{every(h,'armour',2,0);h.evade=Math.max(5,h.evade-25);}},
  {id:'bulk',kind:'gamble',max:1,name:'+2 Hit Points everywhere, −10% Combat Style',say:'Harder to drop, easier to hit.',apply:h=>{every(h,'maxHp',2,1);h.skill=Math.max(5,h.skill-10);}},
  {id:'bare',kind:'gamble',max:1,name:'+30% Evade, −1 armour everywhere',say:'Do not get hit.',when:h=>LOCS.filter(l=>(h.armour||{})[l]>0).length>2,apply:h=>{h.evade+=30;every(h,'armour',-1,0);}},
  {id:'fortune',kind:'gamble',max:1,name:'+2 Luck Points, −1 Hit Point everywhere',say:'Trust the dice.',apply:h=>{h.luck=(h.luck||0)+2;every(h,'maxHp',-1,1);}}
];
// Combat Style Traits out of the books, the ones worth having in a duel. The engine already plays all of them
const strong=h=>h.str+h.siz>=26;
const LESSONS=['Daredevil','Defensive Minded','Solid Stance','Hooker','Intimidating Scream','Street Fighter','Dagger Prowess','Claymore','Shield Splitter','Do or Die','Cross Parry','Lunge','Flurry','Batter Aside','Batter Down'];
for(const n of LESSONS)GOODS.push({id:'trait:'+n,kind:'trait',max:1,name:n,trait:n,say:E.TRAITS[n].say,when:h=>E.traitWorks(n,{...h,side:null})&&!(h.traits||[]).includes(n)&&!(/^Batter/.test(n)&&!strong(h))
  &&!(n==='Do or Die'&&(h.traits||[]).includes('Create Opening')),apply:h=>{h.traits=[...(h.traits||[]),n];}});
const ACTION={id:'action',kind:'action',max:1,name:'+1 Action Point every round',say:'Another swing or another parry, every round.',apply:h=>{h.apMax=(h.apMax||CR.actionPoints(h.int+h.dex))+1;}};
GOODS.push(ACTION);
const good=id=>GOODS.find(g=>g.id===id),price=id=>COST[good(id).kind];

/* ---------- a run ---------- */
// at: the fight you are on. bought: in order. shop: what is on the table now, or null. carry: endless wounds, or null
const start=(h,who,seed)=>({v:1,who,h:{...clone(h),maxHp:clone(h.maxHp||h.hp||CR.hitPointsByLocation(h.con+h.siz))},seed,at:0,bp:0,bought:[],shop:null,stage:'climb',beaten:0,carry:null});
// the fighter with everything bought so far
function built(run){const h=clone(run.h);h.armour=h.armour||{};for(const id of run.bought)good(id).apply(h);h.luckMax=h.luck;h.hp=clone(h.maxHp);return h;}
const count=(run,id)=>run.bought.filter(x=>x===id).length;
function stock(run){
  const r=E.rngFrom(E.hashSeed(run.seed+':shop:'+run.at+':'+(run.shop?run.shop.rolls:0))),h=built(run);
  const list=k=>GOODS.filter(g=>g.kind===k&&count(run,g.id)<g.max&&(!g.when||g.when(h)));
  const take=(l,n)=>{const out=[];while(out.length<n&&l.length)out.push(l.splice(Math.floor(r()*l.length),1)[0].id);return out;};
  const stats=list('stat'),out=take(stats,2),trait=take(list('trait'),1),bet=take(list('gamble'),1);
  return [...out,...trait,...bet,...take(stats,2-trait.length-bet.length)];
}
const actionOnSale=run=>CHAIN[run.at].rank>=3&&!count(run,'action');
function openShop(run){run.shop={rolls:0,items:[],sold:[]};run.shop.items=stock(run);if(actionOnSale(run))run.shop.items.push('action');}
function buy(run,i){const id=run.shop.items[i];if(!id||run.shop.sold.includes(i)||price(id)>run.bp)return false;run.bp-=price(id);run.bought.push(id);run.shop.sold.push(i);return true;}
function reroll(run){if(run.bp<COST.reroll)return false;run.bp-=COST.reroll;run.shop.rolls++;run.shop.sold=[];run.shop.items=stock(run);if(actionOnSale(run))run.shop.items.push('action');return true;}
// a win on the way up. The freedom fight pays nothing: there is nowhere left to spend it
function win(run,pay){
  const was=CHAIN[run.at].rank;
  if(run.at===LAST){run.stage='freed';run.shop=null;run.bp=0;return {was,now:5};}
  run.bp+=pay;run.at++;openShop(run);return {was,now:CHAIN[run.at].rank};
}
/* the celebration: weaker opponents, one after another, and nothing heals between them */
const TOUGHER=i=>1+i;
function guest(run){return P.stranger(TOUGHER(run.beaten),E.rngFrom(E.hashSeed(run.seed+':guest:'+run.beaten)));}
// Wounds, useless limbs, Fatigue, ruined armour and spent Luck Points all stay. Bleeding is tied off, weapons are handed back
const carryFrom=f=>({nowHp:clone(f.hp),disabled:f.disabled.slice(),fatigue:f.fatigue,luck:f.luck,armour:clone(f.armour)});
function goesIn(run){const h=built(run);return run.stage==='endless'&&run.carry?{...h,...clone(run.carry),luckMax:h.luck}:h;}
const fightSeed=run=>E.hashSeed(run.seed+':fight:'+(run.stage==='endless'?'e'+run.beaten:run.at));
const rankOf=run=>run.stage==='climb'?CHAIN[run.at].rank:5;

const api={RANKS,CHAIN,LAST,foeAt,toGo,PAY,GOALS,goalFor,watcher,purse,COST,GOODS,good,price,count,start,built,openShop,buy,reroll,win,guest,carryFrom,goesIn,fightSeed,rankOf};
root.PitRun=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
