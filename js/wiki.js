"use strict";
/* ================= RULES PAGE (render) =================
   Each chapter is the book's own text, start to finish (owner, 2026-12-28).
   This file draws the contents page, the chapters and the search. The chapter
   list is in wiki-data.js; the text is in data/rules/, loaded when it's wanted.
   WIKI_CHAPTER holds the open chapter id, or null for the contents page. */
let WIKI_CHAPTER=null;
function wikiAllChapters(){return WIKI_CORE_ONLY.map(c=>({id:c.id,title:c.title,node:c}));}
function wikiFindChapter(id){return WIKI_CORE_ONLY.find(c=>c.id===id)||null;}
function wikiSnippet(e,q){
  const low=e.text.toLowerCase(),phrase=q.trim().toLowerCase();
  let at=low.indexOf(phrase);if(at<0)at=low.indexOf(phrase.split(/\s+/)[0]);if(at<0)at=0;
  let from=Math.max(0,at-50);if(from)from=low.indexOf(" ",from)+1;
  const cut=e.text.slice(from,from+150);
  return (from?"…":"")+cut+(from+150<e.text.length?"…":"");
}
// Pure DOM patch, not routed through render(): rebuilding #main on every
// keystroke would replace the search box itself and lose focus mid-word.
function wikiSearch(q){
  const resultsEl=$("#wikiSearchResults"),browseEl=$("#wikiBrowseArea");
  if(!resultsEl||!browseEl)return;
  if(!q.trim()){resultsEl.style.display="none";resultsEl.innerHTML="";browseEl.style.display="";return;}
  resultsEl.innerHTML=wikiBookHitsHTML(q)||'<p class="note">No rules match that.</p>';
  wikiWantBookIndex(()=>{const box=$("#wikiSearchBox");if(box&&box.value.trim())wikiSearch(box.value);});
  resultsEl.style.display="";
  browseEl.style.display="none";
}
/* ---- the book text ---- */
const WIKI_BOOK={};            // file name -> its headings, once loaded
const WIKI_BOOK_WAIT={};
function wikiLoadBook(name){
  if(WIKI_BOOK[name])return Promise.resolve(WIKI_BOOK[name]);
  return WIKI_BOOK_WAIT[name]||(WIKI_BOOK_WAIT[name]=fetch("data/rules/"+name+".json?v="+WIKI_BOOK_V)
    .then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.json();})
    .then(nodes=>{WIKI_BOOK[name]=nodes;return nodes;})
    .finally(()=>{delete WIKI_BOOK_WAIT[name];}));
}
function wikiBookName(file){return /^companion/.test(file)?"Mythras Companion":"Mythras Core";}
// The words are the book's; how they're laid out is ours (owner, 2026-12-28).
// "See page 80" becomes a link to that page's rules. In the Companion, a page
// number means the Companion unless the sentence says Mythras.
let WIKI_LINK_BOOK="core",WIKI_LINK_FILE="",WIKI_LINK_NODE="",WIKI_LINKED=null;
function wikiPageChapter(book,n){const at=WIKI_PAGES[book].filter(x=>x[0]<=n).pop();return at?at[1]:"";}
function wikiText(t){
  return wikiTerms(esc(t)).replace(/(Mythras )?\b(pages? )(\d+)((?:[-\u2013]| and )\d+)?( of Mythras\b)?/g,(all,before,word,n,more,after)=>{
    const book=before||after?"core":WIKI_LINK_BOOK,ch=wikiPageChapter(book,+n);
    return ch?(before||"")+'<a class="wiki-ref" href="#/wiki/'+ch+'" onclick="wikiGoPage(\''+book+'\','+n+');return false">'+word+n+(more||"")+'</a>'+(after||""):all;});
}
// Special Effects and skills by name: point at one to see what the book says, click to go there. The books write
// them with capitals, so the work is telling the skill "Healing" from "Healing Rate" or a sentence that starts
// "Evade". These names are also everyday rules words, so they need "roll", "skill" or a list beside them.
const WIKI_LOOSE=new Set(["Art","Culture","Healing","Folk Magic","Mysticism","Language","Survival","Close Range","Lore","Customs","Withdraw","Grip"]);
// Spells and spirit combat reuse some effect names (Bypass Armour, Entangle, Withdraw) for other things.
const WIKI_MAGIC=/^(animism|cults|folk|magic|sorcery|theism)-/;
const WIKI_TERM_RE={};
function wikiTermsFor(file){
  if(!WIKI_TERM_RE[file]){
    const at={};for(const f of ["skills-core",...(WIKI_MAGIC.test(file)?[]:["combat-core"]),...(file==="companion-social"?[file]:[])])for(const [n,id] of Object.entries(WIKI_TERMS[f]))at[n]=f+"/"+id;
    const names=Object.keys(at).sort((a,b)=>b.length-a.length).join("|");
    WIKI_TERM_RE[file]={at,re:new RegExp("(^|[^A-Za-z\\u2019'-])("+names+")(?![A-Za-z\\u2019'-])","g"),
      list:new RegExp("^(?: \\([^)]{1,40}\\))?(?:,|;|/| and| or| &)+ ?(?:or |and )?(?:"+names+")\\b"),before:new RegExp("(?:"+names+")(?: \\([^)]{1,40}\\))?(?:,|;|/| and| or| &)+ ?(?:or |and )?$")};
  }
  return WIKI_TERM_RE[file];
}
function wikiTerms(h){
  const T=wikiTermsFor(WIKI_LINK_FILE);
  return h.replace(T.re,(all,pre,name,i)=>{
    const key=T.at[name],from=i+pre.length,before=h.slice(0,from),after=h.slice(from+name.length);
    if(key===WIKI_LINK_FILE+"/"+WIKI_LINK_NODE||(WIKI_LINKED&&WIKI_LINKED.has(key)))return all;
    const named=/^(?: \([^)]{1,40}\))? (?:rolls?|skills?|tests?|checks?|[Ss]pecial [Ee]ffects?|\d+%)/.test(after)||/(?:[Ss]pecial [Ee]ffects?|the skill of)(?: of|:)? $/.test(before)
      ||T.list.test(after)||T.before.test(before)||(!before.trim()&&!after.trim());
    if(!named){
      if(WIKI_LOOSE.has(name)||/^ [A-Z]/.test(after)||/[A-Z][\w\u2019-]* $/.test(before)||/(?:^|[.!?:\u2026\u2018\u201c] ?)$/.test(before.trimEnd()))return all;
    }
    if(WIKI_LINKED)WIKI_LINKED.add(key);
    return pre+'<a class="wiki-term" data-term="'+key+'" href="#/wiki/'+key.split("/")[0]+'" onclick="wikiGoTerm(\''+key+'\');return false">'+name+'</a>';});
}
const wikiTermChapter=f=>Object.keys(WIKI_BOOK_FILES).find(id=>WIKI_BOOK_FILES[id].includes(f));
function wikiGoTerm(key){const [f,id]=key.split("/");wikiOpenBook(wikiTermChapter(f),f,id);}
// What the tip says: the start of the book's own entry, whole sentences only. Effects get more room, because
// what one does to you often comes last.
function wikiTermTip(key){
  const [f,id]=key.split("/"),room=f==="skills-core"?350:640;
  return wikiLoadBook(f).then(nodes=>{
    const n=nodes.find(x=>x.id===id),t=n?n.b.find(b=>typeof b==="string"):"";if(!t)return null;
    let cut=t;if(t.length>room){cut="";for(const x of t.match(/[^.!?]+(?:[.!?]+[\u2019)]*(?=\s|$)|[.!?]|$)\s*/g)){if(cut&&(cut+x).length>room)break;cut+=x;}}
    return {name:n.h,text:cut.trim()+(cut.trim().length<t.trim().length?" \u2026":""),page:(/^companion/.test(f)?"Companion":"Core")+" p. "+n.p};
  });
}
// Opens the chapter at the first heading on that page, or the last one before it.
function wikiGoPage(book,n){
  const id=wikiPageChapter(book,n),ch=wikiFindChapter(id);if(!ch)return;
  Promise.all(WIKI_BOOK_FILES[id].map(wikiLoadBook)).then(()=>{
    const all=WIKI_BOOK_FILES[id].flatMap(f=>WIKI_BOOK[f].filter(x=>x.h).map(x=>[f,x]));
    const hit=all.find(x=>x[1].p===n)||all.filter(x=>x[1].p<n).pop()||all[0];wikiOpenBook(id,hit[0],hit[1].id);
  },()=>APP.wikiOpen(id));
}
// "Term: what it means" at the start of a list item gets its term in bold.
function wikiItem(x){const m=/^([A-Z][^.:]{0,38}):(?=\s)/.exec(x);return '<li>'+(m?'<b>'+esc(m[1])+':</b>'+wikiText(x.slice(m[0].length)):wikiText(x))+'</li>';}
const wikiShort=v=>/^(X|None|[+\-\u2013\u2014]?[\d\u00bd\u00bc].{0,12}|[\-\u2013\u2014+]|)$/.test(v.trim());
function wikiCell(v){return v==="X"?'<span class="wiki-yes" role="img" aria-label="Yes">\u2713</span>':wikiText(v);}
function wikiTable(b){
  // Every row of a table is looked up by itself, so names are linked in all of them.
  const was=WIKI_LINKED;WIKI_LINKED=null;try{return wikiTableRows(b);}finally{WIKI_LINKED=was;}
}
function wikiTableRows(b){
  const T=b.tb,head=T[0],rows=T.slice(1),cols=head.length,cap=b.c?'<div class="wiki-tcap">'+esc(b.c)+'</div>':'';
  if(cols===1)return cap+'<div class="wiki-line"><b>'+esc(head[0])+'</b> '+rows.map(r=>'<span>'+wikiText(r[0])+'</span>').join("")+'</div>';
  // Columns of numbers and ticks are centred; small tables are only as wide as they need to be.
  const mid=head.map((_,c)=>c>0&&rows.filter(r=>!wikiShort(r[c])).length<=rows.length/12);
  const width=head.reduce((n,h,c)=>n+Math.max(h.length,...rows.map(r=>r[c].length)),0);
  const cls=c=>mid[c]?' class="mid"':'';
  const out=rows.map((r,i)=>{
    const same=k=>k>=0&&k<rows.length&&r[0]&&rows[k][0]===r[0];
    let span=1;while(same(i+span))span++;
    return '<tr>'+r.map((v,c)=>c?'<td'+cls(c)+'>'+wikiCell(v)+'</td>':same(i-1)?'':'<th scope="row"'+(span>1?' rowspan="'+span+'"':'')+'>'+wikiText(v)+'</th>').join("")+'</tr>';});
  return cap+'<div class="wiki-twrap'+(width<64?' fit':'')+'" tabindex="0"><table class="wiki-table'+(cols>6?' wiki-wide':'')+'">'
    +(head.some(Boolean)?'<thead><tr>'+head.map((h,c)=>'<th scope="col"'+cls(c)+'>'+esc(h)+'</th>').join("")+'</tr></thead>':'')+'<tbody>'+out.join("")+'</tbody></table></div>';
}
// A creature's numbers: characteristics across the top, then the rest.
const wikiIsStats=b=>!!b&&!!b.tb&&b.tb[0].length===3&&b.tb[0][2]==="Attributes";
function wikiStats(b){
  const chars=[],more=[],info=[];
  b.tb.slice(1).forEach(r=>{const m=/^([A-Z]{3}):\s*(.*?)\s*(\([^)]*\))?(\*?)$/.exec(r[0]);
    if(m)chars.push('<div><dt>'+m[1]+'</dt><dd>'+esc(m[2])+(m[3]?' <small>'+esc(m[3])+m[4]+'</small>':m[4])+'</dd></div>');else if(r[0])more.push('<p>'+esc(r[0])+'</p>');
    if(r[1]||r[2])info.push('<div><dt>'+esc(r[1])+'</dt><dd>'+esc(r[2])+'</dd></div>');});
  return '<div class="wiki-tcap">'+esc(b.tb[0][0])+' <span>Attributes</span></div><dl class="wiki-chars">'+chars.join("")+'</dl><dl class="wiki-attrs">'+info.join("")+'</dl>'+more.join("");
}
function wikiBookBlock(b){
  if(typeof b==="string")return '<p>'+wikiText(b)+'</p>';
  if(b.i)return '<p><em>'+wikiText(b.i)+'</em></p>';
  if(b.f)return '<p class="wiki-foot">'+wikiText(b.f)+'</p>';
  if(b.ul)return '<ul>'+b.ul.map(wikiItem).join("")+'</ul>';
  if(b.ol)return '<ol>'+b.ol.map(wikiItem).join("")+'</ol>';
  // Boxed text is italic in print; on a screen the box is enough.
  if(b.box)return '<aside class="wiki-box">'+b.box.map(n=>(n.h?'<h6>'+esc(n.h)+'</h6>':'')+n.b.map(x=>wikiBookBlock(x&&x.i?x.i:x)).join("")).join("")+'</aside>';
  if(b.tb)return wikiIsStats(b)?wikiStats(b):wikiTable(b);
  return "";
}
// A creature's tables run together into one card.
function wikiBlocks(bs){
  let h="";
  for(let i=0;i<bs.length;i++){
    if(!wikiIsStats(bs[i])){h+=wikiBookBlock(bs[i]);continue;}
    h+='<div class="wiki-stat">'+wikiBookBlock(bs[i]);
    while(bs[i+1]&&bs[i+1].tb&&!wikiIsStats(bs[i+1]))h+=wikiBookBlock(bs[++i]);
    h+='</div>';
  }
  return h;
}
function wikiBookNodes(nodes,file){
  let page=0;WIKI_LINK_BOOK=/^companion/.test(file)?"companion":"core";WIKI_LINK_FILE=file;
  return nodes.map(n=>{
    WIKI_LINK_NODE=n.id;WIKI_LINKED=new Set(); // once per section is enough
    const h=Math.min(6,2+Math.max(1,n.l||1)-1),pg=n.p!==page?' <span class="wiki-pg">p. '+n.p+'</span>':"";page=n.p;
    return '<section class="wiki-node wiki-n'+(h-1)+'" id="wbk-'+file+'-'+n.id+'">'+(n.h?'<h'+h+'>'+esc(n.h)+pg+'</h'+h+'>':'')+wikiBlocks(n.b)+'</section>';
  }).join("");
}
const WIKI_LOAD_FAIL='<p class="note" role="alert">The book text didn\u2019t load. Check your connection, then open the chapter again.</p>';
function wikiFullHTML(ch){
  const files=WIKI_BOOK_FILES[ch.id]||[],have=files.every(f=>WIKI_BOOK[f]);
  if(!have)return '<div id="wikiFull"><p class="note">Loading&hellip;</p></div>';
  const toc=files.flatMap(f=>WIKI_BOOK[f].filter(n=>n.h&&n.l<=2).map(n=>'<li class="wiki-l'+n.l+'"><button type="button" data-to="wbk-'+f+'-'+n.id+'" onclick="wikiBookJump(\''+f+'-'+n.id+'\')">'+esc(n.h)+'</button></li>')).join("");
  return '<div id="wikiFull"><nav class="wiki-toc" aria-label="In this chapter"><b>In this chapter</b><ul>'+toc+'</ul></nav><div class="wiki-text">'
    +files.map(f=>wikiBookNodes(WIKI_BOOK[f],f)+'<p class="wiki-src">'+wikiBookName(f)+', pp. '+WIKI_BOOK[f][0].p+'–'+WIKI_BOOK[f][WIKI_BOOK[f].length-1].p+'</p>').join("")+'</div></div>';
}
// Marks where you are in the chapter's contents list as you scroll.
let WIKI_SPY=0;
function wikiSpy(){
  WIKI_SPY=0;const nav=document.querySelector("#wikiFull .wiki-toc");if(!nav)return;
  let on=null;for(const b of nav.querySelectorAll("button")){const el=document.getElementById(b.dataset.to);if(el&&el.getBoundingClientRect().top<=120)on=b;}
  const was=nav.querySelector("[aria-current]");if(was===on)return;
  if(was)was.removeAttribute("aria-current");
  if(on){on.setAttribute("aria-current","true");const l=nav.querySelector("ul");if(l.scrollHeight>l.clientHeight+4)l.scrollTop=on.offsetTop-l.offsetTop-l.clientHeight/2;}
}
if(typeof window!=="undefined"&&window.addEventListener)window.addEventListener("scroll",()=>{if(WIKI_CHAPTER&&!WIKI_SPY)WIKI_SPY=requestAnimationFrame(wikiSpy);},{passive:true});
function wikiFillFull(ch,then){
  Promise.all((WIKI_BOOK_FILES[ch.id]||[]).map(wikiLoadBook)).then(()=>{
    const el=document.getElementById("wikiFull");if(el&&WIKI_CHAPTER===ch.id){el.outerHTML=wikiFullHTML(ch);if(then)then();}
  },()=>{const el=document.getElementById("wikiFull");if(el)el.innerHTML=WIKI_LOAD_FAIL;});
}
function wikiBookJump(id){const el=document.getElementById("wbk-"+id);if(el)el.scrollIntoView({block:"start"});}
// From a search result: open the chapter at that heading.
function wikiOpenBook(chapterId,file,id){
  WIKI_CHAPTER=chapterId;APPVIEW="wiki";render();window.scrollTo(0,0);
  wikiFillFull(wikiFindChapter(chapterId),()=>setTimeout(()=>wikiBookJump(file+"-"+id),30));
}
// The first search loads every chapter's text (about half a megabyte).
let WIKI_BOOK_INDEX=null,WIKI_BOOK_LOADING=false,WIKI_BOOK_FAILED=false;
function wikiBlockText(b){return typeof b==="string"?b:b.i||b.f||(b.ul||b.ol||[]).join(" ")||(b.box?b.box.map(n=>n.h+" "+n.b.map(wikiBlockText).join(" ")).join(" "):"")||(b.tb?(b.c||"")+" "+b.tb.map(r=>r.join(" ")).join(" "):"");}
function wikiBookSearch(q){
  q=String(q||"").trim().toLowerCase();if(!q||!WIKI_BOOK_INDEX)return [];
  const words=q.split(/\s+/);
  return WIKI_BOOK_INDEX.filter(e=>words.every(w=>e.blob.includes(w)))
    .map((e,i)=>{const t=e.title.toLowerCase();return [t===q?0:t.includes(q)?1:words.every(w=>t.includes(w))?2:e.blob.includes(q)?3:4,i,e];})
    .sort((a,b)=>a[0]-b[0]||a[1]-b[1]).slice(0,30).map(x=>x[2]);
}
function wikiBuildBookIndex(){
  WIKI_BOOK_INDEX=Object.entries(WIKI_BOOK_FILES).flatMap(([chapterId,files])=>files.flatMap(file=>{let last="";
    return (WIKI_BOOK[file]||[]).filter(n=>n.b.length).map(n=>{if(n.h)last=n.h;const text=n.b.map(wikiBlockText).join(" "),title=n.h||wikiFindChapter(chapterId).title;
      return {chapterId,file,id:n.id,title,where:wikiBookName(file)+", p. "+n.p,text,blob:(title+" "+text).toLowerCase()};});}));
}
function wikiWantBookIndex(then){
  if(WIKI_BOOK_INDEX||WIKI_BOOK_LOADING)return;
  WIKI_BOOK_LOADING=true;WIKI_BOOK_FAILED=false;
  Promise.all([...new Set(Object.values(WIKI_BOOK_FILES).flat())].map(wikiLoadBook))
    .then(()=>{wikiBuildBookIndex();},()=>{WIKI_BOOK_FAILED=true;}).then(then).finally(()=>{WIKI_BOOK_LOADING=false;});
}
function wikiBookHitsHTML(q){
  const hits=wikiBookSearch(q);
  if(!hits.length)return WIKI_BOOK_INDEX?"":WIKI_BOOK_FAILED?'<p class="note" role="alert">The rules didn\u2019t load, so they can\u2019t be searched. Check your connection and try again.</p>':'<p class="note">Searching&hellip;</p>';
  return '<section class="wiki-hits"><h2>In the rules</h2>'+hits.map(e=>'<button type="button" class="wiki-resrow" onclick="wikiOpenBook(\''+e.chapterId+'\',\''+e.file+'\',\''+e.id+'\')">'
   +'<span class="wiki-restitle">'+esc(e.title)+'</span><span class="wiki-rescrumb">'+esc(e.where)+'</span>'
   +'<span class="wiki-ressnip">'+esc(wikiSnippet(e,q))+'</span></button>').join("")+'</section>';
}

