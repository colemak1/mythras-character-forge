// The dice of the rebuilt Pits (experiments/pit/dice.js): the solids are right, a throw always comes to rest flat, on the
// ground and inside its patch, and the face on top reads the number the engine rolled.
const assert=require('node:assert/strict'),D=require('../experiments/pit/dice.js'),{rngFrom}=require('../experiments/pit/engine.js');
for(const [n,f,p] of [[4,4,3],[6,6,4],[8,8,3],[10,10,4],[12,12,5],[20,20,3]]){const s=D.solid(n);assert.equal(s.faces.length,f,'d'+n+' faces');for(const x of s.faces)assert.equal(x.on.length,p,'d'+n+' corners on a face');}
console.log('PASS six solids');
let n=0,slow=0,longest=0,total=0;const from=[];
for(let i=0;i<1200;i++){
  const r=rngFrom(i*31+5),roll=1+Math.floor(r()*100),list=i%3?D.percent(roll,'a'):[20,[2,3,4,6,8,10,12][i%7],[4,6,8,10][i%4],6].slice(0,2+i%3).map(s=>({sides:s,value:1+Math.floor(r()*s),tint:'hurt'}));
  const box=Math.max(2.3,list.length*1.12+.7),g=D.cast(list,r,box,i%2?1:-1);assert(g.calm,'throw '+i+' never settled');longest=Math.max(longest,g.time);total+=g.time;if(g.time>2.2)slow++;
  g.D.forEach((d,k)=>{const y=Math.min(...d.s.P.map(P=>D.qrot(d.end,P)[1])),p=d.track[d.track.length-1][0];assert(Math.abs(p[1]+y)<.01,'throw '+i+': a die floats or sinks');assert(Math.abs(p[0])<=box&&Math.abs(p[2])<=1,'throw '+i+': off the patch');
    assert.equal(d.reads,list[k].value,'throw '+i+' reads '+d.reads+', not '+list[k].value);if(d.s.n!==4)assert(d.flat>.999,'throw '+i+': the top is not flat');
    for(const [q] of d.track)for(const x of q)assert(Number.isFinite(x));n++;});
  if(i%3){const [t,u]=g.D.map(d=>d.reads);assert.equal((t*10+u)||100,roll);}
  for(let a=0;a<g.D.length;a++)for(let b=a+1;b<g.D.length;b++){const p=g.D[a].track.at(-1)[0],q=g.D[b].track.at(-1)[0],l=Math.hypot(p[0]-q[0],p[2]-q[2]);assert(l>1.35,'throw '+i+': two dice in one place ('+l.toFixed(2)+')');}
}
assert(slow<60,slow+' slow throws');console.log('PASS '+n+' dice thrown: average '+(total/1200).toFixed(2)+' s, longest '+longest.toFixed(2)+' s');
