// Тесты не читают личные файлы, не создают историю в «Результатах».
const {test}=require('node:test'),assert=require('node:assert/strict');
const T=require('../src/engine.js'),A=require('../src/adaptive.js'),M=require('../src/metrics.js');
function rng(seed=4723){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
function task(subset='home',style='mix',lang='en'){
  const c=T.recipe(lang,subset,style);
  if(A.eligible(c))c.adapt=A.blank();
  return c;
}
function pair(ms,bad=0){return {...T.edgeStat(),ms,first:ms.length+bad,bad,miss:Array(bad).fill(310)}}
function fake(name='sk',count=9,ms=700,bad=2){
  const s=T.empty();
  s.pairs={fa:pair(Array(24).fill(250)),as:pair(Array(12).fill(270)),[name]:pair(Array(count).fill(ms),bad)};
  s.first=count+36+bad;s.bad=bad;s.presses=s.first;s.correct=s.first-bad;
  return s;
}
function row(stats=fake(),config=T.recipe('en','home','mix'),opts={}){
  return {sessionId:'87654321123456781234567812345678',stats,config,startedAt:'2026-12-10T18:00:00.000Z',
    technique:'unknown',hintsUsed:true,stop:'manual',limitSec:0,activeMs:10000,pausedMs:0,...opts};
}
function sample(text,config=task(),delta=215){
  const r=new T.Run(config,0,true,'11112222333344445555666677778888');
  let t=0;
  for(const k of text){r.press(k,k,k,t,'2026-12-11T10:00:00.000Z');r.release(k,t+51);t+=delta}
  return r.finish(t);
}
test('автоматика требует устойчивых замеров и учитывает направление и пробелы',()=>{
  assert.equal(A.sortCandidates(A.evidence(fake('sk',4,2200,0)).values()).length,0);
  assert.equal(A.evidence(fake('sk',5,300,0)).get('sk').score,0);
  assert.ok(A.evidence(fake('sk',5,301,0)).get('sk').slow);
  const s=fake('sk',8,250,2);
  s.pairs.ks=pair(Array(8).fill(220));s.pairs[' k']=pair(Array(9).fill(1100));
  assert.deepEqual(A.sortCandidates(A.evidence(s).values()).map(x=>x.label),['sk']);
  s.pairs[' f']=pair(Array(24).fill(480));
  assert.ok(A.evidence(s).get(' k').slow);
  s.triples={ask:Array(8).fill(1450),fas:Array(20).fill(500)};
  const triple=A.evidence(s).get('ask');
  assert.ok(triple.slow);assert.equal(triple.base,500);
  assert.deepEqual(A.prioritized([{label:'sk'},{label:'ask'},{label:'s'},{label:'ks'}]).map(r=>r.label),['sk','ks']);
});
test('приоритеты берутся из одного задания, техники и подсказок, без изолированных повторов',()=>{
  const c=task(),a=row(),b=row(fake(),task('home','words')),d=row(fake(),T.recipe('en','custom','exact',['sk']));
  const other=opts=>row(fake(),task(),opts);
  const list=[b,d,other({technique:'new',startedAt:'2026-12-08T01:00:00.000Z'}),other({stop:'recovered'}),
    other({hintsUsed:false}),other({limitSec:30}),other({activeMs:4900}),row(fake(),task('switch')),
    row(fake(),task('home','mix','ru')),a];
  assert.deepEqual(A.history(list,c,true,0),[a]);
  assert.equal(A.history(list,c,true,30)[0].limitSec,30);
  assert.equal(A.history([a],c,true,300)[0],a);
  assert.deepEqual(A.history([d],c,true,0),[]);
  assert.equal(A.history(Array(9).fill(a),c,true,0).length,6);
  assert.equal(A.history([a],task('home','pairs'),true,0).length,0);
});
test('в миксе остаётся исходный поток, целевые связки получают разный контекст и интервалы',()=>{
  const c=task(),rand=rng(),s=fake();
  s.pairs.ad=pair(Array(9).fill(652),3);
  const mix=A.trainer(c,[row(s)],rand);
  mix.refresh(T.empty());
  let last=0,prev='',n=0,ordinary=[];
  const contexts=new Set(),labels=[];
  for(let i=1;i<=450;i++){
    const {word,focus}=mix.next();
    A.logStart(c,focus);
    if(focus){
      assert.ok(A.fits(word,focus),word);
      assert.notEqual(word,prev);assert.ok(i-last>=4&&i-last<=6);
      last=i;n++;labels.push(focus);contexts.add(word);
    }else ordinary.push(word);
    assert.ok(n*4<=i);prev=word;
  }
  assert.equal(new Set(labels).size,2);
  for(let i=1;i<labels.length;i++)assert.notEqual(labels[i],labels[i-1]);
  assert.ok(contexts.size>=8);
  assert.ok(n>=75&&n<=112);
  const plain=T.generator(task());
  assert.deepEqual(ordinary.slice(0,15),Array.from({length:15},plain));
  assert.equal(c.adapt.groups,450);assert.equal(c.adapt.focused,n);
  assert.ok(A.valid(c,{first:450,pairs:{}}));
});
test('без сигналов исходный поток идентичен, после живых задержек появляется и уходит фокус',()=>{
  const c=task(),plain=T.generator(c,rng(1)),mix=A.trainer(c,[],rng(1));
  mix.refresh(T.empty());
  for(let i=0;i<40;i++)assert.deepEqual(mix.next(),{word:plain(),focus:''});
  mix.refresh(fake());assert.equal(mix.priorities()[0].label,'sk');
  assert.equal(mix.next().focus,'sk');
  mix.refresh(fake('sk',20,240,0));
  assert.equal(mix.priorities().length,0);
  const fresh=row(fake('sk',20,210,0)),old=row(fake('sk',20,950,6));
  assert.equal(A.mostRecent([fresh,old]).has('sk'),false);
  assert.ok(A.mostRecent([old,fresh]).get('sk').score);
});
test('длинный дзен реагирует на свежие движения, архив замеров при этом остаётся полным',()=>{
  const c=task(),mix=A.trainer(c,[],rng());
  let s=fake('sk',80,1000,0);s.pairs.fa=pair(Array(120).fill(220));s.presses=s.first=212;
  mix.refresh(s);assert.ok(mix.priorities().length);
  for(let i=0;i<5;i++){
    s.pairs.fa.ms.push(...Array(140).fill(230));s.pairs.fa.first+=140;
    s.pairs.sk.ms.push(...Array(6).fill(230));s.pairs.sk.first+=6;
    s.presses+=146;s.first+=146;mix.refresh(s);
  }
  assert.equal(mix.priorities().length,0);
  assert.equal(s.pairs.sk.ms.length,110);assert.equal(T.quantile(s.pairs.sk.ms),1000);
});
test('любой поднабор EN и RU сохраняет границы, пробелы, чередование рук и настоящие слова',()=>{
  const rand=rng(621);
  for(const lang of ['en','ru'])for(const subset of Object.keys(T.subsets).filter(k=>k!=='custom')){
    const allowed=T.chars(lang,subset);
    for(const style of ['groups','mix','words']){
      const c=task(subset,style,lang);
      const first=allowed[0],second=allowed.at(-1);
      for(const k of [first,' '+first,first+' ',first+second,first+second+first]){
        const text=A.context(c,k,[],rand);
        if(!text){assert.equal(c.style,'words');assert.equal(A.possibleWords(c,k).length,0);continue}
        assert.ok(A.fits(text,k),[k,text]);
        assert.ok([...text].every(ch=>allowed.includes(ch)));
        if(c.style==='words')assert.ok(T.words(lang,subset).includes(text));
        if(subset==='switch')for(let i=1;i<text.length;i++)assert.notEqual(allowed.indexOf(text[i])<5,allowed.indexOf(text[i-1])<5);
      }
    }
  }
  assert.equal(A.context(task('switch'),'fg'),null);
  assert.equal(A.context(task('left'),'sk'),null);
  assert.equal(A.context(task('home','words'),';'),null);
  assert.equal(A.context(task(),'a d'),null);
  assert.equal(A.context(task(),'abcd'),null);
});
test('выключение, пары, свои сочетания и свободный набор сохраняют исходный генератор',()=>{
  for(const c of [T.recipe('en','home','mix'),T.recipe('en','home','pairs'),T.recipe('en','home','free'),T.recipe('en','custom','exact',['sk','ks','sks'])]){
    const mix=A.trainer(c,[row()],rng(), 'sk'),base=T.generator(c,rng());
    mix.refresh(fake());
    for(let i=0;i<109;i++)assert.deepEqual(mix.next(),{word:base(),focus:''});
    assert.equal(mix.priorities().length,0);
  }
});
test('ручной приоритет заканчивается, а окружающий материал сохраняется',()=>{
  const c=task(),gen=A.trainer(c,[],rng(),'sk');
  let n=0;
  for(let i=0;i<82;i++){
    gen.refresh({presses:i,first:0});
    const {word,focus}=gen.next();
    if(focus){n++;assert.equal(focus,'sk');assert.ok(word.includes('sk')&&word.length>2)}
  }
  assert.equal(n,6);
});
test('начатые группы, опечатки и повторное нажатие различимы, контроль импорта',()=>{
  const c=task(),r=new T.Run(c,0,true,'11112222333344445555666677778888');
  let t=0;
  const token=(text,focus='',fail=false)=>{
    A.logStart(c,focus);
    for(const k of text+' '){
      const send=key=>{
        const outcome=r.press(k,key,key,t,'2026-12-10T10:00:00.000Z');r.release(key,t+40);t+=200;
        if(focus)A.logPair(c,outcome);
      };
      if(fail&&k==='k'){send('x');send('x')}
      send(k);
    }
  };
  for(const w of ['ask','dk','sl'])token(w);
  token('asks','sk',true);
  for(const w of ['fg','ask','ha'])token(w);
  token('ask','sk');
  const out=r.finish(t);
  assert.ok(A.valid(c,out.stats));
  assert.equal(c.adapt.focused,2);assert.equal(c.adapt.groups,8);
  assert.deepEqual(c.adapt.added.sk,{first:2,bad:1,ms:[200]});
  const parts=A.splitPairs([out]).sk;
  assert.deepEqual(parts.plain,{first:2,bad:0,ms:[200,200]});assert.deepEqual(parts.extra,c.adapt.added.sk);
  const forged=structuredClone(c);forged.adapt.added.sk.ms=[333];assert.ok(!A.valid(forged,out.stats));
  for(const patch of [{focused:3},{picks:{'x':2}},{picks:{'  ':2}},{picks:{sk:1}},{groups:301},{added:{sk:{first:5,bad:0,ms:[]}}}]){
    assert.equal(A.valid({...c,adapt:{...c.adapt,...patch}},out.stats),false);
  }
});
test('быстрая знакомая связка в подборке не скрывает задержку в обычном потоке',()=>{
  const c=task(),s=fake('sk',8,810,0);
  s.pairs.sk=pair([...Array(8).fill(810),...Array(12).fill(225)]);
  c.adapt={version:1,groups:48,focused:12,picks:{sk:12},added:{sk:{ms:Array(12).fill(225),bad:0,first:12}}};
  const rows=[row(s,c)],e=A.evidence(s);
  assert.equal(e.get('sk').score,0);
  const filtered=A.withOrdinary(e,rows);
  assert.equal(filtered.get('sk').ms,810);assert.ok(filtered.get('sk').score);
  assert.equal(A.splitPairs(rows).sk.plain.ms.length,8);
});

test('период по Москве и отдельные ряды для таймера, подсказок, постановки и авто',()=>{
  const anchor=Date.parse('2026-12-10T21:30:00Z');
  const a=row(),start=row(fake(),task(),{startedAt:'2026-12-04T21:00:00.000Z'});
  const before=row(fake(),task(),{startedAt:'2026-12-04T20:59:59.999Z'});
  assert.deepEqual(M.range([before,start,a],7,anchor),[a,start]);
  assert.equal(M.dayKey(anchor),'2026-12-11');
  const options=M.series([row(fake(),T.recipe('en','custom','exact',['sk'])),a,row(),row(fake(),task()),
    {...a,limitSec:30},{...a,hintsUsed:false},{...a,technique:'new'}]);
  assert.equal(options.length,6);assert.equal(M.firstSeries(options,'').rows.length,2);
  assert.equal(M.firstSeries(options,options[0].id).ref.config.style,'exact');
});
test('сводка не усредняет проценты и медианы, не склеивает края и не оценивает свободный набор',()=>{
  const r1=sample('asdf'.repeat(20),task(),200),r2=sample('jkl;'.repeat(5),task(),400);
  const tiny=sample('f',task(),80);
  const selected=[r1,r2,tiny],m=M.measure(selected,selected);
  assert.equal(m.summary.p50,200);assert.equal(m.summary.p90,400);
  assert.equal(m.summary.wpm,50);assert.equal(m.summary.cpm,250);
  assert.equal(m.time,24080);assert.equal(m.validTime,24000);
  assert.equal(m.plot.length,3);assert.equal(m.plot[0].words,null);assert.equal(m.s.pairs.fj,undefined);
  const free=sample('asdf'.repeat(15),task('home','free'));
  const f=M.measure([free],[free]);
  assert.equal(f.summary.accuracy,null);assert.equal(f.summary.accuracyFirst,null);
  assert.equal(f.pairs[0].rate,null);assert.ok(f.plot.every(p=>p.acc===null));
});
test('разметка графика сохраняет нажатия на границе и объединяет короткий хвост',()=>{
  for(const ms of [5000,9999,10000,10500,15000,20000,24500,300000,812300,1200000]){
    const x=sample('af'.repeat(Math.floor(ms/200)),task(),100);
    x.activeMs=ms;x.stats.presses++;x.stats.correct++;
    const bucket=Math.floor(ms/10000);
    x.stats.rhythm[bucket]??=[0,0];x.stats.rhythm[bucket][0]++;
    const plot=M.trace([x]);
    assert.ok(plot.length<=20);assert.equal(plot.at(-1).to,ms);
    assert.equal(plot.reduce((n,p)=>n+p.count,0),x.stats.presses);
    assert.ok(plot.every(p=>p.to-p.from>=5000));
  }
  assert.deepEqual(M.trace([sample('f')]),[]);
});
test('видно сравнение контекстов одной пары и достаточные объёмы с обеих сторон',()=>{
  const c=task(),a=sample('ask '.repeat(22),c,540);
  const b=sample('sk '.repeat(10),T.recipe('en','custom','exact',['sk']),95);
  const short=sample('sk '.repeat(4),T.recipe('en','custom','exact',['sk']),95);
  const q=M.measure([a],[b,a]);
  assert.equal(q.comparison.label,'sk');assert.equal(q.comparison.otherMs,95);assert.equal(q.comparison.ms,540);
  assert.equal(q.comparison.n,22);assert.equal(q.comparison.otherN,10);
  for(const other of [short,{...b,hintsUsed:false},{...b,technique:'habit'}]){
    assert.equal(M.measure([a],[a,other]).comparison,null);
  }
  assert.equal(M.measure([b],[b,a]).comparison,null);
  c.adapt={version:1,groups:22,focused:5,picks:{sk:5},added:{sk:{first:5,bad:0,ms:Array(5).fill(540)}}};
  const m=M.measure([a],[a,b]);
  assert.equal(m.transfer.length,1);
  assert.equal(m.transfer[0].plain.n,17);assert.equal(m.transfer[0].extra.n,5);
  c.adapt.added.sk.first--;c.adapt.added.sk.ms.pop();
  assert.equal(M.measure([a],[a]).transfer.length,0);
});
test('несколько коротких замеров дают честную точность, без вымышленной скорости',()=>{
  const a=new T.Run(task(),0,true,'aaabbaabbaabbaab');
  a.press('f','j','j',1);a.press('f','f','f',200);a.press('g','g','g',300);
  const s=a.finish(400),b=sample('j'.repeat(8));
  const d=M.measure([s,b],[s,b]);
  assert.equal(d.summary.wpm,null);assert.equal(d.summary.accuracy,90.9);assert.equal(d.summary.accuracyFirst,90);
  assert.equal(d.fix,199);assert.equal(d.corrected,1);assert.equal(d.spent,199);
});
