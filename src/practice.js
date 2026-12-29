const defaults={lang:'en',subset:'home',style:'mix',groups:[],limit:0,hints:true,sound:false,focus:false,size:'regular',adaptive:true,trace:true,memoryFor:'new',goal:'auto',mixWeights:Purpose.defaults.slice(),experiments:true};
function checkedPrefs(source){
  const p={...defaults};
  if(!source||typeof source!=='object')return p;
  for(const k of Object.keys(p))if(typeof source[k]===typeof p[k])p[k]=source[k];
  p.goal=Purpose.cleanGoal(p.goal);
  p.mixWeights=Purpose.valid(p.mixWeights)?p.mixWeights.slice():Purpose.defaults.slice();
  if(!['en','ru'].includes(p.lang)||!(Object.hasOwn(Takt.subsets,p.subset)||Course.deck(p.subset))||
    !Object.hasOwn(Takt.formats,p.style)||![0,30,60,180,300].includes(p.limit)||!Array.isArray(p.groups)||
    p.groups.some(g=>typeof g!=='string')||p.groups.join(' ')!==Takt.parseGroups(p.groups.join(' '),p.lang).join(' ')||
    !['small','regular','large'].includes(p.size)||!(p.memoryFor==='latest'||Object.hasOwn(topics,p.memoryFor)))
      return {...defaults,trace:p.trace};
  return p;
}
let prefs=checkedPrefs(local.get('settings'));
let screenName='practice',run,generate,queue=[],starts=[],cursor=0,failed=new Set(),lastWidth=0,lineLength=0;
let nodes=[],keyNodes=new Map(),statusText='',errorShown=false,waitDraft=0,intervalTimer=null;
const downTimes=new Map(),shiftSides=new Set();
let audioCtx=null;
let focusedWord=false,profile=null,coach=null,monitor=null,lastBurst=-1,recentMistakes=[];
const active=()=>run?.state==='running'||run?.state==='paused';
const freeMode=()=>run?.data.config.style==='free';
function savePrefs(){local.set('settings',prefs);if(localServer&&dbReady)writePrefs(prefs)}
function sound(ok){
  if(!prefs.sound)return;
  try{
    audioCtx??=new (window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});
    const ctx=audioCtx,osc=ctx.createOscillator(),g=ctx.createGain(),now=ctx.currentTime;
    osc.type=ok?'sine':'triangle';osc.frequency.setValueAtTime(ok?670:255,now);
    osc.frequency.exponentialRampToValueAtTime(ok?300:104,now+.045);
    g.gain.setValueAtTime(.04,now);g.gain.exponentialRampToValueAtTime(.0001,now+(ok?.045:.105));
    osc.connect(g);g.connect(ctx.destination);osc.start(now);osc.stop(now+.12);
  }catch{}
}
function appearance(){
  document.body.classList.toggle('focusMode',prefs.focus);
  document.body.dataset.size=prefs.size;
  $('sound').innerHTML=icon(prefs.sound?'sound':'silent');
  $('sound').setAttribute('aria-pressed',String(prefs.sound));
  $('sound').title=prefs.sound?'Выключить звук':'Включить звук';
  $('sound').setAttribute('aria-label',$('sound').title);
  $('hintToggle').innerHTML=icon(prefs.hints?'hide':'show')+(prefs.hints?'Скрыть клавиши':'Показать клавиши');
  $('hintToggle').setAttribute('aria-pressed',String(prefs.hints));
  $('keyboard').hidden=!prefs.hints;
}
function newSet(config,limit=prefs.limit,pin=''){
  Object.assign(prefs,Takt.recipe(config.lang,config.subset,config.style,config.groups),{limit});
  savePrefs();resetPractice(pin);
}
function resetPractice(pin=''){
  const config=Takt.recipe(prefs.lang,prefs.subset,prefs.style,prefs.groups);
  Object.assign(prefs,config);
  if(Adapt.eligible(config)&&prefs.adaptive)config.adapt=Adapt.blank();
  $('adaptToggle').hidden=!Adapt.eligible(config);
  $('adaptToggle').setAttribute('aria-pressed',String(Adapt.activeIn(config)));
  run=new Chronicle.Session(config,prefs.limit,prefs.hints,undefined,prefs.trace);
  const rows=allSessions(),seed=rows.find(r=>Recall.compatible(r,config,prefs.hints,prefs.limit,r.technique)&&Recall.dayNumber(r.startedAt)<=Recall.dayNumber(Date.now()));
  const technique=Object.hasOwn(topics,prefs.memoryFor)?prefs.memoryFor:seed?.technique||run.data.technique;
  profile=getRecall(config,prefs.hints,prefs.limit,technique);
  coach=Coach.make(config,profile,prefs,run.data,pin);
  Protocol.study(run.data,prefs,coach);
  monitor=run.data.trace?.study?Watch.stream(run.data):null;
  generate=Adapt.trainer(config,[],Math.random,pin,profile,coach);
  generate.refresh(run.data.stats);
  if(run.data.trace)run.data.trace.basis=Adapt.activeIn(config)?Recall.basis(profile,generate.priorities()):
    {technique,sessions:0,days:0,mirrorPairs:[],mirrorKeys:[],priorities:[]};
  recentMistakes=[];lastBurst=-1;
  $('traceBadge').innerHTML=icon('dot')+(prefs.trace?'Запись нажатий':'Только сводка');
  $('traceBadge').classList.toggle('enabled',!!prefs.trace);
  const days=new Set([...profile.days.keys(),...profile.shared.days.keys()]);
  $('recallLabel').dataset.normal='Память'+(days.size?' · '+days.size+' дн.':'');
  $('recallLabel').textContent=$('recallLabel').dataset.normal;
  $('recallButton').hidden=!Adapt.eligible(config);
  $('stageNumber').textContent='· '+String(Math.max(0,Object.keys(Course.stages).indexOf(config.subset))+1).padStart(2,'0')+' / '+Object.keys(Course.stages).length;
  $('formatPicker').hidden=Course.material(prefs.subset);
  $('setPicker').title=Course.material(prefs.subset)?'Открыть маршрут':'Сменить набор клавиш';
  $('language').title=Course.isCode(config.subset)?'Для кода нужна английская раскладка':'Сменить раскладку';
  document.body.classList.toggle('extended',Course.deck(config.subset));
  queue=[];starts=[];cursor=0;focusedWord=false;failed.clear();errorShown=false;downTimes.clear();shiftSides.clear();
  $('setName').textContent=configTitle(config)+(config.style==='probe'&&Course.material(config.subset)?' · Срез':'');
  $('language').textContent=prefs.lang.toUpperCase();
  $('formatName').textContent=prefs.style==='exact'?'Своя серия':Takt.formats[config.style];
  $('formatPicker').title= prefs.style==='exact'?'Изменить сочетания':'Вариант упражнения';
  for(const b of document.querySelectorAll('[data-time]'))b.setAttribute('aria-pressed',String(Number(b.dataset.time)===prefs.limit));
  $('speed').textContent=$('accuracy').textContent=$('interval').textContent='—';
  $('typed').textContent='';$('progress').style.width='0';
  appearance();buildKeys();renderLines();updateState();displayHUD();
  hint(freeMode()?(prefs.trace?'Без образца · набранные символы сохраняются':'Без образца · домашний ряд и пробел'):Course.material(config.subset)?'↵ — нажми Enter. Отступы набирай пробелом.':'Начни печатать, чтобы запустить тренировку');
  focusTyping();
}
function updateState(){
  for(const b of document.querySelectorAll('.hero button, #routeButton'))b.disabled=active();
  $('finish').disabled=$('pause').disabled=!active();
  $('pausePane').hidden=run.state!=='paused';
  $('pause').innerHTML=icon(run.state==='paused'?'play':'pause');
  $('pause').title=run.state==='paused'?'Продолжить (Esc)':'Пауза (Esc)';
  $('pause').setAttribute('aria-label',$('pause').title);
  $('capture').disabled=!dbReady||run.state==='paused'||run.state==='finished';
  document.body.classList.toggle('isRunning',run.state==='running');
  clearInterval(intervalTimer);
  if(run.state==='running')intervalTimer=setInterval(tick,100);
}
function focusTyping(force=false){
  if(screenName==='practice'&&!$('modal').open&&!$('capture').disabled&&(force||!matchMedia('(pointer:coarse)').matches)){
    $('capture').focus({preventScroll:true});
  }
}
function buildKeys(){
  const all=Takt.layouts[prefs.lang];
  const used=prefs.subset==='custom'?prefs.groups.join(''):Takt.chars(prefs.lang,prefs.subset);
  $('caps').replaceChildren();keyNodes.clear();
  const large=Course.deck(prefs.subset);
  const keys=large?Course.rows[prefs.lang]:[all];
  keys.forEach((line,i)=>{
    if(large&&i===0&&![...line+Course.raised[prefs.lang][i]].some(k=>used.includes(k)))return;
    const strip=large?document.createElement('div'):$('caps');
    if(large){strip.className='boardRow row'+i;$('caps').append(strip)}
    const content=line+(large&&i===2&&Course.material(prefs.subset)?'\n':'');
    [...content].forEach(k=>{
      const high=Course.raised[prefs.lang][i]?.[line.indexOf(k)];
      const el=document.createElement('div');
      el.className='cap'+([all[3],all[6]].includes(k)?' rest':'')+(!used.includes(k)&&(!large||!high||!used.includes(high))?' dormant':'');
      el.textContent=viewKey(k);strip.append(el);keyNodes.set(k,el);
      if(large&&high&&used.includes(high)&&!/\p{L}/u.test(k)){
        const small=document.createElement('small');small.textContent=high;el.append(small);
      }
    });
  });
  keyNodes.set(' ',$('space'));
}
function hint(text,error=false){
  if(statusText===text&&$('guidance').classList.contains('err')===error)return;
  statusText=text;
  $('guidance').innerHTML=icon(error?'info':'dot')+'<span>'+htmlText(text)+'</span>';
  $('guidance').classList.toggle('err',error);
}
function highlight(){
  if(freeMode()){
    keyNodes.forEach(el=>el.classList.remove('expected','pressed','miss'));
    $('finger').textContent='Свободный набор · точность не оценивается';
    return;
  }
  const expected=queue[cursor];
  if(expected==null)return;
  const place=Course.locate(expected,prefs.lang);
  for(const [k,node] of keyNodes)node.classList.toggle('expected',k===place.key);
  $('finger').textContent=expected===' '?'Пробел · большой палец':(expected==='\n'?'Enter':viewKey(expected))+'  ·  '+place.finger+(place.shift?' + '+place.shift:'');
}
function refreshSelection(){
  generate.refresh(run.data.stats,lastBurst,Recall.recent(run.data.trace,run.data.config));
  const rest=generate.feedback().rest,label=$('recallLabel');
  label.textContent=rest?'Память · передышка':label.dataset.normal;
  $('recallButton').title=rest?'Подбор временно отложен. Открой память, чтобы узнать причину':'Как тренажёр выбрал материал';
}
function renderLines(){
  const box=$('lines');
  if(!box.clientWidth||!generate)return;
  lastWidth=box.clientWidth;
  const fontSize=parseFloat(getComputedStyle(box).fontSize);
  const cols=Math.max(15,Math.floor((lastWidth-3)/(.612*fontSize)));
  if(freeMode()){
    if(queue.length>=cols*3)queue.splice(0,queue.length-cols*2);
    box.replaceChildren();
    for(let row=0;row<3;row++){
      const line=document.createElement('div');line.className='textRow';
      const chunk=queue.slice(row*cols,(row+1)*cols);
      const typed=document.createElement('b');typed.className='good';typed.textContent=chunk.join('');
      line.append(typed);
      if(Math.floor(queue.length/cols)===row){
        const caret=document.createElement('span');caret.innerHTML='<i id="caret"></i> ';
        line.append(caret);
        if(!queue.length)line.append('Печатай в своём ритме');
      }
      box.append(line);
    }
    highlight();return;
  }
  // Планируем только новую часть строки. Символы, которые уже видны, остаются на месте.
  refreshSelection();
  if(cursor>=cols||cursor>0&&queue.lastIndexOf(' ',cols-1)<cursor){
    const trim=cursor>=cols?cursor:Math.max(queue.lastIndexOf(' ',cursor-1),queue.lastIndexOf('\n',cursor-1))+1;
    if(trim){queue.splice(0,trim);starts.splice(0,trim);cursor-=trim;failed=new Set([...failed].filter(i=>i>=trim).map(i=>i-trim))}
  }
  const fragment=document.createDocumentFragment();nodes=[];
  let pos=0;
  for(let row=0;row<3;row++){
    let end=pos+cols;
    while(queue.length<end){
      const unit=generate.next(),word=unit.word;
      if(queue.length){queue.push(Course.material(prefs.subset)?'\n':' ');starts.push(null)}
      queue.push(...word);starts.push(unit,...Array(word.length-1).fill(null));
    }
    const newline=queue.indexOf('\n',pos);
    if(newline>=pos&&newline<end)end=newline+1;
    else{
      while(end>pos&&queue[end-1]!==' ')end--;
      if(end===pos||!queue.slice(pos,end).join('').trim())end=pos+cols;
    }
    if(!row)lineLength=end;
    const line=document.createElement('div');line.className='textRow';
    for(;pos<end;pos++){
      const el=document.createElement('span');el.textContent=queue[pos]==='\n'?'↵':queue[pos];
      if(pos<cursor)el.className=failed.has(pos)?'fixed':'good';
      nodes[pos]=el;line.append(el);
    }
    fragment.append(line);
  }
  box.replaceChildren(fragment);updateCaret();highlight();
}
function updateCaret(){
  const cell=nodes[cursor];if(!cell)return;
  cell.className='next'+(queue[cursor]===' '?' space':'')+(errorShown?' wrong':'');
  let caret=$('caret');if(!caret){caret=document.createElement('i');caret.id='caret'}
  cell.append(caret);
}
function advance(){
  const current=nodes[cursor];if(current)current.className=failed.has(cursor)?'fixed':'good';
  cursor++;errorShown=false;
  if(cursor>=lineLength){
    queue.splice(0,cursor);starts.splice(0,cursor);cursor=0;failed.clear();renderLines();
  }else{updateCaret();highlight()}
}
function displayHUD(t=performance.now()){
  const ms=run.elapsed(t),s=run.data.stats;
  $('clock').textContent=clocks(prefs.limit?Math.ceil(Math.max(0,prefs.limit-ms/1000)):Math.floor(ms/1000));
  if(prefs.limit)$('progress').style.width=Math.min(100,ms/(prefs.limit*10))+'%';
  if(s.presses){
    $('speed').textContent=ms>=5000?fmt(12000*s.correct/ms):'—';
    $('accuracy').textContent=freeMode()?'—':fmt(100*s.correct/s.presses,1);
    $('typed').textContent=fmt(s.correct)+' зн.';
  }
}
function tick(){
  const t=performance.now();
  if(run.expired(t))return finishSession('timer',t);
  monitor?.(run.elapsed(t));displayHUD(t);
}
function pauseSession(reason='Таймер и замеры остановлены'){
  if(run.state!=='running')return;
  const t=performance.now();if(run.expired(t))return finishSession('timer',t);
  monitor?.(run.elapsed(t));run.pause(t,reason);recentMistakes=[];$('pauseText').textContent=reason;
  downTimes.clear();shiftSides.clear();keyNodes.forEach(el=>el.classList.remove('pressed','miss'));
  $('interval').textContent='—';displayHUD(t);updateState();writeDraft();
}
function resumeSession(){
  if(run.state!=='paused'||screenName!=='practice'||$('modal').open)return;
  run.resume(performance.now());updateState();focusTyping(true);
}
function writeDraft(){
  clearTimeout(waitDraft);waitDraft=0;
  if(!active())return;
  const t=performance.now();
  const draft=run.snapshot(t,'recovered');
  if(!local.set('draft',draft)&&!db)syncSaveLabel();
  if(localServer)writeCheckpoint(draft);
}
function scheduleDraft(){
  if(!waitDraft)waitDraft=setTimeout(writeDraft,2500);
}
async function finishSession(stop='manual',t=performance.now()){
  if(!active())return;
  monitor?.(run.elapsed(t));
  const data=run.finish(t,stop);
  clearTimeout(waitDraft);waitDraft=0;updateState();$('recovery').hidden=true;
  const saved=saveLocal(data);
  const write=autoFile(data);
  Statistics.prefer(data);
  openReport(data,true);
  const stored=await saved,onDisk=await write;
  if(localServer?onDisk:stored){
    const draft=local.get('draft');if(draft?.sessionId===data.sessionId)local.drop('draft');
  }
  updateDiskStatus(data);
}
function normalizedTime(e){
  const t=performance.now();
  return e.timeStamp>0&&Math.abs(e.timeStamp-t)<120000?e.timeStamp:t;
}
function stroke(raw,code,t,modifiers={}){
  if(!dbReady||screenName!=='practice'||$('modal').open||run.state==='paused'||run.state==='finished')return;
  if(run.expired(t))return finishSession('timer',t);
  if(!raw||raw.length!==1)return;
  const actual=raw,want=freeMode()?actual:queue[cursor];
  if((prefs.lang==='en'?/[а-яё]/i:/[a-z]/i).test(actual)){
    run.action('layout',code,t,{key:actual,want:freeMode()?null:want});
    if(active())pauseSession('Переключи раскладку на '+prefs.lang.toUpperCase());
    hint('Переключи раскладку на '+prefs.lang.toUpperCase(),true);return;
  }
  if(freeMode()&&!(Takt.layouts[prefs.lang]+' ').includes(actual)){
    run.action('outside',code,t,{key:actual});
    hint('Только домашний ряд · '+Takt.layouts[prefs.lang].toUpperCase(),true);return;
  }
  if(!Chronicle.printable(actual)){hint('Нужна клавиша '+viewKey(want),true);return}
  const first=run.state==='ready';
  const firstTry=run.errorAt===null;
  const outcome=run.press(want,actual,code,t,undefined,{...modifiers,group:starts[cursor]});
  if(!outcome)return;
  if(starts[cursor]!=null){
    focusedWord=Boolean(starts[cursor].focus);
    Adapt.logStart(run.data.config,starts[cursor].focus);starts[cursor]=null;
  }
  if(focusedWord)Adapt.logPair(run.data.config,outcome);
  if(first)updateState();
  const {ok,dt}=outcome;
  if(ok){
    if(freeMode()){queue.push(actual);renderLines()}else advance();
    hint(prefs.limit?'Идёт тренировка':'Дзен · без ограничения времени');
  }else{
    if(firstTry){
      recentMistakes=recentMistakes.filter(x=>t-x<=5000);
      recentMistakes.push(t);
      if(recentMistakes.length>=3){
        lastBurst=run.data.stats.first;
        refreshSelection();
      }
    }
    failed.add(cursor);errorShown=true;updateCaret();
    hint('Нажата '+(actual===' '?'клавиша пробела':viewKey(actual))+' · повтори '+(want===' '?'пробел':viewKey(want)),true);
  }
  const base=Course.locate(actual,prefs.lang).key;
  if(prefs.hints&&keyNodes.has(base)){
    const el=keyNodes.get(base);el.classList.add(ok?'pressed':'miss');downTimes.set(code,el);
  }
  $('interval').textContent=fmt(dt);
  sound(ok);displayHUD(t);scheduleDraft();
}
function release(code,t){
  run?.release(code,t);
  const el=downTimes.get(code);
  if(el){el.classList.remove('pressed','miss');downTimes.delete(code)}
}
$('surface').addEventListener('click',e=>{if(!e.target.closest('button')&&!$('modal').open)focusTyping(true)});
document.addEventListener('keydown',e=>{
  if($('modal').open||screenName!=='practice'||e.isComposing||e.altKey)return;
  if(e.key==='Escape'&&active()){
    e.preventDefault();if(!e.repeat)run.state==='paused'?resumeSession():pauseSession();return;
  }
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&active()){
    e.preventDefault();if(!e.repeat)finishSession();return;
  }
  if(e.metaKey||e.ctrlKey||run.state==='paused'||run.state==='finished')return;
  if(e.target!==$('capture')&&e.target!==document.body)return;
  const code=e.code||e.key,t=normalizedTime(e);
  if(e.key==='Shift'||e.key==='CapsLock'){
    if(e.key==='Shift'&&['ShiftLeft','ShiftRight'].includes(code))shiftSides.add(code);
    if(!e.repeat)run.action(e.key==='Shift'?'shift':'caps',code,t);return;
  }
  if(e.key==='Tab'&&run.state==='running'){run.action('tab',code,t);pauseSession('Фокус перешёл к управлению. Отступы в коде набирай пробелом.');return}
  if(e.key==='Backspace'){
    run.action(e.repeat?'repeat':'erase',code,t);
    e.preventDefault();hint(freeMode()?'В этом режиме измеряются все нажатия ряда, без стирания.':'Просто нажми нужную клавишу. Стирать не нужно.');return;
  }
  if(e.key.length!==1&&!(e.key==='Enter'&&(active()||Course.material(prefs.subset))))return;
  e.preventDefault();
  if(e.repeat){run.action('repeat',code,t,{key:e.key,want:queue[cursor]});return}
  const shiftSide=e.shiftKey?(shiftSides.size===2?'both':shiftSides.values().next().value):null;
  stroke(e.key==='Enter'?'\n':e.key,code,t,{shift:e.shiftKey,shiftSide,caps:!!e.getModifierState?.('CapsLock')});
});
document.addEventListener('keyup',e=>{if(e.key==='Shift')shiftSides.delete(e.code);if(active()||run?.state==='ready'&&e.key==='Shift')release(e.code||e.key,normalizedTime(e))});
$('capture').addEventListener('beforeinput',e=>{
  if(e.cancelable)e.preventDefault();
  if((e.inputType==='insertText'&&e.data?.length===1||e.inputType==='insertLineBreak'&&Course.material(prefs.subset))&&!e.isComposing){
    const t=normalizedTime(e);
    stroke(e.inputType==='insertLineBreak'?'\n':e.data,'virtual',t);
    // Для экранной клавиатуры нет достоверного времени отпускания.
    run.holds.delete('virtual');
    downTimes.get('virtual')?.classList.remove('pressed','miss');downTimes.delete('virtual');
  }
});
$('capture').addEventListener('input',e=>{e.target.value=''});
for(const event of ['paste','drop'])$('capture').addEventListener(event,e=>e.preventDefault());
window.addEventListener('blur',()=>{shiftSides.clear();run?.preShift.clear();pauseSession('Окно потеряло фокус. Можно продолжить с той же буквы.')});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseSession('Ты ушёл со вкладки. Замер приостановлен.')});
window.addEventListener('pagehide',()=>{pauseSession();writeDraft()});
