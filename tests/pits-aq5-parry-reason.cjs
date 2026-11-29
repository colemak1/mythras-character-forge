// AQ-5 (reports 20261128-185542-dcd19d4e, 20261128-185529-01deb24d: "not sure why i took damage if the parry
// succeeded"). A successful parry that lets damage through says why, with the two weapons' Sizes (Core p.95), in the
// combat log and in the Result tray, even when it blocks nothing. The rule itself is unchanged.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
function arena(){
 const output={innerHTML:'',addEventListener(){}};
 const ctx={console,URLSearchParams,setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},location:{search:''},
  sessionStorage:{getItem:()=>null},localStorage:{getItem:()=>null,setItem(){}},alert(){},
  document:{addEventListener(){},querySelector:s=>s==='#root'?output:s==='#homeLink'?{addEventListener(){}}:null,querySelectorAll:()=>[],getElementById:()=>null},
  window:{matchMedia:()=>({matches:false}),requestAnimationFrame(){}}};
 vm.createContext(ctx);
 for(const f of ['js/combat-rules.js','js/data.js','experiments/practice-character.js','experiments/practice-guidance.js','experiments/pits-view.js','experiments/pits-game.js','experiments/pits-stage.js','experiments/pits-arena.js'])
  vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx);
 vm.runInContext(fs.readFileSync(path.join(root,'experiments/practice-combat.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 return s=>vm.runInContext(s,ctx);
}
let passed=0;const test=(n,f)=>{f();passed++;console.log('PASS '+n);};
const CR=(()=>{const c={};vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(root,'js/combat-rules.js'),'utf8')+';this.CR=CombatRules;',c);return c.CR;})();

test('parryReason names both weapons, their Sizes and what the parry blocks (Core p.95)',()=>{
 const r=(a,p)=>CR.parryReason({attackSize:a,parrySize:p,attackName:'Greatsword',parryName:'Sword'});
 assert.match(r(4,2),/Sword \(Medium\) against Greatsword \(Huge\): 2 Sizes smaller, so the parry blocks none/);
 assert.match(r(3,2),/one Size smaller, so the parry blocks only half/);
 assert.match(r(2,2),/as large or larger, so the parry blocks all/);
 assert.match(CR.parryReason({attackSize:4,parrySize:2,enhanced:true}),/Enhance Parry blocks all/);
});

test('report 20261128-185529: a sword parries a greatsword, the log says why 0 was blocked',()=>{
 const run=arena();
 run(`(()=>{startRun();R=null;V.busy=false;const a=S.fighters.a,b=S.fighters.b;b.kind='human';a.kind='human';
  a.weapon='greatsword';b.weapon='sword';b.shield='none';a.str=13;a.siz=13;b.siz=30;
  for(const f of [a,b]){f.weaponGuard=null;ensureEffectState(f);f.armourLocations=Object.fromEntries(HIT_LOCS.map(l=>[l,0]));f.armor=0;
   f.prone=false;f.disarmed=false;f.impaledWeapon=null;for(const l of HIT_LOCS){f.hp[l]=100;f.maxHp[l]=100;}}
  S.phase='fight';S.disengaged=false;S.ringClearance={a:6,b:6};S.gapMetres=0;S.logs=[];
  S.pending={kind:'resolving',atk:'a',def:'b',attackTarget:60,attackRoll:{grade:2,roll:20,label:'Success',effectiveTarget:60},
   reaction:'parry',parryTool:'weapon',defenseRoll:{grade:2,roll:10},owner:null,other:null,effectsLeft:0,chosen:[],chosenLoc:'Chest',maximize:0,evaded:false};
  resolveHit();const r=R;R=null;r.callback([3,4,1]);})()`);
 const hit=JSON.parse(run('JSON.stringify(S.logs.find(l=>/hits Chest$/.test(l.title)))'));
 assert(hit,'the blow is logged');
 assert.match(hit.body,/0 parry; 0 armour; 8 HP lost\. .*parry succeeded but blocked 0 of 8: Broadsword \(Medium\) against Greatsword \(Huge\): 2 Sizes smaller/);
 assert.match(hit.detail,/Successful weapon parry: 0 absorbed\. Broadsword \(Medium\) against Greatsword \(Huge\)/);
 assert.equal(hit.meta.px.parried,true);assert.equal(hit.meta.px.parrySize,2);assert.equal(hit.meta.px.attackSize,4);
 const line=JSON.parse(run(`JSON.stringify(paBlowLine(S.logs.find(l=>/hits Chest$/.test(l.title))))`));
 assert.equal(line.head,'Wounded through a parry · Chest');
 assert.match(line.math,/^8 damage − 0 parry = 8 HP lost \(Chest 100 → 92\)\. Broadsword \(Medium\) against Greatsword \(Huge\): 2 Sizes smaller/);
 assert.match(run('paTrayHtml()'),/Wounded through a parry · Chest/);
});

test('a half parry and an unparried blow keep their wording; only a leaking parry gets the reason',()=>{
 const run=arena();
 const line=px=>JSON.parse(run(`JSON.stringify(paBlowLine({title:'Kethan hits Chest',meta:{impact:{hpLost:${px.wound}},px:${JSON.stringify(px)}}}))`));
 const half=line({total:9,blocked:5,blockedBy:'parry',afterParry:4,armour:0,wound:4,before:7,after:3,loc:'Chest',parried:true,
  parryWhy:'Sword (Medium) against Battleaxe (Large): one Size smaller, so the parry blocks only half the damage (Core p.95).'});
 assert.equal(half.head,'Wounded through a parry · Chest');assert.match(half.math,/9 damage − 5 parry = 4 HP lost .*one Size smaller/);
 const none=line({total:5,blocked:0,blockedBy:'',afterParry:5,armour:0,wound:5,before:7,after:2,loc:'Chest'});
 assert.equal(none.head,'Wounded · Chest');assert.equal(none.math,'5 damage = 5 HP lost (Chest 7 → 2).');
 const full=line({total:6,blocked:6,blockedBy:'parry',afterParry:0,armour:0,wound:0,before:7,after:7,loc:'Chest',parried:true,parryWhy:'x'});
 assert.match(full.head,/^Parried/);assert.doesNotMatch(full.math,/x$/);
});
console.log(`${passed} AQ-5 parry reason tests passed`);
