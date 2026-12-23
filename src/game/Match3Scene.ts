import Phaser from 'phaser';
import { ColorBall } from './ColorBall';
import { Hoop } from './Hoop';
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
  GRAVITY_Y,
  MATCH3_AIM_DESCENT_MS,
  MATCH3_AIM_SPAWN_Y,
  MATCH3_AIM_Y,
  MATCH3_CLOSE_TOLERANCE,
  MATCH3_CLOSE_TOLERANCE_MAX,
  MATCH3_CLOSE_TOLERANCE_MIN,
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
  MATCH3_MIN_MATCH,
  MATCH3_PALETTE,
  MATCH3_PARTICLE_COUNT,
  MATCH3_PARTICLE_LIFETIME,
  MATCH3_PARTICLE_RADIUS,
  MATCH3_RESPAWN_DELAY_MS,
  MATCH3_RESPAWN_MARGIN,
  MATCH3_RESPAWN_SPAWN_Y,
  MATCH3_RESPAWN_SPEED,
  MATCH3_TUNNEL_TOP_Y,
  MATTER_VELOCITY_SCALE,
  WALL_COLOR,
  WALL_EDGE_COLOR,
  WALL_FRICTION,
  WALL_RESTITUTION,
  setMatch3CloseTolerance,
} from './constants';
import type { HoopConfig } from './levels';
import { disableMatterAutoUpdate, setRestingThresh, stepMatterWorld } from './matterStep';
import { ToleranceSlider } from './ui/ToleranceSlider';

/** Кольцо под тоннелем: зазор воронки совпадает с внутренним проёмом кольца. */
const MATCH3_HOOP: HoopConfig = {
  ringX: MATCH3_HOOP_RING_X,
  ringY: MATCH3_HOOP_RING_Y,
  halfSize: MATCH3_HOOP_HALF_SIZE,
  barThickness: MATCH3_HOOP_BAR,
};

