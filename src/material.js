/* Сопоставляем введённые позиции внутри одной начатой группы.
   Время поиска первой клавиши после пробела в ритм слова не входит. */
const Material=((T,H)=>{
  const types=['words','groups','pairs'],names={words:'Слова',groups:'Группы',pairs:'Отдельные пары'};
  const cache=new Map();
  function dictionary(c){
    const key=c.lang+'/'+c.subset;
    if(!cache.has(key))cache.set(key,new Set(T.words(c.lang,c.subset)));
    return cache.get(key);
  }
  const eligible=c=>!T.course.material(c.subset)&&!['free','exact'].includes(c.style);
  function kind(c,text){
    if(!eligible(c)||!text)return null;
    if(c.style==='words')return 'words';
    if(text.length===2)return 'pairs';
    return text.length>=3?(dictionary(c).has(text)?'words':'groups'):null;
  }
  const bucket=()=>({groups:0,first:0,bad:0,errors:0,ms:[],pairs:{}});
  const empty=()=>({covered:0,reasons:{},words:bucket(),groups:bucket(),pairs:bucket()});
  function add(result,c,positions,mode='ordinary',length=0){
    if(!eligible(c))return result;
    let prev=null,group=null,item=null,seen=false;
    for(const p of positions){
      const {e,group:g}=p;
      if(g&&g!==group){
        group=g;seen=true;
        if(g.focus&&e.pos===g.pos)result.reasons[g.why]=(result.reasons[g.why]||0)+1;
        const type=kind(c,g.text);
        item=type&&(!length||g.text.length===length)&&(mode==='all'||!!g.focus===(mode==='selected'))?result[type]:null;
        if(item&&e.pos===g.pos)item.groups++;
      }
      if(!item||!g||e.pos>=g.pos+g.text.length){prev=null;continue}
      item.first++;item.bad+=Number(p.bad);item.errors+=p.errors;
      if(prev&&prev.group===g&&prev.end.seg===e.seg){
        const edge=item.pairs[prev.e.want+e.want]??={first:0,bad:0,ms:[]};
        edge.first++;edge.bad+=Number(p.bad);
        if(!p.bad&&!prev.bad&&e.dt!=null&&e.dt<=T.STALL){
          edge.ms.push(e.dt);item.ms.push(e.dt);
        }
      }
      prev=p;
    }
    if(seen)result.covered++;
    return result;
  }
  function sample(rows,mode='ordinary',length=0){
    const result=empty();
    for(const r of rows)if(r.trace?.groups.length&&eligible(r.config))add(result,r.config,H.positions(r),mode,length);
    return result;
  }
  function compare(s){
    const words=s.words,groups=s.groups;
    const speed=v=>v.ms.length>=24?T.quantile(v.ms):null;
    const word=speed(words),group=speed(groups);
    const enough=types.slice(0,2).every(k=>s[k].first>=40&&s[k].groups>=10)&&word>0&&group>0;
    const gap=enough?groups.bad/groups.first-words.bad/words.first:null;
    const ratio=enough?group/word:null;
    // Отличие общего состава даёт повод проверить ту же пару в другом окружении.
    // Оно не включает штраф за конкретную клавишу.
    let harder=null;
    if(enough){
      const g=ratio>=1.2||gap>=.04,w=ratio<=1/1.2||gap<=-.04;
      if(w!==g)harder=g?'groups':'words';
    }
    const matched=[];
    for(const [label,left] of Object.entries(words.pairs)){
      const right=groups.pairs[label];
      if(!right||Math.min(left.ms.length,right.ms.length)<T.MIN_N)continue;
      const a=T.quantile(left.ms),b=T.quantile(right.ms);
      matched.push({label,word:a,group:b,wordN:left.ms.length,groupN:right.ms.length,delta:T.round(b-a)});
    }
    matched.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||a.label.localeCompare(b.label));
    return {ratio,gap,harder,matched};
  }
  return {types,names,kind,eligible,dictionary,empty,add,sample,compare};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./chronicle.js'):Chronicle);
if(typeof module!=='undefined'&&module.exports)module.exports=Material;
