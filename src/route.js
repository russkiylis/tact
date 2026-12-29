/* Маршрут открыт целиком. Подтверждение техники всегда остаётся за человеком. */
function openStage(subset,probe=false){
  if(active()||!Object.hasOwn(Course.stages,subset))return;
  hideModal();selectPage('practice');
  newSet(Takt.recipe(prefs.lang,subset,probe?'probe':'mix'),probe?60:prefs.limit);
  if(probe)toast('Срез · одна минута, повторяемый материал без подстройки');
}
function routeDialog(){
  const all=allSessions(),current=Course.deck(prefs.subset)?prefs.subset:'home',names=Object.keys(Course.stages);
  function item(stage){
    const lang=Course.isCode(stage)?'en':prefs.lang;
    const rows=all.filter(r=>r.config.subset===stage&&r.config.lang===lang&&r.stop!=='recovered'&&r.config.style!=='free');
    const tests=rows.filter(r=>r.config.style==='probe'&&r.limitSec===60&&r.stop==='timer'&&!r.hintsUsed&&
      r.technique==='new'&&r.swaps==='no'&&r.looked==='no'&&r.stats.first>=40);
    const passes=new Map();
    for(const r of tests)if(!passes.has(Metrics.dayKey(r.startedAt)))passes.set(Metrics.dayKey(r.startedAt),r);
    const lastTwo=[...passes.values()].slice(0,2);
    const ready=lastTwo.length===2&&lastTwo.every(r=>r.stats.bad/r.stats.first<=.05);
    const automatic=lastTwo.some(r=>r.assumed?.length);
    const next=names[names.indexOf(stage)+1],title=Course.title({lang,subset:stage});
    let status=ready?(automatic?'Два среза от 95% · есть отметки по умолчанию':'Две проверки пройдены'):rows.length?fmt(rows.length)+' подх. · '+passes.size+' дн. среза':'';
    if(Course.isCode(stage))status='EN'+(status?' · '+status:'');
    const tag=String(names.indexOf(stage)+1).padStart(2,'0');
    return {ready,title,next,row:'<div class="routeRow'+(current===stage?' selected':'')+'">'+
      '<button data-stage="'+stage+'"><i>'+tag+'</i><span><b>'+htmlText(title)+'</b><small>'+Course.stages[stage][1]+'</small>'+
      (status?'<em>'+status+'</em>':'')+'</span></button>'+
      '<button class="routeTest" data-stage="'+stage+'" data-probe="yes" aria-label="Срез на минуту, '+htmlText(title)+'">'+icon('clock')+'Срез</button></div>'};
  }
  const info=Object.fromEntries(names.map(s=>[s,item(s)])),now=info[current];
  const target=now.ready&&now.next?now.next:current;
  const sections=Course.sections.map(([heading,stages])=>'<section class="routeBlock"><h3>'+heading+'</h3>'+
    stages.map(k=>info[k].row).join('')+'</section>').join('');
  const intro='<div class="notice routeIntro"><div><small>'+(target===current?'Текущий этап':'Можно попробовать дальше')+
    '</small><b>'+htmlText(info[target].title)+'</b></div><button class="btn primary" data-stage="'+target+'">Открыть '+icon('arrow')+'</button></div>';
  showModal('Маршрут',intro+'<p>Можно открыть любой этап. Срез даёт минуту одного и того же материала без подстройки. Для проверки новой постановки заранее скрой клавиши. Поправь отметки после среза, только если печатал иначе.</p>'+
    '<details><summary>Когда двигаться дальше</summary><p>Мой ориентир для перехода — в последние два разных дня с проверкой пройти минутный срез с точностью первой попытки от 95% на 40 и более позициях. Учитываю последний подход за день с выключенными подсказками и новой постановкой без подмен и взглядов вниз. Отметки по умолчанию тоже учитываются. Скорость и паузы смотри в динамике. Это подсказка для выбора занятия. Все этапы открыты.</p>'+
    '<p>Порядок клавиш основан на программе Typing Jungle. Русские тексты, режимы для разработчика и критерии перехода составлены для «Такта».</p></details>'+
    '<div class="routeFlow">'+sections+'</div>'+
    '<div class="actions"><button data-act="homeOptions" class="btn ghost">Варианты домашнего ряда</button><button data-act="close" class="btn primary">Закрыть</button></div>');
  $('modal').classList.add('wideRoute');
}
function recallDialog(){
  const p=profile;
  if(!p)return;
  const proposed=generate.priorities(),coverage=generate.coverage();
  const progress=coverage?'<h3>Переходы в этом упражнении</h3><p>От 5 чистых повторов · '+fmt(coverage.covered)+' из '+fmt(coverage.total)+' возможных пар без пробелов.'+
    (coverage.globalCovered!=null&&coverage.globalCovered!==coverage.covered?' Из них по всей раскладке вместе с другими режимами достаточно замеров у '+fmt(coverage.globalCovered)+' пар.':'')+
    (coverage.covered<coverage.total?' В первую очередь добираем пары, редкие даже на общей карте.':p.rows.length>3?' В последних трёх подходах и этом наборе редких пар · '+fmt(coverage.rare)+'.':'')+
    (coverage.harder?' По обычным группам сложнее даются '+(coverage.harder==='groups'?'наборы букв':'слова')+'. Подбор проверяет знакомые переходы в другом окружении.':'')+'</p>':'';
  const body=proposed.slice(0,4).map(x=>'<div class="recallItem">'+mono(pretty(x.label))+
    '<span>'+(x.manual?'Выбрано вручную':x.mirror?'Зеркало · '+safeKey(x.mirror.mirror)+' вместо '+safeKey(x.label.at(-1))+' · '+fmt(x.mirror.hits)+' из '+fmt(x.mirror.first):x.review?'Проверка после перерыва':x.wrong?fmt(x.bad)+' промахов из '+fmt(x.first):'Медиана '+showMs(x.ms))+
    (!x.mirror&&x.confusedWith?' · встречается '+safeKey(x.confusedWith):'')+'</span></div>').join('');
  showModal('Память подстройки','<div class="notice"><b>'+configTitle(run.data.config)+' · '+prefs.lang.toUpperCase()+'</b>'+
    '<p>Подходов в памяти · '+p.rows.length+'<br>Дней с замерами · '+p.days.size+'<br>Постановка в истории · '+topics[p.technique]+'</p></div>'+
    '<h3>В ближайших строках</h3>'+(body||'<p>'+(prefs.adaptive?'Повторяющихся трудностей с достаточным числом наблюдений пока нет.':'Подстройка выключена.')+'</p>')+
    progress+'<p>В памяти остаются обычные фрагменты с тем же набором, форматом, таймером, подсказками и постановкой. Материал для практики обновляется во время набора. Видимые слова остаются на месте.</p>'+
    '<p>До одной группы из четырёх подбирается для трудных или редких переходов и смены контекста. После улучшения проверяем движение через 1, 3, 7, 14 и 30 календарных дней. Пропущенные дни оценку не меняют.</p>'+
    '<div class="actions">'+action('settings','Настроить','settings')+action('close','Готово','check','primary')+'</div>');
}
