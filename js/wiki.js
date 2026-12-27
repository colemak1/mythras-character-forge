"use strict";
/* ================= RULES PAGE (render) =================
   The content lives in wiki-data.js; see the note at the top of that file for
   the block types and where exact book text would go. This file draws the
   contents page, the chapters and the search.
   WIKI_CHAPTER holds the open chapter id, or null for the contents page. */
let WIKI_CHAPTER=null;
function wikiAllChapters(){return WIKI_CORE_ONLY.map(c=>({id:c.id,title:c.title,node:c}));}
function wikiFindChapter(id){return WIKI_CORE_ONLY.find(c=>c.id===id)||null;}
// "live" blocks are tables built from the app's own rules data.
function wikiResolve(b){
  if(b.t!=="live")return b;
  const make=WIKI_LIVE[b.key];
  return {t:"table",caption:b.caption,rows:make?make():[]};
}

/* ---- search: one entry per chapter and per section, built on first use ---- */
let WIKI_SEARCH_INDEX=null;
const WIKI_ROW_ENTRIES={
  effects:r=>r[1]+(r[2]!=="—"?" ("+r[2]+")":"")+": "+r[3],
  skills:r=>r[1]+(r[2]?". "+r[2]:""),
  folk:r=>"Folk Magic spell. "+r[1]+". Core p. "+r[2]
};
function wikiNodeText(node){
  return (node.blocks||[]).map(wikiResolve).map(b=>{
    if(b.t==="table")return (b.caption||"")+": "+b.rows.map(r=>r.join(", ")).join("; ");
    if(b.t==="ul")return b.items.join(" ");
    return b.text||"";
  }).join(" ");
}
function wikiBuildIndex(){
  const idx=[];
  WIKI_CORE_ONLY.forEach(c=>{
    idx.push({chapterId:c.id,sectionId:"",title:c.title,where:c.page,text:c.blurb,blob:(c.title+" "+c.blurb+" "+c.topics.join(" ")).toLowerCase()});
    c.sections.forEach(s=>{const text=wikiNodeText(s);
      idx.push({chapterId:c.id,sectionId:s.id,title:s.title,where:"In "+c.title+", "+wikiPage(s.page),text,blob:(s.title+" "+text).toLowerCase()});
      // Effects, skills and spells are also found by name, one entry each.
      s.blocks.filter(b=>b.t==="live"&&WIKI_ROW_ENTRIES[b.key]).forEach(b=>wikiResolve(b).rows.slice(1).forEach(r=>{
        const line=WIKI_ROW_ENTRIES[b.key](r);
        idx.push({chapterId:c.id,sectionId:s.id,title:r[0],where:"In "+s.title+", "+wikiPage(s.page),text:line,blob:(r[0]+" "+line).toLowerCase()});}));});
  });
  return idx;
}
function wikiSearchIndex(){if(!WIKI_SEARCH_INDEX)WIKI_SEARCH_INDEX=wikiBuildIndex();return WIKI_SEARCH_INDEX;}
// Every word must appear somewhere in the entry. Best matches first: the whole
// phrase in the title, then all the words in the title, then the text.
function wikiSearchResults(q,sectionsOnly){
  q=String(q||"").trim().toLowerCase();if(!q)return [];
  const words=q.split(/\s+/);
  return wikiSearchIndex().filter(e=>(!sectionsOnly||e.sectionId)&&words.every(w=>e.blob.includes(w)))
    .map((e,i)=>{const t=e.title.toLowerCase();return [t.includes(q)?0:words.every(w=>t.includes(w))?1:e.blob.includes(q)?2:3,i,e];})
    .sort((a,b)=>a[0]-b[0]||a[1]-b[1]).slice(0,30).map(x=>x[2]);
}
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
  resultsEl.innerHTML=wikiResultsHTML(wikiSearchResults(q),q)||'<p class="note">No rules match that.</p>';
  resultsEl.style.display="";
  browseEl.style.display="none";
}
function wikiResultsHTML(results,q){
  return results.map(e=>'<button type="button" class="wiki-resrow" onclick="APP.wikiOpen(\''+e.chapterId+'\',\''+e.sectionId+'\')">'
   +'<span class="wiki-restitle">'+esc(e.title)+'</span><span class="wiki-rescrumb">'+esc(e.where)+'</span>'
   +'<span class="wiki-ressnip">'+esc(wikiSnippet(e,q))+'</span></button>').join("");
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
  // Sections are searched whatever chapter group is chosen.
  const hits=q?wikiSearchResults(q,true):[];
  const found=hits.length?'<section class="wiki-hits"><h2>In the rules</h2>'+wikiResultsHTML(hits,q)+'</section>':'';
  return html||found?(html?'<div class="st-toc">'+html+'</div>':'')+found:'<div class="st-empty">No rules match “'+esc(WIKI_TOC_Q)+'”.</div>';
}
function wikiTocSearch(v){WIKI_TOC_Q=String(v||'');const el=document.getElementById('wikiToc');if(el)el.innerHTML=wikiTocHTML();}
function wikiTocGroup(k){WIKI_TOC_GROUP=k;render();}
/* ---- chapter article ---- */
function wikiPage(p){return /^Companion/.test(p)?p.replace(/^Companion\s*/,"Companion p. "):"Core p. "+p;}
function wikiBlockHTML(b){
  b=wikiResolve(b);
  if(b.t==="book")return '<blockquote class="wiki-book"><p>'+esc(b.text)+'</p><cite>'+esc(b.source)+'</cite></blockquote>';
  if(b.t==="p")return '<p>'+esc(b.text)+'</p>';
  if(b.t==="ul")return '<ul>'+b.items.map(i=>'<li>'+esc(i)+'</li>').join("")+'</ul>';
  if(b.t==="table"){
    const rows=b.rows||[];if(!rows.length)return '';
    const head=rows[0],body=rows.slice(1);
    return (b.caption?'<div class="wiki-tcap">'+esc(b.caption)+'</div>':'')
     +'<div class="wiki-twrap"><table class="wiki-table"><tr>'+head.map(c=>'<th>'+esc(c)+'</th>').join("")+'</tr>'
     +body.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join("")+'</tr>').join("")+'</table></div>';
  }
  return '';
}
function wikiSectionHTML(s){
  return '<section class="wiki-sec" id="wsec-'+s.id+'"><h3>'+esc(s.title)+' <span class="wiki-pg">'+esc(wikiPage(s.page))+'</span></h3>'
   +s.blocks.map(wikiBlockHTML).join("")+'</section>';
}
// In-page links can't be real #anchors: the site's router owns the hash.
function wikiJump(id){const el=document.getElementById("wsec-"+id);if(el)el.scrollIntoView({behavior:"smooth",block:"start"});}
function wikiChapterDetailHTML(ch){
  return '<div class="wiki-article"><h1>'+esc(ch.title)+'</h1><p class="wiki-lead">'+esc(ch.blurb)+'</p>'
   +'<nav class="wiki-toc" aria-label="In this chapter"><b>In this chapter</b><ul>'+ch.sections.map(s=>
     '<li><button type="button" onclick="wikiJump(\''+s.id+'\')">'+esc(s.title)+'</button></li>').join("")+'</ul></nav>'
   +ch.sections.map(wikiSectionHTML).join("")+'</div>';
}

function wikiHTML(){
  let h='<div class="menuwrap wiki-wrap st-page">'+stPageHead({eyebrow:'How to play',title:'Rules',
    sub:'The rules in plain English. Page numbers refer to the Mythras Core Rulebook, unless they say Companion.',
    action:WIKI_CHAPTER?'<button type="button" class="st-btn" onclick="APP.wikiBack()">&#8592; All chapters</button>':''});
  if(WIKI_CHAPTER){
    h+='<input type="text" class="wiki-search" id="wikiSearchBox" placeholder="Search the rules&hellip;" oninput="wikiSearch(this.value)">';
    h+='<div id="wikiSearchResults" class="wiki-results" style="display:none"></div>';
  }
  h+='<div id="wikiBrowseArea">';
  if(WIKI_CHAPTER){
    const ch=wikiFindChapter(WIKI_CHAPTER);
    h+=ch?wikiChapterDetailHTML(ch):'<p class="note">That chapter isn\u2019t here.</p>';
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
}