/* ---- chapter grid ---- */
// Rules as a table of contents (owner menu redesign, 2026-11-07): grouped
// chapters, dotted leader to the page number, live search and group chips.
// Page numbers refer to the Core Rulebook unless they say Companion.
const WIKI_TOC_GROUPS=[
  ['make','Making a character',['characters-core','culture-community-core','careers-core','skills-core','equipment-core']],
  ['play','Playing the game',['system-core','combat-core']],
  ['magic','Magic',['magic-core','folk-core','animism-core','mysticism-core','sorcery-core','theism-core','cults-core']],
  ['gm','Running the game',['creatures-core','gm-core']],
  ['extra','Optional extras',['companion-social','companion-sanity','companion-chases','companion-options']]
];
let WIKI_TOC_Q='',WIKI_TOC_GROUP='all';
function wikiTocControlsHTML(){
  const chip=(k,l)=>'<button type="button" class="st-chipbtn" aria-pressed="'+(WIKI_TOC_GROUP===k)+'" onclick="wikiTocGroup(\''+k+'\')">'+esc(l)+'</button>';
  return '<div class="st-tb"><div class="st-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>'
    +'<label class="st-sr" for="wikiTocQ">Search the rules</label><input id="wikiTocQ" class="st-input" type="search" placeholder="Search the rules, e.g. &ldquo;bleed&rdquo;" value="'+esc(WIKI_TOC_Q)+'" oninput="wikiTocSearch(this.value)"></div></div>'
    +'<div class="st-chiprow" role="group" aria-label="Chapter groups">'+chip('all','All')+WIKI_TOC_GROUPS.map(g=>chip(g[0],g[1])).join('')+'</div>';
}
function wikiTocHTML(){
  const q=WIKI_TOC_Q.trim().toLowerCase(),all=wikiAllChapters(),used=new Set();
  const groups=WIKI_TOC_GROUPS.map(([k,label,ids])=>{ids.forEach(i=>used.add(i));return [k,label,ids.map(i=>all.find(e=>e.id===i)).filter(Boolean)];});
  const rest=all.filter(e=>!used.has(e.id));if(rest.length)groups.push(['notes','Table notes',rest]);
  const match=e=>!q||(e.title+' '+((e.node&&e.node.topics)||[]).join(' ')).toLowerCase().includes(q);
  const html=groups.filter(g=>WIKI_TOC_GROUP==='all'||g[0]===WIKI_TOC_GROUP).map(([k,label,rows])=>{
    rows=rows.filter(match);if(!rows.length)return '';
    return '<section class="st-toc-group"><h2>'+esc(label)+'</h2><ol>'+rows.map(e=>{
      const page=String((e.node&&e.node.page)||'').replace(/^Core\s*/i,'');
      return '<li><button type="button" onclick="APP.wikiOpen(\''+e.id+'\')"><span class="st-toc-title">'+esc(e.title)+'</span><span class="st-toc-dots" aria-hidden="true"></span><span class="st-toc-page">'+esc(page)+'</span></button></li>';
    }).join('')+'</ol></section>';
  }).join('');
  const book=q?wikiBookHitsHTML(q):'';
  return html||book?(html?'<div class="st-toc">'+html+'</div>':'')+book:'<div class="st-empty">No rules match “'+esc(WIKI_TOC_Q)+'”.</div>';
}
function wikiTocSearch(v){WIKI_TOC_Q=String(v||'');const el=document.getElementById('wikiToc');if(el)el.innerHTML=wikiTocHTML();
  if(WIKI_TOC_Q.trim())wikiWantBookIndex(()=>{const box=document.getElementById('wikiToc');if(box&&WIKI_TOC_Q.trim())box.innerHTML=wikiTocHTML();});}
