// Карта и история. Исходные образцы не склеиваются в переходы между подходами.
let selectedId=null,scope='one',metric='latency',pickKey=null,pickPair=null;
let tableName='pairs',historyLang='all',tableSort='median',historyLimit=12;
let visibleRows=[],viewStats,viewKeys,viewBase,currentAlpha,cacheReport,showFull=false;
const ratioPct=(n,d)=>d?100*n/d:null;
const middle=Takt.quantile;
const aggregate=r=>({...Takt.summary(r.stats,r.activeMs),...(r.config.style==='free'?{accuracy:null,accuracyFirst:null}:{})});
const unscored=()=>visibleRows[0]?.config.style==='free';
const pretty=p=>[...p].map(safeKey).join(' → ');
const mono=x=>'<span class="mono">'+x+'</span>';
const action=(name,title,ico='',variant='ghost',attrs='')=>'<button class="btn '+variant+'" data-act="'+name+'" '+attrs+'>'+(ico?icon(ico):'')+title+'</button>';
const capPill=(value,label)=>'<div class="mini"><b>'+value+'</b><small>'+label+'</small></div>';
function selectMenu(id,values,chosen,label){
  return '<select id="'+id+'" aria-label="'+label+'">'+Object.entries(values).map(([v,text])=>'<option value="'+v+'"'+(v===chosen?' selected':'')+'>'+text+'</option>').join('')+'</select>';
}
function statTile(label,value,unit,info,ico){
  return '<div class="tile"><div class="sub">'+icon(ico)+label+'</div><strong>'+value+'</strong>'+ (unit?' <small>'+unit+'</small>':'')+'<p>'+info+'</p></div>';
}
function topOf(title,desc,actions=''){
  return '<div class="pageHead"><div><h1>'+title+'</h1><p>'+desc+'</p></div><div class="actions">'+actions+'</div></div>';
}
function emptyPage(name){
  const isMap=name==='map';
  $(name).innerHTML=topOf(isMap?'Карта нажатий':'История','Статистика хранится в этом браузере.')+
    '<div class="paper empty">'+icon(isMap?'map':'history')+
    '<h2>'+(isMap?'Пока нет замеров':'Пока нет завершённых подходов')+'</h2>'+
    '<p>'+(active()?'Сейчас у тебя есть подход на паузе. Вернись к набору или заверши его, чтобы увидеть результаты.':
    'Заверши первый подход или загрузи JSON из «Такта». Здесь появятся реальные данные твоих тренировок.')+'</p>'+
    '<div class="actions">'+action('practice',active()?'Продолжить подход':'К практике','keyboard','primary')+action('import','Импорт JSON','upload')+'</div></div>';
}
function describe(r){
  const c=r.config;
  return [configTitle(c),c.lang.toUpperCase(),c.style==='exact'?c.groups.slice(0,5).join(' '):Takt.formats[c.style],r.limitSec?r.limitSec+' с':'Дзен'].join(' · ')+(Adapt.activeIn(c)?' · Подстройка':'');
}
function openReport(row,fresh=false){
  selectedId=row.sessionId;scope='one';metric='latency';pickKey=null;pickPair=null;tableName='pairs';tableSort='median';showFull=false;
  selectPage('map');renderReport(fresh);
}
function showMap(){
  selectPage('map');
  if(!archive.size){emptyPage('map');return}
  const current=archive.get(selectedId)||allSessions()[0];
  selectedId=current.sessionId;
  scope=current.config.style==='free'||current.stop==='recovered'?'same':'global';pickKey=null;pickPair=null;renderReport();
}
function sameSet(r,ref){
  return Adapt.comparable(r,ref)&&Adapt.activeIn(r.config)===Adapt.activeIn(ref.config);
}
function diskStatus(row){
  if(filesSaved.get(row.sessionId))return localServer?'Сохранено в «Такт»':'JSON в выбранной папке';
  if(filesSaved.get(row.sessionId)===false)return 'Не записано · скачай JSON';
  if(localServer)return 'Запись на диск…';
  if(memOnly)return 'Сохрани файл перед закрытием';
  if(folder&&filesSaved.has(row.sessionId))return 'Проверь доступ к папке';
  return 'История в браузере';
}
function updateDiskStatus(row){
  if($('diskStatus')&&row.sessionId===selectedId)$('diskStatus').textContent=diskStatus(row);
}
function observationTitle(r){
  const n=r.assumed?.length||0;
  return '<h3>Как печатал?</h3>'+(n?'<small>'+(n===3?'По умолчанию':'Есть отметки «авто»')+'</small>'+
    '<button class="link" data-act="confirmTechnique" title="Подтвердить все три отметки">Всё верно '+icon('check')+'</button>':
    '<small>Для следующего разбора</small>');
}
function observationField(r,key,label,options,description){
  const auto=r.assumed?.includes(key)?'<small class="autoFlag" title="Значение по умолчанию">авто</small>':'';
  return '<label><span>'+label+auto+'</span>'+selectMenu(key,options,r[key],description)+'</label>';
}
function techniquePanel(r){
  return '<div class="paper observation">'+
    '<div class="observationTitle" id="observationTitle">'+observationTitle(r)+'</div>'+
    observationField(r,'technique','Постановка',topics,'Постановка')+
    observationField(r,'swaps','Подменял пальцы?',boolLabels,'Подменял пальцы')+
    observationField(r,'looked','Смотрел вниз?',boolLabels,'Смотрел на клавиатуру')+
    '<div class="download">'+action('download','Скачать JSON','save','primary')+'<button class="link" data-act="storage" id="diskStatus">'+diskStatus(r)+'</button></div></div>';
}
function rhythm(row){
  const stats=row.stats;
  if(row.activeMs<5000||!stats.rhythm.length)return '';
  const step=Math.max(1,Math.ceil(stats.rhythm.length/72)),segments=[];
  for(let i=0;i<stats.rhythm.length;i+=step){
    const end=Math.min(row.activeMs,(i+step)*10000),dur=end-i*10000;
    let hits=0,miss=0;
    for(let j=i;j<i+step;j++){
      hits+=stats.rhythm[j]?.[0]||0;miss+=stats.rhythm[j]?.[1]||0;
    }
    if(dur<5000&&segments.length){
      const last=segments.at(-1);
      last.hits+=hits;last.miss+=miss;last.end=end;
    }else if(dur>0)segments.push({start:i*10000,end,hits,miss});
  }
  if(!segments.length)return '';
  for(const s of segments)s.wpm=s.hits*12000/(s.end-s.start);
  const max=Math.max(...segments.map(s=>s.wpm),1);
  const bars=segments.map((s,i)=>{
    const title=clocks(s.start/1000)+'–'+clocks(s.end/1000)+' · '+fmt(s.wpm,1)+' WPM · промахов '+s.miss;
    return '<button type="button" class="chartBar" title="'+title+'" aria-label="'+title+'" data-tooltip="'+title+'"><span style="height:'+Math.max(2,s.wpm*100/max)+'%"></span>'+(s.miss?'<i></i>':'')+'</button>';
  }).join('');
  return '<div class="paper rhythm"><div class="sectionHead"><h3>Ритм подхода</h3><span class="muted" id="barInfo">WPM по '+step*10+' с · красный маркер — промах</span></div><div class="barChart">'+bars+'</div><div class="scale"><span>00:00</span><span>'+clocks(row.activeMs/1000)+'</span></div></div>';
}
function insight(){
  const stats=viewStats, ranks=Takt.rank(stats);
  const peak=ranks[0];
  let title='',note='',drill='';
  if(peak){
    title=mono(pretty(peak.pair))+' · '+(peak.misses?'повторяются промахи':'медленный переход');
    if(peak.misses)note='Промах с первого раза в '+peak.errors+' из '+peak.total+' случаев. ';
    if(peak.slow)note+='Медиана '+showMs(peak.ms)+' на '+peak.n+' чистых повторах. Твоя медиана между буквами и знаками — '+showMs(peak.base)+'.';
    drill='<button class="btn ghost" data-drill="'+htmlText(peak.pair)+'">'+icon('tune')+'Вплести в микс</button>';
  }else{
    const sufficient=Object.entries(stats.pairs).filter(([p,v])=>!p.includes(' ')&&v.ms.length>=Takt.MIN_N);
    title=sufficient.length?'Пока без явного отставания':'Собираем повторы';
    note=sufficient.length?'У переходов с пятью чистыми повторами пока нет задержки свыше 20% от твоей медианы. Можно проверить редкие пары в таблице.':
      'Для вывода о скорости одной пары нужны хотя бы пять чистых повторов. Сырые замеры уже доступны в карте ниже.';
    if(!sufficient.length&&!Course.material(visibleRows[0].config.subset))drill=action('pairsExercise','К коротким парам','keyboard');
  }
  return '<div class="paper insight"><div class="roundIcon">'+icon('pulse')+'</div><div><h3>'+title+'</h3><p>'+note+'</p></div>'+drill+'</div>';
}
function renderReport(fresh=false,retain=false){
  Atlas.stop();
  const ref=archive.get(selectedId);
  if(!ref){emptyPage('map');return}
  const matching=allSessions().filter(r=>sameSet(r,ref));
  const single=scope==='one',rows=allSessions(),index=rows.findIndex(x=>x.sessionId===selectedId);
  const picker=scope!=='global'||retain&&Atlas.isStrict();
  const scopeControls='<div class="reportScope"><div class="segments"><button data-scope="one" aria-pressed="'+single+'">Один подход</button><button data-scope="same" aria-pressed="'+(scope==='same')+'">Сходные · '+matching.length+'</button><button data-scope="global" aria-pressed="'+(scope==='global')+'">За всё время</button></div>'+
    (picker?'<select id="recordPicker" aria-label="Выбрать подход">'+rows.map((r,i)=>'<option value="'+i+'" '+(i===index?'selected':'')+'>'+dateText(r.startedAt)+' · '+r.config.lang.toUpperCase()+' · '+Takt.formats[r.config.style]+' · '+fmt(r.stats.presses)+' наж.</option>').join('')+'</select>':'')+'</div>';
  if(scope==='global'){Atlas.render(ref,scopeControls,retain);return}
  visibleRows=scope==='same'?matching:[ref];
  const n=visibleRows.length;
  currentAlpha=Takt.layouts[ref.config.lang]+' ';
  viewStats=single?ref.stats:Takt.sum(visibleRows);
  viewKeys=Takt.keyRows(viewStats);
  if(Course.deck(ref.config.subset))currentAlpha=[...Takt.chars(ref.config.lang,ref.config.subset)+' '].filter((k,i,a)=>i===a.indexOf(k)&&Object.hasOwn(viewKeys,k)).join('');
  const ms=visibleRows.reduce((s,r)=>s+r.activeMs,0),pause=visibleRows.reduce((s,r)=>s+r.pausedMs,0),s=viewStats;
  const a=Takt.summary(s,ms);cacheReport=a;
  if(unscored()){a.accuracy=a.accuracyFirst=null;if(metric==='errors')metric='latency';if(tableName==='keys')tableName='pairs'}
  viewBase=middle(Object.entries(s.pairs).filter(([p])=>!p.includes(' ')).flatMap(([,v])=>v.ms));
  const keyList=Object.keys(viewKeys).filter(k=>k!==' ').sort((x,y)=>viewKeys[y].first-viewKeys[x].first);
  if(!viewKeys[pickKey])pickKey=keyList[0]||' ';
  if(!s.pairs[pickPair])pickPair=Takt.rank(s)[0]?.pair||Object.keys(s.pairs).filter(p=>!p.includes(' ')).sort((x,y)=>s.pairs[y].first-s.pairs[x].first)[0]||Object.keys(s.pairs)[0]||null;
  const name=fresh?'Итоги подхода':'Карта нажатий';
  const status=ref.stop==='timer'?'Время вышло':ref.stop==='recovered'?'Восстановлено':ref.limitSec?'Завершено досрочно':'Завершено вручную';
  const note=single?dateText(ref.startedAt)+' МСК · '+status:
    'Совпадают упражнение, постановка, режим, подсказки и подстройка';
  $('map').innerHTML=topOf(name,describe(ref),action(active()?'practice':'repeat',active()?'Вернуться к набору':'Повторить',active()?'keyboard':'refresh','ghost'))+
    scopeControls+'<div class="subtle">'+note+' · '+(ref.hintsUsed?'С подсказками':'Без подсказок')+(!single?' · Постановка — '+topics[ref.technique].toLowerCase():'')+'</div>'+
    '<div class="tiles">'+statTile('Скорость',fmt(a.wpm,1),'WPM',a.cpm==null?'Нужно от 5 с':fmt(a.cpm)+' зн/мин','speed')+
    statTile('Точность',fmt(a.accuracy,1),'%',unscored()?'Без образца · '+s.presses+' наж.':(s.presses-s.correct)+' промахов из '+s.presses,'aim')+
    statTile('Медиана',fmt(a.p50),'мс','P90 · '+showMs(a.p90),'pulse')+
    statTile('Активное время',clocks(ms/1000),'','Паузы · '+clocks(pause/1000),'clock')+'</div>'+
    (single?techniquePanel(ref):'')+(single&&ref.trace?'<div class="quickTrace"><button class="link" data-stat="timeline">'+icon('pulse')+'Хронология · '+fmt(s.presses)+'</button>'+(unscored()?'':'<button class="link" data-stat="mistakes">'+icon('aim')+'Ошибки · '+fmt(s.presses-s.correct)+'</button>'+
      '<button class="link" data-stat="study">Навык</button><button class="link" data-stat="effect">Эффект</button>'+
      '<button class="link" data-stat="mirrors">Зеркала · '+fmt(MirrorView.totals([ref]).allHits)+'</button>')+'<button class="link" data-stat="combos">'+icon('trend')+'Сочетания</button></div>':'')+insight()+
    '<div class="paper statSection"><div class="sectionHead"><div><h2>Клавиши</h2><p>Выбери клавишу для деталей</p></div>'+
    '<div id="metrics" class="segments"></div></div><div id="heatKeys"></div><div id="keyDetail"></div></div>'+
    '<div class="paper statSection"><div class="sectionHead"><div><h2>Карта переходов</h2><p>Из строки в столбец · ␣ означает пробел</p><button class="link" data-scope="global">'+icon('play')+'Посмотреть за всё время</button></div><div id="metricCaption" class="sub"></div></div>'+
    '<div class="scroller"><div id="matrix"></div></div><div class="scale legend"><span>Мало данных</span><span>Быстрее</span><div class="grad"></div><span>Медленнее</span></div><div id="pairDetail"></div></div>'+
    '<div class="paper statSection"><div class="sectionHead"><h2>Подробно</h2><button class="link" data-act="metrics">'+icon('info')+'Методика</button></div>'+
      '<div class="summaryLine">'+capPill(showPct(a.accuracyFirst),'С первого раза')+capPill(showMs(a.hold),'Удержание')+capPill(showMs(a.gap),'После отпускания')+
      capPill(a.overlap+' / '+a.gaps,'Перекрытия')+capPill(fmt(a.slow),'Задержки > 3 с')+capPill(fmt(a.clean),'Чистые переходы')+'</div>'+
      '<div id="details"></div></div>'+(single?rhythm(ref):'')+
    '<div class="endActions"><button class="btn ghost" data-stat="summary">'+icon('chart')+'Статистика этого упражнения</button>'+action('practice',active()?'Вернуться к подходу':'К тренировке','keyboard')+'</div>';
  refreshHeat();detailTable();
}
function heatColor(value,n,base,errors){
  if(!n||value===null||!Number.isFinite(value))return 'none';
  if(n<Takt.MIN_N)return 'little';
  const factor=errors?value/100:base?value/base:1;
  const bands=errors?[.01,.07,.13,.22]:[.85,1.05,1.2,1.5];
  const index=bands.findIndex(c=>factor<c);
  return 'heat'+(index===-1?4:index);
}
function valFor(x,pair=false){
  if(!x)return [null,0];
  if(metric==='errors')return [ratioPct(x.bad,x.first),x.first];
  const arr=metric==='hold'&&!pair?x.hold:x.ms;
  return [middle(arr),arr.length];
}
function heatText(value){return value==null?'·':fmt(value)+(metric==='errors'?'%':'')}
function drawKeys(){
  const base=metric==='hold'?cacheReport.hold:cacheReport.p50;
  $('heatKeys').innerHTML=[...currentAlpha].map(k=>{
    const [v,n]=valFor(viewKeys[k]);
    const title=safeKey(k)+' · '+(v===null?'нет измерений':heatText(v)+(metric==='errors'?'':' мс'))+' · n = '+n;
    return '<button class="heatkey '+heatColor(v,n,base,metric==='errors')+'" data-key="'+htmlText(k)+'" title="'+title+'" aria-label="'+title+'" aria-pressed="'+(k===pickKey)+'"><b>'+safeKey(k)+'</b><span>'+heatText(v)+'</span></button>';
  }).join('');
  const record=viewKeys[pickKey]||{...Takt.keyStat(),ms:[],gap:[],slow:[]};
  const finger=Course.locate(pickKey,visibleRows[0].config.lang).finger;
  const wrong=Object.entries(record.wrong).sort((a,b)=>b[1]-a[1]).map(([k,n])=>safeKey(k)+' × '+n).join(' · ');
  const direction=(idx)=>{
    const list=Object.entries(viewStats.pairs).filter(([p])=>p[idx]===pickKey).sort((a,b)=>b[1].first-a[1].first);
    return list.slice(0,5).map(([p,v])=>'<button data-pair="'+htmlText(p)+'" class="pairChip" title="Открыть переход">'+pretty(p)+' · '+showMs(middle(v.ms))+'</button>').join('')||'Пока нет';
  };
  $('keyDetail').innerHTML='<div class="detailHead"><h3>'+mono(safeKey(pickKey))+' · '+finger+'</h3><span class="muted">По схеме постановки</span></div>'+
    '<div class="summaryLine">'+capPill(fmt(record.first),'Целей')+capPill(unscored()?'—':record.bad+' / '+record.first,'Не с первого раза')+
    capPill(showMs(middle(record.ms)),'Вход · медиана')+capPill(showMs(middle(record.ms,.9)),'Вход · P90')+
    capPill(showMs(middle(record.hold)),'Удержание')+capPill(showMs(middle(record.recover)),'Исправление')+'</div>'+
    (unscored()?'<p>Свободный набор. Нажатия без проверки по образцу.</p>':'<p>Ошибочных нажатий · '+record.errors+(wrong?' · Вместо '+safeKey(pickKey)+' нажимал '+mono(wrong):'')+'</p>')+
    '<div class="routes"><span>Перед</span><div>'+direction(1)+'</div><span>После</span><div>'+direction(0)+'</div></div>';
}
function drawMatrix(){
  const coverage=Evolution.coverage(viewStats.pairs,currentAlpha);
  $('metricCaption').textContent=metric==='errors'?'Ошибки на первом нажатии, %':'От нажатия до нажатия, мс';
  $('metricCaption').textContent+=' · от 5 чистых повторов у '+coverage.covered+' из '+coverage.total+' пар без пробела';
  const alpha=currentAlpha.length>13?[...currentAlpha].sort((a,b)=>(viewKeys[b]?.first||0)-(viewKeys[a]?.first||0)).slice(0,12).join(''):currentAlpha;
  $('matrix').style.gridTemplateColumns='36px repeat('+alpha.length+',minmax(38px,1fr))';
  if(alpha.length<currentAlpha.length)$('metricCaption').textContent+=' · 12 частых знаков, остальные в таблице';
  let content='<span>↘</span>'+[...alpha].map(k=>'<b>'+safeKey(k)+'</b>').join('');
  for(const a of alpha){
    content+='<b>'+safeKey(a)+'</b>';
    for(const b of alpha){
      const p=a+b,[v,n]=valFor(viewStats.pairs[p],true);
      const title=pretty(p)+' · '+(n?heatText(v)+(metric==='errors'?'':' мс')+' · n = '+n:'нет данных')+(n&&n<5?' · предварительно':'');
      const color=heatColor(v,n,p.includes(' ')?cacheReport.p50:viewBase,metric==='errors');
      content+='<button data-pair="'+htmlText(p)+'" class="cell '+color+'" aria-label="'+title+'" title="'+title+'" aria-pressed="'+(p===pickPair)+'">'+heatText(v)+'</button>';
    }
  }
  $('matrix').innerHTML=content;
  const labels=document.querySelectorAll('.legend span');
  labels[1].textContent=metric==='errors'?'Точнее':'Быстрее';labels[2].textContent=metric==='errors'?'Чаще промахи':'Медленнее';
  pairDetails();
}
function pairDetails(){
  const p=pickPair;
  if(!p){$('pairDetail').innerHTML='<p>Пока нет переходов. Выбери клетку для тренировки пары.</p>';return}
  const v=viewStats.pairs[p]||Takt.edgeStat();
  const notes=v.ms.length<5?'Предварительно · для оценки скорости нужно 5 чистых повторов':'Чистых повторов · '+v.ms.length;
  const vals=arr=>arr.length?arr.slice(-80).map(n=>fmt(n,1)).join(' · '):'—';
  $('pairDetail').innerHTML='<div class="detailHead"><div><h3>'+mono(pretty(p))+'</h3><p>'+notes+'</p></div>'+
    (!p.includes(' ')?'<button class="btn ghost" data-drill="'+htmlText(p)+'">'+icon('tune')+'Вплести в микс</button>':'')+'</div>'+
    '<div class="summaryLine">'+capPill(showMs(middle(v.ms)),'Медиана')+capPill(showMs(middle(v.ms,.9)),'P90')+
    capPill(unscored()?'—':v.bad+' / '+v.first,'Промахи')+capPill(showMs(middle(v.gap)),'После отпускания')+
    capPill(fmt(v.slow.length),'Дольше 3 с')+capPill(fmt(v.after.length),'После исправлений')+'</div>'+
    '<details><summary>Интервалы в миллисекундах</summary><div class="numbers"><p>До 80 последних значений каждого вида. В JSON остаются все замеры.</p>'+
    [['Чистые',v.ms],['От отпускания до нажатия',v.gap],['Долгие',v.slow],['До промаха',v.miss],['После исправлений',v.after]]
      .map(([name,arr])=>'<p>'+name+' · '+mono(vals(arr))+'</p>').join('')+'</div></details>';
}
function refreshHeat(){
  $('metrics').innerHTML=Object.entries({latency:'Время, мс',errors:'Ошибки, %',hold:'Удержание, мс'}).filter(([k])=>k!=='errors'||!unscored()).map(([k,v])=>
    '<button data-metric="'+k+'" aria-pressed="'+(metric===k)+'">'+v+'</button>').join('');
  drawKeys();drawMatrix();
}

