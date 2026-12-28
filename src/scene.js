// Панорама рисуется один раз при изменении размеров. Во время набора нет цикла отрисовки.
function paintScene(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const ratio=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);
  let seed=764139;
  const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const bg='#0b111b',mint='#caffe9';
  const mx=w*.5+Math.min(w*.277,354),my=h*.257,r=Math.min(w*.084,h*.105);
  const y0=h*.535;
  const gradient=(x,y,x2,y2,colors)=>{
    const fill=ctx.createLinearGradient(x,y,x2,y2);
    for(let i=0;i<colors.length;i++)fill.addColorStop(i/(colors.length-1),colors[i]);
    return fill;
  };
  const rect=(x,y,width,height,fill)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,width,height)};
  const disk=(x,y,r,fill)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()};
  const aura=(x,y,r,colors)=>{
    const fill=ctx.createRadialGradient(x,y,0,x,y,r);
    colors.forEach((c,i)=>fill.addColorStop(i/(colors.length-1),c));
    disk(x,y,r,fill);
  };
  const polygon=(pts,color)=>{
    ctx.beginPath();for(const [x,y] of pts)ctx.lineTo(x,y);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  };
  rect(0,0,w,h,gradient(0,0,0,h*.6,['#0c1421','#14283d','#274959','#5d9b9b']));
  aura(mx,my+40,w<700?280:540,['#73ebce68','#3289962b','#48869700']);
  for(let i=0;i<w*.105;i++){
    const x=w*rnd(),y=y0*.78*rnd();
    if(Math.hypot(x-mx,y-my)<r+5)continue;
    const s=rnd();
    disk(x,y,.38+s*.65,'rgba(194,236,255,'+(.16+rnd()*.6)+')');
    if(s>.945){
      rect(x-2.9,y-.3,5.8,.6,'#b4def075');rect(x-.32,y-3.7,.64,7.4,'#b4def075');
      aura(x,y,6,['#daf7ff35','#a6deea00']);
    }
  }
  aura(mx,my,r*3.2,['#b4ffe591','#91ffdd30','#aaeed200']);
  aura(mx,my,r*1.3,['#d1ffea92','#b5ffdf66','#a4ffdb00']);
  disk(mx,my,r,gradient(mx,my-r,mx,my+r,['#f1fff5','#b8f8dd']));
  ctx.save();
  ctx.beginPath();ctx.arc(mx,my,r,0,Math.PI*2);ctx.clip();
  for(let i=0;i<34;i++)disk(mx+r*(rnd()*2-1),my+r*(rnd()*2-1),rnd()*r*.23,'#5abaa618');
  ctx.restore();
  for(let i=0;i<54;i++){
    const x=mx+w*(rnd()-.5)*.79,y=my+r*(rnd()*2.25-.02),width=18+rnd()*165;
    rect(x,y,width,rnd()*1.6+.3,gradient(x,y,x+width,y,['#a2dfef00','#beeee434','#9fdadb00']));
  }
  function rough(a,b,amp,list){
    const [x,y]=a,[u,v]=b;
    if(u-x<3){list.push(a);return}
    const middle=[(x+u)/2,(y+v)/2+(rnd()-.5)*amp];
    rough(a,middle,amp*.62,list);rough(middle,b,amp*.62,list);
  }
  function path(points,amp){
    let out=[];
    for(let i=1;i<points.length;i++)rough(points[i-1],points[i],amp,out);
    out.push(points.at(-1));return out;
  }
  function pine(x,y,size,color){
    const b=size*.14;
    const pts=[[x,y-size]];
    for(let side of [1,-1]){
      let arr=[];
      for(let i=1;i<9;i++){
        const v=i/9;
        arr.push([x+side*b*(.1+v)*(.66+rnd()*.58),y-size*(1-v)]);
        arr.push([x+side*b*v*.39,y-size*(1-v+.045)]);
      }
      arr.push([x+side*b*.11,y-size*.12],[x+side*b*.1,y+size*.04]);
      pts.push(...(side===1?arr:arr.reverse()));
    }
    polygon(pts,color);
  }
  function ridge(points,color,trees=0,amp=10,lake=false){
    const outline=path(points.map(([x,y])=>[x*w,y*h]),amp);
    const bottom=lake?y0+1:h;
    polygon([...outline,[w+3,bottom],[-2,bottom]],color);
    if(trees){
      for(let [x,y] of outline)if(rnd()>.1)pine(x,y+2,(.26+rnd()*.74)*trees,color);
    }
  }
  ridge([[0,.35],[.25,.41],[.45,.34],[.53,.28],[.6,.36],[.655,.26],[.705,.335],[.73,.315],[.775,.42],[.815,.365],[.86,.315],[.91,.383],[.965,.275],[1,.34]],'#35616c',17,12,true);
  ridge([[0,.3],[.2,.31],[.4,.41],[.49,.4],[.55,.32],[.58,.305],[.623,.365],[.664,.423],[.692,.399],[.762,.474],[.814,.419],[.845,.389],[.9,.29],[.951,.335],[1,.34]],'#234759',9,9,true);
  ridge([[0,.25],[.32,.36],[.5,.35],[.58,.429],[.65,.386],[.702,.462],[.78,.53],[.858,.454],[.924,.359],[1,.295]],'#173448',12,10,true);
  rect(0,y0,w,h-y0,gradient(0,y0,0,h,['#3b6873','#152f41',bg,bg]));
  aura(mx,y0,90,['#7bdcc836','#66a89600']);
  for(let i=0;i<310;i++){
    const t=rnd(),x=mx+(rnd()-.5)*(w*.53),y=y0+t*t*.19*h;
    rect(x,y,rnd()*38+2,rnd()*1.2+.2,'#81c4ce32');
    const x2=mx+(rnd()-.5)*r*(2.5-t);
    rect(x2,y,rnd()*r*.62,.4+rnd(),mint+Math.round(16+68*(1-t)).toString(16));
  }
  ridge([[0,.22],[.14,.3],[.3,.35],[.5,.38],[.58,.392],[.64,.461],[.7,.53],[.79,.68],[.857,.54],[.9,.491],[.95,.387],[1,.312]],'#112638',22,8);
  ridge([[0,.29],[.12,.386],[.29,.419],[.44,.451],[.62,.576],[.77,.768],[.89,.61],[.93,.51],[1,.407]],'#0c1a29',40,9);
  for(let i=0;i<45;i++){
    const x=rnd()*.135;
    pine(w*(1-x),h*(.52+.9*x),h*(.1+.3*rnd())*(1-x*5.9),'#0c1a29');
  }
  rect(0,0,w,h,gradient(0,0,w*.82,0,[bg,'#0b111bee','#0b111bd6','#0b111b6b','#0b111b00']));
  rect(0,0,w,h,gradient(0,0,0,h*.125,['#0b111b88','#0b111b00']));
  rect(0,h*.53,w,h*.47,gradient(0,h*.53,0,h,['#0b111b00','#0b111bce',bg]));
}