function wikiTocGroup(k){WIKI_TOC_GROUP=k;render();}
/* ---- chapter article ---- */
// Previous chapter, contents, next chapter: above and below the text.
function wikiChapterNav(ch){
  const order=WIKI_TOC_GROUPS.flatMap(g=>g[2]).map(wikiFindChapter),at=order.indexOf(ch);
  const go=(c,cls,l)=>c?'<button type="button" class="'+cls+'" onclick="APP.wikiOpen(\''+c.id+'\')"><small>'+l+'</small>'+esc(c.title)+'</button>':'<span></span>';
  return '<nav class="wiki-nav" aria-label="Chapters">'+go(order[at-1],"prev","Previous")+'<button type="button" class="all" onclick="APP.wikiBack()">All chapters</button>'+go(order[at+1],"next","Next")+'</nav>';
}
function wikiChapterDetailHTML(ch){
  return '<div class="wiki-article"><h1>'+esc(ch.title)+' <span class="wiki-pg">'+esc(/^Core/.test(ch.page)?ch.page:"Mythras "+ch.page)+'</span></h1>'+wikiFullHTML(ch)+wikiChapterNav(ch)+'</div>';
}

function wikiHTML(){
  const open=WIKI_CHAPTER&&wikiFindChapter(WIKI_CHAPTER);
  let h='<div class="menuwrap wiki-wrap st-page">';
  if(WIKI_CHAPTER){
    if(open)h+=wikiChapterNav(open);
    h+='<label class="st-sr" for="wikiSearchBox">Search the rules</label><input type="search" class="wiki-search" id="wikiSearchBox" placeholder="Search the rules&hellip;" oninput="wikiSearch(this.value)">';
    h+='<div id="wikiSearchResults" class="wiki-results" style="display:none"></div>';
  }else h+=stPageHead({eyebrow:'How to play',title:'Rules',sub:'The rules, word for word from the books. Page numbers refer to the Mythras Core Rulebook, unless they say Companion.'});
  h+='<div id="wikiBrowseArea">';
  if(WIKI_CHAPTER){
    h+=open?wikiChapterDetailHTML(open):'<p class="note">That chapter isn\u2019t here.</p><button type="button" class="st-btn" onclick="APP.wikiBack()">All chapters</button>';
  }else{
    h+=wikiTocControlsHTML()+'<div id="wikiToc">'+wikiTocHTML()+'</div>';
  }
  h+='</div>';
  h+='<p class="note rulesrc" style="margin-top:20px">'+esc(WIKI_ORC_NOTICE)+'</p>';
  h+='</div>';
  return h;
}
function renderWikiView(){
  document.body.classList.remove("play-mode");
  document.body.classList.remove("sheet-mode");
  document.body.classList.add("menu-mode");
  const openTitle=WIKI_CHAPTER&&wikiFindChapter(WIKI_CHAPTER);
  document.title=(openTitle?openTitle.title+" — ":"")+"Rules — Mythras Character Forge";
  $("#main").innerHTML=wikiHTML();
  if(openTitle&&!(WIKI_BOOK_FILES[openTitle.id]||[]).every(f=>WIKI_BOOK[f]))wikiFillFull(openTitle);
}
