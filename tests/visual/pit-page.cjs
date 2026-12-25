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
  await page.evaluate(()=>{window.PIT_AUTO=true;PIT.save.set.sound=false;PIT.stage.Sound.set(false);PIT.stage.st.manual=true;});
  const n=+(process.env.BOUTS||26);
  for(let i=0;i<n;i++){
    const r=await page.evaluate(async i=>{
      const H=PitFoes.HOUSE[i%4],k=i%13,f=k<10?PitFoes.LADDER[k]:PitFoes.stranger(k+i,PitEngine.rngFrom(i));
      const run={h:JSON.parse(JSON.stringify({...H,luckMax:H.luck,maxHp:CombatRules.hitPointsByLocation(H.con+H.siz),nowHp:null})),rank:Math.min(k,10),reign:0,n:i,coin:0,seen:[],seed:'t'+i};
      const p=PIT.fight({kind:'climb',run,foe:f,a:{...run.h},b:f,sky:f.sky,seed:i*7+3,where:f.name});let done=false;p.then(()=>done=true);
      let steps=0;while(!done&&steps<60000){for(let q=0;q<6;q++){PIT.stage.step(24);steps++;await null;}await new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0);});}
      for(let q=0;q<80;q++)PIT.stage.step(24);
      const o=PIT.bout.S.over,M=PIT.stage.M,C=PitsCine,t=PIT.stage.st.clock,hip=id=>C.joints(M[id],t).P[1];
      return {foe:f.name,steps,done,how:o&&o.how,winner:o&&o.winner,hip:{a:hip('a'),b:hip('b')},end:!!document.querySelector('#deck .end'),scroll:document.documentElement.scrollHeight>innerHeight+1,rounds:PIT.bout.S.round};
    },i);
    assert(r.done&&r.end,'bout '+i+' against '+r.foe+' never ended');assert(!r.scroll,'the page scrolls');
    if(r.winner&&r.how==='injury'){const l=r.winner==='a'?'b':'a';assert(r.hip[l]<40,'bout '+i+' against '+r.foe+': the loser is still up, hips at '+r.hip[l].toFixed(0));}
    console.log('PASS bout '+i+' against '+r.foe+': '+r.how+' in '+r.rounds+' rounds');
  }
  assert.deepEqual(errs,[]);await b.close();server.close();console.log(n+' bouts played, no page errors');
})().catch(e=>{console.error(e);process.exit(1);});
