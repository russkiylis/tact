/* Необязательное расширение журнала. Старые документы хранятся без
   переписывания. Разрешены только числовые оценки и известные режимы. */
const Protocol=((P)=>{
  const strategies={ahead:'Следующая буква',contrast:'Другое продолжение',echo:'Предыдущая буква',
    entry:'Начало слова или группы',reach:'Маршрут пальца',transfer:'Перенос навыка',
    trial:'Парная проверка',familiar:'Знакомое окружение',varied:'Редкое окружение'};
  const features={cost:'задержки',hold:'удержание',overlap:'перекрытие',spread:'разброс',repair:'исправление',
    neighbor:'соседние клавиши',row:'другой ряд',order:'порядок',back:'возврат'};
  const scalar=x=>Number.isFinite(x)&&x>=0;
  const nat=x=>Number.isSafeInteger(x)&&x>=0;
  const object=x=>!!x&&!Array.isArray(x)&&typeof x==='object';
  const keys=(o,names)=>object(o)&&Object.keys(o).every(k=>names.includes(k));
  const baseline=b=>keys(b,['n','bad','timed','ms'])&&[b.n,b.bad,b.timed].every(nat)&&
    b.timed>=5&&b.timed+b.bad<=b.n&&scalar(b.ms)&&b.ms>0;
  function study(run,prefs,coach){
    if(!run.trace||run.config.style==='free')return;
    const s=run.trace.study={version:1,goal:P.cleanGoal(prefs.goal),mix:[...(P.valid(prefs.mixWeights)?prefs.mixWeights:P.defaults)],
      experiments:!!prefs.experiments,hints:run.hintsUsed,technique:run.technique,forecasts:[]};
    if(coach?.trial)s.trial=coach.trial;
    if(coach)s.weights=['familiar','varied'].map(k=>coach.policy[k].weight);
  }
  function decision(v){
    return keys(v,['profile','state','features','method','weight','timing'])&&
      nat(v.profile)&&v.profile>=86&&v.profile<=114&&nat(v.state)&&v.state<=5&&
      Array.isArray(v.features)&&v.features.length<=9&&new Set(v.features).size===v.features.length&&
      v.features.every(k=>typeof k==='string'&&Object.hasOwn(features,k))&&
      [null,'familiar','varied'].includes(v.method)&&[.88,1,1.12].includes(v.weight)&&
      nat(v.timing)&&v.timing>=100&&v.timing<=120;
  }
  function valid(r,printable){
    const {study:s,groups,pauses}=r.trace;
    const runs=groups.filter(g=>g.strategy==='trial');
    if(!groups.every(g=>!Object.hasOwn(g,'strategy')||g.focus&&g.layer&&
      typeof g.strategy==='string'&&Object.hasOwn(strategies,g.strategy)))return false;
    if(groups.some(g=>Object.hasOwn(g,'decision')&&(!g.focus||!g.layer||!decision(g.decision))))return false;
    if(s===undefined)return !runs.length;
    if(!keys(s,['version','goal','mix','experiments','hints','technique','forecasts','trial','weights'])||
      s.version!==1||s.goal!==P.cleanGoal(s.goal)||!P.valid(s.mix)||typeof s.experiments!=='boolean'||
      typeof s.hints!=='boolean'||!['new','habit','mixed','unknown'].includes(s.technique)||
      r.config.style==='free'||!Array.isArray(s.forecasts)||s.forecasts.length>Math.ceil(r.activeMs/5000))return false;
    if(s.weights!==undefined&&(!Array.isArray(s.weights)||s.weights.length!==2||!s.weights.every(x=>[.88,1,1.12].includes(x))))return false;
    let prev=-1;
    for(const cut of s.forecasts){
      if(!Array.isArray(cut)||cut.length!==6)return false;
      const [seg,t,...masks]=cut;
      if(!nat(seg)||seg>pauses.length||!scalar(t)||t<=prev||t>(pauses[seg]?.t??r.activeMs)+.21)return false;
      const elapsed=t-(pauses[seg-1]?.t||0);
      if(elapsed<69999.79||Math.abs(elapsed-5000*Math.round(elapsed/5000))>.21||
        !masks.some(m=>m>=0)||!masks.every((m,i)=>Number.isInteger(m)&&m>=-1&&m<=127&&
          (m<0||elapsed>=([70,80,90,120][i]*1000)-.21)))return false;
      prev=t;
    }
    const x=s.trial;
    if(x===undefined)return !runs.length;
    const label=k=>typeof k==='string'&&k.length>=1&&k.length<=2&&!/\s/.test(k)&&[...k].every(printable);
    return s.experiments&&!!r.config.adapt&&['mix','words'].includes(r.config.style)&&
      keys(x,['train','control','dose','method','before','words','seen','background','protectDays'])&&label(x.train)&&label(x.control)&&
      (!Object.hasOwn(x,'protectDays')||x.protectDays===7&&x.train.length===2)&&
      x.train.length===x.control.length&&![...x.train].some(k=>x.control.includes(k))&&
      [1,2].includes(x.dose)&&['familiar','varied'].includes(x.method)&&Array.isArray(x.words)&&x.words.length===x.dose&&
      x.words.every(w=>typeof w==='string'&&w.length<=2048&&[...w].every(printable)&&w.includes(x.train)&&!w.includes(x.control))&&
      Array.isArray(x.before)&&x.before.length===2&&x.before.every(baseline)&&
      (x.background===undefined||baseline(x.background))&&new Set(x.words).size===x.dose&&
      Array.isArray(x.seen)&&x.seen.length===x.dose&&x.seen.every(nat)&&runs.length<=x.dose&&
      runs.every((g,i)=>g.focus===x.train&&g.text===x.words[i]&&g.layer==='stage'&&g.why==='проверка');
  }
  return {strategies,features,decision,valid,study};
})(typeof module!=='undefined'&&module.exports?require('./purpose.js'):Purpose);
if(typeof module!=='undefined'&&module.exports)module.exports=Protocol;
