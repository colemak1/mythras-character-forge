"use strict";
/* ================= SKILL TIPS =================
   Owner, 2026-12-27: hover over a skill to see what it's for. Anything with a
   data-skill attribute shows the skill's short description (SKILL_INFO in
   js/data.js) on hover, on keyboard focus, or on a tap. One tip element is
   shared by the whole page, so redrawing a screen never leaves one behind.
   On the Rules page (owner, 2026-12-31) a data-term name shows the start of the
   book's own entry instead; a click goes to the full rule. On a touch screen the
   first tap shows the tip and the second follows the link. */
// The helpers (skillName, skillAttr, skillTipText) are in js/render.js.
if(typeof document!=="undefined"&&document.addEventListener&&document.createElement)(()=>{
  let tip=null,on=null,wait=0,asked=0,touched=null,finger=false;
  // The page keeps a strip free for the scrollbar, which only the body's width leaves out.
  const room=()=>Math.min(document.documentElement.clientWidth,document.body.offsetWidth||Infinity);
  const hide=()=>{clearTimeout(wait);asked++;if(on&&on.removeAttribute)on.removeAttribute("aria-describedby");on=null;if(tip)tip.hidden=true;};
  const show=el=>{
    const term=el.getAttribute("data-term");
    if(!term)return paint(el,skillTipText(el.getAttribute("data-skill")));
    const turn=++asked;wikiTermTip(term).then(t=>{if(turn===asked)paint(el,t);},()=>{});
  };
  const paint=(el,t)=>{
    if(!t||!el.isConnected)return hide();
    if(!tip){tip=document.createElement("div");tip.id="skillTip";tip.setAttribute("role","tooltip");document.body.appendChild(tip);}
    if(on&&on!==el)on.removeAttribute("aria-describedby");
    on=el;tip.innerHTML='<b>'+esc(t.name)+'</b> '+esc(t.text)+(t.page?' <i>'+(/^\d/.test(t.page)?'Core p.':'')+esc(t.page)+'</i>':"");tip.className=t.text.length>360?"long":"";tip.hidden=false;el.setAttribute("aria-describedby","skillTip");
    tip.style.left="0";tip.style.width="";tip.style.width=Math.min(tip.offsetWidth,room()-16)+"px"; // measured from the left edge, so it is never squeezed
    const r=el.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight,vw=room();
    tip.style.left=Math.max(8,Math.min(r.left,vw-w-8))+"px";
    tip.style.top=(r.top-h-8>=8?r.top-h-8:r.bottom+8)+"px";
  };
  const at=e=>e.target&&e.target.closest?e.target.closest("[data-skill],[data-term]"):null;
  // After a tap the browser sends made-up mouse moves, which must not open or close anything.
  document.addEventListener("mouseover",e=>{if(finger)return;const el=at(e);if(el&&el===on)return;if(!el)return hide();clearTimeout(wait);wait=setTimeout(()=>show(el),150);});
  document.addEventListener("focusin",e=>{const el=at(e);if(el)show(el);else hide();});
  document.addEventListener("pointerdown",e=>{const el=at(e);finger=e.pointerType==="touch";touched=e.pointerType==="touch"&&el&&el!==on&&el.hasAttribute("data-term")?el:null;},true);
  document.addEventListener("click",e=>{const el=at(e);if(!el||el!==touched)return;touched=null;e.preventDefault();e.stopPropagation();show(el);},true);
  document.addEventListener("click",e=>{const el=at(e);if(el&&el.classList.contains("sk-tip"))show(el);else hide();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")hide();});
  document.addEventListener("scroll",hide,true);
})();
