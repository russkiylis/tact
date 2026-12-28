/* Тренировочный материал Такта. Все фразы и фрагменты кода составлены для этого проекта.
   Подсказки рассчитаны на QWERTY US и стандартную ЙЦУКЕН, с десятипальцевой постановкой. */
const Course=(()=>{
  const rows={
    en:['\x601234567890-=','qwertyuiop[]\\',"asdfghjkl;'","zxcvbnm,./"],
    ru:['ё1234567890-=','йцукенгшщзхъ\\','фывапролджэ','ячсмитьбю.']
  };
  const raised={
    en:['~!@#$%^&*()_+','QWERTYUIOP{}|','ASDFGHJKL:"','ZXCVBNM<>?'],
    ru:['Ё!"№;%:?*()_+','ЙЦУКЕНГШЩЗХЪ/','ФЫВАПРОЛДЖЭ','ЯЧСМИТЬБЮ,']
  };
  const stages={
    home:['Домашний ряд','Вернись к насечкам и держи свой палец над каждой клавишей.'],
    top1:['Вверх · R U','Указательные тянутся вверх и возвращаются.','ru'],
    top2:['Вверх · E I','Подключи средние пальцы.','ei'],
    top3:['Вверх · W O','Добавь безымянные без поворота кисти.','wo'],
    top4:['Вверх · Q Y','Левый мизинец и правый указательный.','qy'],
    top5:['Вверх · P T','Собери оба ряда в одной строке.','pt'],
    low1:['Вниз · V M','Освой движение указательных вниз.','vm'],
    low2:['Вниз · C ,','Средние пальцы и первая запятая.','c,'],
    low3:['Вниз · X .','Безымянные пальцы и точка.','x.'],
    low4:['Вниз · Z /','Оба мизинца на нижнем ряду.','z/'],
    low5:['Вниз · B N','Замкни три ряда движениями к центру.','bn'],
    words3:['Три ряда','Собирай короткие слова в связные фразы.'],
    patterns:['Сложные слова','Удвоения, смена рук, похожие слоги и длинные окончания.'],
    shift:['Заглавные','Зажимай Shift другой рукой. Следи за отпусканием.'],
    numbers:['Числа','Сначала цифры попарно, затем время, версии и единицы.'],
    signs:['Пунктуация','Кавычки, скобки, дроби, знаки операций и многоточие.'],
    prose:['Связный текст','Длинные предложения с пунктуацией и сменой ритма.'],
    dense:['Плотный текст','Длинные термины, числа, сокращения и вложенные уточнения.'],
    terminal:['Терминал','Пути, флаги, кавычки и конвейеры. Строки никуда не отправляются.'],
    sql:['SQL','Имена таблиц, операторы, отступы, функции и условия.'],
    cpp:['C++14','Ссылки, пространства имён, параметры шаблонов и лямбды.'],
    qml:['Qt и QML','Свойства, обработчики, привязки и вложенные объекты.'],
    extreme:['Код на пределе','Шаблоны, экранирование, вложенные скобки и частая смена регистра.']
  };
  const codes=['terminal','sql','cpp','qml','extreme'];
  const sections=[['Постановка',['home']],['Верхний ряд',['top1','top2','top3','top4','top5']],
    ['Нижний ряд',['low1','low2','low3','low4','low5']],['От слов к тексту',['words3','patterns','shift','numbers','signs','prose','dense']],
    ['Работа разработчика',codes]];
  const material=k=>Object.hasOwn(stages,k)&&k!=='home'&&!stages[k][2];
  const isCode=k=>codes.includes(k);
  const deck=k=>Object.hasOwn(stages,k)&&k!=='home';
  function map(keys,lang){
    if(lang==='en')return keys;
    return [...keys].map(k=>rows.ru.join('')[rows.en.join('').indexOf(k)]).join('');
  }
  function title(c){
    const [title,,keys]=stages[c.subset];
    return keys&&c.lang==='ru'?title.split(' · ')[0]+' · '+[...map(keys,'ru').toUpperCase()].join(' '):title;
  }
  function locate(k,lang){
    const names=['Левый мизинец','Левый безымянный','Левый средний','Левый указательный','Правый указательный','Правый средний','Правый безымянный','Правый мизинец'];
    if(k===' ')return {key:' ',finger:'Большой палец',id:8};
    if(k==='\n')return {key:k,finger:'Правый мизинец',id:7};
    for(let i=0;i<4;i++){
      const lo=rows[lang][i],hi=raised[lang][i],shift=!lo.includes(k),col=(shift?hi:lo).indexOf(k);
      if(col<0)continue;
      const offset=i===0?1:0,id=[0,1,2,3,3,4,4,5,6,7][col-offset]??(col===0?0:7);
      return {key:lo[col],id,finger:names[id],shift:shift?(id<4?'правый Shift':'левый Shift'):'',row:i,col};
    }
    return {key:k,finger:''};
  }
  const vocabulary={
    en:'far hue read red rule dusk sharp dull guard rural rush hurt hand real hide ride silk shelf risk deer jade safe idea side sail raise issue also draw word world owner work follow slow shadow should sound where hope power good would you yes why quick quiet joy years daily reply query quality type write return little title right target upper port support start status group output task text delay feature release last first host trust file await loop show input move value drive give more movie over save leave view remove vector code core client clear close access collect create check cache case count expect expand fix path next exit extra example size zero zone zoom binary branch name bank link load bind open build index new input string signal known clean before between debug change event window source commit keyboard record signal packet sample clock',
    ru:'рот рука круг парк урок удар город дорога вода где едва берег горе год пила кофе декабрь привет ветер время дело дом поле окно слово сборка код карта строка печать ввод образец строк все свет сила школа поток слог вывод экран скорость пример этап вход голос автор данные случай смена адрес точка исходник ответ между кнопка перед после день размер шаг проект пара правило сигнал цвет звук задача режим обозрение шрифт',
  };
  const banks={
    words3:{
      en:['the sun rose over the empty station','we found a tiny track beside the river','keep a steady pace and let the hands return','she wrote a short note and closed the book','two small birds sat quietly on the wire','the last bus stopped near the bridge','a quiet clock ticks in the next room','slow fingers often find a better rhythm','we left the lights on in the workshop','my friend drew a map of the town','read the line before you move your hand','the train went north along the lake','every clear sound has a little echo','the room was warm and the air was still','some letters repeat in the same word','the last page held a hidden message'],
      ru:['тихий вечер опустился на город','я поставил кружку на край стола','мимо окна без шума прошла кошка','свет на мосту погас только под утро','мы дошли до старого причала','ветер шуршал в раскрытой тетради','в руках остался маленький ключ','от леса до реки вела тропинка','я привык читать по дороге домой','лишний пробел сразу бросился в глаза','на верхней полке стояли книги','у берега было видно дно реки','за окном плыли огни ночного города','январский воздух оказался очень свежим','всё получилось с третьего раза','пять минут на отдых и ещё один подход']
    },
    patterns:{
      en:['different directions require different effort','a successful assessment of accessibility','parallel processors share a common channel','necessary changes in the current configuration','the address appears in several separate places','characteristic differences between the sequences','an unexpected interruption during development','a reasonable request for additional information','independent measurements of transmission speed','repeat the difficult transition without rushing','a successful connection requires a stable clock','a queue of messages waiting for acknowledgement','several exceptionally narrow passages','a temporary mismatch between two successive samples','the smallest possible adjustment','the rhythm of an uninterrupted conversation'],
      ru:['поддержка параллельных вычислений','согласование последовательности переключений','распределение ответственности','проверка воспроизводимости результата','последовательное восстановление состояния','предварительная обработка наблюдений','аккуратное использование исключений','производительность вычислительной системы','восстановление пропущенных промежутков','переход между соседними символами','движение пальцев после исправления','непредсказуемое поведение очереди','синхронизация независимых измерений','возвращение к предыдущей позиции','стыковка промежуточных результатов','небольшая погрешность округления']
    },
    shift:{
      en:['Anna left London in May','Jack and Jill visited York','Read Once Write Twice','June July August September','West Gate meets South Road','Alice asked Felix for Help','Press Shift with the Other Hand','Sam kept Two Blue Notebooks','From Oslo to Rome via Paris','Monday through Friday','Design Review with David','North East South West','Start Stop Pause Resume','Red Green Blue Yellow','FirstName LastName UserName','ReadOnly is different from readOnly'],
      ru:['Маша и Саша ехали в Омск','Север Юг Запад Восток','Улица Мира и площадь Труда','Июнь Июль Август Сентябрь','Утром в Петербурге выпал снег','Пятница началась с прогулки','Россия Москва Казань','Лена принесла Большой Атлас','Вера и Фёдор уехали на Волгу','Красный Синий Жёлтый Зелёный','Пять Писем Петру','Понедельник Вторник Среда','Вход Выход Пауза','Проект Тест Отчёт','Читай Перед Набором','Из Твери в Москву']
    },
    numbers:{
      en:['room 47 on floor 4','gate 38 at 8','line 29 for bus 92','port 10 and slot 01','route 56 with 65 stops','the train leaves at 07:45','version 5.15.12 build 2048','range 120 to 240 Hz','192.0.2.18 on port 8080','height 1080 width 1920','the queue holds 256 samples','sample 0019 of 1000','10 ms plus 0.25 s','time 21:09:36 on 28.12.2026','3072 bytes in 48 blocks','12.5 kHz at 44.1 kHz'],
      ru:['дом 47 квартира 74','ряд 38 место 83','вагон 29 путь 9','этаж 10 офис 01','маршрут 56 дом 65','в 07:45 отправится поезд','версия 5.15.12 сборка 2048','частоты от 120 до 240 Гц','экран 1920 на 1080','в очереди 256 отсчётов','билет 0019 из 1000','время 21:09:36','дата 28.12.2026','две пачки по 64 листа','от 12,5 до 44,1 кГц','через 3 минуты и 45 секунд']
    },
    signs:{
      en:['"Ready?" she asked. "Almost!"','(north + east) / 2 = 17.5','The list [a, b, c] fits in {three} slots.','Wait... Is it 50% or 55%?','Part #42: A & B, not A | B.','One < two, but 3 > 2.','The price was $9.95 (tax included).','Use *, +, -, / and ^ in order.','mail: reader+test@example.org','The folder is ~/notes/day_01.txt','The path C:\\work\\demo has two separators.','We\'ll check "before" and "after".','Set A = {3, 5}, B = {5, 7}.','A dash (-), a colon (:) and a dot (.).','Read \x60name\x60 before updating it.','a != b && (x >= 1 || y <= 0)'],
      ru:['"Готов?" спросил он. "Почти!"','В списке 3 пункта: ввод, вывод и пауза.','Подожди... Это 50% или 55%?','Заказ №42 (вторая попытка).','Утром было -7, вечером стало +2.','Варианты: один, два, три.','Заметки (часть 2) уже в папке.','Три слова: "Тише, ещё тише".','15 + 5 = 20, всё верно!','Цена билета 149,95 руб.','Вопрос №7: куда идём дальше?','Ввод завершён. Сохранить результат?','Смысл прост: меньше спешки, больше точности.','Раздел 2.1 (стр. 47).','Скорость 90 км/ч, расстояние 45 км.','В конце строки стоит точка.']
    },
    prose:{
      en:['By the time we reached the station, the last train had already crossed the river.','The engineer put down her pencil, took one more look at the drawing, and moved the switch.','A light appeared in the attic. For a few seconds, the entire street seemed to be listening.','Every morning the baker opens a small window, and the smell of bread fills the square.','The blue notebook had no name on its cover, just a date and a short list of places.','At noon we left the road and followed a narrow path through the pines.','A gentle tap on the glass brought us back to the room. The rain had finally stopped.','"Would you like to read the next page?" he asked, keeping a finger on the last line.','The tiny desk lamp flickered twice before it settled into a steady, warm glow.','We agreed to meet in the library on Friday, just before the old clock struck six.','Nothing moved on the surface of the lake until a single leaf touched the water.','After hours of looking for the missing page, I found it tucked inside the cover.'],
      ru:['Мы добрались до станции, когда последний поезд уже успел скрыться за поворотом.','В мастерской было тихо. Только в углу, под самой крышей, мерно постукивал старый механизм.','Я положил на стол блокнот и заметил, что на обложке проступили следы карандаша.','Между двумя высокими домами виднелось море, хотя до берега оставалось ещё полчаса пути.','За ночь выпал первый снег. На нём отчётливо отпечатались следы какой-то особенно занятой птицы.','"Уже утро?" спросил он, прищурившись от яркого света в коридоре.','Мы шли вдоль реки и по очереди пытались угадать названия кораблей у пристани.','В последнем ящике, под пачкой писем, нашёлся маленький металлический ключ.','Дождь усилился, и пришлось переждать несколько минут под навесом старой аптеки.','Сначала я хотел записать всё подробно, но потом оставил в блокноте одну короткую фразу.','К вечеру ветер стих, и в окне отразились первые огни противоположного берега.','Город медленно просыпался. Самый ранний трамвай уже звенел на перекрёстке.']
    },
    dense:{
      en:['At 03:17:42.125 UTC, receiver #4 reported a 2.75% deviation (n = 1,024), while its reference clock remained within +/-0.04 ms.','The documentation describes a "best-effort" queue: if the consumer falls behind, packets 18-23 may arrive after packet 24.','We sampled the in-phase (I) and quadrature (Q) components at 48 kHz, then compared the 10th, 50th and 90th percentiles.','A supposedly idempotent request, retried at t = 0.8 s and t = 1.6 s, produced three distinct transaction identifiers.','Two independent reviewers flagged the same off-by-one discrepancy in Appendix B (see Fig. 7, panels A-C).','The precondition for reconfiguration is precise: each outstanding buffer must have exactly one owner at the hand-off point.','On Tuesday, 17 of 126 measurements exceeded 0.95 V. By Wednesday, only 3 did. Did the reference change?','The 95th percentile fell from 21.8 ms to 14.2 ms, yet the median grew by 4.1%. Both observations deserve an explanation.','An apparently insignificant change in the order of initialization exposed a long-standing assumption about object lifetimes.','"Channel A" and "channel a" refer to different inputs. A case-insensitive lookup silently unifies the two.','A 16-bit sequence number wraps after 65,536 values. Keep an eye on samples 65,534, 65,535, 0 and 1.','Why did re-synchronizing the two oscillators halve the apparent phase error without changing the signal-to-noise ratio?'],
      ru:['В 03:17:42,125 измеритель №4 зарегистрировал отклонение на 2,75% (1024 отсчёта), хотя опорный сигнал оставался стабильным.','В описании алгоритма предусмотрена повторная передача пакетов с номерами 18-23, поступивших после пакета №24.','Синфазную и квадратурную составляющие записали на частоте 48 кГц, затем сопоставили медианы и крайние значения.','При повторной конфигурации приёмника необходимо контролировать последовательность освобождения промежуточных буферов.','Два независимых наблюдателя обнаружили одинаковое расхождение в приложении Б (рис. 7, фрагменты 1-3).','В понедельник порог 0,95 В превысили 17 измерений из 126, а во вторник только 3. Изменился ли источник сигнала?','Медианное время обработки выросло на 4,1%, хотя предел для 95% запросов снизился с 21,8 до 14,2 мс.','Незначительное изменение порядка инициализации привело к трудно воспроизводимому сбою при завершении приложения.','В протоколе "Канал А" и "канал а" обозначают разные входы. Учитывает ли это программа?','Последовательность номеров отсчётов на границе переполнения выглядела так: 65534, 65535, 0, 1.','Почему после синхронизации генераторов кажущаяся погрешность измерения фазы уменьшилась почти вдвое?','Для опытов №7, №11 и №15 пришлось повторно рассчитать коэффициенты фильтра (точность до 0,001).']
    }
  };
  const snippets={
    terminal:[
      'pwd && ls -la ./src','git status --short --branch','git log --oneline --graph -n 12','git diff --stat HEAD~1 HEAD',
      'cmake -S . -B build -DCMAKE_BUILD_TYPE=Debug','cmake --build build --target demo -j 4',
      'ctest --test-dir build --output-on-failure','g++ -std=c++14 -Wall -Wextra -c src/main.cpp -o main.o',
      'find ./src -type f -name "*.cpp" | sort','grep -n "timeout" ./logs/app.log | head -n 5',
      'printf "%s\\n" "$HOME" "$PWD"','wc -l src/*.cpp include/*.hpp | sort -n',
      'for f in ./src/*.cpp; do\n  printf "%s\\n" "$f"\ndone','du -h --max-depth=1 . | sort -hr',
      'head -n 20 "notes/build log.txt"','awk -F, \x27{print $1, $3}\x27 samples.csv | sort -u',
      'git rev-parse --show-toplevel','sed -n \x2710,24p\x27 include/window.hpp',
      'printf "file=%s, count=%04d\\n" "$name" 12','ls -1 ./build | grep -E "^(debug|release)"'
    ],
    sql:[
      'SELECT id, name FROM users WHERE active ORDER BY name;',
      'SELECT count(*) AS total\nFROM events\nWHERE latency_ms > 250;',
      'SELECT device_id, avg(value)\nFROM readings\nGROUP BY device_id\nORDER BY 2 DESC;',
      "SELECT id FROM jobs WHERE status IN ('new', 'ready');",
      'SELECT * FROM logs ORDER BY created_at DESC LIMIT 25;',
      'SELECT d.name, e.value\nFROM devices AS d\nJOIN events AS e ON d.id = e.device_id;',
      'SELECT name, coalesce(score, 0) AS points FROM results;',
      'SELECT user_id, count(*)\nFROM sessions\nGROUP BY user_id\nHAVING count(*) >= 3;',
      "SELECT now() - interval '15 minutes' AS since;",
      'SELECT round(avg(cost)::numeric, 2) FROM orders;',
      "SELECT name FROM files WHERE name LIKE '%.cpp';",
      "SELECT date_trunc('hour', ts), max(level)\nFROM samples\nGROUP BY 1;",
      'WITH bounds AS (\n  SELECT min(ts) AS lo, max(ts) AS hi FROM raw\n)\nSELECT hi - lo FROM bounds;',
      'SELECT id, lag(value) OVER (ORDER BY ts) AS prev FROM trace;',
      "SELECT payload ->> 'kind' FROM events WHERE payload ? 'kind';",
      'SELECT DISTINCT ON (id) id, ts, value\nFROM samples\nORDER BY id, ts DESC;'
    ],
    cpp:[
      'const auto size = values.size();','std::vector<int> values{2, 3, 5, 7};',
      'for (const auto& item : items) {\n    sum += item.value();\n}',
      'if (it != cache.end()) {\n    return it->second;\n}',
      'std::sort(ids.begin(), ids.end());','auto ptr = std::make_unique<Buffer>(capacity);',
      'auto twice = [](int n) { return n * 2; };',
      'std::cout << "count = " << count << \x27\\n\x27;',
      'template <typename T>\nT square(T x) {\n    return x * x;\n}',
      'const auto it = std::find_if(v.begin(), v.end(), [](int x) {\n    return x > 0;\n});',
      'std::map<std::string, std::vector<int>> groups;',
      'struct Point {\n    double x = 0.0;\n    double y = 0.0;\n};',
      'auto worker = [state = std::move(data)]() {\n    return state.size();\n};',
      'void setName(const std::string& name) {\n    name_ = name;\n}',
      'const auto mask = (1u << bit) - 1u;',
      'for (std::size_t i = 0; i < data.size(); ++i) {\n    data[i] *= scale;\n}',
      'std::lock_guard<std::mutex> guard(mutex_);','return std::make_pair(index, std::move(result));'
    ],
    qml:[
      'import QtQuick 2.15\nItem {\n    id: root\n    width: 640\n    height: 480\n}',
      'Text {\n    text: qsTr("Ready")\n    color: "#76dabe"\n}',
      'property int currentIndex: -1','readonly property bool ready: count > 0',
      'Rectangle {\n    anchors.fill: parent\n    radius: 8\n    color: "navy"\n}',
      'signal sampleReady(int index, real value)',
      'MouseArea {\n    anchors.fill: parent\n    onClicked: root.enabled = false\n}',
      'Q_PROPERTY(int count READ count NOTIFY countChanged)',
      'connect(source, &Source::ready, this, &Panel::refresh);',
      'emit currentIndexChanged();','QStringLiteral("id=%1").arg(index);',
      'Text {\n    anchors.centerIn: parent\n    text: model.name + " (" + index + ")"\n}',
      'Behavior on opacity {\n    NumberAnimation { duration: 180 }\n}',
      'ListView {\n    model: 12\n    delegate: Text { text: index }\n}',
      'visible: root.enabled && !model.hidden','onValueChanged: console.log("value:", value)',
      'Connections {\n    target: controller\n    function onReady() { root.refresh() }\n}'
    ],
    extreme:[
      'template <typename T, std::size_t N>\nconstexpr std::size_t length(const T (&)[N]) noexcept {\n    return N;\n}',
      'std::unordered_map<std::string, std::vector<std::pair<int, double>>> table;',
      'auto less = [](const auto& a, const auto& b) {\n    return std::tie(a.x, a.y) < std::tie(b.x, b.y);\n};',
      'const auto packed = (std::uint32_t(hi) << 16u) | (lo & 0xffffu);',
      'std::array<std::array<int, 2>, 2> grid{{{{1, 2}}, {{3, 4}}}};',
      'if ((flags & (Read | Write)) != 0u && ptr != nullptr) {\n    ptr->reset();\n}',
      'auto fn = [p = std::move(ptr), scale](double x) mutable {\n    return (*p)(x * scale);\n};',
      'using Handler = std::function<void(const std::vector<std::uint8_t>&)>;',
      'const auto path = QStringLiteral("%1/%2_%3.log").arg(dir, name).arg(i, 4, 10, QChar(\x270\x27));',
      'const std::string line = "{\\"id\\":42,\\"name\\":\\"alpha\\"}\\n";',
      'auto&& result = std::forward<Func>(fn)(std::forward<Args>(args)...);',
      'static_assert(std::is_standard_layout<Packet>::value, "Packet layout");',
      'QObject::connect(model, &Model::changed, this, [this](int i) {\n    emit rowUpdated(i, rows_.at(i));\n});',
      'const auto span = std::chrono::duration_cast<std::chrono::microseconds>(end - begin).count();',
      'auto next = std::lower_bound(v.cbegin(), v.cend(), key,\n    [](const Entry& e, int k) { return e.id < k; });',
      'template <class T>\nusing RemoveRef = typename std::remove_reference<T>::type;',
      'std::vector<std::unique_ptr<Node>> children_;\nchildren_.emplace_back(std::make_unique<Node>(id));',
      'const QRegularExpression re(QStringLiteral("^([A-Z]{2})-(\\\\d{4})$"));'
    ]
  };
  function samples(lang,subset){
    if(isCode(subset))return snippets[subset];
    return banks[subset]?.[lang]||[];
  }
  const alphabets=new Map();
  function chars(lang,subset){
    const key=lang+'/'+subset;
    if(alphabets.has(key))return alphabets.get(key);
    let result='';
    if(material(subset)){
      result=[...new Set(samples(lang,subset).join('\n'))].join('');
    }else{
      result=rows[lang][2].slice(0,10);
      for(const [name,[,,added]] of Object.entries(stages)){
        if(added)result+=map(added,lang);
        if(name===subset)break;
      }
    }
    alphabets.set(key,result);
    return result;
  }
  function additions(lang,subset){return map(stages[subset]?.[2]||'',lang)}
  const expected=(k,lang)=>k==='\n'||rows[lang].concat(raised[lang]).join('').includes(k)||k===' ';
  return {stages,sections,rows,raised,material,isCode,deck,title,locate,vocabulary,samples,chars,additions,expected};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Course;
