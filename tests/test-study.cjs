'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const T=require('../src/engine.js'),H=require('../src/chronicle.js'),A=require('../src/adaptive.js'),R=require('../src/memory.js');
const P=require('../src/purpose.js'),K=require('../src/kinetics.js'),W=require('../src/watch.js'),F=require('../src/fluency.js');
const J=require('../src/coach.js'),L=require('../src/learning.js'),S=require('../src/study.js');
const {run,config,rep,baseline,demo,choose,stamp}=require('./study-sample.js');
const copy=x=>JSON.parse(JSON.stringify(x));
const close=(a,b)=>assert(Math.abs(a-b)<.001,String(a)+' ≠ '+b);
const go=groups=>run({groups});
const positions=groups=>K.inspect(go(groups));
const nextTest=()=>rep(12,i=>[{word:'flash',miss:i<4?{2:'s'}:{}},{word:'flags',miss:i===4?{2:'s'}:{}}]).flat();
const basePair=()=>({train:'sh',control:'fl',words:['dash'],seen:[3],dose:1,method:'familiar',
  before:[{n:20,timed:18,bad:2,ms:310},{n:20,timed:19,bad:1,ms:280}]});
const fixedTrial=(options={})=>{
  const trial=options.trial||basePair();
  const target={focus:trial.train,layer:'stage',why:'проверка',strategy:'trial',word:trial.words[0]};
  return run({day:3,trial,groups:['glad','hall','ask',target,...rep(70,()=>['flash','dash','flags']).flat()],...options});
};
test('каждая неверная попытка получает пересекающиеся признаки, знаменатель не растёт от повтора',()=>{
  const r=go([{word:'flash',miss:{2:'sl'}},'flags']);
  const d=F.data([r]),miss=S.events(d),v=d.items[2];
  assert.deepEqual(v.labels,['ahead','neighbor','mirror']);
  assert(miss[1].labels.includes('echo'));assert.deepEqual(miss.map(x=>x.attempt),[1,2]);
  assert.equal(v.fix,290);assert.equal(miss[1].i,v.p.i+1);
  assert.equal(K.describe(d.items).bad,1);assert.equal(K.describe(d.items).errors,2);
  assert.deepEqual(K.fields(v,2).signs,[]);assert.equal(d.items.length,r.stats.first);
  const z=positions([{word:'flash',miss:{2:'s'},stopAt:2}]).at(-1);
  assert.equal(z.next,'s');assert.deepEqual(z.labels,v.labels);assert.equal(z.fix,null);
});
test('первая замена A на S до S сравнивается с той же заменой на A в других продолжениях',()=>{
  const d=F.data([go(nextTest().concat(rep(8,{word:'la;',miss:{1:'s'}})))]);
  const c=K.contrasts(d.items).find(v=>v.want==='a'&&v.key==='s'&&v.type==='words');
  assert.deepEqual([c.hits,c.n,c.other,c.control,c.ready],[4,12,1,12,true]);close(c.delta,.25);
  assert(J.signals(config(),d,'stage').out.some(v=>v.strategy==='ahead'&&v.label==='as'));
  assert.deepEqual(J.matched(config(),'as',d.visits),['flash','flags']);
  const b=positions([{word:'ask',miss:{0:'s',1:'a'}}]);
  assert(b[0].labels.includes('order'));assert(b[1].labels.includes('order'));
  assert(b[1].labels.includes('echo'));
  assert(!positions([{word:'ask',miss:{1:'a'},pauseAt:1}])[1].labels.includes('echo'));
});
test('удержание, вход, отрицательный зазор, потерянный keyup и разрыв считаются раздельно',()=>{
  const a=positions([{word:'asd',holds:{0:245},missing:1},'hall',{word:'ask',pause:10000}]);
  assert.equal(a[0].hold,245);assert.equal(a[1].priorHold,245);assert.equal(a[1].gap,-35);assert(a[1].overlap);
  assert.equal(a[2].gap,null);assert.equal(a[2].overlap,null);
  assert.equal(a[4].after,' ');assert.equal(a[4].gap,155);assert(a[4].start);
  assert.equal(a[9].dt,null);assert.equal(a[9].priorHold,null);assert.equal(a[9].move,null);
  assert.equal(K.describe(a.slice(0,3)).gapN,1);
  const h=F.entries(K.inspect(baseline())).find(x=>x.key==='h'&&x.type==='words');
  assert.equal(h.here.before,55);assert.equal(h.here.gap,585);assert.equal(h.gap,430);
});
test('указательный возвращается с U на H через S, а промах, виртуальная клавиша и долгая остановка обрывают путь',()=>{
  const r=run({subset:'top1',groups:['rush','uh',{word:'ush',miss:{2:'u'}},{word:'ush',miss:{1:'a'}},
    {word:'ush',virtual:true},{word:'uh',lag:{1:3101}}]});
  const seq=K.inspect(r),m=seq[3].move;
  assert.deepEqual([m.id,m.from,m.to,m.skip,m.back,m.route,m.span],[4,'u','h',1,true,'ush',420]);
  const x=K.paths(seq).find(v=>v.label==='uh');
  assert.deepEqual([x.n,x.bad,x.direct.n,x.spaced.n,x.spaced.bad],[3,1,1,2,1]);
  assert(seq[10].labels.includes('row'));assert(seq[10].labels.includes('back'));
  assert.equal(seq.at(-2).move,null);assert.equal(seq.at(-2).pace,null);
  assert.equal(K.place('о','ru').id,4);assert.equal(K.place('K','en').id,5);
});
test('темп перед промахом не знает текущего интервала и будущей коррекции',()=>{
  const ex=(lag,fix)=>positions(['flash','flags',{word:'glass',lag:{1:lag},miss:{1:'k'},fix}]);
  const fast=ex(0,60),slow=ex(800,1300);
  assert.equal(fast[10].pace,null);close(fast[11].pace,120000/2100);
  close(fast[13].pace,slow[13].pace);assert(fast[14].pace>slow[14].pace);
  const sample=rep(50,i=>({want:'h',pace:22,bad:i<2}));
  const bucket=K.bands(sample);
  assert.deepEqual(bucket.reference,{from:20,to:25,n:50});
  assert(bucket.list[0].low<96&&bucket.list[0].high>96);
  assert.equal(K.bands(sample.slice(0,10)).reference,null);
  assert.equal(K.bands([{want:'h',pace:700,bad:false}]).list[0].to,null);
  assert.equal(S.tempo(fast,'side:right').count,fast.filter(v=>v.place.hand==='right'&&v.pace!=null).length);
});
test('знакомство со словом определяется до показа, без будущих дней, дублей и незаконченных слов',()=>{
  const a=run({day:1,groups:['flash','flags',{word:'flask',miss:{2:'g'},stopAt:2}]}),
    b=run({day:3,groups:['flask','flags','flags','flash']}),c=run({day:4,groups:['flash']});
  const original=JSON.stringify([a,b,c]);
  const d=F.data([b],[c,a,b,a,b]),earlier=F.data([a],[a,b,c]);
  assert.deepEqual(d.words.map(v=>v.seen),[0,1,2,1]);assert.equal(d.words.at(-1).gapDays,2);
  assert.equal(earlier.words[2].complete,false);assert.equal(earlier.visits.has('flask'),false);
  assert.equal(d.visits.get('flash').count,2);assert.equal(F.lexicon(d.words).find(v=>v.token==='flags').first,null);
  const u=S.slices(d,'fla').prefix[0];assert.equal(u.fresh.n,1);assert.equal(u.known.n,3);
  assert.equal(JSON.stringify([a,b,c]),original);
});
test('слово, случайная группа и полная строка кода имеют разную историю',()=>{
  const d=F.data([go(['flash','flags','fladk','fladk'])]);
  const map=new Map(S.slices(d,'fla').prefix.map(x=>[x.type,x]));
  assert.equal(map.get('words').fresh.n,2);assert.equal(map.get('groups').known.n,1);
  const text='const auto x = 42;';
  const r=run({subset:'cpp',groups:[text,text]});
  const c=F.data([r]);assert.equal(c.visits.get('const').count,2);assert.equal(c.visits.get(text).count,2);
  assert.equal(c.words.filter(v=>v.token==='42').length,2);assert(!c.words.some(v=>v.token.includes(' ')));
});
test('оценка навыка отделяет новые окружения, подсказки и сохранение после паузы',()=>{
  const stage=(day,hints=false,dt=210)=>run({day,hints,groups:rep(4,()=>['flash','flak','flask','flags','afld'].map(word=>({word,dt}))).flat()});
  const grade=rows=>F.grades(F.data(rows),2,'fl')[0];
  assert.equal(grade([go(['flash'])]).state,0);
  assert.equal(grade([go(rep(12,'flash'))]).state,3);
  assert.equal(grade([stage(1)]).state,4);assert.equal(grade([stage(1),stage(5)]).state,5);
  assert.equal(grade([stage(1,true),stage(5,true)]).state,4);
  assert.notEqual(grade([stage(1),stage(5,false,280)]).state,5);
  assert.equal(grade([stage(1),stage(2)]).breakDays,1);
  assert.equal(F.grades(F.data([go(nextTest())]),1,'a')[0].state,1);
  assert.equal(F.collect(F.data([go(['flash'])]),6).size,0);
  assert.equal(F.collect(F.data([go([{word:'flash',pauseAt:2}])]),3,'fla').size,0);
});
test('расход времени однозначно распределён и не включает паузы или выдуманное исправление',()=>{
  const r=go([...rep(16,'flash'),{word:'ask',miss:{1:'d'},lag:{1:100,2:80},fix:340},
    {word:'flag',lag:{0:4000}},{word:'hall',pause:7000},{word:'ask',miss:{2:'l'},stopAt:2}]);
  const ledger=K.ledger([K.inspect(r)],'plain',true);
  const {total:t}=ledger;
  assert.deepEqual([t.approach,t.repair,t.after,t.delay,t.stall],[100,340,80,0,4000]);
  assert.equal(ledger.unfinished,1);assert.equal(ledger.interruptions,1);
  close(t.total,ledger.events.reduce((n,v)=>n+v.ms,0));close(S.cost(t,false),520);
  assert.equal(new Set(ledger.events.filter(v=>v.kind!=='repair').map(v=>v.pos)).size,3);
  assert.equal(K.ledger([positions(['flash'])]).missing,5);
});
function signalRow(protocol=true,late=false){
  const groups=rep(180,i=>({word:i%2?'flash':'flags',dt:i>=80&&i<89?125:210,
    hold:i>=80&&i<89?175:55,miss:i===88&&!late?{0:'k',1:'k',2:'s'}:{},pause:i===102?5000:0}));
  return run({groups,protocol});
}
test('прогноз до серии не использует её саму или отпускания из будущего, на каждой паузе новый прогрев',()=>{
  const r=signalRow(),seq=K.inspect(r),plan=r.trace.study.forecasts;
  const changed=signalRow(true,true);
  const until=a=>a.filter(x=>x[1]<=105000);
  assert.deepEqual(until(plan),until(changed.trace.study.forecasts));
  assert.deepEqual(W.replay(r,seq),plan);assert(plan.some(x=>x[0]===1));
  assert(plan.filter(x=>x[0]===1).every(x=>x[1]>=r.trace.pauses[0].t+70000));
  for(const [j,seconds] of W.windows.entries()){
    const at=105000;
    const exposed=seq.filter(v=>v.t<at);
    assert.equal(W.point(exposed,at,seconds,0),W.point(seq,at,seconds,0));
    assert.equal(plan.find(x=>x[1]===at)[j+2],W.point(exposed,at,seconds,0));
  }
  const s=W.audit([r]);assert.equal(s.episodes.length,1);
  assert.equal(s.combined.hit,1);assert(s.combined.falseAlarm>0);assert(s.combined.censored>0);
  const a=s.combined;assert.equal(a.n,a.hit+a.falseAlarm+a.miss+a.quiet);
  assert.equal(a.yes,a.hit+a.falseAlarm);assert.equal(a.replay,0);assert.equal(a.live,a.n);
});
test('пересчёт прежних подходов никогда не выдаётся за сохранённый прогноз',()=>{
  const r=signalRow(false),a=W.audit([r],undefined,'replay');
  assert.equal(a.combined.hit,1);assert.equal(a.combined.live,0);assert.equal(a.combined.replay,a.combined.n);
  assert.equal(W.audit([r],undefined,'live').combined.n,0);
  assert.equal(W.audit([signalRow()],undefined,'replay').combined.n,0);
  assert.equal(W.audit([go(['flash'])]).combined.n,0);
  const tr=go(['ash']);tr.trace.study.forecasts=[];assert.equal(W.audit([tr]).combined.replay,0);
  assert.deepEqual(W.alerts(-1),[]);assert.equal(W.pop(127),7);
});
test('назначение выбирается до старта, жребий меняет стороны, пропущенные дни не считаются ошибкой',()=>{
  const c=config(),a=baseline(),d=F.data([a]);
  const decide=reverse=>{const seq=[0,reverse,.2,.82];return L.assign(c,d,d.visits,null,()=>seq.shift()??.25)};
  const plan=decide(.2),flip=decide(.8);
  assert(plan);assert.equal(plan.train,flip.control);assert.equal(plan.control,flip.train);
  assert(plan.words.every(w=>w.includes(plan.train)&&!w.includes(plan.control)));
  assert(plan.seen.every(n=>n>=1));
  assert.equal(L.assign(config({style:'groups'}),d,d.visits,null,choose(3)),null);
  assert.equal(L.assign(c,F.data([go(['ash'])]),new Map(),null,choose(3)),null);
  const r=fixedTrial(),one=L.evaluate([r])[0];
  assert.equal(one.finished,1);assert(one.ok);assert(one.follow.next.delta);
  assert.equal(one.follow.next.pair[0].n,1);assert(one.follow.later.pair.every(v=>v.n>0));
  assert.equal(one.follow.tomorrow.delta,null);assert.equal(one.follow.week.delta,null);
  assert.equal(L.policy([one]).familiar.weight,1);assert.equal(one.follow.novel.pair[0].n,1);
});
test('отложенные измерения различают смену дня, недели, этапа и посторонние вставки',()=>{
  const r=fixedTrial(),groups=rep(10,'flash');
  const next=run({day:4,groups}),week=run({day:10,groups}),other=run({day:4,hour:12,groups,subset:'top1'});
  const [v]=L.evaluate([other,next,week,r,next],[r]);
  assert.equal(v.follow.tomorrow.pair[0].n,10);assert.equal(v.follow.week.pair[1].n,10);
  close(v.follow.tomorrow.delta.accuracy,5);
  close(v.follow.tomorrow.delta.pace,100*(210/280-210/310));
  const target={word:'dash',focus:'sh',layer:'stage',why:'проверка'};
  const rec=run({day:4,hour:9,groups:['ask','glad','hall',target,...groups]});
  const [early]=L.evaluate([r,rec,next,week]);assert(early.follow.tomorrow.mixed);
  assert.equal(early.follow.tomorrow.delta,null);assert.equal(early.follow.week.delta,null);
  const late=run({day:4,hour:11,groups:[...groups,target]});
  const [ok]=L.evaluate([r,next,late,week]);assert(ok.follow.tomorrow.delta);assert.equal(ok.follow.week.delta,null);
  const [absent]=L.evaluate([r,run({day:5,groups}),other]);assert.equal(absent.follow.tomorrow.delta,null);
  const [weak]=L.evaluate([r,run({day:4,groups:rep(20,'flshd')})]);assert.equal(weak.follow.tomorrow.delta,null);
});
test('изменение подсказок, остановка, другая постановка и повторный показ помечаются отдельно',()=>{
  const a=fixedTrial({groups:['ask','hall']});
  const [short]=L.evaluate([a]);assert(!short.ok);assert.equal(short.finished,0);assert.equal(short.side.after.n,0);
  const b=fixedTrial();b.hintsUsed=true;
  assert.equal(L.evaluate([b])[0].status,'Условия изменены');
  const c=fixedTrial();T.setObservation(c,'technique','habit');assert(!L.evaluate([c])[0].ok);
  const p=basePair();
  const target={word:'dash',focus:p.train,layer:'stage',why:'проверка',strategy:'trial'};
  const q=fixedTrial({groups:['glad','ask','hall',{...target,miss:{3:'l'},stopAt:3}]});
  const [partial]=L.evaluate([q]);assert.equal(partial.delivered,1);assert.equal(partial.finished,0);assert(!partial.ok);
  const r=fixedTrial({groups:['glad','ask','hall',target,'ask','hall','ask',{word:'flags',focus:'fl',layer:'stage',why:'замена'}]});
  assert.equal(L.evaluate([r])[0].status,'Дополнительный подбор');
});
test('один протокол даёт один голос, недостаток встреч и разнонаправленные итоги оставляют вес нейтральным',()=>{
  const vote=(i,sign=1,dose=1)=>{
    const pair=[{n:6,timed:5},{n:8,timed:7}];
    return {id:String(i),ok:true,method:'familiar',dose,day:'d'+(i%3),follow:{
      week:{pair,delta:{accuracy:sign*3,pace:sign*7}},tomorrow:{pair,delta:{accuracy:-sign*12,pace:-sign*22}}}};
  };
  const a=rep(8,i=>vote(i)),b=rep(8,i=>vote(i+10,-1,2));
  assert.equal(L.policy(a).familiar.weight,1.12);assert.equal(L.policy(a).varied.weight,1);
  assert.equal(L.policy(b).familiar.weight,.88);assert.equal(L.policy(a.concat(b)).familiar.weight,1);
  assert.equal(L.policy(a.concat(b)).familiar.limit,1);
  assert.equal(L.policy(a.slice(0,7)).familiar.weight,1);
  assert.equal(L.policy(rep(8,a[0])).familiar.n,1);
  assert.equal(L.policy(a.map(v=>({...v,day:'x'}))).familiar.weight,1);
  assert.equal(L.policy(a.map(v=>({...v,ok:false}))).familiar.n,0);
  assert.equal(L.policy(a.map(v=>({...v,follow:{...v.follow,week:{pair:[{n:1}],delta:null}}}))).familiar.weight,.88);
});
test('профили меняют приоритет в пределах заданной раскладки, нулевая смесь не проходит',()=>{
  const c=config(),z=[0,0,0,0,0,0];
  assert(!P.valid(z));assert(!P.valid([1]));assert(P.valid(P.defaults));
  assert.equal(P.cleanGoal('__proto__'),'auto');
  assert.equal(P.profile(c,'flat').weight('as'),1);assert.equal(P.profile(c).domain,'en');
  assert.equal(P.profile(config({lang:'ru'})).domain,'ru');assert.equal(P.profile(config({subset:'qml'})).domain,'qml');
  assert(P.profile(c,'cpp').score('::')>P.profile(c,'en').score('::'));
  close(P.profile(c,'custom',[0,0,0,0,1,0]).score('->'),P.profile(c,'cpp').score('->'));
  for(const name of Object.keys(P.names))for(const label of ['0','f','::','const','SELECT','ш']) {
    const weight=P.profile(c,name).weight(label);assert(weight>=.86&&weight<=1.141);
  }
});
test('выбор контекста переносится на R и U со сниженным весом, без изоляции и без подмены ручного задания',()=>{
  const old=run({day:1,groups:nextTest()});
  const enabled=(subset,opts={})=>{
    const c=config({subset}),p=R.profile([old],c,false,0,'new',stamp(3));
    return J.make(c,p,{experiments:false},new H.Session(c,0,false,'a'.repeat(32)).data,'',choose(7));
  };
  const home=enabled('home'),top=enabled('top1');const x=home.checks().find(v=>v.label==='as');
  const y=top.checks().find(v=>v.label==='as');assert.equal(x.layer,'stage');assert.equal(y.layer,'shared');
  close(y.score,x.score*.6);
  assert.equal(home.offer(8,[]).word,'flash');assert.equal(home.offer(12,[]).word,'flags');
  const done=run({gen:true,history:[old],experiments:false,count:48,seed:9});
  assert(!done.trace.study.trial);assert(done.trace.groups.some(g=>g.strategy==='ahead'));
  assert(done.trace.groups.some(g=>g.strategy==='contrast'));
  const pin=run({gen:true,history:[baseline()],pin:'as',count:50});
  assert.equal(pin.trace.groups.find(v=>v.focus).layer,'manual');assert(!pin.trace.study.trial);
});
test('проверка без включённой подстройки, без хронологии и в срезе не приписывает эксперименты',()=>{
  for(const opt of [{enabled:false},{style:'probe'},{style:'pairs'},{record:false},{experiments:false}]){
    const r=run({gen:true,count:20,history:[baseline()],...opt});
    assert(!r.trace?.study?.trial);
    if(!A.activeIn(r.config))assert(!r.trace.groups.some(v=>v.focus));
  }
  const a=run({style:'free',groups:['ask']});
  assert(!a.trace.study);assert.deepEqual(F.data([a]).items,[]);assert.equal(S.reports([a],[a]).length,0);
  const b=go(['ask']);b.stop='recovered';assert(!K.valid(b));
});
test('при повторяющемся ухудшении остальных движений нельзя увеличить вес метода',()=>{
  const good={pair:[{n:9,timed:9},{n:11,timed:11}],delta:{accuracy:6,pace:8}};
  const records=rep(8,i=>({id:i,ok:true,day:i%4,method:'varied',dose:1,
    follow:{week:good,tomorrow:good},side:{controls:{week:{change:{accuracy:i%2?-4:0,pace:1}}}}}));
  const v=L.policy(records).varied;
  assert(v.hold);assert.equal(v.observed,8);assert.equal(v.spill,4);assert.equal(v.weight,1);
  records[1].side.controls.week.change.accuracy=0;assert.equal(L.policy(records).varied.weight,1.12);
  const sample=demo(),[report]=L.evaluate(sample);
  assert(report.side.background);assert(report.side.controls.tomorrow.change);
});
test('контроль и показ отделены от других специальных вставок сегодня и завтра, обычная лента остаётся свободной',()=>{
  const [base,r]=demo(),t=r.trace.study.trial;
  const arms=[t.train,t.control];
  const future=run({day:4,gen:true,history:[base,r],count:160,noise:true});
  assert(!future.trace.study.trial);
  for(const record of [r,future]){
    const focused=record.trace.groups.filter(g=>g.focus&&g.strategy!=='trial');
    assert(focused.length);
    assert(focused.every(g=>arms.every(key=>!g.text.includes(key))));
    assert(record.trace.groups.some(g=>!g.focus&&arms.some(key=>g.text.includes(key))));
    assert(record.config.adapt.focused*4<=record.trace.groups.length);
  }
});
test('фильтр обычного материала исключает целиком специальные вставки, экспорт сохраняет каждую попытку',()=>{
  const a=go(['ask','glad','hall',{word:'flash',focus:'as',why:'контекст',layer:'stage',strategy:'ahead',miss:{2:'sl'}}]);
  const d=F.data([a],[a],'all'),p=S.subset(d,'plain'),q=S.subset(d,'selected');
  assert.equal(d.items.length,p.items.length+q.items.length);assert.equal(S.events(p).length,0);assert.equal(S.events(q).length,2);
  const report=S.findings(d,[a],true);assert.equal(report.positions.length,a.stats.first);
  assert.equal(report.mistakes.counts.ahead,1);assert.equal(report.mistakes.counts.echo,1);
  assert.equal(report.positions.find(v=>v.attempts.length).strategy,'ahead');
  assert(!JSON.stringify(report).includes('NaN'));
  assert.equal(F.grades(q,2,'as')[0].checks,false);
  assert.equal(S.reports([a,a],[a],true).length,1);
});
test('микс, срезы, JS и анализатор на Python одинаково принимают новую телеметрию и отвергают неверную',()=>{
  const r=fixedTrial();assert(H.valid(r));const f=r.trace.study.forecasts;assert(f.length>0);
  const changes=[
    x=>x.trace.study.mix.fill(0),x=>x.trace.study.goal='other',
    x=>x.trace.study.experiments=false,x=>x.trace.study.trial.control='sh',x=>x.trace.study.trial.words[0]='flash',
    x=>x.trace.study.trial.before[0].timed=25,x=>x.trace.study.forecasts[0][2]=128,
    x=>x.trace.study.forecasts[0][5]=2,x=>x.trace.study.forecasts[0][1]+=100,
    x=>x.trace.study.forecasts.push(f[0]),x=>x.trace.study.forecasts[0][0]=2,x=>x.trace.study.weights=[1.25,1],
    x=>x.trace.groups[3].strategy='foreign',x=>x.trace.groups[0].strategy='reach',x=>delete x.trace.study.trial,
    x=>x.trace.study.trial.background={bad:1,n:1,timed:0,ms:250},
    x=>x.trace.study.trial.protectDays=2,x=>x.trace.study.trial.protectDays=true,
    x=>x.trace.study.trial.seen=[-1],x=>x.trace.study.trial.dose=3,x=>delete x.trace.study
  ];
  const malformed=changes.map(change=>{const x=copy(r);change(x);assert(!H.valid(x));return x});
  const good=[r,fixedTrial({trial:{...basePair(),protectDays:7}}),signalRow(),baseline(),...demo(),run({gen:true,style:'probe'}),run({gen:true,record:false})];
  const script="import sys,json;sys.path.insert(0,sys.argv[1]);import takt\n"+
    "for row in json.load(sys.stdin):\n try:takt.validate(row);print(1)\n except takt.FAILURES:print(0)";
  const py=spawnSync('python3',['-B','-c',script,path.join(__dirname,'../tools/')],{
    input:JSON.stringify(good.concat(malformed)),encoding:'utf8'});
  assert.equal(py.status,0,py.stderr);
  assert.deepEqual(py.stdout.trim().split('\n').map(Number),[...good.map(()=>1),...malformed.map(()=>0)]);
});
test('CLI использует те же расчёты, не исполняет код из папки измерений и не выдаёт свободный набор',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tact-report-'));
  try{
    const rows=[go(nextTest()),run({day:5,style:'free',groups:['ash']})];
    fs.writeFileSync(path.join(dir,'sessions.json'),JSON.stringify({format:'takt-pack-v1',sessions:rows}));
    fs.writeFileSync(path.join(dir,'study.cjs'),'throw Error("wrong source")');
    const script='import json,sys;sys.path.insert(0,sys.argv[1]);import takt;from types import SimpleNamespace;from pathlib import Path;'+
      'records,issues=takt.collect(Path(sys.argv[2]));assert not issues;'+
      'sys.exit(takt.study_reports(records,[r for r,_ in records],SimpleNamespace(flow="plain",series=True,details=True)))';
    const py=spawnSync('python3',['-B','-c',script,path.join(__dirname,'../tools/'),dir],{encoding:'utf8',maxBuffer:8*1024*1024});
    assert.equal(py.status,0,py.stderr);
    const doc=JSON.parse(py.stdout);assert.equal(doc.ids.length,1);
    assert.deepEqual(doc,copy(S.reports(rows,rows,true,true)[0]));
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('все доступные этапы EN и RU работают в двух поколениях подстройки',()=>{
  let count=0;
  for(const lang of ['en','ru'])for(const subset of Object.keys(T.course.stages)){
    if(lang==='ru'&&T.course.isCode(subset))continue;
    const plan={lang,subset,count:24,gen:true,noise:true};
    const a=run({...plan,day:1}),b=run({...plan,day:2,history:[a]});
    assert(H.valid(b));assert.equal(b.config.lang,lang);
    for(const g of b.trace.groups){
      if(T.course.material(subset))assert(T.course.samples(lang,subset).includes(g.text));
      else assert([...g.text].every(ch=>T.chars(lang,subset).includes(ch)));
    }
    count++;
  }
  assert.equal(count,2*Object.keys(T.course.stages).length-Object.keys(T.course.stages).filter(T.course.isCode).length);
});
test('контраст одинаковой длины не раздувает контроль при нескольких словах с тем же началом',()=>{
  const groups=nextTest().concat(['flask','flasks','flash','flags']);
  const d=F.data([go(groups)]),info=S.alternatives(d.items).find(v=>v.want==='a'&&v.key==='s');
  assert.deepEqual(info.with,['flash','flask']);assert.deepEqual(info.without,['flags']);
  assert.deepEqual([info.n,info.control,info.hits,info.other,info.offset],[14,13,4,1,2]);
  const errors=S.events(d);assert.equal(errors[0].previousHold,55);assert.equal(errors[0].gap,155);
});
test('другие условия видны отдельно от зачёта этапа, будущее и привычная техника не подмешиваются',()=>{
  const groups=['flash','flags','flak'],current=run({day:5,groups}),future=run({day:6,groups,subset:'top1'});
  const old=run({day:2,groups,subset:'top1'}),hints=run({day:3,groups,hints:true});
  const habit=run({day:4,groups,hints:true});T.setObservation(habit,'technique','habit');
  const source=[old,current,habit,hints,old,future],d=F.data([current],source);
  const rows=S.related(d,source,'fl');
  assert.equal(rows.length,2);assert.deepEqual(rows.map(v=>v.n),[3,3]);
  assert.equal(F.grades(d,2,'fl')[0].n,3);
});
test('решения о выборе сохраняют веса и признаки в момент назначения',()=>{
  const [base,r]=demo(),plan=r.trace.groups.filter(g=>g.decision);
  assert(plan.length);assert(plan.every(x=>x.decision.timing<=120&&x.decision.profile<=114));
  assert(plan.some(x=>x.decision.features.length));assert.equal(r.trace.study.mix.length,6);
  const bad=copy(r);bad.trace.groups.find(g=>g.decision).decision.features=['script'];
  assert(!H.valid(bad));
  const d=F.data([r],[r,base]);const history=S.findings(d,[base,r]);
  assert.deepEqual(history.selection.filter(v=>v.decision).map(v=>v.decision),plan.map(v=>v.decision));
});
test('последнее неполное окно не наказывает сигнал, если к концу ещё может начаться серия',()=>{
  const s=go([...rep(71,{word:'flag',dt:210}),{word:'ask',miss:{0:'d'}}]);
  const tick=s.trace.study.forecasts.at(-1);
  assert(tick);assert.equal(tick[1],75000);assert(s.activeMs>=75000);
  assert.equal(W.audit([s]).combined.censored,2);assert.equal(W.audit([s]).combined.n,0);
});
test('пропускание долгой паузы и черновик не меняют ранние измерения с новыми настройками',()=>{
  const r=run({groups:[...rep(70,'flash'),{word:'ash',pause:8000},...rep(72,'flash')]});
  const a=W.audit([r]);assert(a.combined.n>0);
  assert(r.trace.study.forecasts.every(([seg,t])=>seg===0||t>=r.trace.pauses[0].t+70000));
  const blank=run({record:false,gen:true,count:16});assert.equal(blank.trace,undefined);
  assert.equal(F.data([blank,r]).traced,1);
  assert.equal(F.data([blank,r]).total,2);
});

test('короткий подбор и подбор другой постановкой учитываются при проверке эффекта, без переноса ошибок',()=>{
  const c=config(),r=fixedTrial(),next=run({day:4,groups:rep(10,'flash')});
  const target={word:'dash',focus:'sh',layer:'stage',why:'проверка'};
  const short=run({day:4,hour:8,groups:['ask','hall','glad',target]});
  const habit=run({day:4,hour:9,groups:['ask','hall','glad',target,...rep(8,{word:'flask',miss:{1:'k'}})]});
  T.setObservation(habit,'technique','habit');
  assert(short.activeMs<5000&&habit.activeMs>5000);
  for(const intervening of [[],[short],[habit]]){
    const all=[r,...intervening,next],p=R.profile(all,c,false,0,'new',stamp(5));
    assert.deepEqual(p.rows,[r,next]);
    const expected=L.policy(L.evaluate(all,p.rows)),got=J.model(c,p);
    assert.equal(got.policy.familiar.n,intervening.length?0:1);
    assert.deepEqual(got.policy,expected);
    assert(!got.visits.has('flask'));
  }
});
test('знакомство со словом в коротком подходе запоминается без переноса его скорости на этап',()=>{
  const c=config(),r=run({day:2,groups:['flask']}),p=R.profile([r],c,false,0,'new',stamp(3));
  assert.equal(p.rows.length,0);assert.equal(p.priorities.size,0);
  const model=J.model(c,p);
  assert.equal(model.visits.get('flask').count,1);
  assert.equal(model.local.items.length,0);
});

test('недельная проверка оставляет обычные встречи, допускает другие пары и завершается в срок',()=>{
  const c=config(),base=baseline(),trial={...basePair(),protectDays:7};
  const original=fixedTrial({trial}),history=[base,original];
  const inspect=day=>J.model(c,R.profile(history,c,false,0,'new',stamp(day))).pending;
  const clean=g=>![trial.train,trial.control].some(k=>g.text.includes(k));
  for(const day of [4,5,7,10]){
    assert.equal(inspect(day).filter(v=>v.protectDays===7).length,1);
    const current=run({day,gen:true,history,count:96,seed:day*77,noise:true});
    assert(current.trace.groups.filter(g=>g.focus).every(clean));
    assert(current.trace.groups.some(g=>!g.focus&&!clean(g)));
    assert(!current.trace.study.trial?.protectDays);
    history.push(current);
  }
  assert(history.slice(3).some(r=>r.trace.study.trial));
  const [report]=L.evaluate(history,[original]);
  assert.equal(report.protectDays,7);assert.equal(report.extraAt,null);
  assert(report.follow.tomorrow.delta);assert(report.follow.week.delta);
  assert(!inspect(11).some(v=>v.id===original.sessionId));
  const manual=run({day:6,gen:true,history:history.slice(0,4),pin:'fl',count:40});
  assert(manual.trace.groups.some(g=>g.layer==='manual'&&!clean(g)));
  history.push(manual);
  assert(!inspect(9).some(v=>v.id===original.sessionId));
  const [stopped]=L.evaluate(history,[original]);
  assert.equal(stopped.extraAt,manual.startedAt);
  assert(stopped.follow.tomorrow.delta);assert.equal(stopped.follow.week.delta,null);
});
test('план на неделю назначается только для подходящих пар, без одновременной второй недельной проверки',()=>{
  const c=config(),r=baseline(),d=F.data([r]);
  const plans=rep(48,i=>L.assign(c,d,d.visits,null,choose(i*233)));
  assert(plans.some(x=>x.protectDays===7));
  for(const x of plans.filter(x=>x.protectDays)){
    assert.equal(x.train.length,2);assert.equal(x.control.length,2);
    assert(x.before.every(v=>v.bad/v.n<=.15));
    const words=T.words(c.lang,c.subset);
    assert(words.filter(w=>!w.includes(x.train)&&!w.includes(x.control)).length>=words.length*.6);
    const other=L.assign(c,d,d.visits,null,choose(11),new Set([x.train,x.control]));
    if(other){
      assert(!other.protectDays);
      assert(other.words.every(w=>!w.includes(x.train)&&!w.includes(x.control)));
    }
  }
});
