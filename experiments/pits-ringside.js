// Desktop fight presentation. Only stage events already seen by the player are eligible.
const Ringside=(()=>{
  let tape=null,replay=false,hits=[],flow=false;
  try{flow=localStorage.getItem('pits-flow-v1')==='on';}catch{}
  function active(){return flow&&S.mode!=='tutorial'&&S.mode!=='pvp'&&typeof pbOn==='function'&&pbOn();}
  function controls(){
    if(S.mode==='tutorial'||S.mode==='pvp'||typeof pbOn!=='function'||!pbOn())return '';
    return '<button type="button" data-pa="flow" class="toolbutton" title="Roll dice and advance between exchanges automatically. You choose every move." aria-pressed="'+flow+'">Flow '+(flow?'on':'off')+'</button>';
  }
  function toggle(){
    flow=!flow;
    try{localStorage.setItem('pits-flow-v1',flow?'on':'off');}catch{}
    if(V.awaitingContinue){
      clearTimeout(V.timer);
      if(flow||V.quick||!guidanceEnabled())V.timer=setTimeout(continuePresentation,450);
    }
    render();
  }
  function sync(){
    if(tape!==V.tapeStart||replay!==V.replaying){
      tape=V.tapeStart;replay=V.replaying;hits=[];
    }
  }
  const labels={parried:'Parried','full-parry':'Parried','full-ward':'Shield held',deflect:'Partial block',miss:'Miss',evaded:'Evaded',
    fumble:'Fumble',armour:'Armour held',weapon:'Weapon struck',disarm:'Disarmed'};
  const locations={head:'Head',chest:'Chest',abdomen:'Abdomen',abd:'Abdomen',rarm:'Right arm',larm:'Left arm',rleg:'Right leg',lleg:'Left leg'};
  function describe(e){
    if(e.lost>0)return (locations[e.loc]||e.loc||'Hit')+'  −'+e.lost+' HP';
    if(e.kind==='trip')return e.fell===false?'Kept footing':e.fell?'Knocked down':'Trip';
    return labels[e.kind]||(e.lost===0?'No damage':'');
  }
  function cheer(strength){
    if(V.reduced)return;
    const rows=document.querySelectorAll('#pitsStage .pg-gallery > g');
    rows.forEach((row,i)=>{
      const height=(4+i%3*2)*strength;
      row.animate?.([{transform:'translateY(0)'},{transform:'translateY(-'+height+'px)',offset:.25},
        {transform:'translateY(-2px)',offset:.55},{transform:'translateY(-'+height*.6+'px)',offset:.72},
        {transform:'translateY(0)'}],{duration:610+i%3*90,delay:i%5*26,easing:'ease-out'});
    });
  }
  function note(type,e){
    if(!e||typeof V==='undefined'||V.capturing)return;
    sync();
    if(type==='collapse'||type==='yield'){sound('finish');cheer(1.7);return;}
    if(type!=='contact')return;
    const label=describe(e);
    if(!label)return;
    const target=e.kind==='miss'||e.kind==='fumble'?e.actor:e.target;
    if(!S.fighters?.[target])return;
    hits.unshift({name:S.fighters[target].name,label,target,hurt:e.lost>0});hits.length=Math.min(3,hits.length);
    sound(e.lost>0?'hit':e.kind==='miss'||e.kind==='evaded'||e.kind==='fumble'?'air':e.kind==='trip'?'fall':'clash',e.lost);
    const stage=document.querySelector('#pitsStage .ps-stage');
    if(!stage)return;
    if(e.lost>0||e.kind==='disarm'||e.fell)cheer(e.lost>=5?1.3:.8);
    const q=stage.querySelector(target==='a'?'.plate.you':'.plate.foe');
    if(q&&!V.reduced)q.animate?.([{boxShadow:'inset 0 0 38px '+(e.lost?'#ee6a43':'#e2c99a')},{boxShadow:'none'}],{duration:490});
    const list=document.querySelector('.rs-events');
    if(list)list.innerHTML=events();
  }
  function events(){
    return hits.map(h=>'<li class="'+(h.target==='a'?'rs-a':'rs-b')+'"><small>'+esc(h.name)+'</small><b>'+esc(h.label)+'</b></li>').join('');
  }
  // Only read the revealed log. S may already contain the outcome of a pending roll.
  function comparison(g){
    if(!g)return '';
    const rows=g.entries.map(l=>{
      const r=pbRollOf(l);if(!r)return '';
      return '<div class="rs-grade" data-grade="'+r.grade+'"><span>'+esc(l.title)+'</span><strong>'+r.roll+
        '<small> / '+r.pct+'%</small></strong><b>'+esc(PB_GRADE_WORD[r.grade])+'</b></div>';
    }).join('');
    return rows?'<div class="rs-grades">'+rows+'</div>':'';
  }
  function reviewButton(){
    return !V.busy&&!R&&paExchanges().length?'<button type="button" class="toolbutton" data-pa="review">Review exchange</button>':'';
  }
  function review(){
    const groups=paExchanges();
    if(!groups.length||V.busy||R||document.querySelector('#rs-review'))return;
    let i=groups.length-1;
    const box=document.createElement('dialog');
    box.id='rs-review';box.className='modal';box.setAttribute('aria-labelledby','rs-title');
    box.innerHTML='<header><span id="rs-title"></span><button type="button" data-close>Back to fight <kbd>Esc</kbd></button></header>'+
      '<section aria-live="polite"></section><footer><button type="button" data-prev>← Earlier</button><span></span><button type="button" data-next>Later →</button></footer>';
    const q=s=>box.querySelector(s),area=q('section');
    function paint(){
      const g=groups[i],result=paExchangeResult(g);
      const lines=pbStory(g).filter(l=>l.cls!=='roll');
      const end=lines.map(l=>l.cls.startsWith('end')).lastIndexOf(true);
      if(end!==-1)lines.splice(end,1);
      const pending=i===groups.length-1&&S.phase==='fight'&&S.pending;
      const next=pending?({reaction:'Choose a defence',effect:'Choose a Special Effect',location:'Choose a location'}[pending.kind]||
        'Waiting for a response'):'No damage roll recorded';
      const winner=pending?.kind==='effect'?S.fighters[pending.owner]:null;
      const reason=winner?esc(winner.name)+' has '+pending.effectsLeft+' Special Effect'+(pending.effectsLeft===1?'':'s')+' to spend.':'';
      q('footer').hidden=groups.length===1;
      q('header span').textContent='Exchange '+(i+1)+' of '+groups.length;
      q('footer span').textContent='Use ← and → to browse';
      q('[data-prev]').disabled=!i;q('[data-next]').disabled=i===groups.length-1;
      area.innerHTML='<h2>'+esc(g.entries[0].title)+'</h2>'+comparison(g)+
        (lines.length?'<ol>'+lines.map(l=>'<li>'+l.html+'</li>').join('')+'</ol>':'')+
        '<div class="rs-outcome"><b>'+esc(result?.head||next)+'</b>'+
        (result?'<p>'+esc(result.math)+'</p>':reason?'<p>'+reason+'</p>':'')+'</div>';
      area.scrollTop=0;
    }
    function move(n){i=Math.max(0,Math.min(groups.length-1,i+n));paint();}
    q('[data-prev]').onclick=()=>move(-1);q('[data-next]').onclick=()=>move(1);
    q('[data-close]').onclick=()=>box.close();
    box.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1);}
    };
    box.onclose=()=>box.remove();
    document.body.append(box);paint();box.showModal();
  }
  function preview(c){
    const pick=c.live?c.sel:c.reacting?c.def:null;
    if(!pick||pick.act==='yield')return '';
    if(pick.act==='delay')return '<div class="rs-budget"><b>Delay</b> Hold an AP for a reaction.</div>';
    const cost=Number(pick.ap)||0,after=Math.max(0,c.me.ap-cost);
    const dots=Array.from({length:c.me.apMax},(_,i)=>'<i class="'+(i<after?'kept':i<c.me.ap?'spent':'')+'"></i>').join('');
    return '<div class="rs-budget"><span>Action points</span><span class="rs-dots" aria-hidden="true">'+dots+'</span>'+
      '<b>'+c.me.ap+' → '+after+'</b><span>'+(cost===0?'Free action':after===0?'Last AP':'After this move')+'</span></div>';
  }
  function side(c){
    if(c?.choosingFx){
      const g=pbExchange();
      return '<section class="blist rs-award"><div class="lbl">This exchange</div>'+comparison(g)+
        '<strong>'+(c.p.kind==='location'?'Choose Location':c.p.effectsLeft+' Special Effect'+(c.p.effectsLeft===1?'':'s')+' remaining')+'</strong></section>';
    }
    if(!V.busy&&!R)return '';
    if(!V.replaying&&/Initiative/i.test((V.busy?V.roll:R)?.label||'')){
      return '<section class="blist rs-award"><div class="lbl">Initiative</div>'+['a','b'].map(id=>{
        const f=paView()[id];return '<div class="rs-grade"><span>'+esc(f.name)+'</span><strong>'+(f.initiative??'…')+'</strong></div>';
      }).join('')+'</section>';
    }
    sync();
    return '<section class="blist rs-log"><div class="lbl">On the sand</div><ol class="rs-events">'+events()+'</ol></section>';
  }
  function wait(){
    const actor=V.events[V.step]?.actor;
    const next=V.awaitingContinue&&S.fighters[actor];
    const msg=next?esc(next.name)+' acts next':V.busy?'Exchange in motion':active()||PA.auto?'Rolling automatically':'Press Space or click Roll above';
    return '<div class="rs-wait">'+msg+(V.busy?presentationControlsHtml():'')+'</div>';
  }
  function playback(){
    const pct=Math.min(100,Math.round((V.step+1)*100/Math.max(1,V.events.length)));
    return '<div class="rs-film"><b>Replay</b><progress aria-label="Replay progress" max="100" value="'+pct+'"></progress>'+presentationControlsHtml()+'</div>';
  }

  // Web Audio, with a private deterministic noise buffer. No combat random draws.
  let buffer=null,bus=null;
  function arm(){
    if(typeof PG==='undefined'||!PG?.sound)return;
    try{
      PITS_ACTX=PITS_ACTX||new (window.AudioContext||window.webkitAudioContext)();
      if(PITS_ACTX.state==='suspended')PITS_ACTX.resume().catch(()=>{});
    }catch{}
  }
  function sound(kind,power=0){
    if(typeof PG==='undefined'||!PG?.sound)return;
    try{
      const ctx=PITS_ACTX;if(!ctx||ctx.state!=='running')return;
      if(!bus){bus=ctx.createGain();bus.connect(ctx.destination);}
      const t=ctx.currentTime;
      const tone=(a,b,len,gain,at=0)=>{
        const osc=ctx.createOscillator(),vol=ctx.createGain(),s=t+at;
        osc.frequency.setValueAtTime(a,s);osc.frequency.exponentialRampToValueAtTime(b,s+len);
        vol.gain.setValueAtTime(.0001,s);vol.gain.linearRampToValueAtTime(gain,s+.004);vol.gain.exponentialRampToValueAtTime(.0001,s+len);
        osc.connect(vol).connect(bus);osc.start(s);osc.stop(s+len);
      };
      const noise=(freq,to,len,gain,rise=.005)=>{
        if(!buffer){
          buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
          const a=buffer.getChannelData(0);let x=57;
          for(let i=0;i<a.length;i++){x=(Math.imul(x,1664525)+1013904223)>>>0;a[i]=x/2147483648-1;}
        }
        const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),vol=ctx.createGain();
        src.buffer=buffer;filter.type='bandpass';filter.Q.value=.85;
        filter.frequency.setValueAtTime(freq,t);filter.frequency.exponentialRampToValueAtTime(to,t+len);
        vol.gain.setValueAtTime(.0001,t);vol.gain.linearRampToValueAtTime(gain,t+rise);vol.gain.exponentialRampToValueAtTime(.0001,t+len);
        src.connect(filter).connect(vol).connect(bus);src.start(t);src.stop(t+len);
      };
      if(kind==='dice'){
        noise(3500,950,.045,.19,.001);
        [.08,.24,.39,.5,.57].forEach((offset,i)=>{
          const f=[920,656,1210,806,1030][i],at=offset*power/1000;
          tone(f,f*.67,.042,.064/(1+i*.45),at);
          tone(f*2.4,f*1.9,.025,.026/(1+i*.45),at+.003);
        });
      }else if(kind==='air')noise(1900,180,.27,.31,.055);
      else if(kind==='clash'){
        noise(6800,1100,.12,.24);
        [618,943,1411,2347].forEach((f,i)=>tone(f,f*.99,.51-i*.075,.055/(i+1)));
      }else if(kind==='hit'||kind==='fall'){
        tone(166,39,.24,.14);noise(950,120,.22,.47);
        if(power>=5||kind==='fall')noise(600,1100,1.12,.115,.18);
      }else if(kind==='finish'){
        noise(480,1250,1.95,.22,.32);tone(313,311,1.42,.056,.12);tone(469,467,1.1,.035,.12);
      }
    }catch{} // silent browsers keep playing
  }
  function mute(){if(bus){bus.disconnect();bus=null;}}
  if(typeof document!=='undefined'){
    document.addEventListener('pointerdown',arm,true);
    document.addEventListener('keydown',arm,true);
  }
  function rattle(ms){sound('dice',ms);}
  return {wait,note,side,preview,reviewButton,review,active,controls,toggle,playback,arm,mute,describe,rattle};
})();
