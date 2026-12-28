/* Агрегация без смешивания заданий и без фиктивного предыдущего периода. */
const Metrics = ((T,A)=>{
  const moscow=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'});
  const dayKey=t=>moscow.format(new Date(t));
  const day=t=>Date.parse(dayKey(t)+'T00:00:00Z')/86400000;
  function range(rows,days,now=Date.now()){
    const end=day(now);
    return rows.filter(r=>!days||(day(r.startedAt)>end-days&&day(r.startedAt)<=end))
      .sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
  }
  function signature(r){
    const c=r.config;
    return JSON.stringify([c.lang,c.subset,c.style,c.groups,r.limitSec,r.hintsUsed,r.technique,A.activeIn(c),r.stop==='recovered']);
  }
  function series(rows){
    const byKind=new Map();
    for(const r of rows){
      const id=signature(r);
      if(!byKind.has(id))byKind.set(id,{id,rows:[],ref:r});
      byKind.get(id).rows.push(r);
    }
    return [...byKind.values()];
  }
  function firstSeries(options,preferred){
    return options.find(x=>x.id===preferred)||options.find(x=>x.ref.config.style==='mix')||
      options.find(x=>A.eligible(x.ref.config))||options[0];
  }
  const rate=(hits,duration)=>duration>=5000?T.round(12000*hits/duration):null;
  const pct=(hits,n)=>n?T.round(hits*100/n):null;
  function trace(rows){
    if(rows.length>1){
      return rows.slice(0,36).reverse().map(r=>{
        const s=r.stats;
        return {time:r.startedAt,session:r.sessionId,words:rate(s.correct,r.activeMs),
          acc:r.config.style==='free'?null:pct(s.correct,s.presses),
          ms:T.quantile(Object.values(s.pairs).flatMap(v=>v.ms)),count:s.presses,errors:s.presses-s.correct};
      });
    }
    const {activeMs,stats,config}=rows[0];
    if(activeMs<5000)return [];
    const total=Math.ceil(activeMs/10000),step=Math.max(1,Math.ceil(total/20)),out=[];
    for(let a=0;a<total;a+=step){
      const from=a*10000;
      let to=Math.min((a+step)*10000,activeMs);
      if(activeMs-to<5000)to=activeMs;
      let hits=0,errors=0;
      // Последнее нажатие может попасть в новый интервал точно на границе ручного финиша.
      const last=to===activeMs?stats.rhythm.length:Math.min(stats.rhythm.length,Math.ceil(to/10000));
      for(let i=a;i<last;i++){
        hits+=stats.rhythm[i]?.[0]||0;errors+=stats.rhythm[i]?.[1]||0;
      }
      out.push({from,to,words:rate(hits,to-from),acc:config.style==='free'?null:pct(hits,hits+errors),
        count:hits+errors,errors});
      if(to===activeMs)break;
    }
    return out;
  }
  function compared(selected,others,evidence){
    const ref=selected[0],c=ref.config;
    if(ref.stop==='recovered'||c.style==='free'||c.style==='exact'||c.style==='pairs')return null;
    const candidates=[];
    for(const group of series(others)){
      const r=group.ref;
      if(r.stop==='recovered'||r.config.lang!==c.lang||!['exact','pairs'].includes(r.config.style)||
        r.technique!==ref.technique||r.hintsUsed!==ref.hintsUsed)continue;
      const pool=T.sum(group.rows);
      for(const [p,v] of Object.entries(pool.pairs)){
        if(p.includes(' ')||v.ms.length<5)continue;
        const item=evidence.get(p);
        if(!item||item.n<5||item.ms===null)continue;
        const otherMs=T.quantile(v.ms);
        candidates.push({label:p,ms:item.ms,n:item.n,otherMs,otherN:v.ms.length,other:r,score:item.score,
          reliability:Math.min(item.n,v.ms.length)});
      }
    }
    candidates.sort((a,b)=>b.score-a.score||b.reliability-a.reliability);
    return candidates[0]||null;
  }
  function measure(rows,period){
    const r=rows[0],free=r.config.style==='free';
    const s=T.sum(rows),summary=T.summary(s,0);
    let time=0,validTime=0,hits=0,pause=0,focus=0,groups=0;
    const picks={};
    for(const row of rows){
      time+=row.activeMs;pause+=row.pausedMs;
      if(row.activeMs>=5000){validTime+=row.activeMs;hits+=row.stats.correct}
      const a=row.config.adapt;
      if(a){
        focus+=a.focused;groups+=a.groups;
        for(const [k,n] of Object.entries(a.picks))picks[k]=(picks[k]||0)+n;
      }
    }
    summary.wpm=rate(hits,validTime);summary.cpm=validTime>=5000?T.round(60000*hits/validTime):null;
    if(free)summary.accuracy=summary.accuracyFirst=null;
    const full=A.evidence(s),fe=A.withOrdinary(new Map(full),rows);
    const ranked=A.sortCandidates(fe.values()).filter(x=>x.label.trim()&&
      (r.config.style!=='words'||A.possibleWords(r.config,x.label).length));
    const chosen=A.prioritized(ranked);
    const keys=Object.entries(T.keyRows(s)).map(([key,v])=>({key,n:v.first,bad:free?null:v.bad,
      rate:free?null:pct(v.bad,v.first),ms:T.quantile(v.ms),nMs:v.ms.length,
      p90:T.quantile(v.ms,.9),hold:T.quantile(v.hold),recover:T.quantile(v.recover),
      wrong:Object.entries(v.wrong).sort((a,b)=>b[1]-a[1]),score:fe.get(key)?.score||0}));
    const pairs=Object.entries(s.pairs).map(([key,v])=>({key,n:v.first,bad:free?null:v.bad,
      rate:free?null:pct(v.bad,v.first),ms:T.quantile(v.ms),nMs:v.ms.length,
      p90:T.quantile(v.ms,.9),gap:T.quantile(v.gap),slow:v.slow.length,score:fe.get(key)?.score||0}));
    const corrections=Object.values(s.keys).flatMap(v=>v.recover);
    const transfer=[];
    if(focus){
      for(const [label,{plain,extra}] of Object.entries(A.splitPairs(rows))){
        if(label.includes(' ')||plain.ms.length<5||extra.ms.length<5)continue;
        const item=v=>({n:v.ms.length,ms:T.quantile(v.ms),first:v.first,bad:v.bad});
        transfer.push({label,plain:item(plain),extra:item(extra),priority:picks[label]||0});
      }
      transfer.sort((a,b)=>b.priority-a.priority||b.plain.n-a.plain.n);
    }
    return {s,summary,keys,pairs,focus,groups,picks,time,validTime,pause,free,chosen,ranked,transfer,
      cleanBase:T.quantile(Object.entries(s.pairs).filter(([k])=>!k.includes(' ')).flatMap(([,v])=>v.ms)),
      corrected:corrections.length,fix:T.quantile(corrections),spent:corrections.reduce((a,b)=>a+b,0),
      days:new Set(rows.map(x=>dayKey(x.startedAt))).size,plot:trace(rows),comparison:compared(rows,period,full)};
  }
  return {dayKey,range,signature,series,firstSeries,trace,measure,compared};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
typeof module!=='undefined'&&module.exports?require('./adaptive.js'):Adapt);
if(typeof module!=='undefined'&&module.exports)module.exports=Metrics;
