/* Полезность считается на встроенных материалах. Ни файлы пользователя,
   ни текст в других приложениях в словарь не попадают. */
const Purpose=((T)=>{
  const names={auto:'По этапу',flat:'Равные веса',en:'Английский',ru:'Русский',terminal:'Linux и терминал',
    sql:'SQL',cpp:'C++',qml:'Qt и QML',work:'Разработка',custom:'Своя смесь'};
  const domains=['en','ru','terminal','sql','cpp','qml'],defaults=[3,1,2,2,4,3];
  const seeds={
    en:'the path to the other side a day in the life learning to type with both hands on the table',
    ru:'часть слова остаётся на той же строке просто проверить текст в начале предложения легко',
    cpp:'std::vector<int> std::size_t const auto& value = values.at(i); if (x && y) return item->size();',
    qml:'property bool ready: true signal readyChanged() onClicked: model.next() import QtQuick 2.15',
    terminal:'cd ../src && ls -la | head -n 5 ./build/app --help grep -n word main.cpp ~/work/',
    sql:'SELECT id, name FROM items WHERE count > 0 ORDER BY name; JOIN orders ON orders.id = items.id'
  };
  const cache=new Map();
  const valid=m=>Array.isArray(m)&&m.length===domains.length&&m.every(n=>Number.isInteger(n)&&n>=0&&n<=10)&&m.some(n=>n>0);
  const cleanGoal=goal=>typeof goal==='string'&&Object.hasOwn(names,goal)?goal:'auto';
  function corpus(domain){
    if(cache.has(domain))return cache.get(domain);
    const lang=domain==='ru'?'ru':'en';
    const texts=domain===lang?['words3','patterns','shift','prose','dense'].flatMap(s=>T.course.samples(lang,s)):T.course.samples(lang,domain);
    const counts=new Map(),peak=Array(6).fill(0);
    for(const text of [seeds[domain],...texts]){
      const s=' '+text+' ';
      for(let i=0;i<s.length;i++)for(let len=1;len<=5&&i+len<=s.length;len++){
        const label=s.slice(i,i+len);
        if(!label.trim())continue;
        const n=(counts.get(label)||0)+1;
        counts.set(label,n);peak[len]=Math.max(peak[len],n);
      }
    }
    const set={counts,peak};cache.set(domain,set);return set;
  }
  function profile(c,goal='auto',weights=defaults){
    goal=cleanGoal(goal);
    const domain=goal!=='auto'?goal:c.subset==='extreme'?'work':T.course.isCode(c.subset)?c.subset:c.lang;
    const blend=domain==='custom'?(valid(weights)?weights:defaults):domain==='work'?[1,0,2,2,4,3]:domains.map(x=>+(x===domain));
    const active=domains.map((name,i)=>[name,blend[i]]).filter(([,n])=>n>0);
    const sum=active.reduce((n,[,w])=>n+w,0),scores=new Map();
    function score(label){
      if(!sum||!label.trim()||label.length>5)return .5;
      if(!scores.has(label)){
        const x=active.reduce((s,[domain,w])=>{
          const {counts,peak}=corpus(domain);
          return s+w*Math.log1p(counts.get(label)||0)/Math.log1p(peak[label.length]||1);
        },0);
        scores.set(label,x/sum);
      }
      return scores.get(label);
    }
    const weight=k=>.86+.28*score(k);
    return {goal,domain,title:names[domain],blend:[...blend],score,weight};
  }
  return {domains,defaults,valid,names,cleanGoal,profile,corpus};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt);
if(typeof module!=='undefined'&&module.exports)module.exports=Purpose;
