const assert=require('node:assert/strict');
const gates=require('../experiments/pits-gates.js');
const p=gates.blank();
const win={mode:'normal',round:1,won:true,wave:1,clean:true,hurt:false,tactic:'aggressive'};
assert.deepEqual(gates.read('oops'),p);
assert.deepEqual(gates.read('{"seals":[99]}'),p);
for(const mode of ['pvp','tutorial','normal','hardcore']){
 gates.settle(p,{...win,mode,won:false,conceded:true},10);
 assert.deepEqual(p,gates.blank());
}
gates.settle(p,{mode:'tutorial',won:false},10);
assert.deepEqual(p.seals,[0]);
const reward=gates.settle(p,win,10);
assert.equal(reward.mark,true);
assert.deepEqual(reward.unlocked,['Saffron']);
assert.equal(gates.settle(p,win,10).mark,false);
assert.equal(p.days,1);
gates.settle(p,{...win,wave:2,tactic:'patient'},11);
gates.settle(p,{...win,wave:3,tactic:'shield'},12);
gates.settle(p,{...win,wave:5,mode:'hardcore',hurt:true,clean:false},13);
assert.equal(p.seals.length,12);
assert.equal(new Set(p.seals).size,12);
assert.equal(p.wins,5);
assert.deepEqual(gates.read(JSON.stringify(p)),p);
const cup=gates.blank();
for(let wave=1;wave<=3;wave++){
 const r=gates.settle(cup,{...win,wave,mode:'crown'},10);
 assert.equal(r.crown,wave===3);
 assert.deepEqual(r.unlocked,wave===3?['Eclipse']:[]);
}
assert.equal(cup.crowns,1);
assert.equal(cup.wins,0);
assert.equal(cup.days,0);
cup.hall=4;
assert.deepEqual(gates.read(JSON.stringify(cup)),cup);
console.log('PASS Twelve Gates career, daily rollover, ranks, unlocks and Crown isolation');

// A render, another render, and a replay all share one original fight tape.
const vm=require('node:vm'),fs=require('node:fs');
const ctx={
 S:{mode:'crown',phase:'over',wave:3,winnerId:'a',round:2,fighters:{a:{hp:{Head:4}},b:{tactic:'aggressive'}}},
 V:{tapeStart:{a:{hp:{Head:5}}}},
 localStorage:{getItem(){return this.value;},setItem(k,v){this.value=v;}}
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(require.resolve('../experiments/pits-gates.js'),'utf8'),ctx);
const result=()=>vm.runInContext('PitsGates.result()',ctx);
assert.match(result(),/Crown claimed/);
assert.match(result(),/Eclipse hall unlocked/);
ctx.V.replaying=true;assert.equal(result(),'');
ctx.V.replaying=false;result();
assert.equal(JSON.parse(ctx.localStorage.value).crowns,1);
ctx.S.mode='normal';ctx.S.wave=1;ctx.V.tapeStart={a:{hp:{Head:5}}};
ctx.V.capturing=true;assert.equal(result(),'');
ctx.V.capturing=false;assert.match(result(),/Red sand/);
result();
assert.equal(JSON.parse(ctx.localStorage.value).wins,1);
console.log('PASS final rival, capture, replay and duplicate reward guard');
