// The rebuilt Pits in a real browser: whole bouts against every ranked fighter and three challengers, both players the
// computer (window.PIT_AUTO), the stage's clock stepped by hand so it runs faster than life. Fails on a page error, a
// bout that never ends, a loser left standing, a winner on the floor who should not be, or a page that scrolls.
// PIT_URL: default starts its own static server at the repository root. Skips when playwright is not installed.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let chromium;try{({chromium}=require('playwright'));}catch(e){console.log('SKIP: playwright is not installed here');process.exit(0);}
const root=path.join(__dirname,'../..'),MIME={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':MIME[f.split('.').pop()]||'text/plain'});fs.createReadStream(f).pipe(r);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/experiments/pit.html';
  const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME,args:['--no-sandbox']}:{}),errs=[];
  const page=await b.newPage({viewport:{width:1280,height:720}});page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load/.test(m.text()))errs.push(m.text());});
  await page.goto(url);await page.waitForFunction(()=>window.PIT);
  await page.evaluate(()=>{PIT.save.set.sound=false;PIT.stage.Sound.set(false);PIT.stage.st.manual=true;});
  const n=+(process.env.BOUTS||32);
  for(let i=0;i<n;i++){
    const r=await page.evaluate(async i=>{
      const H=PitFoes.HOUSE[i<26?i%4:4],k=i%13,f=k<10?PitFoes.LADDER[k]:PitFoes.stranger(k+i,PitEngine.rngFrom(i));
      window.PIT_AUTO=i<2?'dice':true;                                       // the first two throw every die for real; the rest put them straight down
      const bad=[];
      const p=PIT.fight({kind:'spar',me:H,h:H,foe:f,a:{...H,luckMax:H.luck,maxHp:CombatRules.hitPointsByLocation(H.con+H.siz)},b:f,sky:f.sky,seed:i*7+3,where:f.name});let done=false;p.then(()=>done=true);
      let steps=0;while(!done&&steps<60000){for(let q=0;q<6;q++){PIT.stage.step(24);steps++;await null;}
        for(const d of document.querySelectorAll('.rail:not(.seen) output small')){d.closest('.rail').classList.add('seen');const G=PIT.dice.groups.filter(g=>!g.out&&g.t>=g.time);if(G.length<[...document.querySelectorAll('.rail output small')].length)bad.push('a result was read out before its dice were down');}
        await new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0);});}
      for(let q=0;q<80;q++)PIT.stage.step(24);
      const o=PIT.bout.S.over,M=PIT.stage.M,C=PitMoves,t=PIT.stage.st.clock,hip=id=>C.joints(M[id],t).P[1];
      return {foe:f.name,bad,steps,done,how:o&&o.how,winner:o&&o.winner,hip:{a:hip('a'),b:hip('b')},end:!!document.querySelector('#deck .end'),scroll:document.documentElement.scrollHeight>innerHeight+1,rounds:PIT.bout.S.round};
    },i);
    // and again: the replay is the same fight, event for event, and hands back the same result screen
    const w=await page.evaluate(async i=>{const before=document.querySelector('#deck').innerHTML,rank=JSON.stringify(PIT.save.run),over=JSON.stringify(PIT.bout.S.over),hp=JSON.stringify([PIT.bout.F.a.hp,PIT.bout.F.b.hp]);let done=false,steps=0,lingered=false,film=false,still=0,most=0,was='';PIT.watch().then(()=>done=true);
      if(i%3===1)[...document.querySelectorAll('.film .opt')][1].click();if(i%3===2)[...document.querySelectorAll('.film .opt')][2].click();
      while(!done&&steps<40000){for(let q=0;q<6;q++){PIT.stage.step(24);steps++;await null;
        const M=PIT.stage.M,S=['a','b'].map(k=>PitMoves.sample(M[k],PIT.stage.st.clock)),now=S.map(v=>[v.hx,v.hy,v.w,v.lean].map(x=>Math.round(x)).join()).join();if(now===was&&PIT.stage.st.stop<=0&&!PIT.bout.S.over)still+=24;else{if(steps>30)most=Math.max(most,still);still=0;}was=now;}lingered=lingered||PIT.stage.st.linger;film=film||!!document.body.dataset.film;await new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0);});}
      return {done,film,lingered,most,secs:steps*.024,same:PIT.tape.same,deck:document.querySelector('#deck').innerHTML===before,over:JSON.stringify(PIT.bout.S.over)===over,hp:JSON.stringify([PIT.bout.F.a.hp,PIT.bout.F.b.hp])===hp,rank:JSON.stringify(PIT.save.run)===rank,ended:!!document.body.dataset.ended};},i);
    assert(i%3||w.most<=250,'replay '+i+' stands still for '+w.most+' ms');               // one continuous fight, no stops where a choice was made
    assert(w.done&&w.same&&w.deck&&w.over&&w.hp&&w.rank&&w.ended&&w.film===(i%3!==2),'replay '+i+': '+JSON.stringify(w));
    assert(r.done&&r.end,'bout '+i+' against '+r.foe+' never ended');assert.deepEqual(r.bad,[]);assert(!r.scroll,'the page scrolls');
    if(r.winner&&r.how==='injury'){const l=r.winner==='a'?'b':'a';assert(r.hip[l]<40,'bout '+i+' against '+r.foe+': the loser is still up, hips at '+r.hip[l].toFixed(0));}
    console.log('PASS bout '+i+' against '+r.foe+': '+r.how+' in '+r.rounds+' rounds; replayed in '+w.secs.toFixed(0)+' s'+(i%3===1?', skipping to the finish':i%3===2?', closed at once':'')+(w.lingered?', last blow slowed':'')+(i%3?'':', longest pause '+w.most+' ms'));
  }
  // a fight that ends on an Impale: one weapon, drawn once, all the way through it and its replay (owner, 2026-12-26)
  const blades=await page.evaluate(async()=>{
    window.PIT_AUTO=true;let ends=0,frames=0;const bad=new Set(),tick=()=>new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0);});
    const look=()=>{const L=PIT.stage.look,F=PIT.bout&&PIT.bout.F;if(!F||!L.a||!L.b||L.a.f!==F.a)return;frames++;for(const id of ['a','b']){const o=id==='a'?'b':'a',inHand=L[id].armed&&!L[id].stuck,inThem=L[o].lodged.filter(x=>x.by===id&&x.tool!=='shield'&&x.key===L[id].key).length;if(inHand&&inThem)bad.add(L[id].key+' in the hand and in the body');if(L[id].stuck&&inThem>1)bad.add('two in the body');}};
    for(let i=0;i<60&&ends<6;i++){const H=PitFoes.HOUSE[i%2?1:0],f=PitFoes.LADDER[i%10];let last=null,done=false;
      PIT.fight({kind:'spar',me:H,h:H,foe:f,a:{...H,skill:95,luckMax:H.luck,maxHp:CombatRules.hitPointsByLocation(H.con+H.siz)},b:{...f,luck:0},sky:f.sky,seed:i*11+1,where:f.name}).then(()=>done=true);
      const go=async()=>{while(!done){for(let q=0;q<6;q++){PIT.stage.step(24);look();await null;}await tick();}for(let q=0;q<60;q++){PIT.stage.step(24);look();}};await go();
      const o=PIT.bout.S.over,l=o.winner&&PIT.bout.F[o.winner==='a'?'b':'a'];if(!(o.how==='injury'&&l.lodged.some(x=>x.by===o.winner)))continue;
      ends++;done=false;PIT.watch().then(()=>done=true);await go();}
    return {ends,frames,bad:[...bad]};});
  assert(blades.ends>=3,'only '+blades.ends+' fights ended on an Impale');assert.deepEqual(blades.bad,[]);console.log('PASS '+blades.ends+' fights ending on an Impale, watched twice: one blade');
  // a character from the Forge is the first thing on offer, goes in as the sheet stands, and a run keeps the sheet it started with
  const locs=['Head','Chest','Abdomen','Right Arm','Left Arm','Right Leg','Left Leg'],all=n=>Object.fromEntries(locs.map(l=>[l,n]));
  const sheet=pct=>({version:1,pick:'c1',fighters:[{id:'c1',name:'Kaelen',profile:{version:1,name:'Kaelen',player:'x',chars:{STR:13,CON:14,SIZ:13,DEX:13,INT:11,POW:12,CHA:10},
    styles:[{key:'s',name:'Levy',percent:pct,traits:[],weapons:[{name:'Shortspear',key:'spear'}],shields:[]}],skills:{Evade:48,Brawn:50,Endurance:56,Athletics:50,'First Aid':40,Willpower:50,Acrobatics:0},
    apMax:2,init:12,armourInitPenalty:0,hp:all(6),armour:all(1),unsupportedGear:[],species:'human'}}]});
  const enter=async pct=>{await page.evaluate(r=>sessionStorage.setItem('sitota-practice-roster-v1',JSON.stringify(r)),sheet(pct));await page.goto(url+'?forge=1');await page.waitForFunction(()=>window.PIT);return (await page.innerText('.opt.go')).split('\n')[0];};
  await page.evaluate(()=>localStorage.clear());assert.equal(await enter(61),'Try out Kaelen');
  const text=q=>page.innerText(q),ready=()=>page.waitForFunction(()=>window.PIT);
  const finish=win=>page.evaluate(async win=>{window.PIT_AUTO=true;PIT.stage.st.manual=true;if(PIT.bout){PIT.bout.F.a.skill=win?400:1;PIT.bout.F.b.skill=win?1:300;PIT.bout.F.b.luck=0;if(!win)PIT.bout.F.a.luck=0;}let n=0;const tick=()=>new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0);});
    while(!document.body.dataset.ended&&n++<20000){for(let q=0;q<6;q++){PIT.stage.step(24);await null;}await tick();}return document.body.dataset.ended;},win);
  const rig=win=>page.evaluate(win=>{const r=PIT.save.run;r.h.skill=win?400:1;r.h.evade=win?200:1;r.h.luck=win?9:0;if(win)for(const k in r.h.maxHp)r.h.maxHp[k]=60;window.PIT_AUTO=true;},win);
  await page.click('.opt.go');await page.click('.opt.go');                 // Try out Kaelen, Enter the pit
  assert.equal(await text('#where'),'Initiate');assert.match(await text('.tale'),/61%/);
  await enter(80);assert.equal((await text('.opt.go')).split('\n')[0],'Carry on with Kaelen');await page.click('.opt.go');
  assert.match(await text('.tale'),/61%/,'an edit must not reach a run that has started');console.log('PASS a run keeps the sheet it started with');
  // cut off in the middle: the same fight, with the same dice
  await page.click('.opt.go');await page.waitForFunction(()=>PIT.bout&&PIT.bout.F.b.initRoll>0);const roll=()=>page.evaluate(()=>[PIT.bout.F.a.initRoll,PIT.bout.F.b.initRoll,PIT.bout.F.b.name]);
  const first=await roll();await page.reload();await ready();await page.click('.opt.go');assert.match(await text('#deck'),/cut off/);await page.click('.opt.go');await page.waitForFunction(()=>PIT.bout&&PIT.bout.F.b.initRoll>0);
  assert.deepEqual(await roll(),first);console.log('PASS a fight cut off by a reload starts again with the same dice');
  // walking out is a loss
  await page.click('#back');assert.match(await text('#sheetBody'),/counts as a loss/);await page.click('#sheetBody .opt:not(.go)');assert.equal(await page.evaluate(()=>PIT.save.run),null);console.log('PASS leaving a fight ends the run');
  // a whole run: shop after every win but the last, the freedom fight, then wounds that stay
  await page.click('.opt.go');await page.click('.opt.go');const seen=[];
  for(let i=0;i<11;i++){
    await rig(true);await page.click('.opt.go');assert.equal(await finish(true),'won','fight '+i);
    const s=await page.evaluate(()=>{const r=PIT.save.run;return {at:r.at,bp:r.bp,stage:r.stage,shop:!!r.shop,deck:document.querySelector('#deck').innerText};});seen.push(await text('#outcome h2'));
    if(i===10){assert.equal(s.stage,'freed');assert(!s.shop);break;}
    assert(s.shop&&s.bp>=10,JSON.stringify(s));await page.click('.opt.go');
    if(i===0){                                                            // stray keys do nothing; a purchase and the stock outlive a reload
      const stock=()=>page.evaluate(()=>JSON.stringify(PIT.save.run));const was=await stock();await page.keyboard.press('1');await page.keyboard.press('Enter');assert.equal(await stock(),was);
      await page.click('.stock .opt:not([disabled])');const now=await stock();assert.notEqual(now,was);await page.reload();await ready();await page.click('.opt.go');assert.equal(await stock(),now);assert.equal(await text('#where'),'The shop');}
    if(i===9){assert.match(await text('.last'),/last chance/);await page.evaluate(()=>{PIT.save.run.bp=50;PIT.shop();});await page.click('.stock .opt.go');assert.match(await text('#sheetBody'),/worth nothing/);await page.click('#sheetBody .opt:not(.go)');assert.equal(await text('#where'),'The freedom fight');}
    else await page.click('.stock .opt.go');
    assert(!await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight+1),'the page scrolls');
  }
  assert.deepEqual(seen,['Combatant','You win','High Combatant','You win','Warden','You win','You win','High Warden','You win','You win','Freed']);
  await page.click('.opt.go');assert.match(await text('#deck'),/You are free/);await page.click('.opt.go');
  await rig(true);await page.click('.opt.go');await finish(true);const left=await page.evaluate(()=>({hp:PIT.bout.F.a.hp,luck:PIT.bout.F.a.luck}));
  await page.evaluate(()=>{PIT.save.run.carry.nowHp['Left Leg']=1;});await page.click('.opt.go');await page.waitForFunction(()=>PIT.bout&&!PIT.bout.S.over);
  assert(await page.evaluate(()=>PIT.bout.F.a.maxHp['Left Leg']===PitRun.built(PIT.save.run).maxHp['Left Leg']),'the build is still on');assert(await page.evaluate(()=>PIT.bout.F.a.hp['Left Leg']<=1));
  await finish(true);const n2=await page.evaluate(()=>PIT.save.run.beaten);assert.equal(n2,2);assert(!await page.evaluate(()=>PIT.save.run.shop));
  await rig(false);await page.evaluate(()=>{for(const k in PIT.save.run.carry.nowHp)PIT.save.run.carry.nowHp[k]=1;PIT.save.run.carry.luck=0;});
  for(let i=0;i<12&&await page.evaluate(()=>!!PIT.save.run);i++){await page.click('.opt.go');await finish(false);if(await page.evaluate(()=>!!PIT.save.run))await rig(false);}
  const rec=await page.evaluate(()=>[PIT.save.run,PIT.save.rec.freed,PIT.save.rec.rank,PIT.save.rec.best>=2]);assert.deepEqual(rec,[null,1,5,true]);
  assert.match(await text('.opt.go'),/Run it back/);console.log('PASS a whole run: '+seen.join(', ')+'; then the celebration, until somebody won');
  // ranks from before runs existed do not carry over; options do
  for(const k of ['sitota-pit-v1','sitota-pit-v2']){await page.evaluate(k=>{sessionStorage.clear();localStorage.clear();localStorage.setItem(k,JSON.stringify({rank:7,reign:3,best:3,set:{pace:'flow'}}));},k);
    await page.goto(url);await ready();assert.deepEqual(await page.evaluate(()=>[PIT.save.run,PIT.save.rec.rank,PIT.save.set.pace]),[null,0,'flow']);}console.log('PASS an old save opens, back at Initiate, with its options');
  assert.deepEqual(errs,[]);await b.close();server.close();console.log(n+' bouts played, no page errors');
})().catch(e=>{console.error(e);process.exit(1);});
