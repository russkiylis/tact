/* Долговременная память воспроизводится из первичных JSON. Дни считаются по Москве.
   Специально подобранные фразы не подтверждают перенос навыка на обычный материал. */
const Recall=((T,A,H,M,X,B)=>{
  const DAY=86400000,steps=[1,3,7,14,30];
  const dayNumber=stamp=>Math.round(Date.parse(M.dayKey(stamp)+'T00:00:00Z')/DAY);
  const dayLabel=n=>new Date(n*DAY).toISOString().slice(0,10);
  const compatible=(r,c,hints,limit,technique)=>r.config.lang===c.lang&&r.config.subset===c.subset&&
    r.config.style===c.style&&r.config.groups.join(' ')===c.groups.join(' ')&&r.technique===technique&&
    r.hintsUsed===hints&&r.limitSec===limit&&r.stats.first>=10&&r.activeMs>=5000&&r.stop!=='recovered';
  function merge(bins,label,first,bad,ms,subs={}){
    if(!bins.has(label))bins.set(label,H.freshBin(label));
    const v=bins.get(label);
    v.first+=first;v.bad+=bad;
    for(const m of ms)v.ms.push(m);
    for(const [k,n] of Object.entries(subs))v.confusions[k]=(v.confusions[k]||0)+n;
  }
  function ordinary(rows,bins=new Map(),max=5){
    for(const r of rows){
      if(r.trace){
        const list=H.positions(r);
        for(let i=1;i<=max;i++)H.collect(list,i,'plain',bins,'',false,true);
        continue;
      }
      const a=r.config.adapt;
      const split=a?.focused?A.splitPairs([r]):null;
      const incoming={};
      for(const [p,v] of Object.entries(r.stats.pairs)){
        const item=split?split[p].plain:v;
        merge(bins,p,item.first,item.bad,item.ms);
        if(!/\s/.test(p)){
          const dest=incoming[p[1]]??=[];
          for(const ms of item.ms)dest.push(ms);
        }
      }
      for(const [k,v] of Object.entries(r.stats.keys)){
        let first=v.first,bad=v.bad;
        if(split)for(const [p,{extra:e}] of Object.entries(split)){
          if(p[1]===k){first-=e.first;bad-=e.bad}
        }
        merge(bins,k,Math.max(0,first),Math.max(0,bad),incoming[k]||[],split?{}:v.wrong);
      }
      if(!split)for(const [k,ms] of Object.entries(r.stats.triples))merge(bins,k,0,0,ms);
    }
    return bins;
  }
  function kind(label){
    if(label.length<=2){
      if(label.startsWith(' '))return 'start';
      if(label.endsWith(' '))return 'end';
      if(label.includes('\n'))return 'line';
      return 'body';
    }
    return (/\s/.test(label)?'across':'inside')+label.length;
  }
  function baselines(bins){
    const groups=new Map();let first=0,bad=0;
    for(const [label,v] of bins){
      if(label.length===1){first+=v.first;bad+=v.bad;continue}
      const key=kind(label);
      if(!groups.has(key))groups.set(key,[]);
      const a=groups.get(key);
      for(const ms of v.ms)a.push(ms);
    }
    return {rate:first?bad/first:0,ms:new Map([...groups].map(([k,a])=>[k,a.length>=12?T.quantile(a):null]))};
  }
  function observe(v,baseline,old){
    const label=v.label,min=label.length===1?8:5,n=v.ms.length,ms=T.quantile(v.ms);
    const base=baseline.ms.get(kind(label))||null,ratio=base&&n?ms/base:null;
    const rate=v.first?v.bad/v.first:0;
    const wrong=v.first>=min&&v.bad>=2&&rate>=Math.max(.075,baseline.rate*1.18);
    const timed=n>=min&&ratio!==null;
    const slow=timed&&(old?.slow?ratio>=1.15:ratio>1.25);
    const reliable=wrong||timed;
    const [sub,count]=Object.entries(v.confusions).sort((a,b)=>b[1]-a[1])[0]||[];
    // Два первых промаха с долгим восстановлением при прочих равных важнее
    // быстрых одиночных. Цена исправления сама по себе приоритет не включает.
    const fix=T.quantile(v.fix),cost=wrong?
      .15*Math.min(1,(v.retries||0)/Math.max(1,v.bad))+
      (v.fix.length>=2&&baseline.ms.get('body')>0 ? .15*Math.min(1,Math.max(0,fix/baseline.ms.get('body')-1)):0):0;
    const score=(1+cost)*((wrong?3.5*rate*v.first/(v.first+5):0)+(slow?Math.min(1.65,ratio-1)*n/(n+6):0))*
      (label.length===2?(/\s/.test(label)?.7:1):label.length===1?.89:.72);
    // У старых троек есть только чистые времена. Они не доказывают точность.
    const clean=timed&&ratio<1.15&&v.first>=min&&v.bad===0;
    return {label,n,first:v.first,bad:v.bad,ms,base,ratio,rate,slow,wrong,score,reliable,clean,
      confusedWith:count>=2?sub:null,subCount:count||0,fix,retries:v.retries||0};
  }
  function eligible(c,k){
    return A.feasible(c,k)&&(c.style!=='words'||A.possibleWords(c,k).length>0);
  }
  function profile(rows,c,hints,limit,technique='unknown',now=Date.now()){
    const today=dayNumber(now),priorities=new Map(),records=new Map(),days=new Map();
    const data={today,technique,limit,records,priorities,days,rows:[],list:[],mirrorSeed:X.pool(),mirrors:new Map()};
    if(!A.eligible(c))return data;
    // Из общей карты берём только число чистых повторов до порога.
    // Ошибки, времена и направление подстройки остаются в совместимом профиле.
    data.globalCounts=new Map();
    const counted=new Set();
    for(const r of rows){
      if(r.config.lang!==c.lang||r.config.style==='free'||r.stop==='recovered'||
          dayNumber(r.startedAt)>today||counted.has(r.sessionId))continue;
      counted.add(r.sessionId);
      for(const [label,v] of Object.entries(r.stats.pairs)){
        if(!v.ms.length||/\s/.test(label))continue;
        data.globalCounts.set(label,Math.min(T.MIN_N,(data.globalCounts.get(label)||0)+v.ms.length));
      }
    }
    const filtered=rows.filter(r=>compatible(r,c,hints,limit,technique)&&dayNumber(r.startedAt)<=today)
      .sort((a,b)=>a.startedAt.localeCompare(b.startedAt));
    data.rows=filtered;
    for(const r of filtered){
      const d=dayNumber(r.startedAt);
      if(!days.has(d))days.set(d,[]);
      days.get(d).push(r);
    }
    // У редких переходов копим наблюдения между днями только до первого уверенного вывода.
    const pending=new Map();
    for(const [day,part] of days){
      const sample=ordinary(part),base=baselines(sample);
      for(const [label,v] of sample){
        if(!label.trim()||!eligible(c,label)||!v.first&&!v.ms.length)continue;
        const entry=records.get(label)||{label,total:0,bad:0,days:0,weakDays:0,streak:0,last:null,
          firstSeen:day,latestSeen:day,weakAt:null,due:null,events:[],n:0};
        records.set(label,entry);
        entry.total+=v.first;entry.bad+=v.bad;entry.days++;entry.latestSeen=day;entry.n+=v.ms.length;
        let observation=observe(v,base,entry.last);
        if(!observation.reliable){
          let partial=pending.get(label);
          if(!partial||day-partial.start>28){
            partial={...H.freshBin(label),start:day,ratios:[]};
            pending.set(label,partial);
          }
          merge(pending,label,v.first,v.bad,v.ms,v.confusions);
          for(const t of v.fix)partial.fix.push(t);
          partial.retries+=v.retries;
          if(observation.base)for(const m of v.ms)partial.ratios.push(m/observation.base*1000);
          const multi=observe({...partial,ms:partial.ratios},{ms:new Map([[kind(label),1000]]),rate:base.rate},entry.last);
          if(!multi.reliable)continue;
          observation={...multi,ms:T.quantile(partial.ms),base:null,pooled:true};
        }
        pending.delete(label);
        const p={...observation,day};
        if(entry.firstReliable===undefined)entry.firstReliable=day;
        entry.last=p;entry.events.push(p);
        if(p.wrong||p.slow){
          entry.weakDays++;entry.weakAt=day;entry.streak=0;entry.due=day+1;
        }else if(p.clean&&entry.weakAt!==null&&day>entry.weakAt){
          if(day>=entry.due){
            entry.streak++;
            entry.due=day+steps[Math.min(steps.length-1,entry.streak)];
          }
        }
      }
    }
    for(const entry of records.values()){
      const p=entry.last;
      if(!p||!entry.weakDays)continue;
      const age=today-p.day;
      const review=age>28||!p.score;
      const due=entry.due!==null&&entry.due<=today;
      entry.state=!review?(entry.weakDays>1?'повторяется':'есть сигнал'):due?'проверить':entry.streak?'закрепляется':'наблюдаем';
      const score=review?(due?.09+Math.min(.08,(today-entry.due)*.005):0):
        p.score*(1+Math.min(3,entry.weakDays-1)*.18)*Math.pow(.5,age/14);
      entry.score=score;
      if(score>0)priorities.set(entry.label,{...p,score,review});
      data.list.push(entry);
    }
    data.list.sort((a,b)=>b.score-a.score||b.weakDays-a.weakDays||b.total-a.total);
    // Считаем по исходным позициям. У старых агрегатов нет нужной связи между
    // предыдущим знаком и первой заменой, они остаются в обычных измерениях.
    data.mirrorSeed=X.collect(filtered.filter(r=>today-dayNumber(r.startedAt)<X.limits.days));
    data.mirrors=X.signals(data.mirrorSeed);
    for(const [label] of data.mirrors)if(!eligible(c,label))data.mirrors.delete(label);
    data.basePriorities=priorities;
    data.priorities=X.prioritize(priorities,data.mirrors);
    return data;
  }
  function intervals(rows){
    const byDay=new Map();
    for(const row of rows){
      const d=M.dayKey(row.startedAt);
      if(!byDay.has(d))byDay.set(d,[]);
      byDay.get(d).push(row);
    }
    return [...byDay].sort((a,b)=>a[0].localeCompare(b[0])).map(([day,part])=>{
      const keys=ordinary(part,new Map(),2),body=[],extras=[];
      let first=0,bad=0;
      for(const [k,v] of keys){
        if(k.length===1){first+=v.first;bad+=v.bad}
        if(k.length===2&&!/\s/.test(k))for(const m of v.ms)body.push(m);
      }
      for(const r of part)for(const [k,v] of Object.entries(r.config.adapt?.added||{})){
        if(!/\s/.test(k))for(const m of v.ms)extras.push(m);
      }
      return {day,first,bad,n:body.length,p50:T.quantile(body),p90:T.quantile(body,.9),
        extra:T.quantile(extras),extraN:extras.length,accuracy:first?T.round(100*(1-bad/first)):null};
    });
  }
  function recent(trace,c){
    if(!trace||!A.activeIn(c)||trace.keys.length<16)return null;
    const list=H.positions({trace},540),bins=new Map();
    for(let n=1;n<=5;n++)H.collect(list,n,'plain',bins,'',false,true);
    const baseline=baselines(bins),items=new Map();
    for(const [k,v] of bins){
      if(!k.trim()||Math.max(v.first,v.ms.length)<(k.length===1?8:5)||!eligible(c,k))continue;
      items.set(k,v);
    }
    const mirrors=X.add(X.pool(),{trace,config:c},list);
    const material=c.style==='mix'&&B.eligible(c)?B.add(B.empty(),c,list):null;
    return {items,baseline,observe,mirrors,material,trimmed:list[0]?.e.pos>0};
  }
  return {profile,ordinary,baselines,observe,intervals,compatible,dayNumber,dayLabel,steps,recent};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./adaptive.js'):Adapt,
   typeof module!=='undefined'&&module.exports?require('./chronicle.js'):Chronicle,
   typeof module!=='undefined'&&module.exports?require('./metrics.js'):Metrics,
   typeof module!=='undefined'&&module.exports?require('./mirror.js'):Mirror,
   typeof module!=='undefined'&&module.exports?require('./material.js'):Material);
if(typeof module!=='undefined'&&module.exports)module.exports=Recall;
