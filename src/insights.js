/* Исследование серии. Временная шкала всегда принадлежит одному подходу. */
const Insights=(()=>{
  const H=Chronicle;
  const titles={summary:'Обзор',study:'Навык',effect:'Эффект',mistakes:'Ошибки',mirrors:'Зеркала',combos:'Сочетания',timeline:'Хронология',rhythm:'Движения',memory:'Память'};
  const actionNames={shift:'Shift',caps:'Caps Lock',erase:'Backspace',repeat:'Автоповтор',layout:'Чужая раскладка',hintOn:'Показ клавиш',hintOff:'Скрытие клавиш',outside:'Вне ряда',tab:'Tab'};
  let page='summary',series,values,rows=[],current=null,pos=0,sessionId='',detail=null,playback=0,speed=1,playing=false;
  let comboSize=2,word='',filter='',kind='all',sort='priority',offset=0,comboCache=null,cycle=0;
  let errorLimit=12,clusterLimit=8,memorized=12;
  const active=()=>page!=='summary';
  const times=t=>t==null?'—':fmt(t,1)+' мс';
  const time=t=>t==null?'—':clocks(t/1000)+'.'+String(Math.floor(t%1000)).padStart(3,'0');
  const atDate=day=>day.slice(8,10)+'.'+day.slice(5,7);
  const head=(title,buttons='')=>'<div class="labLine"><h2>'+title+'</h2>'+buttons+'</div>';
  const card=(inside,cls='')=>'<section class="paper labCard '+cls+'">'+inside+'</section>';
  const units=items=>'<div class="labNumbers">'+items.map(([k,v,n])=>'<div><small>'+k+'</small><b>'+v+'</b>'+(n?'<small>'+n+'</small>':'')+'</div>').join('')+'</div>';
  const table=(cols,data)=>'<div class="scroller" tabindex="0" aria-label="'+cols[0]+' и замеры"><table><thead><tr>'+cols.map(k=>'<th>'+k+'</th>').join('')+
    '</tr></thead><tbody>'+data.map(cells=>'<tr>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const btn=(key,text,value='',attr='')=>'<button class="link" data-lab="'+key+'" data-x="'+htmlText(value)+'" '+attr+'>'+text+'</button>';
  const strip=(key,options,value)=>'<div class="labControls">'+Object.entries(options).map(([k,v])=>btn(key,v,k,'aria-pressed="'+(String(value)===k)+'"')).join('')+'</div>';
  const fraction=(n,d)=>fmt(n)+' / '+fmt(d);
  const launch=(label)=>Adapt.feasible(series.ref.config,label)?'<button class="btn ghost" data-stat="mix" data-value="'+htmlText(label)+'">'+icon('tune')+'Вплести в микс</button>':'';
  const coverage=()=>'<p class="labNote">Хронология есть в '+fraction(rows.length,series.rows.length)+' подходах серии. Порядок нажатий из старых сводок неизвестен.</p>';
  const noTrace=()=>card(head('Сохранилась только сводка')+'<p>У этих подходов есть исходные интервалы и общие счётчики. Включи «Хронологию нажатий» до следующего подхода, чтобы увидеть последовательность событий.</p>'+action('settings','Настроить запись','settings'));
  const goEvent=(r,i,label)=>btn('jump',label,r.sessionId+':'+i);
  function tabs(ref){
    stop();
    if(['mistakes','mirrors','study','effect'].includes(page)&&ref.ref.config.style==='free')page='summary';
    return '<div class="labTabs" role="group" aria-label="Разделы статистики">'+Object.entries(titles)
      .filter(([k])=>!['mistakes','mirrors','study','effect'].includes(k)||ref.ref.config.style!=='free').map(([k,v])=>btn('page',v,k,'aria-pressed="'+(page===k)+'"')).join('')+'</div>';
  }
  function open(key,r){
    stop();page=key;sessionId=r?.sessionId||'';pos=0;cycle=0;offset=0;word='';filter='';comboCache=null;
  }
  function mount(ref,data){
    if(ref.id!==series?.id){word='';offset=0;filter='';kind='all';if(data.free)sort='priority'}
    stop();series=ref;values=data;rows=ref.rows.filter(r=>r.trace);
    current=rows.find(r=>r.sessionId===sessionId)||rows[0];detail=null;comboCache=null;
    if(current?.sessionId!==sessionId)pos=0;
    sessionId=current?.sessionId||'';
    render();
  }
  function render(){
    if(!$('lab'))return;
    if(page==='timeline')showTimeline();
    if(page==='mistakes')mistakes();
    if(page==='mirrors')$('lab').innerHTML=MirrorView.render(series,{head,card,strip,btn,launch,table,times,time,goEvent});
    if(page==='combos')combinations();
    if(page==='memory')memoryPane();
    if(page==='rhythm')motions();
    if(page==='study'||page==='effect')$('lab').innerHTML=StudyView.render(page,series,{head,card,units,table,times,time,goEvent,strip,btn,launch,fraction});
  }
  function stop(){
    clearTimeout(playback);playing=false;
    if($('labPlay'))$('labPlay').innerHTML=icon('play')+'Пуск';
  }
  function click(b,show){
    const key=b.dataset.lab,x=b.dataset.x;
    if(!key)return false;
    if((page==='study'||page==='effect')&&StudyView.step(key,x))return true;
    if(page==='mirrors'&&MirrorView.step(key,x))return true;
    if(key==='page'){page=x;show();return true}
    if(key==='jump'){
      const [id,index]=x.split(':');
      sessionId=id;pos=+index;page='timeline';show();
      $('lab').scrollIntoView({block:'start'});return true;
    }
    if(key==='detailCombo'){
      filter='';kind='all';word=x;comboSize=x.length;offset=0;page='combos';show();
      $('lab').scrollIntoView({block:'start'});return true;
    }
    if(key==='move'){stop();position(pos+Number(x))}
    if(key==='seek'){stop();position(+x)}
    if(key==='error'||key==='stall'){
      stop();
      const a=key==='error'?detail.misses:detail.stalls;
      if(!a.length)return true;
      const where=+x>0?a.find(i=>i>pos)??a[0]:a.filter(i=>i<pos).at(-1)??a.at(-1);
      position(where);
    }
    if(key==='toggle')playing?stop():play();
    if(key==='csv')exportCSV(current);
    if(key==='size'||key==='kind'){
      if(key==='size')comboSize=+x;else kind=x;
      word='';offset=0;comboCache=null;combinations();
    }
    if(key==='find'){filter=$('labFilter').value;offset=0;word='';combinations()}
    if(key==='reset'){filter='';offset=0;word='';combinations()}
    if(key==='select'){
      word=x;combinations();$('comboInfo')?.scrollIntoView({block:'nearest'});
    }
    if(key==='scroll'){offset=Math.max(0,offset+Number(x));combinations();$('comboTable')?.scrollIntoView({block:'nearest'})}
    if(key==='moreErrors'){errorLimit+=30;mistakes()}
    if(key==='clusters'){clusterLimit+=20;mistakes()}
    if(key==='memoryMore'){memorized+=24;memoryPane()}
    if(key==='expandDays'){cycle=cycle?0:1;memoryPane()}
    return true;
  }
  function change(el){
    if((page==='study'||page==='effect')&&StudyView.select(el))return true;
    if(page==='mirrors'&&MirrorView.select(el))return true;
    if(page==='timeline'&&el.id.startsWith('mirrorNote:')){stop();MirrorView.annotate(el);return true}
    if(el.id==='labSession'){sessionId=rows[+el.value].sessionId;pos=0;mount(series,values)}
    else if(el.id==='playRate')speed=Number(el.value);
    else if(el.id==='labOrder'){sort=el.value;word='';offset=0;combinations()}
    else return false;
    return true;
  }
  document.addEventListener('keydown',e=>{
    if(e.target.id==='labFilter'&&e.key==='Enter'){e.preventDefault();filter=e.target.value;word='';offset=0;combinations()}
  });
  document.addEventListener('input',e=>{if(e.target.id==='labSlider'){stop();position(+e.target.value)}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  // Воспроизведение и просмотр. Для потерянных keyup поле up остаётся пустым.
  function holdsChart(index){
    const keys=current.trace.keys,at=keys[index];
    const from=Math.max(0,index-3),to=Math.min(keys.length,index+4);
    const window=keys.slice(from,to).map((e,i)=>({e,i:i+from})).filter(({e})=>e.seg===at.seg&&Math.abs(e.t-at.t)<=3500);
    if(!window.length)return '';
    const lo=window[0].e.t,hi=Math.max(...window.map(({e})=>Math.max(e.up??e.t,e.t+5))),width=Math.max(10,hi-lo);
    const items=window.map(({e,i})=>{
      const hold=H.diff(e.up,e.t),over=keys[i+1]?.seg===e.seg&&e.up!=null&&keys[i+1].t<e.up;
      const cls=e.key!==e.want?'err':e.pos===keys[i-1]?.pos?'retry':'';
      return '<button class="holdRow '+cls+'" data-lab="seek" data-x="'+i+'" aria-pressed="'+(i===index)+'"><span>'+safeKey(e.key)+'</span>'+
        '<span class="holdTrack"><i class="'+(hold==null?'unknown':'')+'" style="left:'+100*(e.t-lo)/width+'%;width:'+100*(hold||0)/width+'%"></i>'+
        (over?'<em style="left:'+100*(keys[i+1].t-lo)/width+'%;width:'+100*(e.up-keys[i+1].t)/width+'%"></em>':'')+
        '</span><small>'+times(hold)+'</small></button>';
    }).join('');
    return '<div class="holdScale"><span>'+time(lo)+'</span><span>'+time(hi)+'</span></div>'+items+
      '<small>Полоса идёт от нажатия до отпускания. Штриховка — перекрытие со следующей клавишей. Точка без длительности — нет отпускания.</small>';
  }
  function showTimeline(){
    if(!current){$('lab').innerHTML=noTrace();return}
    const tr=current.trace,keys=tr.keys;
    detail=H.details(current);
    detail.kinetics=Kinetics.inspect(current,detail.list);
    const options=rows.map((r,i)=>dateText(r.startedAt)+' · '+fmt(r.stats.presses)+' наж. · №'+(i+1));
    const controls='<div class="labTools">'+(rows.length>1?selectMenu('labSession',options,String(rows.indexOf(current)),'Подход для просмотра'):'')+
      btn('csv','Выгрузить CSV '+icon('save'))+'<button class="link" data-save="'+current.sessionId+'">JSON '+icon('save')+'</button></div>';
    const list=detail.list;
    const note=values.free?'Набор без образца. Показаны фактические символы.':'Золотая риска отмечает исправление. Коралловая отмечает ошибку.';
    const jumps=Math.min(92,keys.length),step=keys.length/jumps;
    const ms=keys.map(k=>k.dt).filter(n=>n!=null),limit=Math.max(100,Takt.quantile(ms,.9)||100);
    let rail='<div class="labRail" aria-label="Карта попыток">';
    for(let i=0;i<jumps;i++){
      const begin=Math.floor(i*step),end=i===jumps-1?keys.length:Math.floor((i+1)*step);
      const slice=keys.slice(begin,end),bad=slice.filter(e=>e.key!==e.want).length;
      const height=Math.min(100,Math.max(12,(Takt.quantile(slice.map(e=>e.dt).filter(v=>v!=null))||0)*90/limit));
      const retry=slice.some(e=>list[e.pos].bad&&e.key===e.want);
      const desc='Нажатия '+(begin+1)+'–'+end+' · '+fmt(bad)+' ошиб.';
      rail+='<button class="'+(bad?'err':retry?'retry':'')+'" data-lab="seek" data-x="'+begin+'" data-end="'+end+
        '" title="'+desc+'" aria-label="'+desc+'"><i style="height:'+height+'%"></i></button>';
    }
    rail+='</div>';
    const buttons='<div class="labTools playControls">'+btn('toggle',icon('play')+'Пуск','','id="labPlay"')+selectMenu('playRate',{'0.5':'× 0,5',1:'× 1',2:'× 2',5:'× 5'},String(speed),'Скорость просмотра')+
      btn('move','←','-1','aria-label="Предыдущее нажатие"')+btn('move','→','1','aria-label="Следующее нажатие"')+
      (detail.misses.length?btn('error','← Ошибка',-1)+btn('error','Ошибка →',1):'')+
      (detail.stalls.length?btn('stall','Заминка →',1):'')+'</div>';
    const aux=tr.actions.map(a=>[a.preMs?'−'+times(a.preMs):time(a.t),goEvent(current,Math.min(keys.length-1,list[a.pos]?.i??keys.length-1),actionNames[a.kind]),htmlText(a.code)+(a.key?' · '+safeKey(a.key):''),times(H.diff(a.up,a.t-(a.preMs||0)))]);
    const pauses=tr.pauses.map(p=>[time(p.t),htmlText(p.reason),times(H.diff(p.resume??current.wallMs,p.wall))]);
    const basis=tr.basis;
    const origin=basis&&Object.hasOwn(topics,basis.technique)?'<p>На старте · этот этап '+fmt(basis.sessions)+' подх. за '+fmt(basis.days)+' дн.'+
      (Number.isInteger(basis.sharedSessions)?' · другие условия '+fmt(basis.sharedSessions+(basis.checkSessions||0))+' подх.':'')+' · '+topics[basis.technique]+
      (Array.isArray(basis.priorities)&&basis.priorities.length?' · '+basis.priorities.filter(k=>typeof k==='string').slice(0,4).map(m=>mono(pretty(m))).join(', '):'')+'</p>':'';
    $('lab').innerHTML=card(head('Хронология',controls)+'<p>Высота столбика — типичный интервал на этом участке. '+note+'</p>'+
      rail+'<input type="range" min="0" max="'+(keys.length-1)+'" value="'+pos+'" id="labSlider" aria-label="Номер нажатия">'+
      '<div class="labLine counter"><span id="evNo"></span><span id="evTime"></span></div>'+
      '<div id="eventCells"></div><div id="eventReport"></div>'+buttons+
      '<details class="labHolds"><summary>Удержания и перекрытия рядом с курсором</summary><div id="holdsView"></div></details>'+
      (rows.length!==series.rows.length?coverage():'')+
      '<details class="labExtra"><summary>Паузы и действия · '+fmt(aux.length+pauses.length)+'</summary>'+
      (pauses.length?table(['Активное время','Что произошло','Длительность'],pauses):'<p>Пауз не было.</p>')+
      (aux.length?table(['Время','Действие','Клавиша','Удержание'],aux):'')+origin+
      '<p>Время отсчитывается от первого принятого знака. Удержание и зазор видны только при зарегистрированном отпускании. Минус означает перекрытие. Переходы через паузу не вычисляются.</p></details>','traceCard');
    position(pos);
  }
  function position(i){
    if(!current||!$('eventCells'))return;
    const keys=current.trace.keys;
    pos=Math.min(keys.length-1,Math.max(0,i));
    const e=keys[pos],p=detail.list[e.pos],prev=keys[pos-1],g=p.group;
    const ok=e.want===e.key,retry=pos!==p.i,number=pos-p.i+1;
    const gap=prev?.up!=null&&prev.seg===e.seg?H.diff(e.t,prev.up):null;
    $('labSlider').value=pos;
    $('evNo').textContent='Нажатие '+fmt(pos+1)+' из '+fmt(keys.length)+' · позиция '+fmt(e.pos+1);
    $('evTime').textContent=time(e.t)+' / '+time(current.activeMs);
    for(const b of $('lab').querySelectorAll('.labRail button'))b.classList.toggle('picked',pos>=+b.dataset.x&&pos<+b.dataset.end);
    const count=Math.min(keys.length,Math.max(4,Math.min(18,Math.floor(($('eventCells').clientWidth-4)/55))));
    const start=Math.max(0,Math.min(pos-Math.floor(count/2),keys.length-count));
    let cells='';
    for(let j=start;j<start+count;j++){
      const x=keys[j],a=detail.list[x.pos];
      cells+='<button class="traceCell '+(x.key!==x.want?'err':j!==a.i?'retry':'')+'" aria-pressed="'+(j===pos)+'" data-lab="seek" data-x="'+j+
        '" aria-label="Попытка '+(j+1)+' · '+safeKey(x.key)+'"><small>'+(values.free?'#'+(j+1):safeKey(x.want))+'</small>'+
        '<b>'+safeKey(x.key)+'</b><small>'+fmt(x.dt)+'</small></button>';
    }
    $('eventCells').innerHTML=cells;
    $('holdsView').innerHTML=holdsChart(pos);
    let context='';
    if(g){
      const n=e.pos-g.pos,start=Math.max(0,n-28),end=Math.min(n+30,g.text.length);
      context=(start?'…':'')+htmlText(g.text.slice(start,n))+'<mark>'+htmlText(g.text[n]??(e.want==='\n'?'↵':'␣'))+'</mark>'+htmlText(g.text.slice(n+1,end))+(end<g.text.length?'…':'');
    }
    const result=values.free?'Без образца':ok?(retry?'Исправлено':'С первого раза'):'Промах';
    const desc=values.free?mono(safeKey(e.key)):'Нужно '+mono(safeKey(e.want))+' · нажато '+mono(safeKey(e.key));
    const group=g?.focus?(Chronicle.layers[g.layer]||'Подстройка')+' · '+htmlText(g.why)+' · '+mono(pretty(g.focus)):'Обычная группа';
    const attempt=values.free?'':(p.attempts>1||!ok?' · попытка '+number+' из '+p.attempts:'');
    $('eventReport').innerHTML='<div class="eventDescription"><div><b class="'+(ok?retry?'warn':'mint':'coral')+'">'+result+'</b> · '+desc+attempt+
      '<small>'+htmlText(e.code)+(e.shift?' · '+htmlText(e.shiftSide||'Shift'):'')+(e.caps?' · Caps Lock':'')+' · участок '+(e.seg+1)+'</small></div>'+
      (context?'<div class="eventText"><code>'+context+'</code><small>'+group+'</small></div>':'')+'</div>'+
      units([['Интервал',times(e.dt)],['Удержание',times(H.diff(e.up,e.t))],['Зазор',times(gap)],
        ['Отпускание',time(e.up)],['С паузами',time(e.wall)],...(p.bad?[['Исправление',times(p.fix)]]:[])])+
      (values.free?'':eventContext(detail.kinetics[e.pos],pos-p.i)+MirrorView.timeline(current,detail.list,p,pos));
  }
  function eventContext(v,n){
    if(!v)return '';
    const f=Kinetics.fields(v,n),m=f.fingerMove,strategy=v.p.group?.strategy;
    const labels=f.signs.map(k=>'<span>'+Kinetics.tags[k]+'</span>').join('');
    const info=v.p.group?.decision;
    const explanation=info?'<div>При выборе · профиль ×'+fmt(info.profile/100,2)+' · признаки ×'+fmt(info.timing/100,2)+
      (info.features.length?' ('+info.features.map(k=>Protocol.features[k]).join(', ')+')':'')+
      (info.method?' · '+Learning.methods[info.method].toLowerCase()+' ×'+fmt(info.weight,2):'')+
      (info.state?' · '+Fluency.states[info.state][1]:'')+'</div>':'';
    const pace=f.wpmBefore==null?'':' · '+fmt(f.wpmBefore,1)+' WPM до первой попытки';
    const route=m?' · '+mono(pretty(m.from+m.to))+' за '+times(m.span)+' · клавиш между ними '+fmt(m.skip)+(m.back?' · возврат':''):'';
    return '<div class="eventMechanics">'+(labels?'<div>'+labels+'</div>':'')+'По схеме · '+htmlText(v.place.finger||'без привязки')+route+pace+
      (strategy?' · '+Protocol.strategies[strategy]:'')+explanation+'</div>';
  }
  function play(){
    if(!current)return;
    const keys=current.trace.keys;
    if(pos>=keys.length-1)position(0);
    playing=true;$('labPlay').innerHTML=icon('pause')+'Пауза';
    function advance(){
      if(!playing||screenName!=='stats'||!$('eventCells')||pos>=keys.length-1){stop();return}
      playback=setTimeout(()=>{position(pos+1);advance()},Math.max(12,(keys[pos+1].dt??250)/speed));
    }
    advance();
  }
  function exportCSV(r){
    const enc=x=>{const s=String(x??'').replace(/\n/g,'↵');return '"'+(typeof x==='string'&&/^[=+\-@\t\r]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"'};
    const lines=[['event','index','position','segment','active_ms','wall_ms','up_active_ms','interval_ms','hold_ms','gap_ms','want','actual','code','shift','caps_lock','attempt','ok','context','focus','reason','shift_side',
      'mirror_opportunity','mirror_key','mirror_hit','target_mirror_key','target_mirror_hit','mirror_note','memory_layer','strategy','error_tags','wpm_before','prior_hold_ms','entry_gap_ms','overlap','previous_target',
      'next_in_group','finger_id','finger_from','finger_elapsed_ms','other_keys','direction','return_home','selection_profile_pct','selection_features','selection_feature_pct','selection_state','selection_method','selection_weight']];
    const tr=r.trace;
    for(const [i,e] of tr.keys.entries()){
      const p=detail.list[e.pos],prev=tr.keys[i-1],g=p.group;
      const x=values.free||p.i!==i?null:Mirror.trial(detail.list[e.pos-1],p,r.config.lang);
      const own=values.free||p.i!==i?null:Mirror.direct(p,r.config.lang);
      const v=detail.kinetics[e.pos],f=v?Kinetics.fields(v,i-p.i):null,m=p.i===i?f?.fingerMove:null;
      lines.push(['key',i+1,e.pos+1,e.seg+1,e.t,e.wall,e.up,e.dt,H.diff(e.up,e.t),prev?.seg===e.seg?H.diff(e.t,prev.up):null,
        values.free?null:e.want,e.key,e.code,+e.shift,+e.caps,i-p.i+1,values.free?null:+(e.want===e.key),g?.text,g?.focus,g?.why,e.shiftSide,
        x?+x.eligible:null,x?.eligible?x.mirror:null,x?.eligible?+x.hit:null,
        own?.mirror,own?+own.hit:null,(x?.hit||own?.hit)?r.mirrorNotes?.[e.pos]:null,g?.layer,g?.strategy,f?.signs.join('|'),p.i===i?f?.wpmBefore:null,
        p.i===i?f?.previousHold:null,p.i===i?f?.gap:null,p.i===i?f?.overlap:null,f?.after,f?.next,f?.finger,m?.from,m?.span,m?.skip,m?.dir,m?.back,
        g?.decision?.profile,g?.decision?.features.join('|'),g?.decision?.timing,g?.decision?.state,g?.decision?.method,g?.decision?.weight]);
    }
    for(const a of tr.actions)lines.push([a.kind,'',a.pos+1,a.seg+1,a.t-(a.preMs||0),a.wall-(a.preMs||0),a.up,null,H.diff(a.up,a.t-(a.preMs||0)),null,a.want,a.key,a.code]);
    for(const p of tr.pauses)lines.push(['pause','',p.pos+1,p.seg+1,p.t,p.wall,null,null,null,null,null,null,null,null,null,null,null,null,null,p.reason]);
    for(const p of tr.pauses)if(p.resume!=null)lines.push(['resume','',p.pos+1,p.seg+2,p.t,p.resume]);
    const text=lines.slice(1).sort((a,b)=>a[5]-b[5]);
    const payload=[lines[0],...text].map(line=>Array.from({length:lines[0].length},(_,i)=>enc(line[i])).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\uFEFF',payload],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.download='Такт-'+r.sessionId+'.csv';a.href=url;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function mistakes(){
    if(values.free){$('lab').innerHTML=card('<p>Без образца нет понятия ошибки.</p>');return}
    const s=values.s,total=s.presses-s.correct,bad=s.bad,risk=[{n:0,bad:0,ms:[]},{n:0,bad:0,ms:[]}];
    const wrong=new Map(),bursts=[],events=[],chains=[],shapes=new Map(),fixes=[];
    let traced=0,first=0,repeated=0,inBursts=0,unfinished=0,breaks=0;
    for(const [k,v] of Object.entries(s.keys)){
      for(const [key,n] of Object.entries(v.wrong))wrong.set(k+key,{n,first:0,covered:0,before:new Map(),jump:null});
      for(const f of v.recover)fixes.push(f);
    }
    function shape(key){shapes.set(key,(shapes.get(key)||0)+1)}
    for(const r of rows){
      const d=H.details(r),keys=r.trace.keys;
      for(let j=0;j<2;j++){
        risk[j].n+=d.risk[j].n;risk[j].bad+=d.risk[j].bad;
        for(const x of d.risk[j].ms)risk[j].ms.push(x);
      }
      for(const b of d.clusters){bursts.push({...b,r});inBursts+=b.items.length}
      for(const [k,v] of d.replacements){
        const x=wrong.get(k);x.first+=v.first;x.covered+=v.n;
        for(const [prev,n] of v.before)x.before.set(prev,(x.before.get(prev)||0)+n);
      }
      for(const p of d.list){
        if(!p.bad)continue;
        first++;
        const {e,i}=p,prev=d.list[e.pos-1],next=d.list[e.pos+1];
        if(p.end.want!==p.end.key)unfinished++;
        else if(p.fix==null)breaks++;
        const back=prev?.end.seg===e.seg?prev.e.want:null;
        const ahead=next?.e.seg===e.seg?next.e.want:null;
        const k=e.key,goal=e.want,lang=r.config.lang;
        const from=Course.locate(goal,lang),to=Course.locate(k,lang);
        if(from.key===to.key)shape('Другая форма той же клавиши');
        if(from.row!==undefined&&from.row===to.row&&Math.abs(from.col-to.col)===1)shape('Сосед в том же ряду');
        if(k===back)shape('Совпало с предыдущим знаком');
        if(k===ahead)shape('Совпало со следующим знаком');
        if(goal===' '||k===' ')shape('Задет пробел');
        if(p.errors>1)repeated++;
        if(p.errors>1||p.fix!=null)chains.push({p,r});
        for(let j=0;j<p.attempts;j++){
          const x=keys[i+j];if(x.key===x.want)continue;
          const v=wrong.get(x.want+x.key);
          if(!v.jump||j===0&&!v.jump.first)v.jump={r,index:i+j,first:j===0};
          traced++;
          events.push({r,p,x,back,j});
        }
      }
    }
    const subRows=[...wrong].sort((a,b)=>b[1].n-a[1].n).map(([k,v])=>{
      const before=[...v.before].sort((a,b)=>b[1]-a[1])[0];
      return [mono(safeKey(k[0]))+' → <span class="mono coral">'+safeKey(k[1])+'</span>',
        '<span class="failBar"><i style="width:'+100*v.n/Math.max(1,total)+'%"></i></span>'+fmt(v.n),
        v.covered?fraction(v.first,v.covered):'—',before?mono(safeKey(before[0]))+' × '+fmt(before[1]):'—',
        v.jump?goEvent(v.jump.r,v.jump.index,'Момент '+icon('arrow')):'—'];
    });
    const episode=bursts.slice(0,clusterLimit).map(b=>{
      const label=b.items.slice(0,12).map(p=>'<span>'+safeKey(p.e.want)+'<i>'+safeKey(p.e.key)+'</i></span>').join('');
      return '<div class="clusterLine"><div><b>'+dateText(b.r.startedAt)+'</b><small>С '+time(b.at)+' · '+fmt(b.ms/1000,2)+' с</small></div><div class="mistakeChain">'+label+(b.items.length>12?' …':'')+
        '</div><small>'+fmt(b.items.length)+' поз. · '+fmt(b.total)+' ошиб.</small>'+goEvent(b.r,b.i,'Смотреть '+icon('play'))+'</div>';
    }).join('');
    const n1=risk[1],n0=risk[0];
    const after=(title,v)=>'<div class="riskRow"><small>'+title+'</small><b>'+showPct(ratioPct(v.bad,v.n))+'</b><div><i style="width:'+(ratioPct(v.bad,v.n)||0)+'%"></i></div><small>'+fraction(v.bad,v.n)+' · '+showMs(Takt.quantile(v.ms))+'</small></div>';
    const group=card(head('Серии ошибок','<span class="labTag">'+fmt(bursts.length)+' серий</span>')+
      '<p>Серия начинается с трёх разных позиций с первым промахом за 5 секунд. Пересекающиеся серии объединены. Пауза завершает серию.</p>'+
      (episode?'<div>'+episode+'</div><p>Сверху цель, снизу фактический знак. В сериях '+fraction(inBursts,first)+' первых промахов с известным временем.</p>':'<div class="labBlank">В записанных попытках таких серий пока нет.</div>')+
      (bursts.length>clusterLimit?btn('clusters','Ещё серии'):''));
    const full=events.slice(0,errorLimit).map(({r,p,x,back,j})=>[goEvent(r,p.i+j,time(x.t)),mono((back?safeKey(back)+' → ':'')+safeKey(x.want)),
      '<span class="mono coral">'+safeKey(x.key)+'</span>',fmt(j+1),times(x.dt),times(H.diff(x.up,x.t)),times(p.fix),
      p.focus?mono(pretty(p.focus)):'Обычная']);
    const substitutions=card(head('Что нажималось вместо цели')+'<p>Всего учитывает и повторные попытки. Два следующих столбца используют только записи с точным порядком событий.</p>'+
      (subRows.length?table(['Цель → нажато','Всего','Первые / с записью','Чаще после','В журнале'],subRows):'<div class="labBlank">Промахов в этой серии нет.</div>'));
    const recovery=rows.length?'<div class="labColumns">'+card(head('Сразу после исправления')+'<p>Доля первых промахов на следующем знаке. Под ней — число промахов и медиана времени до верного знака с первой попытки.</p>'+
      after('После исправления',n1)+after('После чистого знака',n0)+'<small>Паузы и интервалы свыше 3 с исключены. Малые выборки дают неточные оценки.</small>')+
      card(head('Что повторяется')+'<p>Признаки могут совпадать. Один знак может быть и соседним, и следующим по образцу.</p>'+
      ([...shapes].sort((a,b)=>b[1]-a[1]).map(([k,n])=>'<div class="shapeRow"><span>'+k+'</span><b>'+fraction(n,first)+'</b></div>').join('')||'<small>Нет совпадений.</small>')+
      '<div class="shapeRow"><span>Несколько промахов на позиции</span><b>'+fmt(repeated)+'</b></div>')+'</div>':'';
    const fix=chains.sort((a,b)=>b.p.errors-a.p.errors||(b.p.fix||0)-(a.p.fix||0)).slice(0,8);
    $('lab').innerHTML=card(head('Цена ошибок',btn('page','Зеркальные ошибки'+(rows.length?' · '+fmt(MirrorView.totals(rows).allHits):'')+' '+icon('arrow'),'mirrors'))+units([['Все промахи',fmt(total),'из '+fmt(s.presses)+' нажатий'],['Первые',fmt(bad),'из '+fmt(s.first)+' позиций'],
      ['Повторные',fmt(total-bad),'на тех же позициях'],['До исправления',times(Takt.quantile(fixes)),'медиана · '+fmt(fixes.length)+' исправл.'],
      ['Время исправлений',fmt(values.spent/1000,1)+' с','от промаха до попадания']])+(rows.length!==series.rows.length?coverage():'')+
      (traced?'<small>В хронологии '+fmt(traced)+' промахов. Не завершены '+fmt(unfinished)+', через паузу исправлены '+fmt(breaks)+'.</small>':''))+
      substitutions+(rows.length?group+recovery:noTrace())+
      (fix.length?card(head('Трудные исправления')+table(['Цель','Нажатия по порядку','До исправления','Момент'],fix.map(({r,p})=>[
        mono(safeKey(p.e.want)),mono(r.trace.keys.slice(p.i,p.i+Math.min(p.attempts,12)).map(k=>'<span class="'+(k.want===k.key?'mint':'coral')+'">'+safeKey(k.key)+'</span>').join(' → ')+(p.attempts>12?' …':'')),
        times(p.fix),goEvent(r,p.i,time(p.e.t))]))):'')+
      (full.length?card(head('Все промахи','<small>'+fraction(full.length,events.length)+'</small>')+'<p>Открой время для перехода к событию. Исправление измерено от первого промаха на позиции.</p>'+
        table(['Время','Переход','Нажато','Попытка','Интервал','Удержание','Исправление','Группа'],full)+(events.length>errorLimit?btn('moreErrors','Ещё 30'):'')
      ):'');
  }
  function histogram(ms){
    if(!ms.length)return '<div class="labBlank">Чистых проходов ещё нет.</div>';
    const sorted=ms.slice().sort((a,b)=>a-b);
    const lo=sorted[0],hi=sorted.at(-1);
    const n=hi===lo?1:Math.min(16,Math.max(3,Math.ceil(Math.sqrt(ms.length))));
    const width=(hi-lo)/n||1,dist=Array(n).fill(0);
    for(const v of sorted)dist[Math.min(n-1,Math.floor((v-lo)/width))]++;
    const max=Math.max(...dist);
    return '<div class="histogram">'+dist.map((v,i)=>{
      const desc=times(lo+i*width)+(n>1?' – '+times(lo+(i+1)*width):'')+' · '+fmt(v)+' зам.';
      return '<div tabindex="0" title="'+desc+'" aria-label="'+desc+'"><b>'+fmt(v)+'</b><i style="height:'+Math.max(0,v/max*86)+'px"></i></div>';
    }).join('')+'</div><div class="labLine"><small>'+times(lo)+'</small><small>'+times(hi)+'</small></div>';
  }
  function dayChart(points,fields){
    const clean=points.filter(p=>fields.some(([field])=>p[field]!=null));
    if(!clean.length)return '<p>Пока нет измерений для графика.</p>';
    const max=clean.reduce((m,p)=>Math.max(m,...fields.map(([k])=>p[k]||0)),1);
    return '<div class="dayChart">'+clean.map(p=>{
      const text=p.day+' · '+fields.map(([key,name])=>name+' '+times(p[key])).join(' · ')+' · n = '+fmt(p.n);
      return '<div class="dayGroup" tabindex="0" title="'+text+'" aria-label="'+text+'"><small>'+fmt(p[fields[0][0]])+'</small><div>'+
        fields.map(([field],i)=>'<i class="day'+i+'" style="height:'+(p[field]!=null?Math.max(1,113*p[field]/max):0)+'px"></i>').join('')+
        '</div><small>'+atDate(p.day)+'</small></div>';
    }).join('')+'</div><div class="dayLeg">'+fields.map(([,name],i)=>'<span><i class="day'+i+'"></i>'+name+'</span>').join('')+'</div>';
  }
  function perDay(label){
    const grouped=new Map();
    for(const r of series.rows){
      const d=Metrics.dayKey(r.startedAt);
      if(!grouped.has(d))grouped.set(d,[]);
      grouped.get(d).push(r);
    }
    const result=[];
    for(const [day,rs] of [...grouped].sort((a,b)=>a[0].localeCompare(b[0]))){
      const b=H.combine(rs,label.length,kind,label,false).bins.get(label);
      if(b)result.push({day,...H.distribution(b.ms),first:b.first,bad:b.bad,legacy:b.legacy});
    }
    return result;
  }
  function comboDetails(v){
    const d=H.distribution(v.ms),reverse=[...v.label].reverse().join(''),rev=comboCache.bins.get(reverse);
    const right=v.label!==reverse&&rev?btn('select','Обратно · '+mono(pretty(reverse))+' '+times(Takt.quantile(rev.ms)),reverse):'';
    const steps=v.steps.map((a,i)=>'<div class="comboStep">'+mono(pretty(comboSize===1?v.label:v.label.slice(i,i+2)))+'<b>'+times(Takt.quantile(a))+'</b><small>'+fmt(a.length)+' зам.</small></div>').join('');
    const pairs=v.label.length===1?'Время входа в клавишу.':'От первого до последнего нажатия.';
    const daily=perDay(v.label),evidence=v.first?fraction(v.bad,v.first):'—';
    const countDay=daily.length;
    let recent='';
    if(countDay>1)recent=card(head('Как менялась связка','<small>'+fmt(countDay)+' дн. с наблюдениями</small>')+
      dayChart(daily,[['p50','Медиана, мс'],['p90','P90, мс']])+
      '<details><summary>По дням с точностью и объёмом выборки</summary>'+
      table(['Дата','Чистых','Медиана','P90',...(values.free?[]:['Промахи на конце'])],daily.map(d=>[d.day,fmt(d.n),times(d.p50),times(d.p90),...(values.free?[]:[d.first?fraction(d.bad,d.first):'—'])]))+'</details>');
    const mistakes=Object.entries(v.confusions).sort((a,b)=>b[1]-a[1]);
    const weak=d.n<5?'<span class="labTag">Меньше 5 замеров</span>':'';
    return '<div id="comboInfo">'+card('<div class="labLine"><h2 class="mono">'+pretty(v.label)+'</h2><div class="labTools">'+weak+right+launch(v.label)+'</div></div>'+
      '<p>'+pairs+' Только попадания с первой попытки, без паузы и переходов дольше 3 с.</p>'+
      units([['Медиана',times(d.p50),fmt(d.n)+' чистых'],['P10',times(d.p10),'быстрый край'],['P90',times(d.p90),'медленный край'],
        ['Разброс MAD',times(d.mad),'типичное отклонение'],...(values.free?[]:[['Промахи',evidence,'на последнем знаке']])])+
      '<div class="labColumns chartDetails"><div><h3>Распределение времени</h3>'+histogram(v.ms)+'</div><div><h3>'+(v.label.length>2?'Шаги внутри связки':'Контекст перехода')+'</h3>'+
      (v.label.length>2&&steps?'<div class="comboSteps">'+steps+'</div>':'')+
      '<div class="shapeRow"><span>Отпускание → нажатие</span><b>'+times(Takt.quantile(v.gaps))+'</b></div>'+
      (values.free?'':'<div class="shapeRow"><span>До промаха</span><b>'+times(Takt.quantile(v.miss))+'</b></div><div class="shapeRow"><span>До исправления</span><b>'+times(Takt.quantile(v.fix))+'</b></div>')+
      '<div class="shapeRow"><span>С остановкой дольше 3 с</span><b>'+(v.splitLegacy&&!v.stalls?'—':fmt(v.stalls)+(v.splitLegacy?' и более':''))+'</b></div>'+
      (mistakes.length?'<p>Вместо последнего знака · '+mistakes.slice(0,6).map(([k,n])=>mono(safeKey(k))+' × '+fmt(n)).join(', ')+'</p>':'')+'</div></div>'+
      (v.legacy||v.splitLegacy?'<p class="labNote">Включены '+fmt(v.legacy)+' чистых замеров из сводок без хронологии. Для них нет части деталей'+(v.label.length===3?', включая промахи на конце':'')+'.</p>':'')+
      '<details><summary>Исходные интервалы · '+fmt(v.ms.length)+'</summary><p class="mono wrap">'+(v.ms.map(n=>fmt(n,1)).join(' · ')||'—')+'</p></details>')+recent+'</div>';
  }
  function combinations(){
    if(!comboCache||comboCache.length!==comboSize||comboCache.kind!==kind){
      comboCache={...H.combine(series.rows,comboSize,kind),length:comboSize,kind};
      const base=Recall.baselines(comboCache.bins);
      for(const v of comboCache.bins.values()){
        const d=H.distribution(v.ms);
        v.p50=d.p50;v.p90=d.p90;v.n=d.n;
        const x=Recall.observe(v,base);
        v.priority=x.score;v.rate=v.first?v.bad/v.first:0;
      }
    }
    const f=filter.replace(/␣/g,' ').replace(/↵/g,'\n');
    const pool=[...comboCache.bins.values()].filter(v=>!f||v.label.includes(f));
    const count=pool.length;
    pool.sort((a,b)=>{
      if(['p50','p90','rate'].includes(sort)){
        const n=sort==='rate'?'first':'n';
        if((b[n]>=5)!==(a[n]>=5))return Number(b[n]>=5)-Number(a[n]>=5);
      }
      return (b[sort]??-1)-(a[sort]??-1)||b.n-a.n||b.first-a.first||a.label.localeCompare(b.label);
    });
    const first=pool[0],size=12;
    if(!word||!comboCache.bins.has(word)||f&&!word.includes(f))word=first?.label||'';
    if(offset>=count)offset=0;
    const filters='<div class="labTools">'+strip('size',{1:'1',2:'2',3:'3',4:'4',5:'5'},comboSize)+
      selectMenu('labOrder',{priority:'По трудности',p50:'По медиане',p90:'По P90',n:'По числу замеров',...(values.free?{}:{bad:'По промахам',rate:'По доле промахов'})},sort,'Сортировка связок')+'</div>';
    const find='<div class="labTools"><input id="labFilter" type="text" spellcheck="false" maxlength="5" value="'+htmlText(filter)+'" aria-label="Поиск сочетаний с учётом регистра" placeholder="Найти связку">'+btn('find','Найти')+(filter?btn('reset','Сбросить'):'')+'</div>';
    const header=card(head('Длина цепочки',filters)+'<div class="labLine labFilterRow">'+strip('kind',{all:'Все',plain:'Обычные',extra:'Подобранные'},kind)+find+
      '</div><small>Строчные и заглавные различаются. ␣ — пробел, ↵ — Enter. Поиск по части цепочки. Для сортировки по времени и доле ошибок выше стоят связки с 5 и более наблюдениями.</small>'+
      (comboCache.covered<series.rows.length?'<p class="labNote">С хронологией · '+comboCache.covered+', с доступными сводками · '+comboCache.partial+'. В сводках с подстройкой обычные и подобранные группы можно разделить для пар. Для точного порядка и цепочек от 4 знаков нужна хронология.</p>':''));
    const entries=pool.slice(offset,offset+size).map(v=>[
      btn('select',mono(pretty(v.label)),v.label,'aria-pressed="'+(word===v.label)+'"'),
      fmt(v.n),times(v.p50),times(v.p90),...(values.free?[]:[v.first?fraction(v.bad,v.first):'—',v.first?showPct(100*v.rate):'—'])]);
    $('lab').innerHTML=header+(first?comboDetails(comboCache.bins.get(word))+
      card('<div id="comboTable">'+head('Все сочетания','<small>'+fmt(offset+1)+'–'+fmt(Math.min(offset+size,count))+' из '+fmt(count)+'</small>')+
        table(['Связка','Чистых','Медиана','P90',...(values.free?[]:['Промахи на конце','Доля'])],entries)+
        '<div class="labLine">'+btn('scroll','← Назад',-size,offset===0?'disabled':'')+btn('scroll','Дальше →',size,offset+size>=count?'disabled':'')+'</div></div>'):
      card('<h3>Подходящих связок пока нет</h3><p>Проверь регистр и длину. Для цепочек нужны соседние символы внутри одного участка.</p>'));
  }
  function motions(){
    const c=series.ref.config,s=values.s,byMotion=new Map(),byFinger=new Map();
    const place=k=>Course.locate(k,c.lang);
    for(const [pair,v] of Object.entries(s.pairs)){
      const a=place(pair[0]),b=place(pair[1]);
      const name=pair.includes('\n')?'Перенос строки':pair.includes(' ')?(pair[0]===' '?'После пробела':'К пробелу'):
        a.key===b.key?'Повтор клавиши':a.id===b.id?'Один палец, разные клавиши':(a.id<4)!==(b.id<4)?'Смена рук':
        a.id<4?'Левая рука подряд':'Правая рука подряд';
      const group=byMotion.get(name)||{ms:[],first:0,bad:0,overlap:0,gap:[],n:0};
      group.first+=v.first;group.bad+=v.bad;
      for(const x of v.ms)group.ms.push(x);
      for(const x of v.gap){group.gap.push(x);if(x<0)group.overlap++}
      byMotion.set(name,group);
    }
    for(const [k,t] of Object.entries(Takt.keyRows(s))){
      const {finger,id}=place(k);
      const group=byFinger.get(id)||{keys:[],ms:[],hold:[],first:0,bad:0,finger};
      group.keys.push(k);group.first+=t.first;group.bad+=t.bad;
      for(const x of t.ms)group.ms.push(x);
      for(const x of t.hold)group.hold.push(x);
      byFinger.set(id,group);
    }
    const ordered=[...byFinger].sort((a,b)=>a[0]-b[0]).map(([,g])=>g);
    const target=Math.max(1,...ordered.map(g=>g.first));
    const lines=ordered.map(g=>'<div class="fingerLine"><span>'+g.finger+'</span><div class="fingerTrack"><i style="width:'+100*g.first/target+'%"></i>'+
      (values.free?'':'<em style="width:'+100*g.bad/target+'%"></em>')+'</div><b>'+fmt(g.first)+'</b><small>'+times(Takt.quantile(g.ms))+'</small></div>').join('');
    const stats=table(['Тип перехода','Цели','Чистых','Медиана','P90','Зазор','Перекрытия',...(values.free?[]:['Первые промахи'])],
      [...byMotion.entries()].sort((a,b)=>b[1].first-a[1].first).map(([k,g])=>[k,fmt(g.first),fmt(g.ms.length),times(Takt.quantile(g.ms)),times(Takt.quantile(g.ms,.9)),
        times(Takt.quantile(g.gap)),fraction(g.overlap,g.gap.length),...(values.free?[]:[fraction(g.bad,g.first)])]));
    const counts=table(['По схеме','Клавиши','Удержание','Вход P90',...(values.free?[]:['Первые промахи'])],ordered.map(g=>[g.finger,mono(g.keys.map(safeKey).join(' ')),
      times(Takt.quantile(g.hold)),times(Takt.quantile(g.ms,.9)),...(values.free?[]:[fraction(g.bad,g.first)])]));
    let left=0,right=0,opposite=0,same=0,unknown=0,caps=0;
    const leads=[],overlaps=[],afterError=[],afterOK=[];
    const actionCounts={};
    for(const r of rows){
      const shift=r.trace.actions.filter(a=>a.kind==='shift');
      const held=new Map();let i=0;
      for(const a of r.trace.actions)actionCounts[a.kind]=(actionCounts[a.kind]||0)+1;
      for(const [j,e] of r.trace.keys.entries()){
        if(e.up!=null)(e.want===e.key?afterOK:afterError).push(H.diff(e.up,e.t));
        const prev=r.trace.keys[j-1];
        if(prev?.up!=null&&e.seg===prev.seg&&prev.up>e.t)overlaps.push(H.diff(prev.up,e.t));
        if(e.caps)caps++;
        while(i<shift.length&&shift[i].wall<=e.wall){
          const a=shift[i++];held.set(a.code,a);
        }
        if(!e.shift)continue;
        const active=[...held.values()].filter(a=>a.seg===e.seg&&(a.up===null||a.up>=e.t)&&['ShiftLeft','ShiftRight'].includes(a.code));
        const code=e.shiftSide||(active.length===1?active[0].code:null);
        if(!['ShiftLeft','ShiftRight'].includes(code)){unknown++;continue}
        const a=active.find(s=>s.code===code),isLeft=code==='ShiftLeft';
        if(isLeft)left++;else right++;
        const key=place(e.key);
        if(key.shift){if((key.id>=4)===isLeft)opposite++;else same++}
        if(a)leads.push(H.diff(e.t,a.t-(a.preMs||0)));
      }
    }
    $('lab').innerHTML=card(head('Нагрузка по схеме')+'<p>Распределение целей по стандартной постановке. Браузер определяет клавишу. Каким пальцем ты нажал, знаешь только ты.</p>'+
      '<div class="fingerChart">'+lines+'</div><p>Длина — число позиций. '+(values.free?'':'Коралловая часть — первые промахи. ')+'Справа — медиана чистого входа.</p>'+
      '<details><summary>Клавиши и удержание</summary>'+counts+'</details>')+
      card(head('Рука и направление')+'<p>Совпадение пальца и руки определяется по образцу. Отрицательный зазор означает, что следующая клавиша нажата раньше отпускания предыдущей.</p>'+stats)+
      (rows.length?card(head('Фактические движения')+units([['Удержание',times(Takt.quantile(afterOK)),fmt(afterOK.length)+' верных'],
        ...(values.free?[]:[['При промахе',times(Takt.quantile(afterError)),fmt(afterError.length)+' зам.']]),
        ['Перекрытие',times(Takt.quantile(overlaps)),fmt(overlaps.length)+' случаев'],['Backspace',fmt(actionCounts.erase||0),'попыток стереть'],
        ['Автоповтор',fmt(actionCounts.repeat||0),'вне точности']])+
        (left+right+unknown+caps?'<h3>Регистр и Shift</h3>'+units([['Левый Shift',fmt(left)],['Правый Shift',fmt(right)],['Без стороны',fmt(unknown)],
          ['Другой рукой',fraction(opposite,opposite+same)],['От Shift до знака',times(Takt.quantile(leads))],['С Caps Lock',fmt(caps)]])+
          '<p>Сторону определяем по коду Shift. Отсчёт для первой заглавной включает Shift, зажатый перед началом на этой странице. Счётчик отражает число знаков с Shift.</p>':'')+coverage()):noTrace());
  }
  function memoryPane(){
    const r=series.ref,c=r.config;
    const ordinary=Recall.intervals(series.rows);
    const comparable=allSessions().filter(x=>x.config.subset===c.subset&&x.config.lang===c.lang&&x.technique===r.technique&&
      x.hintsUsed===r.hintsUsed&&x.config.style==='probe'&&x.limitSec===60&&x.stop==='timer');
    const controls=Recall.intervals(comparable);
    const points=cycle?ordinary:ordinary.slice(-28);
    const selectDays=ordinary.length>28?btn('expandDays',cycle?'Последние 28 дней':'Все дни'):'';
    const timeline=card(head('Обычный материал по дням',selectDays)+
      '<p>Чистые переходы внутри групп в выбранной серии. По горизонтали — дни с замерами. Пустые дни ничего не добавляют к твоему результату.</p>'+
      dayChart(points,[['p50','Медиана, мс'],['p90','P90, мс'],['extra','Подобранные, медиана, мс']])+
      '<details><summary>Время и точность по дням</summary>'+table(['Дата','Чистых','Медиана','P90','Подобранных',...(values.free?[]:['Первые промахи','С первого раза'])],
        ordinary.map(d=>[d.day,fmt(d.n),times(d.p50),times(d.p90),fmt(d.extraN),...(values.free?[]:[fraction(d.bad,d.first),showPct(d.accuracy)])]))+'</details>');
    const target=c.subset==='custom'?'home':c.subset;
    const slices=card(head('Минутный срез',activeTraining()||!Object.hasOwn(Course.stages,target)?'':'<button class="btn ghost" data-stage="'+target+'" data-probe="yes">'+icon('clock')+'Пройти срез</button>')+
      '<p>Один и тот же порядок, без подстройки. Только завершённые минуты для этого этапа, языка, постановки и подсказок. Повторение знакомого образца может само ускорить набор. Сверяй с обычными группами.</p>'+
      (controls.length?dayChart(controls.slice(-28),[['p50','Медиана, мс'],['p90','P90, мс']])+
        table(['Дата','Цели','Первые промахи','С первого раза','Чистых','Медиана','P90'],controls.map(d=>[d.day,fmt(d.first),fmt(d.bad),showPct(d.accuracy),fmt(d.n),times(d.p50),times(d.p90)])):
        '<div class="labBlank">Здесь появится первый сопоставимый минутный срез.</div>'));
    if(!Adapt.eligible(c)){
      $('lab').innerHTML=timeline+(c.style==='free'||c.subset==='custom'?'':slices)+card(head('Отдельный режим')+
        '<p>Эти измерения остаются в архиве отдельно. Для подстройки выбери «Микс», «Группы», «Слова» или один из этапов с текстом.</p>');return;
    }
    const profile=getRecall(c,r.hintsUsed,r.limitSec,r.technique);
    const {records,days,stagePriorities:priorities,list,today}=profile;
    const shared=Adapt.sortCandidates(profile.transfers.values());
    const sources=[...new Set(profile.shared.rows.map(x=>configTitle(x.config)))];
    const counts=new Map();
    for(const x of series.rows)for(const g of x.trace?.groups||[]){
      if(g.focus&&g.layer)counts.set(g.layer,(counts.get(g.layer)||0)+1);
    }
    const choices=counts.size?card(head('Почему появлялись группы')+
      '<p>Сколько групп ты начал в выбранной серии. Учитываются записи с источником подбора. Клавиша в обычном потоке сюда не входит.</p>'+
      units(Object.entries(Chronicle.layers).map(([k,title])=>[title,fmt(counts.get(k)||0)]))):'';
    const transfer=card(head('Общая память','<span class="labTag">'+fmt(shared.length)+' для проверки</span>')+
      '<p>Перенос из других условий · '+fmt(profile.shared.rows.length)+' подх. за '+fmt(profile.shared.days.size)+' дн.'+
      (sources.length?' · '+sources.slice(0,5).join(', ')+(sources.length>5?' и ещё '+fmt(sources.length-5):''):'')+
      (profile.checks?' · отдельных проверок '+fmt(profile.checks):'')+'. Раскладка '+c.lang.toUpperCase()+', постановка «'+topics[r.technique]+'».</p>'+
      (shared.length?table(['Движение','Почему вернётся','Промахи / цели','К своему темпу'],shared.slice(0,memorized).map(x=>[
        mono(pretty(x.label)),x.mirror?'Зеркало · '+safeKey(x.mirror.mirror):x.review?'Разовая проверка':x.wrong?(x.confusedWith?'Замена на '+safeKey(x.confusedWith):'Ошибки'):'Задержка',
        x.first?fraction(x.bad,x.first):'—',x.ratio==null?'—':fmt(x.ratio,2)+' ×']))+
        '<p>На новом этапе проверяем знакомые движения с меньшим весом. 1,5 × означает, что переход занимал в полтора раза больше времени, чем похожие движения в исходном упражнении. Достаточные замеры здесь заменяют старую оценку.</p>':
        '<p>Пока нет движений для переноса. В этой таблице остаются только подходящие для текущего упражнения связки без достаточной местной проверки.</p>'));
    const pick=list.slice(0,memorized);
    const rowsTable=pick.map(p=>{
      const last=p.last,relative=last.ratio===null?'—':(last.ratio>=1?'+':'')+fmt(100*(last.ratio-1),1)+'%';
      const label=btn('detailCombo',mono(pretty(p.label)),p.label);
      const due=p.due==null?'—':p.due<=today?'при встрече':atDate(Recall.dayLabel(p.due));
      const days=p.events.slice(-12).map(e=>{
        const text=Recall.dayLabel(e.day)+' · '+times(e.ms)+' · '+fraction(e.bad,e.first)+' промахов'+(e.pooled?' · с накоплением':'');
        return '<i class="'+(e.score?'hard':e.clean?'calm':'mixed')+'" title="'+text+'" aria-label="'+text+'"></i>';
      }).join('');
      return [label,'<span class="statusText">'+p.state+'</span><div class="miniDays">'+days+'</div>',
        fraction(p.weakDays,p.days),times(last.ms)+(last.pooled?' *':''),relative,fraction(last.bad,last.first),fmt(p.streak),due];
    });
    const box=card(head('Память этапа','<span class="labTag">Весь архив</span>')+
      '<p>Одинаковые упражнение, язык, формат, постановка, подсказки и таймер. Берём обычные группы с подстройкой и без неё. Фильтр периода действует на график ниже.</p>'+
      units([['Подходов',fmt(profile.rows.length)],['Дней',fmt(days.size)],['Движений',fmt(records.size)],['Повторялись трудности',fmt(list.filter(p=>p.weakDays>1).length)],['К проверке',fmt([...priorities.values()].filter(p=>p.review).length)]])+
      (pick.length?table(['Связка','Последние дни','Сигнал / дни','Медиана','К фону','Промахи','Проверок','Следующая'],rowsTable)+
        '<p>Коралловый — трудность, зелёный — чисто, жёлтый — промежуточное наблюдение. В столбцах — последняя достаточная выборка. Звёздочка означает накопление за несколько дней. «К фону» сравнивает с твоим темпом в тот же день. Выбери связку для просмотра в текущей серии.</p>':
        '<div class="labBlank">Устойчивых сигналов пока нет. Для отдельной клавиши нужно от 8 наблюдений, для связки от 5.</div>')+
      '<details><summary>Как работает проверка</summary><p>Первые промахи и время рассматриваются отдельно. Для задержки сравниваем с медианой похожих переходов. Приоритет появляется выше +25% и уходит ниже +15%. Для проверки важны чистые попытки в обычном материале на новом дне. Интервалы — 1, 3, 7, 14, затем 30 дней. Даты служат ориентиром, пропуск не снижает результат. Срезы хранятся отдельно.</p></details>');
    const mirrorMemory=profile.mirrors.size?card(head('Зеркальные ошибки',btn('page','Сравнить в серии '+icon('arrow'),'mirrors'))+
      '<p>Дополнительный приоритет по обычным группам за последние '+Mirror.limits.days+' дней. Здесь учитываются твои отметки.</p>'+
      table(['Цель','Нажато','Совпало','Для подбора','Фон'],[...profile.mirrors.values()].map(v=>[
        mono(pretty(v.label)),mono(safeKey(v.mirror)),fraction(v.hits,v.first),fraction(v.support,v.first),fraction(v.controlHits,v.control)]))):'';
    const more=Math.max(list.length,shared.length)>memorized?btn('memoryMore','Показать больше движений'):'';
    $('lab').innerHTML=choices+transfer+box+more+mirrorMemory+timeline+slices;
  }
  function activeTraining(){return run?.state==='running'||run?.state==='paused'}
  return {tabs,open,mount,click,change,active,stop};
})();
