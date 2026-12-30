/**
 * Настраиваемые параметры игры.
 * Все «магические числа» физики и геометрии собраны здесь,
 * чтобы баланс можно было менять в одном месте.
 */

export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 640;

// --- Физика ---
export const GRAVITY_Y = 1; // гравитация Matter (scale 0.001) ≈ 1000 px/s²
export const BALL_RADIUS = 18;
export const BALL_FRICTION_AIR = 0.001; // сопротивление воздуха
export const WALL_RESTITUTION = 0.8; // упругость пола, стен и кольца
export const WALL_FRICTION = 0.5;
export const BALL_RESTING_THRESH = 0.5; // порог скорости (px/тик), ниже которого Matter не отскакивает (default: 4)
// Максимальный шаг Matter за кадр, мс. После простоя (первый кадр после загрузки,
// свёрнутая вкладка) кадр приходит с большой задержкой — один огромный шаг
// «взрывает» тела: они разлетаются в стороны. Кэп 1000/30 на 30+ FPS ничего не меняет.
export const MATTER_MAX_STEP_MS = 1000 / 30;

// --- Видимые стены арены ---
// Правило как у скинов мяча: контур — тот же цвет семьи, но на несколько ступеней темнее заливки.
export const WALL_COLOR = 0x334155; // заливка видимых стен (slate-700)
export const WALL_EDGE_COLOR = 0x020617; // контур стен (slate-950, темнее заливки)

// --- Скорость мяча ---
// Matter хранит скорость в px за 1/60с; чтобы задать px/s, делим на 60.
export const MATTER_VELOCITY_SCALE = 1 / 60;

// --- Визуальное сжатие мяча при ударах ---
export const BALL_SQUASH_MAX = 0.9; // максимальная деформация (доля от размера)
export const BALL_SQUASH_MS = 200; // длительность сжатия, мс
export const BALL_SQUASH_SPEED = 2000; // px/s — скорость удара, при которой сжатие полное

// --- Кольцо ---
export const HOOP_ROTATION_SPEED = 0.5; // рад/с — скорость вращения кольца вокруг центра

// --- Звёзды ---
export const STAR_POINTS = 5; // число лучей звезды
export const STAR_OUTER_RADIUS = 16; // px — радиус вершины луча (в игре)
export const STAR_INNER_RADIUS = 7; // px — радиус впадины между лучами
export const STAR_TOUCH_RADIUS = 36; // px — расстояние центр-центр для касания мячом
export const STAR_FILL_COLOR = 0xfacc15; // жёлтая звезда (yellow-400)
export const STAR_EDGE_COLOR = 0xa16207; // контур жёлтой звезды (yellow-700)
export const STAR_SILHOUETTE_COLOR = 0xffffff; // белый силуэт собранной звезды
export const STAR_SILHOUETTE_ALPHA = 0.35; // прозрачность силуэта
export const STAR_SILHOUETTE_EDGE_ALPHA = 0.6; // прозрачность контура силуэта
export const STAR_SPARK_COLOR = 0xfde68a; // цвет искр-полосок (amber-200)
export const STAR_SPARK_SIZE = { w: 4, h: 14 }; // размер искры-полоски, px
export const STAR_SPARK_COUNT_BRIGHT = 14; // искр при первом касании звезды
export const STAR_SPARK_COUNT_DIM = 6; // искр при повторном касании уже собранной
export const STAR_SPARK_LIFETIME = 420; // мс жизни искры
export const STAR_SPARK_MIN_DIST = 28; // px — минимальный разлёт искры
export const STAR_SPARK_MAX_DIST = 64; // px — максимальный разлёт искры
export const STAR_LEVITATE_MS = 1600; // период левитации (масштаб туда-обратно)
export const STAR_LEVITATE_SCALE = 0.12; // амплитуда левитации (доля масштаба)
export const STAR_POP_IN_MS = 280; // длительность появления scale 0→1, мс
export const STAR_PULSE_MS = 260; // длительность пульса при повторном касании, мс
export const STAR_PULSE_SCALE = 1.3; // масштаб в пике пульса
// Мелкие звёзды: плитки экрана выбора уровней
export const STAR_TILE_RADIUS = 12; // px — радиус звезды
export const STAR_TILE_INNER_RADIUS = 5; // px — впадина между лучами
export const STAR_TILE_SPACING = 34; // px — шаг между звёздами в ряду
export const STAR_TILE_UNCOLLECTED_COLOR = 0x94a3b8; // обводка несобранной (slate-400)
// Полупрозрачная подложка под собранной звездой — чтобы ряд читался поверх игрового поля.
export const STAR_TILE_BG_COLOR = 0x0f172a; // цвет подложки (slate-900, как фон заголовков)
export const STAR_TILE_BG_ALPHA = 0.55; // прозрачность подложки
export const STAR_TILE_BG_PADDING = 4; // px — подложка шире звезды на этот отступ

