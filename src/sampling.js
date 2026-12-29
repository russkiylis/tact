/* Добор наблюдений и проверка одной пары в разных контекстах.
   Запланированные группы не становятся замерами, пока человек их не напечатает. */
const Sampling=((T,B)=>{
  function labels(c){
    const words=T.course.material(c.subset)||c.style==='words';
    const pool=new Map();
    if(words){
      for(const word of T.words(c.lang,c.subset)){
        if(word.length<3)continue;
        for(let i=1;i<word.length;i++){
          const p=word.slice(i-1,i+1);
          if(/\s/.test(p))continue;
          if(!pool.has(p))pool.set(p,new Set());
          pool.get(p).add(word);
        }
      }
    }else{
      const letters=T.chars(c.lang,c.subset);
      for(const x of letters)for(const y of letters){
        if(c.subset==='switch'&&(letters.indexOf(x)<5)===(letters.indexOf(y)<5))continue;
        pool.set(x+y,null);
      }
    }
    return pool;
  }
  function combine(history,live){
    if(!live?.covered)return history;
    if(!history.covered)return live;
    const s=B.empty();
    for(const k of ['words','groups']){
      const dest=s[k];
      for(const v of [history[k],live[k]]){
        dest.groups+=v.groups;dest.first+=v.first;dest.bad+=v.bad;dest.ms=dest.ms.concat(v.ms);
        for(const [p,edge] of Object.entries(v.pairs)){
          const e=dest.pairs[p]??={first:0,bad:0,ms:[]};
          e.first+=edge.first;e.bad+=edge.bad;e.ms=e.ms.concat(edge.ms);
        }
      }
    }
    return s;
  }
  function planner(c,rows,rand,{seeded=true,globalCounts=null,shared=null,utility=null}={}){
    const pool=labels(c),keys=[...pool.keys()],letters=T.chars(c.lang,c.subset);
    const lexical=c.style==='words'||T.course.material(c.subset);
    const mix=c.style==='mix'&&!lexical&&c.subset!=='switch'&&B.dictionary(c).size>=4;
    const words=mix?[...B.dictionary(c)].filter(w=>w.length>=3):[];
    const history=mix?B.sample(rows.slice(-6)):B.empty();
    const earned=new Map(),latest=new Map(),pending=new Map(),seen=new Map(),planned=[];
    for(const r of rows)for(const [p,v] of Object.entries(r.stats.pairs)){
      earned.set(p,(earned.get(p)||0)+v.ms.length);
    }
    for(const r of rows.slice(-3))for(const [p,v] of Object.entries(r.stats.pairs)){
      latest.set(p,(latest.get(p)||0)+v.ms.length);
    }
    const prior=mix&&shared?.covered?shared:null;
    const priorComparison=prior?B.compare(prior):null;
    let stats=null,bridges=[],harder=null,contextLayer=null,round=0,starts=0,open=false,review=false;
    const pairCount=p=>(earned.get(p)||0)+(stats?.pairs?.[p]?.ms.length||0);
    const expected=(p,recent=false)=>((recent?latest:earned).get(p)||0)+(stats?.pairs?.[p]?.ms.length||0)+(pending.get(p)||0);
    const need=p=>Math.max(0,T.MIN_N-expected(p,review));
    const globalN=p=>(globalCounts?.get(p)||0)+(stats?.pairs?.[p]?.ms.length||0);
    // Две цели чередуются. Одна доводит клетку до пяти, другая
    // даёт шанс совсем незнакомым движениям. Повторы сверх порога не нужны.
    const gain=p=>{
      const left=need(p);
      if(!left)return 0;
      // Из уже редких в этом упражнении раньше показываем те, которых
      // ещё не хватает даже с учётом всех остальных режимов этой раскладки.
      const bonus=globalCounts&&!review&&globalN(p)+(pending.get(p)||0)<T.MIN_N?T.MIN_N:0;
      return bonus+(round%3===0?left:T.MIN_N+1-left)+(utility?.(p)??.5)*.7;
    };
    const pick=list=>list[Math.floor(rand()*list.length)];
    function reserve(text,amount){
      for(let i=1;i<text.length;i++){
        const p=text.slice(i-1,i+1);
        if(pool.has(p))pending.set(p,(pending.get(p)||0)+amount);
      }
    }
    function queued(text){
      planned.push(text);reserve(text,1);
    }
    function refresh(s,live,easing){
      stats=s;
      const done=c.adapt?.groups||0;
      while(starts<done&&planned.length){reserve(planned.shift(),-1);starts++}
      open=!easing&&(s.first>=16||seeded&&(rows.length>0||!!prior));
      if(!mix||!open)return;
      const material=combine(history,live);
      const current=live?.covered?B.compare(live):null,stage=B.compare(material);
      // Не складываем времена разных этапов. Достаточные свежие измерения
      // имеют право отменить старое предпочтение, в том числе при равенстве.
      const comparison=current?.ratio!=null?current:stage.ratio!=null?stage:priorComparison;
      harder=comparison?.harder||null;
      contextLayer=!harder?null:comparison===current?'live':comparison===stage?'stage':'shared';
      bridges=[];
      // Проверяем перенос с хорошо представленной стороны. Ни одна специально
      // выбранная группа не считается независимым доказательством трудности.
      const sources=[['live',live],['stage',material],['shared',prior]].filter(([,s])=>s);
      const labels=new Set(sources.flatMap(([,s])=>[...Object.keys(s.words.pairs),...Object.keys(s.groups.pairs)]));
      for(const p of labels){
        if(!pool.has(p)||!words.some(x=>x.includes(p)))continue;
        const measured=(s,k)=>s[k].pairs[p]?.ms.length||0;
        const choice=sources.find(([,s])=>Math.min(measured(s,'words'),measured(s,'groups'))>=T.MIN_N)
          ||sources.find(([,s])=>Math.max(measured(s,'words'),measured(s,'groups'))>=T.MIN_N);
        if(!choice)continue;
        const [source,sample]=choice;
        const w=sample.words.pairs[p],g=sample.groups.pairs[p],nw=w?.ms.length||0,ng=g?.ms.length||0;
        let target=harder,weight=1;
        if(nw>=5&&ng>=5){
          const a=T.quantile(w.ms),b=T.quantile(g.ms);
          const gap=g.bad/g.first-w.bad/w.first;
          const right=b>a*1.25||gap>=.10,left=a>b*1.25||gap<=-.10;
          if(left===right)continue;
          target=right?'groups':'words';weight=2;
        }else{
          if(!target)continue;
          const ref=target==='groups'?nw:ng,n=target==='groups'?ng:nw;
          if(ref<5||n>=5)continue;
          weight=1+Math.min(20,ref)/40+n/10;
        }
        const layer=source==='shared'||(Math.min(nw,ng)<T.MIN_N&&contextLayer==='shared')?'shared':source;
        bridges.push({p,target,layer,weight:weight*(layer==='shared'?.6:1)});
      }
    }
    // Добираем ещё несколько редких соседей в той же короткой группе.
    // Сохраняем границы этапа и чередование рук. Даже AA не превращается в AAAA.
    function surround(p,recent,size){
      for(let retry=0;retry<8;retry++){
        let text=p;
        const used=new Set([p]);
        while(text.length<size){
          let best=-1,opts=[];
          for(const x of letters)for(const before of [false,true]){
            const edge=before?x+text[0]:text.at(-1)+x;
            if(!pool.has(edge)||used.has(edge)||edge[0]===edge[1]&&text.includes(x+x))continue;
            const value=gain(edge)+(text.includes(x)?0:.18);
            if(value>best){best=value;opts=[]}
            if(value===best)opts.push({edge,word:before?x+text:text+x});
          }
          if(!opts.length)break;
          const add=pick(opts);text=add.word;used.add(add.edge);
        }
        if(text.length>2&&!recent.includes(text)&&B.kind(c,text)==='groups')return text;
      }
      return '';
    }
    function natural(options,recent){
      const fresh=[...options].filter(w=>!recent.includes(w));
      const available=fresh.length?fresh:[...options].filter(w=>!recent.slice(-3).includes(w));
      if(!available.length)return '';
      return pick(available);
    }
    function transfer(recent,last){
      if(!bridges.length)return null;
      const opts=bridges.filter(x=>x.p!==last&&(seen.get(x.p)||0)<2);
      // Частота ограничена и для тех пар, которые уже время от времени
      // появлялись в материале для проверки.
      for(const v of opts)v.score=v.weight/(1+(seen.get(v.p)||0))+.12*rand();
      for(const v of opts.sort((x,y)=>y.score-x.score)){
        const word=v.target==='groups'?surround(v.p,recent,rand()<.5?3:4):
          natural(words.filter(w=>w.includes(v.p)),recent);
        if(word){
          seen.set(v.p,(seen.get(v.p)||0)+1);
          return {focus:v.p,word,why:'контекст',layer:v.layer};
        }
      }
      return null;
    }
    function offer(recent,last,other){
      if(!open)return null;
      round++;
      // При сильном сигнале ему остаются первый слот и не меньше половины
      // обычной ротации. При уменьшении числа пробелов добираем их реже.
      review=false;
      let holes=keys.filter(p=>need(p));
      if(!holes.length&&rows.length>3){
        // Когда накопительная карта уже полна, время от времени возвращаем
        // переходы, редкие в последних трёх подходах и текущей строке.
        review=true;
        holes=keys.filter(p=>need(p));
      }
      // Если осталась одна пара, не блокируем её навсегда после неудачи.
      // Сначала оставляем место другому выбору и обычному потоку.
      if(holes.length!==1||other||round%4!==0)holes=holes.filter(p=>p!==last);
      const many=!review&&holes.length>keys.length*.18;
      if(round%6===4||!other&&!holes.length&&round%3===1){
        const probe=transfer(recent,last);
        if(probe)return probe;
      }
      if(!holes.length||(other||review)&&round%(many?2:4)!==0)return null;
      const rank=holes.map(p=>({p,n:gain(p)+rand()*.95})).sort((x,y)=>y.n-x.n);
      for(const {p} of rank){
        const word=lexical?natural(pool.get(p),recent):surround(p,recent,harder==='groups'&&round%3===0?4:5);
        if(word)return {word,focus:p,why:'охват',layer:'coverage'};
      }
      return null;
    }
    const state=()=>({total:keys.length,covered:keys.filter(p=>pairCount(p)>=T.MIN_N).length,
      globalCovered:globalCounts?keys.filter(p=>globalN(p)>=T.MIN_N).length:null,
      rare:keys.filter(p=>(latest.get(p)||0)+(stats?.pairs?.[p]?.ms.length||0)<T.MIN_N).length,
      harder,contextLayer,bridges:bridges.length});
    return {refresh,offer,queued,state};
  }
  return {labels,planner};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./material.js'):Material);
if(typeof module!=='undefined'&&module.exports)module.exports=Sampling;
