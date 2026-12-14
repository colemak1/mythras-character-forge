// Run against a local Pits page or a standalone build via PITS_URL.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{let seq=0;window.__pitsDie=n=>n===100?(seq++%2?10:87):1;});
    await page.goto(process.env.PITS_URL||'http://localhost:8765/experiments/practice-combat.html');
    const click=q=>page.locator(q).first().click();
    const state=()=>page.evaluate(()=>JSON.stringify([S.logs,S.pending,S.fighters,PB.def,PB.fx]));
    const height=()=>page.locator('.ps-stage').evaluate(e=>e.clientHeight);
    for(const q of ['[data-val=crown]','[data-act=start]','[data-act=beginFight]','[data-act=speed]','[data-pa=flow]'])await click(q);
    await page.waitForSelector('[data-pa=def]');
    const first=await state(),size=await height();
    await click('[data-pa=review]');
    assert.match(await page.innerText('#rs-review'),/Choose a defence/);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#rs-review',{state:'detached'});
    assert.equal(await state(),first);
    await click('[popovertarget=rs-options]');
    assert.equal(await page.locator('[data-pa=report]').isVisible(),true);
    await page.keyboard.press('Escape');
    await click('.guidance-toggle');
    assert.equal(await page.locator('.brecbox.is-rec').count(),0);
    await page.locator('.plate.you .zone').first().hover();
    assert.match(await page.innerText('.binfo-body'),/location HP/);
    await click('[data-pa=def][data-val=none]');
    assert.match(await page.innerText('.rs-budget'),/3 → 3/);
    await click('[data-pa=def][data-val=parry]');
    assert.match(await page.innerText('.rs-budget'),/3 → 2/);
    await click('.bgo');
    await page.waitForSelector('.bfx');
    assert.equal(await height(),size);
    assert.equal(await page.locator('.rs-award .rs-grade').count(),2);
    assert.equal(await page.locator('.bfx.rec').count(),0);
    await click('[data-act=skipEffect]');
    await page.waitForSelector('.bgo[data-act=attack]');
    await click('.bgo[data-act=attack]');
    await page.waitForFunction(()=>paExchanges().length>=2&&!V.busy&&!R&&!!document.querySelector('[data-pa=review]'));
    const second=await state();
    await click('[data-pa=review]');
    const count=await page.evaluate(()=>paExchanges().length);
    for(let i=count;i>1;i--){
      assert.equal(await page.innerText('#rs-title'),'Exchange '+i+' of '+count);
      await page.keyboard.press('ArrowLeft');
    }
    assert.match(await page.innerText('#rs-title'),/Exchange 1 of/);
    assert.match(await page.innerText('#rs-review'),/Parried/);
    await page.keyboard.press('ArrowRight');
    assert.match(await page.innerText('#rs-title'),/Exchange 2 of/);
    await click('#rs-review [data-close]');
    assert.equal(await state(),second);
    assert.deepEqual(errors,[]);
    console.log('PASS review navigation, decisions preserved, guidance, AP, body map, constant arena height');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
