// История, контексты и выбор новых переходов. Все данные искусственные.
const {test}=require('node:test'),assert=require('node:assert/strict');
const T=require('../src/engine.js'),A=require('../src/adaptive.js'),H=require('../src/chronicle.js');
const B=require('../src/material.js'),S=require('../src/sampling.js'),E=require('../src/evolution.js'),R=require('../src/memory.js');
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let serial=0;
function task(style='mix',subset='home',lang='en'){
  const c=T.recipe(lang,subset,style);if(A.eligible(c))c.adapt=A.blank();
  return c;
}
function practice(date,units,opts={}){
  const c=opts.config||task(),id=(++serial).toString(16).padStart(32,'0');
  const iso=t=>new Date(Date.parse(date)+t).toISOString(),run=new H.Session(c,0,true,id,opts.trace!==false);
  let t=0;
  for(const data of units){
    const g=typeof data==='string'?{word:data}:data;
    A.logStart(c,g.focus);
    for(const [i,key] of [...g.word+' '].entries()){
      const tap=actual=>{
        const edge=run.press(key,actual,actual,t,iso(0),{group:i?null:g});
        run.release(actual,t+32);if(g.focus)A.logPair(c,edge);t+=g.dt||200;
      };
      if(i===g.pause){run.pause(t);t+=800;run.resume(t)}
      if(i===g.fail){tap('j');tap('l')}
      tap(key);
    }
  }
  return run.finish(t,'manual',iso(t));
}
const now='2026-12-29T11:00:00Z',reps=(word,dt,n=10)=>Array.from({length:n},()=>({word,dt}));