// --- Match-3 (текущий геймплей) ---
// Палитра цветных мячей: цвет k-го сброшенного мяча = палитра[k % число цветов].
// Полная палитра из шести цветов; на каждом уровне играет лишь её часть —
// сколько именно, задаёт MATCH3_LEVEL_COLORS.
export const MATCH3_PALETTE = [0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b, 0xa855f7, 0x06b6d4];
// Сколько цветов палитры играет на уровне (индекс — номер уровня, 0-based):
// уровни 1–3 — 3 цвета (как раньше), 4–6 — 4, 7–9 — 5, 10–12 — 6.
// Чем больше цветов, тем труднее собрать группу 3+ — плавный рост сложности.
export const MATCH3_LEVEL_COLORS = [3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6];
// С какого уровня (0-based индекс в LEVELS) стартовые мячи в стакане и цвет
// сбрасываемого мяча выбираются случайно. Уровни 1–4 (индексы 0–3) остаются
// предсказуемыми (ровная сетка и цвет по кругу), уровень 5 и далее — случайно.
export const MATCH3_RANDOM_FROM_LEVEL = 4;
// Цветные мячи заметно крупнее баскетбольного (BALL_RADIUS = 18), чтобы
// не пролезать в зазор воронки и в кольцо (диаметр 52 против зазора 44).
export const COLOR_BALL_RADIUS = 26;
export const COLOR_BALL_RESTITUTION = 0.5;
export const COLOR_BALL_FRICTION = 0.6;
export const MATCH3_MIN_MATCH = 3; // минимум мячей одного цвета в группе для match (3+)
export const MATCH3_HIGHLIGHT_MS = 1000; // подсветка перед исчезновением, мс
export const MATCH3_INITIAL_BALLS = 8; // стартовое число цветных мячей в стакане
// Сколько цветных мячей уже лежит в стакане на старте уровня (индекс — номер
// уровня, 0-based). Уровни 1–4 — как раньше (8); с 5-го число растёт, а с 6-го
// заметно больше: чем позже уровень, тем плотнее стакан (ёмкость ~24 мяча).
// Сверх массива — MATCH3_INITIAL_BALLS.
export const MATCH3_LEVEL_BALLS = [8, 8, 8, 8, 10, 16, 18, 20, 21, 22, 23, 24];
export const MATCH3_FUNNEL_GAP = 44; // зазор воронки = внутренний проём кольца
// Стакан отцентрирован по горизонтали: центр (310+650)/2 = 480 = GAME_WIDTH/2.
export const MATCH3_CUP_LEFT_X = 310; // левая внутренняя стенка стакана
export const MATCH3_CUP_RIGHT_X = 650; // правая внутренняя стенка стакана
export const MATCH3_CUP_TOP_Y = 140; // верхняя кромка стакана (открыт сверху); опущена ниже
export const MATCH3_CUP_FUNNEL_Y = 380; // низ прямых стен стакана, начало воронки
export const MATCH3_CUP_WALL_THICKNESS = 14; // толщина стен стакана и воронки
// Портрет: желаемая видимая ширина мира (px). В портретной ориентации камера
// приближается так, чтобы стакан (340 px) занимал ~68% ширины экрана, оставляя по
// бокам запас, куда уверенно помещается мяч-прицел. В ландшафте игнорируется (FIT).
export const MATCH3_PORTRAIT_VIEW_WIDTH = 500;

// --- UI-экраны (меню, выбор уровней, оверлеи): адаптация под телефон ---
// Портрет: желаемая видимая ширина мира (px). Камера UI-сцен приближается так,
// чтобы кнопки и панели были крупными и удобными для пальца, а не мелкими, как
// при обычном FIT узкого портретного окна. В ландшафте не применяется (обычный FIT).
export const UI_PORTRAIT_VIEW_WIDTH = 500;

