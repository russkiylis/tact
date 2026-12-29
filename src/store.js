'use strict';
const $=id=>document.getElementById(id);
const htmlText=str=>String(str).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,max=0)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:max});
const showMs=n=>n==null?'—':fmt(n)+' мс';
const showPct=n=>n==null?'—':fmt(n,1)+'%';
const viewKey=k=>k===' '?'␣':k==='\n'?'↵':/[A-ZА-ЯЁ]/.test(k)?'⇧'+k:k.toUpperCase();
const safeKey=k=>htmlText(viewKey(k));
const clocks=sec=>String(Math.floor(sec/60)).padStart(2,'0')+':'+String(Math.floor(sec%60)).padStart(2,'0');
const dateText=iso=>new Date(iso).toLocaleString('ru-RU',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
const topics={unknown:'Не указано',new:'Новая',habit:'Привычная',mixed:'Смешанная'};
const boolLabels={unknown:'Не помню',no:'Нет',yes:'Да'};
const configTitle=c=>Course.deck(c.subset)?Course.title(c):Takt.subsets[c.subset][0];
const configsEqual=(a,b)=>a.lang===b.lang&&a.subset===b.subset&&a.style===b.style&&a.groups.join(' ')===b.groups.join(' ');
const allSessions=()=>Array.from(archive.values()).sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
const archive=new Map(), filesSaved=new Map();
let timerMessage=0;
function toast(text){
  $('toast').textContent=text;$('toast').hidden=false;
  clearTimeout(timerMessage);timerMessage=setTimeout(()=>$('toast').hidden=true,3900);
}
const local={
  get(k,fall=null){try{return JSON.parse(localStorage.getItem('takt-'+k))??fall}catch{return fall}},
  set(k,value){try{localStorage.setItem('takt-'+k,JSON.stringify(value));return true}catch{return false}},
  drop(k){try{localStorage.removeItem('takt-'+k)}catch{}}
};
function checkRecord(r){
  const nat=n=>Number.isSafeInteger(n)&&n>=0, num=n=>Number.isFinite(n)&&n>=0;
  const fields=(o,names)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===names.length&&names.every(k=>Object.hasOwn(o,k));
  const arr=(a,negative=false)=>Array.isArray(a)&&a.every(n=>Number.isFinite(n)&&(negative||n>=0));
  const stamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&v===new Date(v).toISOString();
  if(!r||r.format!=='takt-v1'||r.version!==1||typeof r.sessionId!=='string'||!/^[a-f0-9-]{16,48}$/.test(r.sessionId)
    ||!stamp(r.startedAt)||!stamp(r.endedAt)||(r.updatedAt!==undefined&&!stamp(r.updatedAt))
    ||!num(r.activeMs)||!num(r.wallMs)||!num(r.pausedMs)||Math.abs(r.wallMs-r.activeMs-r.pausedMs)>.25
    ||![0,30,60,180,300].includes(r.limitSec)||(r.limitSec&&r.activeMs>r.limitSec*1000+.1)
    ||!['manual','timer','recovered'].includes(r.stop)||typeof r.hintsUsed!=='boolean'
    ||![r.swaps,r.looked].every(k=>typeof k==='string'&&Object.hasOwn(boolLabels,k))
    ||typeof r.technique!=='string'||!Object.hasOwn(topics,r.technique)||!Takt.validAssumptions(r))return false;
  const c=r.config,s=r.stats;
  if(!c||!['en','ru'].includes(c.lang)||typeof c.subset!=='string'||!(Object.hasOwn(Takt.subsets,c.subset)||Course.deck(c.subset))
     ||typeof c.style!=='string'||!Object.hasOwn(Takt.formats,c.style)||!Array.isArray(c.groups)||c.groups.length>60
     ||!c.groups.every(g=>typeof g==='string'&&g.length>0&&g.length<=14&&[...g].every(k=>Takt.layouts[c.lang].includes(k)))
     ||(c.subset==='custom')!==!!c.groups.length||!configsEqual(c,Takt.recipe(c.lang,c.subset,c.style,c.groups))
     ||!fields(s,Object.keys(Takt.empty()))||![s.first,s.bad,s.presses,s.correct,s.breaks].every(nat)||!s.presses)return false;
  let counts={first:0,bad:0,presses:0,correct:0};
  const alphabet=(Course.deck(c.subset)?Course.chars(c.lang,c.subset):Takt.layouts[c.lang])+' ';
  for(let name of ['keys','pairs','triples']){
    const d=s[name];
    if(!d||typeof d!=='object'||Array.isArray(d))return false;
    for(let [k,v] of Object.entries(d)){
      if(k.length!==({keys:1,pairs:2,triples:3})[name]||[...k].some(ch=>!alphabet.includes(ch)))return false;
      if(name==='keys'){
        if(!fields(v,Object.keys(Takt.keyStat()))||![v.first,v.bad,v.presses,v.errors,v.correct].every(nat)
          ||v.bad>v.first||v.bad>v.errors||v.first>v.presses||v.correct+v.errors!==v.presses
          ||![v.hold,v.recover,v.retry].every(a=>arr(a))||!v.wrong||typeof v.wrong!=='object'||Array.isArray(v.wrong)
          ||Object.keys(v.wrong).some(a=>!Chronicle.printable(a)||!nat(v.wrong[a]))
          ||Object.values(v.wrong).reduce((sum,n)=>sum+n,0)!==v.errors)return false;
        for(const f of Object.keys(counts))counts[f]+=v[f];
      }else if(name==='pairs'){
        if(!fields(v,Object.keys(Takt.edgeStat()))||!nat(v.first)||!nat(v.bad)||v.first<v.bad
          ||!arr(v.gap,true)||![v.ms,v.slow,v.miss,v.after].every(a=>arr(a))
          ||v.miss.length!==v.bad||v.gap.length>v.ms.length||v.ms.length+v.miss.length+v.after.length+v.slow.length!==v.first
          ||[...k].some(a=>!Object.hasOwn(s.keys,a)))return false;
      }else if(!arr(v))return false;
    }
  }
  return Adapt.valid(c,s)&&Chronicle.valid(r)&&Mirror.validNotes(r)&&Object.keys(counts).every(k=>s[k]===counts[k])&&Array.isArray(s.rhythm)&&
    s.rhythm.every(r=>r==null||(Array.isArray(r)&&r.length===2&&r.every(nat)))&&
    s.rhythm.reduce((a,r)=>a+(r?r[0]+r[1]:0),0)===s.presses;
}
function valid(r){try{return checkRecord(r)}catch{return false}}
const localServer=location.hostname==='127.0.0.1'&&document.documentElement.dataset.save==='local';
let db=null,folder=null,memOnly=false,dbReady=false,stateProblem=false,historyProblem=false;
const drafts=new Map(),profiles=new Map();
let diskIds=null;
function getRecall(c,hints,limit,technique){
  const key=JSON.stringify([c.lang,c.style,c.subset,c.groups,hints,limit,technique,Metrics.dayKey(Date.now())]);
  if(!profiles.has(key)){
    if(profiles.size>=4)profiles.delete(profiles.keys().next().value);
    profiles.set(key,Recall.profile(allSessions(),c,hints,limit,technique));
  }
  return profiles.get(key);
}
let writingPrefs=Promise.resolve(),warnDraft=false;
function postPrivate(path,body){
  return localRequest(path,{method:'POST',body,headers:{'Content-Type':'application/json'},keepalive:body.length<24000})
    .then(r=>{if(!r.ok)throw Error()});
}
function writePrefs(value){
  const body=JSON.stringify(value);
  writingPrefs=writingPrefs.then(()=>postPrivate('settings',body)).catch(()=>toast('Не удалось записать настройки в папку.'));
}
function writeCheckpoint(value){
  postPrivate('draft',JSON.stringify(value)).catch(()=>{
    if(!warnDraft)toast('Черновик на диске не обновился. Заверши подход и проверь сохранение.');
    warnDraft=true;
  });
}
async function loadState(){
  try{
    const response=await localRequest('state');
    if(!response.ok)throw Error();
    const data=await response.json();
    if(data.settings)prefs=checkedPrefs(data.settings);
    if(Array.isArray(data.ids)&&data.ids.every(id=>/^[a-f0-9-]{16,48}$/.test(id)))diskIds=data.ids;
    for(const draft of data.drafts)if(valid(draft)&&draft.stop==='recovered')drafts.set(draft.sessionId,draft);
  }catch{
    stateProblem=true;prefs.trace=false;
    toast('Настройки недоступны. Запись хронологии выключена до твоего выбора.');
  }
}
function localRequest(path,options={}){
  const cancel=new AbortController(),timer=setTimeout(()=>cancel.abort(),12000);
  return fetch(path,{credentials:'omit',cache:'no-store',signal:cancel.signal,...options}).finally(()=>clearTimeout(timer));
}
function idb(store,method,...args){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(store,method.startsWith('get')?'readonly':'readwrite');
    const request=tx.objectStore(store)[method](...args);
    tx.oncomplete=()=>resolve(request.result);tx.onerror=tx.onabort=()=>reject(tx.error);
  });
}
async function openData(){
  const serverState=localServer?loadState():null;
  try{
    db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('takt-home-v1',1);
      req.onupgradeneeded=()=>{
        req.result.createObjectStore('records',{keyPath:'sessionId'});
        req.result.createObjectStore('preferences');
      };
      req.onsuccess=()=>resolve(req.result);req.onerror=req.onblocked=()=>reject(req.error);
    });
    for(const row of await idb('records','getAll'))if(valid(row))archive.set(row.sessionId,row);
    folder=await idb('preferences','get','folder');
  }catch{db=null}
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);if(!key?.startsWith('takt-row-'))continue;
      const r=local.get(key.slice(5)), old=archive.get(r?.sessionId);
      if(valid(r)&&(!old||(old.updatedAt||old.endedAt)<(r.updatedAt||r.endedAt)))archive.set(r.sessionId,r);
    }
  }catch{if(!db)memOnly=true}
  if(localServer){
    folder=null;
    try{
      await serverState;
      const groups=diskIds?Array.from({length:Math.ceil(diskIds.length/12)},(_,i)=>diskIds.slice(i*12,i*12+12)):[null];
      for(const ids of groups){
        try{
          if(groups.length>1)$('saveInfo').textContent='Загружаю память · '+archive.size+' / '+diskIds.length;
          const response=await localRequest(ids?'batch/'+ids.join(','):'history');
          if(!response.ok)throw Error();
          const batch=await response.json();
          if(ids&&batch.length!==ids.length)historyProblem=true;
          for(const row of batch){
            if(!valid(row)){historyProblem=true;continue}
            const previous=archive.get(row.sessionId);
            if(!previous||(row.updatedAt||row.endedAt)>=(previous.updatedAt||previous.endedAt)){
              archive.set(row.sessionId,row);filesSaved.set(row.sessionId,true);
            }
          }
        }catch{historyProblem=true}
      }
      profiles.clear();
    }catch{historyProblem=true;toast('Не удалось прочитать файлы истории. Можно открыть JSON вручную.')}
    setInterval(()=>localRequest('pulse').catch(()=>{}),35000);
  }
  profiles.clear();dbReady=true;syncSaveLabel();
  if(historyProblem)toast('Часть истории не загрузилась. Проверь журнал или импортируй JSON.');
}
function syncSaveLabel(){
  if(localServer){$('saveInfo').innerHTML=icon('folder')+(historyProblem||stateProblem?'Проверь сохранение':'Автосохранение · Такт');return}
  $('saveInfo').innerHTML=icon(folder?'folder':'drive')+
    (folder?'Папка · '+htmlText(folder.name):memOnly?'История только на время вкладки':'История в браузере');
}
function saveLocal(r){
  profiles.clear();archive.set(r.sessionId,r);
  return (async()=>{
    if(db)try{
      await idb('records','put',r);local.drop('row-'+r.sessionId);return true;
    }catch{}
    if(local.set('row-'+r.sessionId,r))return true;
    memOnly=true;syncSaveLabel();toast('Не удалось сохранить историю. Скачай JSON перед закрытием вкладки.');
    return false;
  })();
}
function filename(r){
  return 'Такт-'+r.startedAt.slice(0,16).replace('T','_').replace(':','-')+'Z-'+r.sessionId+'.json';
}
function download(payload,name){
  const blob=new Blob([JSON.stringify(payload)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function chooseFolder(){
  try{
    const handle=await window.showDirectoryPicker({mode:'readwrite',id:'takt-output'});
    if(await handle.requestPermission({mode:'readwrite'})!=='granted')throw Error();
    folder=handle;
    if(db)try{await idb('preferences','put',folder,'folder')}catch{}
    syncSaveLabel();return true;
  }catch(e){if(e.name!=='AbortError')toast('Нет доступа к папке. Используй кнопку «Скачать JSON».');return false}
}
let pendingWrites=Promise.resolve();
function autoFile(r,interactive=false){
  const destination=folder;if(!destination&&!localServer)return Promise.resolve(false);
  const copy=JSON.stringify(r);
  const granted=interactive&&destination?destination.requestPermission({mode:'readwrite'}):null;
  pendingWrites=pendingWrites.then(async()=>{
    try{
      if(localServer){
        const response=await localRequest('save',{method:'POST',headers:{'Content-Type':'application/json'},body:copy,
          keepalive:copy.length<25000});
        if(!response.ok)throw Error();
        filesSaved.set(r.sessionId,true);return true;
      }
      if((await(granted||destination.queryPermission({mode:'readwrite'})))!=='granted')throw Error();
      const f=await destination.getFileHandle(filename(r),{create:true});
      const current=await f.getFile();
      if(current.size){
        const old=JSON.parse(await current.text());
        if(!valid(old)||old.sessionId!==r.sessionId||JSON.stringify(old.stats)!==JSON.stringify(r.stats)||JSON.stringify(old.trace)!==JSON.stringify(r.trace))throw Error();
      }
      const file=await f.createWritable();await file.write(copy);await file.close();
      filesSaved.set(r.sessionId,true);return true;
    }catch{
      filesSaved.set(r.sessionId,false);
      toast('Файл не записан в папку. Скачай JSON вручную, пока страница открыта.');
      return false;
    }
  });
  return pendingWrites;
}
async function importData(files){
  let added=0,skipped=0,invalidCount=0;
  for(const f of files){
    try{
      if(f.size>64*1024*1024)throw Error();
      const doc=JSON.parse((await f.text()).replace(/^\uFEFF/,''));
      const rows=doc.format==='takt-pack-v1'?doc.sessions:[doc];
      if(!Array.isArray(rows)||!rows.length)throw Error();
      for(const r of rows){
        if(!valid(r)){invalidCount++;continue}
        const old=archive.get(r.sessionId);
        if(old){
          if(JSON.stringify(old.stats)!==JSON.stringify(r.stats)||JSON.stringify(old.trace)!==JSON.stringify(r.trace)||!configsEqual(old.config,r.config)||
            JSON.stringify(old.config.adapt)!==JSON.stringify(r.config.adapt)){invalidCount++;continue}
          if((old.updatedAt||old.endedAt)>=(r.updatedAt||r.endedAt)){skipped++;continue}
        }
        await saveLocal(r);if(localServer)await autoFile(r);added++;
      }
    }catch{invalidCount++}
  }
  toast('Добавлено или обновлено · '+added+'   Повторов · '+skipped+'   Спорных · '+invalidCount);
}
