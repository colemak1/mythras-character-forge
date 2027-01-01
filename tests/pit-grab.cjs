// A weapon left in the wound can be taken hold of again and pulled out (Core p.97; owner, 2026-12-31).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const E=require('../experiments/pit/engine.js'),P=require('../experiments/pit/foes.js');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js/data.js'),'utf8')+
  '\n;globalThis.out={WEAPONS,FATIGUE_TABLE,key:practiceWeaponKey,unsupported:practiceUnsupportedReason}',ctx);
const T=E.tables(ctx.out);
(async()=>{
  let offered=0,pulled=0;
  for(let seed=0;seed<600&&pulled<5;seed++){
    let bout,left=false;
    bout=E.createBout({tables:T,a:{...P.HOUSE[seed%4],kind:'human',side:null},b:P.LADDER[seed%10],seed,emit:async e=>{
      if(left&&e.t==='withdraw'&&e.atk==='a'){pulled++;left=false;assert.equal(bout.F.a.disarmed,false);assert.equal(bout.F.a.stuck,null);
        assert(!bout.F.b.lodged.some(w=>w.by==='a'&&w.loc===e.loc));}
    },ask:async(id,q)=>{
      if(id==='a'&&q.k==='impale'){left=true;return 'leave';}
      if(id==='a'&&q.k==='turn'&&left){const o=q.opts.find(x=>x.id==='pull');if(o){offered++;assert.match(o.label,bout.F.a.stuck?/^Pull/:/^Grab/);return 'pull';}}
      return E.computer(bout,id,q);
    }});
    await bout.run();
  }
  assert(offered>0,'never offered the grab');assert(pulled>0,'never pulled a left weapon out');
  console.log('PASS a left weapon can be grabbed and pulled out ('+offered+' tries, '+pulled+' pulled)');
})().catch(e=>{console.error(e);process.exit(1);});
