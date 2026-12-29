// Искусственные подходы. Проверяем переходы между этапами, не используя личный архив.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),path=require('node:path');
const T=require('../src/engine.js'),A=require('../src/adaptive.js'),H=require('../src/chronicle.js');
const R=require('../src/memory.js'),B=require('../src/material.js'),S=require('../src/sampling.js');
const {sample,stamp}=require('./mirror-sample.js');
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function task(subset='top1',style='mix',lang='en'){
  const c=T.recipe(lang,subset,style);
  if(A.eligible(c))c.adapt=A.blank();
  return c;
}
const profile=(rows,c=task(),day=28)=>R.profile(rows,c,true,0,'new',stamp(day));
const reps=(word,n=12,dt=250)=>Array.from({length:n},()=>({word,dt}));
function practice(c,groups,day=26,basis=null){
  const run=new H.Session(c,0,true,day.toString(16).padStart(32,'0'));
  if(basis)run.data.trace.basis=basis;
  let t=0;
  for(const g of groups){
    A.logStart(c,g.focus);
    for(const [j,want] of [...g.word+' '].entries()){
      let start=!j;
      const tap=key=>{
        const edge=run.press(want,key,key,t,stamp(day),{group:start?g:null});
        start=false;run.release(key,t+45);
        if(g.focus)A.logPair(c,edge);
        t+=g.slowAfter===j?g.slow:g.dt||250;
      };
      if(g.fail===j)tap(g.wrong||'l');
      tap(want);
    }
  }
  const r=run.finish(t,'manual',new Date(Date.parse(stamp(day))+t).toISOString());
  assert(H.valid(r));assert(A.valid(c,r.stats));
  return r;
}
function start(c,p){
  const gen=A.trainer(c,[],rng(937),'',p);gen.refresh(T.empty());return gen;
}
test('домашний ряд → R U переносит замену и зеркало без зачёта на новом этапе',()=>{
  const r=sample(),c=task(),p=profile([r,r],c);
  assert.equal(p.shared.rows.length,1);assert.equal(p.globalSessions,1);
  assert.equal(p.rows.length,0);assert.equal(p.list.length,0);assert.equal(p.records.size,0);
  assert.equal(p.mirrors.size,0);assert.equal(p.stagePriorities.size,0);
  const v=p.transfers.get('sk');
  assert.equal(v.confusedWith,'l');assert.equal(v.mirror.hits,4);assert.equal(v.first,10);
  assert.equal(v.layer,'shared');assert(v.score>0&&v.score<=.6*p.shared.priorities.get('sk').score);
  const gen=start(c,p),view=gen.coverage();
  assert.equal(view.total,144);assert.equal(view.covered,0);assert(view.globalCovered>0);
  assert.equal(gen.priorities()[0].label,'sk');
  const basis=R.basis(p,gen.priorities());
  assert.equal(basis.sessions,0);assert.equal(basis.sharedSessions,1);
  assert.deepEqual(basis.sharedPriorities,['sk']);
  const groups=Array.from({length:4},()=>gen.next());
  assert(groups.slice(0,3).every(g=>!g.focus));
  assert.deepEqual(groups[3],{word:'dusk',focus:'sk',why:'зеркало',layer:'shared'});
  assert.equal(gen.coverage().covered,0);
});
test('последняя правка замены и разметка руки учитываются ровно один раз',()=>{
  const r=sample(),edited=structuredClone(r);
  edited.updatedAt=stamp(27);
  edited.mirrorNotes=Object.fromEntries(H.positions(r).filter(p=>p.bad).map(p=>[p.e.pos,'drift']));
  for(const history of [[r,edited],[edited,r]]){
    const p=profile(history);
    assert.equal(p.shared.rows.length,1);assert.equal(p.shared.records.get('sk').bad,4);
    assert(!p.transfers.get('sk').mirror);assert.equal(p.transfers.get('sk').confusedWith,'l');
  }
});
test('разные таймеры, подсказки и форматы не попадают в собственные замеры',()=>{
  const here=sample({day:21}),timed=sample({day:22}),hidden=sample({day:23});
  const words=sample({day:24,config:task('home','words')});
  timed.limitSec=60;hidden.hintsUsed=false;
  const p=profile([timed,words,here,hidden],task('home'));
  assert.deepEqual(p.rows,[here]);assert.deepEqual(p.shared.rows,[timed,hidden,words]);
  assert.equal(p.records.get('sk').total,10);assert.equal(p.shared.records.get('sk').total,30);
  assert(!p.transfers.has('sk'));assert(p.stagePriorities.has('sk'));
  assert.equal(start(task('home'),p).priorities()[0].layer,'stage');
});
test('расхождение постановки влияет только на охват, обрывки и свободный набор не обучают',()=>{
  const old=sample({day:18}),unknown=sample({day:19}),lost=sample({day:20});
  T.setObservation(old,'technique','habit');T.setObservation(unknown,'technique','unknown');
  lost.stop='recovered';
  const free=sample({day:21,config:task('home','free'),errors:0});
  const short=sample({day:22,seq:[{word:'ask',miss:'l'}]});
  const other=sample({day:23,config:task('home','mix','ru'),seq:reps('вода')});
  const p=profile([old,unknown,lost,free,short,other,sample({day:29})]);
  assert.equal(p.globalSessions,3);assert.equal(p.globalCounts.get('sk'),T.MIN_N);
  assert.equal(p.rows.length+p.shared.rows.length+p.checks,0);assert.equal(p.priorities.size,0);
  const ru=profile([sample()],task('top1','mix','ru'));
  assert.equal(ru.globalSessions,0);assert.equal(ru.priorities.size,0);
});
test('срезы и заданные серии дают только разовую проверку явных ошибок',()=>{
  for(const c of [task('home','probe'),task('home','pairs'),T.recipe('en','custom','exact',['sk','dk'])]){
    const r=practice(c,Array.from({length:10},(_,i)=>[{word:'sk',fail:i<4?1:-1},{word:'dk'}]).flat());
    const p=profile([r]),gen=start(task(),p),v=p.transfers.get('sk');
    assert.equal(p.shared.rows.length,0);assert.equal(p.checks,1);
    assert(v.check&&v.review&&v.score<=.08);assert(!v.mirror);
    const picks=Array.from({length:90},()=>gen.next()).filter(g=>g.layer==='shared');
    assert.equal(picks.filter(g=>g.focus==='sk').length,1);
    const slow=practice(c,reps('sk').map(x=>({...x,slowAfter:0,slow:900})).concat(reps('dk',25)));
    assert.equal(profile([slow]).priorities.size,0);
  }
});
test('время оценивается относительно фона источника, общий темп сам по себе не штрафуется',()=>{
  const standard=practice(task('home'),reps('flask',20,620));
  const quick=practice(task('home','words'),reps('glad',40,140),27);
  assert(!profile([standard,quick]).transfers.has('sk'));
  const slow=practice(task('home'),reps('flask').map(g=>({...g,slowAfter:3,slow:500})));
  const v=profile([slow,quick]).transfers.get('sk');
  assert(v.slow);assert.equal(v.ratio,2);assert.equal(v.ms,null);assert.equal(v.base,null);
  const late=profile([slow],task(),70).transfers.get('sk');
  assert(late.review);assert(late.score<v.score);
});
test('обычные упражнения нового этапа замещают перенос, специально подобранные не подтверждают навык',()=>{
  const past=sample(),c=task(),p=profile([past],c),gen=start(c,p);
  const extra=practice(task(),Array.from({length:10},()=>[...reps('glad',3),{word:'dusk',focus:'sk',layer:'shared',why:'зеркало'}]).flat());
  const clean=practice(task(),reps('dusk'),27);
  assert(profile([past,extra]).transfers.has('sk'));
  assert(!profile([past,extra,clean]).priorities.has('sk'));
  const initial=gen.priorities()[0].score;
  gen.refresh(extra.stats,-1,R.recent(extra.trace,extra.config));
  assert.equal(gen.priorities()[0].score,initial);
  const partial=practice(task(),reps('dusk',4));
  gen.refresh(partial.stats,-1,R.recent(partial.trace,partial.config));
  assert(gen.priorities()[0].score<initial);
  gen.refresh(clean.stats,-1,R.recent(clean.trace,clean.config));
  assert(!gen.priorities().some(v=>v.label==='sk'));
  assert.equal(p.transfers.get('sk').score,initial);
});
test('свежая трудность заменяет прежнюю, чистая сводка без записи нажатий также снимает цель',()=>{
  const c=task(),p=profile([sample()],c);
  const miss=practice(task(),reps('dusk').map((g,i)=>({...g,fail:i<5?3:-1,wrong:'j'})));
  const clean=practice(task(),reps('dusk',15));
  const gen=start(c,p);
  gen.refresh(miss.stats,-1,R.recent(miss.trace,miss.config));
  const now=gen.priorities()[0];
  assert.equal(now.layer,'live');assert.equal(now.confusedWith,'j');
  gen.refresh(clean.stats,-1,R.recent(clean.trace,clean.config));
  assert(!gen.priorities().some(x=>x.layer==='shared'&&x.label==='sk'));
  const plain=start(c,p);
  plain.refresh(clean.stats);assert(!plain.priorities().some(x=>x.label==='sk'));
  const archived=structuredClone(miss);delete archived.trace;
  assert.equal(profile([archived],task('top2')).transfers.get('sk').bad,5);
});
test('микс подхватывает отличие слов от групп и уступает одинаковому темпу в текущем наборе',()=>{
  const old=practice(task('home'),[...reps('flask',12,200),...reps('kska',12,440)]);
  const c=task(),p=profile([old],c),plan=S.planner(c,p.rows,rng(13),{shared:p.sharedMaterial});
  plan.refresh(T.empty(),null,false);
  assert.equal(plan.state().harder,'groups');assert.equal(plan.state().contextLayer,'shared');
  assert(plan.state().bridges>0);
  const fresh=practice(task(),[...reps('flask'),...reps('kska')]);
  plan.refresh(fresh.stats,B.sample([fresh]),false);
  assert.equal(plan.state().harder,null);assert.equal(plan.state().bridges,0);
  const inverse=practice(task(),[...reps('flask',12,450),...reps('kska',12,200)]);
  plan.refresh(inverse.stats,B.sample([inverse]),false);
  assert.equal(plan.state().harder,'words');assert.equal(plan.state().contextLayer,'live');
});
test('одни слова в быстрый день и одни группы в медленный не создают ложного предпочтения',()=>{
  const words=practice(task('home'),reps('flask',18,140),24);
  const groups=practice(task('home'),reps('kska',18,420),25);
  const c=task(),gen=start(c,profile([words,groups],c));
  assert.equal(gen.coverage().harder,null);assert.equal(gen.coverage().bridges,0);
});
test('одновременно растут ошибки и задержки — даём 36 позиций без новых вставок, пауза обнуляет сравнение',()=>{
  const before=reps('flask',24,200);
  const tail=(dt,miss)=>reps('flask',12,dt).map((g,i)=>({...g,fail:miss&&i%2?2:-1}));
  const read=(dt,miss)=>H.positions(practice(task(),before.concat(tail(dt,miss))));
  const points=read(330,true),trend=R.trend(points);
  assert.equal(trend.now.ms,330);assert.equal(trend.before.ms,200);assert(trend.ease);
  assert(!R.trend(read(200,true)).ease);assert(!R.trend(read(330,false)).ease);
  assert.equal(R.trend(points.slice(2)),null);
  assert.equal(R.trend(points.map((p,i)=>i>130?{...p,e:{...p.e,seg:1}}:p)),null);
  const c=task(),gen=start(c,profile([sample()],c)),s=T.empty();
  const refresh=n=>gen.refresh({...s,first:n,presses:n},-1,{trend,items:new Map()});
  refresh(200);assert.equal(gen.feedback().reason,'rhythm');assert.equal(gen.feedback().rest,36);
  assert.equal(gen.priorities().length,0);assert(Array.from({length:12},()=>gen.next()).every(g=>!g.focus));
  refresh(235);assert.equal(gen.feedback().rest,1);
  refresh(236);assert.equal(gen.feedback().rest,0);assert(gen.priorities().length>0);
});
test('первое место остаётся этапу, перенос не занимает все места одной клавишей',()=>{
  const rows=['sk','ak','gk','ah','fl','d'].map((label,i)=>({label,layer:i===5?'stage':'shared',score:7-i}));
  assert.deepEqual(A.prioritized(A.sortCandidates(rows)).map(v=>v.label),['d','sk','ah','fl']);
});
test('на всех этапах подбор в пределах алфавита, примеры кода целые, срезы и ручное отключение без подмен',()=>{
  const old=sample();
  for(const name of Object.keys(T.course.stages)){
    const c=task(name),p=profile([old],c),gen=start(c,p),words=T.words(c.lang,c.subset);
    let count=0;
    for(let i=1;i<=60;i++){
      const g=gen.next();
      if(T.course.material(name))assert(words.includes(g.word));
      if(!g.focus)continue;
      assert(A.feasible(c,g.focus));assert((' '+g.word+' ').includes(g.focus));
      assert(Object.hasOwn(H.layers,g.layer));assert(++count<=Math.floor(i/4));
    }
    for(const plain of [T.recipe('en',name,'mix'),task(name,'probe')]){
      const gen=start(plain,p);
      for(let i=0;i<16;i++)assert(!gen.next().focus);
    }
  }
});
test('хронология с источником читается в браузере и Python, старые строки допустимы, неизвестные отклоняются',()=>{
  const c=task(),p=profile([sample()],c),gen=start(c,p),basis=R.basis(p,gen.priorities());
  const seq=Array.from({length:4},()=>gen.next());seq[3].fail=3;
  const r=practice(c,seq,26,basis),g=r.trace.groups[3];
  assert.equal(g.layer,'shared');
  const code='import sys,json;sys.path.insert(0,sys.argv[1]);import takt;r=json.load(sys.stdin);takt.validate(r);print(json.dumps(takt.analyze(r,True)["chronology"]))';
  const analyze=()=>spawnSync(process.env.PYTHON||'python3',['-B','-c',code,path.resolve(__dirname,'../tools/')],{input:JSON.stringify(r),encoding:'utf8',timeout:15000});
  const res=analyze();assert.equal(res.status,0,res.stderr);
  const result=JSON.parse(res.stdout);
  assert.deepEqual(result.memoryLayers,{shared:1});assert.equal(result.memoryAtStart.sharedSessions,1);
  assert.equal(result.errors.at(-1).memoryLayer,'shared');
  g.layer='invalid';assert.equal(H.valid(r),false);assert.notEqual(analyze().status,0);
  delete g.layer;delete r.trace.basis;assert(H.valid(r));assert.equal(analyze().status,0);
});
