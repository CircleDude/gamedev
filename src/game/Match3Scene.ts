import Phaser from 'phaser';
import { ColorBall } from './ColorBall';
import { Hoop } from './Hoop';
import { MenuButton } from './ui/MenuButton';
import {
  BALL_SKINS,
  ensureBallTexture,
  ensureSolidBallTexture,
  getBallSkin,
  initBallSkinRegistry,
} from './ballSkins';
import {
  BALL_RADIUS,
  BALL_RESTING_THRESH,
  COLOR_BALL_RADIUS,
  CONFETTI_COLORS,
  CONFETTI_COUNT,
  CONFETTI_DELAY_MS,
  CONFETTI_GRAVITY_Y,
  CONFETTI_LIFETIME,
  CONFETTI_SPEED_MAX,
  CONFETTI_SPEED_MIN,
  GAME_HEIGHT,
  GAME_WIDTH,
  GRAVITY_Y,
  MATCH3_AIM_DESCENT_MS,
  MATCH3_AIM_SPAWN_Y,
  MATCH3_AIM_STEP,
  MATCH3_AIM_Y,
  MATCH3_CLOSE_TOLERANCE,
  MATCH3_CUP_FUNNEL_Y,
  MATCH3_CUP_LEFT_X,
  MATCH3_CUP_RIGHT_X,
  MATCH3_CUP_TOP_Y,
  MATCH3_CUP_WALL_THICKNESS,
  MATCH3_FUNNEL_GAP,
  MATCH3_HIGHLIGHT_MS,
  MATCH3_HOOP_BAR,
  MATCH3_HOOP_HALF_SIZE,
  MATCH3_HOOP_RING_X,
  MATCH3_HOOP_RING_Y,
  MATCH3_INITIAL_BALLS,
  MATCH3_LEVEL_BALLS,
  MATCH3_LEVEL_COLORS,
  MATCH3_LINK_HALO_DARKEN,
  MATCH3_LINK_HALO_EXTRA,
  MATCH3_LINK_WIDTH,
  MATCH3_MIN_MATCH,
  MATCH3_PALETTE,
  MATCH3_PARTICLE_COUNT,
  MATCH3_PARTICLE_LIFETIME,
  MATCH3_PARTICLE_RADIUS,
  MATCH3_PORTRAIT_VIEW_WIDTH,
  MATCH3_RANDOM_FROM_LEVEL,
  MATCH3_RESPAWN_DELAY_MS,
  MATCH3_RESPAWN_MARGIN,
  MATCH3_RESPAWN_SPAWN_Y,
  MATCH3_RESPAWN_SPEED,
  MATCH3_TUNNEL_TOP_Y,
  MATTER_VELOCITY_SCALE,
  TOUCH_DRAG_MIN_DISTANCE,
  TOUCH_SWIPE_MAX_MS,
  TOUCH_SWIPE_MIN_DISTANCE,
  TOUCH_SWIPE_MIN_SPEED,
  TOUCH_TAP_MAX_MOVE,
  TOUCH_TAP_MAX_MS,
  WALL_COLOR,
  WALL_EDGE_COLOR,
  WALL_FRICTION,
  WALL_RESTITUTION,
} from './constants';
import { LEVELS, TUTORIAL_STAGES, type HoopConfig, type TutorialStageConfig } from './levels';
import { disableMatterAutoUpdate, setRestingThresh, stepMatterWorld } from './matterStep';
import { loadProgress, markLevelCompleted, markTutorialCompleted, setLastLevel } from './storage';
import { startRun, track } from './analytics';
import { createSnow } from './snow';
import { fitWorldCamera, visibleWorldBounds } from './viewport';
import { onRemoteAction, type RemoteAction } from './sber';

/** Кольцо под тоннелем: зазор воронки совпадает с внутренним проёмом кольца. */
const MATCH3_HOOP: HoopConfig = {
  ringX: MATCH3_HOOP_RING_X,
  ringY: MATCH3_HOOP_RING_Y,
  halfSize: MATCH3_HOOP_HALF_SIZE,
  barThickness: MATCH3_HOOP_BAR,
};

/** Число колонок в стартовой сетке цветных мячей (остальное — ряды). */
const MATCH3_COLUMNS = 4;
/** Число колонок случайного наполнения стакана (уровни после 4-го). */
const MATCH3_RANDOM_COLUMNS = 6;
/** Зазор между мячами стартовой сетки, px. */
const MATCH3_SPAWN_GAP = 4;

/** Экранная кнопка паузы — нужна на телефоне, где нет клавиш Esc/P. */
const PAUSE_BUTTON_LABEL = 'Пауза';
const PAUSE_BUTTON_WIDTH = 108;
const PAUSE_BUTTON_HEIGHT = 44;
const PAUSE_BUTTON_MARGIN = 16;

/** Отступ подсказки внизу от нижнего края видимой области, px. */
const HINT_BOTTOM_MARGIN = 18;
/** Боковой отступ подсказки от краёв видимой области (для переноса), px. */
const HINT_SIDE_MARGIN = 16;
/** Отступ мяча-прицела от краёв видимой области, px: чтобы мяч не липнул к краю. */
const AIM_EDGE_MARGIN = 16;

/** Фаза геймплея: сначала баскетбольный бросок, затем цветные. */
type Match3Phase = 'basketball' | 'color';

/**
 * Экспериментальная сцена match-3 на существующей физике Matter.
 *
 * Композиция готовых модулей: границы арены (arena.ts), существующий Hoop,
 * ручной шаг физики (matterStep.ts), цветные мячи ColorBall. По центру экрана —
 * «стакан» с воронкой на дне, наполненный цветными мячами. Над стаканом
 * висит мяч-прицел: он следует за курсором по горизонтали в пределах ширины
 * стакана и падает вниз по пробелу или ЛКМ. Близкие мячи одного цвета (3+)
 * подсвечиваются и исчезают.
 *
 * Старые сцены (меню, уровни) не удалены — они просто не автостартуют,
 * т.к. Match3Scene поставлена первой в config.ts.
 */
export class Match3Scene extends Phaser.Scene {
  private phase: Match3Phase = 'basketball';
  private hoop!: Hoop;

  /** Уровень, запущенный в этой сессии (индекс в LEVELS). */
  private levelIndex = 0;
  /** Номер ступени обучения или null, если это обычный уровень. */
  private tutorialStage: number | null = null;
  /** Конфиг текущей ступени обучения (стартовые мячи и разрешённые цвета). */
  private tutorialConfig: TutorialStageConfig | null = null;
  /** Разрешённые цвета броска в обучении или null (без ограничений). */
  private tutorialAllowedColors: number[] | null = null;
  /** Победа уже засчитана — ввод и повторная проверка отключаются. */
  private won = false;

  // Аналитика попытки (см. docs/ANALYTICS_PLAN.md).
  /** Число бросков за попытку. */
  private throwCount = 0;
  /** Число собранных групп (матчей 3+) за попытку. */
  private matchCount = 0;
  /** Момент старта попытки (scene.now) — для duration_sec. */
  private runStartedAt = 0;
  /** Первый бросок уже отправлен в аналитику. */
  private firstThrowTracked = false;
  /** Переход к цветной фазе уже отправлен. */
  private colorPhaseTracked = false;
  /** Первый матч уже отправлен. */
  private firstMatchTracked = false;
  /** Итог попытки уже отправлен (game_over не дублируем). */
  private runEnded = false;

  /** Цветные мячи стакана (участники match-3). */
  private liveBalls: ColorBall[] = [];
  /** Свободные баскетбольные мячи (только физика; вне match-3). */
  private freeBasketballs: ColorBall[] = [];

  /** Карта тело → цветной мяч (по id тела Matter). */
  private bodyMap = new Map<number, ColorBall>();
  /** Рёбра «близости» между цветными мячами (id тел); перестраиваются за кадр. */
  private adjacency = new Map<number, Set<number>>();
  /** Дедлайны исчезновения помеченных мячей (id тела → время scene.now). */
  private pendingRemoval = new Map<number, number>();
  /** Мячи, улетевшие за экран и ожидающие возврата (мяч → время возврата, scene.now). */
  private respawnQueue = new Map<ColorBall, number>();