test('слова, группы и отдельные пары с разными знаменателями, без пробелов и исправлений',()=>{
  const row=practice(now,['flags',{word:'la;;dfjg',fail:3},'sk',{word:'ask',focus:'sk',why:'контекст'}]);
  assert(H.valid(row));assert(A.valid(row.config,row.stats));
  const sample=B.sample([row]);
  assert.equal(sample.words.first,5);assert.equal(sample.words.ms.length,4);
  assert.equal(sample.groups.first,8);assert.equal(sample.groups.bad,1);
  assert.equal(sample.groups.errors,2);assert.equal(sample.groups.ms.length,5);
  assert.equal(sample.pairs.first,2);assert.equal(sample.pairs.ms.length,1);
  assert.equal(sample.reasons['контекст'],1);
  assert(!sample.words.pairs['s ']);assert(!sample.groups.pairs[' l']);
  assert.equal(B.sample([row],'selected').words.first,3);
  assert.equal(B.sample([row],'all').words.first,8);
  assert.equal(B.sample([{config:row.config,stats:row.stats}]).covered,0);
  assert.equal(B.kind(task('mix','home','ru'),'вода'),'words');
  assert.equal(B.kind(task('mix','home','ru'),'пжрф'),'groups');
  assert.equal(B.kind(task('words'),'as'),'words');
  assert.equal(B.kind(task('mix','top1'),'fur'),T.words('en','top1').includes('fur')?'words':'groups');
  assert.equal(B.kind(task('mix','cpp'),'ask'),null);
  assert.equal(B.kind(task('free'),'ask'),null);
});
test('пауза, длинный интервал и два сеанса не дают ложной пары',()=>{
  const r=practice(now,[{word:'ask',pause:1},{word:'lad',dt:3200}]);
  const v=B.sample([r]).words;
  assert(!v.pairs.as);assert.deepEqual(v.ms,[200]);assert.equal(v.pairs.la.first,1);
  const f=E.frames([r,practice(now,['dad'])],'en','day','words');
  const point=E.timeline(f).at(0);
  assert.equal(point.sessions,2);assert(!point.pairs.dd);assert.equal(point.pairs.la.ms.length,0);
});
test('одну пару сравниваем только после 5 чистых повторов с каждой стороны',()=>{
  const row=practice(now,[...reps('ask',150,8),...reps('kska',450,4)]);
  assert.equal(B.compare(B.sample([row])).matched.length,0);
  const [pair]=B.compare(B.sample([row,practice(now,[{word:'kska',dt:450}])])).matched;
  assert.deepEqual(pair,{label:'sk',word:150,wordN:8,group:450,groupN:5,delta:300});
});
test('граница суток по Москве, пропуски и конец месяца',()=>{
  assert.equal(E.monthBefore('2024-03-31'),'2024-02-29');
  assert.equal(E.monthBefore('2025-03-30'),'2025-02-28');
  assert.equal(E.monthBefore('2026-01-10'),'2025-12-10');
  const a=practice('2026-12-28T20:59:00Z',reps('ask',300)),b=practice('2026-12-28T21:00:00Z',reps('ask',200));
  const c=practice('2026-12-22T21:00:00Z',reps('ask',250));
  const d=practice('2026-12-29T21:00:00Z',reps('ask',500));
  const v=E.changes([a,b,b,c,d],b);
  assert.equal(v.current.sessions,1);assert.equal(v.anchor,'2026-12-29');
  assert.equal(v.comparisons[0].delta.median,-100);
  assert.equal(v.comparisons[0].delta.wpm,20);
  assert.equal(v.comparisons[1].delta.wpm,null);assert.equal(v.comparisons[2].base,null);
  const span=E.changes([a,b,c,d],b,true).comparisons[2];
  assert.equal(span.base.days,2);assert.equal(span.base.sessions,2);
  assert.equal(span.base.median,275);assert.equal(span.from,'2026-12-22');assert.equal(span.to,'2026-12-28');
});
test('разметка техники, таймер, раскладка и подсказки не смешиваются в сравнении',()=>{
  const date='2026-12-28T10:00:00Z',old=practice(date,reps('ask',320)),r=practice(now,reps('ask',260));
  T.setObservation(old,'technique','unknown');
  const wrong=()=>practice(date,reps('ask',520));
  const list=[r,old,{...wrong(),technique:'habit'},{...wrong(),stop:'recovered'},{...wrong(),hintsUsed:false},{...wrong(),limitSec:60},
    practice(date,reps('вода',300),{config:task('mix','home','ru')})];
  assert.equal(E.changes(list,r).comparisons[0].base.sessions,1);
  assert(E.changes(list,r).comparisons[0].unknown);
  assert.equal(E.changes(list,r,false,true).comparisons[0].base,null);
  list.push(wrong());assert(!E.changes(list,r).comparisons[0].unknown);
  assert.equal(E.changes(list,r).comparisons[0].base.sessions,1);
  assert.equal(E.changes(list,r).comparisons[0].base.median,520);
  assert.equal(E.totals([practice(now,['asd'])]).wpm,null);
  assert.equal(E.totals([practice(now,['asd'])]).median,null);
  const free={...r,config:task('free')};
  assert.equal(E.totals([free]).first,null);assert.equal(E.totals([free]).accuracy,null);
});
test('карта объединяет только внутри раскладки, прогон назад исключает будущие данные',()=>{
  const a=practice('2026-12-28T10:00:00Z',reps('ask',205,3),{trace:false}),b=practice(now,reps('ask',405,6));
  const c=practice(now,reps('ask',555,2)),ru=practice(now,['вода'],{config:task('mix','home','ru')});
  const rows=[b,a,{...a,updatedAt:'2026-12-29T14:00:00Z'},ru,c,{...b,sessionId:'draft',stop:'recovered'},
    {...b,sessionId:'free',config:task('free')}];
  const frames=E.frames(rows,'en','day');
  assert.equal(frames.length,2);assert.equal(E.frames(rows,'en').length,3);
  assert.equal(E.frames(rows,'ru').length,1);assert.equal(E.frames(rows,'en','session','words').length,2);
  assert.equal(E.frames(rows,'en','session','groups').length,0);
  const run=E.timeline(frames),alphabet=E.alphabet(frames,'en',false);
  assert.equal(run.at(1).sessions,3);assert.equal(T.quantile(run.at(1).pairs.sk.ms),405);
  assert.equal(run.at(1).pairs.sk.ms.length,11);assert.equal(run.at(0).pairs.sk.ms.length,3);
  assert.equal(E.coverage(run.at(0).pairs,alphabet).covered,0);
  assert.equal(run.at(1).pairs.sk.first,11);assert.equal(E.coverage(run.at(1).pairs,alphabet).covered,2);
  assert.equal(E.coverage(run.at(1).pairs,alphabet).total,100);
  const one=E.timeline(frames,false);assert.equal(one.at(1).pairs.sk.first,8);assert.equal(one.at(1).sessions,2);
  assert.equal(one.at(0).pairs.sk.first,3);
  assert.equal(E.timeline([]).at(0),null);
  assert.equal(E.frames(rows,'en','session','all',{...b,hintsUsed:false}).length,0);
  assert.equal(a.stats.pairs.sk.ms.length,3);
});