export const MATCH3_HOOP_RING_X = 480; // центр кольца = центр зазора = центр стакана
// Верх тоннеля: здесь воронка стакана сходится в узкий зазор (MATCH3_FUNNEL_GAP).
// Отсюда к корзине идёт вертикальный тоннель из стенок.
export const MATCH3_TUNNEL_TOP_Y = 460;
// Верхняя кромка кольца (корзины). Стоит ниже тоннеля, поэтому зазор воронки
// (44) уже диаметра цветного мяча (52): цветные мячи упираются в стенки тоннеля
// и не проваливаются в корзину — это хорошо видно игроку.
export const MATCH3_HOOP_RING_Y = 515;
export const MATCH3_HOOP_HALF_SIZE = 28; // половина ширины кольца
export const MATCH3_HOOP_BAR = 6; // толщина брусков кольца
// y мяча-прицела над стаканом: выше верхней кромки стакана (140), ниже потолка.
export const MATCH3_AIM_Y = 90;
export const MATCH3_PARTICLE_COUNT = 14; // число частиц при исчезновении мяча
export const MATCH3_PARTICLE_LIFETIME = 500; // время жизни частиц, мс
export const MATCH3_PARTICLE_RADIUS = 4; // радиус частицы-кружка, px

// --- Match-3: возврат улетевших мячей и сжатие сброшенных ---
// Мяч, улетевший ниже этого отступа за нижний край экрана, возвращается, px.
export const MATCH3_RESPAWN_MARGIN = 40;
// Задержка перед возвратом улетевшего мяча, мс.
export const MATCH3_RESPAWN_DELAY_MS = 2000;
// Высота, с которой возвращённый мяч стартует над стаканом (над экраном), px.
export const MATCH3_RESPAWN_SPAWN_Y = -40;
// Скорость, с которой возвращённый мяч входит в стакан, px/s.
export const MATCH3_RESPAWN_SPEED = 1400;
// Порог скорости, ниже которого «недавно брошенный» мяч считается почти
// остановившимся, px/s. Пока скорость выше — мяч сжимается при ударах.
export const MATCH3_SETTLE_SPEED = 40;
// Сколько мяч должен пробыть почти неподвижным, чтобы «успокоиться» и перестать
// сжиматься при ударах, мс.
export const MATCH3_SETTLE_MS = 250;

// --- Match-3: спуск мяча-прицела ---
// Стартовая высота мяча-прицела при спуске сверху (над экраном), px.
export const MATCH3_AIM_SPAWN_Y = -30;
// Длительность спуска мяча-прицела к линии прицела, мс.
export const MATCH3_AIM_DESCENT_MS = 450;
// Шаг смещения мяча-прицела за одно нажатие влево/вправо на пульте, px.
export const MATCH3_AIM_STEP = 56;

// --- Управление на телефоне: тап и свайп вниз ---
// Короткий тап по экрану бросает мяч. Тапом считается нажатие не дольше
// TOUCH_TAP_MAX_MS и со смещением пальца не больше TOUCH_TAP_MAX_MOVE (px).
export const TOUCH_TAP_MAX_MS = 250;
export const TOUCH_TAP_MAX_MOVE = 14;
// Быстрый короткий свайп вниз тоже бросает мяч — срабатывает ещё пока палец
// на экране. Свайпом считаем движение вниз не меньше TOUCH_SWIPE_MIN_DISTANCE
// (px) за время не дольше TOUCH_SWIPE_MAX_MS (мс) со скоростью не меньше
// TOUCH_SWIPE_MIN_SPEED (px/мс, т.е. 0.5 px/мс = 500 px/s).
export const TOUCH_SWIPE_MIN_DISTANCE = 30;
export const TOUCH_SWIPE_MAX_MS = 350;
export const TOUCH_SWIPE_MIN_SPEED = 0.5;
// Порог сдвига пальца по горизонтали, после которого мяч-прицел начинает
// следовать за пальцем. Пока сдвиг меньше — жест считается тапом, прицел стоит
// на месте, а бросок происходит на текущем положении мяча.
export const TOUCH_DRAG_MIN_DISTANCE = 12;

// Допуск «близости» мячей одного цвета, px: мячи считаются соединёнными,
// если расстояние между центрами ≤ r1 + r2 + допуск. При COLOR_BALL_RADIUS = 26
// диаметр 52; допуск 8 px ≈ 15% радиуса — прощает мелкие зазоры между
// покоящимися мячами, не склеивая далёкие. Значение фиксировано (без UI).
export const MATCH3_CLOSE_TOLERANCE = 8;

