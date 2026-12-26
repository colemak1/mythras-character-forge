// The Pits: the dice (owner, 2026-12-25: "there's no physical dice roll"). Real solids, thrown on the sand, that bounce,
// knock into each other and come to rest under their own weight.
//
// The number is the engine's, rolled before the throw, so a seed still gives the same bout. The throw is worked out in
// full first; whichever face ends up on top is then the one that carries that number. Nothing is nudged or swapped in
// the air. Drawn by hand on the stage's canvas, in its own ink: no libraries.
(function(root){
'use strict';
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>mul(a,1/(len(a)||1));
const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const qrot=(q,v)=>{const u=[q[0],q[1],q[2]],t=mul(cross(u,v),2);return add(add(v,mul(t,q[3])),cross(u,t));};
const qaxis=(ax,a)=>{const s=Math.sin(a/2),u=unit(ax);return [u[0]*s,u[1]*s,u[2]*s,Math.cos(a/2)];},qunit=q=>{const l=Math.hypot(...q)||1;return q.map(x=>x/l);};

/* ---------- the solids, each about one across ---------- */
function points(n){
  const p=[],g=(1+Math.sqrt(5))/2;
  if(n===4)return [[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]];
  if(n===6)for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])p.push([x,y,z]);
  if(n===8)for(const s of [-1,1])p.push([s,0,0],[0,s,0],[0,0,s]);
  if(n===10){const c=.10557*1.02;p.push([0,1.02,0],[0,-1.02,0]);for(let i=0;i<10;i++){const a=i*Math.PI/5;p.push([Math.cos(a),i%2?-c:c,Math.sin(a)]);}}
  if(n===12){for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])p.push([x,y,z]);for(const s of [-1,1])for(const t of [-1,1])p.push([0,s/g,t*g],[s/g,t*g,0],[t*g,0,s/g]);}
  if(n===20)for(const s of [-1,1])for(const t of [-1,1])p.push([0,s,t*g],[s,t*g,0],[t*g,0,s]);
  return p;
}
const cache={};
function solid(n){
  if(cache[n])return cache[n];
  let P=points(n);const big=Math.max(...P.map(len)),size={4:1.16,6:1.06,8:1.06,10:1.04,12:1,20:1.06}[n];P=P.map(p=>mul(p,size/big));const faces=[],seen=new Set();
  for(let a=0;a<P.length;a++)for(let b=a+1;b<P.length;b++)for(let c=b+1;c<P.length;c++){
    let m=cross(sub(P[b],P[a]),sub(P[c],P[a]));if(len(m)<1e-6)continue;m=unit(m);let d=dot(m,P[a]);if(d<0){m=mul(m,-1);d=-d;}if(P.some(p=>dot(m,p)>d+2e-3))continue;
    const on=P.map((p,i)=>i).filter(i=>Math.abs(dot(m,P[i])-d)<2e-3),k=on.join();if(seen.has(k))continue;seen.add(k);
    const mid=mul(on.reduce((s,i)=>add(s,P[i]),[0,0,0]),1/on.length),x=unit(sub(P[on[0]],mid)),y=cross(m,x);
    on.sort((i,j)=>Math.atan2(dot(sub(P[i],mid),y),dot(sub(P[i],mid),x))-Math.atan2(dot(sub(P[j],mid),y),dot(sub(P[j],mid),x)));
    // which way up the number stands: toward the sharpest corner (a d10's outer point), or a corner of a triangle
    const far=on.slice().sort((i,j)=>n===10?Math.abs(P[j][1])-Math.abs(P[i][1]):0)[0],up=n===6?unit(sub(mul(add(P[on[0]],P[on[1]]),.5),mid)):unit(sub(P[far],mid));
    let r=9;for(let i=0;i<on.length;i++){const p=P[on[i]],e=unit(sub(P[on[(i+1)%on.length]],p));r=Math.min(r,len(cross(e,sub(mid,p))));}
    faces.push({on,n:m,mid,up,right:cross(up,m),r});
  }
  return cache[n]={n,P,faces};
}

