/* Подмешивание сложных движений в обычную ленту.
   Время сравнивается внутри одного вида задания. Интервалы на пробеле обрабатываются отдельно. */
const Adapt = ((T,X,S)=>{
  const eligible=c=>['mix','words','groups'].includes(c.style)&&c.subset!=='custom';
  const activeIn=c=>c.adapt?.version===1;
  const blank=()=>({version:1,groups:0,focused:0,picks:{},added:{}});
  const int=n=>Number.isSafeInteger(n)&&n>=0;
  function difference(all,part){
    const skipped=new Map();
    for(const x of part)skipped.set(x,(skipped.get(x)||0)+1);
    return all.filter(x=>{
      const n=skipped.get(x);
      if(!n)return true;
      skipped.set(x,n-1);
      return false;
    });
  }
  function valid(config,stats){
    const a=config.adapt;
    if(a===undefined)return true;
    const dict=o=>o&&typeof o==='object'&&!Array.isArray(o);
    if(!eligible(config)||!dict(a)||a.version!==1||!int(a.groups)||!int(a.focused)||a.groups>stats.first||
      a.focused>Math.floor(a.groups/4)||!dict(a.picks)||!dict(a.added))return false;
    let n=0;
    for(const [k,v] of Object.entries(a.picks)){
      if(!feasible(config,k)||!int(v)||!v)return false;
      n+=v;
    }
    for(const [p,x] of Object.entries(a.added)){
      const y=stats.pairs[p];
      if(!y||!dict(x)||!int(x.first)||!x.first||!int(x.bad)||x.first>y.first||x.bad>y.bad||
        x.first-x.bad>y.first-y.bad||!Array.isArray(x.ms)||x.ms.length>x.first-x.bad||
        y.ms.length-x.ms.length>y.first-x.first-(y.bad-x.bad)||
        difference(y.ms,x.ms).length!==y.ms.length-x.ms.length||!a.focused)return false;
    }
    return n===a.focused;
  }
  function comparable(a,b){
    return a.config.lang===b.config.lang && a.config.subset===b.config.subset &&
      a.config.style===b.config.style && a.config.groups.join(' ')===b.config.groups.join(' ') &&
      a.hintsUsed===b.hintsUsed && a.technique===b.technique && a.limitSec===b.limitSec;
  }
  function history(rows,c,hints,limit,technique=null){
    if(!eligible(c))return [];
    const near=rows.filter(r=>r.config.lang===c.lang&&r.config.subset===c.subset&&r.config.style===c.style
      &&(!technique||r.technique===technique)&&r.hintsUsed===hints&&r.stats.first>=10&&r.activeMs>=5000&&r.stop!=='recovered')
      .sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
    // Для первого запуска с новым таймером берём один предыдущий режим целиком.
    const pool=near.filter(r=>r.technique===near[0].technique);
    const length=pool.some(r=>r.limitSec===limit)?limit:pool[0]?.limitSec;
    return pool.filter(r=>r.limitSec===length).slice(0,6);
  }
  function evidence(s,latch=null){
    const norms={body:[],start:[],end:[],triple:[]},incoming={};
    const type=p=>p[0]===' '?'start':p[1]===' '?'end':'body';
    for(const [p,v] of Object.entries(s.pairs)){
      const bin=type(p);
      for(const m of v.ms)norms[bin].push(m);
      if(bin==='body'){
        const bucket=incoming[p[1]]??=[];
        for(const m of v.ms)bucket.push(m);
      }
    }
    for(const a of Object.values(s.triples))for(const m of a)norms.triple.push(m);
    const base={};
    for(const [k,x] of Object.entries(norms))base[k]=x.length>=12?T.quantile(x):null;
    const candidates=new Map(),globalRate=s.first?s.bad/s.first:0;
    function add(label,ms,first,bad,kind){
      const n=ms.length,typical=base[kind],med=T.quantile(ms),single=label.length===1;
      const minimum=single?8:5,missRate=first?bad/first:0;
      const wrong=first>=minimum&&bad>=2&&missRate>=Math.max(.075,globalRate*1.18);
      // Описательная отметка отчёта +20%. В регуляторе два порога защищают от дрожания.
      const threshold=latch===null?1.2:(latch.get(label)?.slow?1.15:1.25);
      const slow=Boolean(n>=minimum&&typical&&(threshold===1.15?med>=typical*threshold:med>typical*threshold));
      const time=slow?Math.min(1.65,med/typical-1)*n/(n+6):0;
      const slip=wrong?3.5*missRate*first/(first+5):0;
      const score=(time+slip)*(kind==='triple'?.72:kind!=='body'?.7:single?.89:1);
      candidates.set(label,{label,n,first,bad,ms:med,base:typical,wrong,slow,score,kind});
    }
    for(const [k,v] of Object.entries(s.keys))if(k!==' ')add(k,incoming[k]||[],v.first,v.bad,'body');
    for(const [p,v] of Object.entries(s.pairs))if(p.trim())add(p,v.ms,v.first,v.bad,type(p));
    for(const [p,a] of Object.entries(s.triples))if(!p.includes(' '))add(p,a,a.length,0,'triple');
    return candidates;
  }
  function sortCandidates(values){
    const ranked=[...values].filter(r=>r.score>0).sort((a,b)=>b.score-a.score||b.first-a.first||a.label.localeCompare(b.label));
    // При конкуренции за четыре места оставляем первое своему этапу.
    const own=ranked.findIndex(v=>v.layer!=='shared');
    if(own>0)ranked.unshift(ranked.splice(own,1)[0]);
    return ranked;
  }
  function remaining(item,first,n,bad){
    const min=item.label.length===1||item.mirror?8:5;
    const seen=item.slow?n:first;
    if(seen>=min&&!bad)return 0;
    return 1-.8*Math.min(1,seen/min);
  }
  function prioritized(ranked,limit=4){
    const result=[];
    for(const r of ranked){
      if(!r.label.trim()||result.some(x=>x.label.includes(r.label)||r.label.includes(x.label)))continue;
      if(r.layer==='shared'&&result.some(x=>x.label.trim().at(-1)===r.label.trim().at(-1)))continue;
      result.push(r);if(result.length===limit)return result;
    }
    return result;
  }
  function supported(item){
    return item.n>=(item.label.length===1?8:5)&&item.base!==null;
  }
  // Если специально подобранное слово уже даётся легко, проверяем, исчезла ли
  // задержка той же пары в прочих группах. Редкие наблюдения ничего не вытесняют.
  function withOrdinary(total,rows,latch=null){
    if(!rows.some(r=>r.config.adapt?.focused))return total;
    const parts=splitPairs(rows);
    const plain=T.empty();
    for(const [p,{plain:v}] of Object.entries(parts)){
      plain.pairs[p]=v;plain.first+=v.first;plain.bad+=v.bad;
    }
    for(const [p,item] of evidence(plain,latch)){
      if(parts[p].extra.first&&item.score>(total.get(p)?.score||0))total.set(p,{...item,ordinary:true});
    }
    return total;
  }
  function mostRecent(history){
    // Не копим бесконечный штраф за старую ошибку. Самая свежая уверенная серия имеет приоритет.
    const all=history.slice().reverse();
    const total=withOrdinary(evidence(T.sum(all)),all),seen=new Set();
    for(const entry of history){
      for(const [key,item] of withOrdinary(evidence(entry.stats),[entry])){
        if(seen.has(key)||!item.score&&!supported(item))continue;
        seen.add(key);
        if(!item.score)total.delete(key);
        else if(item.score)total.set(key,item);
      }
    }
    return total;
  }
  // Храним лишь длины массивов и счётчики. Сами интервалы уже есть в итоговой статистике.
  function marker(stats,added){
    const counts=entries=>Object.fromEntries(Object.entries(entries).map(([k,v])=>
      [k,{first:v.first,bad:v.bad,n:v.ms?.length||0}]));
    return {first:stats.first,bad:stats.bad,keys:counts(stats.keys),pairs:counts(stats.pairs),
      triples:Object.fromEntries(Object.entries(stats.triples).map(([k,a])=>[k,a.length])),added:counts(added)};
  }
  function recentSlice(stats,added,from){
    if(!from)return {stats,added};
    function cut(d,base){
      const out={};
      for(const [k,v] of Object.entries(d)){
        const start=base[k]||{first:0,bad:0,n:0};
        if(v.first>start.first)out[k]={first:v.first-start.first,bad:v.bad-start.bad,ms:v.ms?.slice(start.n)};
      }
      return out;
    }
    const triples={};
    for(const [k,ms] of Object.entries(stats.triples)){
      const n=from.triples[k]||0;
      if(n<ms.length)triples[k]=ms.slice(n);
    }
    return {stats:{first:stats.first-from.first,bad:stats.bad-from.bad,
      keys:cut(stats.keys,from.keys),pairs:cut(stats.pairs,from.pairs),triples},added:cut(added,from.added)};
  }
  // Если хронология отключена, вычитаем нажатия из подобранных групп.
  // Для троек такого разделения нет, поэтому их не считаем подтверждением.
  function plainStats({stats,added}){
    if(!Object.keys(added).length)return stats;
    const out=T.empty(),parts=splitPairs([{config:{adapt:{added}},stats}]);
    for(const [k,v] of Object.entries(stats.keys))out.keys[k]={first:v.first,bad:v.bad};
    for(const [label,{plain,extra}] of Object.entries(parts)){
      out.pairs[label]=plain;
      const k=out.keys[label[1]];
      if(k){k.first=Math.max(0,k.first-extra.first);k.bad=Math.max(0,k.bad-extra.bad)}
    }
    for(const k of Object.values(out.keys)){out.first+=k.first;out.bad+=k.bad}
    return out;
  }
  function feasible(config,label){
    const letters=T.chars(config.lang,config.subset==='custom'?'home':config.subset),wanted=label.trim();
    if(T.course.material(config.subset))return Boolean(wanted&&label.length<=5&&
      T.course.samples(config.lang,config.subset).some(w=>w.includes(label)&&w.length>label.length));
    if(!wanted||label.length>5||(label!==wanted&&label.length!==2)||[...wanted].some(k=>!letters.includes(k)))return false;
    if(config.subset==='switch'){
      for(let i=1;i<wanted.length;i++)if((letters.indexOf(wanted[i])<5)===(letters.indexOf(wanted[i-1])<5))return false;
    }
    return true;
  }
  const fits=(word,label)=>(' '+word+' ').includes(label)&&word.length>label.trim().length;
  function possibleWords(c,label){
    if(c.style==='groups'||c.subset==='switch')return [];
    return T.words(c.lang,c.subset).filter(w=>T.course.material(c.subset)?w.includes(label)&&w.length>label.length:fits(w,label));
  }
  function context(config,label,previous=[],rand=Math.random,confusedWith=null,preferAdded=false){
    if(!feasible(config,label))return null;
    const choose=values=>values[Math.floor(rand()*values.length)];
    const matches=possibleWords(config,label);
    const fresh=matches.filter(w=>!previous.includes(w));
    if(preferAdded){
      const added=T.course.additions(config.lang,config.subset);
      const mixed=fresh.filter(w=>[...added].some(k=>w.includes(k)));
      if(mixed.length)return choose(mixed);
    }
    const contrast=fresh.filter(w=>confusedWith&&w.includes(confusedWith));
    if(contrast.length&&rand()<.45)return choose(contrast);
    if(fresh.length)return choose(fresh);
    if(config.style==='words'||T.course.material(config.subset)){
      const notJustSeen=matches.filter(w=>!previous.slice(-3).includes(w));
      return notJustSeen.length?choose(notJustSeen):null;
    }
    // Если на выбранных клавишах нет слова, ставим движение в середину новой группы.
    const letters=[...T.chars(config.lang,config.subset)];
    const neighbor=k=>choose(letters.filter(ch=>ch!==k&&(config.subset!=='switch'||
      (letters.indexOf(ch)<5)!==(letters.indexOf(k)<5))));
    let text;
    for(let retry=0;retry<8;retry++){
      text=label.trim();
      const size=Math.min(6,Math.max(3,text.length+1)+(rand()<.65?1:0));
      while(text.length<size){
        const before=label.endsWith(' ')||(!label.startsWith(' ')&&(text.length===label.length?rand()<.5:text.startsWith(label)));
        text=before?neighbor(text[0])+text:text+neighbor(text.at(-1));
      }
      if(!previous.includes(text))return text;
    }
    return text;
  }
  function trainer(config,rows,rand=Math.random,pin='',profile=null,coach=null){
    if(!activeIn(config))coach=null;
    const basic=T.generator(config,rand);
    if(pin&&!feasible(config,pin))pin='';
    const sampler=activeIn(config)&&eligible(config)?S.planner(config,profile?.rows||rows.slice().reverse(),rand,
      {seeded:!!profile,globalCounts:profile?.globalCounts,shared:profile?.sharedMaterial,utility:coach?.purpose.score}):null;
    const memory=activeIn(config)?(profile?new Map(profile.basePriorities||profile.priorities):mostRecent(rows)):new Map();
    const borrowed=new Map(profile?.transfers),released=new Set();
    let priorities=[],count=0,due=4,last='',lastUpdate=-1,rotation=0;
    const recent=[],used=new Map(),marks=[];
    let deferred='',lastPicked=false,easeUntil=0,lastBurst=-1;
    let declining=false,reason='',rest=0,trend=null;
    function refresh(stats,overload=-1,pattern=null){
      if(!activeIn(config)||lastUpdate===stats.presses)return;
      lastUpdate=stats.presses;
      trend=pattern?.trend||null;
      if(trend?.ease&&!declining){easeUntil=stats.first+36;reason='rhythm'}
      declining=!!trend?.ease;
      if(overload>lastBurst){easeUntil=stats.first+36;lastBurst=overload;reason='burst'}
      rest=Math.max(0,easeUntil-stats.first);
      // В долгом дзене обращаем внимание на последние несколько строк. Старые
      // измерения сохраняются в отчёте целиком, в память ленты попадают улучшения.
      if(stats.first-(marks.at(-1)?.first||0)>=135){
        marks.push(marker(stats,config.adapt.added));if(marks.length>4)marks.shift();
      }
      if(stats.first>=16){
        // Пересчёт относительно исходного веса, без повторного затухания на каждом кадре.
        // Показанная по подсказке группа не подтверждает и не отменяет перенос.
        function fade(key,first,n,bad){
          const old=profile?.transfers?.get(key);
          if(!old||released.has(key))return;
          const weight=remaining(old,first,n,bad);
          if(weight>0)borrowed.set(key,{...old,score:old.score*weight});
          else release(key);
        }
        function release(key){
          if(borrowed.delete(key))released.add(key);
        }
        if(pattern){
          for(const [key,bin] of pattern.bins||pattern.items)fade(key,bin.first,bin.ms.length,bin.bad);
          for(const [key,bin] of pattern.items){
            const v=pattern.observe(bin,pattern.baseline,memory.get(key));
            if(!v.reliable)continue;
            release(key);
            if(v.score)memory.set(key,{...v,ordinary:true,layer:'live',score:v.score*1.15});
            else if(v.clean||!v.wrong&&!v.slow&&!memory.get(key)?.wrong)memory.delete(key);
          }
        }else{
          const part=recentSlice(stats,config.adapt.added,marks.length===4?marks[0]:null);
          const live=evidence(plainStats(part),memory);
          for(const [key,v] of live){
            fade(key,v.first,v.n,v.bad);
            if(v.score||supported(v))release(key);
            if(v.score)memory.set(key,{...v,layer:'live',confusedWith:memory.get(key)?.confusedWith,score:v.score*1.15});
            else if(supported(v))memory.delete(key);
          }
        }
      }
      sampler?.refresh(stats,pattern?.material,stats.first<easeUntil);
      if(stats.first<easeUntil){priorities=[];return}
      // Не записываем надбавку в память повторно при каждой перерисовке.
      // После выхода начала сеанса за пределы окна опираемся на свежие движения.
      const mirrors=pattern?.mirrors?X.signals(pattern.trimmed?null:profile?.mirrorSeed,pattern.mirrors):profile?.mirrors;
      const ranked=mirrors?.size?X.prioritize(memory,mirrors):new Map(memory);
      if(mirrors)for(const [label] of mirrors){
        const layer=pattern?.mirrors?.bins.get(label)?.support?'live':'stage';
        ranked.set(label,{...ranked.get(label),layer});
      }
      for(const [label,v] of borrowed)if(!ranked.has(label)){
        // Чередуем проверки. Число показов не изменяет замеры и архив.
        ranked.set(label,{...v,score:v.score/(1+(used.get(label)||0))});
      }
      coach?.update();
      const sorted=sortCandidates((coach?coach.rank(ranked):ranked).values()).filter(x=>feasible(config,x.label)&&
        (config.style!=='words'||possibleWords(config,x.label).length));
      if(pin&&feasible(config,pin)&&rotation<6){
        sorted.unshift({label:pin,manual:true,layer:'manual',score:Math.max(1,sorted[0]?.score||0)*1.4});
      }
      priorities=prioritized(sorted);
    }
    function next(){
      let focus='',word='',why='',layer='',strategy='',decision=null;
      count++;
      const open=count>=due&&!rest&&(!pin||rotation>=6||!priorities.some(p=>p.manual));
      const offer=open?(coach?.offer(count,recent)||sampler?.offer(recent,last,priorities.length>0)):null;
      if(offer&&(!coach||offer.strategy==='trial'||coach.allow(offer.word))){
        ({word,focus,why,layer,strategy=''}=offer);last=focus;
        due=count+4;
      }else if(priorities.length&&count>=due){
        // Сильные сигналы встречаются чаще, но одна и та же связка не идёт подряд.
        const willing=priorities.filter(r=>(!r.manual||rotation<6)&&(!r.review||!used.has(r.label)));
        const options=willing.filter(r=>willing.length<2||r.label!==last);
        const ordered=options.sort((a,b)=>b.score/(1+(used.get(b.label)||0))-a.score/(1+(used.get(a.label)||0)));
        for(const choice of ordered){
          if(coach&&!choice.manual){
            const chosen=coach.context(choice,recent);
            word=chosen?.word;strategy=chosen?.strategy||'';
          }else word=context(config,choice.label,recent,rand,choice.confusedWith,choice.layer==='shared');
          if(word){
            layer=choice.layer||'stage';decision=choice.decision||null;
            focus=last=choice.label;used.set(focus,(used.get(focus)||0)+1);
            why=choice.manual?'вручную':choice.mirror?'зеркало':choice.review?'проверка':choice.wrong?(choice.confusedWith?'замена':'ошибки'):choice.slow?'задержка':'повтор';
            due=count+4+Math.max(0,Math.floor(rand()*(sampler&&config.style==='mix'?2:3))+(coach?.frequency(choice)||0));
            if(choice.manual)rotation++;break;
          }
        }
      }
      if(!word){
        word=deferred||basic();deferred='';
        if(lastPicked&&word===recent.at(-1)){deferred=word;word=basic()}
      }
      sampler?.queued(word);coach?.note(word,focus,strategy);
      lastPicked=Boolean(focus);
      recent.push(word);if(recent.length>9)recent.shift();
      return focus?{word,focus,why,layer,...(strategy?{strategy}:{}),...(decision?{decision}:{})}:{word,focus};
    }
    return {next,refresh,priorities:()=>priorities.slice(),coverage:()=>sampler?.state(),
      feedback:()=>({rest,reason:rest?reason:'',trend})};
  }
  function logStart(config,focus){
    const a=config.adapt;if(!a)return;
    a.groups++;
    if(focus){a.focused++;a.picks[focus]=(a.picks[focus]||0)+1}
  }
  function logPair(config,{pair,ok,cleanMs}){
    if(!pair||!config.adapt)return;
    const v=config.adapt.added[pair]??={first:0,bad:0,ms:[]};
    v.first++;
    if(!ok)v.bad++;
    if(cleanMs!==null)v.ms.push(cleanMs);
  }
  function splitPairs(rows){
    const result={};
    for(const {config,stats} of rows){
      if(!config.adapt?.added)continue;
      for(const [p,v] of Object.entries(stats.pairs)){
        const item=result[p]??={plain:{first:0,bad:0,ms:[]},extra:{first:0,bad:0,ms:[]}};
        const a=config.adapt.added[p]||{first:0,bad:0,ms:[]};
        item.extra.first+=a.first;item.extra.bad+=a.bad;
        item.plain.first+=v.first-a.first;item.plain.bad+=v.bad-a.bad;
        for(const m of a.ms)item.extra.ms.push(m);
        for(const m of (a.ms.length?difference(v.ms,a.ms):v.ms))item.plain.ms.push(m);
      }
    }
    return result;
  }
  return {eligible,activeIn,blank,valid,comparable,history,evidence,sortCandidates,prioritized,remaining,mostRecent,
    feasible,fits,possibleWords,context,trainer,logStart,logPair,splitPairs,withOrdinary};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./mirror.js'):Mirror,
   typeof module!=='undefined'&&module.exports?require('./sampling.js'):Sampling);
if(typeof module!=='undefined'&&module.exports)module.exports=Adapt;
