// AQ-4 (docs/auto-queue.md): reports 20261121-230341-0cd909f6 ("left elbow still always backwards at the end of
// fights") and 20261121-230211-ac7dcee2 ("finishing blow looks awkward here"). Both end with the winner lowering the
// sword and celebrating; in every frame of that the winner's free arm was drawn with its elbow bent backwards (the
// victory and celebration poses hung the hand with the elbow in front). The finishing blows are replayed here with
// the reports' seeds; the free arm must bend the way an elbow does through the whole end of the fight, with the hand
// where it was. (The other wrong-way joints in those finishing blows are FR-35, behind ?stage=joints, PR #398.)
const assert=require('node:assert/strict');
const C=require('../experiments/pits-cine.js');
let passed=0;const test=(n,f)=>{f();passed++;console.log('PASS '+n);};
C.keep(0);
const W={sword:{kind:'blade',len:92},spear:{kind:'spear',len:150,hands:2}};
// signed bend at the elbow, in the fighter's frame: positive is the way an elbow bends
function bend(a,mid,end,f){
  const x1=mid[0]-a[0],y1=mid[1]-a[1],x2=end[0]-mid[0],y2=end[1]-mid[1];
  return Math.atan2(x1*y2-y1*x2,x1*x2+y1*y2)*180/Math.PI*f;
}
const REPORTS=[
  {name:'20261121-230341 (sword against sword and heater, Impale kept hold of in the right leg)',bw:'sword',shield:true,seed:520350049,
    blow:{outcome:'wound',loc:'rleg',lost:10,defeated:true,lodge:true,held:true}},
  {name:'20261121-230211 (sword against spear, Trip and Maximise Damage, chest)',bw:'spear',seed:38193076,
    blow:{outcome:'wound',loc:'chest',lost:10,defeated:true,fall:'sit'}},
];
function finish(rp,swap){
  const M={a:C.fighter('a',W.sword,!!swap,{}),b:C.fighter('b',W[rp.bw],false,rp.shield?{shield:true,shieldKey:'heater'}:{})};
  M.a.pair.seed=rp.seed;
  const g=C.gap(W.sword,W[rp.bw],'long');C.place(M.a,0,g,'guard');C.place(M.b,0,g,'guard');
  C.intent(M.a,200,'attack',.5);
  const r=C.blow(M,'a',900,rp.blow);M.b.over=true;
  const e1=C.lower(M.a,r.end),e2=C.celebrate(M.a,e1);
  return {M,t0:r.end,e1,e2};
}
for(const rp of REPORTS)for(const swap of [false,true]){
  test(rp.name+(swap?', left-handed winner':'')+': the winner\'s free elbow bends the right way while lowering and celebrating',()=>{
    const {M,t0,e2}=finish(rp,swap);let worst=180,n=0;
    for(let t=t0;t<=e2;t+=16){C.pose(M.a,t);const j=C.joints(M.a,t);worst=Math.min(worst,bend(j.oS,j.oE,j.oHn,M.a.face));n++;}
    assert(n>100,'too few frames');
    assert(worst>-8,'the free elbow bends '+worst.toFixed(0)+' degrees the wrong way');
  });
}
test('the victory stance: the free hand is where it was (only the elbow moved)',()=>{
  const {M,e1}=finish(REPORTS[0]);C.pose(M.a,e1);const j=C.joints(M.a,e1);
  // (the hand of POSE.victory's free arm, o:[-6,-54], from the shoulder, in the fighter's frame)
  const dx=(j.oHn[0]-j.oS[0])*M.a.face,dy=j.oHn[1]-j.oS[1];
  assert(Math.abs(Math.hypot(dx,dy)-Math.hypot(6,54))<3,'the free hand moved: '+dx.toFixed(0)+','+dy.toFixed(0));
  assert(bend(j.oS,j.oE,j.oHn,M.a.face)>30,'the elbow is not bent the way an elbow bends');
});
console.log(passed+' passed');
