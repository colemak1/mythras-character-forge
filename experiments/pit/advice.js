// Which Special Effect to pick right now, and why (owner, 2026-12-31). Advice only: it changes no rule and rolls
// nothing. The computer's own choices still come from rank() in engine.js, so opponents play as before.
(function(root){
'use strict';
const CR=typeof CombatRules!=='undefined'?CombatRules:require('../../js/combat-rules.js');
const LOCS=[...new Set(Array.from({length:20},(_,i)=>CR.hitLocation(i+1)))];

// every total this attack can roll, with its chance: weapon dice plus Damage Modifier
function damageSpread(prof,att,maximize){
  let sums=new Map([[0,1]]);
  const add=(sides,sign,full)=>{const next=new Map();for(const [v,p] of sums)for(let x=full?sides:1;x<=sides;x++){const k=v+sign*x;next.set(k,(next.get(k)||0)+p/(full?1:sides));}sums=next;};
  for(let i=0;i<prof.dice[0];i++)add(prof.dice[1],1,i<(maximize||0));
  const mod=CR.damageModifier(att.str+att.siz);for(const d of mod.dice)add(d,mod.sign,false);
  return [...sums].map(([v,p])=>[Math.max(0,v+prof.bonus),p]);
}

function advise(bout,id,q,chance){
  const p=q.p,me=bout.F[id],foe=bout.other(me),A=bout.F[p.atk],D=bout.F[p.def],attacking=p.owner===p.atk;
  const prof=p.cramped?CR.CRAMPED_STRIKE:p.tool==='shield'?bout.sh(A):bout.W(A);
  const full=p.cramped?{...prof,size:(p.tool==='shield'?bout.sh(A):bout.W(A)).size}:prof;
  const parried=p.reaction==='parry'&&p.dr&&p.dr.grade>=2;
  const M=parried?bout.meet(p,p.cross?'cross':p.parryTool==='shield'?'shield':'weapon'):null;
  const spread=damageSpread(prof,A,p.maximize);
  const blocked=n=>M&&!p.slip?p.enhance?n:CR.parryReduction(n,M.size,M.guard).blocked:0;
  const avg=f=>spread.reduce((s,[v,w])=>s+w*f(v),0);
  const raw=avg(v=>v),stopped=avg(blocked);
  // how likely each place is to be hit, and what gets through there
  const where=p.loc?[[p.loc,1]]:Array.from({length:20},(_,i)=>[CR.hitLocation(i+1),.05]);
  const armour=l=>p.bypassArmour?0:D.armour[l];
  const through=l=>avg(v=>Math.max(0,v-blocked(v)-armour(l)));
  const wounds=l=>avg(v=>v-blocked(v)-armour(l)>0?1:0);
  const mean=f=>where.reduce((s,[l,w])=>s+w*f(l),0);
  const pw=A===me&&p.ar.grade>=2&&!p.vsWeapon?mean(wounds):0;
  const tens=x=>Math.round(x*100)+'%';
  const barred=bout.barred(foe);
  const c=e=>chance&&chance(e)!=null?chance(e)/100:.5;
  const plates=mean(l=>D.armour[l]);
  const one={
    accidental:()=>[96,'They fumbled. This is free damage to them.'],
    slip:()=>[94,'You are caught. Get loose while it costs nothing.'],
    arise:()=>[90,'You are on the ground, at half skill. Get up free.'],
    compel:()=>[35+65*c('compel'),'They are beaten: '+tens(c('compel'))+' to end it without another swing.'],
    forceFailure:()=>q.left>1&&q.list.some(e=>['trip','disarm','compel','blind','bleed','stun'].includes(e))
      ?[91,'Take this first, then your next effect cannot be resisted.']:[28,'Only helps a resistance roll later in this exchange.'],
    trip:()=>[28+60*c('trip'),tens(c('trip'))+' to put them on the ground, fighting at half skill.'],
    disarm:()=>[22+68*c('disarm')+(foe.side?0:8),tens(c('disarm'))+' to take their weapon'+(foe.side?'.':', and they carry no other.')],
    blind:()=>foe.blinded?[8,'They are already blinded.']:[30+62*c('blind'),tens(c('blind'))+' to blind them.'],
    bleed:()=>foe.bleeding?[3,'They are already bleeding.']:[8+88*pw*c('bleed'),pw<.35?'Little chance of getting through, and no wound means no bleeding.':tens(pw*c('bleed'))+' to start them bleeding: Fatigue every round.'],
    stun:()=>{const vital=['Head','Chest','Abdomen'].includes(p.loc);return [6+(vital?95:75)*pw*c('stun'),pw<.35?'Little chance of getting through, and no wound means no stun.':tens(pw*c('stun'))+' to knock out '+(p.loc?'the '+p.loc:'whatever you hit')+' for a while.'];},
    impale:()=>[14+66*pw-(me.side?0:10),tens(pw)+' to wound, rolling damage twice.'+(me.side?'':' It is your only weapon, so think about being stuck.')],
    choose:()=>{
      const dealt=l=>avg(v=>Math.max(0,v-blocked(v)-armour(l)));
      // the chance of a Serious Wound or worse there (the location down to 0)
      const cripple=l=>avg(v=>{const n=v-blocked(v)-armour(l);return n>0&&n>=D.hp[l]?1:0;});
      const best=LOCS.slice().sort((x,y)=>cripple(y)-cripple(x)||dealt(y)-dealt(x))[0];
      const now=cripple(best),luck=mean(cripple),t=dealt(best);
      if(t<.5)return [12,'Nothing you hit would likely get through.'];
      return [30+55*(now-luck)+3*(t-mean(dealt))+(now>=.5?12:0),now>=.2?'Aim at the '+best+': '+tens(now)+' to cripple it, against '+tens(luck)+' if the die picks.':
        'The '+best+(!armour(best)&&plates>0?' has no armour.':' is the softest target.')];},
    bypassArmour:()=>plates<.5?[4,'There is no armour there to skip.']:[35+13*plates,'Skips about '+Math.round(plates)+' armour.'],
    sunder:()=>plates<.5?[4,'There is no armour to break.']:[14+6*plates,'Wears their armour down. Worth it in a long fight.'],
    maximize:()=>[46+3*prof.dice[1],'One damage die counts as '+prof.dice[1]+'.'],
    circumventParry:()=>stopped<.5?[10,'Their parry would stop next to nothing.']:[45+8*stopped,'Their parry would stop about '+Math.round(stopped)+' damage.'],
    enhance:()=>raw-stopped<.5?[6,'Your parry already stops it all.']:[45+8*(raw-stopped),'About '+Math.round(raw-stopped)+' damage would get past your parry. This stops it.'],
    press:()=>barred?[5,'They already cannot attack next turn.']:[34+(foe.ap>0?20:0),'They cannot attack on their next turn.'],
    overextend:()=>barred?[5,'They already cannot attack next turn.']:[38+(foe.ap>0?20:0),'Buys you a turn with no attack coming.'],
    pinWeapon:()=>[68,'It costs them an action to pull free.'],
    damageWeapon:()=>{const g=attacking?foe.guard:A.guard,dmg=attacking?raw:avg(v=>v),lost=dmg-g.ap;return lost>=g.hp?[82,'Likely to break their weapon outright.']:[lost>0?20+30*lost/g.hp:5,lost>0?'Chips their weapon; it will not break yet.':'Unlikely to scratch their weapon.'];},
    bash:()=>bout.S.room[foe.id]<=1?[68,'Their back is to the wall: they may fall.']:[30,'Pushes them back.'],
    entangle:()=>[66,'Ties up what you wrap until they break free.'],
    close:()=>bout.reachesBody(me)?[24,'You can already reach them.']:[86,'Their reach is holding you off. This gets you inside, free.'],
    open:()=>bout.cramped(me)?[84,'You are cramped. This gets your weapon working again.']:[48,'Puts them back where you have the reach.'],
    withdraw:()=>me.disarmed||me.stuck||me.ap<1&&foe.ap>0?[66,me.disarmed?'You have no weapon in hand. Get out and recover.':me.stuck?'Your weapon is stuck. Buy some room.':'You are out of actions. Get clear.']:[18,'Breaks off the fight for a moment.'],
    remise:()=>me.ap<1?[12,'You have no action left to pay for it.']:[58,'A second strike before they can move.'],
    flurry:()=>[me.ap>1?70:52,'Another attack straight away, for an action.'],
    standFast:()=>raw>D.siz?[55,'This hit is big enough to knock you back.']:[4,'This hit is not big enough to move you.'],
    prepareCounter:()=>[20,'Only pays off if they pick what you name.'],
    scar:()=>[2,'Does nothing in this fight.']
  };
  return q.list.map(e=>{const [score,why]=one[e]?one[e]():[12,''];return {id:e,score,why};}).sort((x,y)=>y.score-x.score);
}
const api={advise,damageSpread};
root.PitAdvice=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
