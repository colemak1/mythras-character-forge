"use strict";
/* ================= SKILL TIPS =================
   Owner, 2026-12-27: hover over a skill to see what it's for. Anything with a
   data-skill attribute shows the skill's short description (SKILL_INFO in
   js/data.js) on hover, on keyboard focus, or on a tap. One tip element is
   shared by the whole page, so redrawing a screen never leaves one behind. */
// The helpers (skillName, skillAttr, skillTipText) are in js/render.js.
if(typeof document!=="undefined"&&document.addEventListener&&document.createElement)(()=>{
  let tip=null,on=null,wait=0;
  const hide=()=>{clearTimeout(wait);if(on&&on.removeAttribute)on.removeAttribute("aria-describedby");on=null;if(tip)tip.hidden=true;};
  const show=el=>{
    const t=skillTipText(el.getAttribute("data-skill"));if(!t||!el.isConnected)return hide();
    if(!tip){tip=document.createElement("div");tip.id="skillTip";tip.setAttribute("role","tooltip");document.body.appendChild(tip);}
    if(on&&on!==el)on.removeAttribute("aria-describedby");
    on=el;tip.innerHTML='<b>'+esc(t.name)+'</b> '+esc(t.text)+(t.page?' <i>Core p.'+esc(t.page)+'</i>':"");tip.hidden=false;el.setAttribute("aria-describedby","skillTip");
    const r=el.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight,vw=document.documentElement.clientWidth;
    tip.style.left=Math.max(8,Math.min(r.left,vw-w-8))+"px";
    tip.style.top=(r.top-h-8>=8?r.top-h-8:r.bottom+8)+"px";
  };
  const at=e=>e.target&&e.target.closest?e.target.closest("[data-skill]"):null;
  document.addEventListener("mouseover",e=>{const el=at(e);if(el===on)return;if(!el)return hide();clearTimeout(wait);wait=setTimeout(()=>show(el),150);});
  document.addEventListener("focusin",e=>{const el=at(e);if(el)show(el);else hide();});
  document.addEventListener("click",e=>{const el=at(e);if(el&&el.classList.contains("sk-tip"))show(el);else hide();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")hide();});
  document.addEventListener("scroll",hide,true);
})();