/** Число колонок в стартовой сетке цветных мячей (остальное — ряды). */
const MATCH3_COLUMNS = 4;
/** Зазор между мячами стартовой сетки, px. */
const MATCH3_SPAWN_GAP = 4;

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

  /** Слой соединительных линий близких мячей одного цвета (перерисовка за кадр). */
  private matchLines!: Phaser.GameObjects.Graphics;

  /** Тестовый слайдер допуска близости (см. createToleranceSlider). */
  private toleranceSlider?: ToleranceSlider;

  // Обработчики ввода хранятся ссылками, чтобы снять их при shutdown сцены.
  private readonly onPointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (!pointer.leftButtonDown()) return;
    // Клик по открытой панели тест-слайдера не должен ронять мяч.
    if (
      this.toleranceSlider?.isVisible() &&
      this.toleranceSlider.containsPoint(pointer.worldX, pointer.worldY)
    ) {
      return;
    }
    this.dropAimBall();
  };
  /** Пробел — сбросить мяч-прицел в стакан. */
  private readonly onDropKey = (): void => this.dropAimBall();

  /** Показать/скрыть тестовый слайдер допуска (клавиша T). */
  private readonly onToggleToleranceSlider = (): void => {
    const slider = this.toleranceSlider;
    if (!slider) return;
    slider.setVisible(!slider.isVisible());
  };

  /** Esc или P — выйти в главное меню (игра стартует сразу с геймплея). */
  private readonly onOpenMenu = (): void => {
    this.scene.start('MenuScene');
  };

  constructor() {
    super('Match3Scene');
  }

  create(): void {
    // Сцена может перезапускаться — сбрасываем состояние.
    this.phase = 'basketball';
    this.colorThrowIndex = 0;
    this.liveBalls = [];
    this.freeBasketballs = [];
    this.bodyMap = new Map();
    this.adjacency = new Map();
    this.pendingRemoval = new Map();
    this.respawnQueue = new Map();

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
    this.createToleranceSlider();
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
    this.hoop.update(delta);
    this.updateCloseLinks();
    this.processPendingRemovals();
    this.runMatchDetection();
  }

  // --- Стакан, воронка, кольцо ---

  private buildCup(): void {
    const t = MATCH3_CUP_WALL_THICKNESS;
    const cupLen = MATCH3_CUP_FUNNEL_Y - MATCH3_CUP_TOP_Y;
    const cupMidY = (MATCH3_CUP_TOP_Y + MATCH3_CUP_FUNNEL_Y) / 2;
    // Вертикальные стены: внутренние кромки на CUP_LEFT_X / CUP_RIGHT_X.
    this.addWall(MATCH3_CUP_LEFT_X - t / 2, cupMidY, t, cupLen);
    this.addWall(MATCH3_CUP_RIGHT_X + t / 2, cupMidY, t, cupLen);

    // Воронка: внутренние кромки от нижних углов стакана к зазору над тоннелем.
    const gapLeftX = MATCH3_HOOP_RING_X - MATCH3_FUNNEL_GAP / 2;
    const gapRightX = MATCH3_HOOP_RING_X + MATCH3_FUNNEL_GAP / 2;
    this.addFunnelWall(MATCH3_CUP_LEFT_X, MATCH3_CUP_FUNNEL_Y, gapLeftX, MATCH3_TUNNEL_TOP_Y, 1);
    this.addFunnelWall(MATCH3_CUP_RIGHT_X, MATCH3_CUP_FUNNEL_Y, gapRightX, MATCH3_TUNNEL_TOP_Y, -1);

    // Тоннель из стенок: вертикально от зазора воронки к верхней кромке корзины.
    const tunnelLen = MATCH3_HOOP_RING_Y - MATCH3_TUNNEL_TOP_Y;
    const tunnelMidY = (MATCH3_TUNNEL_TOP_Y + MATCH3_HOOP_RING_Y) / 2;
    this.addWall(gapLeftX - t / 2, tunnelMidY, t, tunnelLen);
    this.addWall(gapRightX + t / 2, tunnelMidY, t, tunnelLen);
  }

  /** Вертикальная статическая стена + визуал в стиле стен арены. */
  private addWall(cx: number, cy: number, w: number, h: number): void {
    const opts = { isStatic: true, restitution: WALL_RESTITUTION, friction: WALL_FRICTION };
    this.matter.add.rectangle(cx, cy, w, h, opts);
    this.add.rectangle(cx, cy, w, h, WALL_COLOR).setStrokeStyle(2, WALL_EDGE_COLOR);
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
    this.addSlantedWall(ax + ox, ay + oy, bx + ox, by + oy, t);
  }

  /** Наклонная статическая стена по центральной линии (x1,y1)→(x2,y2). */
  private addSlantedWall(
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
    this.add
      .rectangle(cx, cy, thickness, len, WALL_COLOR)
      .setStrokeStyle(2, WALL_EDGE_COLOR)
      .setRotation(angle);
  }

  // --- Наполнение стакана ---

  private spawnInitialBalls(): void {
    const spacing = COLOR_BALL_RADIUS * 2 + MATCH3_SPAWN_GAP;
    const centerX = (MATCH3_CUP_LEFT_X + MATCH3_CUP_RIGHT_X) / 2;
    const bottomY = MATCH3_CUP_FUNNEL_Y - COLOR_BALL_RADIUS - 6;
    const startX = centerX - ((MATCH3_COLUMNS - 1) * spacing) / 2;
    for (let i = 0; i < MATCH3_INITIAL_BALLS; i++) {
      const col = i % MATCH3_COLUMNS;
      const row = Math.floor(i / MATCH3_COLUMNS);
      const x = startX + col * spacing;
      const y = bottomY - row * spacing;
      const colorIndex = i % MATCH3_PALETTE.length;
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
    const index = this.colorThrowIndex % MATCH3_PALETTE.length;
    this.aimImage.setTexture(this.colorTextureKeys[index]);
  }

  /**
   * Двигает мяч-прицел за курсором по горизонтали. Прицел больше не ограничен
   * рамками стакана (может выходить за них), но остаётся в пределах экрана.
   * По вертикали прицел опускается сверху к линии прицела (см. startAimDescent).
   */
  private updateAimPosition(delta: number): void {
    const minX = this.aimRadius;
    const maxX = this.scale.width - this.aimRadius;
    this.aimX = Phaser.Math.Clamp(this.input.activePointer.worldX, minX, maxX);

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
      const index = this.colorThrowIndex % MATCH3_PALETTE.length;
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

  /** Пробел и ЛКМ — сброс мяча; обработчики снимаются при shutdown сцены. */
  private setupInput(): void {
    this.input.on('pointerdown', this.onPointerDown);
    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-SPACE', this.onDropKey);
    keyboard?.on('keydown-ESC', this.onOpenMenu);
    keyboard?.on('keydown-P', this.onOpenMenu);
    this.events.once('shutdown', () => {
      this.input.off('pointerdown', this.onPointerDown);
      keyboard?.off('keydown-SPACE', this.onDropKey);
      keyboard?.off('keydown-ESC', this.onOpenMenu);
      keyboard?.off('keydown-P', this.onOpenMenu);
    });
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
    const limit = this.scale.height + MATCH3_RESPAWN_MARGIN;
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
    ball.setPosition(x, MATCH3_RESPAWN_SPAWN_Y);
    ball.setVelocity(0, MATCH3_RESPAWN_SPEED * MATTER_VELOCITY_SCALE);
    ball.markActive();
  }

  // --- Переключение фазы ---

  /** Переход к цветным броскам: следующий мяч-прицел — цветной (см. dropAimBall). */
  private switchToColorPhase(): void {
    this.phase = 'color';
    this.colorThrowIndex = 0;
    this.refreshAimBall();
  }

  // --- Match-3 ---

  /**
   * Пересчитывает связи «близости» между мячами одного цвета по актуальным
   * позициям и рисует соединительные линии. Мячи движутся физикой, поэтому
   * связи устаревают каждый кадр — их перестраиваем целиком в update().
   *
   * Порог близости: расстояние между центрами ≤ r1 + r2 + MATCH3_CLOSE_TOLERANCE
   * (для одинаковых радиусов = 2*r + допуск). Допуск читается в рантайме,
   * поэтому его можно менять на лету (UI-слайдер).
   */
  private updateCloseLinks(): void {
    this.adjacency.clear();
    this.matchLines.clear();

    const balls = this.liveBalls;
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

        // Линия цветом мячей, толщиной в треть их диаметра.
        this.matchLines.lineStyle((a.radius * 2) / 3, MATCH3_PALETTE[a.colorIndex], 1);
        this.matchLines.lineBetween(a.getX(), a.getY(), b.getX(), b.getY());
      }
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

  // --- Вспомогательный визуал ---

  private createHint(): void {
    const { width, height } = this.scale;
    this.add
      .text(
        width / 2,
        height - 18,
        'Пробел или ЛКМ — сбросить мяч · Esc или P — меню · T — допуск близости',
        {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '15px',
          color: '#cbd5e1',
        },
      )
      .setOrigin(0.5, 0.5);
  }

  /**
   * Тестовый слайдер допуска близости MATCH3_CLOSE_TOLERANCE в правом верхнем
   * углу (вне стакана, поэтому не конфликтует с мячом-прицелом).
   * По умолчанию скрыт — игра не перегружена; открывается/закрывается по T.
   * Значение читается сценой каждый кадр (updateCloseLinks), поэтому линии и
   * матчинг реагируют на перетаскивание в реальном времени.
   */
  private createToleranceSlider(): void {
    const { width: sceneWidth } = this.scale;
    const panelWidth = 240;
    const panelHeight = 66;
    const margin = 12;
    this.toleranceSlider = new ToleranceSlider(
      this,
      sceneWidth - margin - panelWidth,
      margin,
      {
        width: panelWidth,
        height: panelHeight,
        min: MATCH3_CLOSE_TOLERANCE_MIN,
        max: MATCH3_CLOSE_TOLERANCE_MAX,
        value: MATCH3_CLOSE_TOLERANCE,
        onChange: setMatch3CloseTolerance,
      },
    );
    this.toleranceSlider.setVisible(false);

    // Ссылку на клавиатуру берём заранее: при shutdown сцены плагин уже недоступен.
    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-T', this.onToggleToleranceSlider);
    this.events.once('shutdown', () => {
      keyboard?.off('keydown-T', this.onToggleToleranceSlider);
      this.toleranceSlider?.destroy();
      this.toleranceSlider = undefined;
    });
  }
}
