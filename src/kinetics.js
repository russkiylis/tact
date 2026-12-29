/* Измерения из журнала нажатий. Единица анализа — позиция образца,
   а не число повторных попыток на ней. Движения пальцев только по схеме. */
const Kinetics=((T,H,X,B)=>{
  const tags={ahead:'Следующий знак',echo:'Предыдущий знак',neighbor:'Соседняя клавиша',
    mirror:'Зеркало',row:'Другой ряд того же пальца',back:'При возврате',order:'Порядок букв',
    shift:'Регистр или Shift',unknown:'Без совпадений'};
  const directions={same:'Та же клавиша',up:'Вверх',down:'Вниз',side:'Вбок',diagonal:'По диагонали'};
  const names={words:'Слова',groups:'Группы',pairs:'Пары',prose:'Текст',code:'Код',other:'Другой материал'};
  const offsets=[-1,-.25,0,.5],memo={en:new Map(),ru:new Map()};
  const valid=r=>!!r?.trace&&r.config.style!=='free'&&r.stop!=='recovered';
  const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
  const mid=(a,q=.5)=>T.quantile(a.filter(Number.isFinite),q);
  const mad=(a,m=mid(a))=>m==null?null:mid(a.filter(Number.isFinite).map(x=>Math.abs(x-m)));
  const pct=(a,b)=>b?100*a/b:null;
  function place(k,lang){
    const cache=memo[lang];
    if(!cache.has(k)){
      const p=T.course.locate(k,lang);
      cache.set(k,{...p,x:p.col+offsets[p.row],hand:p.id<4?'left':p.id<8?'right':null});
    }
    return cache.get(k);
  }
  function near(a,b){
    if(a.row==null||b.row==null||a.key===b.key)return false;
    const vertical=Math.abs(a.row-b.row);
    return vertical===0?Math.abs(a.x-b.x)===1:vertical===1&&Math.abs(a.x-b.x)<=.8;
  }
  function direction(a,b){
    if(a.key===b.key)return 'same';
    if(a.row===b.row)return 'side';
    if(Math.abs(a.x-b.x)>.59)return 'diagonal';
    return a.row>b.row?'up':'down';
  }
  function material(c,word){
    if(T.course.isCode(c.subset))return 'code';
    if(T.course.material(c.subset))return 'prose';
    return B.kind(c,word)||'other';
  }
  const physical=e=>e&&e.code!=='virtual'&&e.code!=='Unidentified'&&!e.code.startsWith('Numpad');
  const printed=k=>!!k&&!/\s/.test(k);
  function mistakes(seq,j,e,lang){
    const v=seq[j],out=[];
    if(e.key===v.want)return out;
    if(v.next&&v.next===e.key)out.push('ahead');
    if(v.prev&&v.prev===e.key)out.push('echo');
    if(physical(e)){
      const a=v.place,b=place(e.key,lang);
      if(near(a,b))out.push('neighbor');
      if(a.row!=null&&b.row!=null){
        if(a.key===b.key)out.push('shift');
        if(a.id===b.id&&a.row!==b.row)out.push('row');
        if(v.back)out.push('back');
        if(X.match([seq[j-1]?.p,{...v.p,e}],1,lang))out.push('mirror');
      }
    }
    if(v.order&&e===v.p.e)out.push('order');
    return out.length?out:['unknown'];
  }
  function inspect(r,points=null){
    if(!r.trace||r.config.style==='free')return [];
    const list=points||H.positions(r),{lang}=r.config,seq=[],fingers=[],clock=[];
    let last=null,group=null,word='',type='';
    for(const p of list){
      const e=p.e,k=e.want,q=place(k,lang),gapless=!!last&&last.p.end.seg===e.seg&&e.dt!=null;
      if(!gapless||e.dt>T.STALL){clock.length=0;fingers.length=0}
      if(group!==p.group){group=p.group;word=group?.text||'';type=material(r.config,word)}
      const inside=!!group&&e.pos<group.pos+word.length;
      const clean=gapless&&!p.bad&&!last.bad&&e.dt<=T.STALL;
      const gap=clean&&last.p.e.up!=null?T.round(e.t-last.p.e.up):null;
      const start=printed(k)&&(!last||!gapless||!printed(last.want)||group?.pos===e.pos);
      const prev=gapless&&last.seg===e.seg&&last.p.group===group&&inside&&printed(last.want)&&printed(k)?last.want:null;
      // Последние 10 завершённых интервалов до текущего нажатия. При ошибке
      // её собственное время исправления попадёт лишь в будущие окна.
      const elapsed=clock.length===11?clock[10]-clock[0]:0;
      const pace=elapsed>0?120000/elapsed:null;
      const v={r,p,i:seq.length,t:e.t,seg:e.seg,want:k,key:e.key,place:q,bad:p.bad,errors:p.errors,
        selected:!!p.focus,word:inside?word:'',type:inside?type:'other',start,prev,next:null,
        after:gapless?last.want:null,dt:gapless?e.dt:null,clean,gap,overlap:gap==null?null:gap<0,
        hold:e.up==null?null:T.round(e.up-e.t),priorHold:gap==null?null:T.round(last.p.e.up-last.p.e.t),
        fix:p.fix,pace,order:false,back:false,move:null,labels:[],attempts:[]};
      if(prev)last.next=k;
      // Даже если подход оборвался на текущем промахе, продолжение
      // уже было видно на экране. За границу группы не заглядываем.
      const next=inside?word[e.pos-group.pos+1]:null;
      if(printed(k)&&printed(next))v.next=next;
      if(q.row!=null&&physical(e)){
        const a=fingers[q.id];
        if(a&&e.t-a.t<=T.STALL){
          const skip=seq.length-a.i-1;
          v.back=a.place.row!==2&&q.row===2;
          v.move={from:a.want,to:k,id:q.id,span:T.round(e.t-a.t),skip,dir:direction(a.place,q),
            back:v.back,route:a.p.group===group&&skip<=3?group?.text.slice(a.p.e.pos-group.pos,e.pos-group.pos+1):null,
            selected:a.selected||v.selected||skip>0&&seq.slice(a.i+1).some(x=>x.selected),fromPos:a.p.e.pos};
        }
        fingers[q.id]=p.bad?null:v;
      }
      // После ошибки физическая позиция обеих рук неизвестна.
      if(p.bad||!physical(e))fingers.length=0;
      if(p.end.seg!==e.seg||p.end.t-e.t>T.STALL)clock.length=0;
      if(p.end.key===k){clock.push(p.end.t);if(clock.length>11)clock.shift()}
      seq.push(v);last=v;
    }
    for(let j=0;j<seq.length;j++){
      const v=seq[j],b=seq[j+1];
      // Режим требует исправления. Смотрим на две первые попытки, даже
      // когда между ними были повторные нажатия на одной позиции.
      if(v.bad&&v.next&&b?.bad&&v.seg===b.seg&&v.key===b.want&&b.key===v.want)v.order=b.order=true;
      if(!v.bad)continue;
      for(let n=0;n<v.errors;n++){
        const e=r.trace.keys[v.p.i+n];
        v.attempts.push(mistakes(seq,j,e,lang));
      }
      v.labels=v.attempts[0]||[];
    }
    return seq;
  }
  const eligible=(v,mode='plain')=>mode==='all'||v.selected===(mode==='selected');
  function split(items,get){
    const map=new Map();
    for(const v of items){
      const k=get(v);if(k==null)continue;
      if(!map.has(k))map.set(k,[]);map.get(k).push(v);
    }
    return map;
  }
  function describe(items){
    const valid=items.filter(v=>v.clean),gaps=valid.filter(v=>v.gap!=null),dts=valid.map(v=>v.dt);
    const failed=items.filter(v=>v.bad);
    return {n:items.length,bad:failed.length,errors:failed.reduce((s,v)=>s+v.errors,0),timed:valid.length,
      median:mid(dts),p90:mid(dts,.9),mad:mad(dts),hold:mid(valid.map(v=>v.hold)),
      before:mid(gaps.map(v=>v.priorHold)),gap:mid(gaps.map(v=>v.gap)),gapN:gaps.length,
      overlap:gaps.filter(v=>v.overlap).length,fix:mid(failed.map(v=>v.fix)),stalls:items.filter(v=>v.dt>T.STALL).length};
  }
  // Событие A→S сравнивается по следующему символу при том же требуемом A.
  // Пробел на конце группы не является контрольной буквой.
  function contrasts(items,by='next'){
    const pools=split(items.filter(x=>printed(x.want)&&printed(x[by])),v=>v.want+'\0'+v.type);
    const out=[];
    for(const pool of pools.values()){
      const counts=new Map(),miss=new Map(),matched=new Map();
      for(const v of pool){
        const x=v[by];
        counts.set(x,(counts.get(x)||0)+1);
        if(!v.bad)continue;
        miss.set(v.key,(miss.get(v.key)||0)+1);
        if(x===v.key)matched.set(x,(matched.get(x)||0)+1);
      }
      for(const [key,hits] of matched){
        const {want,type}=pool[0],n=counts.get(key),control=pool.length-n,other=miss.get(key)-hits;
        const delta=control?hits/n-other/control:null;
        out.push({key,want,type,n,hits,other,control,delta,by,label:by==='next'?want+key:key+want,
          ready:n>=8&&control>=8&&hits>=2&&delta>=.04});
      }
    }
    return out.sort((a,b)=>+b.ready-+a.ready||b.hits-a.hits||b.delta-a.delta);
  }
  function paths(items,mode='plain'){
    const moves=items.filter(x=>x.move&&(mode==='all'||x.move.selected===(mode==='selected')));
    const out=[];
    for(const [k,row] of split(moves,v=>v.move.from+v.move.to)){
      const m=row[0].move;
      const summary=a=>({n:a.length,bad:a.filter(v=>v.bad).length,span:mid(a.filter(v=>!v.bad).map(v=>v.move.span))});
      const routes=[...split(row,v=>v.move.route).entries()].map(([label,a])=>({label,...summary(a)}))
        .sort((a,b)=>b.bad-a.bad||b.n-a.n);
      out.push({label:k,from:m.from,to:m.to,id:m.id,dir:m.dir,back:m.back,...summary(row),routes,
        skip:mid(row.map(v=>v.move.skip)),direct:summary(row.filter(v=>!v.move.skip)),
        spaced:summary(row.filter(v=>v.move.skip)),late:summary(row.filter(v=>v.move.skip>=2))});
    }
    return out.sort((a,b)=>b.bad-a.bad||b.n-a.n);
  }
  function bands(items,width=5){
    const available=items.filter(v=>printed(v.want)&&Number.isFinite(v.pace)&&v.pace>0);
    const list=[...split(available,v=>Math.min(150,Math.floor(v.pace/width)*width))].map(([from,p])=>{
      const bad=p.filter(v=>v.bad).length,n=p.length;
      const rate=(n-bad)/n,z=1.96,den=1+z*z/n,center=(rate+z*z/(2*n))/den;
      const d=z*Math.sqrt(rate*(1-rate)/n+z*z/(4*n*n))/den;
      return {from,to:from>=150?null:from+width,n,bad,accuracy:rate*100,low:(center-d)*100,high:(center+d)*100};
    }).sort((a,b)=>a.from-b.from);
    const enough=list.filter(b=>b.n>=30),ranges=[];
    for(const b of enough.filter(b=>b.accuracy>=95)){
      const end=ranges.at(-1);
      if(end&&end.to===b.from){end.to=b.to;end.n+=b.n}
      else ranges.push({from:b.from,to:b.to,n:b.n});
    }
    ranges.sort((a,b)=>b.n-a.n);
    return {list,count:available.length,reference:ranges[0]||null};
  }
  // Непересекающиеся отрезки: вход в цель, исправление на ней и
  // замедленные следующие входы. Счёт ведётся один раз на временной оси.
  function ledger(seq,mode='plain',details=false){
    const buckets=new Map(),events=[];
    let missing=0,unfinished=0,interruptions=0;
    const fresh=k=>({key:k,approach:0,repair:0,after:0,delay:0,stall:0,total:0,bad:0,first:0});
    function take(k){if(!buckets.has(k))buckets.set(k,fresh(k));return buckets.get(k)}
    for(const list of seq){
      const clean=list.filter(v=>v.clean&&!v.selected),flat=new Map();
      const cls=v=>!printed(v.want)?'separator':v.start?'start':'inside';
      const type=v=>cls(v)+':'+v.type;
      for(const f of [cls,type])for(const [k,a] of split(clean,f))if(a.length>=12)flat.set(k,mid(a.map(v=>v.dt)));
      let echo=null;
      for(const v of list){
        if(!eligible(v,mode)){echo=null;continue}
        const item=take(v.want);
        item.first++;
        if(v.bad)item.bad++;
        if(v.dt==null)echo=null;
        const baseline=flat.get(type(v))??flat.get(cls(v));
        const log=(dest,kind,amount)=>{
          if(!(amount>0))return;
          dest[kind]+=amount;dest.total+=amount;
          if(details)events.push({id:v.r.sessionId,pos:v.p.e.pos,i:v.p.i,source:dest.key,kind,ms:T.round(amount)});
        };
        if(v.dt!=null&&baseline==null)missing++;
        if(v.dt!=null&&baseline!=null){
          const extra=Math.max(0,v.dt-baseline);
          if(v.dt>T.STALL){log(item,'stall',extra);interruptions++;echo=null}
          else if(v.bad)log(item,'approach',extra);
          else if(echo&&echo.seg===v.seg&&v.i-echo.i<=3&&extra>0)log(take(echo.want),'after',extra);
          else{log(item,'delay',extra);echo=null}
        }
        if(v.bad){
          if(v.fix!=null)log(item,'repair',v.fix);
          else unfinished++;
          echo=v.fix!=null?v:null;
        }else if(echo&&(v.i-echo.i>=3||baseline==null))echo=null;
      }
    }
    const total=fresh('');
    const rows=[...buckets.values()].sort((a,b)=>b.total-a.total);
    for(const item of rows)for(const k of Object.keys(total))if(k!=='key'){
      total[k]+=item[k];item[k]=T.round(item[k]);
    }
    for(const k of Object.keys(total))if(k!=='key')total[k]=T.round(total[k]);
    return {rows,total,missing,unfinished,interruptions,...(details?{events}:{})};
  }
  const fields=(v,n=0)=>({signs:v.attempts[n]||[],wpmBefore:v.pace==null?null:T.round(v.pace),
    previousHold:v.priorHold,gap:v.gap,overlap:v.overlap,after:v.after,next:v.next,
    finger:v.place.id??null,fingerMove:v.move});
  return {inspect,valid,place,near,direction,printed,material,eligible,describe,split,contrasts,paths,bands,ledger,
    mean,mid,mad,pct,tags,directions,names,fields};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./chronicle.js'):Chronicle,
   typeof module!=='undefined'&&module.exports?require('./mirror.js'):Mirror,
   typeof module!=='undefined'&&module.exports?require('./material.js'):Material);
if(typeof module!=='undefined'&&module.exports)module.exports=Kinetics;
