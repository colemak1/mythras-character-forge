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
  return {enabled,docked};
})();
