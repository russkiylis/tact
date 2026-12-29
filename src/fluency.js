/* История слов и карта движений. Знакомство считается в момент показа
   уже набранной цели. Чужое будущее не превращает первую встречу в повтор. */
const Fluency=((T,K,M)=>{
  const states=[
    ['few','Мало данных'],['hard','Повторяется трудность'],['variable','Нестабильно'],
    ['familiar','Знакомый контекст'],['steady','В разных условиях'],['retained','После перерыва']
  ];
  const hits=a=>a.reduce((s,v)=>s+(v.bad?1:0),0);
  function unique(rows){
    const d=new Map();
    for(const r of rows){
      const prev=d.get(r.sessionId);
      if(!prev||(r.updatedAt||r.endedAt)>(prev.updatedAt||prev.endedAt))d.set(r.sessionId,r);
    }
    return [...d.values()].sort((a,b)=>a.startedAt.localeCompare(b.startedAt)||a.sessionId.localeCompare(b.sessionId));
  }
  function units(r,seq,visits=new Map()){
    const day=M.dayKey(r.startedAt),start=Date.parse(r.startedAt),all=[];
    const tokens=T.course.material(r.config.subset);
    const last=r.trace.keys.at(-1);
    const type=k=>!K.printed(k)?0:/[0-9a-z_а-яё]/iu.test(k)?1:2;
    const byType=new Map(),byZone=new Map();
    for(const v of seq){
      v.day=day;v.zone=!K.printed(v.want)?'space':v.start?'start':'body';
      v.phase=v.t<(r.activeMs||last?.t)/2?'begin':'end';
      if(!v.clean||v.selected)continue;
      for(const [map,key] of [[byZone,v.zone],[byType,v.type+v.zone]]){
        if(!map.has(key))map.set(key,[]);
        map.get(key).push(v.dt);
      }
    }
    for(const map of [byZone,byType])for(const [k,a] of map)map.set(k,a.length>=12?K.mid(a):null);
    for(const v of seq){
      v.ref=byType.get(v.type+v.zone)||byZone.get(v.zone)||null;
      v.ratio=v.ref&&v.clean?v.dt/v.ref:null;
    }
    let from=0;
    while(from<seq.length){
      const a=seq[from],g=a.p.group;
      if(!g||!a.word||!K.printed(a.want)){from++;continue}
      let to=from+1;
      while(to<seq.length&&seq[to].p.group===g&&seq[to].word&&K.printed(seq[to].want)&&
        (!tokens||type(seq[to].want)===type(a.want)))to++;
      const offset=a.p.e.pos-g.pos;
      let end=offset;
      while(end<g.text.length&&K.printed(g.text[end])&&(!tokens||type(g.text[end])===type(a.want)))end++;
      const token=g.text.slice(offset,end),key=token;
      const prev=visits.get(key),items=seq.slice(from,to),z=items.at(-1);
      const complete=to-from===token.length&&z.p.end.key===z.want&&a.seg===z.p.end.seg&&
        (offset===0||!K.printed(g.text[offset-1])||tokens&&type(g.text[offset-1])!==type(a.want));
      const seen=prev?.count||0,at=start+a.p.e.wall;
      const unit={token,type:a.type,day,at,seen,prior:prev?.last??null,gapDays:prev?(Date.parse(day)-Date.parse(prev.day))/86400000:null,
        selected:a.selected,complete,n:items.length,bad:hits(items),id:r.sessionId,pos:a.p.e.pos,i:a.p.i,
        duration:complete?T.round(z.p.end.t-a.t):null,ms:complete?K.mid(items.slice(1).filter(x=>x.clean).map(x=>x.dt)):null};
      for(const v of items){
        v.token=token;v.offset=v.i-a.i;v.seen=seen;v.novel=!seen;v.complete=complete;v.priorAt=unit.prior;
      }
      all.push(unit);
      if(complete)visits.set(key,{count:seen+1,day,last:at});
      // В длинном задании генератор выбирает целую строку, иногда несколько
      // строк кода. У неё своя история поверх истории отдельных лексем.
      if(tokens&&offset===0&&token.length!==g.text.length){
        const tail=seq[from+g.text.length-1];
        if(tail?.p.group===g&&tail.p.end.key===tail.want&&tail.p.end.seg===a.seg)
          visits.set(g.text,{count:(visits.get(g.text)?.count||0)+1,day,last:at});
      }
      from=to;
    }
    return all;
  }
  // Для давних подходов достаточно последнего момента и числа встреч
  // каждого слова. Полные списки событий не удерживаем в кэше.
  const past=new WeakMap();
  function remember(r,visits){
    if(!past.has(r)){
      const once=new Map();
      units(r,K.inspect(r),once);
      past.set(r,once);
    }
    for(const [key,v] of past.get(r))visits.set(key,{...v,count:(visits.get(key)?.count||0)+v.count});
    return visits;
  }
  function data(rows,history=rows,mode='plain'){
    const shown=unique(rows).filter(K.valid),ids=new Set(shown.map(r=>r.sessionId));
    const visits=new Map(),seqs=[],words=[],sessions=[],latest=shown.at(-1);
    const ref=shown[0],usable=r=>!!latest&&K.valid(r)&&r.config.lang===ref.config.lang&&r.technique===ref.technique&&
      (r.startedAt<latest.startedAt||r.startedAt===latest.startedAt&&r.sessionId<=latest.sessionId);
    const records=unique(history.concat(shown)).filter(usable);
    for(const r of records){
      if(!ids.has(r.sessionId)){remember(r,visits);continue}
      const seq=K.inspect(r),groups=units(r,seq,visits);
      seqs.push(seq);sessions.push(r);
      for(const g of groups)if(K.eligible(g,mode))words.push(g);
    }
    return {sessions,seqs,words,visits,mode,items:seqs.flat().filter(v=>K.eligible(v,mode)),
      total:rows.length,traced:seqs.length,known:records.length};
  }
  function lexicon(units){
    const out=[];
    for(const [token,rows] of K.split(units.filter(x=>x.complete),v=>v.token)){
      const a=rows[0],b=rows.at(-1);
      const days=K.split(rows,v=>v.day);
      out.push({token,type:b.type,shown:rows.length,visits:b.seen+1,days:days.size,
        first:a.seen===0?a:null,earliest:a,last:b,initial:K.mid(rows.filter(v=>!v.seen).map(v=>v.ms)),
        recent:K.mid(rows.slice(-3).map(v=>v.ms)),bad:rows.filter(v=>v.bad).length,
        later:rows.find(v=>v.gapDays>=1)||null,rows});
    }
    return out.sort((a,b)=>b.shown-a.shown||b.bad-a.bad||b.last.at-a.last.at);
  }
  function movement(v,width,seq){
    const i=v.i;
    if(i+1<width)return null;
    if(width===1)return {...v,label:v.want,source:v,ms:v.clean?v.dt:null};
    const a=seq[i-width+1];
    if(a.seg!==v.seg)return null;
    let label='',clean=true,base=0;
    for(let j=i-width+1;j<=i;j++){
      const b=seq[j];
      if(b.selected!==v.selected)return null;
      if(b.bad||j>i-width+1&&!b.clean)clean=false;
      if(j>i-width+1)base=b.ref&&base!=null?base+b.ref:null;
      label+=b.want;
    }
    const ms=clean?T.round(v.t-a.t):null;
    return {label,source:v,day:v.day,phase:v.phase,r:v.r,token:v.token,type:v.type,novel:v.novel,ms,
      ratio:ms!=null&&base?ms/base:null,bad:v.bad,selected:v.selected,
      prev:a.prev,next:v.next,seen:v.seen,complete:v.complete};
  }
  function collect(d,width=1,filter=''){
    const map=new Map();
    if(!Number.isInteger(width)||width<1||width>5)return map;
    for(const seq of d.seqs)for(const v of seq){
      if(!K.eligible(v,d.mode)||filter&&filter.at(-1)!==v.want)continue;
      const x=movement(v,width,seq);
      if(!x||!x.label.trim()&&x.label.length>1||filter&&filter!==x.label)continue;
      if(!map.has(x.label))map.set(x.label,[]);
      map.get(x.label).push(x);
    }
    return map;
  }
  function mini(a){
    const ms=a.map(v=>v.ms).filter(Number.isFinite);
    return {n:a.length,bad:hits(a),timed:ms.length,ms:K.mid(ms),p90:K.mid(ms,.9)};
  }
  function grade(label,arr){
    const raw=mini(arr),{n,bad,timed,ms,p90}=raw,threshold=label.length===1?8:5;
    const dt=arr.map(x=>x.ms).filter(Number.isFinite);
    const rel=arr.map(x=>x.ratio).filter(Number.isFinite);
    const ratio=K.mid(rel.map(v=>v*100)),noise=K.mad(dt,ms);
    const contexts=new Set(arr.filter(v=>v.complete&&v.token).map(v=>v.token));
    const starts=mini(arr.filter(v=>v.phase==='begin')),ends=mini(arr.filter(v=>v.phase==='end'));
    const hidden=mini(arr.filter(v=>!v.r.hintsUsed)),visible=mini(arr.filter(v=>v.r.hintsUsed));
    const fresh=mini(arr.filter(v=>v.novel&&v.complete)),seen=mini(arr.filter(v=>v.seen>0&&v.complete));
    const days=[...K.split(arr,v=>v.day)].map(([day,a],i)=>({day,...mini(a),ordinary:a.every(v=>!v.selected)}));
    const neighbours=new Set(arr.map(v=>(v.prev||' ')+(v.next||' ')));
    const checks=arr.every(v=>!v.selected)&&arr.every(v=>!['probe','pairs','exact'].includes(v.r.config.style));
    const troublesome=bad>=2&&bad/n>=.075||rel.length>=threshold&&ratio>125;
    const stable=n>=threshold&&timed>=threshold&&ms>0&&bad/n<=.05&&noise/ms<=.35&&p90/ms<=1.90;
    const variety=contexts.size>=3&&neighbours.size>=2;
    const ok=v=>v.n>=3&&v.bad/v.n<=.1;
    const across=ok(starts)&&ok(ends);
    const last=days.at(-1);
    const breakDays=last&&days.length>1?(Date.parse(last.day)-Date.parse(days.at(-2).day))/86400000:0;
    const prior=days.length>1?mini(arr.filter(v=>v.day!==last.day)):null;
    const kept=breakDays>=3&&ok(last)&&last.timed>=3&&prior.timed>=3&&ok(prior)&&last.ms<=prior.ms*1.2;
    let state=0;
    if(n>=threshold){
      if(troublesome)state=1;
      else if(timed>=threshold){
        if(!stable)state=2;
        else if(!checks||!variety||!across||!ok(fresh))state=3;
        else state=kept&&ok(hidden)?5:4;
      }
    }
    return {label,...raw,state,ratio,mad:noise,contexts:contexts.size,neighbours:neighbours.size,
      checks,stable,variety,across,hidden,visible,starts,ends,fresh,seen,days,breakDays,prior};
  }
  function grades(d,width=1,filter=''){
    return [...collect(d,width,filter)].map(([label,v])=>grade(label,v));
  }
  // Различаем начало слова, работу внутри него, отдельные пары и группы.
  function entries(items){
    const out=[];
    for(const [type,a] of K.split(items.filter(v=>v.start&&v.after===' '),v=>v.type)){
      for(const [key,v] of K.split(a,x=>x.want)){
        const other=a.filter(x=>x.want!==key),here=K.describe(v),base=K.describe(other);
        const gap=here.gap!=null&&base.gap!=null?here.gap-base.gap:null;
        out.push({type,key,here,base,gap});
      }
    }
    return out.sort((a,b)=>(b.gap||0)-(a.gap||0));
  }
  return {unique,units,remember,data,lexicon,states,mini,movement,grade,collect,grades,entries};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./kinetics.js'):Kinetics,
   typeof module!=='undefined'&&module.exports?require('./metrics.js'):Metrics);
if(typeof module!=='undefined'&&module.exports)module.exports=Fluency;
