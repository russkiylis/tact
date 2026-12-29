/* Проверка пользы подбора. Назначение фиксируется до первого нажатия.
   Ответы берём только из обычного материала. Пропущенный день не равен нулю. */
const Learning=((T,K,F,M,A)=>{
  const methods={familiar:'Знакомое окружение',varied:'Редкое окружение'};
  const windows={next:'Ближайшая встреча',later:'Через 2–5 минут',tomorrow:'На следующий день',week:'Через 7 дней',novel:'В новых словах'};
  const date=t=>Math.round(Date.parse(M.dayKey(t)+'T00:00:00Z')/86400000);
  const profile=r=>JSON.stringify([r.config.lang,r.config.subset,r.config.style,r.config.groups,r.technique,r.limitSec,r.hintsUsed]);
  const marked=(word,label)=>word.includes(label);
  const keyset=a=>new Set([...a]);
  // Целевой показ происходит в слове или в целой строке текста.
  // Пары и случайные группы не могут служить для него ни фоном, ни проверкой.
  const natural=v=>['words','prose','code'].includes(v.type)&&v.complete&&v.source.offset>=v.label.length-1;
  function observed(rows){
    const valid=rows.filter(r=>K.valid(r)&&r.stats.first>=10&&r.activeMs>=5000);
    return F.data(valid,valid);
  }
  function summary(items){
    const n=items.length,bad=items.filter(v=>v.bad).length;
    const ms=items.map(v=>v.ms).filter(Number.isFinite);
    return {n,bad,timed:ms.length,ms:K.mid(ms)};
  }
  const outside=(v,arms)=>!v.selected&&!v.start&&K.printed(v.want)&&v.complete&&
    ['words','code','prose'].includes(v.type)&&!arms.some(k=>k.includes(v.want));
  function background(items){
    return summary(items.map(v=>({bad:v.bad,ms:v.clean?v.dt:null})));
  }
  function pool(data,c,visits,priorities){
    const choices=[];
    const vocabulary=T.words(c.lang,c.subset);
    if(!['mix','words'].includes(c.style)||!data.items.length)return choices;
    for(const n of [1,2])for(const [key,entries] of F.collect(data,n)){
      const arr=entries.filter(natural);
      if(/\s/.test(key)||arr.length<(n===1?10:7)||!A.feasible(c,key))continue;
      const m=summary(arr),p=priorities?.get(key);
      const ratios=arr.filter(v=>v.ratio!=null).map(v=>v.ratio*100);
      const f=K.mid(ratios);
      if(m.timed<5||!(m.ms>0)||f==null||!((m.bad>=2&&m.bad/m.n>=.05)||f>120||p?.score>0))continue;
      const options=vocabulary.filter(w=>w.length>key.length&&marked(w,key));
      if(options.length<2)continue;
      choices.push({key,options,weight:p?.score||0,baseline:m,ratio:f,rate:m.bad/m.n});
    }
    return choices.sort((a,b)=>b.weight-a.weight).slice(0,32);
  }
  function candidates(c,items,visits,avoided=new Set()){
    const pairs=[],allWords=T.words(c.lang,c.subset);
    const available=word=>![...avoided].some(k=>marked(word,k));
    const bank=allWords.filter(available);
    for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
      const a=items[i],b=items[j];
      if(a.key.length!==b.key.length||avoided.has(a.key)||avoided.has(b.key)||
        [...a.key].some(k=>keyset(b.key).has(k)))continue;
      const diff=Math.abs(a.rate-b.rate),tempo=Math.max(a.ratio,b.ratio)/Math.max(1,Math.min(a.ratio,b.ratio));
      const support=Math.max(a.baseline.n,b.baseline.n)/Math.min(a.baseline.n,b.baseline.n);
      if(diff>.08||tempo>1.4||support>4)continue;
      const room=bank.filter(w=>!w.includes(a.key)&&!w.includes(b.key)).length;
      if(room<Math.max(2,allWords.length*.25))continue;
      const words=(x,y)=>x.options.filter(w=>!marked(w,y.key)&&available(w));
      const choices=[words(a,b),words(b,a)];
      if(choices.some(x=>x.length<2||!x.some(w=>visits.has(w))||
        new Set(x.map(w=>visits.get(w)?.count||0)).size<2))continue;
      pairs.push({a,b,choices,room:room/allWords.length,dist:diff*5+tempo-1+Math.log(support)*.18});
    }
    return pairs.sort((a,b)=>a.dist-b.dist);
  }
  function assign(c,data,visits,priorities,rand=Math.random,avoided=new Set()){
    const matches=candidates(c,pool(data,c,visits,priorities),visits,avoided);
    if(!matches.length)return null;
    const best=matches[Math.floor(rand()*Math.min(3,matches.length))];
    const reverse=rand()<.5,a=reverse?best.b:best.a,b=reverse?best.a:best.b;
    const method=rand()<.5?'familiar':'varied';
    // Две вставки допустимы, только когда у обеих сторон есть выбор
    // между двумя более знакомыми и двумя менее знакомыми примерами.
    const maxDose=best.choices.every(words=>{
      const counts=words.map(w=>visits.get(w)?.count||0).sort((a,b)=>a-b);
      return counts.length>=4&&counts[1]<counts.at(-2);
    })?2:1;
    const dose=rand()<.5?1:maxDose;
    const bank=best.choices[+reverse].map(word=>({word,n:visits.get(word)?.count||0,tie:rand()}));
    bank.sort((x,y)=>(method==='familiar'?y.n-x.n:x.n-y.n)||x.tie-y.tie);
    // До недели защищаем не более одной пары переходов в этих условиях.
    // Не ограничиваем на неделю целые буквы, частые ошибки и узкий словарь.
    const weekly=!avoided.size&&a.key.length===2&&Math.max(a.rate,b.rate)<=.15&&best.room>=.6;
    const rest=background(data.items.filter(v=>outside(v,[a.key,b.key])));
    return {train:a.key,control:b.key,method,dose,words:bank.slice(0,dose).map(x=>x.word),
      ...(weekly?{protectDays:7}:{}),
      ...(rest.timed>=5&&rest.ms>0?{background:rest}:{}),
      before:[a.baseline,b.baseline],seen:bank.slice(0,dose).map(x=>x.n)};
  }
  function metric(before,after){
    if(!before?.n||!after?.n)return null;
    return {accuracy:100*(before.bad/before.n-after.bad/after.n),
      pace:before.ms>0&&after.ms!=null?100*(1-after.ms/before.ms):null};
  }
  function compare(trial,pair){
    const [a,b]=trial.before.map((v,i)=>metric(v,pair[i]));
    if(!a||!b)return null;
    return {accuracy:a.accuracy-b.accuracy,pace:a.pace==null||b.pace==null?null:a.pace-b.pace};
  }
  // Для годовой истории разбираем первичные события по одному подходу.
  // Сохраняем только необходимые движения, короткую сводку показа и фон.
  function exposure(r,seq){
    const trial=r.trace.study?.trial;
    if(!trial)return null;
    const targets=r.trace.groups.filter(g=>g.strategy==='trial'),last=targets.at(-1);
    const starts=targets.map(g=>seq[g.pos]?.t),start=starts[0];
    const end=last?seq[last.pos+last.text.length-1]?.p.end.t:null;
    const finished=targets.filter(g=>{
      const stop=seq[g.pos+g.text.length-1];
      return stop?.p.end.key===g.text.at(-1)&&seq[g.pos]?.seg===stop.p.end.seg;
    }).length;
    const arms=[trial.train,trial.control];
    const others=seq.filter(v=>!v.selected&&K.printed(v.want)&&!arms.some(k=>k.includes(v.want)));
    const other=list=>({n:list.length,bad:list.filter(v=>v.bad).length,ms:K.mid(list.filter(v=>v.clean).map(v=>v.dt))});
    const before=other(others.filter(v=>v.t<start)),after=other(others.filter(v=>end!=null&&v.t>end));
    return {starts,delivered:targets.length,finished,end,before,after};
  }
  function sampleIndex(all,plans,bySeries,days){
    const indexed=new Map(),needed=new Map(),books=new Map();
    const family=r=>r.config.lang+'/'+r.technique;
    for(const plan of plans){
      const {train,control,background}=plan.trace.study.trial;
      const day=days.get(plan),name=family(plan);
      if(!books.has(name))books.set(name,{visits:new Map(),to:day+7});
      else books.get(name).to=day+7;
      for(const r of bySeries.get(profile(plan))){
        if(r!==plan&&![1,7].includes(days.get(r)-day))continue;
        if(!needed.has(r))needed.set(r,{keys:new Set(),rest:false});
        const job=needed.get(r);
        job.keys.add(train).add(control);
        if(r!==plan&&background)job.rest=true;
      }
    }
    for(const r of all){
      const book=books.get(family(r));
      if(!book||days.get(r)>book.to)continue;
      const job=needed.get(r);
      if(!job){F.remember(r,book.visits);continue}
      const seq=K.inspect(r),byKey=new Map(),rest=[];
      F.units(r,seq,book.visits);
      for(const v of seq){
        if(v.selected||!v.complete)continue;
        const pos=v.p.e.pos;
        if(job.rest&&outside(v,[]))rest.push({pos,want:v.want,bad:v.bad,ms:v.clean?v.dt:null});
        for(const k of [1,2]){
          const label=k===1?v.want:v.prev&&v.prev+v.want;
          if(!label||!job.keys.has(label))continue;
          const x=F.movement(v,k,seq);
          if(!x||!natural(x))continue;
          if(!byKey.has(label))byKey.set(label,[]);
          byKey.get(label).push({bad:x.bad,ms:x.ms,novel:x.novel,t:v.t,pos});
        }
      }
      indexed.set(r,{byKey,rest,shown:exposure(r,seq)});
    }
    return indexed;
  }
  // При оценке различия используем фиксированные окна и одну пару на подход.
  // Результат в новых словах означает первое появление целиком, а не первое за день.
  function evaluate(rows,selected=rows){
    const ids=new Set(selected.map(r=>r.sessionId));
    const all=F.unique(rows).filter(r=>K.valid(r)&&r.config.style!=='free');
    const plans=all.filter(r=>ids.has(r.sessionId)&&r.trace.study?.trial);
    if(!plans.length)return [];
    const bySeries=K.split(all,profile),days=new Map(all.map(r=>[r,date(r.startedAt)]));
    const index=sampleIndex(all,plans,bySeries,days);
    return plans.map(r=>{
      const trial=r.trace.study.trial,arms=[trial.train,trial.control],day=days.get(r);
      const {starts,delivered,finished,end,before,after}=index.get(r).shown;
      const start=starts[0];
      const same=bySeries.get(profile(r));
      const current=r.trace.study;
      const changed=current.technique!==r.technique||current.hints!==r.hintsUsed||r.trace.actions.some(x=>x.kind==='hintOn'||x.kind==='hintOff');
      const contaminated=r.trace.groups.some(g=>g.focus&&g.strategy!=='trial'&&arms.some(label=>marked(g.text,label)));
      const ok=!changed&&!contaminated&&start!=null&&finished===trial.dose;
      const status=changed?'Условия изменены':contaminated?'Дополнительный подбор':finished!==trial.dose?'Часть показов пропущена':'Показы завершены';
      const follow={},controls={};
      const extra=all.find(q=>q.startedAt>r.startedAt&&q.config.lang===r.config.lang&&days.get(q)<=day+7&&
        q.trace.groups.some(g=>g.focus&&arms.some(k=>marked(g.text,k))));
      for(const name of Object.keys(windows)){
        const delay=name==='week'?7:name==='tomorrow'?1:0;
        const validFollow=q=>!q.trace.actions.some(x=>x.kind==='hintOn'||x.kind==='hintOff');
        const future=delay?same.filter(q=>days.get(q)===day+delay&&validFollow(q)):[r];
        // Обрываем обе шкалы на первой дополнительной вставке с любой
        // из двух целей. Поздняя вставка не отменяет уже полное окно.
        const firstTarget=delay&&extra&&days.get(extra)<=day+delay?extra:null;
        const stopAt=firstTarget?firstTarget.trace.groups.find(g=>g.focus&&arms.some(k=>marked(g.text,k))).pos:null;
        const beforeStop=(q,v)=>!firstTarget||q.startedAt<firstTarget.startedAt||q===firstTarget&&v.pos<stopAt;
        if(delay&&trial.background){
          const compareOther=summary(future.flatMap(q=>index.get(q).rest.filter(v=>
            !arms.some(k=>k.includes(v.want))&&beforeStop(q,v))));
          const enough=[trial.background,compareOther].every(v=>v.n>=30&&v.timed>=20);
          controls[name]={sample:compareOther,change:enough?metric(trial.background,compareOther):null};
        }
        const pair=arms.map(label=>{
          const list=[];
          for(const q of future){
            const match=index.get(q).byKey.get(label)||[];
            if(firstTarget&&q.startedAt>firstTarget.startedAt)break;
            for(const v of match){
              if(q===firstTarget&&v.pos>=stopAt)break;
              if(!delay&&(v.t<=end||end==null))continue;
              if(name==='later'&&(v.t-end<120000||v.t-end>=300000))continue;
              if(name==='novel'&&!v.novel)continue;
              list.push(v);
              if(name==='next'||list.length===20)break;
            }
            if(list.length>=20||name==='next'&&list.length)break;
          }
          return summary(list);
        });
        const mixed=!!firstTarget&&pair.some(v=>v.n<5||v.timed<4);
        follow[name]={pair,mixed,delta:ok&&!mixed?compare(trial,pair):null};
      }
      const side={before,after,background:trial.background||null,controls};
      return {id:r.sessionId,started:r.startedAt,method:trial.method,dose:trial.dose,train:trial.train,control:trial.control,
        protectDays:trial.protectDays??1,extraAt:extra?.startedAt??null,
        words:trial.words,baseline:trial.before,seen:trial.seen,day:M.dayKey(r.startedAt),starts,delivered,finished,status,ok,follow,side};
    });
  }
  // Редкие эксперименты, пропущенные дни и цензурированные окна не меняют
  // веса. Долговременная оценка строится только на последующих днях.
  function effect(records,method,dose=null){
    const unique=new Map(records.map((r,i)=>[r.id??i,r]));
    const eligible=[...unique.values()].filter(v=>v.ok&&v.method===method&&(!dose||v.dose===dose));
    const events=[];
    for(const r of eligible){
      const follow=[r.follow.week,r.follow.tomorrow].find(v=>v.delta&&v.pair.every(x=>x.n>=5&&x.timed>=4));
      if(!follow||!Number.isFinite(follow.delta.pace))continue;
      const side=r.side?.controls?.[follow===r.follow.week?'week':'tomorrow']?.change;
      events.push({day:r.day,a:follow.delta.accuracy,p:follow.delta.pace,
        spill:side?side.accuracy<=-2||side.pace<=-10:null});
    }
    const n=events.length,days=new Set(events.map(v=>v.day)).size;
    const acc=K.mid(events.map(v=>v.a)),pace=K.mid(events.map(v=>v.p));
    const up=events.filter(v=>v.a>=0&&v.p>=-2&&(v.a>=2||v.p>=5)).length;
    const down=events.filter(v=>v.a<=0&&v.p<=2&&(v.a<=-2||v.p<=-5)).length;
    const enough=n>=8&&days>=3,better=up>=n*.7&&acc>=0&&pace>=-2,worse=down>=n*.7&&acc<=0&&pace<=2;
    const observed=events.filter(v=>v.spill!=null).length,spill=events.filter(v=>v.spill).length;
    // Устойчивое ухудшение фона запрещает усиливать метод, но само по себе
    // не доказывает, что виновата именно вставка.
    const hold=observed>=4&&spill>=observed*.5;
    const weight=!enough?1:better&&!hold?1.12:worse?.88:1;
    return {n,days,acc,pace,up,down,weight,enough,observed,spill,hold};
  }
  function policy(records){
    return Object.fromEntries(Object.keys(methods).map(name=>{
      const total=effect(records,name),one=effect(records,name,1),two=effect(records,name,2);
      const limit=one.enough&&two.enough?(two.weight>one.weight?3:one.weight>two.weight?1:2):2;
      return [name,{...total,one,two,limit}];
    }));
  }
  return {methods,windows,profile,observed,pool,candidates,assign,summary,compare,evaluate,effect,policy};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./kinetics.js'):Kinetics,
   typeof module!=='undefined'&&module.exports?require('./fluency.js'):Fluency,
   typeof module!=='undefined'&&module.exports?require('./metrics.js'):Metrics,
   typeof module!=='undefined'&&module.exports?require('./adaptive.js'):Adapt);
if(typeof module!=='undefined'&&module.exports)module.exports=Learning;