  private colorThrowIndex = 0;
  /** Сколько цветов палитры играет на текущем уровне (3–6, см. MATCH3_LEVEL_COLORS). */
  private activeColorCount = MATCH3_PALETTE.length;
  /** Случайный режим (уровни после 4-го): случайные стартовые мячи и цвет броска. */
  private randomBalls = false;
  /** Сколько цветных мячей лежит в стакане на старте уровня (см. MATCH3_LEVEL_BALLS). */
  private initialBallCount = MATCH3_INITIAL_BALLS;
  private basketballTextureKey = '';
  private highlightTextureKey = '';
  private particleTextureKey = '';
  private colorTextureKeys: string[] = [];

  /** Мяч-прицел над стаканом: визуальный образ следующего мяча. */
  private aimImage!: Phaser.GameObjects.Image;
  /** Текущий x мяча-прицела (следует за курсором в пределах экрана). */
  private aimX = 0;
  /** Текущий y мяча-прицела: опускается сверху к линии прицела. */
  private aimY = MATCH3_AIM_Y;
  /** Прогресс спуска мяча-прицела, мс. */
  private aimDescentElapsed = 0;
  /** Идёт ли сейчас спуск мяча-прицела. */
  private aimDescending = false;
  /** Радиус следующего мяча (зависит от фазы). */
  private aimRadius = BALL_RADIUS;
  /** Цвет, показанный на мяче-прицеле; при сбросе используется именно он. */
  private aimColorIndex = 0;
  /** Прицел ведётся пультом (влево/вправо) — перестаёт следовать за указателем. */
  private remoteAimActive = false;

  /** Слой соединительных линий близких мячей одного цвета (перерисовка за кадр). */
  private matchLines!: Phaser.GameObjects.Graphics;

  /** Экранная кнопка паузы (для тач-устройств, где нет клавиш Esc/P). */
  private pauseButton?: MenuButton;
  /** Кнопки экрана завершения — для навигации пультом (см. onRemote). */
  private readonly resultButtons: MenuButton[] = [];
  private resultFocusIndex = 0;
  /** Подсказка внизу экрана: позиционируется и переносится под видимую область. */
  private hintText?: Phaser.GameObjects.Text;

  // Состояние распознавания тапа/свайпа (управление на телефоне).
  /** Точка старта текущего касания в экранных координатах, px. */
  private gestureStartX = 0;
  private gestureStartY = 0;
  /** Время старта текущего касания (scene.time.now, мс). */
  private gestureStartTime = 0;
  /** Идёт ли сейчас отслеживаемое касание. */
  private gestureActive = false;
  /** Жест уже бросил мяч (свайп) — на отпускании повторно не бросаем. */
  private gestureFired = false;
  /** Указатель, ведущий текущий жест (мышь или палец); null — жеста нет. */
  private gesturePointer: Phaser.Input.Pointer | null = null;
  /** Палец ушёл в сторону дальше порога — прицел следует за пальцем. */
  private touchDragging = false;
  /** Смещение мяча относительно пальца (мир, px) — для относительного ведения. */
  private touchDragOffsetX = 0;

