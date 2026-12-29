// Синтетические сценарии, без доступа к личной истории.
const {test}=require('node:test'),assert=require('node:assert/strict');
const T=require('../src/engine.js'),H=require('../src/chronicle.js'),A=require('../src/adaptive.js'),C=T.course;
const R=require('../src/memory.js');
const id='abcde123456789abcdef0123456789ab';
const at=d=>new Date(Date.UTC(2026,10,d,9)).toISOString();
function fresh(config=T.recipe('en','home','mix'),enabled=true){
  return new H.Session(config,0,false,id,enabled);
}
function tap(r,key,t,actual=key,opts={}){
  const result=r.press(key,actual,actual,t,at(1),opts);r.release(actual,t+40);return result;
}
function sample(day=1,delay=500,count=9,bad=0,plain=true){
  const c=T.recipe('en','home','mix');
  if(!plain)c.adapt=A.blank();
  const r=fresh(c);
  let t=0;
  for(let i=0;i<count;i++){
    for(const word of (plain?['flask']:['flaf','jald','sala','flask'])){
      const focus=plain||word!=='flask'?'':'sk';
      A.logStart(c,focus);
      const text=word+' ';
      for(const [index,k] of [...text].entries()){
        t+=k==='k'?delay:300;
        const send=ch=>{
          const x=tap(r,k,t,ch,index?{}:{group:{word,focus}});
          if(focus)A.logPair(c,x);
        };
        if(i<bad&&k==='k'){send('l');t+=120}
        send(k);
      }
    }
  }
  return {...r.finish(t+100),sessionId:id.slice(0,28)+String(day).padStart(4,'0'),startedAt:at(day),endedAt:at(day),technique:'new'};
}
test('каждая попытка, удержание, перекрытие, потерянное отпускание, пауза, незавершённая позиция',()=>{
  const r=fresh();
  r.press('s','s','KeyS',10);r.press('k','l','KeyL',120);
  r.release('KeyS',150);r.release('KeyL',165);
  r.action('erase','Backspace',180);r.release('Backspace',200);
  tap(r,'k',230,'j');tap(r,'k',420);
  r.press('a','a','KeyA',490);r.pause(570,'Пауза');
  r.release('KeyA',580);r.resume(1670);tap(r,'d',1780,'f');
  r.action('shift','ShiftRight',1870);
  const row=r.finish(2010),x=row.trace,d=H.details(row);
  assert.ok(H.valid(row));assert.equal(row.pausedMs,1100);
  assert.deepEqual(x.keys.map(e=>e.pos),[0,1,1,1,2,3]);
  assert.deepEqual(x.keys.map(e=>e.dt),[null,110,110,190,70,null]);
  assert.equal(d.gaps[0],-30);assert.equal(d.list[1].fix,300);
  assert.equal(x.keys[4].up,null);assert.equal(x.keys[5].wall,1770);
  assert.equal(x.actions[0].up-x.actions[0].t,20);assert.equal(x.actions[1].up,null);
  assert.equal(d.list[3].fix,null);assert.deepEqual(d.misses,[1,2,5]);
  assert.equal(d.risk[1].n,1);assert.equal(d.risk[1].bad,0);
  assert.equal(d.replacements.get('kl').before.get('s'),1);
  assert.equal(d.replacements.get('kj').first,0);
});
test('сводка без событий совместима и не выдаёт хронологию задним числом',()=>{
  const r=fresh(undefined,false);tap(r,'a',0);tap(r,'d',150);
  const row=r.finish(400);assert.ok(!row.trace);assert.ok(H.valid(row));
  assert.equal(H.combine([row],2).bins.get('ad').ms[0],150);
  assert.equal(H.combine([row],4).bins.size,0);
  assert.deepEqual(H.combine([row],2,'plain').bins.get('ad').ms,[150]);
  assert.equal(H.combine([row],2,'extra').bins.size,0);
});
test('совпадающие счётчики не скрывают серию из трёх разных позиций',()=>{
  function set(indices){
    const r=fresh();
    let t=0;
    for(let j=0;j<9;j++){
      for(const k of 'ask '){
        if(k==='k'&&indices.includes(j)){tap(r,k,t,'l');t+=100}
        tap(r,k,t);t+=215;
      }
    }
    return r.finish(t);
  }
  const a=set([1,2,3]),b=set([1,4,7]);
  assert.deepEqual(a.stats,b.stats);assert.equal(H.details(a).clusters.length,1);
  assert.equal(H.details(b).clusters.length,0);
  const r=fresh();
  for(const t of [0,150,300,450])tap(r,'k',t,'l');
  tap(r,'k',610);const c=H.details(r.finish(700));
  assert.equal(c.list.length,1);assert.equal(c.clusters.length,0);
});
test('граница в 5 с включается, пересечения объединяются, паузы разделяют',()=>{
  const p=(t,seg=0)=>({bad:true,errors:1,e:{t,seg}});
  const x=H.bursts([p(0),p(2500),p(5000),p(7500),p(7600,1),p(8000,1)]);
  assert.equal(x.length,1);assert.equal(x[0].items.length,4);
  assert.equal(x[0].ms,7500);
});
test('в цепочке считаем время всех шагов, первое попадание и промах на последнем знаке',()=>{
  const a=sample(1,500,9,2),b=sample(2,500,9,2,false);
  assert.ok(H.valid(a)&&H.valid(b)&&A.valid(b.config,b.stats));
  const xs=H.combine([a,b],5).bins.get('flask');
  assert.equal(xs.bad,4);assert.equal(xs.first,18);assert.equal(xs.ms.length,14);
  assert.equal(T.quantile(xs.ms),1400);assert.deepEqual(xs.steps.map(s=>T.quantile(s)),[300,300,300,500]);
  assert.equal(H.combine([a,b],5,'extra').bins.get('flask').first,9);
  assert.equal(H.combine([a,b],5,'plain').bins.get('flask').first,9);
  assert.equal(H.combine([a,b],2,'plain').bins.get('sk').confusions.l,2);
  assert.deepEqual(H.distribution([200,300,400,500,600]),{n:5,p10:240,p50:400,p90:560,mad:100});
});
test('исправления, заминки и смена участка исключены из чистых цепочек',()=>{
  const r=fresh();tap(r,'a',0);tap(r,'s',190,'d');tap(r,'s',400);tap(r,'k',600);
  tap(r,'f',4100);tap(r,'g',4250);r.pause(4350);r.resume(4950);tap(r,'h',5100);
  const x=r.finish(5200);
  assert.deepEqual(H.combine([x],3).bins.get('ask').ms,[]);
  assert.equal(H.combine([x],2).bins.get('kf').stalls,1);
  assert.equal(H.combine([x],2).bins.get('gh'),undefined);
  assert.deepEqual(H.combine([x],2).bins.get('fg').ms,[150]);
});
test('валидация повреждённой записи и паузы',()=>{
  const x=sample();
  const patches=[k=>k.keys.pop(),k=>k.keys[2].key='s',k=>k.keys[2].dt=51,k=>k.keys[2].up=-1,
    k=>k.keys[1].seg=2,k=>k.keys[1].pos=10,k=>k.groups[1].text='xyz',k=>k.groups[1].why='?',
    k=>k.keys[1].wall=999999,k=>k.keys[1].shift='false'];
  assert.ok(H.valid(x));
  for(const patch of patches){const row=structuredClone(x);patch(row.trace);assert.equal(H.valid(row),false)}
});
test('память не стирает переход после шести занятий, не смешивает технику или формат и не штрафует за паузу',()=>{
  const a=sample(1,620,10,3),others=[];
  for(let i=2;i<=11;i++){
    const r=fresh();let t=0;for(const c of 'glad '.repeat(15)){tap(r,c,t);t+=210}
    others.push({...r.finish(t),sessionId:i.toString(16).padStart(32,'0'),startedAt:at(i),technique:'new'});
  }
  const all=[a,...others,...[ {technique:'habit'},{technique:'unknown'},{limitSec:30},{hintsUsed:true},{stop:'recovered'},
    {config:T.recipe('en','home','words')}].map((p,i)=>({...sample(12,220),sessionId:(100+i).toString(16).padStart(32,'0'),...p}))];
  const profile=R.profile(all,a.config,false,0,'new',at(15));
  assert.equal(profile.days.size,11);assert.equal(profile.rows.length,11);
  assert.equal(profile.priorities.get('sk').confusedWith,'l');
  const older=R.profile(all,a.config,false,0,'new',at(60));
  assert.equal(older.priorities.get('sk').review,true);
  assert.equal(older.records.get('sk').weakDays,1);
});
test('срок проверки по успешным дням, специальное слово не засчитывается за перенос',()=>{
  const a=sample(1,600),b=sample(2,300,9,0,false),c=sample(3,300),d=sample(4,300),e=sample(6,300),f=sample(8,670);
  function key(...items){return R.profile(items,a.config,false,0,'new',at(9)).records.get('sk')}
  assert.equal(key(a,b).weakDays,1);assert.equal(key(a,b).streak,0);
  assert.equal(key(a,b,c,d).streak,1);assert.equal(key(a,b,c,d).due,R.dayNumber(at(6)));
  assert.equal(key(a,b,c,d,e).streak,2);assert.equal(key(a,b,c,d,e).due,R.dayNumber(at(13)));
  assert.equal(key(a,b,c,d,e,f).streak,0);assert.equal(key(a,b,c,d,e,f).weakDays,2);
});

