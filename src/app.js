let previousConfig=null,newSelection=null,selectedMode='practice';
function showModal(title,body){
  $('modal').classList.remove('wideRoute');
  if(run?.state==='running')pauseSession();
  $('dialogHeading').textContent=title;
  $('dialogBody').innerHTML=body;
  if(!$('modal').open)$('modal').showModal();$('modal').scrollTop=0;
}
function hideModal(){if($('modal').open)$('modal').close();focusTyping()}
function selectPage(name){
  Atlas.stop();
  if(name!=='stats')Insights.stop();
  screenName=name;
  for(const id of ['practice','stats','map','history'])$(id).hidden=name!==id;
  for(const item of document.querySelectorAll('nav button')){
    if(item.dataset.act===name)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');
  }
  document.body.dataset.view=name;window.scrollTo(0,0);
}
function navigate(name){
  if(name==='practice'){
    selectPage(name);
    if(!active())resetPractice();else{renderLines();focusTyping()}
    return;
  }
  if(run.state==='running')pauseSession();
  if(name==='stats'){selectPage('stats');showStatistics()}
  if(name==='history'){selectPage('history');renderHistory()}
  if(name==='map')showMap();
}
function optionRow(action,label,description,chosen=false,extra='',disabled=false){
  return '<button class="option'+(chosen?' chosen':'')+'" '+action+(disabled?' disabled':'')+'><span><b>'+label+'</b><small>'+description+'</small></span>'+extra+(chosen?icon('check'):icon('arrow'))+'</button>';
}
function chooseSet(force=false){
  if(!force&&Course.material(prefs.subset))return routeDialog();
  let body='<div class="optionList">'+optionRow('data-act="route"','Маршрут · от F и J до кода','Три ряда, Shift, цифры, тексты и программы');
  for(const [name,[title,,desc]] of Object.entries(Takt.subsets)){
    const cap=name==='custom'?'':Takt.chars(prefs.lang,name).toUpperCase();
    body+=optionRow('data-set="'+name+'"',title,desc,prefs.subset===name,cap?'<code>'+cap+'</code>':'');
  }
  showModal('Упражнение',body+'</div>');
}
function chooseFormat(){
  if(prefs.subset==='custom')return editGroups();
  const ok=prefs.subset!=='switch'&&Takt.words(prefs.lang,prefs.subset).length>=4;
  const tips={mix:'Чередуй короткие связки, группы и доступные слова',
    pairs:'Все направленные пары по одному разу за круг, в случайном порядке',
    words:ok?'Настоящие слова из доступных букв':'Для этой группы мало слов. Выбери весь домашний ряд.',
    groups:'Перемешанные группы по 3–5 знаков',probe:'Повторяемая последовательность без подстройки. Сравнивай срезы одной длительности по дням.',free:'Дзен без образца. Печатай что хочешь на домашнем ряду. Замеряем интервалы, без оценки точности.',exact:'Задай собственный набор для домашнего ряда'};
  showModal('Вариант тренировки','<div class="optionList">'+Object.entries(Takt.formats).map(([k,v])=>
    optionRow('data-format="'+k+'"',v,tips[k],prefs.style===k,'',k==='words'&&!ok)).join('')+'</div>');
}
function editGroups(lang=prefs.lang,initial=''){
  const sample=lang==='ru'?'ап па ор ро':'fg gf jh hj';
  const text=initial||(lang===prefs.lang&&prefs.groups.length?prefs.groups.join(' '):sample);
  showModal('Свои сочетания','<p>Впиши через пробел пары или короткие слова из клавиш <b class="mono">'+Takt.layouts[lang]+'</b>. Они будут повторяться вразнобой.</p>'+
    '<textarea id="customInput" rows="3" maxlength="720" spellcheck="false" aria-label="Сочетания" data-lang="'+lang+'">'+htmlText(text)+'</textarea>'+
    '<p id="customError">До 60 групп по 1–14 символов.</p><div class="actions"><button class="btn primary" data-act="customApply">К тренировке '+icon('arrow')+'</button></div>');
  $('customInput').focus();$('customInput').select();
}
function applyCustom(){
  const lang=$('customInput').dataset.lang,groups=Takt.parseGroups($('customInput').value,lang);
  if(!groups.length){$('customError').textContent='Проверь раскладку, длину групп и клавиши домашнего ряда.';$('customError').className='error';return}
  hideModal();startDrill(groups,lang);
}
function startDrill(groups,lang){
  if(active())return showModal('Тренировка на паузе','<p>Сначала заверши текущий подход, чтобы сохранить его результаты.</p><button class="btn primary" data-act="practice">Вернуться к набору</button>');
  selectPage('practice');newSet(Takt.recipe(lang,'custom','exact',groups),0);
}
function blendIntoMix(ref,target=''){
  if(active())return showModal('Тренировка на паузе','<p>Вернись к подходу и заверши его, прежде чем менять упражнение.</p><button class="btn primary" data-act="practice">К набору</button>');
  prefs.adaptive=true;
  const c=ref.config,subset=c.subset==='custom'?'home':c.subset;
  const next=Takt.recipe(c.lang,subset,'mix');
  selectPage('practice');
  newSet(next,ref.limitSec,Adapt.feasible(next,target)?target:'');
  if(target)toast(Adapt.feasible(next,target)?[...target].map(viewKey).join(' → ')+' появится внутри обычного набора':'Для этой связки нет подходящего фрагмента. Открыт обычный микс.');
}
function goalsDialog(){
  const comment=active()?' Изменения со следующего подхода.':'';
  const sliders=Purpose.domains.map((name,i)=>'<label><span>'+Purpose.names[name]+'</span>'+
    '<input type="range" aria-label="'+Purpose.names[name]+'" data-mix="'+i+'" min="0" max="10" step="1" value="'+prefs.mixWeights[i]+'">'+
    '<output>'+prefs.mixWeights[i]+'</output></label>').join('');
  return '<div class="pref"><span><b>Для чего тренируемся</b><small>Учитывать частоту сочетаний во встроенных примерах. На этапе доступны те же клавиши.'+comment+'</small></span>'+
    selectMenu('goal',Purpose.names,prefs.goal,'Для чего тренируемся')+'</div>'+
    '<div id="goalTuning"'+(prefs.goal==='custom'?'':' hidden')+'>'+sliders+
    '<small id="goalHint" aria-live="polite">От 0 до 10. Чем больше число, тем важнее направление. Нужен хотя бы один ненулевой вес.</small></div>';
}
function settings(){
  const row=(key,title,tip)=>'<label class="pref"><span><b>'+title+'</b><small>'+tip+'</small></span><input type="checkbox" data-setting="'+key+'"'+(prefs[key]?' checked':'')+'></label>';
  showModal('Настройки',row('hints','Подсказки','Показывать клавиши и нужный палец')+
    row('focus','Концентрация','Скрывать счётчики и фон во время набора')+
    row('sound','Звук клавиш','Тихий щелчок и отдельный сигнал промаха')+
    row('trace','Хронология нажатий','Только в упражнении. В JSON можно восстановить набранный текст, включая ошибки и свободный набор.'+(active()?' Изменится со следующего подхода.':''))+
    '<div class="pref"><span><b>Память для подстройки</b><small>Выбирает историю для подбора упражнений. Новый подход всегда начинается с отметки «Новая».</small></span>'+
    selectMenu('memoryFor',{latest:'Последняя серия',...topics},prefs.memoryFor,'Память по постановке')+'</div>'+
    goalsDialog()+row('experiments','Проверять пользу подстройки','В миксе и словах со включённой хронологией сравнивать два похожих движения. Учитывать результаты в будущих занятиях. Всё хранится в твоих подходах.'+(active()?' Со следующего подхода.':''))+
    '<div class="pref"><b>Размер текста</b><select id="zoom" aria-label="Размер текста">'+[['small','Меньше'],['regular','Обычный'],['large','Крупнее']].map(([k,v])=>'<option value="'+k+'"'+(prefs.size===k?' selected':'')+'>'+v+'</option>').join('')+'</select></div>'+
    '<div class="actions"><button class="btn ghost" data-act="storage">'+icon('folder')+'Сохранение данных</button><button class="btn primary" data-act="close">Готово</button></div>');
}
function storageDialog(){
  const pick=typeof window.showDirectoryPicker==='function';
  if(localServer){
    showModal('Автосохранение','<div class="notice"><b>Папка «Такт» рядом с программой</b><p>Каждый завершённый подход записывается в отдельный JSON. Когда ты меняешь отметки о технике, обновляется тот же файл. В следующий раз история загрузится из этой папки.</p></div>'+
      '<p>Хронология хранит все попытки внутри упражнения. При выгрузке файла можно восстановить набранные символы. В настройках доступен режим только со сводкой.</p><p>Страница работает на этом компьютере. Пока тренируешься, оставь окно запуска открытым. Если запись не удалась, скачай JSON вручную.</p>'+
      '<div class="actions"><button class="btn ghost" data-act="import">'+icon('upload')+'Импорт JSON</button><button class="btn primary" data-act="exportAll"'+(!archive.size?' disabled':'')+'>'+icon('save')+'Вся история</button></div>');
    return;
  }
  showModal('Сохранение данных',
    '<p>'+(memOnly?'История браузера недоступна. Сохрани файл до закрытия вкладки.':'Тренировки остаются в этом браузере. Для переноса на другой компьютер выгрузи историю в JSON.')+'</p>'+
    (pick?'<div class="notice"><b>'+(folder?'Выбрана папка «'+htmlText(folder.name)+'»':'Автосохранение в папку')+'</b><p>Выбери папку для результатов. После каждого подхода появится отдельный JSON. Браузер может снова запросить доступ.</p>'+
      '<div class="actions"><button class="btn primary" data-act="folder">'+icon('folder')+(folder?'Изменить папку':'Выбрать папку')+'</button>'+(folder?'<button class="btn ghost" data-act="noFolder">Отключить</button>':'')+'</div></div>':
      '<div class="notice"><b>Сохранить через загрузки</b><p>Этот браузер не даёт странице выбрать папку. После завершения нажми «Скачать JSON» и перенеси файл из загрузок в папку с результатами.</p></div>')+
    '<p>При включённой хронологии из файла можно восстановить упражнение и все попытки. Данные остаются на компьютере. Перед очисткой данных браузера сохрани историю.</p>'+
    '<div class="actions"><button class="btn ghost" data-act="import">'+icon('upload')+'Импорт JSON</button><button class="btn primary" data-act="exportAll"'+(!archive.size?' disabled':'')+'>'+icon('save')+'Вся история</button></div>');
}
function help(){
  showModal('Как тренироваться','<p>Поставь указательные пальцы на насечки F и J. Печатай по подсвеченной строке. Таймер запустится с первого символа. Для пробела под курсором появляется короткая черта.</p>'+
    '<p>После промаха просто нажми нужную клавишу. Исправленные символы отмечены янтарным. Удержание клавиши не создаёт повторных попыток.</p>'+
    '<p><b>Дзен</b> продолжается, пока ты сам не закончишь. В остальных режимах тоже можно остановиться раньше. <kbd>Esc</kbd> ставит тренировку на паузу и возвращает к набору. <kbd>Ctrl</kbd> + <kbd>Enter</kbd> завершает её.</p>'+
    '<p><b>Карта → За всё время</b> покажет накопление по дням и подходам. «Повторы» подсветят, где не хватает замеров. В «Статистике» сравни дни и одинаковые переходы в словах и группах.</p>'+
    '<p><b>Статистика → Навык</b> показывает, где меняется ритм, что происходит до промаха и как движение получается в новых словах. В «Эффекте» можно проверить результат парного сравнения. Выбрать профиль текстов и отключить такие сравнения можно в настройках.</p>'+
    '<p><b>Статистика → Зеркала</b> сравнивает замены после разных клавиш. Например, после S нужна K, но нажалась L. Если помнишь, что произошло, выбери отметку рядом со временем промаха. Это можно сделать после завершения.</p>'+
    '<p>Если сменишь вкладку, включится пауза. Для проверки без подсказок скрой клавиши до первого нажатия. Новые подходы сразу сохраняются с новой постановкой, без подмен пальцев и взгляда вниз. Если что-то было иначе, поменяй только нужное поле. «Всё верно» подтверждает отметки по желанию.</p>'+
    '<p>На кнопке «Маршрут» можно перейти к любому этапу или повторить одинаковый срез без подстройки. ↵ означает Enter. Для отступов используй пробел.</p><p><b>Подстройка</b> использует повторяющиеся промахи и задержки из истории и текущего подхода. До одной группы из четырёх подбирается специально. В этот лимит входят трудные места, редкие переходы и проверка одной пары в другом окружении. Остальные идут обычным порядком. В срезах, парах, своих сериях и свободном наборе подстройка отключена.</p>'+
    '<div class="actions"><button class="btn ghost" data-act="metrics">Как считаются замеры</button><button class="btn primary" data-act="close">Понятно</button></div>');
}
function flagPref(key,value){
  prefs[key]=value;savePrefs();appearance();
  if(['trace','memoryFor','goal','mixWeights','experiments'].includes(key)&&screenName==='practice'&&run?.state==='ready')resetPractice();
  if(key==='hints'&&run&&run.state!=='finished'){
    if(active())run.action(value?'hintOn':'hintOff','ui',performance.now());
    if(!active()&&screenName==='practice')resetPractice();else if(value)run.data.hintsUsed=true;
  }
  if(key==='sound'&&value)sound(true);
  if(key==='size')renderLines();
}
function showRecovery(){
  const draft=local.get('draft');
  if(valid(draft)&&draft.stop==='recovered'&&draft.wallMs>=(drafts.get(draft.sessionId)?.wallMs||0))drafts.set(draft.sessionId,draft);
  const rest=[...drafts.values()].filter(r=>!archive.has(r.sessionId)).sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
  $('recovery').hidden=!rest.length;
  $('recovery').innerHTML=rest.map(d=>'<span>Незавершённый подход · '+dateText(d.startedAt)+' · '+fmt(d.stats.presses)+' наж.</span><button data-recover="'+d.sessionId+'">Сохранить результат</button>').join('');
}
async function recover(id){
  const draft=drafts.get(id);
  if(!valid(draft)||active())return;
  const localOK=await saveLocal(draft),onDisk=await autoFile(draft);
  if((localServer?onDisk:localOK)&&local.get('draft')?.sessionId===id)local.drop('draft');
  drafts.delete(id);showRecovery();Statistics.prefer(draft);openReport(draft);
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  const d=b.dataset,a=d.act;
  if(d.recover){recover(d.recover);return}
  if(d.stage&&!active()){openStage(d.stage,d.probe==='yes');return}
  if(d.time!==undefined&&!active()){prefs.limit=Number(d.time);savePrefs();resetPractice();return}
  if(d.set&&!active()){
    if(d.set==='custom')editGroups();
    else{hideModal();newSet({...prefs,subset:d.set,groups:[]})}
    return;
  }
  if(d.format&&!active()){
    if(d.format==='free'){hideModal();newSet(Takt.recipe(prefs.lang,'home','free'),0);return}
    if(d.format==='exact')editGroups();else{hideModal();newSet({...prefs,style:d.format})}
    return;
  }
  switch(a){
    case 'practice':case 'stats':case 'map':case 'history':hideModal();navigate(a);return;
    case 'adapt':
      if(!active()){
        prefs.adaptive=!prefs.adaptive;savePrefs();resetPractice();
        toast(prefs.adaptive?'Трудные движения будут чаще встречаться в потоке':'Обычный набор без подстройки');
      }
      return;
    case 'pause':run.state==='paused'?resumeSession():pauseSession();return;
    case 'resume':resumeSession();return;
    case 'finish':finishSession();return;
    case 'route':routeDialog();return;
    case 'homeOptions':chooseSet(true);return;
    case 'recall':recallDialog();return;
    case 'sets':chooseSet();return;
    case 'formats':chooseFormat();return;
    case 'language':
      if(Course.isCode(prefs.subset)){toast('Команды и код набираются в раскладке EN. Русский текст доступен в маршруте.');return}
      if(!active())newSet({...prefs,lang:prefs.lang==='en'?'ru':'en',groups:[]});
      return;
    case 'hints':case 'sound':flagPref(a,!prefs[a]);focusTyping();return;
    case 'settings':settings();return;
    case 'help':help();return;
    case 'close':hideModal();return;
    case 'customApply':applyCustom();return;
    case 'storage':storageDialog();return;
    case 'folder':if(await chooseFolder()){storageDialog();toast('Новые подходы будут сохраняться в выбранную папку.')}return;
    case 'noFolder':folder=null;if(db)await idb('preferences','delete','folder').catch(()=>{});syncSaveLabel();storageDialog();return;
    case 'exportAll':download({format:'takt-pack-v1',exportedAt:new Date().toISOString(),sessions:allSessions()},'Такт-история-'+new Date().toISOString().slice(0,10)+'.json');return;
    case 'import':$('files').click();return;
    default:if(!statisticsAction(b))reportAction(b);
  }
});
document.addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset?.mix!=null)el.nextElementSibling.textContent=el.value;
});
document.addEventListener('change',async e=>{
  const el=e.target;
  if(el.dataset.setting)flagPref(el.dataset.setting,el.checked);
  if(el.id==='memoryFor')flagPref('memoryFor',el.value);
  if(el.id==='goal'){
    flagPref('goal',el.value);$('goalTuning').hidden=prefs.goal!=='custom';
  }
  if(el.dataset.mix!=null){
    const i=Number(el.dataset.mix),weights=prefs.mixWeights.slice();
    weights[i]=Number(el.value);
    if(Purpose.valid(weights)){
      flagPref('mixWeights',weights);
      $('goalHint').textContent='От 0 до 10. Чем больше число, тем важнее направление.';
    }else{
      el.value=prefs.mixWeights[i];$('goalHint').textContent='Оставь хотя бы одно направление с весом больше нуля.';
    }
    el.nextElementSibling.textContent=el.value;
  }
  if(el.id==='zoom')flagPref('size',el.value);
  if(el.id==='files'&&el.files?.length){
    await importData(el.files);el.value='';hideModal();navigate('history');return;
  }
  if(screenName==='stats')statisticsChange(el);
  else if(screenName!=='practice')reportChange(el);
});
$('modal').addEventListener('close',()=>{focusTyping()});
$('modal').addEventListener('click',e=>{
  if(e.target===$('modal')){
    const r=e.target.getBoundingClientRect();
    if(e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom)hideModal();
  }
});
let repaint;
window.addEventListener('resize',()=>{
  clearTimeout(repaint);
  repaint=setTimeout(()=>{
    paintScene($('scene'));
    if(screenName==='practice'&&$('lines').clientWidth!==lastWidth)renderLines();
  },110);
});
paintScene($('scene'));resetPractice();openData().then(()=>{
  showRecovery();
  if(run.state==='ready')resetPractice();
  if(screenName==='stats')showStatistics();
  if(screenName==='history')renderHistory();
  if(screenName==='map'&&!selectedId)showMap();
});
document.fonts?.ready.then(()=>{if(screenName==='practice')renderLines()});