  // Обработчики ввода хранятся ссылками, чтобы снять их при shutdown сцены.
  /**
   * Начало касания: запоминаем точку и время, но мяч пока не бросаем. Бросок
   * происходит на отпускании (короткий тап, см. onPointerUp) или касанием вторым
   * пальцем (см. ниже). Так первый палец можно непрерывно вести влево-вправо,
   * не отпуская, и бросать вторым пальцем.
   */
  private readonly onPointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.won) return;
    // Правый клик мышью не бросает мяч (левая кнопка и тач — бросают).
    if (pointer.rightButtonDown()) return;
    // Тап по кнопке паузы не должен заодно сбрасывать мяч (см. createPauseButton).
    if (this.pauseButton?.contains(pointer.worldX, pointer.worldY)) return;
    // Второй палец на экране, пока первый ведёт мяч, — бросок (мультитач).
    // Работает многократно: пока первый палец на экране, каждое касание вторым
    // пальцем бросает текущий мяч-прицел.
    if (this.gestureActive && pointer.wasTouch && pointer !== this.gesturePointer) {
      this.gestureFired = true;
      this.dropAimBall();
      return;
    }
    // Жест уже идёт другим указателем — новый не начинаем.
    if (this.gestureActive) return;
    this.gestureStartX = pointer.x;
    this.gestureStartY = pointer.y;
    this.gestureStartTime = this.time.now;
    this.gestureActive = true;
    this.gestureFired = false;
    this.gesturePointer = pointer;
    this.touchDragging = false;
  };

  /**
   * Движение указателя по экрану. На телефоне прицел следует за пальцем лишь
   * после заметного сдвига в сторону (порог TOUCH_DRAG_MIN_DISTANCE): лёгкий тап
   * не должен дёргать мяч (см. updateAimPosition). Свайпов на телефоне нет —
   * бросок делается тапом или вторым пальцем. На ПК (мышь) поведение прежнее:
   * быстрый свайп вниз бросает мяч ещё до отпускания кнопки.
   */
  private readonly onPointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (!this.gestureActive) return;
    // Мяч двигает только тот указатель, который начал жест.
    if (this.gesturePointer && pointer !== this.gesturePointer) return;
    if (!pointer.isDown) return;
    // Телефон: ведение пальцем после порога сдвига. Свайп вниз убран.
    if (pointer.wasTouch) {
      if (!this.touchDragging) {
        const dx = pointer.x - this.gestureStartX;
        if (Math.abs(dx) >= TOUCH_DRAG_MIN_DISTANCE) {
          // Запоминаем смещение мяча относительно пальца, чтобы мяч повторял
          // движение пальца, а не вставал ровно под ним (см. updateAimPosition).
          const view = visibleWorldBounds(this);
          const pointerWorldX = view.x + pointer.x / this.cameras.main.zoomX;
          this.touchDragOffsetX = this.aimX - pointerWorldX;
          this.touchDragging = true;
        }
      }
      return;
    }
    // ПК (мышь): быстрый свайп вниз бросает мяч (как раньше).
    if (this.gestureFired) return;
    const dy = pointer.y - this.gestureStartY;
    if (dy < TOUCH_SWIPE_MIN_DISTANCE) return;
    const dt = this.time.now - this.gestureStartTime;
    if (dt > TOUCH_SWIPE_MAX_MS) return;
    if (dy / Math.max(dt, 1) < TOUCH_SWIPE_MIN_SPEED) return;
    this.gestureFired = true;
    this.dropAimBall();
  };

  /**
   * Отпускание пальца: короткий тап без сдвига бросает мяч на текущем месте.
   * Если мяч уже брошен в этом жесте (вторым пальцем, gestureFired), повторно
   * не бросаем.
   */
  private readonly onPointerUp = (pointer: Phaser.Input.Pointer): void => {
    if (!this.gestureActive) return;
    // Отпускание «чужого» указателя (например, второго пальца) жест не завершает.
    if (this.gesturePointer && pointer !== this.gesturePointer) return;
    this.gestureActive = false;
    this.gesturePointer = null;
    this.touchDragging = false;
    if (this.gestureFired) return;
    const dt = this.time.now - this.gestureStartTime;
    const moved = Phaser.Math.Distance.Between(
      pointer.x,
      pointer.y,
      this.gestureStartX,
      this.gestureStartY,
    );
    // Короткий тап/клик без сдвига бросает мяч на текущем месте прицела.
    if (dt <= TOUCH_TAP_MAX_MS && moved <= TOUCH_TAP_MAX_MOVE) {
      this.dropAimBall();
    }
  };
  /** Пробел — сбросить мяч-прицел в стакан. */
  private readonly onDropKey = (): void => this.dropAimBall();

  /**
   * Esc или P — поставить игру на паузу: текущая сцена замирает (update и
   * физика останавливаются), поверх неё открывается PauseOverlayScene с
   * кнопками «Продолжить» и «Главное меню».
   */
  private readonly onPause = (): void => {
    if (this.won) return;
    this.scene.pause();
    this.scene.launch('PauseOverlayScene');
  };

  constructor() {
    super('Match3Scene');
  }

  create(): void {
    // Мир центрируется в окне браузера (холст занимает всё окно). В портрете
    // камера приближается, чтобы стакан занимал почти всю ширину экрана.
    fitWorldCamera(this, MATCH3_PORTRAIT_VIEW_WIDTH);

    // Падающий снег на фоне — за игровым полем (низкий depth, см. snow.ts).
    createSnow(this);

    // Сцена может перезапускаться — сбрасываем состояние.
    this.phase = 'basketball';
    this.colorThrowIndex = 0;
    this.liveBalls = [];
    this.freeBasketballs = [];
    this.bodyMap = new Map();
    this.adjacency = new Map();
    this.pendingRemoval = new Map();
    this.respawnQueue = new Map();
    // Сцена переиспользуется — сбрасываем состояние навигации пультом.
    this.resultButtons.length = 0;
    this.resultFocusIndex = 0;
    this.remoteAimActive = false;

    // Уровень/ступень обучения задаёт меню или выбор уровней. Если не задано ничего
    // (первый запуск игры) — ведём в обучение, а после его прохождения — на последний уровень.
    this.won = false;
    const progress = loadProgress();
    const explicitStage = this.registry.get('tutorialStage') as number | undefined;
    const explicitLevel = this.registry.get('level') as number | undefined;
    if (typeof explicitStage !== 'number' && explicitLevel === undefined) {
      if (!progress.tutorialDone) {
        this.registry.set('tutorialStage', 0);
      } else {
        this.registry.set('level', progress.last);
      }
    }
    this.levelIndex = (this.registry.get('level') as number | undefined) ?? 0;
    const stage = this.registry.get('tutorialStage') as number | undefined;
    this.tutorialStage = typeof stage === 'number' ? stage : null;
    this.tutorialConfig =
      this.tutorialStage !== null ? TUTORIAL_STAGES[this.tutorialStage] ?? null : null;
    this.tutorialAllowedColors = this.tutorialConfig ? this.tutorialConfig.allowedColors : null;
    // Число цветов растёт с прогрессом (3 → 4 → 5 → 6), см. MATCH3_LEVEL_COLORS.
    this.activeColorCount = MATCH3_LEVEL_COLORS[this.levelIndex] ?? MATCH3_PALETTE.length;
    // Уровни после 4-го (индекс >= 4) наполняются случайно: и стартовые мячи
    // в стакане, и цвет сбрасываемого мяча. Обучение и уровни 1–4 — как есть.
    this.randomBalls =
      this.tutorialStage === null && this.levelIndex >= MATCH3_RANDOM_FROM_LEVEL;
    // Число стартовых мячей растёт с уровнем (см. MATCH3_LEVEL_BALLS).
    this.initialBallCount = MATCH3_LEVEL_BALLS[this.levelIndex] ?? MATCH3_INITIAL_BALLS;
    if (this.tutorialStage === null) {
      setLastLevel(this.levelIndex);
    }

    // Старт попытки в аналитике: новый run_id и событие game_start.
    this.startAnalyticsRun();

    // Один Graphics-слой для соединительных линий близких мячей;
    // очищается и перерисовывается каждый кадр (см. updateCloseLinks).
    this.matchLines = this.add.graphics();
    this.matchLines.setDepth(-1);

    this.matter.world.setGravity(0, GRAVITY_Y);
    disableMatterAutoUpdate(this);
    setRestingThresh(BALL_RESTING_THRESH);
    // Границы арены в новом геймплее не нужны: мяч, улетевший за экран,
    // возвращается через задержку (см. processRespawns). Стенки стакана остаются.

    // Текстуры цветных мячей, подсветки и частиц (canvas, кэш по ключу).
    this.colorTextureKeys = MATCH3_PALETTE.map((color, index) =>
      ensureSolidBallTexture(this, `match3-color-${index}`, color, COLOR_BALL_RADIUS),
    );
    this.highlightTextureKey = ensureSolidBallTexture(
      this,
      'match3-highlight',
      0xffffff,
      COLOR_BALL_RADIUS,
    );
    this.particleTextureKey = ensureSolidBallTexture(
      this,
      'match3-particle',
      0xffffff,
      MATCH3_PARTICLE_RADIUS,
    );
    // Баскетбольный мяч (текстура скина) — для свободного мяча фазы basketball.
    // Сцена может стартовать первой, поэтому скин инициализируем здесь же.
    initBallSkinRegistry(this.registry);
    const skinId = (this.registry.get('ballSkin') as string | undefined) ?? BALL_SKINS[0].id;
    this.basketballTextureKey = ensureBallTexture(this, getBallSkin(skinId));

    this.buildCup();
    this.hoop = new Hoop(this, MATCH3_HOOP);
    this.hoop.reset();

    this.spawnInitialBalls();
    this.createAimBall();
    this.createHint();
    this.createPauseButton();
    this.setupInput();
  }

  update(_time: number, delta: number): void {
    stepMatterWorld(this, delta);
    for (const ball of this.liveBalls) {
      ball.update(delta);
    }
    for (const ball of this.freeBasketballs) {
      ball.update(delta);
    }
    this.processRespawns();
    this.updateAimPosition(delta);
    this.layoutPauseButton();
    this.layoutHint();
    this.hoop.update(delta);
    this.updateCloseLinks();
    this.processPendingRemovals();
    this.runMatchDetection();
    if (!this.won) this.checkWin();
  }

  // --- Стакан, воронка, кольцо ---

  private buildCup(): void {
    const t = MATCH3_CUP_WALL_THICKNESS;
    const cupLen = MATCH3_CUP_FUNNEL_Y - MATCH3_CUP_TOP_Y;
    const cupMidY = (MATCH3_CUP_TOP_Y + MATCH3_CUP_FUNNEL_Y) / 2;
    // Вертикальные стены: внутренние кромки на CUP_LEFT_X / CUP_RIGHT_X.
    this.addWallBody(MATCH3_CUP_LEFT_X - t / 2, cupMidY, t, cupLen);
    this.addWallBody(MATCH3_CUP_RIGHT_X + t / 2, cupMidY, t, cupLen);

    // Воронка: внутренние кромки от нижних углов стакана к зазору над тоннелем.
    const gapLeftX = MATCH3_HOOP_RING_X - MATCH3_FUNNEL_GAP / 2;
    const gapRightX = MATCH3_HOOP_RING_X + MATCH3_FUNNEL_GAP / 2;
    this.addFunnelWall(MATCH3_CUP_LEFT_X, MATCH3_CUP_FUNNEL_Y, gapLeftX, MATCH3_TUNNEL_TOP_Y, 1);
    this.addFunnelWall(MATCH3_CUP_RIGHT_X, MATCH3_CUP_FUNNEL_Y, gapRightX, MATCH3_TUNNEL_TOP_Y, -1);

    // Тоннель из стенок: вертикально от зазора воронки к верхней кромке корзины.
    const tunnelLen = MATCH3_HOOP_RING_Y - MATCH3_TUNNEL_TOP_Y;
    const tunnelMidY = (MATCH3_TUNNEL_TOP_Y + MATCH3_HOOP_RING_Y) / 2;
    this.addWallBody(gapLeftX - t / 2, tunnelMidY, t, tunnelLen);
    this.addWallBody(gapRightX + t / 2, tunnelMidY, t, tunnelLen);

    // Единый визуал стенок (рисуется поверх физики двумя цельными полотнами).
    this.drawCupWalls();
  }

  /** Вертикальное статическое тело стены (визуал рисуется целиком, см. drawCupWalls). */
  private addWallBody(cx: number, cy: number, w: number, h: number): void {
    const opts = { isStatic: true, restitution: WALL_RESTITUTION, friction: WALL_FRICTION };
    this.matter.add.rectangle(cx, cy, w, h, opts);
  }

  /**
   * Наклонная стена воронки: задаётся внутренней кромкой (ax,ay)→(bx,by),
   * тело смещается наружу (outward) на половину толщины, чтобы зазор между
   * внутренними кромками совпал с MATCH3_FUNNEL_GAP.
   */
  private addFunnelWall(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    outward: 1 | -1,
  ): void {
    const t = MATCH3_CUP_WALL_THICKNESS;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const ox = (-dy / len) * outward * (t / 2);
    const oy = (dx / len) * outward * (t / 2);
    this.addSlantedWallBody(ax + ox, ay + oy, bx + ox, by + oy, t);
  }

  /** Наклонное статическое тело стены по центральной линии (x1,y1)→(x2,y2). */
  private addSlantedWallBody(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness: number,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    // angle=0 — вертикальная стена (как WallConfig); отсюда наклон от вертикали.
    const angle = Math.atan2(-dx, dy);
    const opts = { isStatic: true, restitution: WALL_RESTITUTION, friction: WALL_FRICTION, angle };
    this.matter.add.rectangle(cx, cy, thickness, len, opts);
  }

  /**
   * Рисует стакан как два цельных полотна (левое и правое), а не набор
   * отдельных полос. Внутренняя кромка каждого полотна — ломаная по контуру
   * стакана, наружная — та же ломаная, смещённая наружу на толщину стены
   * (со «митральными» стыками). Так на углах нет разрывов и наложений.
   */
  private drawCupWalls(): void {
    const gapLeftX = MATCH3_HOOP_RING_X - MATCH3_FUNNEL_GAP / 2;
    const innerLeft: WallPoint[] = [
      { x: MATCH3_CUP_LEFT_X, y: MATCH3_CUP_TOP_Y },
      { x: MATCH3_CUP_LEFT_X, y: MATCH3_CUP_FUNNEL_Y },
      { x: gapLeftX, y: MATCH3_TUNNEL_TOP_Y },
      { x: gapLeftX, y: MATCH3_HOOP_RING_Y },
    ];
    const outerLeft = offsetPolyline(innerLeft, MATCH3_CUP_WALL_THICKNESS, 1);
    const leftPanel: WallPoint[] = [...innerLeft, ...outerLeft.slice().reverse()];
    // Правое полотно — зеркальное отражение левого относительно центра кольца.
    const rightPanel: WallPoint[] = leftPanel.map((p) => ({
      x: 2 * MATCH3_HOOP_RING_X - p.x,
      y: p.y,
    }));

    const graphics = this.add.graphics();
    this.drawWallPanel(graphics, leftPanel);
    this.drawWallPanel(graphics, rightPanel);
  }

  /** Заливка и контур одного цельного полотна стены (в стиле стен арены). */
  private drawWallPanel(graphics: Phaser.GameObjects.Graphics, points: WallPoint[]): void {
    graphics.fillStyle(WALL_COLOR, 1);
    graphics.lineStyle(2, WALL_EDGE_COLOR, 1);
    graphics.beginPath();
    graphics.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      graphics.lineTo(points[i].x, points[i].y);
    }
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();
  }

  // --- Наполнение стакана ---

  private spawnInitialBalls(): void {
    if (this.tutorialConfig) {
      this.spawnTutorialBalls(this.tutorialConfig.initialColors);
      return;
    }
    if (this.randomBalls) {
      this.spawnRandomBalls();
      return;
    }
    const spacing = COLOR_BALL_RADIUS * 2 + MATCH3_SPAWN_GAP;
    const centerX = (MATCH3_CUP_LEFT_X + MATCH3_CUP_RIGHT_X) / 2;
    const bottomY = MATCH3_CUP_FUNNEL_Y - COLOR_BALL_RADIUS - 6;
    const startX = centerX - ((MATCH3_COLUMNS - 1) * spacing) / 2;
    for (let i = 0; i < this.initialBallCount; i++) {
      const col = i % MATCH3_COLUMNS;
      const row = Math.floor(i / MATCH3_COLUMNS);
      const x = startX + col * spacing;
      const y = bottomY - row * spacing;
      // Цвет по кругу, но без мгновенного match: соседние мячи не должны
      // складываться в группу 3+ с первого кадра (см. pickSpawnColor).
      const color = this.pickSpawnColor(x, y, i % this.activeColorCount);
      this.spawnColorBall(x, y, color);
    }
  }

  /** Стартовые мячи обучения: заданные цвета в один ряд внизу стакана. */
  private spawnTutorialBalls(colors: number[]): void {
    const spacing = COLOR_BALL_RADIUS * 2 + MATCH3_SPAWN_GAP;
    const centerX = (MATCH3_CUP_LEFT_X + MATCH3_CUP_RIGHT_X) / 2;
    const bottomY = MATCH3_CUP_FUNNEL_Y - COLOR_BALL_RADIUS - 6;
    const startX = centerX - ((colors.length - 1) * spacing) / 2;
    for (let i = 0; i < colors.length; i++) {
      this.spawnColorBall(startX + i * spacing, bottomY, colors[i]);
    }
  }

  /**
   * Случайное наполнение стакана (уровни после 4-го): мячи уже лежат в стакане
   * на старте, но их цвета и раскладка по столбцам случайны. Каждая колонка
   * заполняется снизу вверх, поэтому мячи стоят на опоре и не падают сверху —
   * зазор воронки закрыт с первого кадра, сразу забить баскетбольный мяч нельзя.
   */
  private spawnRandomBalls(): void {
    const spacing = COLOR_BALL_RADIUS * 2 + MATCH3_SPAWN_GAP;
    const centerX = (MATCH3_CUP_LEFT_X + MATCH3_CUP_RIGHT_X) / 2;
    const bottomY = MATCH3_CUP_FUNNEL_Y - COLOR_BALL_RADIUS - 6;
    const startX = centerX - ((MATCH3_RANDOM_COLUMNS - 1) * spacing) / 2;
    // Сколько рядов влезает в стакан над нижним рядом.
    const maxRows =
      Math.floor((bottomY - (MATCH3_CUP_TOP_Y + COLOR_BALL_RADIUS)) / spacing) + 1;

    // Слоты колонок (каждая колонка повторяется maxRows раз) перемешиваем:
    // число мячей в колонках случайно, но не больше maxRows и снизу вверх.
    const slots: number[] = [];
    for (let col = 0; col < MATCH3_RANDOM_COLUMNS; col++) {
      for (let row = 0; row < maxRows; row++) slots.push(col);
    }
    Phaser.Utils.Array.Shuffle(slots);

    const heightInColumn = new Array<number>(MATCH3_RANDOM_COLUMNS).fill(0);
    const count = Math.min(this.initialBallCount, slots.length);
    for (let i = 0; i < count; i++) {
      const col = slots[i];
      const row = heightInColumn[col];
      heightInColumn[col] += 1;
      const x = startX + col * spacing;
      const y = bottomY - row * spacing;
      // Случайный цвет, но не образующий сразу группу 3+ с уже поставленными
      // мячами — иначе стакан «схлопывался» бы в первый же кадр.
      const preferred = Phaser.Math.Between(0, this.activeColorCount - 1);
      const color = this.pickSpawnColor(x, y, preferred);
      this.spawnColorBall(x, y, color);
    }
  }

  /** Создаёт цветной мяч, добавляет его в liveBalls и карту тел. */
  private spawnColorBall(x: number, y: number, colorIndex: number): void {
    const ball = new ColorBall(
      this,
      x,
      y,
      this.colorTextureKeys[colorIndex],
      this.highlightTextureKey,
      colorIndex,
      COLOR_BALL_RADIUS,
    );
    this.liveBalls.push(ball);
    this.bodyMap.set(ball.getBodyId(), ball);
  }

  /**
   * Проверяет, создаст ли мяч цвета colorIndex в точке (x, y) сразу группу из
   * MATCH3_MIN_MATCH и более мячей того же цвета. Считаем связную компоненту
   * того же цвета, к которой присоединился бы новый мяч, по тому же критерию
   * близости, что и match-детекция (расстояние ≤ r1 + r2 + MATCH3_CLOSE_TOLERANCE).
   * Нужно, чтобы стартовое наполнение стакана не исчезало в первый же кадр.
   */
  private createsImmediateMatch(x: number, y: number, colorIndex: number): boolean {
    const visited = new Set<number>();
    const stack: ColorBall[] = [];
    for (const ball of this.liveBalls) {
      if (ball.colorIndex !== colorIndex) continue;
      if (this.isCloseToPoint(ball, x, y)) {
        visited.add(ball.getBodyId());
        stack.push(ball);
      }
    }
    let connected = 0;
    while (stack.length > 0) {
      const current = stack.pop()!;
      connected += 1;
      for (const other of this.liveBalls) {
        if (other.colorIndex !== colorIndex) continue;
        const id = other.getBodyId();
        if (visited.has(id)) continue;
        const dx = other.getX() - current.getX();
        const dy = other.getY() - current.getY();
        const reach = current.radius + other.radius + MATCH3_CLOSE_TOLERANCE;
        if (dx * dx + dy * dy <= reach * reach) {
          visited.add(id);
          stack.push(other);
        }
      }
    }
    // Новая группа = сам мяч + все достижимые мячи того же цвета.
    return connected + 1 >= MATCH3_MIN_MATCH;
  }

  /** Лежит ли мяч достаточно близко к точке (x, y), чтобы считаться соседним. */
  private isCloseToPoint(ball: ColorBall, x: number, y: number): boolean {
    const dx = ball.getX() - x;
    const dy = ball.getY() - y;
    const reach = ball.radius + COLOR_BALL_RADIUS + MATCH3_CLOSE_TOLERANCE;
    return dx * dx + dy * dy <= reach * reach;
  }

  /**
   * Цвет стартового мяча с учётом «анти-match»: сначала пробуем preferred
   * (по кругу на предсказуемых уровнях или случайный на поздних), а если он
   * сразу даёт группу 3+, перебираем остальные цвета палитры. Если ни один не
   * подошёл (крайне редко) — возвращаем preferred.
   */
  private pickSpawnColor(x: number, y: number, preferred: number): number {
    if (this.activeColorCount <= 1) return preferred;
    if (!this.createsImmediateMatch(x, y, preferred)) return preferred;
    for (let offset = 1; offset < this.activeColorCount; offset++) {
      const candidate = (preferred + offset) % this.activeColorCount;
      if (!this.createsImmediateMatch(x, y, candidate)) return candidate;
    }
    return preferred;
  }

  // --- Мяч-прицел и сброс в стакан ---

  private createAimBall(): void {
    this.aimImage = this.add.image(0, MATCH3_AIM_Y, this.basketballTextureKey);
    this.aimX = (MATCH3_CUP_LEFT_X + MATCH3_CUP_RIGHT_X) / 2;
    this.refreshAimBall();
    this.startAimDescent();
  }

  /** Запускает спуск мяча-прицела сверху к линии прицела (см. updateAimPosition). */
  private startAimDescent(): void {
    this.aimY = MATCH3_AIM_SPAWN_Y;
    this.aimDescentElapsed = 0;
    this.aimDescending = true;
    this.aimImage.setPosition(this.aimX, this.aimY);
  }

  /** Обновляет вид мяча-прицела под текущую фазу (текстура и радиус). */
  private refreshAimBall(): void {
    if (this.phase === 'basketball') {
      this.aimRadius = BALL_RADIUS;
      this.aimImage.setTexture(this.basketballTextureKey);
      return;
    }
    this.aimRadius = COLOR_BALL_RADIUS;
    this.aimColorIndex = this.throwColorIndex();
    this.aimImage.setTexture(this.colorTextureKeys[this.aimColorIndex]);
  }

  /**
   * Двигает мяч-прицел за курсором по горизонтали. Прицел больше не ограничен
   * рамками стакана (может выходить за них), но остаётся в пределах экрана.
   * По вертикали прицел опускается сверху к линии прицела (см. startAimDescent).
   */
  private updateAimPosition(delta: number): void {
    // Зона управления — всё окно браузера: прицел следует за курсором по всей
    // видимой области мира (сам мир + поля фона), упираясь только в края окна.
    const view = visibleWorldBounds(this);
    const minX = view.x + this.aimRadius + AIM_EDGE_MARGIN;
    const maxX = view.x + view.width - this.aimRadius - AIM_EDGE_MARGIN;
    // Мышь (ПК) ведёт прицел всегда. На телефоне палец ведёт прицел лишь после
    // порога сдвига (см. onPointerMove), иначе лёгкий тап дёргал бы мяч.
    const pointer =
      this.gesturePointer && this.gesturePointer.isDown
        ? this.gesturePointer
        : this.input.activePointer;
    // Пока прицел ведётся пультом, указатель его не перехватывает (на ТВ нет мыши).
    if (!this.remoteAimActive && (!pointer.wasTouch || this.touchDragging)) {
      const worldX = view.x + pointer.x / this.cameras.main.zoomX;
      // Мышь ведёт прицел абсолютно (под курсором). На телефоне мяч повторяет
      // движение пальца относительно, сохраняя начальное смещение мяча и пальца.
      const targetX = pointer.wasTouch ? worldX + this.touchDragOffsetX : worldX;
      this.aimX = Phaser.Math.Clamp(targetX, minX, maxX);
    }

    if (this.aimDescending) {
      this.aimDescentElapsed += delta;
      const t = Math.min(this.aimDescentElapsed / MATCH3_AIM_DESCENT_MS, 1);
      // ease-out: быстрый старт и мягкая остановка у линии прицела.
      const eased = 1 - (1 - t) ** 3;
      this.aimY = MATCH3_AIM_SPAWN_Y + (MATCH3_AIM_Y - MATCH3_AIM_SPAWN_Y) * eased;
      if (t >= 1) {
        this.aimY = MATCH3_AIM_Y;
        this.aimDescending = false;
      }
    }

    this.aimImage.setPosition(this.aimX, this.aimY);
  }

  /**
   * Сбрасывает мяч-прицел: создаёт физический мяч в текущей точке прицела
   * (далее он падает под действием гравитации). Если прицел ещё не добрался
   * до линии (идёт спуск), мяч просто падает дальше оттуда. Затем готовит
   * следующий прицел — он снова спускается сверху.
   */
  private dropAimBall(): void {
    if (this.won) return;
    this.throwCount += 1;
    if (!this.firstThrowTracked) {
      this.firstThrowTracked = true;
      track('first_throw');
    }
    const spawnX = this.aimImage.x;
    const spawnY = this.aimImage.y;
    if (this.phase === 'basketball') {
      const ball = new ColorBall(
        this,
        spawnX,
        spawnY,
        this.basketballTextureKey,
        this.highlightTextureKey,
        -1,
        BALL_RADIUS,
      );
      ball.markActive();
      this.freeBasketballs.push(ball);
      // Первый бросок — баскетбольный. Сразу переходим к цветным, иначе
      // до попадания в стакан баскетбольный мяч можно было бы «дюпнуть».
      this.switchToColorPhase();
    } else {
      const index = this.aimColorIndex;
      const ball = new ColorBall(
        this,
        spawnX,
        spawnY,
        this.colorTextureKeys[index],
        this.highlightTextureKey,
        index,
        COLOR_BALL_RADIUS,
      );
      ball.markActive();
      this.liveBalls.push(ball);
      this.bodyMap.set(ball.getBodyId(), ball);
      this.colorThrowIndex += 1;
    }
    // Новый прицел спускается сверху к линии прицела.
    this.refreshAimBall();
    this.startAimDescent();
  }

  /** Цвет следующего цветного броска с учётом ограничений обучения. */
  private throwColorIndex(): number {
    if (this.tutorialAllowedColors && this.tutorialAllowedColors.length > 0) {
      return this.tutorialAllowedColors[this.colorThrowIndex % this.tutorialAllowedColors.length];
    }
    // Уровни после 4-го: следующий цвет выбирается случайно.
    if (this.randomBalls) {
      return Phaser.Math.Between(0, this.activeColorCount - 1);
    }
    return this.colorThrowIndex % this.activeColorCount;
  }

  /** Тап, свайп вниз и пробел — сброс мяча; обработчики снимаются при shutdown. */
  private setupInput(): void {
    this.input.on('pointerdown', this.onPointerDown);
    this.input.on('pointermove', this.onPointerMove);
    this.input.on('pointerup', this.onPointerUp);
    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-SPACE', this.onDropKey);
    keyboard?.on('keydown-ESC', this.onPause);
    keyboard?.on('keydown-P', this.onPause);
    // Пульт Sber: стрелки/OK/Back (отписка — автоматически при shutdown сцены).
    onRemoteAction(this, (action) => this.onRemote(action));
    this.events.once('shutdown', () => {
      // Если попытка завершилась выходом (а не победой/переходом) — фиксируем game_over.
      this.trackRunEnd('quit');
      this.input.off('pointerdown', this.onPointerDown);
      this.input.off('pointermove', this.onPointerMove);
      this.input.off('pointerup', this.onPointerUp);
      keyboard?.off('keydown-SPACE', this.onDropKey);
      keyboard?.off('keydown-ESC', this.onPause);
      keyboard?.off('keydown-P', this.onPause);
    });
  }

  /**
   * Действия пульта: в геймплее влево/вправо ведут мяч-прицел, вниз/OK бросают,
   * Back — пауза. На экране завершения ввод идёт по кнопкам результата.
   */
  private onRemote(action: RemoteAction): void {
    if (this.won) {
      this.onResultKey(action);
      return;
    }
    switch (action) {
      case 'left':
        this.moveAimBy(-MATCH3_AIM_STEP);
        break;
      case 'right':
        this.moveAimBy(MATCH3_AIM_STEP);
        break;
      case 'down':
      case 'ok':
        this.dropAimBall();
        break;
      case 'back':
        this.onPause();
        break;
      default:
        break;
    }
  }

  /** Смещает мяч-прицел на dx по горизонтали (в пределах видимой области). */
  private moveAimBy(dx: number): void {
    this.remoteAimActive = true;
    const view = visibleWorldBounds(this);
    const minX = view.x + this.aimRadius + AIM_EDGE_MARGIN;
    const maxX = view.x + view.width - this.aimRadius - AIM_EDGE_MARGIN;
    this.aimX = Phaser.Math.Clamp(this.aimX + dx, minX, maxX);
    this.aimImage.setPosition(this.aimX, this.aimY);
  }

  /** Навигация пультом по кнопкам экрана завершения. */
  private onResultKey(action: RemoteAction): void {
    if (this.resultButtons.length === 0) return;
    switch (action) {
      case 'up':
      case 'left':
        this.applyResultFocus(this.resultFocusIndex - 1);
        break;
      case 'down':
      case 'right':
        this.applyResultFocus(this.resultFocusIndex + 1);
        break;
      case 'ok':
        this.resultButtons[this.resultFocusIndex].activate();
        break;
      case 'back':
        this.goToMenu();
        break;
      default:
        break;
    }
  }

  /** Ставит фокус на кнопку результата index (по кругу) и снимает с остальных. */
  private applyResultFocus(index: number): void {
    const count = this.resultButtons.length;
    if (count === 0) return;
    const next = (index + count) % count;
    this.resultButtons.forEach((button, i) => button.setFocused(i === next));
    this.resultFocusIndex = next;
  }

  // --- Возврат улетевших мячей ---

  /**
   * Мячи, улетевшие за нижний край экрана, через задержку возвращаются в игру:
   * падают с большой скоростью в случайное место стакана. Работает и для
   * цветных мячей, и для свободных баскетбольных.
   */
  private processRespawns(): void {
    const now = this.time.now;
    this.collectFallenBalls(this.liveBalls, now);
    this.collectFallenBalls(this.freeBasketballs, now);

    for (const [ball, time] of this.respawnQueue) {
      if (time > now) continue;
      this.respawnQueue.delete(ball);
      this.respawnBall(ball);
    }
  }

  /** Ставит в очередь мячи, улетевшие за нижний край экрана. */
  private collectFallenBalls(balls: ColorBall[], now: number): void {
    const view = visibleWorldBounds(this);
    const limit = view.y + view.height + MATCH3_RESPAWN_MARGIN;
    for (const ball of balls) {
      if (this.respawnQueue.has(ball)) continue;
      if (ball.getY() > limit) {
        this.respawnQueue.set(ball, now + MATCH3_RESPAWN_DELAY_MS);
      }
    }
  }

  /** Возвращает мяч: телепорт над стаканом + большая скорость вниз. */
  private respawnBall(ball: ColorBall): void {
    const margin = ball.radius + 4;
    const x = Phaser.Math.Between(MATCH3_CUP_LEFT_X + margin, MATCH3_CUP_RIGHT_X - margin);
    const view = visibleWorldBounds(this);
    ball.setPosition(x, view.y + MATCH3_RESPAWN_SPAWN_Y);
    ball.setVelocity(0, MATCH3_RESPAWN_SPEED * MATTER_VELOCITY_SCALE);
    ball.markActive();
  }

  // --- Переключение фазы ---

  /** Переход к цветным броскам: следующий мяч-прицел — цветной (см. dropAimBall). */
  private switchToColorPhase(): void {
    this.phase = 'color';
    this.colorThrowIndex = 0;
    this.refreshAimBall();
    if (!this.colorPhaseTracked) {
      this.colorPhaseTracked = true;
      track('color_phase_started');
    }
  }

  // --- Match-3 ---

  /**
   * Пересчитывает связи «близости» между мячами одного цвета по актуальным
   * позициям и рисует соединительные линии. Мячи движутся физикой, поэтому
   * связи устаревают каждый кадр — их перестраиваем целиком в update().
   *
   * Порог близости: расстояние между центрами ≤ r1 + r2 + MATCH3_CLOSE_TOLERANCE
   * (для одинаковых радиусов = 2*r + допуск).
   */
  private updateCloseLinks(): void {
    this.adjacency.clear();
    this.matchLines.clear();

    const balls = this.liveBalls;
    // Собранные рёбра: рисуем в два прохода (сначала окантовка, потом линии),
    // чтобы цветная линия одного ребра не перекрывалась окантовкой другого.
    const links: { x1: number; y1: number; x2: number; y2: number; color: number }[] = [];
    // В граф входят и уже помеченные (matched) мячи: пока группа подсвечена и
    // ждёт удаления, подошедшие мячи того же цвета должны к ней присоединяться,
    // чтобы вся группа из 3+ исчезла целиком.
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.colorIndex !== a.colorIndex) continue;
        const threshold = a.radius + b.radius + MATCH3_CLOSE_TOLERANCE;
        const dx = a.getX() - b.getX();
        const dy = a.getY() - b.getY();
        if (dx * dx + dy * dy > threshold * threshold) continue;

        // Ребро для поиска компонент связности одного цвета.
        const idA = a.getBodyId();
        const idB = b.getBodyId();
        if (!this.adjacency.has(idA)) this.adjacency.set(idA, new Set());
        if (!this.adjacency.has(idB)) this.adjacency.set(idB, new Set());
        this.adjacency.get(idA)!.add(idB);
        this.adjacency.get(idB)!.add(idA);

        links.push({
          x1: a.getX(),
          y1: a.getY(),
          x2: b.getX(),
          y2: b.getY(),
          color: MATCH3_PALETTE[a.colorIndex],
        });
      }
    }

    // 1) Тёмная окантовка — чуть шире линии, даёт контраст на светлых мячах.
    for (const link of links) {
      this.matchLines.lineStyle(
        MATCH3_LINK_WIDTH + MATCH3_LINK_HALO_EXTRA,
        darkenColor(link.color, MATCH3_LINK_HALO_DARKEN),
        1,
      );
      this.matchLines.lineBetween(link.x1, link.y1, link.x2, link.y2);
    }
    // 2) Цветная линия поверх окантовки — в 1.5 раза шире прежней.
    for (const link of links) {
      this.matchLines.lineStyle(MATCH3_LINK_WIDTH, link.color, 1);
      this.matchLines.lineBetween(link.x1, link.y1, link.x2, link.y2);
    }
  }

  /**
   * Ищет компоненты связности одного цвета и назначает всей группе единый
   * дедлайн исчезновения. Порог «>= 3»: исчезает ЛЮБАЯ связная группа из 3 и
   * более мячей одного цвета, а не только ровно три.
   */
  private runMatchDetection(): void {
    const visited = new Set<number>();
    for (const ball of this.liveBalls) {
      if (ball.colorIndex < 0) continue;
      const id = ball.getBodyId();
      if (visited.has(id)) continue;
      const component = this.collectComponent(ball, visited);
      if (component.length < MATCH3_MIN_MATCH) continue;

      // Единый дедлайн на всю группу: самое раннее уже запланированное время,
      // иначе — now + подсветка. Присоединившийся мяч исчезает одновременно с
      // остальными, а при слиянии двух помеченных групп они синхронизируются
      // по более раннему времени.
      let target = Number.POSITIVE_INFINITY;
      for (const b of component) {
        const t = this.pendingRemoval.get(b.getBodyId());
        if (t !== undefined && t < target) target = t;
      }
      if (!Number.isFinite(target)) target = this.time.now + MATCH3_HIGHLIGHT_MS;

      for (const b of component) {
        if (!b.matched) {
          b.matched = true;
          b.setHighlight(true);
        }
        this.pendingRemoval.set(b.getBodyId(), target);
      }
    }
  }

  /** BFS по связям близости среди мячей того же цвета, что и start. */
  private collectComponent(start: ColorBall, visited: Set<number>): ColorBall[] {
    const component: ColorBall[] = [];
    const stack: ColorBall[] = [start];
    visited.add(start.getBodyId());
    while (stack.length > 0) {
      const current = stack.pop()!;
      component.push(current);
      const neighbors = this.adjacency.get(current.getBodyId());
      if (!neighbors) continue;
      for (const neighborId of neighbors) {
        if (visited.has(neighborId)) continue;
        const neighbor = this.bodyMap.get(neighborId);
        if (!neighbor || neighbor.colorIndex !== start.colorIndex) continue;
        visited.add(neighborId);
        stack.push(neighbor);
      }
    }
    return component;
  }

  /**
   * Удаляет помеченные мячи, чей дедлайн наступил. Проверка не зависит от
   * текущей близости мячей: раз помеченный мяч исчезнет в любом случае.
   */
  private processPendingRemovals(): void {
    const now = this.time.now;
    let due: ColorBall[] | null = null;
    for (const [id, time] of this.pendingRemoval) {
      if (time > now) continue;
      this.pendingRemoval.delete(id);
      const ball = this.bodyMap.get(id);
      if (!ball) continue;
      if (!due) due = [];
      due.push(ball);
    }
    if (due) this.removeBalls(due);
  }

  private removeBalls(balls: ColorBall[]): void {
    // id тел собираем заранее: после destroy() Phaser обнуляет gameObject.body,
    // и обращение к getBodyId() после удаления привело бы к ошибке.
    const ids = balls.map((ball) => ball.getBodyId());
    for (let i = 0; i < balls.length; i++) {
      const ball = balls[i];
      this.spawnParticles(ball.getX(), ball.getY(), MATCH3_PALETTE[ball.colorIndex]);
      this.bodyMap.delete(ids[i]);
      this.pendingRemoval.delete(ids[i]);
      this.adjacency.delete(ids[i]);
      this.respawnQueue.delete(ball);
      const index = this.liveBalls.indexOf(ball);
      if (index >= 0) this.liveBalls.splice(index, 1);
      ball.destroy();
    }
    // Убираем висячие рёбра, ссылающиеся на удалённые тела.
    for (const neighbors of this.adjacency.values()) {
      for (const id of ids) {
        neighbors.delete(id);
      }
    }
    // Аналитика: одна исчезнувшая группа = один матч.
    this.matchCount += 1;
    if (!this.firstMatchTracked) {
      this.firstMatchTracked = true;
      track('first_match', { throws_before: this.throwCount });
    }
    // Пересчёт компонент — возможны цепочки после удаления.
    this.runMatchDetection();
  }

  private spawnParticles(x: number, y: number, color: number): void {
    const emitter = this.add.particles(x, y, this.particleTextureKey, {
      speed: { min: 60, max: 220 },
      angle: { min: 0, max: 360 },
      lifespan: MATCH3_PARTICLE_LIFETIME,
      scale: { start: 1, end: 0 },
      tint: color,
      blendMode: 'ADD',
      emitting: false,
    });
    emitter.explode(MATCH3_PARTICLE_COUNT);
    this.time.delayedCall(MATCH3_PARTICLE_LIFETIME + 100, () => emitter.destroy());
  }

  // --- Победа ---

  /** Победа: баскетбольный мяч провалился в корзину внизу. */
  private checkWin(): void {
    for (const ball of this.freeBasketballs) {
      const body = ball.getBody();
      if (this.hoop.score(body.position.x, body.position.y, body.velocity.y)) {
        this.onWin();
        return;
      }
    }
  }

  /** Засчитывает победу: конфети из корзины, прогресс и экран завершения. */
  private onWin(): void {
    this.won = true;
    this.trackRunEnd('win');
    this.spawnConfetti();
    if (this.tutorialStage === null) {
      markLevelCompleted(this.levelIndex);
    }
    this.time.delayedCall(CONFETTI_DELAY_MS, () => this.showWinOverlay());
  }

  /** Разноцветное конфети, вылетающее из корзины. */
  private spawnConfetti(): void {
    const emitter = this.add.particles(
      MATCH3_HOOP.ringX,
      MATCH3_HOOP.ringY,
      this.particleTextureKey,
      {
        speed: { min: CONFETTI_SPEED_MIN, max: CONFETTI_SPEED_MAX },
        angle: { min: 200, max: 340 }, // разлёт вверх
        gravityY: CONFETTI_GRAVITY_Y,
        lifespan: CONFETTI_LIFETIME,
        scale: { start: 1.4, end: 0.4 },
        rotate: { min: 0, max: 360 },
        tint: CONFETTI_COLORS,
        emitting: false,
      },
    );
    emitter.setDepth(10);
    emitter.explode(CONFETTI_COUNT);
    this.time.delayedCall(CONFETTI_LIFETIME + 200, () => emitter.destroy());
  }

  /** Экран завершения: заголовок и кнопки перехода. */
  private showWinOverlay(): void {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const view = visibleWorldBounds(this);
    this.add
      .rectangle(cx, cy, view.width, view.height, 0x0f172a, 0.72)
      .setInteractive()
      .setDepth(20);

    const content = this.winOverlayContent();
    this.add
      .text(cx, cy - 70, content.title, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '32px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(21);

    const primary = new MenuButton(this, cx, cy + 10, {
      label: content.primary.label,
      width: 280,
      height: 56,
      withPhysics: false,
      onClick: content.primary.action,
    });
    primary.container.setDepth(21);

    // Кнопки экрана итога — для навигации пультом (OK/вверх/вниз/Back).
    this.resultButtons.length = 0;
    this.resultButtons.push(primary);

    if (content.showMenu) {
      const menu = new MenuButton(this, cx, cy + 86, {
        label: 'В меню',
        width: 280,
        height: 56,
        withPhysics: false,
        onClick: () => this.goToMenu(),
      });
      menu.container.setDepth(21);
      this.resultButtons.push(menu);
    }
    this.applyResultFocus(0);
  }

  /** Текст и главная кнопка экрана завершения (уровень или ступень обучения). */
  private winOverlayContent(): {
    title: string;
    primary: { label: string; action: () => void };
    showMenu: boolean;
  } {
    if (this.tutorialStage !== null) {
      const isLastStage = this.tutorialStage >= TUTORIAL_STAGES.length - 1;
      if (isLastStage) {
        return {
          title: 'Обучение пройдено!',
          primary: { label: 'К уровню 1', action: () => this.goToLevel1() },
          showMenu: true,
        };
      }
      return {
        title: 'Отлично!',
        primary: { label: 'Дальше', action: () => this.nextTutorialStage() },
        showMenu: true,
      };
    }
    const hasNext = this.levelIndex + 1 < LEVELS.length;
    if (hasNext) {
      return {
        title: `Уровень ${this.levelIndex + 1} пройден!`,
        primary: { label: 'Следующий', action: () => this.goToNextLevel() },
        showMenu: true,
      };
    }
    return {
      title: 'Все уровни пройдены!',
      primary: { label: 'В меню', action: () => this.goToMenu() },
      showMenu: false,
    };
  }

  /** Следующая ступень обучения (та же сцена, другой конфиг). */
  private nextTutorialStage(): void {
    this.registry.set('tutorialStage', (this.tutorialStage ?? 0) + 1);
    this.scene.restart();
  }

  /** Обучение завершено — отмечаем прогресс и запускаем уровень 1. */
  private goToLevel1(): void {
    markTutorialCompleted();
    this.registry.set('tutorialStage', undefined);
    this.registry.set('level', 0);
    setLastLevel(0);
    this.scene.restart();
  }

  /** Переход на следующий уровень. */
  private goToNextLevel(): void {
    const next = this.levelIndex + 1;
    track('next_level', { from_level: this.levelIndex, to_level: next });
    this.registry.set('level', next);
    setLastLevel(next);
    this.scene.restart();
  }

  // --- Аналитика попытки (см. docs/ANALYTICS_PLAN.md) ---

  /** Стартует новую попытку: новый run_id, события restart (не первая) и game_start. */
  private startAnalyticsRun(): void {
    this.throwCount = 0;
    this.matchCount = 0;
    this.runStartedAt = this.time.now;
    this.firstThrowTracked = false;
    this.colorPhaseTracked = false;
    this.firstMatchTracked = false;
    this.runEnded = false;

    const attempt = ((this.registry.get('attempts') as number | undefined) ?? 0) + 1;
    this.registry.set('attempts', attempt);
    startRun();
    if (attempt > 1) track('restart', { attempt });
    track('game_start', { ...this.runContext(), attempt });
  }

  /** Контекст текущего уровня/ступени для параметров событий. */
  private runContext(): Record<string, string | number | boolean> {
    return {
      level: this.tutorialStage === null ? this.levelIndex : -1,
      is_tutorial: this.tutorialStage !== null,
      tutorial_stage: this.tutorialStage ?? -1,
      active_colors: this.activeColorCount,
      initial_balls: this.initialBallCount,
    };
  }

  /**
   * Итог попытки: level_completed/tutorial_completed (при победе) и game_over.
   * Отправляется один раз на попытку (защита от дублей через runEnded).
   */
  private trackRunEnd(outcome: 'win' | 'quit'): void {
    if (this.runEnded) return;
    this.runEnded = true;
    const context = this.runContext();
    if (outcome === 'win') {
      track('level_completed', {
        level: context.level,
        is_tutorial: context.is_tutorial,
        tutorial_stage: context.tutorial_stage,
      });
      if (this.tutorialStage !== null && this.tutorialStage >= TUTORIAL_STAGES.length - 1) {
        track('tutorial_completed');
      }
    }
    track('game_over', {
      outcome,
      throws: this.throwCount,
      matches: this.matchCount,
      duration_sec: Math.round((this.time.now - this.runStartedAt) / 1000),
      level: context.level,
      is_tutorial: context.is_tutorial,
    });
  }

  /** Выход в меню после победы: фиксируем навигацию и открываем меню. */
  private goToMenu(): void {
    track('quit_to_menu', {
      source: 'win',
      level: this.tutorialStage === null ? this.levelIndex : -1,
    });
    this.scene.start('MenuScene');
  }

  // --- Вспомогательный визуал ---

  private createHint(): void {
    const text =
      this.tutorialStage === 0
        ? 'Обучение: бросайте только красные мячи — соберите 3 одного цвета'
        : this.tutorialStage !== null
          ? 'Обучение: соберите 3 мяча одного цвета'
          : 'Пробел, тап или свайп вниз — сбросить мяч · Esc, P или «Пауза» — пауза';
    this.hintText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - HINT_BOTTOM_MARGIN, text, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '15px',
        color: '#cbd5e1',
        align: 'center',
      })
      .setOrigin(0.5, 1);
    this.layoutHint();
  }

  /**
   * Подсказка внизу: прижимаем к низу видимой области и переносим по её ширине.
   * В портрете камера приближена — без переноса длинный текст обрезался бы по краям.
   */
  private layoutHint(): void {
    if (!this.hintText) return;
    const view = visibleWorldBounds(this);
    this.hintText.setPosition(view.x + view.width / 2, view.y + view.height - HINT_BOTTOM_MARGIN);
    this.hintText.setWordWrapWidth(view.width - 2 * HINT_SIDE_MARGIN);
  }

  /**
   * Кнопка паузы в правом верхнем углу. На телефоне нет клавиш Esc/P, поэтому
   * паузу можно вызвать тапом. Клик по кнопке не сбрасывает мяч (см. onPointerDown).
   */
  private createPauseButton(): void {
    this.pauseButton = new MenuButton(this, 0, 0, {
      label: PAUSE_BUTTON_LABEL,
      width: PAUSE_BUTTON_WIDTH,
      height: PAUSE_BUTTON_HEIGHT,
      withPhysics: false,
      onClick: () => this.onPause(),
    });
    this.layoutPauseButton();
  }

  /**
   * Ставит кнопку «Пауза» в правый верхний угол ВИДИМОЙ области мира. В портрете
   * камера приближена (мир обрезан по бокам), поэтому мировой угол (960, 0) уехал
   * бы за кадр — привязываемся к visibleWorldBounds и пересчитываем каждый кадр.
   */
  private layoutPauseButton(): void {
    if (!this.pauseButton) return;
    const view = visibleWorldBounds(this);
    const x = view.x + view.width - PAUSE_BUTTON_MARGIN - PAUSE_BUTTON_WIDTH / 2;
    const y = view.y + PAUSE_BUTTON_MARGIN + PAUSE_BUTTON_HEIGHT / 2;
    this.pauseButton.setPosition(x, y);
  }

}

