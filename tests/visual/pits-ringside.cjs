// Run with the same local server and Playwright as pits-smoke.cjs.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{window.__pitsDie=()=>1;});
    await page.goto(process.env.PITS_URL||'http://localhost:8765/experiments/practice-combat.html');
    const click=selector=>page.locator(selector).first().click({timeout:5000});
    await click('[data-val="crown"]');
    await click('[data-act="start"]');
    await click('[data-act="beginFight"]');
    await click('[data-pits="sound"]');
    assert.equal(await page.evaluate(()=>PG.sound),true);
    await click('[data-pa="flow"]');
    await page.waitForSelector('.bgo[data-act]',{timeout:30000});
    const before=await page.evaluate(()=>S.logs.length);
    await page.waitForTimeout(1200);
    assert.equal(await page.evaluate(()=>S.logs.length),before,'Flow must wait for a decision');
    await page.locator('.brow.sel').first().focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>!!R||V.busy||S.pending?.kind==='effect');
    assert.deepEqual(errors,[]);
    console.log('PASS first-click sound, Flow reaches a decision and waits, Enter confirms');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
