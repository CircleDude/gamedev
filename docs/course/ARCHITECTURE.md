# Карта архитектуры игры

Документ описывает **текущую** структуру кода и владельцев состояния (требование практики 2).
Это «схема as-is», а не «идеальная архитектура из интернета».

> ⚠️ Геймплей сейчас переосмысляется. Меняются сцены/механики, но **принципы слоёв,
> владения состоянием и вынесенных настроек сохраняются** — при смене концепции обновляй схему здесь.

## Слои

| Слой | Файлы | Ответственность |
|---|---|---|
| Точка входа | [`main.ts`](../../src/main.ts), [`config.ts`](../../src/game/config.ts) | Создание игры, список и порядок сцен, физика, масштаб |
| Сцены | [`MenuScene.ts`](../../src/game/MenuScene.ts), [`Match3Scene.ts`](../../src/game/Match3Scene.ts), [`LevelSelectScene.ts`](../../src/game/LevelSelectScene.ts), [`SkinOverlayScene.ts`](../../src/game/SkinOverlayScene.ts), [`SettingsOverlayScene.ts`](../../src/game/SettingsOverlayScene.ts), [`PauseOverlayScene.ts`](../../src/game/PauseOverlayScene.ts) | Экраны и координация игрового мира |
| Игровые объекты | [`ColorBall.ts`](../../src/game/ColorBall.ts), [`Hoop.ts`](../../src/game/Hoop.ts) | Цветные мячи match-3, корзина |
| Уровни | [`levels.ts`](../../src/game/levels.ts) | Декларативное описание уровней (каркас под будущие уровни) |
| Физика | [`matterStep.ts`](../../src/game/matterStep.ts) | Ручной шаг Matter (авто-апдейт отключён) |
| Настройки | [`constants.ts`](../../src/game/constants.ts) | Все игровые параметры (числа) |
| Данные | [`storage.ts`](../../src/game/storage.ts) | Прогресс и скин в `localStorage` |
| Служебное | [`version.ts`](../../src/game/version.ts), [`analytics.ts`](../../src/game/analytics.ts), [`ballSkins.ts`](../../src/game/ballSkins.ts), [`Star.ts`](../../src/game/Star.ts), [`levelSnake.ts`](../../src/game/levelSnake.ts), [`ui/MenuButton.ts`](../../src/game/ui/MenuButton.ts) | Версия, телеметрия, генерация текстур, раскладка шаров уровней, UI-компоненты |

## Сцены (порядок в [`config.ts`](../../src/game/config.ts))

- Первая в массиве сцена стартует автоматически. Сейчас это `Match3Scene` (геймплей); пауза — по Esc/P.
- Первый запуск (обучение не пройдено) начинается с обучения; после его прохождения — с последнего уровня.
- «Играть» в меню запускает текущий уровень — `Match3Scene`; «Уровни» — `LevelSelectScene` (змейка из шаров: шар «Обучение» + 12 уровней).
- Клик по открытому шару запускает `Match3Scene`: шар «Обучение» — две ступени (`tutorialStage`), уровень — `level`.
- Победа — баскетбольный мяч в корзине: из корзины летит конфети, затем экран «Уровень пройден» (кнопки «Следующий»/«В меню»).
- Esc/P в геймплее ставит игру на паузу: `Match3Scene` замирает (`scene.pause`), поверх — `PauseOverlayScene` с кнопками «Продолжить» и «Главное меню».
- Оверлеи (`SkinOverlayScene`, `SettingsOverlayScene`, `PauseOverlayScene`) идут последними — рендерятся поверх.

```mermaid
flowchart TB
  main[main.ts] --> config[config.ts]
  config --> match3[Match3Scene стартует первой]
  config --> menu[MenuScene]
  config --> levels[LevelSelectScene змейка из шаров]
  config --> skin[SkinOverlayScene оверлей]
  config --> settings[SettingsOverlayScene оверлей]
  match3 -- Esc/P --> pause[PauseOverlayScene оверлей паузы]
  pause -- Продолжить --> match3
  pause -- Главное меню --> menu
  menu --> match3
  menu --> levels
  menu --> skin
  menu --> settings
  levels --> match3
```

## Владельцы состояния

- **Игровой мир и состояние матча** — в сцене (`Match3Scene`): цветные мячи, связи/матчи, очередь возврата мячей.
- **Прогресс между запусками** — [`storage.ts`](../../src/game/storage.ts) (открытые/пройденные уровни, скин).
- **Параметры баланса** — [`constants.ts`](../../src/game/constants.ts), только данные, без логики.
- **Версия сборки** — [`version.ts`](../../src/game/version.ts) (из `package.json` через Vite `define`).

Правило: у каждого состояния — один владелец. Остальные части не хранят копию истины,
а спрашивают владельца или реагируют на событие.

## Поток кадра

```mermaid
flowchart LR
  input[Ввод: мышь/клавиатура] --> update[update сцены]
  update --> step[matterStep: ручной шаг физики]
  step --> objects[Обновление мячей и корзины]
  objects --> logic[Матчи, возврат мячей, HUD]
```

- Физика шагается вручную с реальной дельтой кадра (`disableMatterAutoUpdate` + `stepMatterWorld`).
- Автосинхронизация спрайтов Phaser не используется — объекты синхронизируют позицию сами.

## Правила архитектуры, которых держимся (из Лекции 4)

1. У состояния должен быть владелец.
2. Невозможные состояния делаем невозможными (состояние игры вместо набора флагов).
3. Одна ответственность — одно понятное место.
4. Меньше лишних зависимостей — дешевле изменение.
5. Настройки хранят параметры, код — поведение.
6. Кто создаёт ресурс (таймер, подписка) — отвечает за его жизненный цикл и снятие на `shutdown`.
7. Хорошая архитектура локализует изменение.

## Что обновлять при смене концепции

- [ ] Актуализировать список сцен и порядок в [`config.ts`](../../src/game/config.ts).
- [ ] Обновить раздел «Владельцы состояния», если меняется, кто держит состояние.
- [ ] Обновить схему сцен и поток кадра.
- [ ] Убедиться, что параметры баланса по-прежнему собраны в одном месте.
