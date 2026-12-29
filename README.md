# Tact · Такт

**An offline touch typing trainer that remembers where you slow down.** Practice English and Russian, from the home row to code. The interface is in Russian.

[Download ZIP](https://github.com/russkiylis/tact/archive/refs/heads/main.zip) · [По-русски](#по-русски) · [Программа](docs/course.ru.md) · [Измерения и формат JSON](docs/guide.ru.md)

## What you can do

- **[See where a movement holds up](docs/study.ru.md).** Pick a key or a sequence of up to five characters. Compare earlier and later days, familiar words and new ones, or the same movement on different rows. A finger path follows the standard keyboard map. The browser cannot see your actual fingers.
- **Understand a hesitation.** Separate the hold on Space from the gap before H. Check whether a wrong key also matched the following letter, compare typing speed *before* a miss, and see which steps took the most extra time. Burst forecasts are evaluated in the background without changing practice.
- **Check the benefit of extra practice.** When the history supports it, Tact randomly assigns one of two similar movements to extra practice. It compares both in ordinary material later, the next day and a week later. Repeated evidence can gently adjust future exercise selection. You can switch these checks off.
- **Choose a goal.** Use English, Russian, terminal commands, SQL, C++ or Qt/QML, or set a custom blend. Priorities come from bundled examples. Your source files stay private.
- **Keep what you learned when changing rows.** Tact combines three sources of evidence. Past exercises suggest what to try, comparable sessions on this stage set priorities, and your current typing updates them. When you add R and U, an old S → K difficulty can return in `dusk`. Only your own results on the new stage count toward its progress.
- **Practice a weak transition in context.** If you hesitate between S and K, Tact can bring back the movement in words such as `ask` and `flask`. At most one group in four is deliberately selected. The other groups let you check how the movement holds up in ordinary typing.
- **Fill gaps in the map.** Infrequent transitions share the same practice budget as difficult ones. Compare the same pair in a word and in a letter group. The trainer can bring it back in the harder setting.
- **Replay your progress.** Drag the all-time transition map by session or day. Watch the number of clean samples, typical timing and first misses change. Compare a day with yesterday, three days ago, a week ago or a month ago.
- **Check for mirror errors.** Compare L in place of K after S with the same substitution after other left-hand keys. Track direct K/D mix-ups separately. Mark a hand shift, inspect the exact keystroke and see which patterns influenced practice.
- **See what happened before a typo.** Replay key presses, releases, overlaps and corrections. Compare first misses with retries on the same character. Jump from an error burst to the exact attempt.
- **Track a sequence across days.** Search for one to five characters. Inspect the median, P10, P90, typical variation and the timing of each step. Switch between all, ordinary and selected material.
- **Keep long-term progress locally.** The trainer rebuilds its preferences from comparable sessions, adjusts for the day's pace and revisits previously difficult movements. A repeatable one-minute sample lets you check progress with adaptation off.
- **Choose among 23 stages.** Move from individual rows to capitalization, numbers, punctuation, technical prose, terminal commands, SQL, C++14 and Qt/QML. Every stage is open. Code samples are plain exercise text.

![Tact practice screen with the English home row](docs/images/practice.png)

## Start

Download and extract the archive. Open `index.html` for a quick session. The page contains its own fonts, exercises, styles and scripts. Browser storage depends on your profile. Export your history before clearing it.

For automatic files and crash recovery, run the following from the extracted folder with Python 3.9 or newer.

```sh
python3 launcher.py
```

Keep the terminal open while typing. The launcher serves the app on the loopback interface and saves sessions in `Такт/` next to the launcher. You can also run `python3 launcher.py --no-open` and open the printed address yourself.

Choose **Практика → Домашний ряд → Микс → Дзен** for an untimed session. Press **Esc** to pause or resume and **Ctrl + Enter** to finish. **Маршрут** opens the course. **Статистика** opens the reports. New sessions assume touch typing with no finger substitutions or glances at the keyboard. You can change any exception after the session. The **авто** labels distinguish defaults from your own observations.

**Privacy.** Detailed recording is on by default inside the exercise. Traces can reconstruct what you typed, including mistakes and free typing. Keep private work and passwords out of exercises. Turn off **Настройки → Хронология нажатий** before a session to store aggregate measurements only. JSON and CSV exports are private files. The screenshots below use synthetic sessions.

[Replay a correction](docs/images/timeline.png) · [Inspect a five-letter sequence](docs/images/intervals.png)

## По-русски

**«Такт» — автономный тренажёр слепой печати с долговременной памятью.** Он замечает, на каких клавишах ты замедляешься и что нажимаешь вместо нужного знака. Английская раскладка — US QWERTY, русская — ЙЦУКЕН.

- **[Карта навыка](docs/study.ru.md).** Выбери клавишу или сочетание до пяти знаков. Сравни типичное время, точность и разброс в разные дни. Проверь, сохраняется ли движение в незнакомых словах, после перерыва и на других этапах.
- **Откуда взялась задержка.** Раздели удержание пробела и зазор перед H. Проверь, совпадает ли замена с соседней клавишей или следующей буквой. Посмотри темп до промаха, путь пальца по схеме и время на исправление. Прогноз серий ошибок работает только в режиме наблюдения.
- **[Проверка пользы подстройки](docs/study.ru.md#как-проверяется-эффект).** Одно из двух похожих движений случайно получает дополнительные показы. В обычном наборе сравниваются оба, включая следующий день и проверку через неделю. Веса меняются только по накопленным результатам. Проверку можно выключить.
- **Цель тренировки.** Выбери английский, русский, терминал, SQL, C++, Qt/QML или свою смесь. Профиль использует встроенные примеры и сохраняет выбранный набор клавиш.
- **[Три уровня памяти](docs/guide.ru.md#три-уровня-памяти).** Когда добавляешь R и U, знакомое движение S → K может вернуться в слове `dusk`. Прошлые упражнения подсказывают, что проверить. Результаты этапа и текущая печать уточняют приоритет. В **Практика → Память** видно, откуда взялся выбор.
- **Подстройка в словах.** Если тормозит S → K, в потоке чаще встречаются `ask` и `flask`. Специально подбирается до одной группы из четырёх. Обычные группы помогают проверить, сохраняется ли навык в другом окружении.
- **[Редкие переходы и контекст](docs/guide.ru.md#слова-и-группы).** «Такт» добирает пары с малым числом замеров в обычном потоке упражнений. Сравни один переход в слове и в группе букв, выбери одинаковую длину. Подстройка вернёт пару в более трудное окружение.
- **[Карта за всё время](docs/guide.ru.md#карта-за-всё-время).** Нажми «Пуск» или двигай ползунок по подходам и дням. Следи за чистыми повторами, временем и промахами. В обзоре видно, что изменилось со вчерашнего дня, за три дня, неделю и месяц.
- **[Зеркальные ошибки](docs/guide.ru.md#зеркальные-ошибки).** «Такт» проверяет, чаще ли ты нажимаешь L вместо K именно после S. Отдельно показывает путаницу D и K, сравнивает обе руки и учитывает твои отметки при подборе следующих слов.
- **Разбор промахов.** Открой любую ошибку, посмотри соседние нажатия и время до исправления. Первые промахи, повторные попытки на той же позиции и серии ошибок считаются отдельно.
- **Ритм до миллисекунд.** Для цепочек из одного–пяти знаков доступны интервалы, удержания, перекрытия, распределение времени и изменения по дням. Точность времени зависит от клавиатуры и браузера.
- **Память между занятиями.** При запуске тренажёр читает историю похожих подходов. Он учитывает темп каждого дня и возвращает прежние трудности на проверку. В минутном срезе материал повторяется, подстройка выключена.
- **23 этапа.** От домашнего ряда и первых слов до технических текстов, команд, SQL, C++14, Qt и QML. Все этапы открыты сразу. Ввод команд и кода остаётся упражнением, программы не запускаются.

[Скачай архив](https://github.com/russkiylis/tact/archive/refs/heads/main.zip) и распакуй. Можно сразу открыть `index.html`. Для автосохранения в папку и восстановления после сбоя запусти `python3 launcher.py` в каталоге проекта. Понадобится Python 3.9 или новее. Оставь терминал открытым на время тренировки. Результаты появятся в подпапке `Такт/` рядом с программой.

Начни с **Практика → Домашний ряд → Микс → Дзен**. В «Дзене» нет таймера на завершение. **Esc** ставит на паузу, **Ctrl + Enter** заканчивает подход. По умолчанию сохраняется новая постановка без подмен пальцев и взглядов на клавиатуру. Поля с пометкой **авто** можно оставить как есть, поправить по отдельности или подтвердить кнопкой «Всё верно». Браузер определяет нажатые клавиши. Какие пальцы работали, знаешь только ты.

**Приватность.** Подробная запись включена по умолчанию в поле упражнения. Из неё можно восстановить введённые символы, в том числе ошибки и свободный набор. Для хранения только сводки до начала отключи **Настройки → Хронология нажатий**. Не печатай секреты и не публикуй файлы своей истории. Перед очисткой хранилища браузера выгрузи историю в JSON.

[Руководство и устройство измерений](docs/guide.ru.md) · [Все этапы и пример занятия на 15 минут](docs/course.ru.md)

<details>
<summary>Как выглядит исправление ошибки · искусственные данные</summary>

![На временной шкале видно, как вместо K нажата L и затем K](docs/images/timeline.png)

</details>

<details>
<summary>Пять знаков, четыре перехода и динамика по дням · искусственные данные</summary>

![Распределение времени набора flask и медианы отдельных переходов](docs/images/intervals.png)

</details>

## Development / Разработка

The checked-in `index.html` runs as-is. Edit `src/` and rebuild the page before committing. The launcher and default analyzer use the Python standard library. The optional `--study` report runs the same analysis modules as the browser and requires Node.js 20 or newer. The analyzer uses the IANA time zone `Europe/Moscow` to group practice days. Tests use Python and the built-in test runner in Node.js 20 or newer. No package install is needed on systems with those runtimes and a time zone database.

```sh
python3 -B build.py
node --test tests/*.cjs
python3 -B -m unittest discover -s tests
```

Локальный анализатор читает только JSON. По умолчанию он ищет историю в папке `Такт/`. Можно передать другую папку первым аргументом. На стандартный вывод идёт одна запись JSON на строку. Краткий итог и сообщения о повреждённых файлах выводятся отдельно в stderr.

```sh
python3 -B tools/takt.py
python3 -B tools/takt.py --series --details
python3 -B tools/takt.py --study --series --flow plain
```

| Source | Role |
| --- | --- |
| `src/course.js`, `src/engine.js` | Exercises, generator, clock and aggregate measurements |
| `src/chronicle.js` | Event log, validation, correction episodes and sequence statistics |
| `src/mirror.js`, `src/mirror-view.js`, `tools/takt_mirror.py` | Mirror comparisons, observations and adaptive signals |
| `src/adaptive.js`, `src/memory.js` | Three levels of memory, live feedback and review intervals |
| `src/kinetics.js`, `src/fluency.js`, `src/watch.js` | Timing, substitutions, finger paths, word history, retention and passive forecasts |
| `src/coach.js`, `src/purpose.js`, `src/learning.js`, `src/protocol.js` | Contextual selection, goals, paired assignments, follow-up and validation |
| `src/study.js`, `src/study-view.js`, `src/study.css`, `tools/study.cjs` | Shared reports, interactive views and optional command-line output |
| `src/insights.js`, `src/stats.js`, `src/reports.js` | Replay, charts, comparisons and exports |
| `launcher.py`, `src/store.js` | Local persistence, checkpoints and recovery |
| `tools/`, `tests/` | Offline analysis and synthetic test cases |

The typefaces are bundled under the SIL Open Font License. See [Manrope](src/fonts/manrope-OFL.txt) and [JetBrains Mono](src/fonts/jetbrains-mono-OFL.txt). The [course notes](docs/course.ru.md) link to the published Typing Jungle syllabus. The exercise material was written for Tact.
