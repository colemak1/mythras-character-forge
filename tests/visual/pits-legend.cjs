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
    await p.waitForSelector('[data-look=sun] .lg-head');
    assert.equal(await p.locator('[data-look=wind] .lg-head').count(),1);
    await p.keyboard.press('Space');
    await p.waitForSelector('.lg-tray .inline-dice canvas');
    await p.waitForSelector('.continue-combat');
    await p.keyboard.press('Space');
    await p.waitForSelector('.bgo[data-act=react]');
    assert.equal(await p.locator('.lg-tray').count(),0);
    for(const [wave,kind] of [[2,'stone'],[3,'crown']]){
      await p.evaluate(i=>{S.fighters.b=PitsGates.rival(i);render();},wave);
      await p.waitForSelector('[data-look='+kind+'] .lg-head');
      assert.equal(await p.locator('.ps-figs .lg-head').count(),2);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS manual roll, checkpoint, defence and all three rivals without duplicate layers');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