test('отклик регулятора на дрейф темпа, пограничный шум, замедление и промахи',()=>{
  function feed(mode){
    const c=T.recipe('en','home','mix');c.adapt=A.blank();
    const r=fresh(c),gen=A.trainer(c,[],()=>.22);
    let t=0;const state=[];
    for(let i=0;i<10;i++){
      const base=mode==='drift'?500-i*20:500;
      const ktime=mode==='slow'&&i>=2&&i<6?800:mode==='edge'?(i%2?599:601):mode==='drift'?base*1.1:base;
      for(let word=0;word<8;word++)for(const k of 'flask '){
        t+=k==='k'?ktime:base;
        if(mode==='error'&&!i&&word<2&&k==='k'){tap(r,k,t,'l');t+=230}
        tap(r,k,t);
      }
      gen.refresh(r.data.stats);
      state.push(Number(gen.priorities().some(x=>x.label==='sk')));
    }
    return state.join('');
  }
  assert.equal(feed('edge'),'0000000000');assert.equal(feed('drift'),'0000000000');
  assert.equal(feed('slow'),'0001111100');assert.equal(feed('error'),'1110000000');
});
test('после серии ошибок временно убираем целевые группы, затем возвращаем',()=>{
  const c=T.recipe('en','home','mix');c.adapt=A.blank();
  const gen=A.trainer(c,[],()=>.41,'sk'),s=sample().stats;
  gen.refresh(s,51);
  assert.deepEqual(gen.priorities(),[]);
  s.first+=40;s.presses+=40;
  gen.refresh(s,51);
  assert.equal(gen.priorities()[0].label,'sk');
});
test('устойчивые срезы, все этапы, две раскладки, границы алфавита и подсказки Shift',()=>{
  assert.equal(C.locate('G','en').shift,'правый Shift');
  assert.equal(C.locate('}','en').shift,'левый Shift');
  assert.equal(C.locate('ё','ru').key,'ё');assert.equal(C.locate(',','ru').shift,'левый Shift');
  assert.equal(Object.keys(C.stages).length,23);
  for(const lang of ['en','ru'])for(const subset in C.stages){
    const c=T.recipe(lang,subset,'probe'),d=T.recipe(lang,subset,'mix');
    if(C.isCode(subset))assert.equal(c.lang,'en');
    assert.equal(A.eligible(c),false);
    const a=T.generator(c,()=>.12),b=T.generator(c,()=>.84),base=T.generator(d);
    const chars=T.chars(c.lang,subset);
    for(let i=0;i<70;i++){
      const w=a();assert.equal(w,b());assert.ok(w.length&&w.length<2049);
      for(const k of w+base()){
        assert.ok(chars.includes(k),subset+' '+k);assert.ok(C.expected(k,c.lang),subset+' '+k);
        assert.ok(H.printable(k));assert.ok(C.locate(k,c.lang).finger);
      }
    }
  }
});
test('подстройка кода оставляет валидные образцы, не генерирует случайные токены',()=>{
  const c=T.recipe('en','cpp','mix');c.adapt=A.blank();
  const gen=A.trainer(c,[],Math.random,'std::');gen.refresh(T.empty());
  const bank=C.samples('en','cpp');
  let n=0;
  for(let i=0;i<80;i++){
    const {word,focus}=gen.next();assert.ok(bank.includes(word));
    if(focus){assert.ok(word.includes(focus));n++}
  }
  assert.equal(n,6);assert.equal(A.context(c,'zzzz'),null);
});
test('адаптация на русском и английском не показывает цепочку в вакууме',()=>{
  for(const lang of ['en','ru']){
    const c=T.recipe(lang,'home','mix');
    for(const phrase of ['asdfg','fg','sk','jj','d '].map(s=>lang==='en'?s:[...s].map(k=>k===' '?' ':T.layouts.ru[T.layouts.en.indexOf(k)]).join(''))){
      const text=A.context(c,phrase);
      assert.ok(A.fits(text,phrase));assert.ok(text.length>phrase.trim().length);
    }
  }
});

