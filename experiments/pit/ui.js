// The Pits, rebuilt: everything you touch. It owns the screens, the choices, the coaching and the saved progress; the
// fight is engine.js, the picture is stage.js, the people are foes.js, the run and its shop are run.js.
{
'use strict';
const E=window.PitEngine,P=window.PitFoes,R=window.PitRun,CR=CombatRules,T=E.pageTables(),$=s=>document.querySelector(s);
const deck=$('#deck'),rails=$('#rails'),plates=$('#plates'),hurry=$('#hurry'),sheet=$('#sheet');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cap=s=>s[0].toUpperCase()+s.slice(1),plural=(n,w)=>n+' '+w+(n===1?'':'s');
const stage=window.PitStage.mount($('#stage')),Sound=stage.Sound,dice=stage.st.dice=window.PitDice.mount(Sound);

/* ---------- what is remembered on this device ---------- */
const KEY='sitota-pit-v3';
// Ranks won before runs existed do not carry over (owner, 2026-12-31); the weapons picked and the options do
const read=k=>{try{return JSON.parse(localStorage.getItem(k))||null;}catch(e){return null;}},was=read(KEY)||(o=>o?{set:o.set,loadout:o.loadout,tally:o.tally,who:o.who}:{})(read('sitota-pit-v2')||read('sitota-pit-v1'));
// run: the one going on now, or null. rec: all that outlives a run. tally: how each character has fought so far
const save=Object.assign({run:null,tally:{},who:'',loadout:{},set:{}},Object.fromEntries(Object.entries(was).filter(x=>x[1]!=null)));
save.rec=Object.assign({rank:0,freed:0,best:0,runs:0},save.rec);
if(save.run&&!(save.run.v===1&&save.run.h&&save.run.at>=0&&save.run.at<=R.LAST&&(save.run.bought||[]).every(R.good)))save.run=null;
save.set=Object.assign({pace:'learn',coach:true,sound:true},save.set);
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(save));}catch(e){}};
Sound.set(save.set.sound);

/* ---------- who you can be ---------- */
const roster=(()=>{try{return window.readPracticeRoster?window.readPracticeRoster():null;}catch(e){return null;}})();
function forged(){
  return (roster?roster.fighters:[]).filter(f=>f.profile&&f.profile.styles.some(s=>s.weapons.length)).map(f=>{
    const p=f.profile,id='forge:'+f.id,o=save.loadout[id]||{},styles=p.styles.filter(s=>s.weapons.some(w=>T.W[w.key]));if(!styles.length)return null;
    const st=styles.find(s=>s.key===o.style)||styles[0],ws=st.weapons.filter(w=>T.W[w.key]),w=ws.find(x=>x.key===o.weapon)||ws[0],sh=st.shields.filter(x=>T.SH[x.key]);
    // the off hand: a shield, or a second weapon the rules allow beside this one (Core p.88)
    const offs=ws.filter(x=>E.offHandFits(T,w.key,x.key)),twin=(st.traits||[]).some(n=>/^(Do or Die|Create Opening|Cross Parry)$/.test(n)),want=String(o.shield||'');
    const off=(offs.find(x=>'off:'+x.key===want)||(!want&&twin?offs.find(x=>x.key!==w.key)||offs[0]:null)||{}).key||null;
    const s=off||want==='none'||T.W[w.key].two?null:(sh.find(x=>x.key===want)||(want?null:sh[0])||{}).key||null;
    return {id,cid:f.id,name:p.name.slice(0,24),line:'Your character. '+st.name+' '+st.percent+'%.',mine:true,traits:st.traits||[],choices:{styles,ws,sh,st,w,s,off,offs},skill:st.percent,evade:p.skills.Evade,brawn:p.skills.Brawn,endurance:p.skills.Endurance,willpower:p.skills.Willpower,
      athletics:p.skills.Athletics,acrobatics:p.skills.Acrobatics||0,str:p.chars.STR,con:p.chars.CON,siz:p.chars.SIZ,dex:p.chars.DEX,int:p.chars.INT,apMax:p.apMax,init:p.init,initPenalty:p.armourInitPenalty,hp:p.hp,load:p.load||0,armour:p.armour,
      weapon:w.key,shield:s,off,side:(ws.find(x=>x.key!==w.key&&x.key!==off&&!T.W[x.key].two)||{}).key||null,luck:Math.max(1,Math.ceil((p.chars.POW||12)/6))};
  }).filter(Boolean);
}
const broken=()=>(roster?roster.fighters:[]).filter(f=>!forged().some(g=>g.id==='forge:'+f.id)).map(f=>({name:f.name,why:f.error||'No Combat Style with a weapon the Pits can use yet.'}));
const everyone=()=>[...forged(),...P.HOUSE];
const me=()=>everyone().find(f=>f.id===save.who)||everyone()[0];
const editLink=f=>'../index.html#/character/'+encodeURIComponent(f.cid);
const kit=s=>T.W[s.weapon].name+(s.shield?' and '+T.SH[s.shield].name.toLowerCase()+(/buckler|shield/i.test(T.SH[s.shield].name)?'':' shield'):s.off?' and '+(s.off===s.weapon?'another':T.W[s.off].name.toLowerCase()):'');

/* ---------- small drawings ---------- */
const ZONES=[['Head','<circle cx="30" cy="11" r="9.5"'],['Chest','<rect x="19" y="22" width="22" height="20" rx="6"'],['Abdomen','<rect x="20" y="42" width="20" height="14" rx="4"'],
  ['Right Arm','<rect x="8" y="23" width="9.5" height="34" rx="4.7"'],['Left Arm','<rect x="42.5" y="23" width="9.5" height="34" rx="4.7"'],['Right Leg','<rect x="19" y="57" width="10" height="37" rx="5"'],['Left Leg','<rect x="31" y="57" width="10" height="37" rx="5"']];
const bodySvg=(f,pick)=>'<svg viewBox="4 0 52 96" '+(pick?'role="group"':'aria-hidden="true"')+'>'+ZONES.map(([l,s])=>s+' class="z '+CR.woundLevel(f.hp[l],f.maxHp[l])+(f.armour[l]>=4?' plateon':'')+(f.ward&&f.ward.includes(l)?' ward':'')+'"'+(pick?' data-loc="'+l+'"':'')+'/>').join('')+'</svg>';

/* ---------- screens ---------- */
let token=0,B=null,G=null;                          // G: the game around the bout
function screen(name,where){delete document.body.dataset.big;delete document.body.dataset.shop;delete document.body.dataset.ended;delete document.body.dataset.film;document.body.dataset.screen=name;$('#where').textContent=where||'The Pits';deck.scrollTop=0;stage[name==='list'?'stop':'start']();}
function leave(){token++;film=null;dice.reset();stage.leave();B=null;rails.innerHTML='';hurry.hidden=true;pend=null;stage.st.topPad=0;}
const buttons=(list,on)=>{const box=document.createElement('div');box.className='opts';list.forEach((o,i)=>{const b=document.createElement('button');b.type='button';b.className='opt'+(o.go?' go':'');b.disabled=!!o.off;
  b.innerHTML='<b>'+(i<9&&list.length>1?'<kbd>'+(i+1)+'</kbd>':'')+o.label+'</b>'+(o.sub?'<small>'+o.sub+'</small>':'')+(o.side?'<span>'+o.side+'</span>':'');b.onclick=()=>on(o.id);box.appendChild(b);});return box;};

