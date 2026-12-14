// python3 scripts/build-pits-offline.py /tmp/The-Pits.html && node tests/visual/pits-offline.cjs /tmp/The-Pits.html
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:800},offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{window.__pitsDie=n=>n===100?47:1;});
    await page.goto(pathToFileURL(process.argv[2]).href);
    const click=selector=>page.locator(selector).first().click({timeout:5000});
    for(const sel of ['[data-val=crown]','[data-act=start]','[data-act=beginFight]','[data-pits=sound]','.rbtn'])await click(sel);
    await page.waitForFunction(()=>{
      const canvas=document.querySelector('.inline-dice-tray:not([hidden]) canvas');
      if(!canvas||V.roll.settled)return false;
      const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      if(!pixels.some(v=>v))return false;
      const frame=canvas.toDataURL();
      if(!window.firstFrame)window.firstFrame=frame;
      return window.firstFrame!==frame;
    },null,{timeout:4000});
    await page.waitForSelector('.is-settled .inline-dice-tray canvas',{timeout:5000});
    await click('[data-pa=flow]');
    await page.waitForFunction(()=>!!document.querySelector('.bgo[data-act]')||V.roll?.defs?.[0].sides===100);
    if(await page.locator('.bgo[data-act]').count())await click('.bgo[data-act]');
    await page.waitForSelector('.inline-dice-tray:not([hidden]) canvas',{timeout:5000});
    const result=page.locator('.percentile-total').first();
    await result.waitFor({timeout:10000});
    assert.equal(await result.textContent(),'40 + 7 = 47');
    assert.ok(await page.locator('.inline-dice-tray canvas').isVisible());
    assert.deepEqual(errors,[]);
    console.log('PASS offline moving dice, manual initiative, automatic percentile pair and total');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
