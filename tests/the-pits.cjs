'use strict';
// The Pits (owner, 2026-11-07): Practice Combat is its own top-bar tab where you
// pick a character, instead of a button on every character card.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),stored=new Map();
const ctx={console,URL,URLSearchParams,Date,Map,Set,WeakMap,setTimeout,clearTimeout,setInterval,clearInterval,
 localStorage:{getItem:()=>null,setItem(){},removeItem(){}},sessionStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,String(v))},
 document:{querySelector:()=>null,getElementById:()=>null,addEventListener(){},removeEventListener(){}},
 location:{hash:'#/',origin:'https://example.test',pathname:'/',assign(url){ctx.destination=url;},replace(url){ctx.replaced=url;}},
 supabase:{createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}}})},
 requestAnimationFrame(){},confirm:()=>true};
ctx.window=ctx;ctx.scrollTo=()=>{};ctx.addEventListener=()=>{};vm.createContext(ctx);
for(const name of ['combat-rules','data','engine','cloud','wiki-data','wiki','sitota','render','router','play','app','practice']){
 let code=fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');
 if(name==='app')code=code.replace(/boot\(\);\s*$/,'');
 vm.runInContext(code,ctx,{filename:name+'.js'});
}
const run=s=>vm.runInContext(s,ctx),plain=v=>JSON.parse(JSON.stringify(v));
const main={innerHTML:''};ctx.document.body={classList:{add(){},remove(){},toggle(){}},dataset:{}};ctx.document.getElementById=id=>id==='main'?main:null;ctx.document.querySelector=s=>s==='#main'?main:null;
let passed=0;const test=async(n,f)=>{await f();passed++;console.log('PASS '+n);};
(async()=>{
await test('"The Pits" is a top-bar tab with its own route',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.match(html,/<a href="#\/the-pits" data-site-view="pits"><svg[^>]*>.*?<\/svg>The Pits<\/a>/);
 assert.equal(run('parseRoute("#/the-pits").view'),'pits');
 run('AUTH_USER=null;MOCK_AUTH=null;render=()=>{};APP.toPits()');assert.equal(run('APPVIEW'),'pits');assert.equal(run('currentRoute()'),'/the-pits');
 const fight=fs.readFileSync(path.join(root,'experiments','practice-combat.html'),'utf8');
 assert.match(fight,/<header class="sitota-header">/,'the fight page carries the site header (owner, 2026-11-09)');
 assert.match(fight,/href="\.\.\/index\.html#\/the-pits" data-site-view="pits" aria-current="page"/,'with The Pits marked active');
 assert.match(fight,/id="homeLink"/,'Reset bout is kept');
});
await test('character cards no longer carry their own Practice button',()=>{
 assert.doesNotMatch(fs.readFileSync(path.join(root,'js','cloud.js'),'utf8'),/openCharToPractice/);
});
await test('signed out: the page offers sign-in and a fight without a character',()=>{
 run('AUTH_USER=null;MOCK_AUTH=null;LIB_CACHE=null;PITS_MSG="";renderPitsView()');
 assert.match(main.innerHTML,/<h1 class="pits-title">The Pits<\/h1>/);assert.match(main.innerHTML,/APP\.toAccount\(\)/);
 assert.match(main.innerHTML,/href="experiments\/practice-combat\.html">Fight without a character/);
});
await test('signed in: one setup page; every character is handed to the arena (AQ-6)',async()=>{
 run(`var mk=(n,str)=>{const a=freshState();a.concept.name=n;a.chars={STR:str,CON:12,SIZ:14,DEX:15,INT:14,POW:11,CHA:10};a.cultStyleOn=true;
  a.cultStyleName='Sword';a.styleDefs['style:cult']={weapons:['Broadsword'],traits:[]};return a;};
  AUTH_USER={id:"user"};PITS_MSG="";pitsLaunching=false;
  LIB_CACHE=[{id:"c1",owner_id:"user",name:"Kaelen",state:mk('Kaelen',13)},{id:"c2",owner_id:"user",name:"Mira",state:mk('Mira',12)},
   {id:"c3",owner_id:"user",name:"Blank",state:freshState()},{id:"c4",owner_id:"someone-else",name:"Theirs",state:mk('Theirs',12)}];renderPitsView()`);
 assert.equal(ctx.replaced,'experiments/practice-combat.html?forge=1','replace(), so Back does not bounce into the arena again');
 assert.match(main.innerHTML,/Opening the arena/);
 const roster=JSON.parse(stored.get('sitota-practice-roster-v1'));
 assert.deepEqual(roster.fighters.map(f=>f.id),['c1','c2','c3'],'only your own characters');
 assert.equal(roster.pick,'c1');assert.equal(roster.fighters[1].profile.name,'Mira');
 assert.match(roster.fighters[2].error,/characteristics/,'an unready character goes as a reason, not a profile');
 assert.equal(JSON.parse(stored.get('sitota-practice-character-v1')).name,'Kaelen');
 stored.set('sitota-practice-roster-v1',JSON.stringify({version:1,pick:'c2',fighters:[]}));ctx.replaced=null;run('pitsLaunching=false;renderPitsView()');
 assert.equal(JSON.parse(stored.get('sitota-practice-roster-v1')).pick,'c2','the last fighter picked is kept');
 assert.equal(JSON.parse(stored.get('sitota-practice-character-v1')).name,'Mira');
 run('LIB_CACHE=[];renderPitsView()');assert.match(main.innerHTML,/no saved characters yet/);assert.match(main.innerHTML,/Fight without a character/);
});
await test('the arena setup switches fighter on the same page (AQ-6)',()=>{
 const output={innerHTML:'',addEventListener(t,f){(output.on[t]=output.on[t]||[]).push(f);},on:{}};
 const sandbox={console,setTimeout,clearTimeout,setInterval,clearInterval,URLSearchParams,location:{search:'?forge=1'},
  sessionStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,String(v))},localStorage:{getItem:()=>null,setItem(){}},alert(){},
  document:{querySelector:s=>s==='#root'?output:s==='#homeLink'?{addEventListener(){}}:null,querySelectorAll:()=>[],getElementById:()=>null},
  window:{matchMedia:()=>({matches:false}),requestAnimationFrame(){}}};
 vm.createContext(sandbox);
 for(const f of ['js/combat-rules.js','js/data.js','experiments/practice-character.js','experiments/practice-guidance.js','experiments/pits-view.js'])
  vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),sandbox);
 vm.runInContext(fs.readFileSync(path.join(root,'experiments/practice-combat.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],sandbox);
 const html=()=>output.innerHTML,change=(id,value)=>output.on.change.forEach(f=>f({target:{id,value}}));
 assert.match(html(),/Set up your bout/);assert.match(html(),/id="practiceFighter"/);
 assert.match(html(),/value="c2" selected>Mira/);assert.match(html(),/data-act="mode" data-val="normal"/,'challenge on the same page');
 assert.match(html(),/Blank · can’t fight here yet/);assert.match(html(),/href="practice-combat\.html">Fight with a ready-made fighter/);
 change('practiceFighter','c1');
 assert.match(html(),/value="c1" selected>Kaelen/);assert.equal(vm.runInContext('config.charname',sandbox),'Kaelen');
 assert.equal(JSON.parse(stored.get('sitota-practice-character-v1')).name,'Kaelen','a reload keeps the new pick');
 assert.equal(JSON.parse(stored.get('sitota-practice-roster-v1')).pick,'c1');
 change('practiceFighter','c3');assert.match(html(),/role="alert">[^<]*characteristics/);assert.match(html(),/id="practiceFighter"/,'and you can pick again');
 change('practiceFighter','c2');vm.runInContext('startRun(true)',sandbox);assert.equal(vm.runInContext('S.fighters.a.name',sandbox),'Mira');
});
await test('the arena is named The Pits and links back to it',()=>{
 const page=fs.readFileSync(path.join(root,'experiments/practice-combat.html'),'utf8');
 assert.match(page,/<title>The Pits — Sit’ota<\/title>/);assert.match(page,/<h1>The Pits<\/h1>/);
 assert.doesNotMatch(page,/Practice Combat/);assert.doesNotMatch(page.match(/<div class="pits-subbar">[\s\S]*?<\/div>/)[0],/#\/my-characters/,"the back link goes to The Pits, not My Characters");
 assert.match(page,/href="\.\.\/index\.html#\/the-pits"/);
});
await test('any Core melee weapon a character carries goes to the arena, not just the original five',()=>{
 run(`var a=freshState();a.concept.name='Axe';a.chars={STR:13,CON:12,SIZ:14,DEX:15,INT:14,POW:11,CHA:10};a.cultStyleOn=true;a.cultStyleName='Axes';
  a.styleDefs['style:cult']={weapons:['Battleaxe','Kite','Long bow'],traits:[]};a.gearWeapons=['Battleaxe','Kite','Long bow','Lance'];
  var pr=practiceSnapshot({id:'x',ownerId:'user',state:a});`);
 assert.deepEqual(JSON.parse(run('JSON.stringify(pr.styles[0].weapons)')),[{name:'Battleaxe',key:'battleaxe'}]);
 assert.deepEqual(JSON.parse(run('JSON.stringify(pr.styles[0].shields)')),[{name:'Kite',key:'kite'}]);
 assert.deepEqual(JSON.parse(run('JSON.stringify(pr.unsupportedGear)')),['Long bow','Lance']);
});
await test('a weapon the style trains can be practised even when the character does not carry it',()=>{
 run(`var c=freshState();c.concept.name='Unarmed kit';c.chars={STR:13,CON:12,SIZ:14,DEX:15,INT:14,POW:11,CHA:10};c.cultStyleOn=true;c.cultStyleName='Spear and shield';
  c.styleDefs['style:cult']={weapons:['Longspear','Viking','Shortsword'],traits:[]};c.gearWeapons=['Shortsword'];
  var pc=practiceSnapshot({id:'y',ownerId:'user',state:c});`);
 assert.deepEqual(JSON.parse(run('JSON.stringify(pc.styles[0].weapons)')),[{name:'Shortsword',key:'shortsword'},{name:'Longspear',key:'longspear'}],'carried first');
 assert.deepEqual(JSON.parse(run('JSON.stringify(pc.styles[0].shields)')),[{name:'Viking',key:'viking'}]);
 assert.deepEqual(JSON.parse(run('JSON.stringify(pc.unsupportedGear)')),[]);
});
console.log(passed+' The Pits tests passed');
})().catch(e=>{console.error(e);process.exit(1);});