function menu(){
  leave();G=null;screen('menu');const run=save.run,rec=save.rec;
  deck.innerHTML='<div class="modes"></div>';const m=deck.firstChild;
  const add=(label,sub,go,fn)=>{const b=document.createElement('button');b.type='button';b.className='opt'+(go?' go':'');b.innerHTML='<b>'+label+'</b><small>'+sub+'</small>';b.onclick=()=>{Sound.play('pick');fn();};m.appendChild(b);};
  const mine=forged(),hero=mine.find(f=>f.id===save.who)||mine.find(f=>roster&&f.cid===roster.pick)||mine[0]||P.HOUSE.find(f=>f.id===save.who),none=!run;
  if(run)add('Carry on with '+esc(run.h.name),whereNow(run),true,resume);
  else if(hero&&hero.mine)add('Try out '+esc(hero.name),'Your character, '+esc(kit(hero).toLowerCase())+'. See how they fight before the campaign does.',true,()=>loadout(hero.id,enter,'The Pits',menu));
  else if(hero&&save.tally[hero.id])add('Go in as the '+esc(hero.name.toLowerCase()),'A new run, from Initiate.',true,()=>enter(hero));
  add(hero||run?'Pick another fighter':'Pick a fighter',mine.length>1?'Your other characters, or a borrowed fighter.':'Your characters from the Forge, or a borrowed fighter.',none&&!hero,()=>choose('Who goes in?',enter,'The Pits'));
  if(rec.runs||rec.rank)m.insertAdjacentHTML('beforeend','<p class="rec">Highest rank: '+R.RANKS[rec.rank]+'.'+(rec.freed?' Freed '+(rec.freed===1?'once':rec.freed+' times')+'. Best celebration: '+rec.best+' beaten.':'')+'</p>');
  const q=document.createElement('div');q.className='links';m.appendChild(q);const link=(t,fn)=>{const b=document.createElement('button');b.type='button';b.className='quiet';b.textContent=t;b.onclick=fn;q.appendChild(b);};
  link('Two players, one screen',()=>choose('Who is on the left?',a=>choose('And on the right?',b=>versus(a,b),'Two players'),'Two players'));
  if(run)link('Give up this run',e=>{const b=e.currentTarget;if(b.dataset.sure){endRun();menu();}else{b.dataset.sure=1;b.textContent='Lose the whole run? Click again';}});
  attract();
}
// behind the menu: two strangers, fighting
async function attract(){
  const t=token;let n=0;
  while(t===token){
    const r=E.rngFrom(Date.now()+n*77),a={...P.HOUSE[Math.floor(r()*4)],luck:0},b=P.stranger(3+Math.floor(r()*9),r),bout=E.createBout({tables:T,a,b,seed:Date.now()|0,
      ask:async(id,q)=>E.computer(bout,id,q),emit:async e=>{if(t!==token)throw new Error('left');if(e.t==='compare')await stage.wait(260);else await stage.event(e);if(t!==token)throw new Error('left');}});
    const on=Sound.on;stage.st.pace=1;stage.st.topPad=innerWidth<900?$('#title').offsetTop+$('#title').offsetHeight:40;stage.setup(bout,['dusk','noon','dawn','night'][n++%4]);
    try{Sound.set(false);await bout.run();await stage.wait(2600);}catch(e){if(t!==token)return;console.error(e);return;}finally{Sound.set(on&&save.set.sound);}
  }
}
// choose a fighter
function choose(title,done,where,back){
  leave();screen('list',where);G={back:back||menu};
  deck.innerHTML='<div class="wrap"><h2>'+title+'</h2><div class="grid"></div>'+(forged().length?'':'<p style="margin-top:14px">Your own characters show up here when you open the Pits from the Forge.</p>')+broken().map(f=>'<p style="margin-top:10px"><b>'+esc(f.name)+'</b> can’t fight yet: '+esc(f.why)+'</p>').join('')+'</div>';
  const g=deck.querySelector('.grid');for(const f of everyone()){const b=document.createElement('button');b.type='button';b.className='card'+(f.id===save.who&&!/right|left/.test(title)?' on':'');
    b.innerHTML='<h3>'+esc(f.name)+'</h3><p>'+esc(f.line)+'</p><p>'+esc(cap(kit(f).toLowerCase()))+'. Combat Style '+f.skill+'%, Evade '+f.evade+'%, '+plural(f.apMax||CR.actionPoints(f.int+f.dex),'action')+' a round.</p>';b.onclick=()=>f.mine?loadout(f.id,done,where,()=>choose(title,done,where,back)):done(f);g.appendChild(b);}
}
// what this fighter's Combat Style Traits do in the pit, and why the others do nothing here
function traitList(f){
  const all=f.traits||[],on=all.filter(n=>E.traitWorks(n,f)),off=all.filter(n=>!on.includes(n));if(!all.length)return '';
  return '<div class="traits"><h3>'+(all.length>1?'Combat Style Traits':'Combat Style Trait')+'</h3>'+on.map(n=>'<p><b>'+esc(n)+'.</b> '+(f.side&&!E.traitWorks(n,{...f,side:null})?'With your '+esc(T.W[f.side].name.toLowerCase())+' drawn. ':'')+esc(E.TRAITS[n].say)+'</p>').join('')
    +off.map(n=>'<p class="off"><b>'+esc(n)+'.</b> '+(E.TRAITS[n]?'Needs '+esc(E.TRAITS[n].need)+'.':'Not used in the Pits.')+'</p>').join('')+'</div>';
}
function loadout(id,done,where,back){
  leave();screen('list',where);G={back};const f=everyone().find(x=>x.id===id),c=f.choices,sel=(k,label,list,now)=>'<label class="field">'+label+'<select id="lo-'+k+'">'+list.map(([v,n])=>'<option value="'+esc(v)+'"'+(v===now?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>';
  deck.innerHTML='<div class="wrap"><h2>'+esc(f.name)+'</h2>'+sel('style','Combat Style',c.styles.map(s=>[s.key,s.name+' '+s.percent+'%']),c.st.key)+sel('weapon','Weapon',c.ws.map(w=>[w.key,w.name]),c.w.key)
    +(T.W[c.w.key].two?'':sel('shield','Off hand',[['none','Nothing'],...c.sh.map(w=>[w.key,w.name+' (shield)']),...c.offs.map(w=>['off:'+w.key,w.key===c.w.key?'A second '+w.name.toLowerCase():w.name])],c.off?'off:'+c.off:c.s||'none')+(c.ws.length>1&&!c.offs.length?'<p class="tip">A second weapon has to be a Size smaller than the main one, unless both are Small (Core p.88).</p>':''))+'</div>';
  for(const k of ['style','weapon','shield']){const e=$('#lo-'+k);if(e)e.onchange=()=>{save.loadout[id]={...(save.loadout[id]||{}),[k]:e.value};if(k==='style')delete save.loadout[id].weapon;if(k!=='shield'&&/^off:/.test(save.loadout[id].shield||''))delete save.loadout[id].shield;keep();loadout(id,done,where,back);};}
  const w=T.W[f.weapon],ap=f.apMax,pit=where==='The Pits',now=()=>everyone().find(x=>x.id===id),b=document.createElement('div');
  b.innerHTML='<p style="margin-top:14px">'+plural(ap,'action')+' a round, '+w.dmg+' '+CR.damageModifier(f.str+f.siz).label+' damage, Size '+CR.SIZE_NAMES[w.size]+', Reach '+CR.REACH_NAMES[w.reach]+', Evade '+f.evade+'%, Endurance '+f.endurance+'%.</p>'+traitList(f);deck.firstChild.appendChild(b);
  const mid=save.run&&save.run.who===id;
  deck.firstChild.appendChild(buttons(pit?[mid?{id:4,label:'Carry on with the run',sub:'It keeps the sheet and weapon it started with. Changes here count for a spar, or your next run.',go:1}:{id:1,label:'Enter the pit',sub:'A new run, from Initiate to free. Lose once and it is over.',go:1},{id:2,label:'Spar',sub:'One fight with somebody about as good, exactly as the sheet says. Nothing at stake.'},{id:3,label:'Edit '+esc(f.name)+' in the Forge',sub:'Change the sheet, come back, fight again.'}]:[{id:1,label:'Ready',go:1}],
    n=>n===1?done(now()):n===2?spar(now()):n===4?resume():location.assign(editLink(f))));
}
function tale(a,b){const row=(x,n,y)=>'<span>'+x+'</span><span>'+n+'</span><span>'+y+'</span>',ap=s=>s.apMax||CR.actionPoints(s.int+s.dex),dm=s=>CR.damageModifier(s.str+s.siz).label,W=s=>T.W[s.weapon];
  return '<div class="tale">'+row(esc(a.name),'','<b>'+esc(b.name)+'</b>')+row(a.skill+'%','Combat Style',b.skill+'%')+row(ap(a),'Actions a round',ap(b))+row(W(a).dmg+' '+dm(a),'Damage',W(b).dmg+' '+dm(b))
    +row(CR.SIZE_NAMES[W(a).size],'Weapon Size',CR.SIZE_NAMES[W(b).size])+row(CR.REACH_NAMES[W(a).reach],'Reach',CR.REACH_NAMES[W(b).reach])+'</div>';}
function versus(a,b){fight({kind:'versus',a,b:{...b,name:a.name===b.name?b.name+' II':b.name},sky:['dusk','noon','dawn','night'][Math.floor(Math.random()*4)],seed:(Math.random()*2**31)|0,where:'Two at the table'});}

/* ---------- a run: Initiate to Freed, then the celebration ---------- */
// The sheet is copied when a run starts, and whatever the shop sells is added to the copy. A spar uses the sheet alone.
const base=f=>{const h=JSON.parse(JSON.stringify(f));delete h.choices;h.luckMax=h.luck;h.maxHp=h.hp||CR.hitPointsByLocation(h.con+h.siz);h.nowHp=null;h.disabled=[];return h;};
function enter(f){
  const go=()=>{save.who=f.id;save.run=R.start(base(f),f.id,Math.random().toString(36).slice(2));save.rec.runs++;keep();road();};
  if(!save.run)return go();
  open('<div class="top"><h2>'+esc(save.run.h.name)+' is still in there</h2></div><p>'+whereNow(save.run)+' There is only ever one run at a time. Starting this one ends that one.</p>');
  $('#sheetBody').appendChild(buttons([{id:1,label:'Carry on with '+esc(save.run.h.name),go:1},{id:2,label:'End it, and start with '+esc(f.name)}],i=>{sheet.close();if(i===1)resume();else{endRun();go();}}));
}
function endRun(){save.run=null;keep();}
const whereNow=r=>r.stage==='freed'?'Freed.':r.stage==='endless'?'Freed. '+plural(r.beaten,'opponent')+' beaten at the celebration.':R.RANKS[R.rankOf(r)]+'. '+(r.shop?'The shop is open.':'Next: '+R.foeAt(r.at).name+'.');
function resume(){const r=save.run;if(!r)return menu();r.stage==='freed'?freed():r.stage==='endless'||!r.shop?road():shop();}
// one bout against somebody about as good, for nothing: do you like how this character fights?
function spar(f,foe){
  const r=E.rngFrom((Math.random()*2**31)|0),x=foe?JSON.parse(JSON.stringify(foe)):P.stranger(5,r),near=n=>Math.round(n-6+r()*10);if(!foe){x.skill=Math.max(25,near(f.skill));x.evade=Math.max(20,near((f.evade+x.evade)/2));x.brawn=near((f.brawn+x.brawn)/2);x.endurance=near((f.endurance+x.endurance)/2);}
  save.who=f.id;keep();Sound.play('gong');fight({kind:'spar',lesson:foe||null,me:f,h:base(f),a:base(f),b:x,foe:x,sky:x.sky,seed:(r()*2**31)|0,where:'Sparring with '+x.name});
}
/* how this character fights, counted from the bouts themselves */
const noTally=()=>({swings:0,landed:0,asked:0,stopped:0,dealt:0,eaten:0,took:0,saved:0,caught:0,fx:{},bouts:0});
function add(a,b){for(const k in b)if(k==='fx')for(const x in b.fx)a.fx[x]=(a.fx[x]||0)+b.fx[x];else a[k]=(a[k]||0)+b[k];return a;}
function report(t,h){
  const w=T.W[h.weapon],ap=h.apMax||CR.actionPoints(h.int+h.dex),top=Object.entries(t.fx).sort((a,b)=>b[1]-a[1]).slice(0,3),rows=[['Swings landed',t.landed+' of '+t.swings],['Defended',t.stopped+' of '+t.asked],['Damage dealt',t.dealt],['Damage taken',t.took],['Caught with no actions',t.caught+'×']],tips=[];
  if(t.caught>=2)tips.push(ap<=2?'Two actions a round goes fast. INT plus DEX of 25 or more gives a third (Core p.8).':'You kept running out of actions. Attack less, or hold one back.');
  if(t.eaten>t.dealt&&t.landed>1)tips.push('Parries and armour stopped '+t.eaten+' of the '+(t.eaten+t.dealt)+' damage this did. '+(w.size<3?'A bigger weapon gets through parries, or go for Choose Location.':'Try Choose Location, or Bypass Armour on a critical.'));
  if(t.swings>3&&t.landed/t.swings<.45)tips.push('It misses a lot at '+h.skill+'%. More points in the Combat Style would be felt straight away.');
  if(t.took>10&&t.saved<t.took/3)tips.push('Armour stopped '+(t.saved?'only '+t.saved:'none')+' of the damage that reached you. There is room for more of it.');
  return '<div class="report"><h3>How '+esc(h.name)+' fights'+(t.bouts>1?', over '+t.bouts+' bouts':'')+'</h3><dl>'+rows.map(r=>'<div><dt>'+r[0]+'</dt><dd>'+r[1]+'</dd></div>').join('')+'</dl>'+(top.length?'<p>Went for: '+top.map(([x,n])=>esc(CR.specialEffect(x).name)+(n>1?' ×'+n:'')).join(', ')+'.</p>':'')+tips.slice(0,2).map(x=>'<p class="tip">'+esc(x)+'</p>').join('')+'</div>';
}
const foeNow=r=>r.stage==='endless'?R.guest(r):R.foeAt(r.at);
const ladder=rank=>'<ol class="ranks" aria-label="Your rank: '+R.RANKS[rank]+'">'+R.RANKS.map((n,i)=>'<li class="'+(i<rank?'done':i===rank?'next':'')+'"><span>'+n+'</span></li>').join('')+'</ol>';
const reigned=n=>'<p class="reign"><b>'+n+'</b> '+(n===1?'opponent':'opponents')+' beaten at the celebration</p>';
// what the run has bought, as one list
const build=r=>{const n={};for(const id of r.bought)n[id]=(n[id]||0)+1;return Object.entries(n).map(([id,k])=>'<li>'+esc(R.good(id).name)+(k>1?' <b>×'+k+'</b>':'')+'</li>').join('');};
const buildBox=r=>r.bought.length?'<div class="build"><h3>Your build</h3><ul>'+build(r)+'</ul></div>':'';
function standing(c){
  const n=R.toGo(save.run.at),hold=R.CHAIN.filter(x=>x.kind==='hold');
  return c.kind==='title'?'They hold the rank you want. Win this and you are High Warden.':c.kind==='hold'?'Defending your place as High Warden: '+(hold.indexOf(c)+1)+' of '+hold.length+'. Then you fight for your freedom.'
    :c.kind==='freedom'?'':R.RANKS[c.rank+1]&&c.rank<3?n===1?'Win this and you are a '+R.RANKS[c.rank+1]+'.':n+' more wins to '+R.RANKS[c.rank+1]+'.':n-1+(n===2?' more win':' more wins')+' before you can challenge the High Warden.';
}
function road(){
  const run=save.run,free=run.stage==='endless',h=R.goesIn(run),f=foeNow(run),c=free?null:R.CHAIN[run.at],big=c&&c.kind==='freedom',said=save.tally[run.who],goal=c?R.goalFor(c.foe,h,T):null;
  const theirs=!c?'':c.theirs==null?'Brought in from outside to keep you here':c.kind==='title'?'The reigning High Warden':R.RANKS[c.theirs]+(c.theirs<c.rank?', below you':c.theirs>c.rank?', above you':', same as you');
  leave();screen('road',big?'The freedom fight':free?'The celebration':R.RANKS[c.rank]);G={back:menu};if(big)document.body.dataset.big=1;
  deck.innerHTML='<div class="wrap road"><div class="full">'+(free?reigned(run.beaten):ladder(c.rank))+'</div>'
    +'<div>'+(big?'<h2>Your freedom fight</h2><p class="lead">Win, and you walk out of here. Lose, and you never do.</p><h3>'+esc(f.name)+'</h3>':'<h2>'+esc(f.name)+'</h2>')+(theirs?'<p class="theirs">'+theirs+'</p>':'')+'<p>'+esc(cap(kit(f).toLowerCase()))+(f.twist?'. '+esc(f.twist):'')+'.'+(c&&standing(c)?' '+standing(c):'')+'</p>'
    +(c&&f.teach&&!big?'<h3>'+f.teach+'</h3><p>'+f.lesson+'</p>':'')+(goal?'<p class="goal"><b>+'+R.PAY.bonus+' blood points:</b> '+goal.say+'.</p>':'')+(free?hurts(run):'')+'</div><div>'+tale(h,f)+'</div></div>';
  const side=deck.firstChild.lastChild,quiet=(t,fn)=>{const l=document.createElement('button');l.type='button';l.className='quiet';l.textContent=t;l.onclick=fn;side.appendChild(l);};
  side.appendChild(buttons([{id:1,label:big?'Fight for your freedom':'Fight',go:1}],climb));
  if(run.live)side.insertAdjacentHTML('beforeend','<p class="tip">This fight was cut off. It starts again with the same dice.</p>');
  if(said)quiet('How '+h.name+' fights',()=>open('<div class="top"><h2>'+esc(h.name)+'</h2></div>'+report(said,h)));
  side.insertAdjacentHTML('beforeend',buildBox(run));
  // the two of them, waiting
  stage.st.pace=1;stage.setup(E.createBout({tables:T,a:h,b:f,seed:1,ask:async()=>null}),f.sky);
}
// into the fight the run is on. Its dice belong to the run, so coming back after a crash is the same fight
function climb(){
  const run=save.run,h=R.goesIn(run),f=foeNow(run),c=run.stage==='endless'?null:R.CHAIN[run.at],me=everyone().find(x=>x.id===run.who)||run.h;
  run.live=true;keep();Sound.play('gong');fight({kind:'climb',me,h,foe:f,a:h,b:f,sky:f.sky,seed:R.fightSeed(run),big:!!c&&c.kind==='freedom',where:c&&c.kind==='freedom'?'The freedom fight':c?h.name+', '+R.RANKS[c.rank]:'The celebration: '+run.beaten+' beaten'});
}
// what an endless fighter is still carrying from the last one
function hurts(run){
  const k=run.carry,h=R.built(run);if(!k)return '';
  return '<div class="hurts">'+bodySvg({hp:k.nowHp,maxHp:h.maxHp,armour:k.armour})+'<p>'+(E.LOCS.some(l=>k.nowHp[l]<h.maxHp[l])?E.LOCS.filter(l=>k.nowHp[l]<h.maxHp[l]).map(l=>l+' '+k.nowHp[l]+'/'+h.maxHp[l]+(k.disabled.includes(l)?', useless':'')).join('. ')+'.':'Not a scratch.')+(k.fatigue?' '+T.fatigue[k.fatigue].name+'.':'')+' '+plural(k.luck,'Luck Point')+' left.</p></div>';
}
/* between fights: spend what the last one paid */
function shop(){
  const run=save.run,s=run.shop,c=R.CHAIN[run.at],last=run.at===R.LAST,left=s.items.filter((id,i)=>!s.sold.includes(i)&&R.price(id)<=run.bp).length;
  leave();screen('list','The shop');document.body.dataset.shop=1;G={back:menu};
  const KIND={stat:'Stat',trait:'Combat Style Trait',gamble:'Gamble',action:'Once a run'};
  deck.innerHTML='<div class="wrap shop">'+ladder(c.rank)+'<div class="purse"><h2><b>'+run.bp+'</b> blood points</h2></div>'+(last?'<p class="last"><b>This is your last chance to buy anything.</b> Your freedom fight is next. The shop never opens again after it, and what you have then is what you fight with until the end.</p>':'')+'<div class="stock"></div>'+buildBox(run)+'</div>';
  const box=deck.querySelector('.stock'),list=buttons(s.items.map((id,i)=>{const g=R.good(id),sold=s.sold.includes(i);return {id:i,label:esc(g.name),sub:'<i>'+KIND[g.kind]+'</i>'+esc(g.say),side:sold?'<small>bought</small>':R.price(id)+'<small>points</small>',off:sold||R.price(id)>run.bp};}),i=>{if(R.buy(run,i)){Sound.play('good');keep();shop();}});
  list.querySelectorAll('.opt').forEach((b,i)=>{if(s.sold.includes(i))b.classList.add('sold');});box.appendChild(list);
  box.appendChild(buttons([{id:1,label:'Show me something else',sub:'New stock.',side:R.COST.reroll+'<small>points</small>',off:run.bp<R.COST.reroll},{id:2,label:last?'To the freedom fight':'Next: '+esc(R.foeAt(run.at).name),sub:last&&left?'You can still afford something, and it is worth nothing after this.':run.bp?'What you don’t spend, you keep.':'',go:1}],i=>{if(i===1){if(R.reroll(run)){keep();shop();}return;}if(last&&left&&!shop.sure){shop.sure=true;return shopWarn();}closeShop();}));
  box.querySelectorAll('kbd').forEach(k=>k.remove());
}
const closeShop=()=>{shop.sure=false;save.run.shop=null;keep();road();};
function shopWarn(){open('<div class="top"><h2>You still have '+save.run.bp+' blood points</h2></div><p>They are worth nothing once you leave. The shop does not open again.</p>');$('#sheetBody').appendChild(buttons([{id:1,label:'Keep shopping',go:1},{id:2,label:'Go to the freedom fight'}],i=>{sheet.close();shop.sure=false;if(i===2)closeShop();}));}
/* out, and straight back in */
function freed(){
  const run=save.run;leave();screen('road','Freed');document.body.dataset.big=1;G={back:menu};
  deck.innerHTML='<div class="wrap road"><div class="full">'+ladder(5)+'</div><div><h2>You are free</h2><p class="lead">Congratulations. Nobody here has any claim on you now.</p><p>As a final thank you, the pits are holding a celebration in your honour. One more day on the sand, in front of everyone, against some easy opponents.</p>'
    +'<p class="goal"><b>Before you say yes:</b> they come in one after another, and nothing heals in between. No shop, either. You fight with the build you have until somebody finally drops you.</p></div><div></div></div>';
  const side=deck.firstChild.lastChild;side.innerHTML=buildBox(run);side.appendChild(buttons([{id:1,label:'Accept the honour',sub:'See how many you can take down.',go:1},{id:2,label:'Walk away free',sub:'The run ends here, and you won.'}],i=>{if(i===1){run.stage='endless';keep();road();}else{endRun();menu();}}));
  const f=P.stranger(1,E.rngFrom(1));stage.st.pace=1;stage.setup(E.createBout({tables:T,a:R.goesIn(run),b:f,seed:1,ask:async()=>null}),'finale');stage.cheer(1);
}

/* ---------- a bout ---------- */
let pend=null,log=[],stat=null,last=null,tape=null,film=null;
const paceOf=()=>save.set.pace;
async function fight(g){
  leave();G=g;g.watch=g.kind==='climb'?R.watcher(()=>B):null;const t=token,human2=g.kind==='versus';screen('fight',g.where);log=[];
  stat={...noTally(),fx:{},bouts:1};last=null;
  const alive=()=>{if(t!==token)throw new Error('left');};
  // what the replay needs: who went in, the seed, every choice made, and which blow was the last
  const sides={a:{...g.a,kind:'human'},b:{...g.b,kind:human2?'human':'ai'}};tape={g,sides:JSON.stringify(sides),asks:[],events:[],swing:-1,from:-1,last:-1};
  B=E.createBout({tables:T,...sides,seed:g.seed,
    ask:async(id,q)=>{alive();draws=0;const r=B.F[id].kind==='human'?await askHuman(id,q):await computerThinks(id,q);alive();tape.asks.push({v:JSON.stringify(r===undefined?null:r),draws});return r;},
    emit:async e=>{alive();note(e);taped(e);if(g.watch)g.watch.see(e);if(g.big&&/^(round|blow)$/.test(e.t))stage.cheer(1);await show(e);alive();}});
  stage.st.pace=paceOf()==='fast'?1.6:1;stage.st.topPad=0;stage.setup(B,g.sky,g.seed);hud();plates.className='';
  if(g.big)stage.cheer(1);
  deck.innerHTML='<p class="say">'+(g.big?'Everyone has come to see this one.':esc(g.b.name)+' is waiting.')+'</p>';
  try{const over=await B.run();alive();await hold(1500);alive();result(over);}
  catch(e){if(t===token){console.error(e);deck.innerHTML='<p class="say bad">Something broke in that bout. It is not your fault.</p>';deck.appendChild(buttons([{id:1,label:'Back to the gate',go:1}],menu));}}
}
async function computerThinks(id,q){if(q.k==='react'||q.k==='range')await stage.wait(200);return think(id,q);}
// the computer's own dice are counted, so that a replay can throw the same ones away
let draws=0;const think=(id,q)=>E.computer(B,id,q,()=>{draws++;return B.rnd();});
// what the report counts
function note(e){
  const t=stat;if((e.t==='blow'||e.t==='withdraw')&&e.lost>0)last={by:e.atk,lost:e.lost,loc:e.loc};
  if(e.t==='declare'&&e.id==='a')t.swings++;
  if(e.t==='compare'&&e.def==='a'){t.asked++;if(e.dr&&(e.evaded||e.reaction==='parry'&&e.dr.grade>=2)||e.ar.grade<2)t.stopped++;}
  if(e.t==='defend'&&e.id==='a'&&e.noAp)t.caught++;
  if(e.t==='effect'&&e.id==='a'&&e.fx)t.fx[e.fx]=(t.fx[e.fx]||0)+1;
  if(e.t==='blow'){if(e.atk==='a'){if(!/^(miss|fumble|evaded|threat)$/.test(e.outcome))t.landed++;t.dealt+=e.lost;t.eaten+=e.blocked+e.absorbed;}else{t.took+=e.lost;t.saved+=e.absorbed;}}
  if(e.t==='withdraw'){if(e.atk==='a')t.dealt+=e.lost;else t.took+=e.lost;}
  const line=words(e);if(line)log.push({t:e.t,line,rule:e.rule||null});
}
const N=id=>B.F[id].name,rolled=r=>r.roll+' against '+r.pct+'%: '+r.name;
function words(e){
  switch(e.t){
    case 'start':return 'Initiative: '+N('a')+' '+e.init.a+', '+N('b')+' '+e.init.b+'.';
    case 'round':return 'Round '+e.n;
    case 'roll':return N(e.id)+', '+e.label.toLowerCase()+': '+rolled(e)+(e.why?' (harder: '+e.why+')':'')+(e.again?', rerolled':'')+'.';
    case 'defend':return e.how==='none'?N(e.id)+(e.noAp?' has no actions left to defend with.':' does not defend.'):null;
    case 'compare':return e.won?N(e.won>0?e.atk:e.def)+' wins '+plural(Math.abs(e.won),'Special Effect')+'.':'No Special Effects.';
    case 'oppose':return N(e.id)+' resists with '+e.label+': '+rolled(e)+', against '+e.against.roll+' ('+e.against.name+'). '+(e.wins?'Holds: ':'Fails: ')+e.why+'.';
    case 'check':return N(e.id)+', '+e.label+': '+rolled(e)+'.';
    case 'contest':return N(e.a.id)+' '+e.a.label+' '+rolled(e.a)+'; '+N(e.b.id)+' '+e.b.label+' '+rolled(e.b)+'. '+cap(e.why)+'.';
    case 'ledger':return e.weapon+': '+e.damage+' damage'+(e.blocked?', '+e.blocked+' stopped by the '+(e.by==='ward'?'ward':'parry'):'')+(e.absorbed?', '+e.absorbed+' by armour':'')+(e.sunder?', '+e.sunder+' armour destroyed':'')+'. '+e.wound+' to the '+e.loc+'.'+(e.why?' '+e.why:'');
    case 'end':return e.reason;
    default:return e.say||null;
  }
}

/* ---------- telling it ---------- */
// Teach me: the important beats wait for a click or Space. Flow and Fast go on by themselves; a click hurries them.
function hold(ms,key){
  const t=token;return new Promise((res,rej)=>{
    const wait=key&&paceOf()==='learn';let done=false;const go=()=>{if(done)return;done=true;hurry.hidden=true;hurry.onclick=null;t===token?res():rej(new Error('left'));};
    hurry.hidden=false;hurry.innerHTML=wait?'<span><kbd>Space</kbd>Go on</span>':'<span class="sr">Hurry</span>';hurry.style.opacity=wait?1:0;hurry.onclick=go;
    if(!wait)stage.wait(ms).then(go,()=>{if(!done){done=true;hurry.hidden=true;rej(new Error('left'));}});else if(window.PIT_AUTO)go();
  });
}
const say=(text,rule,tone)=>{deck.innerHTML='<p class="say'+(tone==='bad'?' bad':'')+'">'+esc(text)+(rule?'<small>'+esc(rule)+'</small>':'')+'</p>';deck.scrollTop=0;};
function rail(o){
  const crit=Math.max(0,Math.ceil(o.pct/10)),win=Math.max(crit,Math.min(95,Math.max(o.pct>0?5:0,o.pct))),bad=o.pct>100?100:99;
  const d=document.createElement('div');d.className='rail';
  d.innerHTML='<p>'+esc(N(o.id))+' · '+esc(o.label)+' '+o.pct+'%'+(o.why?' <small>was '+o.base+'%: '+esc(o.why)+'</small>':'')+'</p><output>–</output><div class="track"><i class="c" style="width:'+crit+'%"></i><i class="s" style="width:'+(win-crit)+'%"></i><i class="f" style="width:'+(bad-1-win)+'%"></i><i class="x" style="width:'+(101-bad)+'%"></i>'
    +(o.mark?'<u style="left:'+o.mark+'%"></u>':'')+'<b style="left:50%;opacity:0"></b></div>';
  return d;
}
// Dice are thrown where everyone can see them, and nothing is said until they have stopped.
const quick=()=>window.PIT_AUTO===true||matchMedia('(prefers-reduced-motion: reduce)').matches,sideOf=id=>id==='a'?-1:1;
const toss=(list,side)=>{Sound.wake();return dice.toss(list,side,ms=>stage.wait(ms),quick());};
async function spin(d,o){
  const out=d.querySelector('output'),pin=d.querySelector('b');
  await toss(dice.percent(o.roll,o.id),sideOf(o.id));
  out.innerHTML=(o.roll===100?'00':String(o.roll).padStart(2,'0'))+'<small>'+o.name+'</small>';out.style.color=o.grade===3?'var(--you)':'';pin.style.opacity=1;pin.style.left=o.roll+'%';Sound.play(o.grade>=2?'good':o.grade===0?'bad':'land');
}
const clear=()=>{rails.innerHTML='';dice.clear();room();};
const room=()=>{const r=rails.getBoundingClientRect(),c=$('#scene').getBoundingClientRect();stage.st.topPad=r.height&&r.top<c.bottom?Math.min(r.bottom-c.top+10,c.height*.5):0;};
function verdict(html){const v=document.createElement('p');v.className='verdict';v.innerHTML=html;rails.appendChild(v);room();}
async function show(e){
  switch(e.t){
    case 'start':say('Both roll a d10 for Initiative.');await Promise.all(['a','b'].map(id=>toss([{sides:10,value:e.rolls[id],tint:id}],sideOf(id))));say((e.first?N(e.first)+' goes first.':'A tie: they move together.')+' Initiative '+e.init.a+' against '+e.init.b+'.','Core p.90: d10 plus the average of INT and DEX, less armour');await hold(1700,G.kind==='climb'&&!!save.run&&save.run.at===0);break;
    case 'round':hud();if(e.n>1){say('Round '+e.n+'. Everyone gets their Action Points back.');await hold(900);}break;
    case 'turn':clear();for(const p of plates.children)p.classList.toggle('now',p.dataset.id===e.id);if(B.F[e.id].kind==='ai'){say(N(e.id)+' is choosing.');await stage.wait(260);}break;
    case 'declare':clear();hud();say(N(e.id)+(e.again?' strikes again at once!':e.remise?' strikes again before they can move!':e.intercept?' swings as they move!':e.tool==='shield'?(B.F[e.id].off?' strikes with the '+B.offName(B.F[e.id])+'.':' swings the shield.'):e.vsWeapon?' can only reach the weapon, and swings at it.':' attacks.'));await stage.event(e);break;
    case 'defend':hud();if(e.how==='none'){if(e.noAp){say(N(e.id)+' has no actions left. Nothing stops this but the dice.');await hold(700);}}else{say(N(e.id)+({parry:e.cross?' crosses both weapons.':' parries.',shield:B.F[e.id].off?' parries with the '+B.offName(B.F[e.id])+'.':' brings the shield across.',evade:' throws themselves out of the way.'}[e.how]));await stage.event(e);}break;
    case 'roll':{if(e.kind==='attack'&&!e.again)clear();if(e.again){rails.lastElementChild?.remove();dice.drop();}const d=rail(e);rails.appendChild(d);room();await spin(d,e);await stage.wait(160);break;}
    case 'compare':{
      if(!e.dr&&e.ar.grade>=2){verdict('Nobody defends, which counts as a failure'+(e.won?': <em>'+plural(e.won,'Special Effect')+' for '+esc(N(e.atk))+'</em>':''));}
      else if(!e.dr)verdict('It never came close.');
      else verdict(compareWords(e));
      stage.cheer(e.won?.4:.1);await hold(e.won?1500:1000,!!(e.won||e.dr));break;}
    case 'effect':if(e.dice){clear();await toss(e.dice.map(x=>({tint:'hurt',...x})),0);}say(e.say,e.rule||bookRule(e.fx));Sound.play('good');hud();await hold(1000);break;
    case 'luck':hud();say(e.say,e.rule);Sound.play('good');await hold(900);break;
    case 'oppose':{clear();const d=rail({...e,why:e.whyHard,mark:e.against.roll});rails.appendChild(d);room();say(N(e.id)+' has to beat the '+e.against.name.toLowerCase()+' of '+e.against.roll+' that did this.',e.rule);await spin(d,e);
      verdict((e.wins?'Resisted: ':'<em>Not enough: </em>')+esc(e.why));await hold(1600,true);break;}
    case 'check':{clear();const d=rail({...e,why:e.whyHard});rails.appendChild(d);room();say(N(e.id)+': '+e.label+'.',e.rule);await spin(d,e);await hold(1000);clear();break;}
    case 'contest':{clear();for(const s of [e.a,e.b]){const d=rail(s);rails.appendChild(d);room();await spin(d,s);}say(cap(e.why)+'.',e.rule);verdict((e.wins?esc(N(e.a.id))+' does it: ':esc(N(e.a.id))+' does not manage it: ')+esc(e.why));await hold(1500,true);clear();break;}
    case 'ledger':await ledger(e);break;
    case 'say':if(e.dice){clear();await toss(e.dice.map(x=>({tint:'hurt',...x})),0);}say(e.say,e.rule,e.tone);hud();await hold(1300,e.tone==='bad');break;
    case 'move':clear();hud();say(e.say,e.rule);await stage.wait(300);break;
    case 'blow':clear();if(e.dice){say('How hard it hits the weapon.');await toss(e.dice.map(x=>({tint:'hurt',...x})),0);dice.clear();}say(blowWords(e));await stage.event(e);hud();if(e.outcome!=='miss'||e.defend!=='none')await stage.wait(260);break;
    case 'withdraw':case 'trip':clear();await stage.event(e);hud();break;
    case 'state':if(e.say)say(e.say);await stage.event(e);hud();break;
    case 'end':clear();hud();await stage.event(e);say(e.reason);break;
  }
}
let landed=null;stage.onContact(()=>{hud();if(landed)landed();});
const FLURRY=['flurry','Attack again straight after this one, for another action.','You have actions to burn and they do not.','p.97'];
const bookOf=id=>id==='flurry'?FLURRY:P.BOOK.find(b=>b[0]===id),bookRule=id=>{const b=bookOf(id);return b?'Core '+b[3]:null;};
const compareWords=e=>{const w=e.won>0?e.atk:e.def,l=e.won>0?e.def:e.atk,g=id=>(id===e.atk?e.ar:e.dr).name;
  return e.won?esc(g(w))+' over '+esc(g(l)).toLowerCase()+': <em>'+esc(N(w))+' picks '+plural(Math.abs(e.won),'Special Effect')+'</em>':e.ar.grade<2&&e.dr.grade<2?'Both failed. Nobody gains anything.':'Same result, so no Special Effects.';};
const blowWords=e=>{const a=N(e.atk),d=N(e.def);return {miss:a+' misses.',fumble:a+' fumbles!',evaded:d+' is not there any more.'+(e.stays?' Still standing, too.':' (And is on the ground.)'),weapon:'The blow lands on '+d+"'s weapon.",threat:d+' has a blade in the face.',zero:'It lands, and does nothing.',
  armour:'The armour takes it.','full-parry':d+' stops it cold.','full-ward':"It hits the shield. That is what it's there for."}[e.outcome]||(e.lost?e.lost+' to the '+e.loc+'.':'');};
async function ledger(e){
  clear();const D=e.dice;say(e.roll?'Where it lands, and how hard.':'How hard it lands.');
  await toss([...(e.roll?[{sides:20,value:e.roll,tint:'where'}]:[]),...D.sets.flat().map(v=>({sides:D.sides,value:v,tint:'hurt'})),...D.mods.map(m=>({...m,tint:e.atk}))],0);
  const box=document.createElement('div');box.className='sum';const L=[];
  if(e.roll)L.push([e.roll,'d20: '+e.loc]);else L.push(['◎','chosen: '+e.loc]);
  const s=e.dice.sets[e.dice.best];L.push([s.join('+')+(e.dice.bonus?'+'+e.dice.bonus:''),e.dice.sets.length>1?'best of two':'weapon']);if(e.dice.mv)L.push([(e.dice.mv>0?'+':'−')+Math.abs(e.dice.mv),'strength '+e.dice.mod]);
  if(e.blocked||e.why)L.push(['−'+e.blocked,e.by==='ward'?'shield ward':'parry']);if(e.bypass)L.push(['0','armour bypassed']);else if(e.sunder)L.push(['−'+e.sunder,'armour, gone']);else if(e.armour)L.push(['−'+e.absorbed,'armour '+e.armour]);
  box.innerHTML='<ol>'+L.map(x=>'<li>'+x[0]+'<small>'+esc(x[1])+'</small></li>').join('')+'<li class="'+(e.wound?'thru':'none')+'">'+e.wound+'<small>gets through</small></li></ol>';
  rails.appendChild(box);room();Sound.play('land');
  say(e.wound?e.wound+' to '+N(e.def)+"'s "+e.loc+': '+e.before+' Hit Points down to '+(e.before-e.wound)+'.':'Nothing gets through.',e.why||(e.ward?'The shield was covering that location (Core p.105).':'Core pp.109-110'));
  if(e.why&&!e.blocked)deck.insertAdjacentHTML('beforeend','<p class="tip">The parry worked. It was just too small.</p>');
  await hold(1900,true);
}
/* ---------- the plates ---------- */
function chips(f){
  const c=[];if(f.prone)c.push('Prone');if(f.bleeding)c.push('!Bleeding');if(f.disarmed||f.guard.hp<=0)c.push('No weapon');if(f.stuck)c.push('Weapon stuck');if(f.pinned)c.push(cap(f.pinned==='shield'?B.offName(f):f.pinned)+' pinned');if(B.caught(f))c.push('Tangled');
  if(f.blinded)c.push('Blinded');if(Object.keys(f.stunned).length)c.push('Stunned');if(B.barred(f))c.push('Can’t attack');if(f.fatigue)c.push(T.fatigue[f.fatigue].name);
  const r=B.reach();if(r.active&&!B.S.apart)c.push(B.cramped(f)?'Boxed in':!B.reachesBody(f)?'Held off':'');return c.filter(Boolean);
}
function hud(){
  if(!B)return;const now=plates.querySelector('.now')?.dataset.id;
  plates.innerHTML=['a','b'].map(id=>{const f=B.F[id],c=chips(f),pip=(n,m,k)=>Array.from({length:Math.max(n,m)},(_,i)=>'<i class="'+(i<n?'on ':'')+k+'"></i>').join('');
    return '<button type="button" class="plate '+id+(now===id?' now':'')+'" data-id="'+id+'" aria-label="'+esc(f.name)+', '+plural(f.ap,'action')+' left. Details">'+bodySvg(f)+'<div><strong>'+esc(f.name)+'</strong><div class="pips">'+pip(f.ap,f.apMax,'')+(f.luckMax?'<s></s>'+pip(f.luck,f.luckMax,'l'):'')+'</div><div class="chips">'+(c.length?c.map(x=>x[0]==='!'?'<span class="hurt">'+esc(x.slice(1))+'</span>':'<span>'+esc(x)+'</span>').join(''):'<span class="ok">'+esc(B.W(f).name+(f.off&&B.sh(f)?' and '+B.offName(f):''))+'</span>')+'</div></div></button>';}).join('');
  for(const p of plates.children)p.onclick=()=>details(p.dataset.id);
}
function details(id){
  const f=B.F[id],w=B.W(f),s=B.sh(f),mod=CR.damageModifier(f.str+f.siz).label;
  open('<div class="top"><h2>'+esc(f.name)+'</h2></div><p><b>'+w.name+':</b> '+w.dmg+' '+mod+', Size '+CR.SIZE_NAMES[w.size]+', Reach '+CR.REACH_NAMES[w.reach]+', '+f.guard.ap+' Armour and '+f.guard.hp+' Hit Points of its own.</p>'+(s&&s.off?'<p><b>Off hand, '+s.name.toLowerCase()+':</b> '+s.dmg+' '+mod+', Size '+CR.SIZE_NAMES[s.size]+', Reach '+CR.REACH_NAMES[s.reach]+'.</p>':s?'<p><b>'+s.name+' shield:</b> Size '+CR.SIZE_NAMES[s.size]+', wards '+s.cover+' locations.</p>':'')
    +'<p>Combat Style '+f.skill+'%, Evade '+f.evade+'%, Brawn '+f.brawn+'%, Endurance '+f.endurance+'%, Willpower '+f.willpower+'%. SIZ '+f.siz+'.</p>'+traitList(f)
    +'<table class="locs"><tr><th>d20</th><th>Hit Points</th><th>Armour</th></tr>'+CR.hitLocationRanges().reverse().map(([r,l])=>'<tr><td>'+r+' '+l+(f.ward.includes(l)?' (warded)':'')+'</td><td>'+f.hp[l]+' of '+f.maxHp[l]+'</td><td>'+f.armour[l]+'</td></tr>').join('')+'</table>'
    +'<p style="margin-top:10px">At 0 a location has a Serious Wound. At minus its full Hit Points it is a Major Wound, and that ends the fight.</p>');
}

/* ---------- your choices ---------- */
// how often a resisting roll of pct% beats a roll already made
function odds(pct,against){let w=0;for(let r=1;r<=100;r++)if(CR.opposedWins({grade:CR.GRADE_VALUE[CR.gradeAttempt(r,pct)],roll:r},against))w++;return w;}
const chance=(pct,test)=>{let n=0;for(let r=1;r<=100;r++)if(test(CR.GRADE_VALUE[CR.gradeAttempt(r,pct)],r))n++;return n;};
function put(head,sub,tip,list,on,extra){
  deck.innerHTML='<p class="say">'+head+(sub?'<small>'+sub+'</small>':'')+'</p>'+(tip&&save.set.coach?'<p class="tip">'+tip+'</p>':'');if(extra)deck.appendChild(extra);if(list)deck.appendChild(buttons(list,on));deck.scrollTop=0;
}
function askHuman(id,q){
  const t=token,f=B.F[id],d=B.other(f),two=G.kind==='versus',who=two?esc(f.name)+': ':'';
  if(window.PIT_AUTO)return Promise.resolve(think(id,q));
  hud();for(const p of plates.children)p.classList.toggle('now',p.dataset.id===id);
  return new Promise((res,rej)=>{
    const done=v=>{if(t!==token)return rej(new Error('left'));Sound.wake();Sound.play('pick');deck.innerHTML='<p class="say">…</p>';res(v);};
    ({turn:askTurn,react:askReact,effect:askEffect,loc:askLoc,ward:askWard,range:askRange,luck:askLuck,mitigate:askMitigate,impale:askImpale,pin:askPin,watch:askWatch,back:askBack,smash:askSmash,riposte:askRiposte}[q.k])(q,f,d,done,who);
  });
}
function askTurn(q,f,d,done,who){
  clear();const r=B.reach(),left=plural(f.ap,'action')+' left this round, '+esc(d.name)+' has '+d.ap+'.';let tip='';
  const has=x=>q.opts.some(o=>o.id===x),at=q.opts.find(o=>o.id==='attack');
  if(f.prone&&has('stand'))tip='On the ground your Combat Style and Evade are halved. Getting up costs an action and a contest.';
  else if(at&&at.vsWeapon)tip='Their reach is keeping you off. From out here you can only hit the weapon. Get inside.';
  else if(at&&at.cramped)tip='They are inside your reach. You cannot parry with it, and you hit for 1d3+1. Make some room.';
  else if(f.stuck)tip='Your weapon is still in them. Pulling it out does half its damage again, and armour does not help.';
  else if(B.barred(f))tip='You cannot attack this turn. Holding saves the action so you can still defend with it.';
  else if(d.ap<1&&at)tip='They have nothing left. Whatever you throw now, nobody is stopping it.';
  else if(at&&f.ap===1&&d.ap>0)tip='This is your last action. Swing, and you cannot parry what comes back.';
  else if(d.prone&&at)tip='They are on the ground, fighting at half skill. Do not let them up.';
  else if(d.lodged.length)tip='The weapon stuck in them makes everything they do harder.';
  const sub={attack:o=>o.vsWeapon?'At the '+B.W(d).name.toLowerCase()+', not the body.':o.cramped?'Cramped: 1d3+1 with the haft.':(o.why?cap(o.why)+' makes it harder.':'With your '+B.W(f).name.toLowerCase()+'.'),shield:()=>f.off?B.sh(f).dmg+', and '+CR.SIZE_NAMES[B.sh(f).size]+'. It reaches in close, where a long weapon cannot.':B.sh(f).dmg+' with the '+B.sh(f).name.toLowerCase()+'.',
    close:()=>'Past the point, where their '+B.W(d).name.toLowerCase()+' is just a stick.',open:()=>'Back to where your '+B.W(f).name.toLowerCase()+' works.',stand:()=>'They will try to keep you down.',pull:()=>'A contest of Brawn. If it comes out, it hurts.',apart:o=>o.sure?'Cautious Fighter: nobody can stop you.':'Step out of the fight. They may swing as you go.',
    ward:()=>'Free. It covers '+plural(B.sh(f).cover,'location')+' until you parry or strike with it.',hold:()=>'Do nothing now. Keep the action to defend with.',unpin:()=>'A contest of Brawn.',untangle:()=>'A contest of Brawn.',yank:()=>'They resist, or go down.',
    pickup:()=>f.recovering?'One more action and it is back in play.':'Two actions: pick it up, then ready it.',draw:()=>'Ready at once. Your other weapon stays where it fell.',letgo:()=>'Leave it in them.',engage:()=>B.S.metres>3?'Costs an action.':'Free.',wait:()=>'Lose an action and stay where you are.'};
  const order=['attack','close','open','stand','shield','pull','yank','unpin','untangle','pickup','draw','letgo','engage','hold','apart','ward','wait'],list=q.opts.slice().sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
  put(who+'Your move.',left,tip,list.map((o,i)=>({id:o.id,label:o.label,sub:sub[o.id]?esc(sub[o.id](o)):'',side:(o.pct!=null?o.pct+'%':'')+'<small>'+(o.cost?'1 action':'free')+'</small>',go:i===0})),done);
  const y=document.createElement('button');y.type='button';y.className='quiet';y.textContent='Yield';y.onclick=()=>{if(y.dataset.sure)return done('yield');y.dataset.sure=1;y.textContent='Really yield? Click again';};deck.appendChild(y);
}
function askReact(q,f,d,done,who){
  const p=q.p,hit=p.ar.grade>=2,S=CR.SIZE_NAMES;
  const stop=x=>{const n=x.size-x.guard;return n<=0?'stops all of it':n===1?'stops half ('+S[x.size]+' against '+S[x.guard]+')':'stops none of it ('+S[x.size]+' against '+S[x.guard]+')';};
  const list=[];for(const o of q.opts){
    if(o.id==='none'){list.push({id:'none',label:hit?'Take it':'Let it go by',sub:hit?'It lands, and '+esc(d.name)+' picks '+plural(Math.max(1,CR.effectsWon(p.ar.name,'failure')),'Special Effect')+'. You keep the action.':'It misses anyway. You keep the action.',side:'<small>free</small>'});continue;}
    const eff=chance(o.pct,g=>CR.effectsWon(E.GRADE[g],p.ar.name)>0);
    if(o.id==='evade')list.push({id:'evade',label:'Evade',sub:(hit?'Gets you clear, whatever the weapon. ':eff+'% to win a Special Effect. ')+(f.prone?'You are already on the ground.':B.has(f,'Daredevil')?'Daredevil keeps you on your feet.':'You end up on the ground.'),side:(hit?odds(o.pct,p.ar):o.pct)+'%<small>1 action</small>'});
    else{const w=o.id==='shield'?B.sh(f):B.W(f);list.push({id:o.id,label:o.id==='cross'?'Parry with both, crossed':'Parry with the '+esc(w.name.toLowerCase()),sub:hit?'If it works it '+stop(B.meet(p,o.id==='parry'?'weapon':o.id))+'.':eff+'% to win a Special Effect off their mistake.',side:o.pct+'%<small>1 action</small>'});}
  }
  if(q.canLuck)list.unshift({id:'luck',label:'Spend a Luck Point',sub:'Find one more action, and defend with it.',side:f.luck+'<small>left</small>'});
  const tip=!hit?'Their swing already failed. Parrying it is how you win a Special Effect for free, if you can spare the action.':p.ar.grade===3?'A critical. If you do nothing they pick two Special Effects. Even a plain success cuts that to one.':f.ap<1?'':'If you parry and succeed they get no Special Effect, even if the damage comes through.';
  list[0].go=1;put(who+esc(d.name)+(p.ar.grade===0?' fumbles.':hit?p.ar.grade===3?' lands a critical!':' is on target.':' is missing you.'),'You have '+plural(f.ap,'action')+' left.',tip,list,done);
}
const RESIST={trip:f=>Math.max(...CR.tripResistSkills(f.acrobatics>0).map(k=>B.plain(f,k).pct)),compel:f=>B.willOf(f).pct,bleed:f=>B.plain(f,'endurance').pct,stun:f=>B.plain(f,'endurance').pct,
  disarm:(f,q)=>B.disarmOf(q.p).pct,blind:f=>B.evadeOf(f).pct};
function askEffect(q,f,d,done,who){
  clear();
  const origin=q.p.owner===q.p.atk?q.p.ar:q.p.dr,sure=q.p.force;
  const toWork=id=>{const r=RESIST[id];return r?sure?100:100-odds(CR.opposedTargets(r(d,q),origin.raw??origin.pct).a,origin):null;};
  const advice=window.PitAdvice.advise(B,f.id,q,toWork),best=advice.map(x=>x.id),why=Object.fromEntries(advice.map(x=>[x.id,x.why]));
  const row=(id,go)=>{const b=bookOf(id),o=toWork(id);return {id,go,label:esc(CR.specialEffect(id).name),sub:esc(b[1]),side:o==null?'':o+'%<small>to work</small>'};};
  let all=false;const draw=()=>{const list=all?best:best.slice(0,3);put(who+(q.left>1?'Pick '+q.left+' Special Effects.':'Pick a Special Effect.'),(q.p.owner===q.p.atk?'Your attack was the better roll.':'Your defence was the better roll.')+' Core pp.94-101.','Best now: <b>'+esc(CR.specialEffect(best[0]).name)+'</b>. '+esc(why[best[0]]),list.map((id,i)=>row(id,i===0)),done);
    if(!all&&best.length>3){const m=document.createElement('button');m.type='button';m.className='quiet';m.textContent='Show all '+best.length;m.onclick=()=>{all=true;draw();};deck.appendChild(m);}};draw();
}
function bodyPick(f,list,note,on,sel){
  const w=document.createElement('div');w.className='body';w.innerHTML=bodySvg(f,true)+'<div class="opts"></div>';const box=w.lastChild;
  for(const l of list){const b=document.createElement('button');b.type='button';b.className='opt'+(sel&&sel.includes(l)?' on':'');b.innerHTML='<b>'+l+'</b><span><small>'+note(l)+'</small></span>';b.onclick=()=>on(l);box.appendChild(b);}
  for(const z of w.querySelectorAll('[data-loc]'))z.onclick=()=>on(z.dataset.loc);return w;
}
function askLoc(q,f,d,done,who){put(who+'Where?','Look for bare skin, or something already bleeding.','A Serious Wound to the head, chest or belly can put them out. A leg puts them down. A weapon arm drops the weapon.',null,null,
  bodyPick(d,E.LOCS,l=>'armour '+d.armour[l]+' · '+d.hp[l]+'/'+d.maxHp[l]+(d.ward.includes(l)?' · warded':''),done));}
function askWard(q,f,d,done,who){let sel=(q.now||[]).slice(0,q.n);const draw=()=>{put(who+'What should the shield cover?',sel.length+' of '+q.n+' chosen.','The ward blocks like a parry, by Size, without a roll. The places it covers must be next to each other, and it drops when the shield parries or strikes.',null,null,bodyPick(f,E.LOCS,l=>'armour '+f.armour[l]+' · '+f.hp[l]+'/'+f.maxHp[l],l=>{if(sel.includes(l)){const left=sel.filter(x=>x!==l);sel=left.length?E.joinedTo(left[0],left):[];}else{const more=E.joinedTo(l,[...sel,l]);sel=more.length>q.n?E.joinedTo(l,more.slice(-q.n)):more;}draw();},sel));deck.appendChild(buttons([{id:1,label:'Set the ward',go:1}],()=>done(sel)));};draw();}
function askRange(q,f,d,done,who){const o=x=>q.opts.find(y=>y.id===x);put(who+esc(d.name)+(q.to==='short'?' is trying to get inside.':q.to==='long'?' is trying to get some distance.':' is trying to break away.'),'You have '+plural(f.ap,'action')+' left.',q.to==='apart'?'':'Swinging at them can hurt, but they make the move either way. Only Evade can stop it.',
  [o('intercept')&&{id:'intercept',label:'Swing as they move',sub:'A free shot at them. They still get there.',side:o('intercept').pct+'%<small>1 action</small>',go:1},o('oppose')&&{id:'oppose',label:'Stay with them',sub:'Evade against Evade. Win, and nothing changes.',side:o('oppose').pct+'%<small>1 action</small>'},{id:'permit',label:'Let them',sub:'Keep the action.',side:'<small>free</small>'}].filter(Boolean),done);}
function askLuck(q,f,d,done,who){const own=q.for==='own';put(who+(own?'That '+esc(q.label.toLowerCase())+' '+(q.roll.grade===0?'was a fumble':q.roll.grade===1?'failed':'was not enough')+'. Spend a Luck Point?':esc(d.name)+' rolled a critical. Spend a Luck Point?'),plural(f.luck,'Luck Point')+' left. Core p.81: one per action.','',
  [{id:'yes',label:own?'Roll it again':'Make them roll again',side:f.luck+'<small>left</small>',go:q.roll.grade===0||!own},{id:'no',label:'Let it stand'}],done);}
function askMitigate(q,f,d,done,who){put(who+'That is a Major Wound to the '+q.loc+'. It ends the fight.',plural(f.luck,'Luck Point')+' left. Core p.81.','One Luck Point turns it into a Serious Wound. You will still have to get through an Endurance roll.',[{id:'yes',label:'Not like this',sub:'Spend a Luck Point.',go:1},{id:'no',label:'Go down swinging'}],done);}
function askImpale(q,f,d,done,who){put(who+'Your '+esc(q.weapon.toLowerCase())+' is stuck in the '+q.loc+'.','Core p.97',f.side?'You have a '+esc(T.W[f.side].name.toLowerCase())+' on your belt.':'You have nothing else to fight with.',[{id:'keep',label:'Keep hold of it',sub:'You cannot attack or parry with it until it is out. Pulling it out does half its damage again.',go:1},{id:'leave',label:'Leave it in',sub:'Your hand is free. While it stays empty and you are close, you can grab it again and pull.'}],done);}
function askPin(q,f,d,done,who){put(who+'Pin what?','','',q.list.map((x,i)=>({id:x,label:'The '+(x==='shield'?B.sh(d).name.toLowerCase()+(d.off?'':' shield'):B.W(d).name.toLowerCase()),go:i===0})),done);}
function askSmash(q,f,d,done,who){put(who+'Hit which one?','Shield Splitter: against the shield you roll damage twice and keep the better.','A split shield stops parrying and stops covering them.',[{id:'shield',label:'The '+esc(B.sh(d).name.toLowerCase())+' shield',sub:d.shieldGuard.ap+' armour, '+d.shieldGuard.hp+' Hit Points left.',go:1},{id:'weapon',label:'The '+esc(B.W(d).name.toLowerCase()),sub:d.guard.ap+' armour, '+d.guard.hp+' Hit Points left.'}],done);}
function askRiposte(q,f,d,done,who){clear();put(who+'Strike back at once?','Flurry: you parried with the shield, so your '+esc(B.W(f).name.toLowerCase())+' can follow. You have '+plural(f.ap,'action')+' left.','',[{id:'yes',label:'Strike',side:B.styleOf(f,'weapon',true).pct+'%<small>1 action</small>',go:1},{id:'no',label:'Save the action'}],done);}
function askWatch(q,f,d,done,who){put(who+'What will they try?','Name an effect. If they pick it against you, yours happens instead.','',q.list.map(x=>({id:x,label:esc(CR.specialEffect(x).name)})),done);}
function askBack(q,f,d,done,who){put(who+'And what do they get instead?','It works without a roll.','',q.list.map((x,i)=>({id:x,label:esc(CR.specialEffect(x).name),go:i===0})),done);}

/* ---------- the replay (owner, 2026-12-26) ---------- */
// The same bout run again from its seed and its choices, with nothing on screen but the two of them.
const mark=e=>[e.t,e.id||e.atk||'',e.outcome||e.fx||e.how||'',e.roll||0,e.lost||0].join();
function taped(e){
  const n=tape.events.push(mark(e))-1;if(e.t==='declare')tape.swing=n;
  if(e.t==='blow'||e.t==='withdraw'){tape.last=n;tape.from=e.t==='blow'?tape.swing:n;}
}
const EASY=.82;                                      // slow enough to follow every swing
async function watch(){
  if(!tape||document.body.dataset.film)return;
  const T_=tape,g=T_.g,kept=[...deck.childNodes],how=document.body.dataset.ended,my=++token,seen=[];let i=0,skipping=false,shut=false,paused=false;
  const alive=()=>{if(my!==token)throw new Error('left');},quiet=v=>Sound.set(v?false:save.set.sound),pace=k=>{stage.st.pace=k;};
  stage.leave();stage.start();dice.reset();rails.innerHTML='';hurry.hidden=true;delete document.body.dataset.ended;document.body.dataset.film=1;
  // back to the result at once; behind it the picture runs on to where the fight ended
  const shutIt=()=>{if(shut)return;shut=true;film=null;delete document.body.dataset.film;document.body.dataset.ended=how;stage.st.topPad=24;stage.st.linger=false;deck.replaceChildren(...kept);deck.scrollTop=0;};
  deck.innerHTML='<div class="film"><p class="say" id="cue"></p></div>';const box=deck.firstChild,btn=(html,fn)=>{const b=document.createElement('button');b.type='button';b.className='opt';b.innerHTML='<b>'+html+'</b>';b.onclick=()=>{fn();b.blur();};box.appendChild(b);return b;};
  // one line for each attack, written as it lands: who swung, what the other did, what came of it, and both rolls
  const cue=(text,small)=>{if(!shut)$('#cue').innerHTML=esc(text)+(small?'<small>'+esc(small)+'</small>':'');};
  let said='',rolls={},fx=[];const tellIt=()=>cue(said,['Round '+B.S.round,...Object.values(rolls),...fx].join(' · '));
  const outcome=e=>(/^(parry|shield)$/.test(e.defend)&&e.defGrade<2&&/^(wound|armour|zero)$/.test(e.outcome)?'It fails. ':'')+result_(e),result_=e=>/^full/.test(e.outcome)?'Stopped dead.':e.outcome==='evaded'?'It misses.':/^partial/.test(e.outcome)&&e.lost?'Half stopped, and '+e.lost+' still goes into the '+e.loc+'.':e.lost?e.lost+' to the '+e.loc+'.':blowWords(e);
  const pauseB=btn('<kbd>Space</kbd>Pause',()=>film.pause()),skipB=btn('Skip to the finish',()=>{skipping=true;quiet(true);pace(24);if(paused)film.pause();skipB.disabled=true;});btn('Back to the result',()=>film.quit());
  film={pause(){paused=!paused;pauseB.firstChild.innerHTML='<kbd>Space</kbd>'+(paused?'Play':'Pause');stage[paused?'stop':'start']();},quit(){if(paused)film.pause();quiet(true);shutIt();pace(40);}};
  const F=JSON.parse(T_.sides);
  B=E.createBout({tables:T,...F,seed:g.seed,ask:async()=>{alive();const a=T_.asks[i++];for(let k=0;k<a.draws;k++)B.rnd();return JSON.parse(a.v);},emit:async e=>{
    alive();const n=seen.push(mark(e))-1;
    if(n===T_.from){if(skipping&&!shut){skipping=false;quiet(false);pace(EASY);}skipB.disabled=true;}
    if(e.t==='declare'){said=N(e.id)+(e.tool==='shield'?(B.F[e.id].off?' strikes with the '+B.offName(B.F[e.id])+'.':' swings the shield.'):e.vsWeapon?' swings at the weapon.':' attacks.');rolls={};fx=[];}
    else if(e.t==='roll'){rolls[e.id]=N(e.id)+' '+e.roll+' of '+e.pct+'%, '+e.name.toLowerCase();}
    else if(e.t==='defend'){said+=' '+N(e.id)+({parry:' goes to parry.',shield:B.F[e.id].off?' goes to parry.':' goes to block.',evade:' tries to dive clear.'}[e.how]||(e.noAp?' has no actions left to defend with.':' does not defend.'));}
    else if(e.t==='effect'&&e.name){fx.push(N(e.id)+': '+e.name);}
    else if(e.t==='move'||e.t==='state'&&e.say)cue(e.say,'Round '+B.S.round);
    else if(e.t==='withdraw')cue(N(e.atk)+' pulls the weapon out: '+e.lost+' more to the '+e.loc+'.','Round '+B.S.round);
    else if(e.t==='round'&&e.n===1)cue('Round 1');
    else if(e.t==='end')cue(e.reason);
    if(n===T_.last&&e.lost>0&&!shut)stage.st.linger=true;
    landed=e.t==='blow'?()=>{landed=null;said+=' '+outcome(e);tellIt();}:null;
    if(/^(declare|defend|blow|withdraw|trip|state|end)$/.test(e.t))await stage.event(e);
    if(n===T_.last)stage.st.linger=false;
    if(e.t==='blow'){if(landed)landed();}
    alive();}});
  pace(EASY);stage.st.topPad=0;stage.setup(B,g.sky,g.seed);stage.st.flow=true;cue(g.a.name+' against '+g.b.name);
  try{await stage.wait(450);await B.run();alive();await stage.wait(1700);alive();}
  catch(e){if(my===token)console.error(e);}
  finally{quiet(false);if(my===token){pace(1);T_.same=seen.join('|')===T_.events.join('|');shutIt();}}
}

/* ---------- afterwards ---------- */
const WATCH={id:6,label:'Watch the fight',sub:'All of it in one go, without the dice.'};
function result(over){
  const g=G,won=over.winner==='a';for(const p of plates.children)p.classList.remove('now');
  document.body.dataset.ended=won||g.kind==='versus'?'won':'lost';stage.st.topPad=24;
  // the headline stands beside the two of them; everything to read or press is under it
  const box=(h,body,kick)=>{$('#outcome').innerHTML=(kick?'<p class="kick">'+kick+'</p>':'')+'<h2>'+h+'</h2><p>'+esc(over.reason)+'</p><p>'+(last&&over.how==='injury'&&last.by===over.winner&&over.reason.includes(last.loc)?'The last blow: '+last.lost+' to the '+last.loc+'. ':'')+'Round '+B.S.round+'.</p>';
    deck.innerHTML='<div class="end">'+body+'</div>';deck.scrollTop=0;};
  if(g.kind==='versus'){box(over.winner?esc(N(over.winner))+' wins':'Nobody wins','');deck.appendChild(buttons([{id:1,label:'Again',go:1},WATCH,{id:2,label:'Back to the gate'}],i=>i===6?watch():i===1?versus(g.a,g.b):menu()));return;}
  const me=everyone().find(x=>x.id===g.me.id)||g.me,name=esc(me.name),t=save.tally[me.id]=add(save.tally[me.id]||noTally(),stat),edit=me.mine?[{id:3,label:'Edit '+name+' in the Forge',sub:'Change the sheet, come back, fight again.'},{id:4,label:'Change weapon'}]:[{id:5,label:'Pick another fighter'}];
  const go=i=>i===6?watch():i===1?enter(me):i===2?spar(me,g.lesson):i===3?location.assign(editLink(me)):i===4?loadout(me.id,enter,'The Pits',menu):i===7?shop():i===8?freed():i===9?climb():i===10?resume():choose('Who goes in?',enter,'The Pits');
  if(g.kind==='spar'){keep();box(!over.winner?'Nobody wins':won?'You win':'You lose',(won?'':'<p>'+esc(autopsy())+'</p>')+report(t,g.a));
    deck.appendChild(buttons([{id:2,label:'Spar again',sub:g.lesson?'The same lesson.':'Somebody else, about as good.',go:1},WATCH,save.run?{id:10,label:'Back to the run',sub:whereNow(save.run)}:{id:1,label:'Enter the pit',sub:'Start a run as '+name+'.'},...edit],go));return;}
  const run=save.run,rec=save.rec,free=run.stage==='endless';run.live=false;
  if(!won){                                          // once is enough, and so is going down together
    const far=R.rankOf(run),n=run.beaten,got=buildBox(run);endRun();
    box(free?'You’re down':over.winner?'You lose':'Nobody wins','<p>'+esc(autopsy())+'</p>'+(free?reigned(n)+'<p>'+(n&&n>=rec.best?'That is your best.':'Your best is '+rec.best+'.')+'</p>':ladder(far)+(over.winner?'':'<p>Going down together still ends the run.</p>'))+got+(free?'':report(t,g.a)),free?'The celebration is over':'The run is over');
    deck.appendChild(buttons([{id:1,label:'Run it back',sub:'From Initiate, with nothing.',go:1},WATCH,...edit],go));return;
  }
  if(free){
    run.beaten++;run.carry=R.carryFrom(B.F.a);rec.best=Math.max(rec.best,run.beaten);keep();const next=foeNow(run);
    box(run.beaten+' down',hurts(run),'The celebration');
    deck.appendChild(buttons([{id:9,label:'Next: '+esc(next.name),sub:(next.twist?esc(next.twist)+'. ':'')+'Already on the sand.',go:1},WATCH],go));return;
  }
  const c=R.CHAIN[run.at],pay=R.purse(R.goalFor(c.foe,g.h,T),g.watch,B),up=R.win(run,pay.total),rank=up.now;
  rec.rank=Math.max(rec.rank,rank);if(rank===5)rec.freed++;keep();if(up.now>up.was)stage.cheer(1);
  if(rank===5){box('Freed','<p>You have beaten everything they had.</p>'+ladder(5)+report(t,g.a),'The freedom fight');deck.appendChild(buttons([{id:8,label:'Walk out',go:1},WATCH],go));return;}
  box(up.now>up.was?R.RANKS[rank]:'You win','<ul class="pay">'+pay.list.map(x=>'<li><b>+'+x[1]+'</b> '+esc(x[0])+'</li>').join('')+'<li class="all"><b>'+run.bp+'</b> blood points to spend</li></ul>'+ladder(rank)+report(t,g.a),up.now>up.was?c.kind==='title'?'You took the place':'You have moved up':'');
  deck.appendChild(buttons([{id:7,label:'To the shop',sub:plural(run.bp,'blood point')+'.',go:1},WATCH],go));
}
// one honest sentence about why that went wrong
function autopsy(){
  const f=B.F.a,l=log.filter(x=>x.t==='defend'&&/no actions left/.test(x.line)&&x.line.startsWith(f.name)).length;
  if(f.bleeding)return 'The bleeding did most of that. End it fast once you are cut, or do not let it in: with no Special Effect to spend, they cannot choose Bleed.';
  if(l>1)return 'You were caught with no actions left '+l+' times. Try keeping one back to parry with.';
  if(f.prone)return 'You spent too long on the ground. Your fighting skills are halved down there. Get up first.';
  if(f.luck>0)return 'You still had '+plural(f.luck,'Luck Point')+'. They do nothing for you now.';
  return 'Open the log to see the blow that did it. Then go again.';
}

/* ---------- sheets ---------- */
function open(html){$('#sheetBody').innerHTML=html;const c=document.createElement('button');c.type='button';c.className='quiet';c.textContent='Close';c.onclick=()=>sheet.close();($('#sheetBody .top')||$('#sheetBody')).appendChild(c);if(!sheet.open)sheet.showModal();sheet.scrollTop=0;}
sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.close();});
function book(){open('<div class="top"><h2>Special Effects</h2></div><p>Every Special Effect a melee fighter can use. You pick one each time your roll is a level better than theirs.</p>'+P.BOOK.map(b=>'<div class="trick"><b>'+esc(CR.specialEffect(b[0]).name)+'</b><p>'+esc(b[1])+'</p><small>When: '+esc(b[2])+' Core '+b[3]+'.</small></div>').join(''));}
function logs(){open('<div class="top"><h2>Every roll</h2></div><ol class="log">'+(log.length?log.slice().reverse().map(x=>'<li class="'+(x.t==='round'?'r':'')+'">'+esc(x.line)+(x.rule?' <small>'+esc(x.rule)+'</small>':'')+'</li>').join(''):'<li>Nothing yet.</li>')+'</ol>');}
function options(){
  const seg=(k,list)=>'<div class="seg">'+list.map(([v,n])=>'<button type="button" data-k="'+k+'" data-v="'+v+'" aria-pressed="'+(String(save.set[k])===String(v))+'">'+n+'</button>').join('')+'</div>',yn=[[true,'On'],[false,'Off']];
  open('<div class="top"><h2>Options</h2></div>'
    +'<div class="toggle"><p><b>Pace</b>Teach waits for you at every important roll.</p>'+seg('pace',[['learn','Teach'],['flow','Flow'],['fast','Fast']])+'</div>'
    +'<div class="toggle"><p><b>Coach</b>A line of advice with each choice.</p>'+seg('coach',yn)+'</div>'
    +'<div class="toggle"><p><b>Sound</b></p>'+seg('sound',yn)+'</div><div class="toggle"><p><b>Practise one lesson</b>A spar against any opponent from the climb. Nothing at stake.</p><label class="field"><span class="sr">Opponent</span><select id="setFoe"><option value="">Choose…</option>'+R.CHAIN.map(c=>'<option value="'+c.foe+'">'+P.FOES[c.foe].name+': '+esc(P.FOES[c.foe].teach.toLowerCase())+'</option>').join('')+'</select></label></div>'
    +'<h3>What the Pits leave out</h3><p>Ranged weapons, magic, mounts, unarmed fighting, and bracing. Combat Style Traits count when they matter to two people on foot with melee weapons; your fighter’s page lists which. If two fighters tie on Initiative they are played one after the other, and one dropped by the first still gets their turn.</p>'
    +'<h3>Where your table may differ</h3><p>Fighting at a longer or shorter Reach is an optional rule (Core p.106); it is always on here. Luck Points can reroll your own failed rolls or an enemy’s critical, but not damage, Initiative or a contest. Nobody can use First Aid on a bleeding wound mid-fight, guard with a weapon the way a shield can, crouch behind a shield, or roll Initiative again after breaking away. A pin or a tangle is escaped with Brawn, not Unarmed. Remise costs 1 Action Point, like Flurry; the book doesn’t say. Setting a ward is free, but only on your own turn.</p>'
    +'<h3>What is ours, not the book’s</h3><p>Blood points, the shop and the ranks. Combat Style Traits in the shop are real ones; the other things it sells are not. In the celebration, wounds, useless limbs, Fatigue, damaged armour and spent Luck Points stay with you; bleeding is tied off and your weapons are handed back between opponents. Spar to fight with your sheet alone.</p>');
  $('#setFoe').onchange=e=>{const f=P.FOES[e.target.value];if(!f)return;if(document.body.dataset.screen==='fight'&&B&&!B.S.over){e.target.value='';return;}sheet.close();spar(me(),f);};
  for(const b of sheet.querySelectorAll('[data-k]'))b.onclick=()=>{const v=b.dataset.v;save.set[b.dataset.k]=v==='true'?true:v==='false'?false:v;keep();Sound.set(save.set.sound);stage.st.pace=save.set.pace==='fast'?1.6:1;const y=sheet.scrollTop;options();sheet.scrollTop=y;};
}
// a tap anywhere that is not a button hurries a beat along, or goes on
$('#tell').addEventListener('click',e=>{if(!hurry.hidden&&!e.target.closest('button'))hurry.click();});
$('#openBook').onclick=book;$('#openLog').onclick=logs;$('#openSet').onclick=options;
$('#back').onclick=()=>{if(film){film.quit();return;}if(document.body.dataset.screen==='fight'){if(!B||B.S.over){menu();return;}open('<div class="top"><h2>Leave the bout?</h2></div><p>'+(G.kind==='climb'?'Walking out counts as a loss. The run ends here.':'It will not count.')+'</p>');const climbing=G.kind==='climb';$('#sheetBody').appendChild(buttons(climbing?[{id:2,label:'Stay and fight',go:1},{id:1,label:'Leave, and lose the run'}]:[{id:1,label:'Leave',go:1}],i=>{sheet.close();if(i===1){if(climbing)endRun();menu();}}));}
  else if(G&&G.back)G.back();else menu();};