test('приоритет четырёх и пяти символов может возникнуть в длинном дзене, окно не меняет позиции',()=>{
  const c=T.recipe('en','home','mix');c.adapt=A.blank();
  const r=fresh(c),gen=A.trainer(c,[]);let t=0;
  for(let n=0;n<20;n++)for(const word of ['afjsd','fdals','ghada','flask']){
    A.logStart(c,'');
    for(const [i,k] of [...word+' '].entries()){
      t+=k==='k'?980:215;tap(r,k,t,k,i?{}:{group:{word}});
    }
  }
  const x=r.finish(t+50);
  assert.ok(H.valid(x));
  assert.deepEqual(H.positions(x,65),H.positions(x).slice(-65));
  const recent=R.recent(x.trace,c);
  assert.ok(recent.items.has('flask'));assert.ok(recent.items.has('lask'));
  gen.refresh(x.stats,-1,recent);assert.ok(gen.priorities().some(v=>v.label.includes('k')));
});
test('цена исправления усиливает повторяемый сигнал и не превращает единичную опечатку в цель',()=>{
  const base={ms:new Map([['body',250]]),rate:.04};
  const bin={...H.freshBin('sk'),first:20,bad:3,ms:Array(17).fill(240)};
  const easy=R.observe(bin,base);
  const hard=R.observe({...bin,fix:[900,840,700],retries:4},base);
  assert.ok(hard.score>easy.score);
  assert.equal(R.observe({...bin,bad:1,fix:[8000],retries:10},base).score,0);
});
test('независимый анализатор Python понимает все этапы, ввод в обеих раскладках и хронологию',async()=>{
  const path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
  const rows=[sample(1,665,10,3),sample(2,400,12,4,false)];
  for(const lang of ['en','ru'])for(const subset in C.stages){
    if(C.isCode(subset)&&lang==='ru')continue;
    const c=T.recipe(lang,subset,'mix');c.adapt=A.blank();
    const gen=A.trainer(c,[],Math.random,T.chars(c.lang,subset)[0]);
    const r=fresh(c);let t=0;
    for(let i=0;i<8;i++){
      gen.refresh(r.data.stats);
      const {word,focus,why}=gen.next();
      A.logStart(c,focus);
      for(const [j,key] of [...word+(C.material(subset)?'\n':' ')].entries()){
        const place=C.locate(key,c.lang);
        if(place.shift)r.action('shift','ShiftRight',t);
        t+=200;
        const hit=actual=>{
          const o=tap(r,key,t,actual,{shift:!!place.shift,shiftSide:place.shift?'ShiftRight':null,
            group:j===0?{word,focus,why}:null});
          if(focus)A.logPair(c,o);t+=150;
        };
        if(i<=2&&j===1)hit(key==='>'?'~':'>');
        hit(key);
        if(place.shift)r.release('ShiftRight',t);
      }
      if(i===4){r.pause(t,'Тест');t+=800;r.resume(t)}
    }
    const row=r.finish(t+120);
    assert.ok(H.valid(row)&&A.valid(c,row.stats),lang+subset);rows.push(row);
  }
  const script='import sys,json,takt\nfor r in json.load(sys.stdin):\n x=takt.analyze(r,True)\n assert len(x["chronology"]["errors"])==r["stats"]["bad"]\n assert x["chronology"]["released"]==r["stats"]["presses"]\n';
  // Отправляем большой пакет асинхронно. Пишем до EOF, читаем ошибки
  // параллельно и ограничиваем время ожидания дочернего процесса.
  const child=spawn(process.env.PYTHON||'python3',['-B','-c',script],{
    stdio:['pipe','ignore','pipe'],timeout:20000,cwd:path.resolve(__dirname,'../tools')});
  let stderr='';
  child.stderr.setEncoding('utf8').on('data',msg=>{stderr+=msg});
  child.stdin.on('error',err=>{stderr+=err.message});
  const done=once(child,'close');
  child.stdin.end(JSON.stringify(rows));
  const [status,signal]=await done;
  assert.equal(status,0,stderr||signal||'Python');
});

