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
function recallReason(x){
  if(x.manual)return 'Связку выбрал ты';
  if(x.mirror)return 'Зеркало · '+safeKey(x.mirror.mirror)+' вместо '+safeKey(x.label.at(-1))+' · '+fmt(x.mirror.hits)+' из '+fmt(x.mirror.first);
  if(x.review)return x.check?'Перепроверка в обычной группе':'Проверка после перерыва';
  if(x.wrong)return 'Промахов · '+fmt(x.bad)+' из '+fmt(x.first)+(x.confusedWith?' · встречается '+safeKey(x.confusedWith):'');
  if(x.ratio!=null)return 'Дольше своего темпа на '+showPct((x.ratio-1)*100);
  return 'Медиана '+showMs(x.ms);
}
function coachNotes(){
  if(!coach)return '';
  const explanations=Protocol.features;
  const notes=coach.checks().slice(0,3).map(x=>{
    const reason=x.strategy==='entry'?showMs(x.gap)+' после отпускания пробела, у остальных '+showMs(x.base):
      x.strategy==='transfer'?showMs(x.fresh)+' при первой встрече, в повторах '+showMs(x.base):
      fmt(x.hits)+' из '+fmt(x.n)+(x.control?' · для сравнения '+fmt(x.other)+' из '+fmt(x.control):'');
    return '<div class="recallItem">'+mono(pretty(x.label))+'<span class="recallReason">'+Protocol.strategies[x.strategy]+
      (x.type?' · '+Kinetics.names[x.type]:'')+' · '+reason+'</span><span class="memorySource '+x.layer+'">'+Chronicle.layers[x.layer]+'</span></div>';
  });
  const flags=generate.priorities().filter(x=>x.features?.length).map(x=>mono(pretty(x.label))+' · '+x.features.map(k=>explanations[k]).join(', '));
  return '<h3>Контекст и цель</h3><p>'+coach.purpose.title+' · '+(coach.purpose.domain==='flat'?'Равные веса для всех сочетаний.':
    'Частые сочетания во встроенных примерах получают небольшой приоритет.')+'</p>'+
    notes.join('')+(flags.length?'<p>Дополнительно учтены '+flags.join(' · ')+'</p>':'')+
    (coach.trial||coach.held?'<p>'+(coach.trial?'В этом подходе запланировано парное сравнение.':'Идёт повторная проверка в обычном потоке.')+
      (coach.weekly||coach.trial?.protectDays===7?' Два сочетания оставляем в обычном потоке для проверки через неделю.':'')+
      ' Подробности появятся после завершения в разделе «Эффект».</p>':'');
}
function recallDialog(){
  const p=profile;
  if(!p)return;
  refreshSelection();
  const proposed=generate.priorities(),coverage=generate.coverage(),feedback=generate.feedback();
  const {stats,config}=run.data;
  const progress=coverage?'<h3>Переходы без пробелов</h3><p>От пяти чистых повторов на этом этапе · '+fmt(coverage.covered)+' из '+fmt(coverage.total)+'.'+
    (coverage.globalCovered!=null?' По всей раскладке · '+fmt(coverage.globalCovered)+' из '+fmt(coverage.total)+'.':'')+
    (coverage.covered<coverage.total?' Сначала добираем пары, редкие даже на общей карте.':p.rows.length>3?' Редких пар в последних трёх подходах и этом наборе · '+fmt(coverage.rare)+'.':'')+
    (coverage.harder?' Сложнее даются '+(coverage.harder==='groups'?'группы букв':'слова')+' ('+Chronicle.layers[coverage.contextLayer].toLowerCase()+'). Проверяем знакомые пары в другом окружении.':'')+'</p>':'';
  const body=proposed.map(x=>'<div class="recallItem">'+mono(pretty(x.label))+
    '<span class="recallReason">'+recallReason(x)+'</span><span class="memorySource '+x.layer+'">'+Chronicle.layers[x.layer]+'</span></div>').join('');
  const status=feedback.rest?(feedback.reason==='burst'?'Промахи пошли серией. ':'Темп снизился, а промахов стало больше. ')+
    'Отложили подбор новых групп. Осталось позиций · '+fmt(feedback.rest)+'.':!Adapt.activeIn(config)?'Подстройка выключена.':
    'Пока нет устойчивой трудности. Продолжай в удобном темпе.';
  const level=(name,value,note)=>'<div><b>'+name+'</b><strong>'+value+'</strong><small>'+note+'</small></div>';
  const grammar=new Intl.PluralRules('ru');
  const form=(n,one,few,many)=>({one,few}[grammar.select(n)]||many);
  const count=p.shared.rows.length+p.checks;
  const levels='<div class="memoryLevels">'+
    level('Общая память',fmt(count),form(count,'подход','подхода','подходов')+' в других условиях')+
    level('Этот этап',fmt(p.rows.length),form(p.rows.length,'сходный подход','сходных подхода','сходных подходов')+' · '+fmt(p.days.size)+' дн.')+
    level('Сейчас',fmt(stats.first),form(stats.first,'позиция','позиции','позиций')+' · '+fmt(stats.bad)+' с промахом')+'</div>';
  const note=stats.first&&stats.first<16?'Уточняем выбор с 16-й позиции. ':'';
  showModal('Память подстройки','<p>'+configTitle(config)+' · '+config.lang.toUpperCase()+' · Постановка · '+topics[p.technique]+'</p>'+
    levels+'<h3>В ближайших строках</h3>'+(body||'<p>'+status+'</p>')+
    (Adapt.activeIn(config)?'<p>'+note+'В фокусе до четырёх движений. Когда на этом этапе хватает своих замеров, они определяют выбор.</p>':'')+
    coachNotes()+progress+'<details class="memoryNotes"><summary>Что учитывается</summary><p>На общей карте подходов · '+fmt(p.globalSessions)+
    '. Для трудностей берём только ту же раскладку и постановку. Срезы и заданные повторы могут предложить разовую проверку. Сходные подходы совпадают по этапу, формату, таймеру и подсказкам.</p>'+
    '<p>Для проверки используем не более одной группы из четырёх. Уже показанный текст не меняется. Возвращаемся к трудным движениям через 1, 3, 7, 14 и 30 дней.</p></details>'+
    '<div class="actions">'+action('settings','Настроить','settings')+action('close','Готово','check','primary')+'</div>');
  $('modal').classList.add('wideRoute');
}