/* ---------- the throw ---------- */
const STEP=1/240,KEEP=4;                            // physics at 240 a second, pictures at 60
// kinds: how many sides each die has. box: half the width of the ground they may land on. from: which side they come from
function simulate(kinds,rnd,box,from){
  const Y=t=>[0,t,0],D=kinds.map((n,i)=>{const s=solid(n===3||n===2?6:n),z=(rnd()-.5)*1.2;return {s,p:[from*(box+2.6+i*.5)+(rnd()-.5)*.4,2.2+rnd()*1.3+i*.25,z],v:[-from*(6+rnd()*4+box*1.3),1.5+rnd()*2.5,(rnd()-.5)*3],
    q:qunit([rnd()-.5,rnd()-.5,rnd()-.5,rnd()-.5]),w:[(rnd()-.5)*22,(rnd()-.5)*16,from*(9+rnd()*12)],still:0,track:[],in:false};});
  const hits=[];let t=0;
  for(let k=0;k<240*4;k++){
    t=k*STEP;
    for(const d of D){
      if(d.still>40)continue;
      d.v[1]-=38*STEP;d.p=add(d.p,mul(d.v,STEP));const w=len(d.w);if(w>1e-5)d.q=qunit(qmul(qaxis(d.w,w*STEP),d.q));
      // every corner that is in the ground pushes back; the push is shared, so a face lands flat
      const low=[];for(const P of d.s.P){const r=qrot(d.q,P),y=d.p[1]+r[1];if(y<0)low.push([r,y]);}
      if(low.length){
        let deep=0;for(const [r,y] of low)deep=Math.min(deep,y);
        for(let it=0;it<3;it++)for(const [r] of low){
          const v=add(d.v,cross(d.w,r)),vn=v[1];if(vn>=0)continue;
          const I=.36,rn=cross(r,[0,1,0]),e=vn<-1.6&&it===0?.38:0,j=-(1+e)*vn/(1+dot(rn,rn)/I);
          if(it===0&&vn<-2.2)hits.push({t,power:Math.min(1,-vn/9)});
          const tv=[v[0],0,v[2]],ts=len(tv);let J=[0,j,0];if(ts>1e-4){const u=mul(tv,-1/ts),ru=cross(r,u),f=Math.min(.42*j,ts/(1+dot(ru,ru)/I));J=add(J,mul(u,f));}
          d.v=add(d.v,J);d.w=add(d.w,mul(cross(r,J),1/I));
        }
        d.p[1]-=deep*.6;const drag=1-STEP*(1.3+low.length*.9);d.v[0]*=drag;d.v[2]*=drag;d.w=mul(d.w,1-STEP*(1.1+low.length*1.1));
      }
      if(Math.abs(d.p[0])<box-1)d.in=true;
      const lim=box-1.02;if(d.in||d.p[0]*from<0){if(d.p[0]>lim&&d.v[0]>0){d.p[0]=lim;d.v[0]*=-.45;hits.push({t,power:.3});}if(d.p[0]<-lim&&d.v[0]<0){d.p[0]=-lim;d.v[0]*=-.45;hits.push({t,power:.3});}}
      if(Math.abs(d.p[2])>.85&&d.p[2]*d.v[2]>0){d.p[2]=Math.sign(d.p[2])*.85;d.v[2]*=-.5;}
    }
    for(let a=0;a<D.length;a++)for(let b=a+1;b<D.length;b++){                 // die on die
      const A=D[a],B=D[b],m=sub(B.p,A.p),l=len(m);if(l>=2.02||l<1e-6)continue;const u=mul(m,1/l),rel=dot(sub(B.v,A.v),u),push=(2.02-l)*.5*(rel<0?.5:.16);
      const h=[u[0],Math.max(0,u[1])*.3,u[2]],hl=len(h)||1;A.p=sub(A.p,mul(h,push/hl));B.p=add(B.p,mul(h,push/hl));if(rel<0){const j=-rel*.75;A.v=sub(A.v,mul(u,j));B.v=add(B.v,mul(u,j));A.w=add(A.w,mul(cross(u,A.v),.1));B.w=sub(B.w,mul(cross(u,B.v),.1));if(rel<-1.5)hits.push({t,power:.5});}
      if(rel<-.2||push>.01){A.still=Math.min(A.still,20);B.still=Math.min(B.still,20);}
    }
    let all=true;for(const d of D){
      let low=9;for(const f of d.s.faces)low=Math.min(low,qrot(d.q,f.n)[1]);
      if(len(d.v)<.55&&len(d.w)<.8&&low<-.985){d.still++;}else d.still=0;
      if(d.still<=40)all=false;if(k%KEEP===0)d.track.push([d.p.slice(),d.q.slice()]);
    }
    if(all)break;
  }
  // the last degree or two: down on to the face it is lying on
  let calm=true;for(const d of D){
    let f=d.s.faces[0],best=2;for(const x of d.s.faces){const y=qrot(d.q,x.n)[1];if(y<best){best=y;f=x;}}
    if(best>-.97)calm=false;
    const n=qrot(d.q,f.n),ax=cross(n,[0,-1,0]),an=Math.acos(Math.min(1,-n[1])),end=len(ax)>1e-6?qunit(qmul(qaxis(ax,an),d.q)):d.q;
    const h=-Math.min(...d.s.P.map(P=>qrot(end,P)[1])),p0=d.p.slice(),q0=d.q;
    for(let i=1;i<=6;i++){const u=i/6;d.track.push([[p0[0],p0[1]+(h-p0[1])*u,p0[2]],len(ax)>1e-6?qunit(qmul(qaxis(ax,an*u),q0)):q0]);}
    d.down=f;d.end=end;
  }
  return {D,hits,calm,time:D[0].track.length/60};
}
const FACES={3:[1,2,3,1,2,3],2:[1,2,1,2,1,2]};
// the marks on a die, arranged so that the face (or, on a d4, the corner) that ends on top reads `value`
function number(d,sides,value,kind){
  const s=d.s;
  if(s.n===4){const top=s.P.map((P,i)=>[qrot(d.end,P)[1],i]).sort((a,b)=>b[0]-a[0])[0][1],m=[1,2,3,4],i=m.indexOf(value);[m[top],m[i]]=[m[i],m[top]];d.corners=m;d.reads=m[top];return;}
  const mark=kind==='tens'?v=>v*10===0?'00':String(v*10):kind==='units'?v=>String(v):String;
  const list=kind==='tens'||kind==='units'?[0,1,2,3,4,5,6,7,8,9]:FACES[sides]?FACES[sides].slice():s.faces.map((_,i)=>i+1);
  let top=0,y=-2;s.faces.forEach((f,i)=>{const q=qrot(d.end,f.n)[1];if(q>y){y=q;top=i;}});
  const i=list.indexOf(value);[list[top],list[i]]=[list[i],list[top]];d.marks=list.map(mark);d.top=top;d.flat=y;d.reads=list[top];
  // turned as a whole about the upright, which changes nothing about how it fell, so that the top reads the right way up
  const u=qrot(d.end,s.faces[top].up),want=(Math.random()-.5)*.5;d.yaw=Math.atan2(u[0],-u[2])*1+want;
}
const split=r=>[Math.floor(r%100/10),r%10];
// what to throw for a d100: a tens die and a units die
const percent=(r,tint)=>{const [t,u]=split(r);return [{sides:10,value:t,kind:'tens',tint},{sides:10,value:u,kind:'units',tint}];};
function cast(list,rnd,box,from){
  let best=null;for(let i=0;i<8;i++){const r=simulate(list.map(d=>d.sides),rnd,box,from);if(!best||r.calm&&(!best.calm||r.time<best.time))best=r;if(best.calm&&best.time<2.1)break;}
  best.D.forEach((d,i)=>{Object.assign(d,{tint:list[i].tint});number(d,list[i].sides,list[i].value,list[i].kind);});return best;
}

