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
    await p.keyboard.press('Space');
    await p.waitForSelector('.lg-tray .inline-dice canvas');
    await p.waitForSelector('.continue-combat');
    await p.keyboard.press('Space');
    await p.waitForSelector('.bgo[data-act=react]');
    assert.equal(await p.locator('.lg-tray').count(),0);
    for(const wave of [2,3]){
      await p.evaluate(i=>{S.fighters.b=PitsGates.rival(i);render();},wave);
      await checkFigures();
    }
    assert.deepEqual(errors,[]);
    console.log('PASS manual roll, checkpoint, defence and all three rivals as stick figures');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
