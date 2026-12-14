// Desktop camera and dice tray preview. Fighters use the original stick figure rig.
const PitsLegend=(()=>{
  const mode=new URLSearchParams(location.search).get('stage');
  const enabled=mode?mode==='legend':document.documentElement.hasAttribute('data-legend');
  if(enabled)document.documentElement.classList.add('legend');
  const docked=()=>enabled&&typeof pbOn==='function'&&pbOn()&&!V.replaying&&!!(V.busy?V.roll:R);
  // Space is deliberately limited to non-decision beats. It never chooses a move.
  if(enabled)document.addEventListener('keydown',e=>{
    if(e.code!=='Space'||e.metaKey||e.ctrlKey||e.altKey||e.defaultPrevented||!pbOn()||
      !document.body.classList.contains('pa-on')||!V.awaitingContinue||V.replaying||
      document.querySelector('.modal,dialog[open]')||e.target.closest('button,a,input,textarea,select,summary,[contenteditable]'))return;
    const advance=document.querySelector('#root .bdeck [data-act="continue"]');
    if(advance){e.preventDefault();if(!e.repeat)advance.click();}
  });
  // Wall time drives only the resting silhouette. Never advance the exchange clock.
  const rests=new WeakMap();
  function rest(f,m,L,now){
    if(!enabled||!pbOn()||V.reduced||V.replaying||S.phase!=='fight'||L.prone||L.pinned||
        m.down||m.over||f.mDown||f.mEnd||f.holdPose||f.dropping||PS.stopUntil>now||
        PS.fighters.lodged?.a?.length||PS.fighters.lodged?.b?.length){
      rests.delete(m);return null;
    }
    const state=rests.get(m)||{at:now,start:now,weight:0,clock:PS.clock};
    const dt=Math.min(64,Math.max(0,now-state.at));
    const moving=PS.clock<Math.max(PS.go||0,PS.busyUntil)||(V.busy&&!V.roll&&!V.awaitingContinue);
    state.weight=moving?Math.max(0,state.weight-Math.max(dt,PS.clock-state.clock)/95):Math.min(1,state.weight+dt/320);
    state.at=now;state.clock=PS.clock;rests.set(m,state);
    if(!state.weight)return null;
    const style=PS.fighters[f.id]?.tactic,swift=style==='elusive',heavy=style==='shield',press=style==='aggressive';
    const t=(now-state.start)*Math.PI*2/(swift?1680:heavy?3400:press?2150:2780)+(f.id==='b'?1.8:0);
    const a=state.weight*(heavy?.7:1),sway=Math.sin(t),breath=Math.cos(t);
    const bounce=swift?1.7*(1+Math.sin(t*2+.5)):0;
    return {sink:a*(1.65*(1+breath)+bounce),lean:a*((press?2.2:1.4)*sway+(press?1:0)),
      bend:a*.8*breath,arm:a*(swift?3:2)*Math.sin(t-.65)};
  }

  // Only announce facts at visible contact, even if resolution is already known.
  function note(type,e){
    if(type==='settle'){document.querySelectorAll('.lg-impact').forEach(n=>n.remove());return;}
    if(type!=='contact'||!e||!pbOn()||V.capturing||!['a','b'].includes(e.target))return;
    const stage=document.querySelector('#pitsStage .ps-stage');
    const label=Ringside.describe(e);
    if(!stage||!label)return;
    const side=e.target==='a'?'you':'foe';
    stage.querySelector('.lg-impact.'+side)?.remove();
    const card=document.createElement('div');
    card.className='lg-impact '+side+(e.lost>0?' wound':'')+(V.reduced?' quiet':'');
    card.setAttribute('role','status');
    card.textContent=label;
    const detail=[];
    if(e.blocked>0)detail.push(e.blocked+' blocked');
    if(e.armour>0)detail.push(e.armour+' armour');
    if(detail.length){
      const line=document.createElement('small');
      line.textContent=detail.join(' · ');card.append(line);
    }
    card.addEventListener('animationend',()=>card.remove(),{once:true});
    stage.append(card);
  }
  return {enabled,docked,rest,note};
})();
