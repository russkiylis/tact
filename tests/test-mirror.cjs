const {test}=require('node:test'),assert=require('node:assert/strict');
const T=require('../src/engine.js'),H=require('../src/chronicle.js'),X=require('../src/mirror.js');
const A=require('../src/adaptive.js'),R=require('../src/memory.js');
const {sample,stamp}=require('./mirror-sample.js');
const mk=(c={})=>Object.assign(T.recipe('en','home','mix'),{adapt:A.blank()},c);
const memory=(rows,day=26)=>R.profile(rows,mk(),true,0,'new',stamp(day));
const item=(r,word='sk',mode='plain')=>X.measure([r],mode).pairs.get(word);
test('Обе раскладки и все четыре ряда. Зеркало предыдущей клавиши, а не нужной',()=>{
  for(const lang of ['en','ru'])for(let row=0;row<4;row++){
    const base=T.course.rows[lang][row],shift=T.course.raised[lang][row];
    for(let i=row===0?1:0;i<(row===0?11:10);i++){
      const a=X.locate(lang,base[i]);
      assert.equal(X.locate(lang,shift[i]),a);
      assert.equal(X.locate(lang,a.mirror).mirror,a.key);
    }
  }
  for(const [lang,a,b] of [['en','s','l'],['en','l','s'],['en','f','j'],['en','g','h'],['en','W','o'],['ru','ы','д'],['ru','В','л'],['ru','Я','.'],['en','1','0']]){
    assert.equal(X.locate(lang,a).mirror,b);
  }
  const r=sample({seq:[{word:'sk',miss:'ll'},{word:'sk',miss:'dl'},{word:'sk',miss:'K'},{word:'sk'},{word:'sl'},{word:'ss',miss:'l'}]});
  assert.ok(H.valid(r));assert.ok(A.valid(r.config,r.stats));
  const x=item(r);
  assert.equal(x.first,4);assert.equal(x.hits,1);assert.equal(x.events[0].p.errors,2);
  assert.equal(x.events[0].p.fix,354);assert.equal(x.control,0);assert.equal(x.delta,null);
  assert.equal(item(r,'sl'),undefined);assert.equal(item(r,'ss'),undefined);
});
test('Кандидаты в обе стороны, ЙЦУКЕН, разные ряды и регистр',()=>{
  const r=sample({seq:[{word:'sk',miss:'L'},{word:'ld',miss:'s'},{word:'Wk',miss:'o'},{word:'ck',miss:','},{word:'fj',miss:'h'}]});
  assert.equal(item(r).hits,1);assert.equal(item(r,'ld').hits,1);assert.equal(item(r,'Wk').hits,1);
  assert.equal(item(r,'ck'),undefined); // Клавиша K уже соответствует парному пальцу.
  assert.equal(item(r,'fj'),undefined);
  const ru=sample({config:T.recipe('ru','home','mix'),seq:[{word:'ыл',miss:'д'},{word:'дв',miss:'ы'}]});
  assert.equal(item(ru,'ыл').hits,1);assert.equal(item(ru,'дв').hits,1);
});
test('Исключения. Исправления, паузы, длинный интервал, неподходящая раскладка и свободный набор',()=>{
  const r=sample({seq:[{word:'sk',at:0,miss:'a'}]});
  assert.equal(item(r),undefined);
  const ok=sample({seq:[{word:'sk',miss:'l'}]});
  for(const change of [{seg:1},{dt:3001},{code:'virtual'},{code:'Numpad1'},{code:'KeyG'}]){
    const x=structuredClone(ok);Object.assign(x.trace.keys[1],change);assert.equal(item(x),undefined);
  }
  const free={...ok,config:T.recipe('en','home','free')};
  assert.equal(X.measure([free]).covered,0);
  const old={...ok};delete old.trace;
  assert.equal(X.measure([old]).covered,0);assert.equal(X.measure([ok,old]).first,1);
  const a=sample({seq:[{word:'s'}]}),b=sample({seq:[{word:'k',miss:'l'}]});
  assert.equal(X.measure([a,b]).first,0);
});
test('Один и тот же промах на той же цели. Смена рук, контроль и правильное зеркало',()=>{
  const r=sample({seq:[{word:'sk',miss:'l'},{word:'Sk'},{word:'sk',miss:'j'},{word:'ak',miss:'l'},
    {word:'dk'},{word:'jk',miss:'l'},{word:'lk',miss:'l'},{word:'k',miss:'l'},{word:'sj',miss:'l'}]});
  const x=item(r);
  assert.equal(x.first,2);assert.equal(x.hits,1);
  assert.equal(x.control,2);assert.equal(x.controlHits,1);assert.equal(x.delta,0);assert.ok(!x.ready);
});
test('Малая выборка, равный фон и недавнее улучшение не дают бонус',()=>{
  for(const opts of [{n:7},{others:7},{errors:2},{control:4},{control:6},{errors:3,n:11}]){
    const x=item(sample(opts));assert.ok(!x.signal,JSON.stringify(opts));
  }
  const x=item(sample({errors:3,control:2}));
  assert.ok(x.signal);assert.ok(Math.abs(x.delta-.1)<1e-9);
});
test('Выбранный материал виден отдельно. Промахи в нём не создают зеркальный приоритет',()=>{
  const row=sample({extra:true});
  assert.ok(H.valid(row));assert.ok(A.valid(row.config,row.stats));
  assert.equal(item(row),undefined);assert.equal(item(row,'sk','extra').hits,4);
  assert.equal(item(row,'sk','all').hits,4);assert.equal(X.measure([row],'all').selected,10);
  assert.ok(!memory([row]).mirrors.has('sk'));
  const both=[row,sample({errors:2})];
  for(const mode of ['plain','extra','all'])assert.deepEqual(X.measure(both,mode).scopeHits,{plain:2,extra:4});
});
test('Самоотчёт не меняет число нажатий, сдвиг кисти и другая причина исключены из бонуса',()=>{
  const r=sample(),events=item(r).events;
  r.mirrorNotes={[events[0].p.e.pos]:'paired',[events[1].p.e.pos]:'drift',[events[2].p.e.pos]:'other'};
  const x=item(r);assert.ok(X.validNotes(r));assert.equal(x.hits,4);assert.equal(x.support,2);assert.equal(x.confirmed,1);
  assert.ok(!x.signal);assert.ok(!memory([r]).mirrors.has('sk'));
  for(const notes of [[],null,{'0':'paired'},{'01':'other'},{'1':'drift'},{'999':'paired'},{'2':'bad'}])assert.ok(!X.validNotes({...r,mirrorNotes:notes}));
  assert.ok(!X.validNotes({...r,trace:undefined}));
});
test('Смена руки на самой цели. Прямые зеркала с первой позиции и замены на обеих руках',()=>{
  const r=sample({seq:[{word:'k',at:0,miss:'dd'},{word:'sk',miss:'l'},{word:'sk',miss:'d'},
    {word:'ld',miss:'s'},{word:'d',miss:'k'},{word:'jl',miss:'d'},{word:'gk',miss:'l'}]});
  const m=X.measure([r]);
  assert.equal(m.pairs.get('sk').hits,1);
  assert.equal(m.pairs.get('ld').hits,1);
  const d=m.direct.pairs.get('k');
  assert.equal(d.hits,2);assert.equal(d.first,4);
  assert.equal(d.controlHits,1);assert.equal(d.control,3);
  assert.equal(m.direct.pairs.get('d').hits,1);
  assert.equal(m.sides.get('k').actual.get('l'),2);
  assert.equal(m.sides.get('d').actual.get('s'),1);
  assert.equal(m.allHits,5);
  const keys=H.positions(r);
  assert.equal(X.match(keys,0,'en').label,'k');
  r.mirrorNotes={'0':'paired'};assert.ok(X.validNotes(r));
  assert.equal(X.measure([r]).direct.pairs.get('k').confirmed,1);
  assert.equal(X.measure([r],'all').allHits,5);
  for(const v of m.direct.pairs.values())for(const event of v.events){
    assert.ok(!X.trial(keys[event.p.e.pos-1],event.p,'en')?.hit);
  }
});
test('Частая замена K на D усиливает K, редкий обратный промах не добавляет D',()=>{
  const seq=Array.from({length:10},(_,i)=>[{word:'ask',miss:i<4?'d':''},{word:'fall'},{word:'dad',miss:i===1?'k':''}]).flat();
  const r=sample({seq}),m=X.measure([r]),p=memory([r]);
  assert.ok(m.direct.pairs.get('k').signal);assert.ok(!m.pairs.get('sk').signal);
  assert.ok(p.mirrors.has('k'));assert.ok(!p.mirrors.has('d'));
  const gen=A.trainer(mk(),[],()=>.37,'',p);gen.refresh(T.empty());
  assert.ok(gen.priorities().some(x=>x.mirror?.label==='k'));
  assert.equal(X.signals(X.collect([r],'all')).size,0);
  const again=sample({seq:Array.from({length:10},(_,i)=>[{word:'sk',miss:i<4?'d':''},{word:'aj',miss:i<4?'d':''}]).flat()});
  assert.ok(!X.measure([again]).direct.pairs.get('k').signal);
});
test('Сопоставимая история. Архив и живые события не удваиваются, есть срок и снятие бонуса',()=>{
  const past=sample({day:22,n:5,others:5,errors:2});
  const now=sample({day:23,n:5,others:5,errors:2});
  const profile=memory([now,past]);
  assert.equal(profile.mirrors.get('sk').first,10);
  assert.ok(profile.priorities.get('sk').score>profile.basePriorities.get('sk').score);
  const seed=memory([past]);assert.ok(!seed.mirrors.has('sk'));
  const recent=R.recent(now.trace,now.config);
  assert.equal(X.signals(seed.mirrorSeed,recent.mirrors).get('sk').hits,4);
  assert.ok(!memory([past,now],52).mirrors.has('sk'));
  for(const change of [{limitSec:30},{hintsUsed:false},{technique:'habit'},{stop:'recovered'},{config:T.recipe('en','home','probe')}]){
    assert.ok(!memory([past,{...now,...change}]).mirrors.has('sk'));
  }
  const good=sample({day:24,n:8,errors:0,others:1});
  assert.ok(!memory([past,now,good]).mirrors.has('sk'));
});
test('Тренажёр подбирает правильное продолжение в контексте, записывает причину и соблюдает долю',()=>{
  const row=sample(),profile=memory([row]),cfg=mk();
  const gen=A.trainer(cfg,[],()=>.28,'',profile);
  gen.refresh(T.empty());
  const top=gen.priorities().find(v=>v.label==='sk');
  assert.ok(top?.mirror);assert.equal(top.mirror.mirror,'l');
  let picked=0,mirrors=0;
  for(let i=1;i<=80;i++){
    const g=gen.next();
    if(g.focus)picked++;
    if(g.why==='зеркало'){mirrors++;assert.equal(g.focus,'sk');assert.ok(g.word.includes('sk')&&g.word.length>2)}
    assert.ok(picked<=i/4);
  }
  assert.ok(mirrors>=2);
  const off=A.trainer(T.recipe('en','home','mix'),[],()=>.28,'',profile);
  off.refresh(row.stats);assert.ok(!off.priorities().length);
  const live=A.trainer(cfg,[],()=>.28);
  live.refresh(row.stats,-1,R.recent(row.trace,row.config));
  assert.ok(live.priorities().some(x=>x.mirror?.label==='sk'));
  live.refresh({...row.stats,presses:row.stats.presses+1},row.stats.first,R.recent(row.trace,row.config));
  assert.deepEqual(live.priorities(),[]);
});
test('Анализатор JSON и страница одинаково считают переходы, зеркала цели и заметки',()=>{
  const {spawnSync}=require('node:child_process'),path=require('node:path');
  const staged=sample({day:24,extra:true});
  const mixed=sample({day:25,seq:[{word:'k',miss:'dd'},{word:'sk',miss:'ll'},{word:'jk',miss:'d'},
    {word:'flask',miss:'l'},{word:'ld',miss:'s'},{word:'sk',miss:'jd'},{word:'sk',at:0,miss:'l'},{word:'sl'}]});
  mixed.mirrorNotes={'0':'paired','3':'drift'};
  const russian=sample({day:26,config:T.recipe('ru','home','mix'),seq:[{word:'ыл',miss:'д'},{word:'дв',miss:'ы'},{word:'ыл',miss:'в'}]});
  const older=sample({day:21});delete older.trace;
  const rows=[sample(),staged,russian,mixed,older,sample({seq:Array.from({length:10},(_,i)=>[{word:'ask',miss:i<4?'d':''},{word:'fall'}]).flat()})];
  const out=spawnSync('python3',['-B','-c',[
    'import json,sys,takt',
    'rows=json.load(sys.stdin)',
    'for r in rows: takt.validate(r)',
    'print(json.dumps([takt.takt_trace.mirror_series([r],True) for r in rows]))'
  ].join('\n')],{cwd:path.resolve(__dirname,'../tools'),input:JSON.stringify(rows),encoding:'utf8'});
  assert.equal(out.status,0,out.stderr);
  const normalized=d=>({first:d.first,hits:d.hits,support:d.support,pairs:Object.fromEntries([...d.pairs].map(([k,x])=>{
    const {events,label,comparison,...v}=x;
    if(events.length)v.events=events.map(({p,r,note})=>({sessionId:r.sessionId,pos:p.e.pos,index:p.i,atMs:p.e.t,
      intervalMs:p.e.dt,fixedMs:p.fix,actual:p.e.key,focus:p.focus,note:note||null}));
    return [k,v];
  }))});
  for(const [i,report] of JSON.parse(out.stdout).entries()){
    if(!rows[i].trace){assert.equal(report,null);continue}
    for(const [mode,key] of [['plain','ordinary'],['extra','selected']]){
      const measured=X.measure([rows[i]],mode);
      const sides=Object.fromEntries([...measured.sides].map(([k,g])=>[k,{n:g.n,actual:Object.fromEntries(g.actual)}]));
      assert.deepEqual({...normalized(measured),direct:normalized(measured.direct),sides,allHits:measured.allHits},report[key]);
    }
  }
});
