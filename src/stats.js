/* Независимая сводка. «Карта» по-прежнему открывает все исходные замеры одного подхода. */
const Statistics = (()=>{
  let days=0,preferred='',seriesList=[],selected=null,data=null,singleId='',scopeList=[];
  let chartType='words',detail='pairs',order='priority',more=false,chosenIndex=0;
  const plural=(n,a,b,c)=>fmt(n)+' '+(n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c);
  const attempts=n=>plural(n,'подход','подхода','подходов');
  const presses=n=>plural(n,'нажатие','нажатия','нажатий');
  const duration=ms=>ms>=3600000?Math.floor(ms/3600000)+':'+clocks(ms%3600000/1000):clocks(ms/1000);
  const dateShort=t=>new Date(t).toLocaleString('ru-RU',{day:'numeric',month:'short',timeZone:'Europe/Moscow'});
  const labels={words:'WPM',acc:'Точность',ms:'Интервал'};
  const display=(n,m)=>n==null?'—':m==='words'?fmt(n,1)+' WPM':m==='ms'?showMs(n):showPct(n);
  const control=(id,items,current,label)=>'<div class="segments" role="group" aria-label="'+label+'">'+
    Object.entries(items).map(([k,v])=>'<button data-stat="'+id+'" data-value="'+k+'" aria-pressed="'+(k===String(current))+'">'+v+'</button>').join('')+'</div>';
  function seriesName(row){
    const c=row.config;
    let title=c.lang.toUpperCase()+' · '+configTitle(c)+' · '+(c.style==='exact'?c.groups.join(' '):Takt.formats[c.style])+
      ' · '+(row.limitSec?row.limitSec+' с':'Дзен');
    if(Adapt.activeIn(c))title+=' · авто';
    if(row.stop==='recovered')title+=' · восстановлено';
    return title;
  }
  function conditions(r){
    return (r.hintsUsed?'С подсказками':'Без подсказок')+' · '+(r.technique==='unknown'?'Постановка не указана':topics[r.technique]+' постановка');
  }
  function selector(){
    const names=seriesList.map(s=>seriesName(s.ref));
    const choices=names.map((title,i)=>{
      const r=seriesList[i].ref;
      return htmlText(title+(names.indexOf(title)!==names.lastIndexOf(title)?' · '+conditions(r):''));
    });
    const options=['Вся серия · '+attempts(scopeList.length),...scopeList.map((r,i)=>dateText(r.startedAt)+' · '+presses(r.stats.presses)+' · №'+(i+1))];
    const individual=scopeList.length>1?selectMenu('sIndividual',options,String(scopeList.findIndex(r=>r.sessionId===singleId)+1),'Вся серия или один подход'):'';
    return '<div class="sScope">'+selectMenu('sSeries',choices,String(seriesList.findIndex(g=>g.id===selected.id)),'Какие подходы сравнивать')+
      individual+'<span>'+(scopeList.length===1?attempts(selected.rows.length)+' · ':'')+conditions(selected.ref)+
      (selected.rows.some(r=>r.assumed?.length)?' · есть отметки по умолчанию':'')+'</span></div>';
  }
  function numbers(){
    const {s,summary:q,time,free}=data;
    const fails=s.presses-s.correct;
    return '<div class="tiles">'+
      statTile('Скорость',fmt(q.wpm,1),q.wpm==null?'':'WPM',q.wpm==null?'Нужно 5 секунд набора':plural(Math.round(q.cpm),'знак','знака','знаков')+' в минуту','speed')+
      (free?statTile('Набрано',fmt(s.presses),'','Без оценки точности','keyboard'):
        statTile('Точность',fmt(100*s.correct/s.presses,2),'%',plural(fails,'промах','промаха','промахов')+' из '+fmt(s.presses),'aim'))+
      statTile('Медиана интервала',fmt(q.p50),q.p50==null?'':'мс',q.p90==null?'Нет чистых переходов':'90% переходов до '+fmt(q.p90)+' мс','pulse')+
      statTile('Активное время',duration(time),'',data.days>1?plural(data.days,'день','дня','дней')+' практики':dateShort(selected.ref.startedAt)+' · '+presses(s.presses),'clock')+
      '</div>';
  }
  function chart(){
    const single=selected.rows.length===1;
    const modes={words:labels.words};
    if(!data.free)modes.acc=labels.acc;
    if(!single)modes.ms=labels.ms;
    if(!modes[chartType])chartType='words';
    const points=data.plot;
    const options=Object.keys(modes).length>1?control('plot',modes,chartType,'Величина на графике'):'';
    const head='<div class="sectionHead"><h2>'+(single?'Ритм подхода':'Динамика')+'</h2>'+options+'</div>';
    const subtitle=single?dateText(selected.ref.startedAt)+' МСК · по отрезкам активного времени':
      (selected.rows.length>36?'Последние 36 подходов':'По подходам')+' · '+dateText(points[0].time)+' — '+dateText(points.at(-1).time)+' МСК';
    const values=points.map(p=>p[chartType]),finite=values.filter(Number.isFinite);
    let body='';
    if(finite.length<2){
      body='<p class="sNoChart">'+(points.length?'Для линии нужны хотя бы две точки с замерами.':'Для графика нужен подход от пяти секунд.')+'</p>';
    }else{
      const min=Math.min(...finite),max=Math.max(...finite);
      const spread=Math.max(max-min,max*.12,chartType==='acc'?4:1);
      const step=([.1,.2,.5,1,2,5,10,20,25,50,100,125,200,250,500,1000].find(d=>d>=spread/3)||Math.ceil(spread/3));
      let high=Math.ceil((max+.06*spread)/step)*step;
      if(chartType==='acc')high=Math.min(100,high);
      let low=Math.max(0,Math.floor((min-.06*spread)/step)*step);
      if(high<=low)high=low+step;
      const rows=4,axis=[];
      for(let i=0;i<rows;i++){
        const value=high-(high-low)*i/(rows-1);
        axis.push('<span class="sTick" style="top:'+i*100/(rows-1)+'%">'+fmt(value,(high-low)%3===0?0:1)+'</span>');
      }
      const x=i=>i*1000/(points.length-1),y=n=>200-200*(n-low)/(high-low);
      const area=[],lines=[],dots=[];
      let prev=null,first=0,path='';
      function closeLine(){
        if(prev===null)return;
        if(first!==prev){
          area.push('<path d="'+path+' L'+x(prev)+' 200 L'+x(first)+' 200 Z" fill="url(#sGradient)"/>');
          lines.push('<path d="'+path+'" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none" vector-effect="non-scaling-stroke"/>');
        }
        prev=null;path='';
      }
      values.forEach((v,i)=>{
        if(v==null)return closeLine();
        if(prev===null)first=i;
        path+=(prev===null?'M':' L')+x(i)+' '+y(v);prev=i;
        dots.push('<span class="sDot" data-n="'+i+'" style="top:'+y(v)/2+'%;left:'+x(i)/10+'%"></span>');
      });
      closeLine();
      const oneDay=!single&&Metrics.dayKey(points[0].time)===Metrics.dayKey(points.at(-1).time);
      const tick=i=>single?clocks(points[i].from/1000):oneDay?
        new Date(points[i].time).toLocaleTimeString('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit'}):dateShort(points[i].time);
      const positions=values.length>6?[0,Math.round((values.length-1)/2),values.length-1]:[0,values.length-1];
      body='<div class="sGraph"><div class="sPlot" id="sPlot" role="slider" tabindex="0" aria-label="Замеры на графике. Используй стрелки" aria-valuemin="1" aria-valuemax="'+points.length+'">'+
        axis.join('')+'<svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="sGradient" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".26"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>'+
        area.join('')+lines.join('')+'</svg>'+dots.join('')+'<i id="sGuide"></i></div>'+
        '<div class="sAxis">'+positions.map(i=>'<span>'+tick(i)+'</span>').join('')+'</div></div><div class="sRead" id="sRead"></div>';
    }
    return head+'<small class="sSubtitle">'+subtitle+'</small>'+body;
  }
  function hookChart(){
    const el=$('sPlot');
    if(!el)return;
    const points=data.plot;
    let index=-1;
    function inspect(i){
      i=Math.min(points.length-1,Math.max(0,i));
      if(index===i)return;
      index=i;
      const point=points[i],at=point.time?dateText(point.time):clocks(point.from/1000)+'–'+clocks(point.to/1000);
      const v=display(point[chartType],chartType);
      const details=presses(point.count)+(data.free?'':' · '+plural(point.errors,'промах','промаха','промахов'));
      $('sRead').innerHTML='<span>'+at+'</span><strong>'+v+'</strong><span>'+details+'</span>';
      el.setAttribute('aria-valuenow',String(i+1));
      el.setAttribute('aria-valuetext',at+' · '+v+' · '+details);
      $('sGuide').style.left=i*100/(points.length-1)+'%';
      for(const dot of el.querySelectorAll('.sDot'))dot.classList.toggle('lit',Number(dot.dataset.n)===i);
    }
    function hover(e){
      const bounds=el.getBoundingClientRect();
      inspect(Math.round((e.clientX-bounds.left)/bounds.width*(points.length-1)));
    }
    el.onpointermove=hover;el.onpointerdown=hover;
    el.onkeydown=e=>{
      const controls={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:points.length-1};
      if(!Object.hasOwn(controls,e.key))return;
      e.preventDefault();inspect(controls[e.key]);
    };
    inspect(points.length-1);
  }
  function mixButton(target,label){
    return '<button class="link" data-stat="mix" data-value="'+htmlText(target)+'" aria-label="Вплести '+pretty(target)+' в микс">'+label+icon('arrow')+'</button>';
  }
  function why(entry){
    const parts=[];
    if(entry.ms!=null)parts.push(showMs(entry.ms)+(entry.kind==='triple'?' за тройку':''));
    if(entry.bad)parts.push(plural(entry.bad,'промах','промаха','промахов')+' из '+fmt(entry.first));
    else if(entry.n)parts.push(plural(entry.n,'замер','замера','замеров'));
    return parts.join(' · ')+(entry.ordinary?' (обычные)':'');
  }
  function priorities(){
    const title='<div class="sectionHead"><h2>В фокусе</h2><button class="link" data-stat="explain" aria-label="Как выбираются движения">'+icon('info')+'</button></div>';
    const plain=!Adapt.eligible(selected.ref.config);
    if(!data.chosen.length)return title+'<div class="sCalm">'+icon('tune')+'<h3>'+(data.summary.clean<12?'Собираем замеры':'Явных трудностей пока нет')+'</h3><p>Ищем повторные промахи и устойчивые задержки. Один долгий переход ничего не решает.</p></div>'+action('practice','К тренировке','keyboard');
    const list=data.chosen.slice(0,3).map((item,i)=>'<li><button data-stat="choose" data-value="'+i+'" aria-pressed="'+(i===chosenIndex)+'">'+
      mono(pretty(item.label))+'<span>'+why(item)+'</span></button></li>').join('');
    const target=data.chosen[chosenIndex].label;
    return title+'<small class="sSubtitle">'+(plain?'Трудные движения в этом упражнении':'Выбери движение для следующего микса')+'</small>'+
      '<ul class="sFocus">'+list+'</ul><div class="sLaunch">'+mixButton(target,'Вплести '+pretty(target)+' в микс')+'</div>';
  }
  function compare(){
    const c=data.comparison;
    if(!c)return '';
    const k=pretty(c.label),same=c.other.config.style==='exact';
    const line=(name,n,ms)=>'<div class="sCompareLine"><span>'+name+'</span><span class="sTrack"><i style="width:'+100*ms/Math.max(c.ms,c.otherMs,1)+'%"></i></span><b>'+showMs(ms)+'</b><small>'+plural(n,'замер','замера','замеров')+'</small></div>';
    const title=Takt.formats[selected.ref.config.style];
    return '<section class="paper sCompare"><div><h3>'+mono(k)+' в разных условиях</h3><p>Медиана чистых переходов. Упражнения считаются отдельно.</p></div><div>'+
      line(title,c.n,c.ms)+line(same?'Своя серия':'Пары',c.otherN,c.otherMs)+'</div>'+
      '<button class="link" data-stat="other" aria-label="Показать статистику второго упражнения" title="Открыть второе упражнение">'+icon('arrow')+'</button></section>';
  }
  function transferLines(index){
    const match=data.transfer[index];
    const line=(title,item)=>'<div class="sCompareLine"><span>'+title+'</span><span class="sTrack"><i style="width:'+
      100*item.ms/Math.max(match.plain.ms,match.extra.ms,1)+'%"></i></span><b>'+showMs(item.ms)+'</b>'+
      '<small>'+plural(item.n,'замер','замера','замеров')+'</small></div>';
    return line('Обычные',match.plain)+line('Подобранные',match.extra)+
      '<p>Первые промахи в обычных группах — '+fmt(match.plain.bad)+' из '+fmt(match.plain.first)+
      ', в подобранных — '+fmt(match.extra.bad)+' из '+fmt(match.extra.first)+'.</p>';
  }
  function transfer(){
    if(!data.focus)return '';
    if(!data.transfer.length)return '<p>Сравнение одной пары в обычных и подобранных группах появится после 5 чистых переходов в каждом случае.</p>';
    const options=data.transfer.map(x=>pretty(x.label));
    return '<div class="sTransfer"><div class="sectionHead"><h3>Та же пара в обычном потоке</h3>'+
      selectMenu('sTransferPick',options,'0','Переход для сравнения')+'</div><div id="sTransfer">'+transferLines(0)+'</div></div>';
  }
  function balance(){
    if(!Adapt.activeIn(selected.ref.config))return '';
    const picks=Object.entries(data.picks).sort((a,b)=>b[1]-a[1]);
    const total=data.groups,share=total?100*data.focus/total:0;
    return '<section class="paper sBalance"><div class="sectionHead"><h3>'+icon('tune')+' Как работала подстройка</h3>'+
      '<button class="link" data-stat="explain">Как это считается '+icon('info')+'</button></div>'+
      '<div class="sBand"><i style="width:'+share+'%"></i></div><div class="sLegend"><span>Специально подобрано <b>'+fmt(data.focus)+' из '+fmt(total)+' · '+showPct(share)+'</b></span>'+
      '<span>Обычный поток <b>'+fmt(total-data.focus)+'</b></span></div>'+
      (picks.length?'<div class="sPicks">'+picks.map(([k,n])=>'<span>'+mono(pretty(k))+' × '+fmt(n)+'</span>').join('')+'</div>':
      '<p>Все начатые группы шли обычным порядком. Для подстройки нужны повторяющиеся трудности.</p>')+transfer()+'</section>';
  }
  function detailTable(){
    const keys=detail==='keys',free=data.free;
    const rows=data[detail].slice();
    const by={priority:'По трудности',ms:'По задержке',n:'По числу попыток'};
    if(!free){by.bad='По промахам';by.rate='По доле промахов'}
    if(!by[order])order='priority';
    const sortVal=item=>order==='priority'?item.score:item[order]??-1;
    rows.sort((a,b)=>sortVal(b)-sortVal(a)||b.n-a.n||a.key.localeCompare(b.key));
    const tableHead='<div class="sectionHead"><h2>Детали набора</h2><div class="actions">'+
      control('detail',{pairs:'Переходы',keys:'Клавиши'},detail,'Вид таблицы')+selectMenu('sOrder',by,order,'Сортировка')+'</div></div>';
    if(!rows.length)return tableHead+'<p>Пока нет соседних нажатий для сравнения.</p>';
    const body=rows.slice(0,more?rows.length:6).map(x=>{
      const wrong=x.wrong?.[0];
      const problem=x.score>0&&order==='priority';
      const weak=x.nMs>0&&x.nMs<5;
      return '<tr><td><span class="mono'+(problem?' sHot':'')+'">'+pretty(x.key)+'</span></td>'+
        (free?'<td data-label="Нажатия">'+fmt(x.n)+'</td>':'<td data-label="Первые промахи"><span class="sMiss">'+fmt(x.bad)+' из '+fmt(x.n)+'</span><small>'+showPct(x.rate)+'</small></td>')+
        '<td data-label="Медиана">'+showMs(x.ms)+(weak?' *':'')+'</td><td data-label="P90">'+showMs(x.p90)+'</td><td data-label="Чистых">'+fmt(x.nMs)+'</td><td data-label="'+
        (keys?free?'Удержание':'Частая замена':'Отпускание → нажатие')+'">'+
        (keys&&!free?(wrong?mono(safeKey(wrong[0]))+' × '+fmt(wrong[1]):'—'):showMs(keys?x.hold:x.gap))+'</td>'+
        '<td>'+(x.key.trim()&&Adapt.feasible(selected.ref.config,x.key)?mixButton(x.key,'В микс'):'')+'</td></tr>';
    }).join('');
    return tableHead+'<p>␣ — пробел. '+(keys?'Для клавиш указан интервал от предыдущего нажатия. ':'')+
      'P90 — время, в которое укладываются 90% чистых переходов.</p>'+
      '<div class="scroller" tabindex="0" aria-label="Подробные замеры"><table><thead><tr><th>'+(keys?'Клавиша':'Переход')+'</th><th>'+(free?'Нажатия':'Первые промахи')+'</th>'+
      '<th>Медиана</th><th>P90</th><th>Чистых</th><th>'+(keys?free?'Удержание':'Частая замена':'Отпускание → нажатие')+
      '</th><th></th></tr></thead><tbody>'+body+'</tbody></table></div>'+
      '<div class="sectionHead sMore"><small>'+(rows.some(x=>x.nMs>0&&x.nMs<5)?'* Меньше 5 чистых замеров. ':'')+
      (!keys?'Минус означает, что клавиши перекрылись.':free?'':'Замены учитывают и повторные попытки.')+'</small>'+
      (rows.length>6?'<button class="link" data-stat="more">'+(more?'Свернуть':'Все строки · '+fmt(rows.length))+icon('down')+'</button>':'')+'</div>';
  }
  function deep(){
    const {s,summary:q,free,corrected,fix,spent,pause,cleanBase}=data;
    const item=(label,value,extra)=>'<div><small>'+label+'</small><b>'+value+'</b><p>'+extra+'</p></div>';
    return '<details class="paper sDeep"><summary>Исправления, удержание и паузы '+icon('down')+'</summary><div>'+
      (free?'':item('С первого раза',showPct(q.accuracyFirst),fmt(s.bad)+' позиций с промахом из '+fmt(s.first))+
      item('На исправление',showMs(fix),'Исправлено '+fmt(corrected)+' · всего '+fmt(spent/1000,1)+' с'))+
      item('Внутри группы',showMs(cleanBase),'Медиана без переходов с пробелом')+
      item('Удержание клавиши',showMs(q.hold),'От нажатия до отпускания')+
      item('Перекрытие',showPct(ratioPct(q.overlap,q.gaps)),fmt(q.overlap)+' из '+fmt(q.gaps)+' переходов до отпускания первой клавиши')+
      item('Паузы',duration(pause),'Переходы дольше '+fmt(Takt.STALL/1000,1)+' с вне медианы · '+fmt(q.slow))+
      '</div></details>';
  }
  function explain(){
    showModal('Как работает подстройка',
      '<p>Во время практики тренажёр учитывает свежие строки. Для долговременной памяти берёт обычные группы за все дни в одинаковых условиях. В парах, своих сериях, срезах и свободном наборе подстройка выключена.</p>'+
      '<p>Смотрим на первые промахи и медиану чистых переходов. Для задержки нужны хотя бы 5 замеров, для отдельной клавиши — 8. В обзоре отмечаем превышение на 20%. Для подстройки входим в приоритет выше 25% и выходим ниже 15%. Промахи учитываются отдельно. Времена пробелов и цепочек сравниваем с похожими.</p>'+
      '<p>До одной из четырёх групп подбирается под трудное движение. Например, S → K может попасть в ask или flask. В счётчик попадают только начатые группы. Обычные совпадения туда не входят.</p>'+
      '<p>Зеркальные замены получают дополнительный вес, если в обычных группах они чаще, чем на той же цели после других клавиш. В «Зеркалах» можно увидеть сравнение и уточнить причину промаха.</p>'+
      '<p>«В фокусе» показывает трудности за выбранный период. Для отдельной буквы здесь считаются входы без пробела. Если в обычных группах пара даётся труднее, тренажёр помнит об этом. «В микс» даёт движению временный приоритет.</p>'+
      '<div class="actions">'+action('close','Понятно','check','primary')+'</div>');
  }
  function show(){
    const all=allSessions(),rows=Metrics.range(all,days);
    const controls='<div class="segments" role="group" aria-label="Период">'+[[7,'7 дней'],[30,'30 дней'],[0,'Всё время']].map(([k,t])=>
      '<button data-stat="period" data-value="'+k+'" aria-pressed="'+(days===k)+'">'+t+'</button>').join('')+'</div>';
    const head=topOf('Статистика',rows.length?'Всего за период · '+attempts(rows.length)+' · '+duration(rows.reduce((a,r)=>a+r.activeMs,0))+' · '+
      presses(rows.reduce((a,r)=>a+r.stats.presses,0)):'Здесь появятся итоги твоих тренировок.',controls);
    seriesList=Metrics.series(rows);
    if(!rows.length){
      selected=data=null;
      $('stats').innerHTML=head+'<div class="paper empty">'+icon('trend')+'<h2>'+(all.length?'За этот период нет замеров':'Пока нет завершённых подходов')+
        '</h2><p>'+(active()?'Подход на паузе. Заверши его, чтобы увидеть замеры.':'После первого подхода здесь появятся темп, интервалы и трудные движения.')+'</p>'+
        '<div class="actions">'+action('practice',active()?'Вернуться к набору':'К практике','keyboard','primary')+action('import','Импорт JSON','upload')+'</div></div>';
      return;
    }
    selected=Metrics.firstSeries(seriesList,preferred);
    scopeList=selected.rows;
    const item=scopeList.find(r=>r.sessionId===singleId);
    if(item)selected={id:selected.id,ref:item,rows:[item]};else singleId='';
    data=Metrics.measure(selected.rows,rows);chosenIndex=0;
    const subhead=head+selector()+Insights.tabs(selected);
    if(Insights.active()){
      $('stats').innerHTML=subhead+'<div id="lab"></div>';
      Insights.mount(selected,data);
      return;
    }
    $('stats').innerHTML=subhead+numbers()+'<div class="sGrid"><section class="paper" id="sChart">'+chart()+
      '</section><section class="paper sTargets">'+priorities()+'</section></div>'+compare()+balance()+
      '<section class="paper" id="sTable">'+detailTable()+'</section>'+deep()+
      '<div class="endActions">'+action('metrics','Как считаются замеры','info')+
      '<button class="btn ghost" data-stat="map">'+icon('map')+'Карта последнего подхода</button></div>';
    hookChart();
  }
  function click(b){
    if(Insights.click(b,show))return true;
    const {stat:key,value}=b.dataset;
    if(!key)return false;
    if(['summary','mistakes','mirrors','timeline','combos'].includes(key)){
      const r=archive.get(selectedId);
      if(r){days=0;prefer(r);if(key!=='summary')singleId=r.sessionId;Insights.open(key,r);navigate('stats')}
      return true;
    }
    if(key==='period'){days=Number(value);more=false;show()}
    if(!selected)return true;
    if(key==='plot'){chartType=value;$('sChart').innerHTML=chart();hookChart()}
    if(key==='detail'||key==='more'){
      if(key==='detail'){detail=value;more=false}else more=!more;
      $('sTable').innerHTML=detailTable();
    }
    if(key==='other'){preferred=Metrics.signature(data.comparison.other);more=false;show();window.scrollTo(0,0)}
    if(key==='choose'){
      chosenIndex=Number(value);
      $('stats').querySelector('.sTargets').innerHTML=priorities();
    }
    if(key==='mix')blendIntoMix(selected.ref,value);
    if(key==='map')openReport(selected.ref);
    if(key==='explain')explain();
    if(['period','detail','plot','more','choose'].includes(key)){
      $('stats').querySelector('[data-stat="'+key+'"]'+(value?'[data-value="'+value+'"]':''))?.focus({preventScroll:true});
    }
    return true;
  }
  function change(el){
    if(Insights.change(el))return;
    if(el.id==='sIndividual'){
      singleId=scopeList[Number(el.value)-1]?.sessionId||'';show();$('sIndividual')?.focus({preventScroll:true});
    }else if(el.id==='sSeries'){
      singleId='';preferred=seriesList[Number(el.value)].id;more=false;show();$('sSeries').focus({preventScroll:true});
    }else if(el.id==='sTransferPick'){
      $('sTransfer').innerHTML=transferLines(Number(el.value));
    }else if(el.id==='sOrder'){
      order=el.value;more=false;$('sTable').innerHTML=detailTable();$('sOrder').focus({preventScroll:true});
    }
  }
  function prefer(row){singleId='';preferred=Metrics.signature(row);more=false;Insights.open('summary',row)}
  return {show,click,change,prefer};
})();
const showStatistics=Statistics.show,statisticsAction=Statistics.click,statisticsChange=Statistics.change;
