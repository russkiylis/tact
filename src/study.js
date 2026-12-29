/* Сводка и выгрузка одних и тех же измерений для страницы и CLI.
   За границы выбранной серии выходим только за предысторией слов
   и последующими контрольными наблюдениями для назначенных сравнений. */
const Study=((K,F,W,L,M)=>{
  const modes={plain:'Обычные',selected:'Подобранные',all:'Вместе'};
  const prices={approach:'До промаха',repair:'Исправление',after:'Следом',delay:'Без промаха',stall:'Остановки'};
  const cost=(row,stalls=true)=>row.total-(stalls?0:row.stall);
  function subset(d,mode){
    if(mode===d.mode)return d;
    return {...d,mode,items:d.seqs.flat().filter(v=>K.eligible(v,mode)),words:d.words.filter(v=>K.eligible(v,mode))};
  }
  function events(d){
    const list=[];
    for(const v of d.items)for(const [attempt,labels] of v.attempts.entries()){
      const i=v.p.i+attempt,e=v.r.trace.keys[i],p=v.r.trace.keys[i-1];
      const prev=p?.seg===e.seg?p:null,hold=e.up==null?null:e.up-e.t;
      list.push({id:v.r.sessionId,i,t:e.t,pos:e.pos,attempt:attempt+1,labels,want:v.want,key:e.key,
        prev:v.prev,next:v.next,token:v.token||null,type:v.type,selected:v.selected,ms:e.dt,fix:v.fix,
        hold:hold==null?null:+hold.toFixed(1),previousHold:prev?.up==null?null:+(prev.up-prev.t).toFixed(1),
        gap:prev?.up==null?null:+(e.t-prev.up).toFixed(1),pace:v.pace,move:v.move});
    }
    return list;
  }
  // Например, на A в flash и flags до этой буквы совпадают и длина,
  // и уже напечатанная часть. Показаны наблюдаемые контрасты, без попарного
  // размножения одного и того же контрольного слова.
  function alternatives(items,by='next'){
    const source=items.filter(v=>v.token&&v.complete&&K.printed(v[by])&&v.offset!=null&&
      (by==='next'?v.offset<v.token.length-1:v.offset>0));
    const groups=K.split(source,v=>JSON.stringify([v.type,v.token.length,v.offset,
      by==='next'?v.token.slice(0,v.offset+1):v.token.slice(v.offset)]));
    const out=[];
    for(const seq of groups.values()){
      const keys=new Set(seq.filter(v=>v.bad&&v.key===v[by]).map(v=>v.key));
      for(const key of keys){
        const a=seq.filter(v=>v[by]===key),b=seq.filter(v=>v[by]!==key);
        if(!b.length)continue;
        const miss=list=>list.filter(v=>v.bad&&v.key===key).length,examples=list=>[...new Set(list.map(v=>v.token))];
        const hits=miss(a),other=miss(b);
        out.push({key,want:a[0].want,by,offset:a[0].offset,type:a[0].type,with:examples(a),without:examples(b),
          n:a.length,control:b.length,hits,other,delta:hits/a.length-other/b.length,
          median:K.describe(a).median,controlMedian:K.describe(b).median});
      }
    }
    return out.sort((a,b)=>b.hits-a.hits||b.n-a.n);
  }
  function timing(items,by=v=>v.want){
    return [...K.split(items,by)].map(([label,a])=>({label,...K.describe(a)})).sort((a,b)=>b.n-a.n);
  }
  function tempo(items,key='all',material='all',seen='all'){
    return K.bands(items.filter(v=>(material==='all'||material===v.type)&&
      (seen==='all'||v.complete&&(seen==='fresh'?v.novel:v.seen>0))&&
      (key==='all'||key==='side:'+v.place.hand||key==='finger:'+v.place.id||
       key==='key:'+v.want||v.after!=null&&key==='pair:'+v.after+v.want)));
  }
  function contexts(entries){
    const rows=[];
    for(const [type,v] of K.split(entries,e=>e.type)){
      const complete=v.filter(w=>w.complete);
      rows.push({type,all:F.mini(v),fresh:F.mini(complete.filter(w=>w.novel)),known:F.mini(complete.filter(w=>w.seen>0))});
    }
    return rows;
  }
  function slices(d,key){
    const a=F.collect(d,key.length,key).get(key)||[];
    const first=a.filter(v=>v.source.offset===key.length-1&&v.token?.startsWith(key));
    return {all:contexts(a),prefix:contexts(first)};
  }
  function related(d,history,label){
    const last=d.sessions.at(-1),result=[];
    if(!last||!label.length||label.length>5)return result;
    const rows=F.unique(history).filter(r=>K.valid(r)&&r.config.lang===last.config.lang&&r.technique===last.technique&&
      r.startedAt<=last.startedAt&&M.signature(r)!==M.signature(last));
    for(const group of M.series(rows)){
      const a=[];
      for(const r of group.rows){
        const seq=K.inspect(r);
        for(const v of seq){
          if(!K.eligible(v,d.mode)||v.want!==label.at(-1))continue;
          const item=F.movement(v,label.length,seq);
          if(item?.label===label)a.push({ms:item.ms,bad:item.bad});
        }
      }
      if(a.length)result.push({ref:group.ref,...F.mini(a)});
    }
    return result.sort((a,b)=>b.n-a.n);
  }
  function findings(d,history,details=false){
    const items=d.items,focus=v=>v.place.id??null;
    const lexicon=F.lexicon(d.words).map(({rows,...entry})=>details?{...entry,rows}:entry);
    const before=group=>[...K.split(items,group)].map(([key,v])=>({key,...K.bands(v)})).filter(v=>v.count);
    const byPair=v=>v.after==null?null:v.after+v.want;
    const counts=Object.fromEntries(Object.keys(K.tags).map(k=>[k,0]));
    const misses=events(d);
    for(const x of misses)for(const k of x.labels)counts[k]++;
    const studyRecords=L.evaluate(history,d.sessions);
    const report={version:1,mode:d.mode,total:d.total,traced:d.traced,history:d.known,
      ids:d.sessions.map(r=>r.sessionId),conditions:d.sessions.map(r=>({id:r.sessionId,startedAt:r.startedAt,
        stage:r.config.subset,style:r.config.style,lang:r.config.lang,hints:r.hintsUsed,limit:r.limitSec,
        technique:r.technique,assumed:r.assumed||[],goal:r.trace.study?.goal||null,weights:r.trace.study?.weights||null})),
      measurements:K.describe(items),selection:d.sessions.flatMap(r=>r.trace.groups.filter(g=>g.focus).map(g=>({
        id:r.sessionId,pos:g.pos,label:g.focus,layer:g.layer,why:g.why,strategy:g.strategy,decision:g.decision}))),
      mistakes:{counts,attempts:misses,following:K.contrasts(items),previous:K.contrasts(items,'prev'),
        matched:{following:alternatives(items),previous:alternatives(items,'prev')}},
      timing:{keys:timing(items),pairs:timing(items,byPair),fingers:timing(items,focus),entries:F.entries(items)},
      paths:K.paths(items,d.mode),tempo:{all:K.bands(items),hand:before(v=>v.place.hand),finger:before(focus),
        type:before(v=>v.type),familiarity:before(v=>v.complete?v.novel?'new':'known':null),
        keys:before(v=>v.want),pairs:before(byPair)},
      skill:[1,2,3,4,5].map(size=>({size,items:F.grades(d,size).filter(v=>details||size<3||v.n>=5)})),
      stateNames:F.states.map(v=>v[1]),lexicon,ledger:K.ledger(d.seqs,d.mode,details),
      forecast:{scope:'wholeSessions',live:W.audit(d.sessions,d.seqs,'live'),replay:W.audit(d.sessions,d.seqs,'replay')},
      experiments:{scope:'wholeSessions',records:studyRecords,policy:L.policy(studyRecords)}};
    if(details)report.positions=items.map(v=>({id:v.r.sessionId,i:v.p.i,pos:v.p.e.pos,t:v.t,seg:v.seg,want:v.want,
      key:v.key,attempts:v.attempts,selected:v.selected,strategy:v.p.group?.strategy||null,token:v.token||null,
      type:v.type,seen:v.seen??null,complete:v.complete??null,priorAt:v.priorAt??null,clean:v.clean,
      dt:v.dt,hold:v.hold,fix:v.fix,...K.fields(v)}));
    return report;
  }
  function reports(selected,history,group=true,details=false){
    const rows=F.unique(selected).filter(K.valid);
    const sections=group?M.series(rows).map(s=>s.rows):rows.map(r=>[r]);
    return sections.map(a=>findings(F.data(a,history),history,details));
  }
  return {modes,prices,cost,subset,events,alternatives,timing,tempo,contexts,slices,related,findings,reports};
})(typeof module!=='undefined'&&module.exports?require('./kinetics.js'):Kinetics,
   typeof module!=='undefined'&&module.exports?require('./fluency.js'):Fluency,
   typeof module!=='undefined'&&module.exports?require('./watch.js'):Watch,
   typeof module!=='undefined'&&module.exports?require('./learning.js'):Learning,
   typeof module!=='undefined'&&module.exports?require('./metrics.js'):Metrics);
if(typeof module!=='undefined'&&module.exports)module.exports=Study;
