// The Special Effect advice (owner, 2026-12-31): every offered effect gets a reason, and it follows the situation.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const E=require('../experiments/pit/engine.js'),P=require('../experiments/pit/foes.js'),Adv=require('../experiments/pit/advice.js');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js/data.js'),'utf8')+
  '\n;globalThis.out={WEAPONS,FATIGUE_TABLE,key:practiceWeaponKey,unsupported:practiceUnsupportedReason}',ctx);
const T=E.tables(ctx.out);
(async()=>{
  let seen=0,bled=0,bare=0;
  for(let seed=0;seed<800;seed++){
    let bout;
    bout=E.createBout({tables:T,a:P.HOUSE[seed%4],b:P.LADDER[seed%10],seed,ask:async(id,q)=>{
      if(q.k==='effect'){
        const out=Adv.advise(bout,id,q,()=>60);seen++;
        assert.deepEqual(out.map(x=>x.id).sort(),[...q.list].sort());
        for(const x of out)assert(Number.isFinite(x.score)&&x.why&&!/NaN|undefined/.test(x.why),x.id+': '+x.why+' seed '+seed);
        const foe=bout.other(bout.F[id]),b=out.find(x=>x.id==='bleed');
        if(b&&foe.bleeding){bled++;assert(b.score<5,'bleeding twice');}
        const s=out.find(x=>x.id==='bypassArmour');
        if(s&&Object.values(foe.armour).every(v=>!v)){bare++;assert(s.score<5,'skips armour nobody wears');}
      }
      return E.computer(bout,id,q);
    }});
    await bout.run();
  }
  assert(seen>500&&bled>0,'seen '+seen+', bled '+bled);
  console.log('PASS advice on '+seen+' picks ('+bled+' already bleeding, '+bare+' unarmoured)');
})().catch(e=>{console.error(e);process.exit(1);});
