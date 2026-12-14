// The Twelve Gates. One local career per browser, entirely outside the fight tape.
const PitsGates=(()=>{
  const key='sitota-pits-gates-v1';
  const gates=[
    ['First bell','Finish a Guided Tutorial.'],
    ['Red sand','Win a gauntlet bout.'],
    ['Untouched','Win without losing HP.'],
    ['Lightning','Win by the end of round two.'],
    ['Last breath','Win with a location at zero HP or below.'],
    ['The double','Win two in a single run.'],
    ['Iron oath','Win a Hardcore bout.'],
    ['Many faces','Beat three different opponent tactics.'],
    ['Crowd favourite','Win five gauntlet bouts in total.'],
    ['Unbroken','Win three in a single run.'],
    ['Sun keeper','Complete three daily challenges.'],
    ['The last gate','Win five in a single run.']
  ];
  const ranks=['Initiate','Challenger','Contender','Gladiator','Champion','Warden','High Warden'];
  const halls=['Stone','Saffron','Jade','Moonrise','Eclipse'];
  const rivals=[
    ['Tara the Swift','elusive','rapier','none',51,0,61,'The crowd laughs when I fall. They roar when I get up.'],
    ['Baruk of the Steps','shield','mace','heater',61,2,43,'They built this ring on the stones of my house.'],
    ['Sahir the Uncrowned','aggressive','greatsword','none',74,3,55,'Every year they bring me a crown. Every year I send it back.']
  ];
  function rival(wave){
    const [name,tactic,weapon,shield,skill,armour,evade]=rivals[wave-1];
    const f=mkFighter('b',name,'ai',skill,weapon,armour,evade,wave,11+wave,12,shield,11+wave,13,12);
    f.tactic=tactic;
    return f;
  }
  function card(wave){
    return 'Crown Circuit · '+wave+' / 3<div class="gates-path">'+rivals.map(([name],i)=>
      '<span class="'+(i+1===wave?'current':'')+'">'+(i+1<wave?'✓ ':'')+name.split(' ')[0]+'</span>').join('')+
      '</div><q>'+rivals[wave-1][7]+'</q>';
  }
  const daily=['Win a gauntlet bout.','Win in three rounds or fewer.','Win without losing HP.','Win a Hardcore bout.','Beat the second opponent in a run.'];
  const blank=()=>({seals:[],tactics:[],wins:0,crowns:0,days:0,day:'',hall:0,best:0});
  const day=()=>Math.floor(Date.now()/86400000);
  const level=p=>Math.floor(p.seals.length/2);
  const target=d=>d%daily.length;
  function read(raw){
    try{
      const p=JSON.parse(raw);
      if([p.wins,p.crowns,p.days,p.best,p.hall].every(n=>Number.isSafeInteger(n)&&n>=0)
        &&Array.isArray(p.seals)&&p.seals.every(n=>Number.isInteger(n)&&gates[n])
        &&new Set(p.seals).size===p.seals.length&&Array.isArray(p.tactics)&&p.tactics.every(x=>typeof x==='string')
        &&halls[p.hall]&&(p.hall*3<=p.seals.length||p.hall===4&&p.crowns))return p;
    }catch{}
    return blank();
  }
  function settle(p,b,d){
    if(b.mode==='crown'){
      const crown=b.won&&b.wave===3;
      if(crown)p.crowns++;
      return {crown,earned:[],unlocked:crown&&p.crowns===1?['Eclipse']:[]};
    }
    const won=b.won&&['normal','hardcore'].includes(b.mode);
    const tutorial=b.mode==='tutorial'&&!b.conceded;
    const mark=won&&p.day!==d&&[true,b.round<=3,b.clean,b.mode==='hardcore',b.wave>=2][target(d)];
    const before=level(p),previous=p.seals.length;
    const record=won&&b.wave>p.best;
    if(won){
      p.wins++;p.best=Math.max(p.best,b.wave);
      if(b.tactic&&!p.tactics.includes(b.tactic))p.tactics.push(b.tactic);
      if(mark){p.day=d;p.days++;}
    }
    const earned=[];
    [tutorial,won,b.clean,b.round<=2,b.hurt,b.wave>=2,b.mode==='hardcore',p.tactics.length>=3,p.wins>=5,b.wave>=3,p.days>=3,b.wave>=5]
      .forEach((yes,i)=>{if((i===0?tutorial:won&&yes)&&!p.seals.includes(i)){p.seals.push(i);earned.push(i);}});
    const unlocked=halls.filter((_,i)=>i*3>previous&&i*3<=p.seals.length&&!(i===4&&p.crowns));
    return {earned,mark,record,unlocked,promotion:level(p)>before?ranks[level(p)]:''};
  }
  let career=blank(),volatile=false;
  function refresh(){if(!volatile)try{career=read(localStorage.getItem(key));}catch{volatile=true;}}
  function save(){try{localStorage.setItem(key,JSON.stringify(career));}catch{volatile=true;}}
  const paid=new WeakMap();
  function result(){
    if(S.mode==='pvp'||!V.tapeStart||V.busy||V.replaying||V.capturing||!['over','between'].includes(S.phase))return '';
    if(paid.has(V.tapeStart))return paid.get(V.tapeStart);
    refresh();
    const hp=S.fighters.a.hp,original=V.tapeStart.a.hp;
    const b={mode:S.mode,won:S.winnerId==='a',wave:S.wave,round:S.round,tactic:S.fighters.b.tactic,
      conceded:S.winnerId==='b'&&S.endReason?.endsWith('concedes the training bout.'),
      clean:Object.keys(hp).every(k=>hp[k]>=original[k]),hurt:Object.values(hp).some(n=>n<=0)};
    const r=settle(career,b,day());
    save();
    const news=[r.crown&&'♛ Crown claimed · '+career.crowns,r.promotion&&'Promoted to '+r.promotion,r.record&&'New career best · '+b.wave,r.mark&&'Daily challenge complete',
      ...r.earned.map(i=>'◆ '+gates[i][0]),...r.unlocked.map(h=>h+' hall unlocked')].filter(Boolean);
    const goal=b.mode==='crown'?(r.crown?'Crown claimed':b.won?'Next rival · '+rivals[b.wave][0]:'Circuit ended · '+(b.wave-1)+' / 3 rivals beaten'):career.seals.includes(1)?'Best run · '+career.best:'Win a gauntlet bout to earn Red sand';
    const html='<div class="gate-reward" role="status">'+(news.join(' &nbsp; / &nbsp; ')||goal)+(volatile?' · Session only':'')+'</div>';
    paid.set(V.tapeStart,html);
    return html;
  }
  const crest='<svg viewBox="0 0 80 88" width="60" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M40 3 74 19 68 59 40 84 12 59 6 19Z M40 10 67 23 62 55 40 75 18 55 13 23Z"/><path fill="currentColor" d="M40 18 45 36 59 29 51 47 40 63 29 47 21 29 35 36Z"/><path stroke="#281c20" d="m40 33 4 10-4 9-4-9Z"/></svg>';
  function banner(){
    refresh();
    const p=career,d=day(),n=p.seals.length;
    return '<div class="gates-banner"><div class="gates-art" aria-hidden="true"></div><div class="gates-copy"><div class="gates-cap">Shamur &nbsp; / &nbsp; Arena of the Twelve Gates</div><h1>The Pits</h1>'+
      '<button type="button" class="gates-rank" data-gates="open">'+crest+'<span><b>'+ranks[level(p)]+'</b><span class="gates-track">'+gates.map((_,i)=>'<i class="'+(i<n?'lit':'')+'"></i>').join('')+'</span>'+n+' / 12 seals &nbsp; · &nbsp; View rewards →</span></button></div>'+
      '<button type="button" class="gates-day" data-gates="open"><span class="gates-cap">'+(p.day===d?'✓ Daily complete':'Today’s challenge')+'</span><b>'+daily[target(d)]+'</b></button></div>';
  }
  function journal(){
    const p=career,d=day(),n=p.seals.length;
    const dialog=document.createElement('dialog');
    dialog.className='gates-book';dialog.setAttribute('aria-label','The Twelve Gates');
    dialog.innerHTML='<form method="dialog"><button aria-label="Close rewards">×</button></form><div class="gates-cap">'+ranks[level(p)]+' · '+n+' of 12 seals</div><h2>The Twelve Gates</h2>'+
      '<p>Two seals earn a rank. Every three unlock a new hall. Earn seals in either gauntlet, except First bell. Beat the Crown Circuit to unlock Eclipse early. Halls change the scenery only.</p>'+
      '<div class="gates-halls">'+halls.map((name,i)=>'<button data-hall="'+i+'" aria-pressed="'+(p.hall===i)+'" '+(n<i*3&&!(i===4&&p.crowns)?'disabled':'')+'>'+name+(n<i*3&&!(i===4&&p.crowns)?' · '+i*3:'')+'</button>').join('')+'</div>'+
      '<p><b>'+(p.day===d?'✓ Complete':'Today')+' · '+daily[target(d)]+'</b> Resets at midnight UTC.</p>'+
      '<div class="gates-list">'+gates.map(([name,desc],i)=>'<div class="'+(p.seals.includes(i)?'earned':'')+'"><b>'+(p.seals.includes(i)?'◆ ':String(i+1).padStart(2,'0')+' · ')+name+'</b><br>'+desc+'</div>').join('')+'</div>'+
      '<p>'+p.crowns+' crowns · '+p.wins+' gauntlet wins · '+p.best+' best run · '+p.tactics.length+' tactics beaten · '+p.days+' dailies</p><small>'+(volatile?'Storage unavailable. Progress lasts until you leave.':'Shared on this browser. Campaign characters are unaffected.')+'</small>';
    dialog.onclick=e=>{
      const btn=e.target.closest('[data-hall]');
      if(btn){const h=Number(btn.dataset.hall);refresh();if(halls[h]&&(career.seals.length>=3*h||h===4&&career.crowns)){
        career.hall=h;save();apply();dialog.querySelectorAll('[data-hall]').forEach(el=>el.setAttribute('aria-pressed',String(el===btn)));
      }}
    };
    document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
  }
  function apply(){document.body.dataset.hall=halls[career.hall];}
  function mount(setup){
    const root=document.getElementById('root');
    root.classList.toggle('gates-home',setup);
    root.classList.toggle('gates-intro',S.phase==='intro');
    if(setup){
      root.querySelector('.mast').innerHTML=banner();
      root.querySelectorAll('[data-gates]').forEach(el=>el.onclick=journal);
      apply();
    }
  }
// The gallery travels with the existing two parallax layers. All variation is
// deterministic so scenery never consumes a die roll or an animation seed.
function gallery(mk,far,mid,G){
  for(const [j,g] of far.entries()){
    const layer=mk('g',{class:'pg-gallery',transform:'translate(0 '+G+')'},g);
    mk('path',{d:'M-166 -88V-202Q-114 -237 0 -244Q114 -237 166 -202V-88Z',fill:'var(--pc-pillar)',opacity:.38},layer);
    for(let k=0;k<3;k++){
      const row=mk('g',{opacity:.34+k*.12},layer);
      const base=-162+k*37;
      let crowd='';
      for(let i=0;i<19;i++){
        const x=-166+i*18+(k%2)*7,y=base-18-Math.floor(7*Math.sin(i*4+k+j));
        crowd+='M'+x+' '+y+'a6 7 0 1 1 12 0l-2 6 6 4 3 21h-26l3 -21 6 -4Z';
      }
      mk('path',{d:crowd,fill:'var(--pc-ink-a)'},row);
      mk('rect',{x:-166,y:base,width:332,height:6,fill:'var(--pc-pillar)'},row);
    }
    mk('rect',{x:-166,y:-88,width:332,height:88,fill:'var(--pc-pillar-lit)',opacity:.6},layer);
    mk('path',{d:'M-166 -87H166M-166 -78H166M-166 -13H166',stroke:'var(--pc-floor-top)',opacity:.45},layer);
    for(const x of [-110,0,110])mk('path',{d:'M0 -67 16 -46 0 -25 -16 -46Z M0 -59 9 -46 0 -33 -9 -46Z',
      transform:'translate('+x+' 0)',fill:'none',stroke:'var(--pc-floor-top)',opacity:.35},layer);
  }
  for(const [i,g] of mid.entries()){
    const col=mk('g',{transform:'translate(0 '+G+')'},g);
    mk('path',{d:'M-34 -520H34V-288L0 -246 -34 -288Z',fill:i%2?'#732737':'#294154'},col);
    mk('path',{d:'M-29 -520V-292L0 -256 29 -292V-520M0 -371 19 -329 0 -287 -19 -329Z M0 -350 9 -329 0 -308 -9 -329Z',stroke:'#f3c387','stroke-width':2,fill:'none'},col);
    mk('path',{d:'M-22 -184H22L8 -164H4V-112H-4V-164H-8Z',fill:'#382431'},col);
    mk('ellipse',{cx:0,cy:-202,rx:96,ry:116,fill:'url(#pgFire)'},col);
    mk('path',{class:'pg-fire',d:'M-13 -184Q-24 -202 -9 -220L-6 -200Q4 -214 2 -235Q26 -205 12 -184Z',fill:'#ffbd66'},col);
    mk('path',{d:'M-7 -184Q-9 -194 4 -210L8 -184Z',fill:'#fff5bf'},col);
  }
}
  function recap(){
    if(!V.tapeStart||V.busy||V.replaying||V.capturing||!['over','between'].includes(S.phase))return '';
    const line=id=>{
      const f=S.fighters[id],start=V.tapeStart[id];
      const total=h=>Object.values(h).reduce((a,v)=>a+Math.max(0,v),0);
      const left=total(f.hp),max=total(start.maxHp),lost=total(start.hp)-left;
      return '<div class="gate-summary"><b>'+esc(f.name)+'</b><span>'+left+' / '+max+' HP</span>'+
        '<meter aria-label="Remaining hit points" min="0" max="'+max+'" value="'+left+'"></meter>'+
        '<small>'+Math.max(lost,0)+' HP lost this bout</small></div>';
    };
    const title=S.mode==='crown'?'Circuit · '+S.wins+' / 3':S.mode==='pvp'?'Local duel':S.mode==='tutorial'?'Training':'Run · '+S.wins+' won';
    return '<section class="blist gate-score"><strong>'+title+'</strong>'+line('a')+line('b')+'</section>';
  }
  return {recap,gallery,mount,result,read,settle,blank,rival,card};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PitsGates;
