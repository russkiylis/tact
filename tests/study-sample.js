// Синтетические серии с контролируемым ритмом, ошибками и паузами.
'use strict';
const assert=require('node:assert/strict');
const T=require('../src/engine.js'),A=require('../src/adaptive.js'),H=require('../src/chronicle.js');
const P=require('../src/protocol.js'),W=require('../src/watch.js'),K=require('../src/kinetics.js');
const X=require('../src/mirror.js'),R=require('../src/memory.js'),J=require('../src/coach.js');
const stamp=(day=3,hour=10)=>Date.UTC(2026,9,day,hour);
const choose=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function config({lang='en',subset='home',style='mix',enabled=true}={}){
  const c=T.recipe(lang,subset,style);
  if(enabled&&A.eligible(c))c.adapt=A.blank();
  return c;
}
function run(options={}){
  const {day=3,hour=10,groups=[],history=[],hints=false,record=true,protocol=true,gen=false,pin=''}=options;
  const c=config(options),at=stamp(day,hour),random=choose(options.seed??802);
  const session=new H.Session(c,0,hints,(options.id||at).toString(16).padStart(32,'0'),record);
  const r=session.data,prefs={goal:'auto',experiments:true,...options};
  const profile=gen?R.profile(history,c,hints,0,'new',at):null;
  const coach=gen?J.make(c,profile,prefs,r,pin,random):options.trial?{trial:options.trial,policy:require('../src/learning.js').policy([])}:null;
  if(protocol)P.study(r,prefs,coach);
  const stream=W.stream(r);
  const generator=gen?A.trainer(c,[],random,pin,profile,coach):null;
  const iso=t=>new Date(at+t).toISOString();
  let t=0,prior=-4;
  const queue=[];
  function tick(){
    for(let j=queue.length-1;j>=0;j--){
      const [code,when]=queue[j];
      if(when<=t){session.release(code,when);queue.splice(j,1)}
    }
    stream(session.elapsed(t));
  }
  function pause(time){
    tick();session.pause(t,'проверка');queue.length=0;t+=time;session.resume(t);
  }
  for(let z=0;z<(gen?options.count||40:groups.length);z++){
    if(gen&&!(z%5))generator.refresh(r.stats,-1,R.recent(r.trace,c));
    const given=gen?generator.next():groups[z],g=typeof given==='string'?{word:given}:given;
    const word=g.word,focus=g.focus||'';
    if(g.pause)pause(g.pause);
    if(gen&&focus){
      assert(z-prior>=4);prior=z;assert(A.feasible(c,focus));assert((' '+word+' ').includes(focus));
      if(g.strategy!=='trial')assert(coach.allow(word));
    }
    A.logStart(c,focus);
    const text=word+(T.course.material(c.subset)?'\n':' ');
    for(const [i,k] of [...text].entries()){
      let start=!i;
      if(g.pauseAt===i)pause(1900);
      t+=g.lag?.[i]||0;
      function press(actual,dt){
        tick();
        const code=g.virtual?'virtual':X.locate(c.lang,actual)?.code||actual;
        const outcome=session.press(k,actual,code,t,iso(0),{group:start&&c.style!=='free'?g:undefined});
        if(focus)A.logPair(c,outcome);
        start=false;
        if(g.missing!==i&&code!=='virtual')queue.push([code,t+(g.holds?.[i]??g.hold??55)]);
        t+=dt;
      }
      let error=g.miss?.[i]||'';
      if(gen&&options.noise&&random()<.045)error=k==='k'?'l':'k';
      for(const ch of error)press(ch,g.fix??145);
      if(g.stopAt===i)break;
      press(k,g.intervals?.[i]??g.dt??(gen?150+Math.floor(random()*125):210));
    }
  }
  tick();
  const row=session.finish(t,'manual',iso(t));
  assert(H.valid(row),'хронология '+c.lang+'/'+c.subset);
  assert(A.valid(c,row.stats),'подстройка '+c.lang+'/'+c.subset);
  if(row.trace?.study&&!options.skipReplay)assert.deepEqual(row.trace.study.forecasts,W.replay(row,K.inspect(row)));
  return row;
}
const rep=(n,f)=>Array.from({length:n},(_,i)=>typeof f==='function'?f(i):f);
function baseline(){
  const group=[];
  for(let i=0;i<20;i++){
    group.push({word:'flash',miss:i%5===1?{2:'s'}:i%5===2?{1:'k'}:{}},
      {word:'flags',miss:i%7===2?{1:'k'}:{}},
      {word:'dash',miss:i%4===2?{3:'j'}:{}},
      {word:'flask',miss:i%6===1?{1:'k'}:{}},
      {word:'hall',lag:{0:430}},'glad','sad',{word:'flak',miss:i%8===2?{3:'l'}:{}},
      {word:'ash',miss:i%5===0?{2:'j'}:{}},'shall','ask','glass','hjkdf');
  }
  return run({day:1,groups:group,protocol:false});
}
function demo(){
  const base=baseline();
  const r=run({day:3,gen:true,history:[base],noise:true,count:168});
  const after=run({day:4,groups:rep(16,()=>['flash','flask','flags','dash','glass','shall','hall','ash']).flat()});
  const week=run({day:10,groups:rep(14,()=>['flash','flask','flags','dash','glass','shall','hall','ash']).flat()});
  return [base,r,after,week];
}
module.exports={config,run,rep,baseline,demo,choose,stamp};