function filled(c,except='sk',n=4){
  const stats=T.empty();
  for(const p of S.labels(c).keys()){
    const first=p===except?n:5;
    stats.pairs[p]={...T.edgeStat(),first,ms:Array(first).fill(210)};
    stats.first+=first;
  }
  return {stats};
}
test('редкий переход, ожидающие группы, промах и пятый чистый замер',()=>{
  const c=task(),plan=S.planner(c,[filled(c)],rng(14)),s=T.empty();
  plan.refresh(s,null,false);
  assert.equal(plan.state().covered,99);
  const g=plan.offer([],'',false);
  assert.equal(g.focus,'sk');assert.equal(g.why,'охват');
  assert(g.word.length>2&&g.word.includes('sk'));assert.equal(B.kind(c,g.word),'groups');
  plan.queued(g.word);
  assert.equal(plan.offer([],'',false),null);assert.equal(plan.state().covered,99);
  c.adapt.groups=1;s.pairs.sk={...T.edgeStat(),first:1,bad:1};
  plan.refresh(s,null,false);assert.equal(plan.state().covered,99);
  assert.equal(plan.offer([],'',false).focus,'sk');
  s.pairs.sk.ms.push(230);s.pairs.sk.first++;
  plan.refresh(s,null,false);
  assert.equal(plan.state().covered,100);assert.equal(plan.offer([],'',false),null);
});
test('после заполнения карты редкие за последние три подхода иногда возвращаются',()=>{
  const c=task(),all=filled(c,'sk',8),missing=filled(c,'sk',0);
  const plan=S.planner(c,[all,missing,missing,missing],rng(42)),s=T.empty();
  plan.refresh(s,null,false);
  assert.equal(plan.state().covered,100);assert.equal(plan.state().rare,1);
  for(let i=0;i<3;i++)assert.equal(plan.offer([],'',false),null);
  assert.equal(plan.offer([],'',false).focus,'sk');
  plan.refresh(s,null,true);
  for(let i=0;i<12;i++)assert.equal(plan.offer([],'',false),null);
});
test('смена контекста в обе стороны, единый предел и пауза в подборе после серии ошибок',()=>{
  for(const slower of ['groups','words']){
    const c=task(),fast=slower==='groups';
    const r=practice(now,[...reps('flask',fast?185:465,12),...reps('kska',fast?465:185,12)]);
    const profile=R.profile([r],c,true,0,'new',Date.parse(now));
    const gen=A.trainer(c,[],rng(901),'',profile);gen.refresh(T.empty());
    assert.equal(gen.coverage().harder,slower);
    const picked=[];
    for(let i=1,last=0;i<=144;i++){
      const g=gen.next();A.logStart(c,g.focus);
      if(!g.focus)continue;
      assert(g.word.includes(g.focus.trim()));assert(i-last>=4);
      assert(c.adapt.focused<=Math.floor(i/4));last=i;picked.push(g);
    }
    const probes=picked.filter(x=>x.why==='контекст');
    assert(probes.some(x=>x.focus==='sk'));
    for(const g of probes){
      assert(probes.filter(x=>x.focus===g.focus).length<=2);
      assert.equal(B.kind(c,g.word),slower);
    }
    assert(picked.some(g=>g.why==='охват'));
    gen.refresh(r.stats,r.stats.first);
    for(let i=0;i<40;i++)assert(!gen.next().focus);
  }
});
test('подстроенные примеры сами не включают перенос, свежая обычная печать включает',()=>{
  const c=task(),withSelection=[];
  for(let i=0;i<12;i++)withSelection.push(...reps('flask',205,3),{word:'kska',dt:450,focus:'sk',why:'контекст'});
  const r=practice(now,withSelection),plan=S.planner(c,[r],rng(12));
  plan.refresh(T.empty(),null,false);
  assert.equal(plan.state().harder,null);assert.equal(plan.state().bridges,0);
  const live=practice(now,reps('kska',450,12));
  plan.refresh(live.stats,R.recent(live.trace,live.config).material,false);
  assert.equal(plan.state().harder,'groups');assert(plan.state().bridges>=1);
  const mixed=practice(now,[...reps('flask',205,12),...reps('kska',445,13)]);
  assert.equal(B.sample([mixed],'ordinary',4).words.first,0);
  assert.equal(B.sample([mixed],'ordinary',4).groups.first,52);
  assert.equal(B.sample([mixed],'ordinary',5).words.ms.length,48);
});
test('пары допустимы для своего этапа, слова и код остаются целыми, срез не адаптируется',()=>{
  for(const c of [task('words'),task('mix','cpp'),task('mix','switch'),task('groups','center','ru')]){
    const choices=T.words(c.lang,c.subset),plan=S.planner(c,[],rng(515));
    const s=T.empty();s.first=17;plan.refresh(s,null,false);
    let count=0;
    for(let i=0;i<50;i++){
      const g=plan.offer([],'',false);if(!g)continue;
      assert(A.feasible(c,g.focus));assert(g.word.includes(g.focus));count++;
      if(c.subset==='switch')assert(A.feasible(c,g.word));
      if(c.style==='words'||c.subset==='cpp')assert(choices.includes(g.word));
      plan.queued(g.word);
    }
    assert(count>0);
  }
  const c=task('probe'),gen=A.trainer(c,[],rng(11));
  gen.refresh({...T.empty(),first:88});assert.equal(gen.coverage(),undefined);
  for(let i=0;i<90;i++)assert(!gen.next().focus);
});
test('новые основания сохраняются, JS и Python согласны по группам, ошибкам и интервалам',()=>{
  const {spawnSync}=require('node:child_process'),path=require('node:path');
  const r=practice(now,['flags',{word:'la;;dfjg',fail:3},'sk',{word:'ask',focus:'sk',why:'контекст'},
    'kska','flask',{word:'flag',pause:2},{word:'daah',focus:'aa',why:'охват'}]);
  assert(H.valid(r));assert(A.valid(r.config,r.stats));
  const code='import sys,json;sys.path.insert(0,sys.argv[1]);import takt;r=json.load(sys.stdin);takt.validate(r);print(json.dumps(takt.analyze(r,True)["material"]))';
  const p=spawnSync(process.env.PYTHON||'python3',['-B','-c',code,path.resolve(__dirname,'../tools/')],{input:JSON.stringify(r),encoding:'utf8',timeout:15000});
  assert.equal(p.status,0,p.stderr);
  const parsed=JSON.parse(p.stdout);
  for(const mode of ['ordinary','selected','all']){
    const s=B.sample([r],mode);assert.deepEqual(s.reasons,parsed.reasons);
    for(const type of B.types){
      const item=s[type];if(!item.first){assert(!parsed[mode][type]);continue}
      const v=parsed[mode][type];
      for(const k of ['groups','first','bad','errors'])assert.equal(v[k],item[k]);
      assert.equal(v.n,item.ms.length);assert.equal(v.median,T.quantile(item.ms));
      for(const [label,q] of Object.entries(v.pairs)){
        const a=item.pairs[label];assert.equal(a.first,q.first);assert.equal(a.bad,q.bad);assert.equal(a.ms.length,q.n);
      }
      for(const [length,q] of Object.entries(v.lengths)){
        const a=B.sample([r],mode,+length)[type];
        assert.equal(a.first,q.first);assert.equal(a.bad,q.bad);assert.equal(T.quantile(a.ms),q.median);
      }
    }
  }
});

