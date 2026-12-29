/* Разбор по уровням. В браузере храним только выбранную серию.
   Переход к первичному событию открывает уже существующую хронологию. */
const StudyView=((K,F,W,L,S)=>{
  const sections={map:'Карта',mistake:'Замены',touch:'Касания',fingers:'Пальцы',tempo:'Темп',words:'Слова',time:'Время',watch:'Серии'};
  const fresh=()=>({tab:'map',mode:'plain',width:1,selected:'',find:'',order:'important',tag:'all',where:'next',material:'all',
    finger:'all',route:'',pace:'all',type:'all',familiar:'all',query:'',token:'',prefix:'',position:'first',
    stalls:'with',watch:'live',episode:0,record:0,limit:12,shift:false});
  let s=fresh(),series=null,archiveRows=null,raw=null,d=null,cache={},currentPage='';
  let head,card,units,table,times,time,goEvent,strip,btn,launch,fraction;
  const note=x=>'<p class="labNote">'+x+'</p>';
  const empty=x=>'<p class="studyEmpty">'+x+'</p>';
  const prompt=(title,html)=>'<details><summary>'+title+'</summary>'+html+'</details>';
  const mark=(x,cls='mint')=>'<span class="'+cls+'">'+x+'</span>';
  const label=k=>mono(pretty(k));
  const monoText=k=>mono(htmlText(k));
  const accuracy=v=>v?.n?showPct(100-100*v.bad/v.n):'—';
  const delta=(n,unit='',positive=true)=>n==null?'—':mark((n>0?'+':'')+fmt(n,1)+unit,!n?'':(n>0)===positive?'mint':'coral');
  const seconds=ms=>ms==null?'—':fmt(ms/1000,2)+' с';
  const date=t=>t==null?'—':dateText(new Date(t).toISOString());
  const stat=(n,m)=>fraction(n,m)+' · '+showPct(K.pct(n,m));
  const item=(x,k)=>btn('stItem',label(x),x,'aria-pressed="'+(x===k)+'"');
  const points=(id)=>d.sessions.find(r=>r.sessionId===id);
  const event=(id,i,t)=>goEvent(points(id),i,time(t));
  const guide=(name,text)=>'<div class="studyGuide"><b>'+name+'</b><p>'+text+'</p></div>';
  const more=(n,total)=>total<=n?'':'<div class="studyMore">'+btn('stMore','Ещё · '+fmt(total-n))+'</div>';
  const level=v=>'<span class="skillDot sc'+v.state+'">'+F.states[v.state][1]+'</span>';
  const legend=()=>'<div class="studyLegend">'+F.states.map((_,state)=>level({state})).join('')+'</div>';
  const modes=(entries,other='Все типы')=>({all:other,...Object.fromEntries([...new Set(entries.map(x=>x.type))].map(k=>[k,K.names[k]]))});
  const tab=(name,options)=>strip('st:'+name,options,s[name]);
  const nav=(name,options,title)=>{
    if(!Object.hasOwn(options,s[name]))s[name]=Object.keys(options)[0];
    return '<select id="st-'+name+'" data-study="'+name+'" aria-label="'+htmlText(title)+'">'+
      Object.entries(options).map(([k,v])=>'<option value="'+htmlText(k)+'"'+(k===s[name]?' selected':'')+'>'+htmlText(v)+'</option>').join('')+'</select>';
  };
  const input=(key,tip,max)=>'<div class="stSearch"><input id="st-'+key+'" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="'+max+
    '" value="'+htmlText(s[key])+'" placeholder="'+htmlText(tip)+'" aria-label="'+htmlText(tip)+'">'+btn('stFind','Найти',key)+(s[key]?btn('stClear','Сбросить',key):'')+'</div>';
  const direction=v=>K.directions[v.dir]+(v.back?' · возврат':'');
  const fingers=()=>({all:'Все пальцы',...Object.fromEntries(d.items.filter(v=>v.place.row!=null).map(v=>['f'+v.place.id,v.place.finger]))});
  const quickRows=(items)=>table(['Условия','Встречи','Промахи','Точность','Чистые','Медиана','P90'],items.filter(([,v])=>v.n)
    .map(([k,v])=>[k,fmt(v.n),fmt(v.bad),accuracy(v),fmt(v.timed),times(v.ms),times(v.p90)]));
  function conditions(){
    const hidden=raw.items.length-d.items.length;
    const lost=hidden?raw.items.reduce((a,v)=>a+v.errors,0)-d.items.reduce((a,v)=>a+v.errors,0):0;
    const reveal=lost&&s.tab!=='watch'?btn('st:mode','Показать все · скрыто промахов '+fmt(lost),'all'):'';
    return '<div class="studyScope">'+(s.tab!=='watch'?tab('mode',S.modes):mark('Все позиции'))+
      note('Подходы с записью · '+fraction(d.traced,d.total)+' · позиций '+fmt(s.tab==='watch'?raw.items.length:d.items.length)+
        (s.tab==='watch'?' · все группы':s.mode==='plain'?' · без специальных вставок':s.mode==='selected'?' · только подбор':' · все группы'))+reveal+'</div>';
  }
  function skillGrid(grades,active){
    const map=new Map(grades.map(v=>[v.label,v])),c=series.ref.config;
    const shiftAvailable=grades.some(v=>K.place(v.label,c.lang).shift);
    const rows=(s.shift&&shiftAvailable?Course.raised:Course.rows)[c.lang];
    const pick=(k,span=false)=>{
      const v=map.get(k),has=!!v;
      const name=k===' '?'Пробел':k==='\n'?'Enter':k.toUpperCase();
      const descr=htmlText(name+' · '+(has?F.states[v.state][1]+' · встреч '+v.n:'в этой серии нет измерений'));
      return '<button class="stKey sc'+(v?.state??0)+(span?' wide':'')+'" '+(has?'data-lab="stItem" data-x="'+htmlText(k)+'"':'disabled')+
        ' aria-label="'+descr+'" title="'+descr+'" aria-pressed="'+(active===k)+'"><b>'+htmlText(name)+'</b><small>'+(has?v.n>=1000&&!span?fmt(v.n/1000,1)+'к':fmt(v.n):'·')+'</small></button>';
    };
    const keys=rows.map((row,i)=>'<div class="stKeyboardRow r'+i+([...row].some(k=>map.has(k))?'':' dimRow')+'">'+[...row].map(k=>pick(k)).join('')+'</div>').join('');
    return '<div class="stKeyboard">'+keys+'<div class="stKeyboardRow r4">'+
      (shiftAvailable?btn('stShift','Shift','','aria-pressed="'+s.shift+'"'):'')+pick(' ',true)+(map.has('\n')?pick('\n',true):'')+'</div></div>'+legend();
  }
  function dayPath(v){
    const days=v.days;
    if(days.length<2)return '';
    const peak=Math.max(1,...days.map(x=>x.ms||0));
    const marks=days.map(x=>{
      const clean=x.ms!=null;
      const title=x.day+' · '+accuracy(x)+' · '+times(x.ms)+' · встреч '+fmt(x.n);
      return '<div class="stDay" title="'+title+'"><strong>'+fmt(x.ms)+'</strong>'+
        '<div class="stStem"><i style="height:'+(clean?Math.max(2,100*x.ms/peak):0).toFixed(1)+'%"></i></div>'+
        '<b class="'+(x.n<3?'':x.bad/x.n>.05?'warn':'mint')+'">'+accuracy(x)+'</b><small>'+x.day.slice(8)+'.'+x.day.slice(5,7)+'</small></div>';
    });
    const recent=days.at(-1),base=v.prior;
    const earlier=base&&base.timed>=3&&recent.timed>=3&&base.ms>0?
      '<p class="labNote">Последний день к предыдущим встречам · точность '+delta(100*(base.bad/base.n-recent.bad/recent.n),' п. п.')+
      ' · время '+delta(recent.ms-base.ms,' мс',false)+'.</p>':'';
    return '<div class="stDayBlock"><h3>Дни с измерениями</h3>'+note('Высота — медиана в мс. Под ней — точность первой попытки.')+
      '<div class="stDays" tabindex="0" aria-label="От ранних замеров к последним">'+marks.join('')+'</div>'+earlier+'</div>';
  }
  function otherSeries(v){
    if(s.related!==v.label)return btn('stRelated','Сравнить другие условия',v.label);
    const groups=cache.related??=new Map();
    if(!groups.has(v.label))groups.set(v.label,S.related(d,archiveRows,v.label));
    const rows=groups.get(v.label);
    return '<div id="stRelated"><h3>То же движение в других условиях</h3>'+
      (rows.length?table(['Этап','Формат','Время','Схема','Авто','Позиций','Точность','Медиана','P90'],rows.map(({ref:r,...a})=>[
        htmlText(configTitle(r.config)),Takt.formats[r.config.style],r.limitSec?fmt(r.limitSec)+' с':'Дзен',r.hintsUsed?'Да':'Нет',
        Adapt.activeIn(r.config)?'Да':'Нет',fmt(a.n),accuracy(a),times(a.ms),times(a.p90)])):empty('Сопоставимых движений в других условиях пока нет.'))+
      note('Другие серии той же раскладки и постановки до последнего выбранного подхода включительно. Их показатели не добавляются к результату текущего этапа.')+'</div>';
  }
  function movementInfo(v){
    const statements=[
      'Чтобы оценить движение, нужно '+(v.label.length===1?'8':'5')+' встреч. Для оценки ритма нужны и чистые интервалы.',
      'Есть повторные промахи или движение заметно медленнее твоего обычного ритма в сходных условиях.',
      'Пока меняется точность или разброс времени слишком велик. Сопоставь начало и конец.',
      'Ритм ровный. Ещё нужны обычные встречи в нескольких окружениях и проверка на новых словах.',
      'Устойчиво в разных окружениях и в обеих половинах подхода. Следующий вопрос — сохранится ли после перерыва.',
      'После перерыва от трёх дней точность и время сохранились. Есть и успешные встречи без подсказок.'
    ];
    const slices=S.slices(d,v.label);
    const context=slices.all.flatMap(g=>[[K.names[g.type]+' · впервые',g.fresh],[K.names[g.type]+' · повтор',g.known]]);
    const day=v.days.at(-1);
    const detail=prompt('Условия и история по дням',quickRows([['Первая половина',v.starts],['Вторая половина',v.ends],['Со схемой',v.visible],
      ['Без схемы',v.hidden],...context])+quickRows(v.days.map(x=>[x.day,x]))+
      note('Новый контекст определяется по первым полным словам или группам той же раскладки и постановки во всей доступной хронологии.'));
    return '<div class="studyTarget" id="stTarget">'+head(label(v.label),level(v))+
      '<p>'+statements[v.state]+'</p>'+
      units([['Точность',accuracy(v),fmt(v.bad)+' промахов из '+fmt(v.n)],['Медиана',times(v.ms),fmt(v.timed)+' чистых'],
        ['P90',times(v.p90),'9 из 10 не дольше'],['Разброс MAD',times(v.mad),'типичное отклонение'],
        ['Окружения',fmt(v.contexts),fmt(v.neighbours)+' вариантов рядом'],['Перерыв',v.days.length>1?fmt(v.breakDays)+' дн.':'—',day.day]])+
      dayPath(v)+'<div class="stActions">'+btn('detailCombo','К интервалам',v.label)+launch(v.label)+'</div>'+otherSeries(v)+detail+'</div>';
  }
  function map(){
    const w=s.width;
    const grades=cache['g'+w]??=F.grades(d,w);
    const match=s.find.toLocaleLowerCase('ru').replaceAll('␣',' ');
    const list=grades.filter(v=>!s.find||v.label.toLocaleLowerCase('ru').includes(match));
    const rank=v=>[5,0,1,2,3,4][v.state];
    list.sort((a,b)=>s.order==='bad'?b.bad-a.bad||b.n-a.n:s.order==='count'?b.n-a.n:s.order==='rare'?a.n-b.n:
      s.order==='spread'?b.mad-a.mad:rank(a)-rank(b)||b.bad-a.bad||b.n-a.n);
    const active=list.find(v=>v.label===s.selected)||list.find(v=>!v.label.includes(' ')&&(!v.label.includes('\n'))&&(w>1||
      !!K.place(v.label,series.ref.config.lang).shift===s.shift))||list[0];
    const overview=head('Как закрепляется движение',tab('width',{1:'Клавиша',2:'2',3:'3',4:'4',5:'5'}))+
      note('Выбери знак или длину сочетания. Цвет показывает состояние, число на клавише — количество встреч.')+
      (w===1&&grades.length?skillGrid(grades,active?.label):'')+
      (s.mode!=='plain'?note('Специально подобранные встречи сами по себе не подтверждают перенос навыка.'):'');
    const controls='<div class="labLine">'+input('find','Знак или связка',5)+nav('order',
      {important:'Сначала трудные',bad:'По промахам',count:'Частые',rare:'Редкие',spread:'По разбросу'},'Порядок движений')+'</div>';
    return card(overview+(active?movementInfo(active):empty('Здесь пока нет таких измерений.')),'studyMap')+
      card(head('Все движения · '+fmt(list.length))+controls+
        (list.length?table(['Движение','Состояние','Встречи','Точность','Медиана','P90','MAD','Контексты'],
          list.slice(0,s.limit).map(v=>[item(v.label,active.label),level(v),fmt(v.n),accuracy(v),times(v.ms),times(v.p90),times(v.mad),fmt(v.contexts)]))+
          more(s.limit,list.length):empty('Проверь фильтр и выбранную длину.'))+
        note('У сочетаний промах относится к последнему знаку. Время от первой до последней клавиши считается на всей чистой связке. Для одного знака измеряется вход с предыдущей клавиши.')+
        prompt('Как читать цвета','<p>Одна удачная серия ещё не даёт высшую отметку. Оцениваем точность первой попытки, медиану, разброс MAD, длинные интервалы P90 и разнообразие окружений. Проверяем начало и конец подхода, новые слова и сохранение через несколько дней.</p>'+
          '<p>Границы подобраны для тренажёра. Это ориентир по наблюдаемым нажатиям. Состояние можно перепроверить в обычном тексте.</p>'));
  }
  function mistake(){
    const events=cache.events??=S.events(d),n=events.length;
    if(!n)return card(head('Замены')+empty('В выбранных позициях нет зарегистрированных промахов.'));
    const tags=Object.entries(K.tags).map(([k,text])=>[k,text,events.filter(e=>e.labels.includes(k)).length]).filter(r=>r[2]);
    if(!tags.some(a=>a[0]===s.tag))s.tag='all';
    const display=events.filter(e=>s.tag==='all'||e.labels.includes(s.tag));
    const chips='<div class="stChips">'+[['all','Все',n],...tags].map(([k,text,count])=>btn('st:tag',text+' <b>'+fmt(count)+'</b>',k,'aria-pressed="'+(s.tag===k)+'"')).join('')+'</div>';
    const next=s.where==='next';
    const compare=K.contrasts(d.items,s.where),v=compare[0];
    const side=next?'перед':'после',matched=S.alternatives(d.items,s.where);
    const examples=a=>a.slice(0,2).map(k=>btn('stExample',monoText(k.length>25?k.slice(0,22)+'…':k),k)).join(' · ')+(a.length>2?' ещё '+(a.length-2):'');
    const similar=matched.length?card(head(next?'Одинаковое начало':'Одинаковый конец')+
      '<p>Длина, позиция и '+(next?'часть до нужной буквы':'часть после нужной буквы')+' совпадают. Сравниваем одну и ту же замену в одном виде материала.</p>'+
      table(['Замена','Совпадение','Подмена','Сравнение','Подмена','Разница'],matched.slice(0,s.limit).map(a=>[
        label(a.want+a.key),examples(a.with),stat(a.hits,a.n),examples(a.without),stat(a.other,a.control),delta(100*a.delta,' п. п.',false)]))+
      more(s.limit,matched.length)+note('Считаются все совпавшие слова и группы в строке, в том числе свёрнутые. Нажми на пример, чтобы открыть историю. На малом числе встреч результат может быть случайным.')):'';
    return card(head('Когда меняется вероятность замены',tab('where',{next:'Следующая',prev:'Предыдущая'}))+
      (v?guide(mono(safeKey(v.key))+' вместо '+mono(safeKey(v.want)),K.names[v.type]+' · '+side+' '+mono(safeKey(v.key))+' — '+stat(v.hits,v.n)+
          ', '+(next?'перед другой буквой':'после другой буквы')+' — '+stat(v.other,v.control)+'. '+(v.ready?'Хватает для пробного сравнения.':'Пока наблюдаем.'))+
        table(['Нужно → нажато','Материал',next?'Перед ней':'После неё','В другом случае','Разница','Для проверки'],
          compare.slice(0,s.limit).map(x=>[label(x.want+x.key),K.names[x.type],stat(x.hits,x.n),stat(x.other,x.control),
            delta(x.delta==null?null:100*x.delta,' п. п.',false),x.ready?mark('Да'):'—']))+more(s.limit,compare.length):
        empty('Совпадений в первых попытках пока нет.'))+
      note('Сравниваем один и тот же требуемый знак внутри материала одного типа. Считаем первую попытку. Края без соседней буквы в сравнение не входят.'))+similar+
      card(head('Все попытки с промахом · '+fmt(n))+chips+
        note('Один промах может совпасть с несколькими признаками. Совпадение с соседней или следующей клавишей не объясняет причину само по себе.')+
        table(['К событию','Задание','Нужно → нажато','Попытка','Признаки','Исправление'],display.slice(0,s.limit).map(x=>[
          event(x.id,x.i,x.t),monoText(x.token?.slice(0,26)||'—'),label(x.want+x.key),fmt(x.attempt),x.labels.map(k=>K.tags[k]).join(' · '),times(x.fix)]))+
        more(s.limit,display.length));
  }
  function touch(){
    const menu=nav('material',modes(d.items),'Тип материала');
    const a=d.items.filter(v=>s.material==='all'||v.type===s.material);
    const entries=F.entries(a).sort((a,b)=>+(b.here.gapN>=6)-+(a.here.gapN>=6)||(b.gap||0)-(a.gap||0));
    const v=entries.find(x=>x.here.gapN>=6&&x.base.gapN>=12);
    const top=v?guide('Вход на '+mono(safeKey(v.key)),K.names[v.type]+' · после отпускания пробела до '+mono(safeKey(v.key))+
        ' проходит '+times(v.here.gap)+'. До других начальных букв — '+times(v.base.gap)+'. Разница '+delta(v.gap,' мс',false)+'.'):'';
    const inside=S.timing(a.filter(v=>!v.start&&K.printed(v.want)));
    return card(head('Вход после пробела',menu)+top+
      (entries.length?table(['Первая','Материал','Чистые¹','Весь вход','Удержание ␣','Зазор','Другие буквы','Разница'],entries.slice(0,s.limit).map(x=>[
        label(' '+x.key),K.names[x.type],fraction(x.here.gapN,x.here.n),times(x.here.median),times(x.here.before),times(x.here.gap),times(x.base.gap),delta(x.gap,' мс',false)]))+
        more(s.limit,entries.length):empty('Для замера нужен чистый переход с пробела на начало следующей группы.'))+
      note('¹ В числителе — чистые входы с известным отпусканием пробела. Отрицательный зазор означает, что следующая клавиша нажата до отпускания предыдущей. Медианы измерены по отдельности, складывать их нельзя.'))+
      card(head('Внутри слова или группы')+
        (inside.length?table(['Клавиша','Встречи','Точность','Вход','Удержание','Зазор','Перекрытия','Исправление','MAD'],inside.slice(0,s.limit).map(x=>[
          btn('stOpen',label(x.label),x.label),fmt(x.n),accuracy(x),times(x.median),times(x.hold),times(x.gap),stat(x.overlap,x.gapN),times(x.fix),times(x.mad)]))+
          more(s.limit,inside.length):empty('В этой выборке пока нет внутренних переходов.'))+
        note('Здесь вход — время между нажатиями, удержание — от нажатия до отпускания самой клавиши. Исправление отсчитываем от промаха до правильного нажатия на этой позиции. Неизвестные отпускания пропускаем.'));
  }
  function fingersView(){
    const choice=nav('finger',fingers(),'Какой палец по схеме');
    const pool=d.items.filter(v=>s.finger==='all'||'f'+v.place.id===s.finger);
    const paths=K.paths(pool,s.mode),chosen=paths.find(x=>x.label===s.route)||paths.find(x=>x.back)||paths[0];
    const valid=pool.filter(v=>v.move&&K.eligible(v.move,s.mode));
    const line=(v,selected=false)=>btn('stRoute',label(v.label),v.label,'aria-pressed="'+selected+'"');
    const tags=['same','side','up','down','diagonal'].map(k=>[K.directions[k],valid.filter(v=>v.move.dir===k)]);
    const returns=valid.filter(v=>v.move.back);
    const breakdown=tags.concat([['Из них возврат',returns]]).filter(([,xs])=>xs.length);
    const movements=breakdown.length?table(['Направление','Маршруты','Промахи','Точность','Между ними','Время'],breakdown.map(([k,xs])=>[
      k,fmt(xs.length),fmt(xs.filter(v=>v.bad).length),accuracy(K.describe(xs)),fmt(K.mid(xs.map(v=>v.move.skip)),1),
      times(K.mid(xs.filter(v=>!v.bad).map(v=>v.move.span)))])):'';
    const events=valid.filter(v=>v.move.from+v.move.to===chosen?.label);
    const row=(name,z)=>[name,fmt(z.n),fmt(z.bad),accuracy(z),times(z.span)];
    const detail=chosen?'<div class="studyTarget" id="stPath">'+head(label(chosen.label),K.place(chosen.from,series.ref.config.lang).finger)+
      '<p>'+direction(chosen)+' · встреч '+fmt(chosen.n)+'. Считаем время между двумя задачами этого пальца, включая работу других пальцев.</p>'+
      table(['Между нажатиями','Встречи','Промахи','Точность','Медиана'],[row('Подряд',chosen.direct),row('Есть другие клавиши',chosen.spaced),row('Из них через 2 и более',chosen.late)])+
      (chosen.routes.length?'<div class="stChips">'+chosen.routes.slice(0,10).map(v=>btn('stOpen',label(v.label)+' · '+fmt(v.n),v.label)).join(''):'')+
      prompt('Открыть примеры',table(['К событию','Путь внутри группы','Между ними','Время','Нажато'],events.slice(0,s.limit).map(v=>[
        event(v.r.sessionId,v.p.i,v.t),v.move.route?label(v.move.route):'—',fmt(v.move.skip),times(v.move.span),mark(mono(safeKey(v.key)),v.bad?'coral':'mint')]))+
        more(s.limit,events.length))+'</div>':'';
    return card(head('Куда возвращается палец',choice)+
      '<p>У каждой клавиши свой палец по стандартной схеме. Прослеживаем его предыдущую цель, даже если между ними успела поработать другая рука. Фактическая постановка программно не видна.</p>'+
      (chosen?movements+detail:empty('Для этого пальца нет двух подходящих нажатий подряд в его собственной истории.')))+
      (paths.length?card(head('Маршруты · '+fmt(paths.length))+
       table(['Откуда → куда','Направление','Встречи','Промахи','Подряд','С другими','Время'],paths.slice(0,s.limit).map(v=>[
         line(v,v===chosen),direction(v),fmt(v.n),stat(v.bad,v.n),fmt(v.direct.n),fmt(v.spaced.n),times(v.span)]))+more(s.limit,paths.length)+
       note('Первый промах закрывает маршрут. После него, долгой остановки или паузы отсчёт начинается заново. Возврат означает движение с другого ряда на домашний.')):'');
  }
  const band=v=>v.to==null?fmt(v.from)+'+':fmt(v.from)+'–'+fmt(v.to);
  function tempoView(){
    const opts={all:'Обе руки','side:left':'Левая рука','side:right':'Правая рука'};
    for(const [k,v] of Object.entries(fingers()))if(k!=='all')opts['finger:'+k.slice(1)]=v;
    for(const [k] of K.split(d.items.filter(v=>K.printed(v.want)),v=>v.want))opts['key:'+k]='Клавиша '+viewKey(k);
    for(const [k] of K.split(d.items.filter(v=>v.after!=null&&K.printed(v.want)),v=>v.after+v.want))opts['pair:'+k]=viewKey(k[0])+' → '+viewKey(k[1]);
    const controls='<div class="stFilters">'+nav('pace',opts,'Рука, палец, знак или пара')+nav('type',modes(d.items),'Материал')+
      nav('familiar',{all:'Любая встреча',fresh:'Впервые',known:'Встречалось раньше'},'Знакомство')+'</div>';
    const {list,count,reference:best}=S.tempo(d.items,s.pace,s.type,s.familiar);
    const cutoff=Math.max(0,Math.min(85,...list.filter(v=>v.n>=30).map(v=>Math.floor((v.low-2)/5)*5)));
    const percent=n=>Math.max(0,Math.min(100,100*(n-cutoff)/(100-cutoff)));
    const x=(n)=>percent(n).toFixed(3)+'%';
    const bar=v=>'<div class="paceLine'+(v.n<30?' light':'')+'"><b>'+band(v)+'</b>'+
      '<div class="paceArea"><i class="paceRef" style="left:'+x(95)+'"></i><i class="paceBand" style="left:'+x(v.low)+';right:calc(100% - '+x(v.high)+')"></i>'+
      '<em style="left:'+x(v.accuracy)+'"></em></div><span>'+showPct(v.accuracy)+'</span><small>'+fmt(v.n)+'</small></div>';
    const graph='<div class="paceChart"><div class="paceLine axis"><span>WPM</span><div><span>'+cutoff+'%</span><span>100%</span></div><span>Точно</span><span>Знаков</span></div>'+
      list.map(bar).join('')+'</div>';
    const evidence=best?guide(band(best)+' WPM','Чаще всего точность от 95% встречалась в этом диапазоне. В нём '+fmt(best.n)+' наблюдений. Это описание твоих подходов без ограничения скорости.'):
      empty('Устойчивый диапазон пока не виден. Для него нужно от 30 позиций в полосе и от 95% попаданий с первого раза.');
    return card(head('Скорость перед нажатием')+controls+
      (count?evidence+graph+note('Точка — точность. Черта — ориентировочный 95% интервал Уилсона. Вертикаль отмечает 95% точности. Бледные строки — меньше 30 знаков, край шкалы обрезан для них.'):
        empty('Пока нет непрерывных отрезков из десяти завершённых интервалов перед такими нажатиями.'))+
      prompt('Точные значения и способ расчёта',
        (count?table(['WPM','Позиций','Промахи','Точность','Нижняя граница','Верхняя'],list.map(v=>[band(v),fmt(v.n),fmt(v.bad),
          showPct(v.accuracy),showPct(v.low),showPct(v.high)])):'')+
        '<p>Берём время последних десяти завершённых интервалов до этой позиции. Текущий промах и его исправление в собственный темп не входят. После паузы или долгой остановки набираем окно заново. Один WPM соответствует пяти знакам в минуту.</p>'+
        '<p>Считаем непустые знаки и показываем самый наполненный непрерывный диапазон с точностью от 95%. Окна пересекаются, поэтому границы приблизительны. Связь с темпом сама по себе не означает, что причиной ошибки стала скорость.</p>'));
  }
  function wordsView(){
    const words=cache.words??=F.lexicon(d.words);
    const needle=s.query.toLocaleLowerCase('ru');
    const matches=words.filter(v=>v.token.toLocaleLowerCase('ru').includes(needle));
    const current=matches.find(v=>v.token===s.token)||matches[0],summary=d.words.filter(v=>v.complete);
    const fresh=summary.filter(v=>!v.seen),known=summary.filter(v=>v.seen);
    const moment=(name,a)=>[name,fmt(a.length),showPct(K.pct(a.filter(v=>!v.bad).length,a.length)),times(K.mid(a.map(v=>v.ms)))];
    const labelWord=k=>monoText(k.length>32?k.slice(0,30)+'…':k);
    const prefix=s.prefix||current?.token.slice(0,3)||'';
    const data=prefix?S.slices(d,prefix):{all:[],prefix:[]};
    const tableRows=(s.position==='first'?data.prefix:data.all).flatMap(g=>[[K.names[g.type]+' · впервые',g.fresh],[K.names[g.type]+' · повтор',g.known]]).filter(([,v])=>v.n);
    const body=!words.length?empty('Для сравнения нужно хотя бы одно завершённое слово или группа.'):
      table(['Встреча','Слов и групп','Целиком без ошибок','Медиана внутри'],[moment('Впервые',fresh),moment('Повтор',known),moment('После смены дня',known.filter(v=>v.gapDays>=1))])+
      note('Первая встреча считается по завершённым словам во всей доступной хронологии этой раскладки и постановки. В коде имена и знаки разделены. Специальные вставки учитываются как знакомство.');
    const history=current?'<div class="studyTarget" id="stWord">'+head(labelWord(current.token),K.names[current.type])+
      units([['В выборке',fmt(current.shown),fmt(current.days)+' дн.'],['К последней встрече',fmt(current.visits),'с учётом истории'],
        ['Самая первая',times(current.initial),current.first?date(current.first.at):'вне выборки'],['Последние три',times(current.recent),date(current.last.at)],
        ['В другой день',times(current.later?.ms),current.later?date(current.later.at):'пока нет встречи']])+
      prompt('Встречи по порядку',table(['К событию','Дата','До этого','С прошлого раза','Промахи','Внутри','Всё слово'],current.rows.slice(-s.limit).map(v=>[
        event(v.id,v.i,points(v.id).trace.keys[v.i].t),date(v.at),fmt(v.seen),v.prior==null?'—':v.gapDays?fmt(v.gapDays)+' дн.':seconds(v.at-v.prior),
        fmt(v.bad),times(v.ms),times(v.duration)]))+more(s.limit,current.rows.length))+'</div>':'';
    const byWord=current?table(['Слово или группа','Встречи','Дней','С ошибкой','Впервые','Последние три'],
      matches.slice(0,s.limit).map(v=>[btn('stWord',labelWord(v.token),v.token,'aria-pressed="'+(v===current)+'"'),fmt(v.shown),fmt(v.days),
        fmt(v.bad),times(v.initial),times(v.recent)]))+more(s.limit,matches.length):empty('Совпадений в выбранном материале нет.');
    return card(head('Знакомые и новые слова')+body)+
      card(head('Одна связка в разных условиях',tab('position',{first:'В начале',all:'Где угодно'}))+
        '<div class="labLine">'+input('prefix','Связка до пяти знаков',5)+(prefix?label(prefix):'')+'</div>'+
        (tableRows.length?quickRows(tableRows):empty('Нет таких полных примеров. Выбери другое сочетание или положение.'))+
        note('Сравниваем одно и то же движение. Промах относится к последнему знаку. Поиск чувствителен к регистру.'))+
      card(head('Словарь · '+fmt(matches.length),input('query','Найти по части слова',60))+history+byWord+
        note('Для каждого слова берём медиану чистых интервалов внутри, без входа с пробела. При повторе — медиану последних трёх доступных встреч. Длительность всего слова включает исправления.'));
  }
  function costView(){
    const ledger=cache.cost??=K.ledger(d.seqs,d.mode,true);
    const include=s.stalls==='with',val=v=>S.cost(v,include),total=ledger.total,all=val(total);
    const rows=ledger.rows.filter(v=>val(v)>0).sort((a,b)=>val(b)-val(a));
    const top=rows.slice(0,5),keys=Object.keys(S.prices).filter(k=>include||k!=='stall');
    const legend='<div class="studyLegend">'+keys.map(k=>'<span class="skillDot bill-'+k+'">'+S.prices[k]+'</span>').join('')+'</div>';
    const display=top.map(v=>'<div class="billRow"><strong>'+mono(safeKey(v.key))+'</strong><div class="billLine">'+
      keys.map(k=>v[k]?'<span class="bill-'+k+'" title="'+S.prices[k]+' · '+seconds(v[k])+'" style="width:'+(100*v[k]/val(top[0])).toFixed(4)+'%"></span>':'').join('')+
      '</div><b>'+seconds(val(v))+'</b><small>'+showPct(K.pct(val(v),all))+'</small></div>').join('');
    const events=ledger.events.filter(x=>include||x.kind!=='stall').sort((a,b)=>b.ms-a.ms);
    return card(head('Где добавляется время',tab('stalls',{with:'Все интервалы',without:'Без остановок'}))+
      units([['Сверх медианы',seconds(all),'оценка по позициям'],['Исправление',seconds(total.repair),'измерено напрямую'],
        ['Первые пять',showPct(K.pct(top.reduce((n,v)=>n+val(v),0),all)),'доля времени сверх базы'],['Остановки',fmt(ledger.interruptions),'дольше '+seconds(Takt.STALL)]])+
      (top.length?'<div class="billChart">'+display+'</div>'+legend:empty('Пока нет измеримых задержек в этой выборке.'))+
      note('Один и тот же отрезок попадает только в одну статью. Это оценка превышения обычного ритма. Ускорения не вычитаются, поэтому итог нельзя считать обещанной экономией.')+
      prompt('Откуда берутся числа','<p>База — медиана минимум 12 чистых обычных интервалов того же подхода и типа входа. Отдельно считаются начало, середина и разделители. По возможности учитываем вид материала.</p>'+
        '<p>У промаха отдельно считаем лишнее время до него и полное время исправления. До трёх замедленных входов сразу следом относим к исходному знаку. Остановка обрывает цепочку. Совпадение во времени не устанавливает причину.</p>'+
        note('Без базы · '+fmt(ledger.missing)+'. Без замера исправления · '+fmt(ledger.unfinished)+'.')))+
      (rows.length?card(head('Разбивка по клавишам')+table(['Клавиша','Встречи',...keys.map(k=>S.prices[k]),'Всего','На позицию'],
        rows.slice(0,s.limit).map(v=>[btn('stOpen',label(v.key),v.key),fmt(v.first),...keys.map(k=>seconds(v[k])),seconds(val(v)),times(val(v)/v.first)]))+
        more(s.limit,rows.length)+prompt('Самые длинные эпизоды',table(['К событию','Отнесено к','Статья','Время'],events.slice(0,s.limit).map(x=>{
          return [event(x.id,x.i,points(x.id).trace.keys[x.i].t),label(x.source),S.prices[x.kind],times(x.ms)];
        }))+more(s.limit,events.length))):'');
  }
  function watchView(){
    const w=cache[s.watch]??=W.audit(raw.sessions,raw.seqs,s.watch),a=w.combined;
    const line=(name,c)=>[name,fmt(c.n),fmt(c.hit),fmt(c.falseAlarm),fmt(c.miss),fmt(c.quiet),showPct(K.pct(c.hit,c.yes)),fmt(c.censored)];
    const board=head('Можно ли заметить серию заранее',tab('watch',{live:'Во время набора',replay:'Пересчёт архива'}))+
      '<p>'+(s.watch==='live'?'Сигналы из новых записей, сохранённые во время набора.':'Проверка правила на старых подходах без сохранённых прогнозов. Результат получен задним числом.')+
      ' Наблюдение не меняет упражнения.</p>';
    const reports=a.n?units([['Проверок',fmt(a.n),'по 5 с впереди'],['Сигналов',fmt(a.yes),'две и более перемены'],
      ['Подтвердилось',fraction(a.hit,a.yes),showPct(K.pct(a.hit,a.yes))+' от сигналов'],['Ложных',fmt(a.falseAlarm),'без начала серии'],
      ['Пропущено',fmt(a.miss),'в проверенных окнах']])+
      table(['Перед прогнозом','Окон','Верно','Ложный','Пропуск','Тихо','Из сигналов','Обрыв'],
        w.checks.map((x,i)=>line(w.windows[i]+' с',x)).concat([line('Любое окно',a)])):
      empty('Для прогноза нужны минимум 70 секунд непрерывной истории и полные 5 секунд проверки. Если замеров мало, окно пропускаем.');
    const id=Math.min(s.episode,w.episodes.length-1),e=w.episodes[id];
    const signals=w.marks.filter(v=>v.result!=null);
    const rate=a.n?'<div class="stRisk">'+
      '<span>Доля окон с началом серии · '+showPct(K.pct(a.hit+a.miss,a.n))+'</span>'+
      '<span>После сигнала · '+showPct(K.pct(a.hit,a.yes))+'</span>'+
      '<span>Без сигнала · '+showPct(K.pct(a.miss,a.n-a.yes))+'</span>'+
      '<span>Замечено из доступных серий · '+stat(a.hit,a.hit+a.miss)+'</span></div>':'';
    const details=signals.length?prompt('К чему относились сигналы',table(['Подход','Время','Серия в следующие 5 с','Признаки'],
      signals.slice(0,s.limit).map(v=>[date(points(v.id).startedAt),time(v.at),v.result?mark('Да'):'Нет',
        [...new Set(v.mask.flatMap(W.alerts))].join(' · ')]))+more(s.limit,signals.length)):'';
    const methodology=prompt('Как устроена проверка','<p>Серия — минимум три позиции с промахом за пять секунд. Пересекающиеся серии объединяем. Каждые пять секунд сравниваем недавний отрезок с предыдущей минутой того же подхода. Если изменились сразу два признака в одном окне, отмечаем сигнал.</p>'+
      '<p>Попадание засчитывается, если в следующие пять секунд началась серия. Окна без достаточной истории, после паузы и без полного продолжения не дают ложных тревог. Четыре окна видят один и тот же ход набора, складывать их нельзя.</p>');
    if(!e)return card(board+reports+rate+details+methodology)+card(empty('В выбранных подходах нет отмеченных серий этого типа записи.'));
    const data=v=>[showPct(v.jitter==null?null:100*v.jitter),times(v.hold),showPct(v.overlap==null?null:100*v.overlap),
      times(v.median),times(v.fix),stat(v.near,v.n),fmt(v.balance,2)];
    const obs=e.before.map(v=>v&&v.mask>=0?[data(v.now),data(v.base)]:null);
    const changes=table(['Признак',...w.windows.map(k=>k+' с')],W.factors.map((k,i)=>[k,...obs.map((v,j)=>
      v?'<div class="stCompare">'+mark(v[0][i],e.before[j].mask&(1<<i)?'warn':'')+'<small>'+v[1][i]+'</small></div>':'—')]));
    return card(board+reports+rate+details+methodology)+card(head('Перед первой ошибкой в серии',event(e.id,e.i,e.t))+
      '<div class="stChips">'+w.episodes.slice(0,Math.max(s.limit,id+1)).map((v,i)=>btn('stEpisode','№ '+(i+1)+' · '+fmt(v.n)+' поз.',String(i),'aria-pressed="'+(i===id)+'"')).join('')+'</div>'+
        more(s.limit,w.episodes.length)+note(date(points(e.id).startedAt)+' · позиций с промахом '+fmt(e.n)+'. Сверху — перед серией, ниже — в предыдущую минуту. Янтарным выделены изменения по правилу.')+
        (obs.some(Boolean)?changes:empty('До первой ошибки не набрана минута для сравнения.'))+
        note('Данные этого разбора привязаны к началу серии после факта. Момент реального прогноза мог отличаться. Асимметрия — отношение левой медианы к правой, разброс — MAD к медиане.'));
  }
  function choicesView(){
    const groups=[];
    for(const seq of raw.seqs)for(const v of seq){
      const r=v.r;
      const g=v.p.group;if(!g?.focus||g.pos!==v.p.e.pos)continue;
      groups.push({r,g,v});
    }
    if(!groups.length)return '';
    const labels=x=>x.g.strategy?Protocol.strategies[x.g.strategy]:x.g.why;
    const sources=[...K.split(groups,labels)].sort((a,b)=>b[1].length-a[1].length);
    const line=sources.map(([name,a])=>'<div><span>'+name+'</span><div class="meterLine"><i style="width:'+
      (100*a.length/sources[0][1].length).toFixed(2)+'%"></i></div><b>'+fmt(a.length)+'</b></div>').join('');
    const selected=groups.filter(v=>v.g.decision||v.g.strategy);
    const evidence=selected.length?prompt('Почему была выбрана конкретная группа',table(['К событию','Движение','Подбор','Измерения','Профиль','Признаки','Метод'],
      selected.slice().reverse().slice(0,s.limit).map(x=>{
        const k=x.g.decision;
        return [event(x.r.sessionId,x.v.p.i,x.v.t),label(x.g.focus),labels(x),
          k?.features.length?k.features.map(name=>Protocol.features[name]).join(' · '):'—',
          k?'×'+fmt(k.profile/100,2):'—',k?'×'+fmt(k.timing/100,2):'—',k?.method?'×'+fmt(k.weight,2):'—'];
      }))+more(s.limit,selected.length)+note('Коэффициенты относятся к моменту выбора. В строках для покрытия карты, ручного выбора и парного сравнения общей оценки может не быть.')):'';
    return card(head('Что попало в тренировку',fmt(groups.length)+' из '+fmt(raw.sessions.reduce((sum,r)=>sum+r.trace.groups.length,0))+' групп')+
      '<div class="stChoices">'+line+'</div>'+note('Считаем только начатые вставки. Количество показов само по себе не говорит, помогли ли они.')+evidence);
  }
  function effect(){
    const records=cache.trials??=L.evaluate(archiveRows,raw.sessions).reverse();
    const policy=L.policy(records);
    const counts=raw.sessions.filter(r=>r.trace.study);
    const recent=counts.at(-1)?.trace.study;
    const mode=recent?Purpose.profile(series.ref.config,recent.goal,recent.mix).title:'—';
    const yes=records.filter(v=>v.ok).length;
    const panel=card(head('Что даёт дополнительная практика',action('settings','Настроить','settings'))+
      '<p>До старта «Такт» ищет два движения с похожей точностью, ритмом и числом встреч. Случайно выбирает одно для дополнительного показа. Второе остаётся в обычных заданиях. Сравниваем изменения обоих.</p>'+
      units([['Новых записей',fraction(counts.length,raw.total),'с условиями до начала'],['Сравнений',fmt(records.length),'назначено заранее'],
        ['Выполнено',fmt(yes),'без смены условий'],['Профиль',mode,'в последней новой записи']])+
      (!records.length?empty(!counts.length?'В этих подходах ещё не было заранее назначенных сравнений. Восстановить их задним числом нельзя.':
        !recent.experiments?'В последней записи проверки были отключены. Их можно включить в настройках.':
        'Сопоставимых назначений пока нет. Нужны микс или слова, подстройка, хронология и достаточно обычных встреч в сходных условиях.'):'')+
      note('По умолчанию парная проверка включена. Один или два показа входят в общий лимит подстройки. Короткий подход можно остановить как обычно.'));
    const strategies=Object.entries(policy).map(([method,v])=>
      '<div class="stMethod"><div class="labLine"><h3>'+L.methods[method]+'</h3><b class="mono">'+mark('×'+fmt(v.weight,2),v.weight===1?'':v.weight<1?'warn':'mint')+'</b></div>'+
      '<p>'+(v.enough?v.hold&&v.weight===1?'Есть ухудшение на остальных знаках':v.weight>1?'Дополнительный приоритет':v.weight<1?'Сниженный приоритет':'Результат неоднороден':'Пока обычный приоритет')+'</p>'+
      '<div class="meterLine"><i style="width:'+Math.min(100,v.n/8*100)+'%"></i></div>'+
      note('Сравнений · '+fmt(v.n)+' (нужно 8). Дней · '+fmt(v.days)+' (нужно 3).')+
      '<dl><dt>Улучшение / ухудшение</dt><dd>'+fraction(v.up,v.down)+'</dd><dt>Точность</dt><dd>'+delta(v.acc,' п. п.')+
      '</dd><dt>Выигрыш по времени</dt><dd>'+delta(v.pace,'%')+'</dd><dt>Фон ухудшился</dt><dd>'+fraction(v.spill,v.observed)+'</dd><dt>Один / два показа</dt><dd>'+fraction(v.one.n,v.two.n)+'</dd></dl></div>').join('');
    const summary=card(head('Может ли измениться подбор')+'<div class="stDuo">'+strategies+'</div>'+
      note('Показана оценка по выбранной серии. При запуске учитывается доступная история в тех же условиях. Веса меняются только при включённых проверках.')+
      prompt('Условия изменения весов','<p>Для обоих движений нужно по 5 обычных встреч, включая 4 чистых, через 7 дней или, если их не хватает, на следующий день. Один подход даёт не более одного голоса. Пустые дни не считаются поражением.</p>'+
        '<p>Нужно не меньше 8 сравнений за 3 разных дня и от 70% однонаправленных результатов. Для положительного голоса — выигрыш от 2 п. п. без потери во времени больше 2% или от 5% во времени без потери точности. Для отрицательного — наоборот. Затем смотрим на медианы.</p>'+
        '<p>По другим клавишам нужно 30 позиций и 20 чистых измерений до и после. Если в половине из четырёх и более проверок их точность падает от 2 п. п. или время растёт от 10%, усиливать метод не будем.</p>'+
        '<p>Множитель ограничен диапазоном от 0,88 до 1,12. Частоту одного и двух показов сравниваем отдельно. Проверка на одном человеке подвержена случайности, а обычная практика продолжается. Это рабочий ориентир.</p>'));
    if(!records.length)return panel+choicesView()+summary;
    const index=Math.min(s.record,records.length-1),r=records[index],source=points(r.id);
    const x=source.trace.study.trial;
    const body=records.slice(0,Math.max(s.limit,index+1)).map((v,i)=>[
      btn('stRecord',date(v.started),String(i),'aria-pressed="'+(i===index)+'"'),label(v.train),label(v.control),L.methods[v.method],fraction(v.finished,v.dose),
      v.ok?mark(v.status):mark(v.status,'warn')]);
    const overview=card(head('Протоколы сравнений')+table(['Подход','Дополнительно','Сравнение','Окружение','Показов','Состояние'],body)+more(s.limit,records.length));
    const cell=v=>v.n?'<div class="stCompare">'+accuracy(v)+' · '+times(v.ms)+'<small>'+fmt(v.bad)+' промахов из '+fmt(v.n)+' · чистых '+fmt(v.timed)+'</small></div>':'—';
    const rows=[['До подбора',...r.baseline.map(cell),'—','—']];
    for(const [key,name] of Object.entries(L.windows)){
      const v=r.follow[key];
      rows.push([name,...v.pair.map(cell),v.mixed?mark('Снова в подборе','warn'):delta(v.delta?.accuracy,' п. п.'),delta(v.delta?.pace,'%')]);
    }
    const targets=source.trace.groups.filter(g=>g.strategy==='trial');
    const assigned=x.words.map((word,i)=>{
      const seg=targets[i],e=seg?source.trace.keys.findIndex(k=>k.pos===seg.pos):-1;
      const link=e>=0?event(r.id,e,source.trace.keys[e].t):mark('Не начато','warn');
      return '<div>'+monoText(word)+' · встреч до старта '+fmt(x.seen[i])+' · '+link+'</div>';
    }).join('');
    const detail=card('<div id="stTrial">'+head(label(r.train)+' и '+label(r.control),date(r.started))+'</div>'+
      '<p>'+L.methods[r.method]+' · назначено '+fmt(r.dose)+', начато '+fmt(r.delivered)+', завершено '+fmt(r.finished)+'. '+r.status+'.</p>'+
      (r.ok?note((r.protectDays===7?'План на неделю':'План до следующего дня')+
        ' · в тех же условиях оба движения остаются в обычных заданиях.'+
        (r.extraAt?' Повторный специальный подбор · '+date(r.extraAt)+'. Более поздние встречи не учитываются.':'')):'')+
      '<div class="stAssign">'+assigned+'</div>'+
      table(['Когда',label(r.train)+' · подбиралось',label(r.control)+' · обычно','Δ точности','Δ времени'],rows)+
      note('Зелёный плюс — выигрыш специально выбранного движения с учётом изменения второго. Сравниваем отдельно точность в процентных пунктах и относительное сокращение времени. Прочерк означает, что сравнения нет.')+
      prompt('Остальные клавиши и ограничения',table(['В этом подходе','Позиции','Точность','Медиана'],[['Перед показом',r.side.before],['После',r.side.after]].map(([k,v])=>[k,fmt(v.n),accuracy(v),times(v.ms)]))+
        (r.side.background?table(['Внутри слов и строк','Позиции','Точность','Медиана','Δ точности','Δ времени'],
          [['До',r.side.background,null],...Object.entries(r.side.controls).map(([k,x])=>[L.windows[k],x.sample,x.change])].map(([name,v,change])=>
            [name,fmt(v.n),accuracy(v),times(v.ms),delta(change?.accuracy,' п. п.'),delta(change?.pace,'%')])):'')+
        '<p>Остальные клавиши берём из обычного материала без знаков сравниваемых движений. Это грубая проверка общего изменения темпа. Ранние и поздние отрезки могут отличаться по составу.</p>'+
        '<p>На следующий день и через неделю учитываем доступные подходы в тех же условиях. При дополнительном подборе до проверки, смене подсказок или пропущенных показах такие данные не меняют вес.</p>'));
    return panel+overview+detail+summary+choicesView();
  }
  function report(){
    if(currentPage==='effect')return effect();
    const wrap='<div class="stTop"><div class="stSections" role="group" aria-label="Измерения навыка">'+
      Object.entries(sections).map(([k,title])=>btn('st:tab',title,k,'aria-pressed="'+(k===s.tab)+'"')).join('')+'</div>'+
      btn('stSave',icon('save')+'Отчёт JSON')+'</div>'+conditions();
    const view={map,mistake,touch,fingers:fingersView,tempo:tempoView,words:wordsView,time:costView,watch:watchView};
    const body=!d.items.length&&s.tab!=='watch'?card(empty('Здесь нет таких позиций. Попробуй выбрать обычный поток или всю серию.')):view[s.tab]();
    return '<div class="stBar">'+wrap+'</div>'+body;
  }
  function render(page,ref,helpers){
    currentPage=page;
    ({head,card,table,units,times,time,goEvent,strip,btn,launch,fraction}=helpers);
    if(series!==ref){
      const old=series;
      series=ref;archiveRows=allSessions();cache={};
      if(old?.id!==series.id){const tab=s.tab;s=fresh();s.tab=tab}
      else{s.episode=0;s.record=0;s.limit=12}
      raw=F.data(series.rows,archiveRows,'all');
      s.watch=raw.sessions.some(r=>r.trace.study)?'live':'replay';
      d=S.subset(raw,s.mode);
    }
    if(!raw.traced)return card(head('Нужна хронология')+empty('Подробные данные доступны для завершённых подходов с образцом и включённой записью нажатий. Старые сводки остаются в обзоре.')+
      action('settings','Настроить запись','settings'));
    return report();
  }
  function refresh(target='',focus=''){
    const open=[...$('lab').querySelectorAll('details[open]')].map(v=>v.querySelector('summary')?.textContent);
    $('lab').innerHTML=report();
    for(const el of $('lab').querySelectorAll('details'))if(open.includes(el.querySelector('summary')?.textContent))el.open=true;
    if(focus)$(focus)?.focus({preventScroll:true});
    if(target)$(target)?.scrollIntoView({block:'nearest'});
    const dayStrip=$('lab').querySelector('.stDays');
    if(dayStrip)dayStrip.scrollLeft=dayStrip.scrollWidth;
  }
  function change(key,value){
    if(key==='width')value=Number(value);
    s[key]=value;s.limit=12;
    if(key==='mode'){d=S.subset(raw,value);cache={}}
    if(key==='width'||key==='mode'){s.selected='';s.find=''}
    if(key==='watch')s.episode=0;
    if(key==='query')s.token='';
    if(key==='finger')s.route='';
    if(key==='tab')s.limit=12;
  }
  function save(){
    const body=S.findings(s.tab==='watch'?raw:d,archiveRows,true);
    const url=URL.createObjectURL(new Blob([JSON.stringify(body)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='Такт-навык-'+d.sessions.at(-1).sessionId+'.json';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function step(key,x){
    if(!key?.startsWith('st'))return false;
    let target='';
    if(key==='stSave'){save();return true}
    if(key==='stShift'){s.shift=!s.shift;s.selected='';s.find=''}
    if(key==='stMore')s.limit+=24;
    if(key==='stOpen'){s.tab='map';s.width=x.length;s.find='';s.selected=x;s.limit=12;s.shift=x.length===1&&!!K.place(x,series.ref.config.lang).shift;target='stTarget'}
    if(key==='stItem'){
      s.selected=x;target='stTarget';
      if(!s.find||!x.toLocaleLowerCase('ru').includes(s.find.toLocaleLowerCase('ru').replaceAll('␣',' ')))s.find='';
      if(x.length===1&&K.printed(x))s.shift=!!K.place(x,series.ref.config.lang).shift;
    }
    if(key==='stExample'){s.tab='words';s.query='';s.token=x;s.prefix='';target='stWord'}
    if(key==='stWord'){s.token=x;s.prefix='';target='stWord'}
    if(key==='stRelated'){s.related=x;target='stRelated'}
    if(key==='stRoute'){s.route=x;target='stPath'}
    if(key==='stEpisode')s.episode=Number(x);
    if(key==='stRecord'){s.record=Number(x);target='stTrial'}
    if(key==='stFind'||key==='stClear')change(x,key==='stFind'?$('st-'+x).value:'');
    if(key.startsWith('st:'))change(key.slice(3),x);
    refresh(target,key==='stFind'?'st-'+x:'');
    return true;
  }
  function select(el){
    if(!el.dataset.study||!raw?.traced)return false;
    change(el.dataset.study,el.value);refresh('',el.id);return true;
  }
  document.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.matches?.('.stSearch input')){
      e.preventDefault();step('stFind',e.target.id.slice(3));
    }
  });
  return {render,step,select};
})(Kinetics,Fluency,Watch,Learning,Study);
