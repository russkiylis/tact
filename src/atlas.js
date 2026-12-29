/* Глобальная карта не изменяет выбранный результат и не смешивает раскладки. */
const Atlas=(()=>{
  let unit='session',cumulative=true,material='all',metric='time',axis='home',strict=false;
  let index=0,timer=0,delay=850,alpha='',frames=[],cursor=null,current=null,pair='',ref=null;
  const titleDate=t=>new Date(t).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',year:'numeric',
    ...(unit==='day'?{}:{hour:'2-digit',minute:'2-digit'})});
  const field=(id,choices,chosen,label)=>selectMenu('atlas'+id,choices,chosen,label);
  const choice=(key,choices,chosen,label)=>'<div class="segments" role="group" aria-label="'+label+'">'+
    Object.entries(choices).map(([v,s])=>'<button data-atlas="'+key+'" data-choice="'+v+'" aria-pressed="'+(v===chosen)+'">'+s+'</button>').join('')+'</div>';
  const mini=(a,label,ico)=>'<button class="icon" data-atlas="'+a+'" aria-label="'+label+'" title="'+label+'">'+icon(ico)+'</button>';
  function stop(){
    clearTimeout(timer);timer=0;
    const play=$('atlasPlay');
    if(play){
      play.innerHTML=icon('play')+'Пуск';
      play.setAttribute('aria-pressed','false');
    }
  }
  function render(row,scopes,retain=false){
    stop();ref=row;
    const all=allSessions(),lang=ref.config.lang;
    if(!retain){
      strict=false;material='all';index=Infinity;pair='';
      axis=Course.deck(ref.config.subset)?'all':'home';
    }
    frames=Evolution.frames(all,lang,unit,material,strict?ref:null);
    const list=Object.keys(Takt.layouts).filter(l=>all.some(r=>r.config.lang===l));
    const langs=Object.fromEntries(list.map(k=>[k,k.toUpperCase()]));
    const opts='<div class="atlasOpts">'+field('Lang',langs,lang,'Раскладка карты')+
      field('Scope',{all:'Все упражнения',same:'Только сходные'},strict?'same':'all','Условия карты')+
      field('Keys',{home:'Домашний ряд',all:'Все знаки'},axis,'Клавиши карты')+
      field('Material',{all:'Весь материал',...Material.names},material,'Материал карты')+'</div>';
    const note=(strict?htmlText(describe(ref))+' · '+topics[ref.technique]+' · '+(ref.hintsUsed?'со схемой':'без схемы'):
      'Включены разные режимы и постановки одной раскладки. Для сравнения в одних условиях выбери «Только сходные».')+
      (material!=='all'?' По типу материала учитываются только подходы с хронологией.':'');
    const head=topOf('Карта переходов','За всё время · из строки в столбец · даты по Москве',action('practice','К практике','keyboard'))+
      scopes+'<section class="paper statSection atlas">'+opts+'<p class="atlasHint">'+note+'</p>';
    if(!frames.length){
      cursor=current=null;
      $('map').innerHTML=head+'<p class="atlasEmpty">В этой выборке пока нет переходов. Попробуй «Все упражнения» и «Весь материал». Свободный набор и черновики доступны в отдельных подходах.</p></section>';
      return;
    }
    alpha=Evolution.alphabet(frames,lang,axis==='all');
    cursor=Evolution.timeline(frames,cumulative);
    if(![...pair].every(k=>alpha.includes(k)))pair='';
    index=Math.min(index,frames.length-1);
    const max=frames.length-1;
    const time='<div class="atlasBand"><div><b id="atlasDate"></b><small id="atlasNumber"></small></div>'+
      choice('unit',{session:'Подходы',day:'Дни'},unit,'Шаг времени')+
      choice('span',{sum:'Накопление',one:'Один кадр'},cumulative?'sum':'one','Что входит в кадр')+'</div>'+
      '<div class="atlasPlaybar"><button id="atlasPlay" data-atlas="play" class="btn primary" aria-pressed="false" '+(!max?'disabled':'')+'>'+icon('play')+'Пуск</button>'+
      mini('prev','Предыдущий кадр','arrow')+
      '<input id="atlasRange" type="range" min="0" max="'+max+'" step="1" value="'+index+'" aria-label="Время на карте" '+(!max?'disabled':'')+'>'+
      mini('next','Следующий кадр','arrow')+
      field('Speed',{1700:'0,5×',850:'1×',425:'2×'},String(delay),'Скорость просмотра')+'</div>'+
      (max?'':'<p class="atlasHint">Один кадр. Для анимации нужны хотя бы два '+(unit==='day'?'дня. Можно перейти к подходам.':'подхода.')+'</p>');
    const controls='<div class="atlasMetrics"><div class="atlasProgress"><span id="atlasCoverage"></span><div><i></i></div></div>'+
      choice('metric',{time:'Время, мс',error:'Ошибки, %',count:'Повторы'},metric,'Показатель карты')+'</div>';
    $('map').innerHTML=head+time+controls+'<div class="atlasScroll"><div id="atlasCells"></div></div>'+
      '<div id="atlasLegend"></div><div id="atlasDetail"></div>'+
      '<details><summary>Как читать карту</summary><p>Шаг ползунка — один записанный подход или день с практикой. «Накопление» собирает все замеры до выбранного момента включительно. «Один кадр» показывает только этот шаг. Во всех кадрах одна шкала цвета.</p>'+
      '<p>Покрытие — число направленных пар с пятью чистыми переходами. В него входят повторы буквы, пробел и Enter исключены. Время показывает медиану чистых переходов, ошибки — долю промахов на второй позиции с первой попытки. Для цвета нужно не менее пяти наблюдений соответствующего вида. В «Повторах» видно и 1–4 замера. Кнопка «Один подход» откроет последний результат выбранного кадра.</p>'+
      '<p>Весь материал включает слова, пары, отдельные группы, контрольные срезы, тексты и код. Для отдельных типов учитываются только переходы внутри группы в подходах с хронологией. Свободный набор и восстановленные черновики сюда не входят.</p></details></section>';
    const cells=$('atlasCells');
    cells.style.gridTemplateColumns='36px repeat('+alpha.length+',minmax(46px,1fr))';
    let html='<b class="corner">↘</b>'+[...alpha].map(k=>'<b>'+safeKey(k)+'</b>').join('');
    for(const a of alpha){
      html+='<b class="rowKey">'+safeKey(a)+'</b>';
      for(const b of alpha)html+='<button class="cell" data-atlas="pair" data-choice="'+htmlText(a+b)+'"></button>';
    }
    cells.innerHTML=html;
    $('atlasRange').addEventListener('input',e=>{stop();seek(+e.target.value)});
    seek(index);
  }
  function shade(x,label){
    const error=metric==='error',count=metric==='count',n=error?x?.first||0:x?.ms.length||0;
    const value=!n?null:count?n:error?100*x.bad/n:(x.median??=middle(x.ms));
    const color=!n?'none':count?(n<3?'cov1':n<5?'cov2':n<10?'heat1':'heat0'):
      n<Takt.MIN_N?'little':error?heatColor(value,n,null,true):'heat'+[180,280,420,650].filter(v=>value>=v).length;
    const val=n?fmt(value)+(error?'%':''):'·';
    const title=[...label].map(viewKey).join(' → ')+' · '+(n?(count?'':val+(metric==='time'?' мс':'')+' · ')+(error?'целей ':'чистых ')+n+(n<5?' · предварительно':''):'нет замеров');
    return {val,color,title};
  }
  function legend(){
    const tags=metric==='count'?[['none','Нет'],['cov1','1–2'],['cov2','3–4'],['heat1','5–9'],['heat0','10 и больше']]:
      [['none','Нет'],['little','Меньше 5'],...(metric==='time'?['<180','180–279','280–419','420–649','≥650 мс']:
        ['<1%','1–7%','7–13%','13–22%','≥22%']).map((s,i)=>['heat'+i,s])];
    return tags.map(([cls,text])=>'<span><i class="'+cls+'"></i>'+htmlText(text)+'</span>').join('');
  }
  function draw(){
    for(const el of $('atlasCells').querySelectorAll('button')){
      const p=el.dataset.choice,s=shade(current.pairs[p],p);
      el.textContent=s.val;el.title=s.title;
      el.setAttribute('aria-label',el.title);el.className='cell '+s.color;el.setAttribute('aria-pressed',String(p===pair));
    }
    $('atlasLegend').innerHTML=legend();
  }
  function detail(){
    const el=$('atlasDetail');
    if(!pair){el.innerHTML='<p>Выбери ячейку и перемещай ползунок, чтобы следить за одной парой.</p>';return}
    const x=current.pairs[pair],n=x?.ms.length||0;
    const canDrill=Adapt.feasible(ref.config,pair)&&!(/\s/.test(pair))&&ref.config.lang===current.frame.items[0].r.config.lang;
    const caption=n>=Takt.MIN_N?'Достаточно чистых повторов':n?'Предварительно · нужно ещё '+(Takt.MIN_N-n):'Пока без чистых повторов';
    el.innerHTML='<div class="detailHead"><h3>'+mono(pretty(pair))+'</h3><p>'+caption+'</p>'+
      (canDrill?'<button class="btn ghost" data-drill="'+htmlText(pair)+'">'+icon('tune')+'Вплести в микс</button>':'')+'</div>'+
      '<div class="summaryLine">'+capPill(fmt(x?.first||0),'Всего целей')+capPill(fmt(n),'Чистых')+
      capPill(x?fmt(x.bad)+' / '+fmt(x.first):'—','Промахи')+capPill(x?showPct(ratioPct(x.bad,x.first)):'—','Доля ошибок')+
      capPill(showMs(middle(x?.ms||[])),'Медиана')+capPill(showMs(middle(x?.ms||[],.9)),'P90')+'</div>';
  }
  function seek(i){
    current=cursor.at(i);index=current.index;
    const r=$('atlasRange'),f=current.frame,cover=Evolution.coverage(current.pairs,alpha);
    const progress=index/(frames.length-1||1);
    const name=titleDate(f.at);
    r.value=String(index);r.style.setProperty('--fill',(progress*100)+'%');
    r.setAttribute('aria-valuetext',name+' · '+(index+1)+' из '+frames.length);
    $('atlasDate').textContent=name;
    $('atlasNumber').textContent='Кадр '+(index+1)+' из '+frames.length+' · подходов в кадре '+current.sessions;
    $('atlasCoverage').textContent='От 5 чистых повторов · '+cover.covered+' из '+cover.total+' пар';
    $('atlasCoverage').title='Без замеров · '+cover.empty+' · Не хватает чистых переходов до полной карты · '+cover.missing;
    document.querySelector('.atlasProgress i').style.width=100*cover.covered/cover.total+'%';
    for(const a of ['prev','next'])document.querySelector('[data-atlas="'+a+'"]').disabled=a==='prev'?!index:index===frames.length-1;
    draw();detail();
  }
  function play(){
    if(timer){stop();return}
    if(!current||frames.length<2)return;
    if(index===frames.length-1)seek(0);
    const band=document.querySelector('.atlasBand');
    if($('atlasLegend').getBoundingClientRect().bottom>innerHeight||band.getBoundingClientRect().top<0)band.scrollIntoView({block:'start'});
    $('atlasPlay').innerHTML=icon('pause')+'Пауза';$('atlasPlay').setAttribute('aria-pressed','true');
    const tick=()=>{
      if(screenName!=='map'||!$('atlasPlay')||document.hidden){stop();return}
      seek(index+1);
      if(index===frames.length-1)stop();else timer=setTimeout(tick,delay);
    };
    timer=setTimeout(tick,delay);
  }
  function click(b){
    const {atlas:k,choice:v}=b.dataset;
    if(!k)return false;
    if(k==='play'){play();return true}
    if(k==='pair'){
      pair=v;
      for(const el of $('atlasCells').querySelectorAll('button'))el.setAttribute('aria-pressed',String(el===b));
      detail();return true;
    }
    stop();
    if(k==='prev'||k==='next')seek(index+(k==='prev'?-1:1));
    if(k==='unit'||k==='span'||k==='metric'){
      if(k==='unit'){
        const date=frames[index].date;unit=v;
        const next=Evolution.frames(allSessions(),ref.config.lang,unit,material,strict?ref:null);
        index=next.reduce((at,f,i)=>f.date<=date?i:at,0);
      }
      if(k==='span')cumulative=v==='sum';
      if(k==='metric')metric=v;
      renderReport(false,true);
      document.querySelector('[data-atlas="'+k+'"][aria-pressed="true"]')?.focus({preventScroll:true});
    }
    return true;
  }
  function change(el){
    if(!el.id.startsWith('atlas'))return false;
    if(el.id==='atlasSpeed'){delay=Number(el.value);return true}
    if(el.id==='atlasRange')return true;
    if(el.id==='atlasKeys')axis=el.value;
    else{
      if(el.id==='atlasScope')strict=el.value==='same';
      if(el.id==='atlasLang'){
        const rows=allSessions().filter(r=>r.config.lang===el.value);
        const row=rows.find(r=>r.stop!=='recovered'&&r.config.style!=='free')||rows[0];
        if(!row)return true;
        selectedId=row.sessionId;pair='';strict=false;
      }
      if(el.id==='atlasMaterial')material=el.value;
      index=Infinity;
    }
    renderReport(false,true);$(el.id)?.focus({preventScroll:true});return true;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  function frameRow(){
    return current?.frame.items.at(-1)?.r;
  }
  return {render,click,change,stop,frameRow,isStrict:()=>strict};
})();