function detailTable(){
  const s=viewStats;
  const tabNames={pairs:'Пары',triples:'Тройки',keys:'Ошибки',fingers:'Пальцы',delays:'Паузы'};
  if(unscored())delete tabNames.keys;
  const tabs=Object.entries(tabNames).map(([id,label])=>'<button data-table="'+id+'" aria-pressed="'+(id===tableName)+'">'+label+'</button>').join('');
  let rows=[],headers=[],tip='',sorts=null;
  const pairButton=p=>'<button class="trace" data-pair="'+htmlText(p)+'">'+pretty(p)+'</button>';
  const drillButton=p=>p.includes(' ')?'':'<button class="link" data-drill="'+htmlText(p)+'">'+icon('tune')+'В микс</button>';
  const paint=(num,min)=>'<span class="'+(num<min?'muted':'')+'">'+num+'</span>';
  if(tableName==='pairs'||tableName==='triples'){
    const triple=tableName==='triples';
    const pool=Object.entries(triple?s.triples:s.pairs).map(([name,v])=>{
      const x=triple?v:v.ms;
      return {name,n:x.length,median:middle(x),p90:middle(x,.9),errors:v.bad||0,first:v.first||0};
    });
    sorts={median:'По медиане',p90:'По P90',n:'По числу замеров'};
    if(!triple&&!unscored())sorts.errors='По промахам';
    const field=Object.hasOwn(sorts,tableSort)?tableSort:'median';
    if(field==='median'||field==='p90'){
      pool.sort((a,b)=>Number(b.n>=5)-Number(a.n>=5)||(b[field]??-1)-(a[field]??-1));
    }else pool.sort((a,b)=>b[field]-a[field]||b.n-a.n);
    headers=['Переход','Чистых','Медиана','P90',...(triple||unscored()?[]:['Промахи'] ),''];
    rows=pool.map(x=>[triple?mono(pretty(x.name)):pairButton(x.name),paint(x.n,5),showMs(x.median),showMs(x.p90),
      ...(triple||unscored()?[]:[x.errors+' / '+x.first]),drillButton(x.name)]);
    tip=triple?'От первой клавиши до третьей, без пробелов. Два чистых перехода подряд.':'Сначала пары с пятью и более чистыми замерами при сортировке по времени.';
  }else if(tableName==='keys'){
    headers=['Цель','Первый промах','Все ошибки','Исправление','Вместо цели'];
    rows=Object.entries(s.keys).sort(([,a],[,b])=>b.errors-a.errors||b.first-a.first).map(([k,v])=>[
      mono(safeKey(k)),v.bad+' / '+v.first,v.errors,showMs(middle(v.recover)),
      mono(Object.entries(v.wrong).sort((a,b)=>b[1]-a[1]).map(([z,n])=>safeKey(z)+' × '+n).join('  ')||'—')]);
    tip='Исправление — медиана времени от первого промаха до верной клавиши.';
  }else if(tableName==='fingers'){
    headers=['По схеме','Клавиши','Цели','Промахи','Вход','Удержание'];
    const byFinger=new Map();
    for(const [i,c] of [...currentAlpha].entries()){
      const finger=Course.locate(c,visibleRows[0].config.lang).finger,record=viewKeys[c];if(!record)continue;
      const group=byFinger.get(finger)||{keys:[],first:0,bad:0,ms:[],hold:[]};
      group.keys.push(safeKey(c));group.first+=record.first;group.bad+=record.bad;
      group.ms=group.ms.concat(record.ms);group.hold=group.hold.concat(record.hold);byFinger.set(finger,group);
    }
    rows=[...byFinger.entries()].map(([name,g])=>[name,mono(g.keys.join(' ')),g.first,unscored()?'—':g.bad,showMs(middle(g.ms)),showMs(middle(g.hold))]);
    tip='Распределение по учебной схеме. Понять, каким пальцем ты нажал на самом деле, можно только с твоих слов.';
  }else{
    headers=['Переход','Дольше 3 с','Медиана','Максимум'];
    rows=Object.entries(s.pairs).filter(([,v])=>v.slow.length).sort((a,b)=>b[1].slow.length-a[1].slow.length)
      .map(([p,v])=>[pairButton(p),v.slow.length,showMs(middle(v.slow)),showMs(v.slow.reduce((a,b)=>Math.max(a,b),0))]);
    tip='Долгие ожидания между верными первыми нажатиями. Остановки таймера в эти данные не входят.';
  }
  $('details').innerHTML='<div class="sectionHead tabsHead"><div class="segments">'+tabs+'</div>'+(sorts?selectMenu('order',sorts,tableSort,'Порядок'):'')+'</div><p>'+tip+'</p>'+
    (rows.length?'<div class="scroller"><table><thead><tr>'+headers.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+
      rows.slice(0,showFull?rows.length:10).map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+
      '</tbody></table></div>'+(rows.length>10?'<button class="link more" data-act="toggleFull">'+(showFull?'Показать первые 10':'Все строки · '+rows.length)+'</button>':''):
      '<p class="blank">Пока нет таких замеров.</p>');
}
function renderHistory(){
  const rows=allSessions();
  const filtered=rows.filter(r=>historyLang==='all'||r.config.lang===historyLang);
  if(!rows.length){emptyPage('history');return}
  const duration=filtered.reduce((sum,r)=>sum+r.activeMs,0);
  const byDay=new Set(filtered.map(r=>new Date(r.startedAt).toLocaleDateString('sv-SE',{timeZone:'Europe/Moscow'})));
  const switcher=selectMenu('historyLang',{all:'Обе раскладки',en:'Английская',ru:'Русская'},historyLang,'Раскладка');
  $('history').innerHTML=topOf('История','Сохрани JSON, чтобы перенести историю на другое устройство.',
    action('import','Импорт','upload')+action('exportAll','Скачать всё','save','primary'))+
    '<div class="paper historyList"><div class="sectionHead"><h3>Подходов · '+filtered.length+'　Дней · '+byDay.size+'　'+clocks(duration/1000)+'</h3>'+switcher+'</div>'+
    (filtered.length?filtered.slice(0,historyLimit).map(r=>{
      const m=aggregate(r);
      return '<div class="historyEntry"><button class="historyRow" data-record="'+r.sessionId+'">'+
        '<span><b>'+configTitle(r.config)+' · '+r.config.lang.toUpperCase()+'</b><small>'+dateText(r.startedAt)+' МСК · '+Takt.formats[r.config.style]+(r.limitSec?' · '+r.limitSec+' с':' · Дзен')+(Adapt.activeIn(r.config)?' · авто':'')+'</small></span>'+
        '<span class="tag">'+topics[r.technique]+(r.assumed?.includes('technique')?' · авто':'')+'</span>'+capPill(clocks(r.activeMs/1000),'Время')+capPill(fmt(m.wpm,1),'WPM')+capPill(showPct(m.accuracy),'Точность')+capPill(showMs(m.p50),'Медиана')+icon('arrow')+'</button>'+
        '<button class="icon" data-save="'+r.sessionId+'" aria-label="Скачать JSON" title="Скачать JSON">'+icon('save')+'</button></div>';
    }).join(''):'<p class="blank">По этой раскладке пока нет тренировок.</p>')+
    (filtered.length>historyLimit?'<button class="link more" data-act="historyMore">Показать ещё</button>':'')+'</div>'+
    '<div class="endActions">'+action('storage','Сохранение данных','folder')+action('practice','К практике','keyboard')+'</div>';
}
function methodology(){
  showModal('Как читать замеры',
    '<p><b>Скорость.</b> WPM — число верных знаков, включая пробелы, делённое на пять и на минуты активного набора. Для подходов короче пяти секунд скорость не показывается.</p>'+
    '<p><b>Точность.</b> Верные нажатия делятся на все учтённые, включая повторы после ошибок. Отдельно показана доля позиций, которые ты взял с первого раза.</p>'+
    '<p><b>Чистый переход.</b> Время между нажатиями двух соседних целей, обе верны с первой попытки. Интервалы длиннее трёх секунд, промахи, исправления и переходы после них собраны отдельно. Переход через паузу не измеряется.</p>'+
    '<p><b>Медиана</b> — середина упорядоченного ряда. <b>P90</b> — граница, ниже которой лежит примерно 90% замеров. Между соседними значениями используется линейная интерполяция.</p>'+
    '<p><b>Удержание</b> длится от нажатия верной клавиши до её отпускания. Если следующая нажата, пока предыдущая ещё зажата, промежуток от отпускания отрицательный. Это перекрытие.</p>'+
    '<p><b>Карта за всё время.</b> Шкала цвета фиксирована во всех кадрах. Двигай ползунок по подходам или дням. В «Повторах» видны и редкие пары.</p><p><b>Один подход и сходные.</b> Время клавиши — медиана всех чистых входов в неё. Ошибки — доля первых промахов. У пар без пробела скорость сравнивается с твоей медианой без пробелов. Цвет удержания сравнивается с медианой удержания. По одной длительности судить о технике нельзя.</p>'+
    '<p>Для отметки медленной пары нужны хотя бы пять чистых повторов и задержка свыше 20% от своей медианы. Для повторяющихся промахов — от двух ошибок на пяти или более целях. Это ориентиры для тренировки.</p>'+
    '<p>Время берётся из событий браузера в миллисекундах. Доступная точность зависит от браузера и клавиатуры. Автоповтор, вставка и смена раскладки не считаются набором. Промежутки после потери фокуса не склеиваются.</p>');
}
function saveObservations(r){
  r.updatedAt=new Date().toISOString();
  saveLocal(r);Statistics.prefer(r);
  if(folder||localServer)autoFile(r).then(()=>updateDiskStatus(r));
  if($('observationTitle'))$('observationTitle').innerHTML=observationTitle(r);
  for(const flag of document.querySelectorAll('.observation .autoFlag')){
    const field=flag.closest('label').querySelector('select').id;
    if(!r.assumed?.includes(field))flag.remove();
  }
  const button=document.querySelector('[data-scope="same"]');
  if(button)button.textContent='Сходные · '+allSessions().filter(s=>sameSet(s,r)).length;
}
function reportChange(el){
  if(Atlas.change(el))return;
  if(el.id==='historyLang'){historyLang=el.value;historyLimit=12;renderHistory();return}
  if(el.id==='order'){tableSort=el.value;detailTable();return}
  if(el.id==='recordPicker'){selectedId=allSessions()[Number(el.value)].sessionId;pickKey=pickPair=null;renderReport();return}
  if(['technique','swaps','looked'].includes(el.id)){
    const r=archive.get(selectedId);
    if(!r)return;
    Takt.setObservation(r,el.id,el.value);saveObservations(r);
  }
}
function reportAction(b){
  if(Atlas.click(b))return;
  const d=b.dataset,r=archive.get(selectedId);
  if(d.scope){
    if(scope==='global'&&d.scope==='one'&&Atlas.frameRow())selectedId=Atlas.frameRow().sessionId;
    scope=d.scope;pickKey=pickPair=null;renderReport();return;
  }
  if(d.metric){metric=d.metric;refreshHeat();return}
  if(d.key){pickKey=d.key;drawKeys();return}
  if(d.pair){
    pickPair=d.pair;
    for(const el of document.querySelectorAll('.cell'))el.setAttribute('aria-pressed',String(el.dataset.pair===pickPair));
    pairDetails();
    if(!b.classList.contains('cell'))$('pairDetail').scrollIntoView({block:'center'});
    return;
  }
  if(d.table){tableName=d.table;showFull=false;tableSort='median';detailTable();return}
  if(d.record){openReport(archive.get(d.record));return}
  if(d.save){const row=archive.get(d.save);download(row,filename(row));return}
  if(d.tooltip&&$('barInfo')){$('barInfo').textContent=d.tooltip;return}
  if(d.drill){
    const target=d.drill;
    if(!target.includes(' ')){
      blendIntoMix(r,target);
    }
    return;
  }
  switch(d.act){
    case 'confirmTechnique':
      if(r?.assumed?.length){delete r.assumed;saveObservations(r);toast('Отметки о технике подтверждены')}
      break;
    case 'historyMore':historyLimit+=20;renderHistory();break;
    case 'toggleFull':showFull=!showFull;detailTable();break;
    case 'metrics':methodology();break;
    case 'repeat':if(r&&!active()){selectPage('practice');newSet(r.config,r.limitSec)}break;
    case 'pairsExercise':
      if(active()){navigate('practice');break}
      selectPage('practice');newSet(Takt.recipe(r.config.lang,r.config.subset==='custom'?'home':r.config.subset,'pairs'),0);break;
    case 'download':if(r)download(r,filename(r));break;
  }
}
document.addEventListener('pointerover',e=>{
  const hint=e.target.closest('[data-tooltip]');if(hint&&$('barInfo'))$('barInfo').textContent=hint.dataset.tooltip;
});
