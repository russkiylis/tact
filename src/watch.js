/* Теневое наблюдение. Ни один прогноз не управляет лентой.
   Срез [t-w,t) сравниваем с предшествующей минутой. Клавишу, отпущенную
   в будущем, нельзя использовать как уже измеренное удержание. */
const Watch=((K,H,T)=>{
  const windows=[10,20,30,60],step=5000;
  const factors=['Разброс ритма','Удержание','Перекрытия','Ускорение','Исправление','Соседние замены','Асимметрия рук'];
  const pop=m=>m<0?0:m.toString(2).split('1').length-1;
  const alerts=mask=>factors.filter((_,i)=>mask>=0&&(mask&(1<<i)));
  function slice(a,from,to){
    function lower(t){
      let l=0,h=a.length;
      while(l<h){const m=(l+h)>>1;if(a[m].t<t)l=m+1;else h=m}
      return l;
    }
    return a.slice(lower(from),lower(to));
  }
  function measure(a,at){
    const clean=a.filter(v=>v.clean&&!v.start&&K.printed(v.want)),letters=a.filter(v=>K.printed(v.want));
    const d=clean.map(v=>v.dt),typ=K.mid(d);
    const holds=letters.filter(v=>v.p.e.up!=null&&v.p.e.up<at&&!v.bad).map(v=>v.hold);
    const overlap=clean.filter(v=>v.gap!=null&&v.p.e.t-v.gap<at);
    const fixes=a.filter(v=>v.bad&&v.fix!=null&&v.p.end.t<at).map(v=>v.fix);
    const hand=side=>clean.filter(v=>v.place.hand===side).map(v=>v.dt);
    const l=hand('left'),r=hand('right'),right=K.mid(r);
    return {n:letters.length,m:d.length,median:typ,jitter:typ>0?K.mad(d,typ)/typ:null,
      hold:holds.length>=6?K.mid(holds):null,overlap:overlap.length>=6?overlap.filter(v=>v.overlap).length/overlap.length:null,
      fix:fixes.length>=2?K.mid(fixes):null,near:letters.filter(v=>v.labels.includes('neighbor')).length,
      balance:l.length>=4&&r.length>=4&&right>0?K.mid(l)/right:null};
  }
  function compare(a,b){
    if(a.n<8||a.m<5||b.n<24||b.m<14||!(b.median>0))return -1;
    const moved=(v,u,f)=>v>0&&u>0&&(v/u>=f||u/v>=f);
    return [a.jitter!=null&&b.jitter!=null&&a.jitter>b.jitter*1.4+.04,
      moved(a.hold,b.hold,1.3),
      a.overlap!=null&&b.overlap!=null&&a.overlap-b.overlap>=.12,
      a.median>0&&a.median<b.median*.8,a.fix>0&&b.fix>0&&a.fix>b.fix*1.4,
      a.near>=2&&a.near/a.n-b.near/b.n>=.04,moved(a.balance,b.balance,1.6)]
      .reduce((m,on,i)=>on?m|(1<<i):m,0);
  }
  function point(seq,at,sec,start,full=false){
    const left=at-sec*1000;
    if(left<start+60000)return full?null:-1;
    const now=measure(slice(seq,left,at),at),base=measure(slice(seq,left-60000,left),left);
    const mask=compare(now,base);
    return full?{now,base,mask}:mask;
  }
  function bounds(r,seg,end=r.activeMs){
    return [seg===0?0:r.trace.pauses[seg-1]?.t??end,r.trace.pauses[seg]?.t??end];
  }
  function sample(seq,seg,at,start){
    return [seg,T.round(at),...windows.map(sec=>point(seq,at,sec,start))];
  }
  function stream(r){
    let segment=-1,next=0;
    return end=>{
      if(!r.trace?.study||!r.trace.keys.length||r.config.style==='free')return;
      const seg=r.stats.breaks,start=bounds(r,seg,end)[0];
      if(segment!==seg){segment=seg;next=start+70000}
      if(end<next)return;
      // Ограничиваем работу при долгом простое. Пропуск останется пропуском.
      if(end-next>60000)next+=Math.floor((end-next)/step)*step;
      const trace=r.trace;
      let j=trace.keys.length-1;
      while(j>=0&&trace.keys[j].seg===seg&&trace.keys[j].t>=next-121000)j--;
      const prev=trace.keys[j];
      const first=Math.max(0,(prev?.pos??1)-1),limit=trace.keys.at(-1).pos-first+1;
      const seq=K.inspect(r,H.positions(r,limit)).filter(v=>v.seg===seg);
      while(next<=end){
        const row=sample(seq,seg,next,start);
        if(row.slice(2).some(m=>m>=0))trace.study.forecasts.push(row);
        next+=step;
      }
    };
  }
  function replay(r,seq){
    const rows=[];
    for(const [seg,list] of K.split(seq,v=>v.seg)){
      const [start,end]=bounds(r,seg);
      // Проходим только по сетке рядом с событиями, даже в повреждённо длинной записи.
      const ticks=new Set();
      for(const v of list){
        const t=start+(Math.floor((v.t-start)/step)+1)*step;
        for(let i=0;i<12;i++){
          const at=t+i*step;
          if(at>end)break;
          if(at>=start+70000)ticks.add(at);
        }
      }
      for(const at of ticks){
        const row=sample(list,seg,at,start);
        if(row.slice(2).some(m=>m>=0))rows.push(row);
      }
    }
    return rows;
  }
  function audit(rows,seqs=rows.map(r=>K.inspect(r)),source='auto'){
    const empty=()=>({n:0,yes:0,hit:0,miss:0,quiet:0,falseAlarm:0,censored:0,replay:0,live:0});
    const checks=windows.map(empty),combined=empty(),episodes=[],marks=[];
    function score(s,m,outcome,live){
      if(m<0)return;
      if(outcome===null){s.censored++;return}
      s.n++;s[live?'live':'replay']++;
      const call=pop(m)>=2;
      if(call)s.yes++;
      s[call?(outcome?'hit':'falseAlarm'):(outcome?'miss':'quiet')]++;
    }
    for(const [i,r] of rows.entries()){
      if(!K.valid(r))continue;
      const seq=seqs[i],parts=K.split(seq,v=>v.seg);
      const bursts=H.bursts(seq.map(v=>v.p));
      const live=Array.isArray(r.trace.study?.forecasts);
      if(source==='live'&&!live||source==='replay'&&live)continue;
      const points=live?r.trace.study.forecasts:replay(r,seq);
      const starts=new Map();
      for(const b of bursts){
        const seg=b.items[0].e.seg,start=bounds(r,seg)[0],items=parts.get(seg);
        if(!starts.has(seg))starts.set(seg,[]);
        starts.get(seg).push(b.at);
        episodes.push({id:r.sessionId,i:b.i,t:b.at,n:b.items.length,live,
          before:windows.map(sec=>point(items,b.at,sec,start,true))});
      }
      for(const [seg,at,...mask] of points){
        const end=bounds(r,seg)[1];
        const started=(starts.get(seg)||[]).some(t=>t>=at&&t<at+step);
        // Ошибка у правого края может оказаться началом ещё не завершившейся
        // серии. Для отрицательного ответа ей тоже даём полные пять секунд.
        const open=at+2*step>end&&!started&&slice(parts.get(seg)||[],at,at+step).some(v=>v.bad&&v.t+step>end);
        const result=at+step>end||open?null:started;
        for(const [j,x] of mask.entries())score(checks[j],x,result,live);
        const best=mask.reduce((a,b)=>a<0||pop(b)>pop(a)?b:a,-1);
        score(combined,best,result,live);
        if(pop(best)>=2)marks.push({id:r.sessionId,seg,at,live,mask,result});
      }
    }
    return {windows,combined,checks,episodes,marks};
  }
  return {windows,factors,pop,alerts,measure,compare,point,stream,replay,audit};
})(typeof module!=='undefined'&&module.exports?require('./kinetics.js'):Kinetics,
   typeof module!=='undefined'&&module.exports?require('./chronicle.js'):Chronicle,
   typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt);
if(typeof module!=='undefined'&&module.exports)module.exports=Watch;
