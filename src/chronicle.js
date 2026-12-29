/* История только внутри упражнения. Все времена в мс относительно первой попытки.
   Исходная статистика v1 остаётся читаемой без расширения trace. */
const Chronicle=((T,Protocol)=>{
  const printable=k=>typeof k==='string'&&/^[\x20-\x7eА-Яа-яЁё№\n]$/u.test(k);
  const tag=k=>typeof k==='string'&&k.length>0&&k.length<=40;
  const actionKinds=['shift','caps','erase','repeat','layout','hintOn','hintOff','outside','tab'];
  const sources=['обычная','выбор','повтор','замена','ошибки','задержка','вручную','проверка','зеркало','охват','контекст'];
  const layers={shared:'Общая память',stage:'Этот этап',live:'Сейчас',coverage:'Карта пар',manual:'Вручную'};
  const diff=(x,y)=>x==null||y==null?null:T.round(x-y);
  class Session extends T.Run{
    constructor(config,limit,hints,id,enabled=true){
      super(config,limit,hints,id);
      this.held=new Map();this.preShift=new Map();
      if(enabled)this.data.trace={version:1,keys:[],groups:[],pauses:[],actions:[]};
    }
    stamp(t){
      return {t:T.round(this.elapsed(t)),wall:T.round(Math.max(0,t-this.origin)),seg:this.data.stats.breaks};
    }
    press(expected,key,code,t,iso,opt={}){
      const pos=this.data.stats.correct,first=this.errorAt===null;
      const answer=super.press(expected,key,code,t,iso),tr=this.data.trace;
      if(!tr||!answer)return answer;
      const at=this.lastPress;
      if(!tr.keys.length){
        for(const [side,down] of this.preShift){
          if(!opt.shift||opt.shiftSide!==side&&opt.shiftSide!=='both')continue;
          // Таймер по-прежнему начинается с первого символа. Shift мог быть нажат чуть раньше.
          const a={t:0,wall:0,seg:0,pos:0,kind:'shift',code:side,preMs:T.round(Math.max(0,at-down)),up:null};
          tr.actions.push(a);this.held.set(side,a);
        }
        this.preShift.clear();
      }
      if(first&&opt.group){
        const g=opt.group;
        const group={pos,text:g.word,focus:g.focus||'',why:g.why||(g.focus?'выбор':'обычная')};
        if(g.focus&&Object.hasOwn(layers,g.layer))group.layer=g.layer;
        if(group.layer&&Object.hasOwn(Protocol.strategies,g.strategy))group.strategy=g.strategy;
        if(group.layer&&g.decision)group.decision=g.decision;
        tr.groups.push(group);
      }
      const hit={pos,...this.stamp(at),want:expected,key,code,dt:answer.dt,up:null,
        shift:!!opt.shift,caps:!!opt.caps};
      if(opt.shiftSide)hit.shiftSide=opt.shiftSide;
      tr.keys.push(hit);
      if(code!=='virtual')this.held.set(code,hit);
      return answer;
    }
    action(kind,code,t,opt={}){
      if(!this.data.trace)return;
      if(this.state==='ready'&&kind==='shift'&&['ShiftLeft','ShiftRight'].includes(code)){
        this.preShift.set(code,t);return;
      }
      if(this.state!=='running'||this.expired(t)||!actionKinds.includes(kind))return;
      const event={...this.stamp(Math.max(this.lastPress??t,t)),pos:this.data.stats.correct,kind,code,up:null};
      if(printable(opt.key))event.key=opt.key;
      if(printable(opt.want))event.want=opt.want;
      this.data.trace.actions.push(event);
      if(['shift','caps','erase','tab'].includes(kind))this.held.set(code,event);
    }
    release(code,t){
      this.preShift.delete(code);
      const item=this.held.get(code);
      if(item&&this.state==='running'&&!this.expired(t)&&t-this.origin+.051>=item.wall){
        item.up=Math.max(item.t,T.round(this.elapsed(t)));
      }
      this.held.delete(code);
      super.release(code,t);
    }
    pause(t,reason='Пауза'){
      if(this.state!=='running')return;
      this.data.trace?.pauses.push({...this.stamp(t),pos:this.data.stats.correct,reason,resume:null});
      super.pause(t);
    }
    resume(t){
      if(this.state==='paused'&&this.data.trace)this.data.trace.pauses.at(-1).resume=T.round(t-this.origin);
      super.resume(t);
    }
    cut(t){this.held.clear();super.cut(t)}
  }
  // Сверяем хронологию с результатом. Никаких догадок о порядке старых событий.
  function valid(r){
    const x=r.trace;
    if(x===undefined)return true;
    if(!x||x.version!==1||![x.keys,x.groups,x.actions,x.pauses].every(Array.isArray)||
        x.keys.length!==r.stats.presses||x.pauses.length!==r.stats.breaks||x.groups.length>r.stats.first)return false;
    const stamp=e=>Number.isSafeInteger(e.pos)&&e.pos>=0&&e.pos<=r.stats.correct&&Number.isInteger(e.seg)&&e.seg>=0&&e.seg<=r.stats.breaks&&
      Number.isFinite(e.t)&&e.t>=0&&e.t<=r.activeMs+.21&&Number.isFinite(e.wall)&&e.wall+.21>=e.t&&e.wall<=r.wallMs+.21;
    const timing=e=>{
      const left=x.pauses[e.seg-1],right=x.pauses[e.seg];
      return stamp(e)&&(!left||left.resume!==null&&left.resume<=e.wall+.21)&&(!right||right.wall+.21>=e.wall)&&
        Math.abs(e.wall-e.t-(left?left.resume-left.t:0))<.31&&
        (e.up===null||Number.isFinite(e.up)&&e.up>=e.t&&e.up<=(right?.t??r.activeMs)+.21);
    };
    for(const [i,p] of x.pauses.entries()){
      if(!stamp(p)||p.seg!==i||typeof p.reason!=='string'||p.reason.length>200||
        (p.resume===null?i!==x.pauses.length-1:!Number.isFinite(p.resume)||p.resume<p.wall||p.resume>r.wallMs+.21)||
        (i&&x.pauses[i-1].resume>p.wall+.21))return false;
    }
    let pos=0,bad=0,retry=false,last=null,idx=0,group=null,focusCount=0,pairAfterError=false;
    const counts={},subs={},picks={},pairs={};
    for(const e of x.keys){
      if(e.pos!==pos||!timing(e)||!printable(e.key)||!printable(e.want)||!tag(e.code)||typeof e.shift!=='boolean'||
         typeof e.caps!=='boolean'||e.shiftSide!==undefined&&!['ShiftLeft','ShiftRight','both'].includes(e.shiftSide)||!r.stats.keys[e.want]||(!last&&(e.t!==0||e.wall!==0))||
         (last&&(last.wall>e.wall+.21||last.seg>e.seg||retry&&last.want!==e.want)))return false;
      if(!last||last.seg!==e.seg){if(e.dt!==null)return false}
      else if(!Number.isFinite(e.dt)||e.dt<0||Math.abs(e.dt-e.t+last.t)>.21)return false;
      else if(!retry){
        const name=last.want+e.want;
        const pair=pairs[name]??={first:0,bad:0,n:0};
        pair.first++;
        if(e.key!==e.want)pair.bad++;
        else if((!pairAfterError)&&e.dt<=T.STALL){
          if(r.stats.pairs[name]?.ms?.[pair.n]!==e.dt)return false;
          pair.n++;
        }
      }
      if(!retry&&x.groups[idx]?.pos===pos){
        const g=x.groups[idx++];
        if(typeof g.text!=='string'||!g.text.length||g.text.length>2048||![...g.text].every(printable)||
          typeof g.focus!=='string'||g.focus.length>5||!sources.includes(g.why)||
          g.layer!==undefined&&(!g.focus||typeof g.layer!=='string'||!Object.hasOwn(layers,g.layer))||
          g.focus&&!(' '+g.text+' ').includes(g.focus)||group&&pos<group.pos+group.text.length)return false;
        group=g;
        if(g.focus){focusCount++;picks[g.focus]=(picks[g.focus]||0)+1}
      }
      if(group&&pos<group.pos+group.text.length&&group.text[pos-group.pos]!==e.want)return false;
      const k=counts[e.want]??={first:0,bad:0,presses:0,correct:0};
      if(!retry)k.first++;
      pairAfterError=retry;
      k.presses++;
      if(e.key===e.want){pos++;k.correct++;retry=false}
      else{
        if(r.config.style==='free')return false;
        if(!retry){bad++;k.bad++}
        const sub=subs[e.want]??={};
        sub[e.key]=(sub[e.key]||0)+1;
        retry=true;
      }
      last=e;
    }
    const a=r.config.adapt;
    if(idx!==x.groups.length||bad!==r.stats.bad||pos!==r.stats.correct||focusCount!==(a?.focused||0)||
      a&&(a.groups!==idx||Object.keys(picks).some(k=>picks[k]!==a.picks[k])))return false;
    if(Object.keys(pairs).length!==Object.keys(r.stats.pairs).length)return false;
    for(const [k,pair] of Object.entries(r.stats.pairs)){
      if(pair.first!==pairs[k]?.first||pair.bad!==pairs[k].bad||pair.ms.length!==pairs[k].n)return false;
    }
    for(const [k,record] of Object.entries(r.stats.keys)){
      if(!counts[k]||Object.keys(counts[k]).some(f=>counts[k][f]!==record[f])||
        Object.keys(record.wrong).some(a=>subs[k]?.[a]!==record.wrong[a]))return false;
    }
    return Protocol.valid(r,printable)&&x.actions.every(e=>actionKinds.includes(e.kind)&&tag(e.code)&&timing(e)&&
      (e.preMs===undefined||e.kind==='shift'&&e.seg===0&&e.t===0&&e.pos===0&&e.wall===0&&Number.isFinite(e.preMs)&&e.preMs>=0)&&
      (e.key===undefined||printable(e.key))&&(e.want===undefined||printable(e.want)));
  }
  const quant=(xs,q=.5)=>T.quantile(xs,q);
  function distribution(xs){
    const p50=quant(xs);
    return {n:xs.length,p10:quant(xs,.1),p50,p90:quant(xs,.9),mad:quant(xs.map(x=>Math.abs(x-p50)))};
  }
  // Все попытки одной позиции объединены. Незавершённая ошибка сохраняется.
  function positions(r,limit=Infinity){
    const list=[],tr=r.trace;
    if(!tr)return list;
    let group=null,gi=0;
    const firstPos=Math.max(0,(tr.keys.at(-1)?.pos||0)+1-limit);
    let start=0;
    if(firstPos>0){
      start=tr.keys.length;
      while(start&&tr.keys[start-1].pos>=firstPos)start--;
      gi=tr.groups.length;
      while(gi&&tr.groups[gi-1].pos>=firstPos)gi--;
      group=tr.groups[gi-1]||null;
    }
    for(let i=start;i<tr.keys.length;i++){
      const e=tr.keys[i];
      if(!list[e.pos-firstPos]){
        if(tr.groups[gi]?.pos===e.pos)group=tr.groups[gi++];
        list.push({i,e,end:e,bad:e.want!==e.key,errors:0,attempts:0,group,focus:group?.focus||'',fix:null});
      }
      const p=list[e.pos-firstPos];p.attempts++;p.end=e;
      if(e.want!==e.key)p.errors++;
      else if(p.bad&&e.seg===p.e.seg)p.fix=diff(e.t,p.e.t);
    }
    return list;
  }
  function bursts(list,windowMs=5000,minimum=3){
    const errors=list.filter(p=>p.bad),out=[];
    let start=0,current=null;
    for(let j=0;j<errors.length;j++){
      const p=errors[j];
      while(start<j&&(errors[start].e.seg!==p.e.seg||p.e.t-errors[start].e.t>windowMs))start++;
      if(j-start+1<minimum)continue;
      if(!current||current.to<start){current={from:start,to:j};out.push(current)}
      else current.to=j;
    }
    return out.map(({from,to})=>{
      const items=errors.slice(from,to+1),a=items[0],b=items.at(-1);
      return {i:a.i,end:b.i,at:a.e.t,ms:diff(b.e.t,a.e.t),items,total:items.reduce((sum,p)=>sum+p.errors,0)};
    });
  }
  function details(r){
    const list=positions(r),clusters=bursts(list);
    const risk=[{n:0,bad:0,ms:[]},{n:0,bad:0,ms:[]}];
    const replacements=new Map(),fixes=[],misses=[],stalls=[],gaps=[];
    for(let j=0;j<list.length;j++){
      const p=list[j],prev=list[j-1],e=p.e;
      const linked=prev&&prev.end.seg===e.seg;
      if(linked&&e.dt<=T.STALL){
        const bucket=risk[+prev.bad];bucket.n++;if(p.bad)bucket.bad++;else bucket.ms.push(e.dt);
        if(prev.end.up!=null)gaps.push(diff(e.t,prev.end.up));
      }
      if(p.fix!=null)fixes.push(p.fix);
      for(let z=0;z<p.attempts;z++){
        const hit=r.trace.keys[p.i+z];
        if(hit.dt>T.STALL)stalls.push(p.i+z);
        if(hit.key===hit.want)continue;
        const label=hit.want+hit.key;
        if(!replacements.has(label))replacements.set(label,{label,n:0,first:0,before:new Map()});
        const row=replacements.get(label);
        row.n++;misses.push(p.i+z);
        if(z===0){
          row.first++;
          if(linked)row.before.set(prev.e.want,(row.before.get(prev.e.want)||0)+1);
        }
      }
    }
    return {list,clusters,risk,replacements,fixes,misses,stalls,gaps};
  }
  const freshBin=label=>({label,ms:[],first:0,bad:0,steps:[],gaps:[],miss:[],fix:[],stalls:0,confusions:{},legacy:0,retries:0});
  // Контекст = последовательность целей. Для времени нужны чистые нажатия на всём отрезке.
  // У первой буквы учитываем только вход в конкретную клавишу.
  function collect(list,length=2,mode='all',bins=new Map(),only='',rich=true,inner=false){
    const obtain=k=>{if(!bins.has(k))bins.set(k,freshBin(k));return bins.get(k)};
    for(let j=length-1;j<list.length;j++){
      const a=list[j-length+1],b=list[j],end=b.e;
      if(a.e.seg!==end.seg)continue;
      if(mode!=='all'&&Boolean(b.focus)!==(mode==='extra'))continue;
      let label='',clean=true,stalled=false;
      const begin=length===1?j-1:j-length+1;
      for(let i=j-length+1;i<=j;i++)label+=list[i].e.want;
      if(only&&only!==label)continue;
      const v=obtain(label);
      v.first++;
      if(b.bad){
        v.bad++;
        v.confusions[end.key]=(v.confusions[end.key]||0)+1;
        v.retries+=Math.max(0,b.errors-1);
        if(end.dt!=null)v.miss.push(end.dt);
        if(b.fix!==null)v.fix.push(b.fix);
      }
      if(begin<0||list[begin].e.seg!==end.seg)continue;
      if(inner&&length===1&&/\s/.test(list[begin].e.want))continue;
      for(let i=begin;i<=j;i++){
        if(list[i].bad)clean=false;
        if(i>begin&&list[i].e.dt>T.STALL)stalled=true;
      }
      if(stalled)v.stalls++;
      if(!clean||stalled)continue;
      v.ms.push(length<=2?end.dt:diff(end.t,list[begin].e.t));
      if(rich){
        for(let i=begin+1;i<=j;i++)(v.steps[i-begin-1]??=[]).push(list[i].e.dt);
        const before=list[j-1].end;
        if(before.up!==null)v.gaps.push(diff(end.t,before.up));
      }
    }
    return bins;
  }
  function combine(rows,length,mode='all',only='',rich=true){
    const bins=new Map();
    let covered=0,partial=0;
    for(const r of rows){
      if(r.trace){collect(positions(r),length,mode,bins,only,rich);covered++;continue}
      if(length>3)continue;
      const stats=r.stats;
      // Даже у старых подходов доступны точные времена и первые ошибки пар по условиям.
      if(mode!=='all'&&r.config.adapt?.focused){
        if(length!==2)continue;
        partial++;
        const helper=typeof module!=='undefined'&&module.exports?require('./adaptive.js'):Adapt;
        for(const [k,parts] of Object.entries(helper.splitPairs([r]))){
          const part=parts[mode];
          if(!part?.first||only&&k!==only)continue;
          if(!bins.has(k))bins.set(k,freshBin(k));
          const v=bins.get(k);
          for(const ms of part.ms)v.ms.push(ms);
          v.legacy+=part.ms.length;v.splitLegacy=true;
          v.first+=part.first;v.bad+=part.bad;
        }
        continue;
      }
      if(mode==='extra')continue;
      partial++;
      const src=length===1?T.keyRows(stats):length===2?stats.pairs:stats.triples;
      for(const [k,part] of Object.entries(src)){
        if(only&&k!==only)continue;
        if(!bins.has(k))bins.set(k,freshBin(k));
        const v=bins.get(k),ms=length===3?part:part.ms;
        for(const m of ms)v.ms.push(m);
        v.legacy+=ms.length;
        if(length===3)continue; // В старых файлах для троек сохранено только чистое время.
        v.first+=part.first;v.bad+=part.bad;v.stalls+=part.slow.length;
        if(rich){
          for(const g of part.gap)v.gaps.push(g);
          for(const d of part.miss||[])v.miss.push(d);
          for(const d of part.recover||[])v.fix.push(d);
        }
      }
    }
    return {bins,covered,partial};
  }
  return {Session,printable,valid,diff,distribution,positions,bursts,details,collect,combine,freshBin,layers};
})(typeof module!=='undefined'&&module.exports?require('./engine.js'):Takt,
   typeof module!=='undefined'&&module.exports?require('./protocol.js'):Protocol);
if(typeof module!=='undefined'&&module.exports)module.exports=Chronicle;