document.addEventListener('keydown',e=>{if(sheet.open||e.ctrlKey||e.metaKey||e.altKey||e.target.tagName==='SELECT')return;
  if(film){if(e.key===' '||e.key==='Escape'){e.preventDefault();e.key===' '?film.pause():film.quit();}return;}
  if((e.key==='w'||e.key==='W')&&document.body.dataset.ended)return void watch();
  if((e.key===' '||e.key==='Enter')&&!hurry.hidden&&(document.activeElement===document.body||document.activeElement===deck)){e.preventDefault();hurry.click();}
  if(document.body.dataset.shop&&/^([1-9]|Enter)$/.test(e.key))return;
  const n=+e.key;if(n>0){const b=deck.querySelectorAll('.opt:not([disabled]),.card')[n-1];if(b)b.click();}
  else if(e.key==='Enter'&&hurry.hidden&&document.activeElement.tagName!=='BUTTON'&&document.body.dataset.screen!=='fight')deck.querySelector('.opt.go')?.click();
  else if(e.key==='f'||e.key==='F')full();else if(e.key==='e'||e.key==='E')book();else if(e.key==='l'||e.key==='L')logs();});
const full=()=>{try{(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())?.catch(()=>{});}catch(e){}};
$('#full').onclick=full;
window.PIT={stage,watch,get tape(){return tape;},dice,save,fight,menu,enter,road,shop,resume,climb,spar,get bout(){return B;},get stat(){return stat;}};
menu();
}
