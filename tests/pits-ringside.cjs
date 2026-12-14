const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={S:{mode:'normal',fighters:{a:{name:'Hero'},b:{name:'Rival'}}},PA:{auto:false},
  V:{tapeStart:{},replaying:false,busy:true,events:[],step:0},pbOn:()=>true,render(){},esc:x=>x,
  document:{addEventListener(){},querySelector:()=>null},localStorage:{getItem:()=>null,setItem(){}}};
const api=vm.runInNewContext(fs.readFileSync(require.resolve('../experiments/pits-ringside.js'),'utf8')+';Ringside',ctx);
const original=JSON.stringify(ctx.S);
assert.equal(api.active(),false);
ctx.presentationControlsHtml=()=>'';assert.match(api.wait(),/Exchange in motion/);
api.toggle();assert.equal(api.active(),true);
for(const m of ['tutorial','pvp']){ctx.S.mode=m;assert.equal(api.active(),false);}
ctx.S.mode='normal';
assert.equal(api.describe({kind:'trip',fell:false}),'Kept footing');
assert.equal(api.describe({kind:'deflect'}),'Partial block');
const hit={target:'b',kind:'wound',loc:'chest',lost:4};
ctx.V.capturing=true;api.note('contact',hit);assert.doesNotMatch(api.side(),/Chest/);
ctx.V.capturing=false;api.note('contact',hit);assert.match(api.side(),/Rival.*Chest.*4 HP/);
ctx.V.replaying=true;assert.doesNotMatch(api.side(),/Chest/);
api.note('contact',hit);ctx.V.tapeStart={};assert.doesNotMatch(api.side(),/Chest/);
assert.equal(JSON.stringify(ctx.S),original);
console.log('PASS Flow exclusions, contact timing, replay and bout resets, no combat state changes');
const me={ap:2,apMax:3};
const preview=api.preview({live:true,me,sel:{act:'attack',ap:1}});
assert.match(preview,/2 → 1/);
assert.match(api.preview({reacting:true,me,def:{act:'react',ap:0}}),/2 → 2/);
assert.match(api.preview({live:true,me:{ap:1,apMax:2},sel:{act:'attack',ap:1}}),/Last AP/);
assert.equal(me.ap,2);
ctx.paExchanges=()=>[{entries:[]}];
ctx.R=null;
assert.equal(api.reviewButton(),'');
ctx.V.busy=false;
assert.match(api.reviewButton(),/Review exchange/);
ctx.R={label:'Initiative'};
assert.equal(api.reviewButton(),'');
console.log('PASS AP previews leave fighter state intact and review waits for the decision');
