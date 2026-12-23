/**
 * Настраиваемые параметры игры «Баскетбольный мяч».
 * Все «магические числа» физики и геометрии собраны здесь,
 * чтобы баланс можно было менять в одном месте.
 */

export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 640;
export const FLOOR_Y = 560; // верхняя кромка пола

// --- Физика ---
export const GRAVITY_Y = 1; // гравитация Matter (scale 0.001) ≈ 1000 px/s²
export const BALL_RADIUS = 18;
export const BALL_RESTITUTION = 0.86; // упругость мяча (отскок) — как у настоящего баскетбольного
export const BALL_FRICTION = 0.8; // трение мяча о поверхности — как у мяча на паркете
export const BALL_FRICTION_AIR = 0.001; // сопротивление воздуха
export const WALL_RESTITUTION = 0.8; // упругость пола, стен и кольца
export const WALL_FRICTION = 0.5;

// --- Видимые стены арены ---
// Правило как у скинов мяча: контур — тот же цвет семьи, но на несколько ступеней темнее заливки.
export const WALL_COLOR = 0x334155; // заливка видимых стен (slate-700)
export const WALL_EDGE_COLOR = 0x020617; // контур стен (slate-950, темнее заливки)
export const WALL_VISUAL_THICKNESS = 10; // видимая толщина боковых стен и потолка, px
export const ZONE_COLOR = 0x0369a1; // контур зоны управления (sky-700, темнее заливки sky-400)
export const ZONE_ALPHA = 0.6;
export const BALL_RESTING_THRESH = 0.5; // порог скорости (px/тик), ниже которого Matter не отскакивает (default: 4)

// --- Скорость мяча ---
export const MAX_SPEED = 1200; // px/s — мягкий предел скорости мяча
// Matter хранит скорость в px за 1/60с; чтобы задать px/s, делим на 60.
export const MATTER_VELOCITY_SCALE = 1 / 60;

// --- Визуальное сжатие мяча при ударах ---
export const BALL_SQUASH_MAX = 0.9; // максимальная деформация (доля от размера)
export const BALL_SQUASH_MS = 200; // длительность сжатия, мс
export const BALL_SQUASH_SPEED = 2000; // px/s — скорость удара, при которой сжатие полное

// --- Рогатка ---
export const GRAB_RADIUS = BALL_RADIUS + 14; // радиус захвата мяча курсором
export const MAX_DRAG = 170; // px — длина оттяжки для полной силы броска
export const MAX_LAUNCH_SPEED = 1100; // px/s — скорость броска при полной оттяжке

// --- Рогатка: резинка и кулак ---
export const BAND_FORK_OFFSET = 28; // отступ краёв рогатки от мяча, px (больше радиуса мяча)
export const BAND_WIDTH = 5; // толщина резинки, px
// Кулак — спрайт public/fist.png: ширина на экране, высота пропорциональна текстуре.
export const FIST_SIZE = 34; // px; половина = 17
// Отступ крепления резинки от центра кулака: 13 + радиус закруглённого конца
// резинки 2.5 = 15.5 < 17 — концы резинки прячутся за спрайтом кулака.
export const FIST_GRIP = 13;
export const LAUNCH_ANIM_MS = 130; // анимация удара резинки по мячу перед запуском, мс (<200)

// --- Фаза 2 ---
export const PHASE2_GRAVITY_SCALE = 3; // во сколько раз уменьшается гравитация в фазе 2
export const HOOP_ROTATION_SPEED = 0.5; // рад/с — скорость вращения кольца вокруг центра в фазе 2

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
// Мелкие звёзды: плитки экрана выбора уровней и экран победы
export const STAR_TILE_RADIUS = 12; // px — радиус звезды
export const STAR_TILE_INNER_RADIUS = 5; // px — впадина между лучами
export const STAR_TILE_SPACING = 34; // px — шаг между звёздами в ряду
export const STAR_TILE_UNCOLLECTED_COLOR = 0x94a3b8; // обводка несобранной (slate-400)
// Полупрозрачная подложка под собранной звездой — чтобы ряд читался поверх игрового поля.
export const STAR_TILE_BG_COLOR = 0x0f172a; // цвет подложки (slate-900, как фон заголовков)
export const STAR_TILE_BG_ALPHA = 0.55; // прозрачность подложки
export const STAR_TILE_BG_PADDING = 4; // px — подложка шире звезды на этот отступ
export const WIN_STARS_OFFSET_Y = 46; // px — отступ ряда звёзд победного экрана от заголовка
export const WIN_STARS_TEXT_OFFSET_Y = 28; // px — отступ текста «N/M» под рядом звёзд

// --- Match-3 (экспериментальный геймплей, ветка match-3-test) ---
// Палитра цветных мячей: цвет k-го сброшенного мяча = палитра[k % длина].
// Только три цвета — этого достаточно для группировок 3+.
export const MATCH3_PALETTE = [0xef4444, 0x22c55e, 0x3b82f6];
// Цветные мячи заметно крупнее баскетбольного (BALL_RADIUS = 18), чтобы
// не пролезать в зазор воронки и в кольцо (диаметр 52 против зазора 44).
export const COLOR_BALL_RADIUS = 26;
export const COLOR_BALL_RESTITUTION = 0.5;
export const COLOR_BALL_FRICTION = 0.6;
export const MATCH3_MIN_MATCH = 3; // минимум мячей одного цвета в группе для match (3+)
export const MATCH3_HIGHLIGHT_MS = 1000; // подсветка перед исчезновением, мс
export const MATCH3_INITIAL_BALLS = 8; // стартовое число цветных мячей в стакане
export const MATCH3_FUNNEL_GAP = 44; // зазор воронки = внутренний проём кольца
// Стакан отцентрирован по горизонтали: центр (310+650)/2 = 480 = GAME_WIDTH/2.
export const MATCH3_CUP_LEFT_X = 310; // левая внутренняя стенка стакана
export const MATCH3_CUP_RIGHT_X = 650; // правая внутренняя стенка стакана
export const MATCH3_CUP_TOP_Y = 140; // верхняя кромка стакана (открыт сверху); опущена ниже
export const MATCH3_CUP_FUNNEL_Y = 380; // низ прямых стен стакана, начало воронки
export const MATCH3_CUP_WALL_THICKNESS = 14; // толщина стен стакана и воронки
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

// Допуск «близости» мячей одного цвета, px: мячи считаются соединёнными,
// если расстояние между центрами ≤ r1 + r2 + допуск. Значение читается сценой
// каждый кадр, поэтому его можно менять в рантайме (UI-слайдер). При
// COLOR_BALL_RADIUS = 26 диаметр 52; допуск 8 px ≈ 15% радиуса — прощает
// мелкие зазоры между покоящимися мячами, не склеивая далёкие.
export let MATCH3_CLOSE_TOLERANCE = 8;
/** Границы допуска для UI-слайдера, px (переиспользуются слайдером). */
export const MATCH3_CLOSE_TOLERANCE_MIN = 0;
export const MATCH3_CLOSE_TOLERANCE_MAX = 40;

/** Задаёт допуск близости с ограничением по диапазону [MIN, MAX]. */
export function setMatch3CloseTolerance(value: number): void {
  MATCH3_CLOSE_TOLERANCE = Math.min(
    MATCH3_CLOSE_TOLERANCE_MAX,
    Math.max(MATCH3_CLOSE_TOLERANCE_MIN, value),
  );
}

// Типы уровней (ControlZone, HoopConfig, WallConfig, LevelConfig) и массив LEVELS
// живут в levels.ts — здесь только числовые параметры физики и геометрии.