/* Кандидат в зеркальную ошибку описывает клавиши. Движение руки может подтвердить
   только человек. Для каждой пары сравниваем одну и ту же замену на той же цели. */
const Mirror=((T,H)=>{
  const limits={first:8,control:8,hits:3,delta:.10,clean:8,days:28};
  const notes={paired:'Сработал парный палец',drift:'Сдвинулась кисть',other:'Другая причина'};
  const places={en:new Map(),ru:new Map()};
  // 10 основных колонок каждого ряда. У цифр нулевой столбец занят клавишей слева от 1.
  const codes=['Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0',
    'KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP',
    'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon',
    'KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash'];
  for(const lang of ['en','ru']){
    for(const [row,line] of codes.entries()){
      const offset=row===0?1:0,keys=T.course.rows[lang][row],upper=T.course.raised[lang][row];
      line.split(' ').forEach((code,col)=>{
        const key=keys[col+offset],at=T.course.locate(key,lang);
        const item={key,row,col,code,id:at.id,mirror:keys[9-col+offset]};
        places[lang].set(key,item);
        places[lang].set(upper[col+offset],item);
      });
    }
  }
  const locate=(lang,key)=>places[lang]?.get(key);
  function physical(e,map){
    if(e.code==='virtual'||e.code.startsWith('Numpad')||e.code==='Unidentified')return false;
    const m=map.get(e.key);
    return !m||e.code===m.code||e.code===e.key;
  }
  function trial(prev,p,lang){
    if(!prev||prev.bad||prev.group!==p.group)return null;
    const a=prev.e,b=p.e,map=places[lang];
    if(!map||a.seg!==b.seg||b.dt==null||b.dt>T.STALL||!physical(a,map)||!physical(b,map))return null;
    const from=map.get(a.want),goal=map.get(b.want);
    if(!from||!goal||(from.col<5)===(goal.col<5))return null;
    // Когда нужен парный палец, переход годится для фона другой пары,
    // но его собственное зеркало не проверяем. Например, правильное S → L.
    const eligible=from.id+goal.id!==7;
    const hit=eligible&&map.get(b.key)?.key===from.mirror;
    return {label:a.want+b.want,source:from.key,target:b.want,mirror:from.mirror,comparison:b.want,
      actual:map.get(b.key)?.key||b.key,eligible,hit};
  }
  // Отдельная гипотеза. На месте самой цели нажато её зеркало другой рукой.
  // Фон — та же фактическая клавиша на прочих целях этой руки в этом ряду.
  function direct(p,lang){
    if(!p)return null;
    const b=p.e,map=places[lang],goal=map?.get(b.want);
    if(!goal||!physical(b,map))return null;
    const actual=map.get(b.key)?.key||b.key;
    return {label:b.want,source:goal.key,target:b.want,mirror:goal.mirror,actual,
      comparison:'@'+goal.row+(goal.col<5?'L':'R'),eligible:true,hit:actual===goal.mirror};
  }
  function match(list,pos,lang){
    const p=list[pos];
    if(!p)return null;
    const a=trial(list[pos-1],p,lang);
    if(a?.hit)return a;
    const b=direct(p,lang);
    return b?.hit?b:null;
  }
  function validNotes(r){
    if(r.mirrorNotes===undefined)return true;
    const o=r.mirrorNotes;
    if(!r.trace||r.config.style==='free'||!o||typeof o!=='object'||Array.isArray(o))return false;
    const list=H.positions(r);
    return Object.entries(o).every(([pos,note])=>/^(0|[1-9][0-9]{0,8})$/.test(pos)&&Number(pos)<list.length&&
      typeof note==='string'&&Object.hasOwn(notes,note)&&match(list,Number(pos),r.config.lang));
  }
  function bucket(){
    return {n:0,actual:new Map()};
  }
  function addCount(bucket,actual){
    bucket.n++;
    bucket.actual.set(actual,(bucket.actual.get(actual)||0)+1);
  }
  // У каждой цели свой фон. Из него вычитаются все варианты регистра исходной клавиши.
  function pool(detail=false){return {bins:new Map(),goals:new Map(),sides:new Map(),scopeHits:{plain:0,extra:0},detail,covered:0,selected:0,mode:'plain'}}
  function add(out,r,list,mode='plain'){
    if(!r.trace||r.config.style==='free')return out;
    out.covered++;out.mode=mode;
    if(mode!=='plain')out.selected+=r.trace.groups.filter(g=>g.why==='зеркало'&&g.focus).length;
    for(let j=0;j<list.length;j++){
      const p=list[j];
      const part=p.focus?'extra':'plain';
      if(out.detail&&p.bad&&match(list,j,r.config.lang))out.scopeHits[part]++;
      if(mode!=='all'&&part!==mode)continue;
      const one=direct(p,r.config.lang);
      if(!one)continue;
      if(!out.sides.has(one.source))out.sides.set(one.source,bucket());
      addCount(out.sides.get(one.source),one.actual);
      record(out,r,p,one);
      const x=trial(list[j-1],p,r.config.lang);
      if(x)record(out,r,p,x);
    }
    return out;
  }
  function record(out,r,p,x){
    if(!out.goals.has(x.comparison))out.goals.set(x.comparison,{...bucket(),bySource:new Map()});
    const goal=out.goals.get(x.comparison);
    if(!goal.bySource.has(x.source))goal.bySource.set(x.source,bucket());
    addCount(goal,x.actual);addCount(goal.bySource.get(x.source),x.actual);
    if(!x.eligible)return;
    if(!out.bins.has(x.label))out.bins.set(x.label,{label:x.label,source:x.source,target:x.target,mirror:x.mirror,
      comparison:x.comparison,first:0,hits:0,support:0,confirmed:0,drift:0,other:0,tail:0,events:[]});
    const bin=out.bins.get(x.label);
    bin.first++;
    if(!x.hit){bin.tail++;return}
    const note=r.mirrorNotes?.[p.e.pos]||'';
    bin.hits++;
    if(note==='drift'||note==='other'){bin[note]++;bin.tail++}
    else{bin.support++;bin.tail=0;if(note==='paired')bin.confirmed++}
    if(out.detail)bin.events.push({r,p,note});
  }
  function collect(rows,mode='plain',detail=false){
    const out=pool(detail);
    for(const r of rows.slice().sort((a,b)=>a.startedAt.localeCompare(b.startedAt))){
      if(r.trace&&r.config.style!=='free')add(out,r,H.positions(r),mode);
    }
    return out;
  }
  function control(out,x){
    const total=out?.goals.get(x.comparison),origin=total?.bySource.get(x.source);
    return {n:(total?.n||0)-(origin?.n||0),
      hits:(total?.actual.get(x.mirror)||0)-(origin?.actual.get(x.mirror)||0)};
  }
  function assess(v){
    const rate=v.hits/v.first,base=v.control?v.controlHits/v.control:null;
    const delta=base===null?null:rate-base;
    const ready=v.first>=limits.first&&v.control>=limits.control;
    const excess=base===null?0:v.support/v.first-base;
    // Порог для подбора — эвристика. Изменение доли не доказывает причину.
    const signal=ready&&v.support>=limits.hits&&excess+1e-12>=limits.delta&&v.tail<limits.clean;
    return {...v,rate,base,delta,ready,signal,excess};
  }
  function report(out){
    const empty=()=>({first:0,hits:0,support:0,pairs:new Map()});
    const transitions=empty(),direct=empty();
    for(const v of out.bins.values()){
      const b=control(out,v),d=v.label.length===1?direct:transitions;
      d.first+=v.first;d.hits+=v.hits;d.support+=v.support;
      const item=assess({...v,control:b.n,controlHits:b.hits});
      if(out.mode!=='plain')item.signal=false;
      d.pairs.set(v.label,item);
    }
    // Два признака взаимоисключающие. Зеркало предыдущей находится на стороне
    // цели, собственное зеркало цели — на противоположной.
    return {...transitions,direct,sides:out.sides,allHits:transitions.hits+direct.hits,
      covered:out.covered,selected:out.selected,scopeHits:out.detail?out.scopeHits:null};
  }
  function measure(rows,mode='plain'){return report(collect(rows,mode,true))}
  // Архив агрегирован один раз. Свежий отрезок добавляется к нему заново, без двойного учёта.
  function signals(seed,live){
    if(seed&&seed.mode!=='plain')seed=null;
    if(live&&live.mode!=='plain')live=null;
    const out=new Map(),labels=new Set([...(seed?.bins.keys()||[]),...(live?.bins.keys()||[])]);
    for(const label of labels){
      const past=seed?.bins.get(label),now=live?.bins.get(label),item=now||past;
      const support=(past?.support||0)+(now?.support||0);
      if(support<limits.hits)continue;
      const a=control(seed,item),b=control(live,item);
      const v=assess({label,mirror:item.mirror,support,
        first:(past?.first||0)+(now?.first||0),hits:(past?.hits||0)+(now?.hits||0),
        tail:(now?.tail||0)+(now?.support?0:past?.tail||0),control:a.n+b.n,controlHits:a.hits+b.hits});
      if(v.signal)out.set(label,v);
    }
    return out;
  }
  // Бонус накладывается на исходные оценки только при ранжировании и не накапливается.
  function prioritize(base,signals){
    const result=new Map(base);
    for(const [label,mirror] of signals){
      const old=base.get(label),bonus=Math.min(.85,.20+mirror.excess*1.5);
      const score=Math.max(old?.score||0,.25)+bonus;
      result.set(label,{...old,label,score,mirror,ordinary:true,review:false,wrong:true,
        confusedWith:mirror.mirror,first:old?.first??mirror.first,bad:old?.bad??mirror.hits});
    }
    return result;
  }
  return {locate,trial,direct,match,validNotes,pool,add,collect,measure,report,signals,prioritize,notes,limits};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./chronicle.js'):Chronicle);
if(typeof module!=='undefined'&&module.exports)module.exports=Mirror;