// --- Match-3: визуализация «близости» (соединительные линии) ---
// Ширина цветной линии между близкими мячами, px. Было (2*r)/3 ≈ 17;
// теперь r = 26 — в 1.5 раза шире, линия заметнее в зазорах между мячами.
export const MATCH3_LINK_WIDTH = COLOR_BALL_RADIUS;
// Тёмная окантовка вокруг линии: на сколько шире и насколько темнее цвет мяча.
// Окантовка даёт контраст — линия читается и на светлых мячах, и на фоне.
export const MATCH3_LINK_HALO_EXTRA = 8;
export const MATCH3_LINK_HALO_DARKEN = 0.45;

// --- Экран выбора уровней: змейка из шаров ---
export const LEVEL_BALL_RADIUS = 30; // px — радиус шара-уровня
// Палитра шаров уровней: цвет k-го уровня = LEVEL_BALL_COLORS[k % длина].
export const LEVEL_BALL_COLORS = [0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b, 0xa855f7, 0x06b6d4];
export const LEVEL_BALL_TUTORIAL_COLOR = 0x14b8a6; // цвет шара «Обучение» (teal-500)
export const LEVEL_BALL_LOCKED_COLOR = 0x1e293b; // закрытый шар (slate-800)
export const LEVEL_BALL_LOCKED_ALPHA = 0.5; // прозрачность закрытого шара
export const LEVEL_BALL_NUMBER_COLOR = '#ffffff'; // цвет номера на шаре
export const LEVEL_BALL_NUMBER_STROKE = '#0f172a'; // обводка номера (для читаемости)
export const LEVEL_BALL_NUMBER_SIZE = 24; // px — размер цифры на шаре
export const LEVEL_BALL_TUTORIAL_MARK = '?'; // метка на шаре «Обучение»
export const LEVEL_BALL_HOVER_SCALE = 1.08; // увеличение шара под курсором
// Синус-кривая, по которой раскладываются шары змейки.
export const LEVEL_SNAKE_MARGIN_X = 70; // отступ крайних шаров от краёв экрана
export const LEVEL_SNAKE_CENTER_Y = 310; // базовая линия по вертикали
export const LEVEL_SNAKE_AMPLITUDE = 100; // амплитуда волны
export const LEVEL_SNAKE_WAVES = 2; // число волн на всю ширину

// --- Конфети при победе (вылетает из корзины) ---
export const CONFETTI_COUNT = 44; // число частиц
export const CONFETTI_LIFETIME = 1400; // мс — время жизни конфети
export const CONFETTI_SPEED_MIN = 140; // px/s — минимальная скорость разлёта
export const CONFETTI_SPEED_MAX = 460; // px/s — максимальная скорость разлёта
export const CONFETTI_COLORS = [0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b, 0xa855f7, 0x06b6d4, 0xfacc15];
export const CONFETTI_GRAVITY_Y = 900; // px/s² — падение конфети вниз
export const CONFETTI_DELAY_MS = 900; // мс — пауза перед экраном «Уровень пройден»

// --- Снег на фоне (меню, выбор уровней, геймплей) ---
// Снежинки — простые белые кружки: падают вниз и одновременно покачиваются по
// горизонтали по синусоиде. Включение/выключение — чекбокс «Снег» в настройках.
export const SNOW_COUNT = 70; // число снежинок на экране
export const SNOW_MIN_RADIUS = 1.5; // px — радиус самой мелкой снежинки
export const SNOW_MAX_RADIUS = 3.5; // px — радиус самой крупной снежинки
export const SNOW_COLOR = 0xffffff; // цвет снежинки
export const SNOW_MIN_ALPHA = 0.35; // прозрачность мелких снежинок (дальний план)
export const SNOW_MAX_ALPHA = 0.9; // прозрачность крупных снежинок (ближний план)
export const SNOW_FALL_SPEED_MIN = 30; // px/s — минимальная скорость падения
export const SNOW_FALL_SPEED_MAX = 90; // px/s — максимальная скорость падения
export const SNOW_DRIFT_AMPLITUDE_MIN = 6; // px — минимальная амплитуда покачивания
export const SNOW_DRIFT_AMPLITUDE_MAX = 22; // px — максимальная амплитуда покачивания
export const SNOW_DRIFT_SPEED_MIN = 0.5; // рад/с — минимальная скорость покачивания
export const SNOW_DRIFT_SPEED_MAX = 1.6; // рад/с — максимальная скорость покачивания

// Типы уровней (ControlZone, HoopConfig, WallConfig, LevelConfig) и массив LEVELS
// живут в levels.ts — здесь только числовые параметры физики и геометрии.