test('общая карта влияет только на очередность добора, техника и ошибки между профилями не переносятся',()=>{
  const c=task(),r=practice(now,['sk','kk','kk','kk','kk','kk','kk']);
  const old={...r,technique:'habit'};
  const skipped=()=>practice(now,reps('sk',555,6));
  const profile=R.profile([old,old,{...skipped(),stop:'recovered'},{...skipped(),config:task('free')},
    practice('2027-01-01T12:00:00Z',['sk']),practice(now,['вода'],{config:task('mix','home','ru')})],
    c,true,0,'new',Date.parse(now));
  assert.equal(profile.globalCounts.get('sk'),1);assert.equal(profile.globalCounts.get('kk'),5);
  assert.equal(profile.globalCounts.size,2);assert.equal(profile.rows.length,0);
  assert.equal(profile.priorities.size,0);
  const counts=new Map([...S.labels(c).keys()].map(p=>[p,p==='sk'?1:5]));
  const planner=S.planner(c,[filled(c,'sk',1),filled(c,'sk',0)],rng(12),{globalCounts:counts});
  planner.refresh(T.empty(),null,false);
  assert.equal(planner.state().globalCovered,99);
  const local=filled(c,'sk',1);
  local.stats.pairs.kk.ms.length=4;
  const both=S.planner(c,[local],rng(33),{globalCounts:counts});
  both.refresh(T.empty(),null,false);
  assert.equal(both.state().covered,98);
  assert.equal(both.offer([],'',false).focus,'sk');
});

test('последняя незаполненная пара после промаха возвращается с промежутком',()=>{
  const c=task(),plan=S.planner(c,[filled(c)],rng(2)),s=T.empty();
  plan.refresh(s,null,false);const g=plan.offer([],'',false);
  plan.queued(g.word);A.logStart(c,g.focus);
  s.pairs.sk={...T.edgeStat(),first:1,bad:1};plan.refresh(s,null,false);
  const tries=Array.from({length:5},()=>plan.offer([g.word],g.focus,false));
  assert.equal(tries[0],null);
  const next=tries.find(Boolean);assert(next);assert.equal(next.focus,g.focus);
  assert.notEqual(next.word,g.word);
});
