// Illustrated fighter trial. Every piece follows the existing pose, including during a replay.
// Coordinates are local to one body segment, with +y along the segment.
const PitsLegend=(()=>{
  const mode=new URLSearchParams(location.search).get('stage');
  const enabled=mode?mode==='legend':document.documentElement.hasAttribute('data-legend');
  if(enabled)document.documentElement.classList.add('legend');
  const docked=()=>enabled&&typeof pbOn==='function'&&pbOn()&&!V.replaying&&!!(V.busy?V.roll:R);
  const path=(d,fill,edge='none',w=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+edge+'" stroke-width="'+w+'"/>';
  const ink='#191423',metal='#f4c680',shade='#826047',light='#fff0bf';
  const shape=(d,c)=>path(d,c,ink,1.6);
  const stroke=(d,c,w=1)=>path(d,'none',c,w);
  function make(f){
    const body=f.e.head.parentNode;
    const kind=f.id==='a'?'sun':({elusive:'wind',shield:'stone',aggressive:'crown'}[PS.fighters?.b?.tactic]||'wind');
    const slim=kind==='wind',large=kind==='stone',royal=kind==='crown';
    const [cloth,high,dark,trim]={
      sun:['#b53227','#ff6a36','#621d29','#ffc775'],wind:['#07767e','#44e3d5','#123850','#ceffe5'],
      stone:['#404a84','#8497d3','#282039','#ffd58d'],crown:['#81316d','#e78db6','#3c203f','#ffe294']
    }[kind];
    const parts={};
    function add(key,art,behind=false){
      const layer=psSvg('g',{class:'lg-part lg-'+key,'stroke-linejoin':'round','stroke-linecap':'round'});
      body.insertBefore(layer,behind?body.firstChild:f.e.shaft);
      layer.innerHTML=art;
      parts[key]=layer;
    }
    const thigh=shape('M-10 -3Q0 -9 10 -4L13 16 9 35 6 46H-6L-10 30 -13 16Z','#332637')+
      path('M-7 3L9 1 9 21 4 34 1 20 -4 12 3 16Z','#59404a')+stroke('M-8 33L8 35M-7 37L7 39',shade,2);
    const boot=shape('M-7 -2Q0 -9 8 -2L7 15 4 38 6 45H-6L-5 36 -9 14Z','#392433')+
      path('M-6 2L6 0 4 23 1 34 -3 15Z','#70504a')+path('M1 5L6 4 3 21Z',shade)+
      stroke('M-7 7L7 4M-7 11L7 8M-5 34L5 33',metal,1.6)+shape('M-7 -4L0 -8 7 -4 6 3 0 6 -6 3Z',shade)+path('M0 -6L5 -3 0 3Z',metal);
    const foot=shape('M-6 -6L4 -8 9 -4 17 -2 19 1 14 3H-7Z','#281c29')+stroke('M5 -5L14 -2',shade,2);
    const upper=shape('M-8 0Q-6 -10 3 -8L9 -3 7 16 5 32H-6L-9 13Z','#6e4037')+
      path('M1 2L7 2 4 22 1 26 -1 12Z','#bc7952')+shape('M-10 -4Q0 -14 10 -5L11 9 5 15 -9 13Z',cloth)+
      path('M-1 -6L7 -4 9 7 2 4Z',high)+stroke('M-9 10L5 12 10 7',trim,1.7);
    const arm=shape('M-6 -3L6 -3 8 8 5 24 3 30H-4L-7 8Z','#392439')+
      path('M-4 5L7 1 4 21 -2 22Z',shade)+path('M0 6L6 3 3 18Z',metal)+stroke('M-6 6L7 2M-5 23L5 21',trim,2)+
      shape('M-4 26L3 25 6 31 2 36 -5 34 -6 30Z','#392433');
    for(const [k,art] of [['farUpper',upper],['farArm',arm],['farThigh',thigh],['farShin',boot],['farFoot',foot]]){
      add(k,art,true);parts[k].setAttribute('filter','brightness(.68)');
    }
    add('thigh',thigh);add('shin',boot);add('foot',foot);
    add('skirt',shape('M-12 -4L12 -4 18 20 11 26 0 18 -9 27 -18 19Z',dark)+
      path('M-9 0H9L11 23 0 18 -7 23Z',cloth)+stroke('M-16 16L-9 22 0 13 11 22 16 17',trim,1.5)+path('M-2 1L6 2 1 12Z',high));
    add('waist',shape('M-13 -6L12 -5 10 9 14 31 -13 31 -10 12Z',dark)+
      path('M-7 -2L11 -3 9 12 12 25 -3 23Z',cloth)+stroke('M-10 8L9 3M-11 15L10 10',high,1.8)+
      shape('M-13 17L13 20 14 29 -14 26Z','#352031')+stroke('M-12 18L12 21M-13 25L13 28',metal,1.3)+shape('M2 23L7 18 12 24 7 29Z',metal));
    add('chest',shape('M-15 -4Q-6 -11 11 -5L17 3 15 18 10 32 -10 31 -16 10Z',dark)+
      path('M-8 -4L10 -3 15 4 13 15 9 29 -3 25Z',cloth)+path('M3 -3L13 1 15 9 11 12Z',high)+
      stroke('M-11 10L5 21 14 12M-10 16L5 27 12 20',trim,1.6)+shape('M-10 -5L-4 -8 13 16 10 24Z','#523338')+
      path('M3 10L7 6 11 12 7 16Z',metal));
    add('neck',shape('M-7 -2L7 -2 8 20 -8 22Z','#633931')+shape('M-15 13L-10 8 13 10 14 16 6 26 -13 20Z',cloth)+
      stroke('M-11 13L6 19 13 14',high,2.5));
    const crest=slim?shape('M-8 -8Q-23 -29 -38 -8Q-43 -1 -43 9L-36 2 -39 13Q-31 3 -29 -5L-15 -1Z','#212036')+
      stroke('M-16 -9Q-29 -19 -37 -6',cloth,2)+shape('M-7 -8Q-25 -9 -18 -19Q-12 -24 -5 -16Z',dark):
      royal?shape('M-15 -3L-19 -25 -7 -15 0 -30 6 -14 16 -22 13 -1Z',metal)+path('M-12 -8L-13 -17 -5 -10 0 -21 4 -10 10 -14 10 -6Z',cloth):
      large?shape('M-15 7L-19 -9 -6 -18 2 -24 9 -16 15 -4 12 10Z',shade):
      shape('M-14 -6Q-12 -20 0 -18L7 -23 7 -17Q13 -15 14 -6Z',cloth)+stroke('M-11 -9Q-6 -17 6 -14',high,2);
    add('head',crest+shape('M-12 -7Q-5 -17 8 -12L12 -6 12 -1 16 5 12 6 10 13 2 15 -8 9 -14 2Z','#352132')+
      path('M-3 -4L10 -5 11 0 15 4 10 5 8 10 0 8Z','#b7714f')+path('M0 -2L12 -3 10 1 2 2Z',ink)+stroke('M6 0L10 -1',light,1.5)+
      shape('M-14 -7Q0 -15 14 -8L13 -3 1 -4 -9 3 -15 4Z',cloth)+stroke('M-13 -4L3 -9 12 -7',high,2)+
      shape('M-10 1L0 5 12 3 11 12 4 17 -8 11Z',dark)+path('M1 7L11 5 9 12 4 15Z',slim?cloth:shade)+
      stroke('M-5 5L4 9 11 6',trim,1.5)+path('M-10 -3L-5 1 -7 12 -12 7Z',trim));
    add('upper',upper+(large||royal?shape('M-15 -4L-6 -13 8 -10 15 3 9 10 -12 6Z',shade)+stroke('M-12 2L8 6 13 2',metal,3):''));
    add('arm',arm);
    for(const k of ['lleg','rleg','rarm','larm','head','chest','abdomen'])f.e[k].style.display='none';
    f.g.setAttribute('data-look',kind);
    return {parts,actor:PS.fighters[f.id],width:slim ? .87 : large ? 1.24 : royal ? 1.11 : 1};
  }
  function paint(f,L,g){
    if(f.illustration?.actor!==PS.fighters[f.id]&&f.illustration){
      Object.values(f.illustration.parts).forEach(el=>el.remove());
      f.illustration=null;
    }
    const {parts,width}=f.illustration||(f.illustration=make(f));
    const place=(key,a,b,wound,w=1,angle)=>{
      const node=parts[key],x=b[0]-a[0],y=b[1]-a[1];
      const deg=angle??Math.atan2(-x,y)*180/Math.PI;
      node.setAttribute('transform','translate('+a[0]+' '+a[1]+') rotate('+deg+') scale('+w+' 1)');
      const status=f.classes[wound];
      if(node.mark!==status){node.mark=status;node.setAttribute('class','lg-part lg-'+key+' '+String(status||'').replace('ps-part',''));}
    };
    const near=L.swap?'larm':'rarm',far=L.swap?'rarm':'larm';
    for(const back of [true,false]){
      const k=back?g.bK:g.K,toe=back?g.bF:g.F,leg=back?'lleg':'rleg';
      place(back?'farThigh':'thigh',g.H,k,leg,width);
      place(back?'farShin':'shin',k,toe,leg,width);
      const pitch=Math.atan2(k[0]-toe[0],toe[1]-k[1])*180/Math.PI;
      place(back?'farFoot':'foot',toe,k,leg,1,toe[1]>-4?0:pitch*.68);
    }
    place('skirt',g.H,g.K,'abdomen',width);
    place('waist',g.M,g.H,'abdomen',width);
    place('chest',g.Sh,g.M,'chest',width);
    place('neck',g.hd,g.Sh,'head',width);
    place('head',g.hd,g.Sh,'head');
    place('farUpper',g.oSh||g.Sh,g.bE,far,width);place('farArm',g.bE,g.bHn,far,width);
    place('upper',g.wSh||g.Sh,g.E,near,width);place('arm',g.E,g.Hn,near,width);
  }
  // Space is deliberately limited to non-decision beats. It never chooses a move.
  if(enabled)document.addEventListener('keydown',e=>{
    if(e.code!=='Space'||e.metaKey||e.ctrlKey||e.altKey||e.defaultPrevented||!pbOn()||
      !document.body.classList.contains('pa-on')||!V.awaitingContinue||V.replaying||
      document.querySelector('.modal,dialog[open]')||e.target.closest('button,a,input,textarea,select,summary,[contenteditable]'))return;
    const advance=document.querySelector('#root .bdeck [data-act="continue"]');
    if(advance){e.preventDefault();if(!e.repeat)advance.click();}
  });
  return {enabled,docked,paint};
})();
