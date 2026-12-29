/* Такт · движок тренировки. Не зависит от DOM и от системного времени. */
const Takt = ((C) => {
  'use strict';
  const layouts = {en:'asdfghjkl;', ru:'фывапролдж'};
  const subsets = {
    home:    ['Домашний ряд', '0123456789', 'Все десять клавиш'],
    base:    ['Опорные клавиши', '2367', 'Указательные и средние'],
    eight:   ['Восемь клавиш', '01236789', 'Без движения к центру'],
    center:  ['Возврат к центру', '3456', 'Указательные и насечки'],
    edges:   ['Края ряда', '012789', 'Мизинцы и безымянные'],
    left:    ['Левая рука', '01234', 'Левая половина ряда'],
    right:   ['Правая рука', '56789', 'Правая половина ряда'],
    switch:  ['Смена рук', '0123456789', 'Поочерёдно левой и правой'],
    custom:  ['Свои сочетания', '', 'Выбери пары или короткие слова']
  };
  const formats = {mix:'Микс', pairs:'Пары', words:'Слова', groups:'Группы', probe:'Срез', free:'Свободный набор', exact:'Свои сочетания'};
  const fingers = ['Левый мизинец','Левый безымянный','Левый средний','Левый указательный','Левый указательный',
    'Правый указательный','Правый указательный','Правый средний','Правый безымянный','Правый мизинец'];
  const banks = {
    en:'ask add sad dad lad hall fall flash flag glad dash half glass salad all had has shall lash ash saga hash jag lag gag flask gash sag lads gala sass salsa alas lass aha fad gaff shad as ad ah ha halal hajj flak falls flags halls salsa asks adds fads dads salads flasks lads gags shag gals gas gala',
    ru:'вода рад лапа пара жара вал плавал ждал двор жало право дала фара жажда жал два пола дар пол ров олово правда пора опора ложа лад лада врал вол пожар дрова повар жар дало лава водопад дыра дол вдова поло провод вола вы вправо повал алло до ода подал да дал опал овод пропал пар полы доллары рвал вожжа пропажа папа рада вор воры орда под лад ладов овал подвал провал вода вода жар волов повод повода плод вода плов жало довод оправа'
  };
  const STALL=3000, MIN_N=5, VERSION=1;
  function chars(lang,subset) {
    if(C.deck(subset))return C.chars(lang,subset);
    return Array.from(subsets[subset][1], index=>layouts[lang][Number(index)]).join('');
  }
  function words(lang,subset) {
    if(C.material(subset))return C.samples(lang,subset);
    const allowed=chars(lang,subset);
    return [...new Set((banks[lang]+(C.deck(subset)?' '+C.vocabulary[lang]:'')).split(' '))].filter(w=>w.length>1 && [...w].every(k=>allowed.includes(k)));
  }
  function parseGroups(input,lang) {
    const groups=input.toLowerCase().trim().split(/\s+/);
    if(!groups[0]||groups.length>60||groups.some(g=>g.length>14||[...g].some(c=>!layouts[lang].includes(c))))return [];
    return [...new Set(groups)];
  }
  function recipe(lang,subset,style,groups=[]) {
    if(C.material(subset))return {lang:C.isCode(subset)?'en':lang,subset,style:style==='probe'?'probe':'mix',groups:[]};
    if(subset==='custom' && groups.length) return {lang,subset,style:'exact',groups};
    if(subset==='custom')subset='home';
    if(style==='exact'||!formats[style]||(style==='free'&&subset!=='home')||(style==='words'&&(subset==='switch'||words(lang,subset).length<4)))style='mix';
    return {lang,subset,style,groups:[]};
  }
  function generator(config,rand=Math.random) {
    const {lang,subset,style,groups}=config, all=layouts[lang], letters=chars(lang,subset);
    if(style==='probe'){
      let seed=1427581;
      rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    }
    function shuffle(list){
      const copy=[...list];
      for(let i=copy.length-1;i>0;i--){
        const j=Math.floor(rand()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];
      }
      return copy;
    }
    function bag(list){
      let queue=[],last;
      return ()=>{
        if(!queue.length){
          queue=shuffle(list);
          if(queue.length>1 && queue[0]===last)queue.reverse();
        }
        return last=queue.shift();
      };
    }
    if(C.material(subset)){
      const lines=C.samples(lang,subset),choose=bag(lines);
      let intro=0;
      return ()=>subset==='numbers'&&intro<5?lines[intro++]:choose();
    }
    const bySide=key=>all.indexOf(key)<5;
    const combinations=[];
    for(const a of letters)for(const b of letters){
      if(subset==='switch' && bySide(a)===bySide(b))continue;
      combinations.push(a+b);
    }
    const newKeys=C.additions(lang,subset),target=bag(combinations.filter(p=>[...p].some(k=>newKeys.includes(k))));
    const pair=bag(combinations), theWords=words(lang,subset), word=bag(theWords), custom=bag(groups);
    const next=bag(letters), left=bag(all.slice(0,5)), right=bag(all.slice(5));
    const focus=bag(['343','434','656','565','3465','6534','4365','5643'].map(x=>[...x].map(n=>all[+n]).join('')));
    let count=0;
    // Один и тот же короткий вход удобен после перерыва. Далее идут перемешанные серии.
    const opening=lang==='en'?['fj','dk','sl','a;','gh','flash','hall','ask','glass','dash','fg','jh','salad','fall','flag']:['ао','вл','ыд','фж','пр','фара','пора','лапа','жар','двор','ап','ор','вода'];
    function group(){
      const length=3+Math.floor(rand()*3);
      let s='',side=rand()>.5;
      for(let i=0;i<length;i++){s+=subset==='switch'?(side?left():right()):next();side=!side}
      return s;
    }
    return ()=>{
      const n=count++;
      if(style==='exact')return custom();
      if(style==='pairs')return pair();
      if(style==='words')return word();
      if(style==='groups')return group();
      if(newKeys&&n%4===0)return target();
      if(subset==='home' && n<opening.length)return opening[n];
      if(subset==='center' && n%3!==2)return focus();
      const natural=theWords.length>=4 && subset!=='switch';
      if(natural && [2,3,5].includes(n%7))return word();
      return n%3===1?group():pair();
    };
  }
  const round=x=>Math.round(x*10)/10;
  function quantile(values,q=.5){
    if(!values.length)return null;
    const sorted=values.slice().sort((a,b)=>a-b),index=(sorted.length-1)*q,i=Math.floor(index);
    return round(sorted[i]+(sorted[Math.ceil(index)]-sorted[i])*(index-i));
  }
  function keyStat(){return {first:0,bad:0,presses:0,errors:0,correct:0,wrong:{},hold:[],recover:[],retry:[]}}
  function edgeStat(){return {first:0,bad:0,ms:[],gap:[],slow:[],miss:[],after:[]}}
  function empty(){
    return {presses:0,correct:0,first:0,bad:0,keys:{},pairs:{},triples:{},rhythm:[],breaks:0};
  }
  function identifier(){
    if(globalThis.crypto?.randomUUID)return crypto.randomUUID();
    return Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  }
  // Значения для новых записей. У старых записей без assumed сохраняем их собственные ответы.
  const observationDefaults=Object.freeze({technique:'new',swaps:'no',looked:'no'});
  function validAssumptions(row){
    const fields=row.assumed;
    return fields===undefined||Array.isArray(fields)&&fields.length<=3&&new Set(fields).size===fields.length&&
      fields.every(k=>typeof k==='string'&&Object.hasOwn(observationDefaults,k)&&row[k]===observationDefaults[k]);
  }
  function setObservation(row,field,value){
    if(!Object.hasOwn(observationDefaults,field))return;
    row[field]=value;
    if(row.assumed){
      row.assumed=row.assumed.filter(k=>k!==field);
      if(!row.assumed.length)delete row.assumed;
    }
  }
  // Базовые распределения. Chronicle.Session при включённой записи добавляет события.
  class Run{
    constructor(config,limit,show,id=identifier()){
      this.data={format:'takt-v1',version:VERSION,sessionId:id,config,limitSec:limit,
        hintsUsed:!!show,startedAt:null,endedAt:null,activeMs:0,wallMs:0,pausedMs:0,
        stop:null,...observationDefaults,assumed:Object.keys(observationDefaults),stats:empty()};
      this.state='ready';this.segment=null;this.total=0;this.holds=new Map();
      this.last=null;this.errorAt=null;this.prevEdge=null;this.origin=null;this.lastPress=null;
    }
    elapsed(t){
      let duration=this.total+(this.segment===null?0:Math.max(0,t-this.segment));
      if(this.data.limitSec)duration=Math.min(duration,this.data.limitSec*1000);
      return duration;
    }
    expired(t){return !!this.data.limitSec && this.elapsed(t)>=this.data.limitSec*1000}
    press(expected,actual,physical,t,iso){
      if(this.state==='finished'||this.state==='paused'||this.expired(t))return null;
      if(this.state==='ready'){
        this.data.startedAt=iso||new Date().toISOString();
        this.state='running';this.segment=this.origin=t;
      }
      const s=this.data.stats, key=s.keys[expected]??=keyStat(), first=this.errorAt===null;
      const ok=actual===expected, previous=this.last, at=Math.max(t,this.lastPress??t);
      const dt=this.lastPress===null?null:round(at-this.lastPress);
      const bucket=Math.floor(this.elapsed(at)/10000);
      const sample=s.rhythm[bucket]??=[0,0];
      sample[ok?0:1]++;
      s.presses++;key.presses++;this.lastPress=at;
      let edge=null;
      if(first){
        s.first++;key.first++;
        if(!ok){s.bad++;key.bad++}
        if(previous){
          const pair=previous.key+expected;
          edge=s.pairs[pair]??=edgeStat();
          edge.first++;
          if(!ok){edge.bad++;edge.miss.push(dt)}
          else if(!previous.clean)edge.after.push(dt);
          else if(dt>STALL)edge.slow.push(dt);
          else{
            edge.ms.push(dt);
            if(previous.up!=null)edge.gap.push(round(at-previous.up));
            else previous.waiting={edge,at};
            if(this.prevEdge && !pair.includes(' ') && !this.prevEdge.pair.includes(' ')){
              (s.triples[this.prevEdge.pair+expected]??=[]).push(round(this.prevEdge.dt+dt));
            }
            this.prevEdge={pair,dt};
          }
          if(!ok||!previous.clean||dt>STALL)this.prevEdge=null;
        }
      }else if(dt!==null)key.retry.push(dt);
      const record={key:expected,t:at,ok,clean:ok&&first,up:null};
      this.holds.set(physical,record);
      if(ok){
        s.correct++;key.correct++;
        if(!first&&this.errorAt!==false)key.recover.push(round(at-this.errorAt));
        if(!first)this.prevEdge=null;
        this.errorAt=null;this.last=record;
      }else{
        if(first)this.errorAt=at;
        key.errors++;key.wrong[actual]=(key.wrong[actual]||0)+1;
        this.prevEdge=null;
      }
      // Только переход, уже попавший в статистику. Повтор после промаха новой парой не считается.
      const pair=edge?previous.key+expected:null;
      return {ok,dt,pair,cleanMs:pair&&ok&&previous.clean&&dt<=STALL?dt:null};
    }
    release(code,t){
      const r=this.holds.get(code);
      if(!r)return;
      this.holds.delete(code);
      if(this.state!=='running'||this.expired(t)||t<r.t)return;
      r.up=t;
      if(r.ok)this.data.stats.keys[r.key].hold.push(round(t-r.t));
      if(r.waiting)r.waiting.edge.gap.push(round(r.waiting.at-t));
    }
    cut(t){
      this.total=this.elapsed(t);
      this.segment=null;this.last=this.prevEdge=this.lastPress=null;
      if(this.errorAt!==null)this.errorAt=false;
      this.holds.clear();
    }
    pause(t){
      if(this.state!=='running')return;
      this.cut(t);this.state='paused';this.data.stats.breaks++;
    }
    resume(t){if(this.state==='paused'){this.state='running';this.segment=t}}
    snapshot(t,stop,iso){
      const activeMs=round(this.elapsed(t));
      const wallMs=stop==='timer'?round(activeMs+this.pausedBefore):round(Math.max(activeMs,t-this.origin));
      return {...this.data,activeMs,wallMs,pausedMs:round(wallMs-activeMs),stop,
        endedAt:iso||new Date().toISOString()};
    }
    get pausedBefore(){return this.segment===null?0:Math.max(0,this.segment-this.origin-this.total)}
    finish(t,stop='manual',iso){
      if(this.state==='ready'||this.state==='finished')return null;
      this.data=this.snapshot(t,stop,iso);this.cut(t);this.state='finished';
      return this.data;
    }
  }
  function sum(rows){
    const result=empty();
    function accumulate(dst,src){
      for(const [field,x] of Object.entries(src)){
        if(typeof x==='number')dst[field]=(dst[field]||0)+x;
        else if(Array.isArray(x)){
          const into=dst[field]??=[];
          for(const value of x)into.push(value);
        }
        else accumulate(dst[field]??={},x);
      }
    }
    for(const {stats:s} of rows){
      const {rhythm,...other}=s;
      accumulate(result,other);
    }
    return result;
  }
  function keyRows(s){
    const out={};
    for(const [k,v] of Object.entries(s.keys))out[k]={...v,ms:[],gap:[],slow:[]};
    for(const [pair,v] of Object.entries(s.pairs)){
      const k=pair[1];
      for(const name of ['ms','gap','slow'])out[k][name]=out[k][name].concat(v[name]);
    }
    return out;
  }
  function summary(s,activeMs){
    const clean=Object.values(s.pairs).flatMap(e=>e.ms);
    const hold=Object.values(s.keys).flatMap(k=>k.hold);
    const gaps=Object.values(s.pairs).flatMap(e=>e.gap);
    return {wpm:activeMs>=5000?round(s.correct*12000/activeMs):null,
      cpm:activeMs>=5000?round(s.correct*60000/activeMs):null,
      accuracy:s.presses?round(100*s.correct/s.presses):null,
      accuracyFirst:s.first?round(100*(s.first-s.bad)/s.first):null,
      p50:quantile(clean),p90:quantile(clean,.9),hold:quantile(hold),gap:quantile(gaps),
      overlap:gaps.filter(t=>t<0).length,gaps:gaps.length,clean:clean.length,
      slow:Object.values(s.pairs).reduce((a,b)=>a+b.slow.length,0)};
  }
  function rank(s){
    const clean=Object.entries(s.pairs).filter(([p])=>!p.includes(' '));
    const base=quantile(clean.flatMap(([,v])=>v.ms));
    return clean.map(([pair,v])=>{
      const ms=quantile(v.ms),n=v.ms.length;
      const slow=n>=MIN_N&&base>0&&ms>base*1.2;
      const misses=v.first>=MIN_N && v.bad>=2;
      return {pair,ms,base,n,total:v.first,errors:v.bad,slow,misses,
        score:(misses?v.bad/v.first*2:0)+(slow?ms/base-1:0)};
    }).filter(r=>r.slow||r.misses).sort((a,b)=>b.score-a.score||b.total-a.total);
  }
  return {course:C,layouts,subsets,formats,fingers,STALL,MIN_N,chars,words,parseGroups,recipe,generator,Run,
    empty,keyStat,edgeStat,round,quantile,sum,keyRows,summary,rank,observationDefaults,validAssumptions,setObservation};
})(typeof module!=='undefined'&&module.exports?require('./course.js'):Course);
if(typeof module!=='undefined' && module.exports)module.exports=Takt;
