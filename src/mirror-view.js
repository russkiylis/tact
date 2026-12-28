/* На экране различаем наблюдаемую замену, сравнение с фоном и самоотчёт. */
const MirrorView=(()=>{
  const X=Mirror;
  let scope='plain',kind='pair',choice='',limit=10,context=null,cache=null;
  const number=(hits,n)=>n?fmt(hits)+' из '+fmt(n):'нет примеров';
  const delta=v=>v.delta===null?'—':(v.delta>0?'+':'')+fmt(v.delta*100,1)+' п. п.';
  const pairName=v=>(v.label.length===1?'':pretty(v.label)+' · ')+safeKey(v.mirror)+' вместо '+safeKey(v.target);
  const totals=(rows)=>X.report(X.collect(rows,'all'));
  function noteMenu(r,p){
    return selectMenu('mirrorNote:'+r.sessionId+':'+p.e.pos,{'':'Не отмечено',...X.notes},
      r.mirrorNotes?.[p.e.pos]||'','Что произошло на позиции '+(p.e.pos+1));
  }
  function annotate(el){
    const [,id,index]=el.id.split(':'),row=archive.get(id),note=el.value;
    if(!row||note&&!Object.hasOwn(X.notes,note))return;
    const flags={...row.mirrorNotes};
    if(!note)delete flags[index];else flags[index]=note;
    if(!X.validNotes({...row,mirrorNotes:flags}))return;
    if(Object.keys(flags).length)row.mirrorNotes=flags;else delete row.mirrorNotes;
    row.updatedAt=new Date().toISOString();
    cache=null;
    const localOK=saveLocal(row),disk=localServer||folder?autoFile(row):null;
    Promise.all([localOK,disk]).then(([saved,written])=>{
      updateDiskStatus(row);
      toast(written?'Отметка сохранена в JSON':saved?'Отметка в браузере · для переноса скачай JSON':'Скачай JSON, чтобы сохранить отметку');
    });
  }
  function diagram(lang,v){
    const own=v.label?.length===1,a=X.locate(lang,v.source),b=X.locate(lang,v.target);
    const draw=row=>{
      const values=Course.rows[lang][row].slice(row===0?1:0,row===0?11:10);
      return '<div class="mirrorKeys">'+[...values].map(k=>{
        const cls=!own&&k===v.source?'from':k===v.mirror?'mirror':k===b.key?'want':'';
        return '<span class="'+cls+'">'+safeKey(k)+'</span>';
      }).join('')+'</div>';
    };
    return '<div class="mirrorBoard"><div aria-hidden="true">'+[...new Set([a.row,b.row])].sort().map(draw).join('')+'</div>'+
      '<div class="mirrorLegend">'+(own?'':'<span class="from">После '+mono(safeKey(v.source))+'</span>')+'<span class="mint">Цель '+mono(safeKey(v.target))+
      '</span><span class="coral">Зеркало '+mono(safeKey(v.mirror))+'</span></div></div>';
  }
  function status(v){
    const L=X.limits;
    if(!v.ready){
      const missing=[];
      if(v.first<L.first)missing.push(fmt(L.first-v.first)+' на '+(v.label.length===1?'эту клавишу':'этот переход'));
      if(v.control<L.control)missing.push(fmt(L.control-v.control)+' для сравнения');
      return 'Мало данных. Осталось собрать ещё '+missing.join(' и ')+'.';
    }
    if(scope!=='plain')return 'Здесь видна доля совпадений. Дополнительный вес рассчитывается только по обычным группам.';
    if(v.signal)return v.label.length===1?'На этой цели ты чаще нажимаешь её зеркало, чем на других клавишах той же руки.':'Эта замена встречается чаще именно после '+mono(safeKey(v.label[0]))+'. Проверь, повторяется ли разница в другие дни.';
    if(v.tail>=L.clean&&v.hits)return 'В последних '+fmt(L.clean)+' случаях не было новых совпадений, влияющих на подстройку.';
    if(v.hits>=L.hits&&v.support<L.hits)return 'После твоих отметок для дополнительного приоритета мало совпадений.';
    if(v.support<L.hits)return 'Отдельные совпадения пока не дают дополнительного приоритета.';
    return 'После учёта отметок разница с фоном пока меньше '+fmt(L.delta*100)+' п. п.';
  }
  function bar(title,hits,n,cls=''){
    const percent=ratioPct(hits,n);
    return '<div class="mirrorBar '+cls+'"><div><span>'+title+'</span><b>'+showPct(percent)+'</b></div>'+
      '<div class="mirrorTrack"><i style="width:'+(percent||0)+'%"></i></div><small>'+number(hits,n)+'</small></div>';
  }
  function evidence(ref){
    if(cache&&cache.ref===ref&&cache.scope===scope)return cache;
    const result=X.measure(ref.rows,scope);
    const groups=new Map();
    for(const r of ref.rows){
      if(!r.trace)continue;
      const day=Metrics.dayKey(r.startedAt);
      if(!groups.has(day))groups.set(day,[]);
      groups.get(day).push(r);
    }
    const days=groups.size>1?[...groups].sort(([a],[b])=>b.localeCompare(a)).map(([d,part])=>[d,X.report(X.collect(part,scope))]):[];
    return cache={ref,scope,result,days};
  }
  function render(ref,ui){
    const changed=!context||context.ref.id!==ref.id||context.ref.rows.length!==ref.rows.length||context.ref.ref.sessionId!==ref.ref.sessionId;
    if(changed){scope='plain';kind='pair';choice='';limit=10}
    context={ref,ui};
    const {head,card,strip,btn,launch,table,times,time,goEvent}=ui;
    const c=ref.ref.config,lang=c.lang,L=X.limits;
    if(c.style==='free')return card(head('Свободный набор')+'<p>Без образца ошибки не оцениваются.</p>');
    const {result:all,days}=evidence(ref);
    const covered=all.covered;
    if(changed&&(!all.first||!all.hits&&all.direct.hits))kind='key';
    const own=kind==='key',result=own?all.direct:all;
    const ordered=cache.ordered=[...result.pairs.values()].sort((a,b)=>+b.signal-+a.signal||b.hits-a.hits||b.first-a.first||a.label.localeCompare(b.label));
    const split=all.scopeHits;
    const button=Adapt.activeIn(c)&&covered?strip('mirrorScope',{
      plain:'Обычные · '+fmt(split.plain),extra:'Подобранные · '+fmt(split.extra),all:'Все · '+fmt(split.plain+split.extra)
    },scope):'';
    const title=head('Зеркальные ошибки',button);
    const note='<p class="labNote">Подходы с хронологией · '+fmt(covered)+' из '+fmt(ref.rows.length)+'. '+
      (covered<ref.rows.length?'Сводки без порядка нажатий исключены. ':'')+'По нажатиям нельзя определить палец.</p>';
    const info='<details class="mirrorRules"><summary>Что считается зеркалом и как меняется тренировка</summary>'+
      '<p>Сравниваем симметричные клавиши одного ряда на разных руках. В режиме «После нажатия» предыдущий знак должен получиться сразу. Для следующего нужен другой палец на противоположной руке. Совпадение — первая попытка попала на отражённую клавишу предыдущего знака. Правильные зеркальные пары не считаются промахами.</p>'+
      '<p>Фон — та же замена на той же цели после других клавиш исходной руки. Пробелы, границы групп, переходы после исправлений, пауз и остановок дольше 3 с исключены. Важна первая попытка. Повторное нажатие на той же позиции не увеличивает счёт.</p>'+
      '<p>В режиме «Зеркало цели» сравниваем первую попытку с зеркалом самой нужной клавиши, даже в начале слова. Фон показывает, как часто та же ошибочная клавиша нажимается на других целях этой руки в том же ряду. Одно нажатие может дать только один вид совпадения.</p>'+
      '<p>Для бонуса нужны обычные группы, минимум '+L.first+' первых попыток, '+L.control+' для сравнения, '+L.hits+' совпадения и превышение фона на '+fmt(100*L.delta)+' п. п. После '+L.clean+' наблюдений без новых совпадений бонус снимается. Эти пороги помогают выбирать слова и не доказывают причину.</p>'+
      '<p>Память учитывает последние '+L.days+' дней в тех же условиях и свежий набор. Вся подстройка вместе занимает до одной группы из четырёх. Метки сдвига кисти и другой причины исключают событие из зеркального бонуса. Сырые нажатия и обычная статистика сохраняются.</p></details>';
    if(!covered){
      const example=lang==='ru'?{source:'ы',target:'л',mirror:'д'}:{source:'s',target:'k',mirror:'l'};
      return card(title+'<div class="mirrorGrid"><div><h3>Пример · '+pretty(example.source+example.target)+'</h3>'+diagram(lang,example)+'</div>'+
        '<div><h3>Нужен порядок нажатий</h3><p>В этой серии есть только сводки. Чтобы проверить, чаще ли вместо '+mono(safeKey(example.target))+
        ' нажимается '+mono(safeKey(example.mirror))+' именно после '+mono(safeKey(example.source))+', сохрани подход с хронологией.</p>'+
        (prefs.trace?'<p class="mint">Запись для следующего подхода включена.</p>':action('settings','Настроить запись','settings'))+'</div></div>'+note+info,'mirrorCard');
    }
    const chooser='<div class="mirrorTypes">'+strip('mirrorKind',{
      pair:'После нажатия · '+fmt(all.hits),key:'Зеркало цели · '+fmt(all.direct.hits)
    },kind)+'</div>';
    const intro=chooser+'<div class="mirrorSummary"><span>'+(own?'Зеркало нужной клавиши':'Зеркало предыдущей клавиши при смене рук')+'</span> <b>'+number(result.hits,result.first)+'</b></div>';
    if(!ordered.length)return card(title+chooser+'<div class="labBlank">'+(scope==='extra'?'В подобранных группах пока нет подходящих нажатий.':own?'В этой выборке нет подходящих клавиш.':'В этой выборке нет подходящих переходов с одной руки на другую.')+'</div>'+note+info,'mirrorCard');
    const suggested=lang==='ru'?(own?'л':'ыл'):(own?'k':'sk');
    const focus=result.pairs.get(choice)||ordered.find(v=>v.hits)||result.pairs.get(suggested)||ordered[0];
    choice=focus.label;
    const options=ordered.map(v=>pairName(v)+' ('+number(v.hits,v.first)+')');
    const field=selectMenu('mirrorPair',options,String(ordered.indexOf(focus)),own?'Клавиша и её зеркало':'Переход и зеркальная замена');
    const src=safeKey(focus.label[0]),dst=safeKey(focus.target),mirror=safeKey(focus.mirror);
    const header='<div class="mirrorChoose"><label for="mirrorPair">'+(own?'Цель':'Переход')+'</label>'+field+'</div>';
    const left='<div>'+header+diagram(lang,focus)+
      '<p class="labNote">'+(own?'Нужна '+mono(dst)+', нажата симметричная '+mono(mirror)+' на другой половине клавиатуры.':
        'После '+mono(src)+' нужна '+mono(dst)+'. Проверяем, как часто вместо неё нажимается '+mono(mirror)+' — зеркало клавиши '+mono(src)+'.')+'</p></div>';
    const signal=focus.ready?delta(focus):'Собираем данные';
    const right='<div><div class="labLine"><h3>'+mono(mirror)+' вместо '+mono(dst)+'</h3><span class="labTag'+(focus.signal?' warn':'')+'">'+signal+'</span></div>'+
      bar(own?'Когда нужна '+mono(dst):'После '+mono(src),focus.hits,focus.first)+
      bar(own?mono(mirror)+' на других целях той же руки и ряда':'После других клавиш той же руки',focus.controlHits,focus.control,'control')+
      '<p>'+status(focus)+'</p></div>';
    const ordinary=scope==='plain'&&Adapt.eligible(c)&&ref.ref.stop!=='recovered';
    const use=!Adapt.eligible(c)||ref.ref.stop==='recovered'?'Этот режим не участвует в подстройке.':
      !ordinary?'Для подстройки отдельно проверяются обычные группы.':
      focus.signal?'В этой выборке достигнут порог для подбора. При тренировке «Такт» ещё проверит историю и свежие нажатия.':
      'Обычные ошибки и задержки учитываются отдельно от зеркальных совпадений.';
    const picked=ref.rows.reduce((sum,r)=>sum+(r.trace?.groups.filter(g=>g.why==='зеркало'&&g.focus===focus.label).length||0),0);
    const counted=focus.hits!==focus.support?' Из '+fmt(focus.hits)+' совпадений после твоих отметок осталось '+fmt(focus.support)+'.':'';
    const extra=counted+(Adapt.activeIn(c)?' Подобрано групп из-за этой замены · '+fmt(picked)+'.':'');
    const summary=card(title+intro+'<div class="mirrorGrid">'+left+right+'</div><div class="mirrorReason"><p>'+use+extra+'</p>'+
      (Adapt.eligible(c)?launch(focus.label):'')+'</div>'+note+info,'mirrorCard');
    const entries=focus.events.slice().reverse();
    const events=entries.slice(0,limit).map(({r,p})=>{
      const at=p.e.pos,word=p.group?.text;
      const index=word?at-p.group.pos:0;
      const frag=word?htmlText(word.slice(Math.max(0,index-5),index))+'<mark>'+htmlText(word[index]||p.e.want)+'</mark>'+htmlText(word.slice(index+1,index+5)):mono(pretty(focus.label));
      return '<div class="mirrorEvent"><div>'+goEvent(r,p.i,time(p.e.t)+' '+icon('arrow'))+'<small>'+dateText(r.startedAt)+'</small></div>'+
        '<div><code>'+frag+'</code><small>'+(p.focus?'Подбор · '+htmlText(p.group.why):'Обычная группа')+'</small></div>'+
        '<div><b class="mono coral">'+safeKey(p.e.key)+'</b> · '+times(p.e.dt)+'<small>До исправления · '+times(p.fix)+'</small></div>'+
        noteMenu(r,p)+'</div>';
    }).join('');
    const examples=entries.length?card(head('Моменты совпадений','<span class="labTag">'+fmt(entries.length)+'</span>')+
      '<p>Нажми на время, чтобы увидеть нажатия. Если помнишь движение, отметь его. Число совпадений останется прежним.</p>'+
      (['sk','ыл'].includes(focus.label)?'<p class="labNote">Вспомни, какой палец нажал '+mono(mirror)+' и оставался ли правый указательный на насечке '+mono(safeKey(lang==='ru'?'о':'j'))+'. Если не уверен, оставь без отметки.</p>':'')+
      '<p class="labNote">Парный палец · '+fmt(focus.confirmed)+'　 Сдвиг кисти · '+fmt(focus.drift)+'　 Другая причина · '+fmt(focus.other)+'　 Без отметки · '+fmt(focus.support-focus.confirmed)+'</p>'+
      events+(limit<entries.length?btn('mirrorMore','Показать ещё'):'')+
      (ref.rows.length===1?'<button class="link" data-save="'+ref.ref.sessionId+'">Скачать JSON '+icon('save')+'</button>':'')+
      '<p class="labNote">При сохранении только в браузере выгрузи обновлённый JSON для переноса отметок.</p>','mirrorCard'):'';
    const daily=days.map(([date,d])=>{
      const v=(own?d.direct:d).pairs.get(choice);
      if(!v)return '';
      return [date,number(v.hits,v.first),showPct(v.rate*100),number(v.controlHits,v.control),delta(v),v.ready?'Достаточно для сравнения':'Мало данных'];
    }).filter(Boolean);
    // Сравнение рук не зависит от предыдущего символа и само не даёт бонуса.
    const goal=X.locate(lang,focus.target),wrong=X.locate(lang,focus.mirror);
    const sideLine=(target,actual)=>{
      const bin=all.sides.get(target),n=bin?.n||0,hits=bin?.actual.get(actual)||0;
      return [X.locate(lang,target).col<5?'Левая':'Правая',mono(safeKey(target)),mono(safeKey(actual)),
        number(hits,n),showPct(ratioPct(hits,n))];
    };
    const reflected=wrong.key+goal.mirror,reverse=goal.key+X.locate(lang,focus.source).key;
    const related=own?'':[reflected,reverse].filter((k,i,a)=>k!==focus.label&&a.indexOf(k)===i&&all.pairs.has(k))
      .map(k=>btn('mirrorRelated','Открыть '+mono(pretty(k))+' '+icon('arrow'),k)).join('');
    const hands=card(head('Сравнение рук')+
      '<p>Та же замена на другой руке. Считаем первые попытки на этих клавишах после любых знаков и в начале слов. Регистр объединён.</p>'+
      table(['Рука по схеме','Нужна','Нажата','Замен','Доля'],[sideLine(goal.key,wrong.key),sideLine(goal.mirror,wrong.mirror)])+
      (related?'<div class="labTools">'+related+'</div>':'')+
      '<p class="labNote">Эти числа уже включают часть нажатий из сравнения выше. Их не складываем и не переносим ошибку с одной руки на другую.</p>');
    return summary+hands+examples+(daily.length?card(head('По дням · '+mono(pretty(choice)))+
      table(['Дата, МСК','Совпало','Доля','Фон','Разница','Наблюдения'],daily)):'');
  }
  function redraw(id){
    $('lab').innerHTML=render(context.ref,context.ui);
    if(id)$(id)?.focus({preventScroll:true});
  }
  function step(key,value){
    if(key==='mirrorKind'){kind=value;choice='';limit=10;redraw();return true}
    if(key==='mirrorRelated'){kind='pair';choice=value;limit=10;redraw('mirrorPair');return true}
    if(key==='mirrorScope'){scope=value;limit=10;redraw();return true}
    if(key==='mirrorMore'){limit+=20;redraw();return true}
    return false;
  }
  function select(el){
    if(el.id==='mirrorPair'){
      choice=cache.ordered[Number(el.value)].label;limit=10;redraw(el.id);
    }else if(el.id.startsWith('mirrorNote:')){
      annotate(el);redraw(el.id);
    }else return false;
    return true;
  }
  function timeline(r,list,p,index){
    const event=p.i===index&&X.match(list,p.e.pos,r.config.lang);
    if(!event)return '';
    return '<div class="mirrorEvent single"><b class="warn">'+(event.label.length===1?'Зеркало цели':'Зеркало предыдущей клавиши')+'</b><span>'+mono(pretty(event.label))+
      ' · нажато '+mono(safeKey(p.e.key))+'</span>'+noteMenu(r,p)+'</div>';
  }
  return {render,step,select,totals,timeline,annotate};
})();
