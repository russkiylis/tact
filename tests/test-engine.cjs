// Запуск без зависимостей — node --test test-engine.cjs
const {test}=require('node:test'),assert=require('node:assert/strict');
const T=require('../src/engine.js');
const smokeId='ae86c8cf34ea4829a7161075af3118b2';
const fresh=(seconds=0)=>new T.Run(T.recipe('en','home','mix'),seconds,true,smokeId);
function hit(run,k,t,actual=k,hold=55){
  const result=run.press(k,actual,actual,t);
  run.release(actual,t+hold);return result;
}
test('Новый подход и черновик сохраняют три автоматические отметки, поправки не переходят на следующий',()=>{
  const run=fresh();hit(run,'f',0);
  const draft=run.snapshot(250,'recovered');
  const row=run.finish(500);
  for(const x of [draft,row]){
    assert.deepEqual([x.technique,x.swaps,x.looked],['new','no','no']);
    assert.deepEqual(x.assumed,['technique','swaps','looked']);
    assert.ok(T.validAssumptions(x));
  }
  T.setObservation(row,'swaps','yes');
  assert.equal(row.swaps,'yes');assert.deepEqual(row.assumed,['technique','looked']);
  assert.ok(T.validAssumptions(row));
  T.setObservation(row,'technique','habit');T.setObservation(row,'looked','unknown');
  assert.ok(!Object.hasOwn(row,'assumed'));
  const next=fresh().data;
  assert.deepEqual([next.technique,next.swaps,next.looked],['new','no','no']);
  assert.deepEqual(next.assumed,['technique','swaps','looked']);
  assert.ok(T.validAssumptions({technique:'unknown',swaps:'unknown',looked:'unknown'}));
  for(const assumed of ['new',['technique','technique'],['unexpected'],['__proto__'],null,[false]]){
    assert.ok(!T.validAssumptions({...next,assumed}));
  }
  assert.ok(!T.validAssumptions({...next,looked:'yes'}));
});
test('баланс и границы всех наборов',()=>{
  for(const lang in T.layouts)for(const name in T.subsets)for(const style in T.formats){
    const custom=[T.layouts[lang].slice(0,3)];
    const c=T.recipe(lang,name,style,custom),draw=T.generator(c);
    const bank=name==='custom'?custom[0]:T.chars(lang,name);
    for(let i=0;i<120;i++){
      const word=draw();assert.ok(typeof word==='string'&&word.length>0&&word.length<=14);
      assert.ok([...word].every(k=>bank.includes(k)),word);
      if(name==='switch')for(let x=1;x<word.length;x++){
        assert.notEqual(bank.indexOf(word[x])<5,bank.indexOf(word[x-1])<5);
      }
    }
  }
  const draw=T.generator(T.recipe('en','home','pairs'));
  assert.equal(new Set(Array.from({length:100},draw)).size,100);
  assert.deepEqual(T.parseGroups('  GF fg fg  ', 'en'),['gf','fg']);
  assert.deepEqual(T.parseGroups('f x','en'),[]);
});
test('медиана, P90, скорость и интервалы, удержание и перекрытие клавиш',()=>{
  const r=fresh();
  r.press('f','f','KeyF',10);r.press('g','g','KeyG',150);r.release('KeyF',180);r.release('KeyG',202);
  hit(r,'f',410);hit(r,' ',770);hit(r,'g',1200);
  const {stats:s,activeMs}=r.finish(6010);
  assert.equal(activeMs,6000);assert.deepEqual(s.keys.f.hold,[170,55]);
  assert.deepEqual(s.pairs.fg.gap,[-30]);assert.deepEqual(s.pairs.gf.gap,[208]);
  assert.deepEqual(s.triples.fgf,[400]);assert.deepEqual(Object.keys(s.triples),['fgf']);
  const a=T.summary(s,activeMs);
  assert.equal(a.wpm,10);assert.equal(a.cpm,50);assert.equal(a.p50,310);assert.equal(a.p90,409);
  assert.equal(a.overlap,1);assert.equal(a.accuracy,100);
});
test('промахи и восстановление отделены от чистого набора',()=>{
  const r=fresh();hit(r,'f',0);hit(r,'g',100,'h');hit(r,'g',200,'h');hit(r,'g',450);hit(r,'h',950);hit(r,'j',1280);
  const {stats:s}=r.finish(1500);
  assert.equal(s.correct,4);assert.equal(s.presses,6);assert.equal(s.bad,1);assert.equal(s.first,4);
  assert.deepEqual(s.keys.g.wrong,{h:2});assert.deepEqual(s.keys.g.retry,[100,250]);assert.deepEqual(s.keys.g.recover,[350]);
  assert.deepEqual(s.pairs.fg.miss,[100]);assert.deepEqual(s.pairs.gh.after,[500]);assert.deepEqual(s.pairs.hj.ms,[330]);
  assert.deepEqual(s.triples,{});assert.equal(T.summary(s,1500).accuracyFirst,75);
  assert.equal(T.summary(s,1500).wpm,null);assert.equal(T.summary(s,1500).accuracy,66.7);
});
test('пауза не склеивает переходы и не меняет срок по активному времени',()=>{
  const r=fresh(30);hit(r,'f',80);r.pause(200);
  assert.equal(r.elapsed(10000),120);assert.equal(r.press('j','j','j',1000),null);
  r.resume(5200);hit(r,'j',5500);hit(r,'k',5800);
  assert.equal(r.expired(35079),false);assert.equal(r.expired(35080),true);
  assert.equal(r.press('j','j','j',35100),null);
  const x=r.finish(35300,'timer');assert.equal(x.activeMs,30000);assert.equal(x.wallMs,35000);
  assert.equal(x.pausedMs,5000);assert.equal(x.stats.pairs.fj,undefined);assert.deepEqual(x.stats.pairs.jk.ms,[300]);
  assert.equal(r.finish(36000),null);
});
test('задержки, остановка на паузе и промах на границе паузы',()=>{
  const r=fresh();hit(r,'a',0);hit(r,'s',3250);hit(r,'d',3500,'f');r.pause(3900);
  r.resume(5000);hit(r,'d',5350);r.pause(5800);
  const x=r.finish(8350);assert.deepEqual(x.stats.pairs.as.slow,[3250]);assert.equal(T.summary(x.stats,x.activeMs).p50,null);
  assert.deepEqual(x.stats.keys.d.recover,[]);assert.deepEqual(x.stats.keys.d.retry,[]);
  assert.equal(x.activeMs,4700);assert.equal(x.pausedMs,3650);
});
test('рекомендации требуют достаточного числа наблюдений',()=>{
  const s=T.empty();
  s.pairs={fg:{first:4,ms:[900,900,910,940],bad:0},gf:{first:10,ms:Array(10).fill(230),bad:0},
    hj:{first:6,ms:[250,210,260,270],bad:2},' f':{first:5,ms:[800,810,820,830,850],bad:0}};
  assert.deepEqual(T.rank(s).map(r=>r.pair),['hj']);
  s.pairs.fg.first++;s.pairs.fg.ms.push(890);
  assert.deepEqual(T.rank(s).map(r=>r.pair),['fg','hj']);
});
test('общая статистика не создаёт вымышленных переходов между подходами',()=>{
  const rows=[];
  for(let i=0;i<3;i++){
    const r=fresh();hit(r,'a',0);hit(r,'s',100+i*10);rows.push(r.finish(500));
  }
  const s=T.sum(rows);assert.deepEqual(s.pairs.as.ms,[100,110,120]);assert.equal(s.pairs.sa,undefined);
  assert.equal(s.correct,6);assert.equal(s.keys.s.first,3);assert.deepEqual(s.triples,{});
});