/** Затемняет цвет (доля сохранённой яркости) — тёмная окантовка линии близости. */
function darkenColor(color: number, factor: number): number {
  const r = Math.round(((color >> 16) & 0xff) * factor);
  const g = Math.round(((color >> 8) & 0xff) * factor);
  const b = Math.round((color & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

/** Точка в экранных координатах для построения полотна стены. */
interface WallPoint {
  x: number;
  y: number;
}

/** Смещение точки на вектор нормали, умноженный на расстояние. */
function shift(p: WallPoint, normal: WallPoint, dist: number): WallPoint {
  return { x: p.x + normal.x * dist, y: p.y + normal.y * dist };
}

/** Пересечение двух прямых, заданных точкой и направлением. null, если параллельны. */
function lineIntersection(
  a: WallPoint,
  da: WallPoint,
  b: WallPoint,
  db: WallPoint,
): WallPoint | null {
  const det = da.x * db.y - da.y * db.x;
  if (Math.abs(det) < 1e-6) return null;
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const u = (ex * db.y - db.x * ey) / det;
  return { x: a.x + da.x * u, y: a.y + da.y * u };
}

/**
 * Смещает ломаную наружу на dist, соединяя соседние звенья «митральным»
 * стыком (пересечением смещённых линий). side = 1 — наружная сторона слева от
 * направления обхода, side = -1 — справа.
 */
function offsetPolyline(points: WallPoint[], dist: number, side: 1 | -1): WallPoint[] {
  const count = points.length;
  const normals: WallPoint[] = [];
  for (let i = 0; i < count - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    const len = Math.hypot(dx, dy) || 1;
    normals.push({ x: (-dy / len) * side, y: (dx / len) * side });
  }
  const result: WallPoint[] = [];
  for (let i = 0; i < count; i++) {
    if (i === 0) {
      result.push(shift(points[0], normals[0], dist));
    } else if (i === count - 1) {
      result.push(shift(points[i], normals[count - 2], dist));
    } else {
      const a = shift(points[i], normals[i - 1], dist);
      const b = shift(points[i], normals[i], dist);
      const da = { x: points[i].x - points[i - 1].x, y: points[i].y - points[i - 1].y };
      const db = { x: points[i + 1].x - points[i].x, y: points[i + 1].y - points[i].y };
      result.push(lineIntersection(a, da, b, db) ?? b);
    }
  }
  return result;
}
