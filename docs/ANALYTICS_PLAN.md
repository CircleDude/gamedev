# План аналитики (Телеметрия, Этап 4 / ДЗ №5)

Документ описывает, **что и зачем** мы измеряем: продуктовые вопросы → события →
показатели. Опирается на правила курса ([`COURSE_RULES.md`](./course/COURSE_RULES.md) §9–10).

## 1. Период, версия, единица подсчёта

- **Версия:** фиксируется в каждом событии (`game_version`, из `package.json`). Анализ
  ведём по версиям отдельно; сравниваем только одинаковые окна наблюдения.
- **Период:** указывается при снятии отчёта (например, «1–14 декабря, v0.5.0»).
- **Единица подсчёта:** различаем три уровня и не смешиваем их:
  - *посетитель* (`player_id`) — уникальный игрок;
  - *сессия* — один запуск страницы (`session_start`);
  - *попытка* (`run_id`) — один забег на уровне/ступени обучения.
- **Счётчик:** Яндекс.Метрика id `114661714` (подключён в [`index.html`](../index.html)).
- **Контекст в каждом событии:** `game_version`, `player_id`, `run_id` (для событий попытки).

## 2. Продуктовые вопросы

| # | Вопрос | Показатели |
|---|---|---|
| 1 | Где игроки бросают игру? | Воронка: `session_start` → `menu_opened` → `game_start` → `level_completed` |
| 2 | Какие уровни самые «дорогие»? | `throws`/`duration_sec`/число попыток на уровень из `game_over` |
| 3 | Понял ли игрок механику match-3? | Доля попыток с `first_match`; `throws_before` (бросков до первого матча) |
| 4 | Как осваивают рост сложности? | Сравнение уровней с 3/4/5/6 цветов и плотным стаканом (по `level`) |
| 5 | Какие экраны и настройки востребованы? | `menu_opened`, `level_select_opened`, `skin_opened`, `settings_opened`, `skin_changed`, `setting_changed` |

## 3. Карта событий (контракт)

Общий контекст ко всем событиям: `game_version`, `player_id`, `run_id` (если попытка начата).

| Событие | Когда отправлять | Параметры |
|---|---|---|
| `session_start` | Загрузка страницы | — |
| `menu_opened` | Открыто главное меню | — |
| `level_select_opened` | Открыт экран выбора уровней | — |
| `skin_opened` | Открыт оверлей скинов | — |
| `settings_opened` | Открыт оверлей настроек | — |
| `skin_changed` | Выбран скин мяча | `skin_id` |
| `setting_changed` | Изменена настройка | `setting`, `value` |
| `game_start` | Началась попытка (уровень/ступень) | `level`, `is_tutorial`, `tutorial_stage`, `active_colors`, `initial_balls`, `attempt` |
| `first_throw` | Первый бросок в попытке | — |
| `color_phase_started` | Переход к цветной фазе (после баскетбольного броска) | — |
| `first_match` | Первый матч 3+ в попытке | `throws_before` |
| `level_completed` | Уровень пройден | `level` |
| `tutorial_completed` | Пройдена последняя ступень обучения | — |
| `next_level` | Нажат «Следующий» | `from_level`, `to_level` |
| `game_over` | Попытка завершена (победа или выход) | `outcome` (win/quit), `throws`, `matches`, `duration_sec`, `level`, `is_tutorial` |
| `restart` | Начата очередная попытка в сессии (не первая) | `attempt` |
| `pause_opened` | Открыта пауза | `level`, `is_tutorial` |
| `pause_resumed` | Пауза снята | `level`, `is_tutorial` |
| `quit_to_menu` | Выход в меню из игры/паузы | `source` (pause/win), `level` |

Правила: событие фиксирует **факт**, параметры дают контекст; отправляем **один раз** в момент
перехода; состояние снимаем **до** сброса; никаких покадровых данных и персональных данных.

## 4. Воронка и ожидаемый порядок

```mermaid
flowchart LR
  session_start --> menu_opened
  menu_opened --> level_select_opened
  menu_opened --> game_start
  level_select_opened --> game_start
  game_start --> first_throw
  first_throw --> color_phase_started
  color_phase_started --> first_match
  first_match --> level_completed
  level_completed --> next_level
  next_level --> game_start
  game_start --> game_over
  game_over --> restart
  game_over --> quit_to_menu
  quit_to_menu --> menu_opened
```

Ожидаемый порядок внутри попытки:
`game_start → first_throw → color_phase_started → first_match → level_completed → game_over`.

Проверяем порядок, отсутствие дублей и пропусков (отладочная панель событий — dev-консоль
`[analytics]`).

## 5. Настройка целей в Яндекс.Метрике

Цели создаются в разделе **Настройка → Цели → Добавить цель**: тип **«Целевое событие»**
(JavaScript-событие), условие **«Совпадает»**, идентификатор цели **точно** совпадает с именем
события из кода (`track('game_start', …)` → идентификатор `game_start`). Название цели —
человекочитаемое, для отчётов (см. презентацию «Практика 5. Телеметрия игры», слайды 12–13).

**Ядро воронки (обязательные цели):**

| Название цели | Идентификатор (совпадает) |
|---|---|
| Начало игры | `game_start` |
| Первый бросок | `first_throw` |
| Цветная фаза | `color_phase_started` |
| Первый матч | `first_match` |
| Уровень пройден | `level_completed` |
| Обучение пройдено | `tutorial_completed` |
| Следующий уровень | `next_level` |
| Попытка завершена | `game_over` |
| Повторная попытка | `restart` |

**Навигация и настройки (для вопроса про экраны):**

| Название цели | Идентификатор (совпадает) |
|---|---|
| Сессия | `session_start` |
| Меню открыто | `menu_opened` |
| Выбор уровней | `level_select_opened` |
| Скины открыты | `skin_opened` |
| Скин выбран | `skin_changed` |
| Настройки открыты | `settings_opened` |
| Настройка изменена | `setting_changed` |
| Пауза | `pause_opened` |
| Пауза снята | `pause_resumed` |
| Выход в меню | `quit_to_menu` |

Проверка доставки: отчёты **Конверсии → Достижение целей** и **Параметры целей**; локально —
консоль `[analytics]` в dev-сборке и `?_ym_debug=2` на публичной сборке (слайд 22).

## 6. Ожидаемые показатели (порядок величин для проверки)

- `game_start` ≤ `session_start` по числу (в одну сессию несколько попыток).
- `first_match` / `game_start` — доля попыток, где игрок вообще собрал матч (понял механику).
- `level_completed` / `game_start` — конверсия прохождения (воронка по `level`).
- Медиана `duration_sec` и распределение важнее среднего.

## 7. Ограничения

- Нет данных ≠ 0% (малая выборка на старте).
- Воронка показывает «где», но не «почему» — причина ищется отдельно (наблюдение, гипотеза).
- События доставляются с задержкой; для сверки используем dev-консоль.

## 8. Результаты проверки

- **Локально (dev):** порядок событий совпал с ожидаемым — `session_start → game_start → first_throw → color_phase_started → first_match → level_completed → game_over`, а также `restart`, `menu_opened`, `level_select_opened`, `skin_opened`/`skin_changed`, `settings_opened`/`setting_changed`, `pause_opened`, `quit_to_menu`.
- **Публичная сборка** (`https://circledude.github.io/gamedev/`, `?_ym_debug=2`): счётчик `114661714` активен (PageView), события и цели доставлены — данные появились в Метрике.
- **Дата/версия проверки:** 29.12.2026, v0.5.0.
- **Осталось:** взаимный тест с другими студентами и воронка по реальным игрокам (Этап 6).
