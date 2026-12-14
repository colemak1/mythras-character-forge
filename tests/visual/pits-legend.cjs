// Set PITS_URL to a standalone --legend build or serve the repo locally.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{window.__pitsDie=n=>n===100?87:1;});
    await p.goto(process.env.PITS_URL||'http://localhost:8765/experiments/practice-combat.html?stage=legend');
    for(const sel of ['[data-val=crown]','[data-act=start]','[data-act=beginFight]'])await p.locator(sel).first().click();
    await p.waitForSelector('.lg-tray .rbtn');
    assert.equal(await p.locator('.ps-hud .rbtn').count(),0);
    const checkFigures=async()=>{
      await p.waitForSelector('.ps-figs circle.ps-part');
      assert.equal(await p.locator('.ps-figs .ps-fig').count(),2);
      for(const side of ['left','right']){
        const fig=p.locator('.ps-figs .ps-'+side);
        assert.equal(await fig.locator('circle.ps-part:visible').count(),1);
        assert.equal(await fig.locator('polyline.ps-part:visible').count(),4);
        assert.equal(await fig.locator('line.ps-part:visible').count(),2);
      }
      assert.equal(await p.locator('.lg-part,[data-look]').count(),0);
    };
    await checkFigures();
    // The idle layer must leave the timeline and feet alone while the roll waits.
    await p.waitForFunction(()=>PS.fig.a.restWorld&&PS.fig.b.restWorld);
    const snapshot=()=>p.evaluate(()=>['a','b'].map(id=>{
      const {Hd,F,bF}=PS.fig[id].restWorld;
      return {head:Hd,feet:[F,bF],clock:PS.clock};
    }));
    const first=await snapshot();
    await p.waitForTimeout(540);
    const next=await snapshot();
    for(const i of [0,1]){
      assert.equal(first[i].clock,next[i].clock);
      assert.deepEqual(first[i].feet,next[i].feet);
      assert.notDeepEqual(first[i].head,next[i].head);
    }
    await p.evaluate(()=>{V.reduced=true;});
    await p.waitForFunction(()=>!PS.fig.a.restWorld&&!PS.fig.b.restWorld);
    await p.evaluate(()=>{V.reduced=false;});
    await p.waitForFunction(()=>PS.fig.a.restWorld&&PS.fig.b.restWorld);
    await p.keyboard.press('Space');
    await p.waitForSelector('.lg-tray .inline-dice canvas');
    await p.waitForSelector('.continue-combat');
    await p.keyboard.press('Space');
    await p.waitForSelector('.bgo[data-act=react]');
    assert.equal(await p.locator('.lg-tray').count(),0);
    const feedback=await p.evaluate(()=>{
      const e={target:'b',kind:'partial-parry',loc:'rarm',lost:3,blocked:2,armour:1};
      PitsLegend.note('resolve',e);
      const early=!!document.querySelector('.lg-impact');
      PitsLegend.note('contact',e);
      const card=document.querySelector('.lg-impact.foe');
      const text=card?.innerText;
      PitsLegend.note('settle',{});
      return [early,text,!!document.querySelector('.lg-impact')];
    });
    assert.deepEqual(feedback,[false,'Right arm −3 HP\n2 blocked · 1 armour',false]);
    for(const wave of [2,3]){
      await p.evaluate(i=>{S.fighters.b=PitsGates.rival(i);render();},wave);
      await checkFigures();
    }
    assert.deepEqual(errors,[]);
    console.log('PASS manual roll, checkpoint, defence and all three rivals as stick figures');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
