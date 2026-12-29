/* Связь измерений с генератором. Планирование не меняет ни одного
   уже начатого примера. Особые проверки используют общий бюджет вставок. */
const Coach=((T,H,K,F,P,L,A,R)=>{
  const cache=new WeakMap();
  const simple=v=>K.printed(v.want);
  const eligible=(c,label)=>A.feasible(c,label)&&(c.style!=='words'||A.possibleWords(c,label).length);
  const day=r=>R.dayNumber(r.startedAt);
  function signals(c,d,layer,scale=1){
    const list=d.items.filter(simple),out=[],parts=new Map(),states=new Map();
    function keep(strategy,label,score,extra={}){
      if(!eligible(c,label)||!(score>0))return;
      if((extra.type==='groups'&&c.style==='words')||
        (extra.type==='words'&&(c.style==='groups'||c.subset==='switch')))return;
      if(extra.type==='words'&&!A.possibleWords(c,label).length)return;
      out.push({strategy,label,score:score*scale,layer,...extra});
    }
    for(const by of ['next','prev'])for(const v of K.contrasts(list,by)){
      if(v.ready)keep(by==='next'?'ahead':'echo',v.label,1.1+Math.min(.9,5*v.delta),{target:v.want,type:v.type,hits:v.hits,n:v.n,control:v.control,other:v.other});
    }
    for(const {key,type,here:a,base:b,gap} of F.entries(list)){
      if(type==='pairs'||a.gapN<6||b.gapN<12||!(b.gap>0)||gap<100||a.gap<b.gap*1.35)continue;
      keep('entry',' '+key,.6+Math.min(1,gap/b.gap),{type,n:a.gapN,gap:a.gap,base:b.gap,target:key});
    }
    for(const v of K.paths(list)){
      if(v.n<5||v.bad<2||v.bad/v.n<.10)continue;
      const routes=v.routes.filter(g=>g.bad&&g.n>=2);
      for(const pair of routes.slice(0,2))keep('reach',pair.label,.9+v.bad/v.n,
        {target:v.to,hits:pair.bad,n:pair.n,from:v.from,to:v.to});
    }
    // Не штрафуем индивидуальную манеру удержания. Особенность времени
    // усиливает только существующее затруднение на том же движении.
    const cost=K.ledger(d.seqs);
    const amounts=cost.rows.filter(v=>K.printed(v.key)&&v.first>=8);
    const typical=K.mid(amounts.map(v=>(v.repair+v.approach+v.after+v.delay)/v.first));
    const base=K.describe(list.filter(v=>!v.start));
    for(const [k,values] of K.split(list,v=>v.want)){
      if(values.length<8)continue;
      const x=K.describe(values.filter(v=>!v.start)),y=cost.rows.find(v=>v.key===k);
      const signs=[];
      if(y&&typical>0&&(y.repair+y.approach+y.after+y.delay)/y.first>=1.35*typical)signs.push('cost');
      if(x.timed>=8&&base.hold>0&&x.hold>=base.hold*1.35)signs.push('hold');
      if(x.gapN>=8&&base.gapN>=20&&x.overlap/x.gapN>base.overlap/base.gapN+.15)signs.push('overlap');
      if(x.timed>=8&&x.median>0&&x.mad/x.median>.4&&x.p90>1.9*x.median)signs.push('spread');
      if(x.fix>0&&x.bad>=3&&base.fix>0&&x.fix>base.fix*1.4)signs.push('repair');
      for(const key of ['neighbor','row','order','back']){
        const n=values.filter(v=>v.labels.includes(key)).length;
        if(n>=3&&n/values.length>=.05)signs.push(key);
      }
      if(signs.length)parts.set(k,{signs,layer,factor:1+scale*Math.min(.2,.065*signs.length)});
    }
    // При разрыве между знакомыми и впервые увиденными словами/группами
    // предлагаем знакомое движение в другом, по возможности новом слове.
    // Новый этап не наследует высокую оценку из прежних упражнений.
    // Дополнительный вес влияет только на уже существующий приоритет.
    const pairs=F.collect(d,2);
    if(layer!=='shared')for(const map of [F.collect(d,1),pairs]){
      for(const [label,arr] of map)if(arr.length>=(label.length===1?8:5))
        states.set(label,F.grade(label,arr).state);
    }
    for(const [label,arr] of pairs){
      if(/\s/.test(label)||arr.length<10)continue;
      for(const [type,part] of K.split(arr.filter(v=>v.complete),x=>x.type)){
        const fresh=F.mini(part.filter(v=>v.novel)),known=F.mini(part.filter(v=>v.seen>0));
        if(fresh.timed<5||known.timed<5||!(known.ms>0))continue;
        if(fresh.ms>known.ms*1.3||fresh.bad/fresh.n-known.bad/known.n>=.1)
          keep('transfer',label,.6+Math.min(.75,Math.max(0,fresh.ms/known.ms-1)),{type,n:fresh.n,fresh:fresh.ms,base:known.ms});
      }
    }
    return {out,parts,states};
  }
  function model(c,p){
    if(cache.has(p))return cache.get(p);
    const cutoff=p.today-27;
    const archive=F.unique(p.archive||p.rows.concat(p.shared.rows)).filter(K.valid);
    const history=archive.filter(r=>r.technique===p.technique);
    const exact=p.rows.filter(r=>K.valid(r)&&day(r)>=cutoff).slice(-6);
    const local=F.data(exact,history);
    const here=signals(c,local,'stage'),other=[];
    const visits=new Map();
    for(const r of history)F.remember(r,visits);
    const recent=p.shared.rows.filter(r=>K.valid(r)&&day(r)>=cutoff);
    for(const rows of K.split(recent,L.profile).values()){
      const d=F.data(rows.slice(-6),history);
      other.push(signals(c,d,'shared',.6));
    }
    const seen=new Set(here.out.map(v=>v.label));
    const pool=[...here.out];
    for(const shared of other.reverse()){
      for(const x of shared.out){
        if(seen.has(x.label)||p.records.get(x.label)?.last)continue;
        pool.push(x);seen.add(x.label);
      }
      for(const [label,item] of shared.parts)if(!here.parts.has(label)&&!p.records.get(label)?.last)here.parts.set(label,item);
    }
    // Смена техники не даёт замер для зачёта. Дополнительный показ
    // любой цели в другом режиме прерывает проверку эффекта.
    const reports=L.evaluate(archive,p.rows);
    const pending=reports.filter(r=>r.ok&&!r.extraAt&&p.today-R.dayNumber(r.started)<=r.protectDays).reverse();
    const saved={pool,parts:here.parts,states:here.states,visits,local,policy:L.policy(reports),history,pending};
    cache.set(p,saved);return saved;
  }
  function matched(c,label,visits,allow=()=>true){
    const options=T.words(c.lang,c.subset).filter(w=>w.length>label.length&&allow(w));
    let best=null,high=-Infinity;
    for(const a of options.filter(w=>w.includes(label))){
      const i=a.indexOf(label);
      for(const b of options){
        if(b.length!==a.length||b.includes(label)||b[i]!==a[i]||b.slice(0,i)!==a.slice(0,i))continue;
        const score=10*i+Math.min(4,visits.get(a)?.count||0)+Math.min(4,visits.get(b)?.count||0);
        if(score>high){high=score;best=[a,b]}
      }
    }
    return best;
  }
  function make(c,p,prefs,run,pin='',rand=Math.random){
    if(!A.activeIn(c)||!A.eligible(c))return null;
    const purpose=P.profile(c,prefs.goal,prefs.mixWeights),base=model(c,p);
    const policy=prefs.experiments?base.policy:L.policy([]);
    const control=prefs.experiments&&run.trace&&!pin&&p.technique===run.technique;
    const held=control?base.pending.find(r=>p.today-R.dayNumber(r.started)<=1):null;
    const weekly=control?base.pending.find(r=>r.protectDays===7):null;
    const avoid=new Set();
    function protect(x){if(x){avoid.add(x.train);avoid.add(x.control)}}
    protect(weekly);protect(held);
    // Следующее сравнение может идти параллельно недельному. Проверяем
    // целиком и специально предлагаемые слова, и сами цели следующей пары.
    const trial=control&&!held?L.assign(c,base.local,base.visits,p.priorities,rand,avoid):null;
    protect(trial);
    const allow=word=>![...avoid].some(k=>word.includes(k));
    const queued=new Map(),usage=new Map(),retired=new Set();
    let special=base.pool,extra=base.parts,states=base.states,last=0,doses=0,nextTrial=4,pair=null;
    function update(){
      if(!run.trace||run.stats.first<16||last===run.stats.presses)return;
      last=run.stats.presses;
      const seq=K.inspect(run,H.positions(run,540));
      const words=F.units(run,seq,new Map(base.visits));
      const items=seq.filter(v=>!v.selected),live=signals(c,{items,seqs:[seq],words,mode:'plain'},'live');
      const suspects=new Set(live.out.map(x=>x.label));
      special=[...live.out];
      for(const x of base.pool){
        if(suspects.has(x.label)||retired.has(x.label))continue;
        const n=items.filter(v=>x.strategy==='entry'?v.start&&v.want===x.target&&v.type===x.type:
          x.strategy==='ahead'?v.want===x.target&&v.next===x.label[1]&&v.type===x.type:
          x.strategy==='echo'?v.want===x.target&&v.prev===x.label[0]&&v.type===x.type:
          x.strategy==='reach'?v.move?.route===x.label:v.prev+v.want===x.label).length;
        if(n>=8)retired.add(x.label);else special.push({...x,score:x.score*(1-n/10)});
      }
      extra=new Map(base.parts);states=new Map(base.states);
      for(const [label,part] of live.parts)extra.set(label,part);
      for(const [label,state] of live.states){
        states.set(label,state);
        if(state>=4&&label.length===1&&!live.parts.has(label))extra.delete(label);
      }
    }
    function method(label){
      if(c.style==='groups'||c.subset==='switch'||!A.possibleWords(c,label).length)return null;
      if(special.some(x=>x.strategy==='transfer'&&x.label===label))return 'varied';
      const n=usage.get('method:'+label)||0;
      const share=policy.familiar.weight/(policy.familiar.weight+policy.varied.weight);
      return Math.round((n+1)*share)>Math.round(n*share)?'familiar':'varied';
    }
    function rank(rows){
      const out=new Map();
      for(const [key,v] of rows){
        if(!allow(key))continue;
        const add=extra.get(key.trim().at(-1)),how=method(key);
        const bonus=how?policy[how].weight:1,state=states.get(key)??0;
        const skill=[1,1.08,1.04,1,.93,.88][state];
        const factors=add?.signs||[],weight=purpose.weight(key);
        const score=v.score*weight*(add?.factor||1)*bonus*skill;
        const decision={profile:Math.round(100*weight),state,features:factors,method:how,weight:bonus,
          timing:Math.round(100*(add?.factor||1))};
        out.set(key,{...v,score,features:factors,method:how,decision});
      }
      return out;
    }
    function prefer(options,how){
      if(!how||!options.length)return null;
      const rated=options.map(w=>({w,n:(base.visits.get(w)?.count||0)+(queued.get(w)||0),salt:rand()}));
      rated.sort((a,b)=>(how==='familiar'?b.n-a.n:a.n-b.n)||a.salt-b.salt);
      return rated[0].w;
    }
    function context(choice,recent){
      const label=choice.label;
      const options=A.possibleWords(c,label).filter(w=>!recent.includes(w)&&allow(w));
      const added=T.course.additions(c.lang,c.subset);
      const newRow=choice.layer==='shared'?options.filter(w=>[...added].some(k=>w.includes(k))):[];
      const contrast=options.filter(w=>choice.confusedWith&&w.includes(choice.confusedWith));
      const word=prefer(newRow.length?newRow:contrast.length&&rand()<.45?contrast:options,choice.method);
      if(word)return {word,strategy:choice.method};
      for(let tries=0;tries<4;tries++){
        const fallback=A.context(c,label,recent,rand,choice.confusedWith,choice.layer==='shared');
        if(fallback&&allow(fallback))return {word:fallback};
      }
      return null;
    }
    function checks(){
      return special.filter(x=>allow(x.label)&&(usage.get(x.strategy+x.label)||0)<2)
        .sort((a,b)=>b.score*purpose.weight(b.label)-a.score*purpose.weight(a.label));
    }
    function offer(index,recent){
      if(trial&&doses<trial.dose&&index>=nextTrial){
        const word=trial.words[doses++];
        nextTrial=index+8;
        return {word,focus:trial.train,why:'проверка',strategy:'trial',layer:'stage'};
      }
      if(pair){
        const offer=pair;pair=null;
        if(!recent.slice(-2).includes(offer.word)&&allow(offer.word))return offer;
      }
      if(index<(usage.get('checkAfter')||8))return null;
      for(const x of checks()){
        const id=x.strategy+x.label;
        const matches=x.strategy==='ahead'&&x.type==='words'&&c.style!=='groups'&&c.subset!=='switch'?
          matched(c,x.label,base.visits,allow):null;
        let word=matches?.[0];
        if(!word){
          const cfg=x.type==='groups'?{...c,style:'groups'}:x.type==='words'?{...c,style:'words'}:c;
          const choices=A.possibleWords(cfg,x.label).filter(w=>allow(w)&&!recent.includes(w));
          word=prefer(choices,'varied')||A.context(cfg,x.label,recent,rand);
          if(word&&x.type==='groups'&&K.material(c,word)!=='groups')continue;
        }
        if(!word||!allow(word)||recent.slice(-2).includes(word))continue;
        if(matches)pair={word:matches[1],focus:x.target,layer:x.layer,why:'контекст',strategy:'contrast'};
        usage.set(id,(usage.get(id)||0)+1);usage.set('checkAfter',index+(pair?16:12));
        return {word,focus:x.label,layer:x.layer,why:'контекст',strategy:x.strategy};
      }
      return null;
    }
    function note(word,focus,strategy){
      queued.set(word,(queued.get(word)||0)+1);
      if(strategy==='familiar'||strategy==='varied')usage.set('method:'+focus,(usage.get('method:'+focus)||0)+1);
    }
    // После измеренного эффекта распределение двух способов меняется
    // внутри общего лимита. Нейтральное состояние сохраняет чередование.
    function frequency(choice){
      if(!choice?.method)return 0;
      const {weight,limit}=policy[choice.method];
      return weight<1||limit===1?1:weight>1&&limit===3?-1:0;
    }
    return {purpose,trial,held:held||weekly||null,weekly,policy,allow,update,rank,context,checks,offer,note,frequency};
  }
  return {make,model,signals,matched};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./chronicle.js'):Chronicle,
   typeof module!=='undefined'&&module.exports?require('./kinetics.js'):Kinetics,
   typeof module!=='undefined'&&module.exports?require('./fluency.js'):Fluency,
   typeof module!=='undefined'&&module.exports?require('./purpose.js'):Purpose,
   typeof module!=='undefined'&&module.exports?require('./learning.js'):Learning,
   typeof module!=='undefined'&&module.exports?require('./adaptive.js'):Adapt,
   typeof module!=='undefined'&&module.exports?require('./memory.js'):Recall);
if(typeof module!=='undefined'&&module.exports)module.exports=Coach;
