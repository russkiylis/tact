/* Снимки истории и календарные сравнения. Никаких пар между подходами. */
const Evolution=((T,M,B)=>{
  const DAY=86400000;
  const stamp=day=>Date.parse(day+'T00:00:00Z');
  const iso=ms=>new Date(ms).toISOString().slice(0,10);
  const shift=(day,n)=>iso(stamp(day)-n*DAY);
  function monthBefore(day){
    const d=new Date(stamp(day)),last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),0));
    last.setUTCDate(Math.min(d.getUTCDate(),last.getUTCDate()));
    return iso(last);
  }
  function byTime(a,b){
    return Date.parse(a.startedAt)-Date.parse(b.startedAt)||a.sessionId.localeCompare(b.sessionId);
  }
  function unique(rows){
    const map=new Map();
    for(const r of rows){
      const other=map.get(r.sessionId);
      if(!other||Date.parse(r.updatedAt||r.endedAt)>Date.parse(other.updatedAt||other.endedAt))map.set(r.sessionId,r);
    }
    return [...map.values()];
  }
  function totals(rows){
    if(!rows.length)return null;
    const body=[],dates=new Set();
    let correct=0,presses=0,first=0,bad=0,ms=0;
    for(const r of rows){
      const s=r.stats;
      dates.add(M.dayKey(r.startedAt));
      ms+=r.activeMs;correct+=s.correct;presses+=s.presses;first+=s.first;bad+=s.bad;
      for(const [p,v] of Object.entries(s.pairs))if(!/\s/.test(p))for(const x of v.ms)body.push(x);
    }
    const free=rows[0].config.style==='free';
    return {sessions:rows.length,days:dates.size,presses,ms,n:body.length,
      wpm:ms>=5000?12000*correct/ms:null,accuracy:free||!presses?null:100*correct/presses,
      first:free||!first?null:100*(1-bad/first),median:body.length>=T.MIN_N?T.quantile(body):null,
      auto:rows.some(r=>r.assumed?.includes('technique'))};
  }
  function changes(rows,ref,range=false,strict=false){
    const anchor=M.dayKey(ref.startedAt),target=M.signature(ref);
    const unknown=M.signature({...ref,technique:'unknown'});
    const exact=[],fallback=[];
    for(const r of unique(rows)){
      if(r.stop==='recovered'||!r.stats.first)continue;
      const day=M.dayKey(r.startedAt),match=M.signature(r);
      if(day>anchor)continue;
      if(match===target)exact.push({r,day});
      else if(!strict&&match===unknown&&['new','habit'].includes(ref.technique))fallback.push({r,day});
    }
    const current=totals(exact.filter(x=>x.day===anchor).map(x=>x.r));
    const comparisons=[1,3,7,30].map(n=>{
      const from=n===30&&!range?monthBefore(anchor):shift(anchor,n);
      const to=range?shift(anchor,1):from;
      const within=x=>x.day>=from&&x.day<=to;
      const regular=exact.filter(within);
      const list=regular.length?regular:fallback.filter(within);
      const base=totals(list.map(x=>x.r)),delta={};
      for(const k of ['wpm','accuracy','first','median']){
        delta[k]=current?.[k]!=null&&base?.[k]!=null?current[k]-base[k]:null;
      }
      return {n,from,to,base,delta,unknown:!!base&&!regular.length};
    });
    return {anchor,current,comparisons};
  }

  function frames(rows,lang,unit='session',type='all',ref=null){
    const selected=ref?M.signature(ref):null,frames=[];
    for(const r of unique(rows).sort(byTime)){
      if(r.config.lang!==lang||r.stop==='recovered'||r.config.style==='free'||
        selected&&M.signature(r)!==selected)continue;
      const pairs=type==='all'?r.stats.pairs:B.sample([r],'all')[type]?.pairs;
      if(!pairs||!Object.keys(pairs).length)continue;
      const date=M.dayKey(r.startedAt);
      if(unit!=='day'||frames.at(-1)?.date!==date)frames.push({date,at:r.startedAt,items:[]});
      frames.at(-1).items.push({r,pairs});
    }
    return frames;
  }
  function alphabet(frames,lang,full){
    const home=T.layouts[lang];
    if(!full)return home+' ';
    const used=new Set();
    for(const f of frames)for(const {pairs} of f.items)for(const key of Object.keys(pairs)){
      for(const k of key)used.add(k);
    }
    const known=home+T.course.rows[lang].join('')+T.course.raised[lang].join('');
    return [...new Set(home+[...known].filter(k=>used.has(k)).join('')+[...used].filter(k=>!known.includes(k)).join('')+' ')].join('');
  }
  function coverage(pairs,alphabet){
    let covered=0,empty=0,missing=0,total=0;
    for(const a of alphabet)for(const b of alphabet){
      if(/\s/.test(a+b))continue;
      const edge=pairs[a+b],n=edge?.ms?.length||0;
      total++;covered+=Number(n>=T.MIN_N);empty+=Number(n===0);missing+=Math.max(0,T.MIN_N-n);
    }
    return {covered,empty,missing,total};
  }
  // Курсор добавляет или откатывает только пройденные кадры. Подходы
  // одного дня объединяем по исходным измерениям, не по медианам.
  function timeline(frames,rolling=true){
    let index=-1,pairs={},sessions=0;
    function update(frame,sign){
      for(const {pairs:part} of frame.items){
        sessions+=sign;
        for(const [label,v] of Object.entries(part)){
          const x=pairs[label]??={first:0,bad:0,ms:[]};
          x.first+=sign*v.first;x.bad+=sign*v.bad;
          if(sign>0)for(const n of v.ms)x.ms.push(n);
          else x.ms.length-=v.ms.length;
          delete x.median;
          if(!x.first)delete pairs[label];
        }
      }
    }
    function at(i){
      if(!frames.length)return null;
      const k=Math.max(0,Math.min(frames.length-1,Math.floor(i)));
      if(k!==index){
        if(!rolling){pairs={};sessions=0;update(frames[k],1);index=k}
        else{
          while(index<k)update(frames[++index],1);
          while(index>k)update(frames[index--],-1);
        }
      }
      return {index,frame:frames[index],sessions,pairs};
    }
    return {at};
  }
  return {changes,totals,monthBefore,frames,alphabet,coverage,timeline,shift};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./metrics.js'):Metrics,
   typeof module!=='undefined'&&module.exports?require('./material.js'):Material);
if(typeof module!=='undefined'&&module.exports)module.exports=Evolution;