test('восстановленные попытки не смешиваются с завершёнными на графике и в памяти',()=>{
  const M=require('../src/metrics.js'),a=sample(),b={...sample(2),stop:'recovered'};
  assert.equal(M.series([a,b]).length,2);
  assert.equal(R.compatible(b,a.config,false,0,'new'),false);
  assert.equal(R.compatible({...a,activeMs:4999},a.config,false,0,'new'),false);
  assert.equal(R.compatible(a,a.config,false,0,'new'),true);
});

test('у старой сводки разделяются обычные и подобранные переходы без выдуманных деталей',()=>{
  const old=sample(1,460,9,2,false);
  delete old.trace;
  const marked=H.combine([old],2,'extra').bins.get('sk');
  assert.deepEqual([marked.first,marked.bad,marked.ms.length],[9,2,7]);
  assert.equal(marked.splitLegacy,true);assert.equal(marked.gaps.length,0);
  assert.equal(H.combine([old],2,'plain').bins.has('sk'),false);
  assert.equal(H.combine([old],2,'plain').bins.get('fl').first,9);
  assert.equal(H.combine([old],3,'extra').bins.size,0);
  assert.equal(H.combine([old],3,'plain').bins.size,0);
});
test('проверка событий сверяет фактические интервалы и счётчики пар',()=>{
  const row=sample(1,460,9,2);
  assert.ok(H.valid(row));
  row.stats.pairs.sk.ms[0]++;
  assert.equal(H.valid(row),false);
  row.stats.pairs.sk.ms[0]--;
  row.stats.pairs.sk.bad++;
  assert.equal(H.valid(row),false);
});

test('опережение первого Shift учитывается отдельно и не удлиняет замер',()=>{
  const r=fresh();
  r.action('shift','ShiftRight',5);r.release('ShiftRight',23);
  r.action('shift','ShiftLeft',70);
  r.press('f','F','KeyF',205,at(1),{shift:true,shiftSide:'ShiftLeft'});
  r.release('ShiftLeft',249);r.release('KeyF',251);
  tap(r,'f',383);
  const row=r.finish(505);
  assert.equal(row.activeMs,300);assert.ok(H.valid(row));
  assert.equal(row.trace.actions.length,1);
  const a=row.trace.actions[0];
  assert.deepEqual([a.kind,a.code,a.preMs,a.t,a.up],['shift','ShiftLeft',135,0,44]);
  a.kind='tab';assert.equal(H.valid(row),false);
});