/* ---------- drawing ---------- */
const TINT={a:['#5f78d6','#4a61b8','#34468c','#ffffff'],b:['#fdfbf5','#e9e4da','#c6bfb2','#1b1a18'],where:['#3b3936','#2b2a27','#191816','#f4f3f0'],hurt:['#bd4331','#a3301f','#741f13','#fff8ef']};
const RATE=1.25;                                   // a little quicker than life
const PITCH=56*Math.PI/180,SP=Math.sin(PITCH),CP=Math.cos(PITCH),VIEW=[0,SP,CP],LIGHT=unit([-.5,1,.35]);
function mount(Sound){
  let groups=[];
  // throw some: list of {sides, value, tint, kind}; side -1 left, 1 right, 0 across the middle. Resolves when they are down
  function toss(list,side,wait,quick){
    const n=list.length,box=Math.max(2.3,n*1.12+.7),g={side,box,t:0,quick,...cast(list,Math.random,box,side||(Math.random()<.5?-1:1)),out:0};
    g.hits.sort((p,q)=>p.t-q.t);groups.push(g);if(quick)g.t=g.time+1;return wait(quick?30:g.time*1000/RATE+40);
  }
  function clear(){for(const g of groups)if(!g.out)g.out=.001;}
  function drop(){const g=groups.filter(x=>!x.out).pop();if(g)groups=groups.filter(x=>x!==g);}
  function paint(c,W,H,dpr,dt){
    groups=groups.filter(g=>g.out<1);if(!groups.length)return;
    const R=Math.max(20*dpr,Math.min(H*.074,38*dpr)),cy=H*.885;
    for(const g of groups){
      g.t+=dt*RATE/1000;if(g.out)g.out+=dt/180;while(g.hits.length&&g.hits[0].t<=g.t){const h=g.hits.shift();if(!g.quick&&!(g.last>h.t-.03)){g.last=h.t;Sound.play(h.power>.55?'dice':'tap');}}
      const cx=W*(g.side<0?.27:g.side>0?.73:.5),r=Math.min(R,W*(g.side?.46:.9)/(g.box*2)),polys=[],i=Math.min(g.t*60,1e9);
      const X=p=>cx+p[0]*r,Yy=p=>cy+(p[2]*SP-p[1]*CP)*r;
      for(const d of g.D){const k=Math.min(d.track.length-1,Math.floor(i)),p=d.track[k][0],hgt=Math.max(0,p[1]-1);c.globalAlpha=(.34-Math.min(.24,hgt*.05))*(1-g.out);c.fillStyle='#17100f';c.beginPath();c.ellipse(X(p)+r*.12,Yy([p[0],0,p[2]])+r*.1,r*(1.06+hgt*.1),r*(.78+hgt*.06),0,0,7);c.fill();}
      const order=g.D.map(d=>{const k=Math.min(d.track.length-1,Math.floor(i));return [d,d.track[k]];}).sort((a,b)=>a[1][0][2]-b[1][0][2]||a[1][0][1]-b[1][0][1]);
      c.globalAlpha=1-g.out;c.lineJoin='round';
      for(const [d,[p,q0]] of order){
        const q=d.yaw?qmul(qaxis([0,1,0],d.yaw),q0):q0,V=d.s.P.map(v=>add(qrot(q,v),p)),col=TINT[d.tint]||TINT.b,shown=d.s.faces.map((f,i)=>({f,i,n:qrot(q,f.n)})).filter(x=>dot(x.n,VIEW)>.02);
        // a heavy outline first, then the faces over it
        c.fillStyle=c.strokeStyle='#17100f';c.lineWidth=r*.2;for(const x of shown){c.beginPath();x.f.on.forEach((v,k)=>k?c.lineTo(X(V[v]),Yy(V[v])):c.moveTo(X(V[v]),Yy(V[v])));c.closePath();c.stroke();}
        for(const {f,i,n} of shown){
          const li=dot(n,LIGHT);c.fillStyle=col[li>.72?0:li>.25?1:2];c.lineWidth=r*.05;c.strokeStyle='#17100f';c.beginPath();f.on.forEach((v,k)=>k?c.lineTo(X(V[v]),Yy(V[v])):c.moveTo(X(V[v]),Yy(V[v])));c.closePath();c.fill();c.stroke();
          const put=(text,at,right,up,size)=>{const a=qrot(q,right),b=qrot(q,up),o=add(qrot(q,at),p);c.save();c.transform(a[0]*r,(a[2]*SP-a[1]*CP)*r,-b[0]*r,-(b[2]*SP-b[1]*CP)*r,X(o),Yy(o));c.scale(size/100,size/100);c.font='700 100px "Public Sans",sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=col[3];c.fillText(text,0,6);
            if(/^(6|9|60|90)$/.test(text)&&d.s.n>6)c.fillRect(-26*text.length,44,52*text.length,9);c.restore();};
          if(d.corners){for(const v of f.on){const o=sub(d.s.P[v],f.mid),u=unit(o);put(String(d.corners[v]),add(f.mid,mul(o,.5)),cross(u,f.n),u,.5);}}
          else{const t=d.marks[i];put(t,add(f.mid,d.s.n===10?mul(f.up,-.05):[0,0,0]),f.right,f.up,f.r*(t.length>1?1.02:1.34));}
        }
      }
    }
    c.globalAlpha=1;
  }
  return {toss,clear,drop,paint,percent,reset(){groups=[];},get groups(){return groups;}};
}
const api={mount,cast,simulate,solid,percent,qrot};
root.PitDice=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
