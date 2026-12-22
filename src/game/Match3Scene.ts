import Phaser from 'phaser';
import { Ball } from './Ball';
import { ColorBall } from './ColorBall';
import { Hoop } from './Hoop';
import { BALL_SKINS, ensureBallTexture, ensureSolidBallTexture, getBallSkin } from './ballSkins';
import {
  BALL_RADIUS,
  BALL_RESTING_THRESH,
  COLOR_BALL_RADIUS,
  GRAVITY_Y,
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
  MATCH3_SPAWN,
  MATCH3_ZONE,
  WALL_COLOR,
  WALL_EDGE_COLOR,
  WALL_FRICTION,
  WALL_RESTITUTION,
  ZONE_ALPHA,
  ZONE_COLOR,
  setMatch3CloseTolerance,
} from './constants';
import type { HoopConfig } from './levels';
import { disableMatterAutoUpdate, setRestingThresh, stepMatterWorld } from './matterStep';
import { createArenaBounds } from './arena';
import { ToleranceSlider } from './ui/ToleranceSlider';

/** Кольцо на дне воронки: зазор совпадает с внутренним проёмом кольца. */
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
 * ручной шаг физики (matterStep.ts), метатель Ball. Сверху — «стакан» с
 * воронкой на дне, наполненный цветными мячами (ColorBall). Игрок кидает
 * баскетбольный мяч в стакан; после попадания фаза переключается на цветные
 * броски, а близкие мячи одного цвета (3+) подсвечиваются и исчезают.
 *
 * Старые сцены (меню, уровни) не удалены — они просто не автостартуют,
 * т.к. Match3Scene поставлена первой в config.ts.
 */
export class Match3Scene extends Phaser.Scene {
  private phase: Match3Phase = 'basketball';
  private thrower!: Ball;
  private hoop!: Hoop;

  /** Цветные мячи стакана (участники match-3). */
  private liveBalls: ColorBall[] = [];
  /** Свободные баскетбольные мячи (только физика; вне match-3). */
  private freeBasketballs: ColorBall[] = [];

  /** Карта тело → цветной мяч (по id тела Matter). */
  private bodyMap = new Map<number, ColorBall>();
  /** Рёбра «близости» между цветными мячами (id тел); перестраиваются за кадр. */
  private adjacency = new Map<number, Set<number>>();

  private colorThrowIndex = 0;
  private basketballTextureKey = '';
  private highlightTextureKey = '';
  private particleTextureKey = '';
  private colorTextureKeys: string[] = [];

  /** Слой соединительных линий близких мячей одного цвета (перерисовка за кадр). */
  private matchLines!: Phaser.GameObjects.Graphics;

  /** Тестовый слайдер допуска близости (см. createToleranceSlider). */
  private toleranceSlider?: ToleranceSlider;

  /** Показать/скрыть тестовый слайдер допуска (клавиша T). */
  private readonly onToggleToleranceSlider = (): void => {
    const slider = this.toleranceSlider;
    if (!slider) return;
    slider.setVisible(!slider.isVisible());
  };

  constructor() {
    super('Match3Scene');
  }

  preload(): void {
    // Спрайт кулака рогатки (общий с GameScene).
    this.load.image('fist', 'fist.png');
  }

  create(): void {
    // Сцена может перезапускаться — сбрасываем состояние.
    this.phase = 'basketball';
    this.colorThrowIndex = 0;
    this.liveBalls = [];
    this.freeBasketballs = [];
    this.bodyMap = new Map();
    this.adjacency = new Map();

    // Один Graphics-слой для соединительных линий близких мячей;
    // очищается и перерисовывается каждый кадр (см. updateCloseLinks).
    this.matchLines = this.add.graphics();
    this.matchLines.setDepth(-1);

    this.matter.world.setGravity(0, GRAVITY_Y);
    disableMatterAutoUpdate(this);
    setRestingThresh(BALL_RESTING_THRESH);
    createArenaBounds(this);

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
    const skinId = (this.registry.get('ballSkin') as string | undefined) ?? BALL_SKINS[0].id;
    this.basketballTextureKey = ensureBallTexture(this, getBallSkin(skinId));

    this.buildCup();
    this.hoop = new Hoop(this, MATCH3_HOOP);
    this.hoop.reset();

    this.createZoneVisual();
    this.spawnInitialBalls();
    this.createThrower();
    this.createHint();
    this.createToleranceSlider();
  }

  update(_time: number, delta: number): void {
    stepMatterWorld(this, delta);
    this.thrower.update(delta);
    for (const ball of this.liveBalls) {
      ball.update(delta);
    }
    for (const ball of this.freeBasketballs) {
      ball.update(delta);
    }
    this.hoop.update(delta);
    this.checkBasketballInCup();
    this.updateCloseLinks();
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

    // Воронка: внутренние кромки от нижних углов стакана к зазору над кольцом.
    const gapLeftX = MATCH3_HOOP_RING_X - MATCH3_FUNNEL_GAP / 2;
    const gapRightX = MATCH3_HOOP_RING_X + MATCH3_FUNNEL_GAP / 2;
    const gapY = MATCH3_HOOP_RING_Y;
    this.addFunnelWall(MATCH3_CUP_LEFT_X, MATCH3_CUP_FUNNEL_Y, gapLeftX, gapY, 1);
    this.addFunnelWall(MATCH3_CUP_RIGHT_X, MATCH3_CUP_FUNNEL_Y, gapRightX, gapY, -1);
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

  // --- Наполнение стакана и метатель ---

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

  private createThrower(): void {
    // Первый метатель — баскетбольный мяч (радиус BALL_RADIUS, текстура скина).
    this.thrower = new Ball(
      this,
      MATCH3_SPAWN.x,
      MATCH3_SPAWN.y,
      MATCH3_ZONE,
      undefined,
      undefined,
      this.onThrowerLaunch,
    );
  }

  /** Бросок метателя: создаёт свободный мяч и сбрасывает метатель в зону. */
  private readonly onThrowerLaunch = (): void => {
    const x = this.thrower.getX();
    const y = this.thrower.getY();
    const velocity = this.thrower.getVelocity();

    if (this.phase === 'basketball') {
      const ball = new ColorBall(
        this,
        x,
        y,
        this.basketballTextureKey,
        this.highlightTextureKey,
        -1,
        BALL_RADIUS,
      );
      ball.setVelocity(velocity.x, velocity.y);
      this.freeBasketballs.push(ball);
      this.thrower.reset(MATCH3_SPAWN.x, MATCH3_SPAWN.y);
      return;
    }

    const colorIndex = this.colorThrowIndex % MATCH3_PALETTE.length;
    const ball = new ColorBall(
      this,
      x,
      y,
      this.colorTextureKeys[colorIndex],
      this.highlightTextureKey,
      colorIndex,
      COLOR_BALL_RADIUS,
    );
    ball.setVelocity(velocity.x, velocity.y);
    this.liveBalls.push(ball);
    this.bodyMap.set(ball.getBodyId(), ball);

    // Следующий цвет — циклический перебор палитры.
    this.colorThrowIndex += 1;
    const nextIndex = this.colorThrowIndex % MATCH3_PALETTE.length;
    this.thrower.setProjectileTexture(this.colorTextureKeys[nextIndex], this.paletteEdge(nextIndex));
    this.thrower.reset(MATCH3_SPAWN.x, MATCH3_SPAWN.y);
  };

  /** Затемнённый контур цвета палитры (для резинки/контура метателя). */
  private paletteEdge(index: number): number {
    const color = MATCH3_PALETTE[index];
    const r = Math.round(((color >> 16) & 0xff) * 0.55);
    const g = Math.round(((color >> 8) & 0xff) * 0.55);
    const b = Math.round((color & 0xff) * 0.55);
    return (r << 16) | (g << 8) | b;
  }

  // --- Переключение фазы ---

  /** Баскетбольный мяч внутри стакана (AABB) → переход в фазу цветных бросков. */
  private checkBasketballInCup(): void {
    if (this.phase !== 'basketball') return;
    for (const ball of this.freeBasketballs) {
      const x = ball.getX();
      const y = ball.getY();
      const inside =
        x > MATCH3_CUP_LEFT_X &&
        x < MATCH3_CUP_RIGHT_X &&
        y > MATCH3_CUP_TOP_Y &&
        y < MATCH3_CUP_FUNNEL_Y;
      if (inside) {
        this.switchToColorPhase();
        return;
      }
    }
  }

  private switchToColorPhase(): void {
    this.phase = 'color';
    this.colorThrowIndex = 0;
    // Метатель меняет радиус — тело Matter фиксирует радиус при создании,
    // поэтому пересоздаём метатель под цветной мяч.
    this.thrower.destroy();
    this.thrower = new Ball(
      this,
      MATCH3_SPAWN.x,
      MATCH3_SPAWN.y,
      MATCH3_ZONE,
      undefined,
      undefined,
      this.onThrowerLaunch,
      {
        radius: COLOR_BALL_RADIUS,
        textureKey: this.colorTextureKeys[0],
        edgeColor: this.paletteEdge(0),
      },
    );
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
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.matched) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.matched || b.colorIndex !== a.colorIndex) continue;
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

  /** Ищет компоненты связности одного цвета и запускает match при размере ≥ 3. */
  private runMatchDetection(): void {
    const visited = new Set<number>();
    for (const ball of this.liveBalls) {
      if (ball.matched || ball.colorIndex < 0) continue;
      const id = ball.getBodyId();
      if (visited.has(id)) continue;
      const component = this.collectComponent(ball, visited);
      if (component.length >= MATCH3_MIN_MATCH) {
        this.onMatch(component);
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
        if (!neighbor || neighbor.matched || neighbor.colorIndex !== start.colorIndex) continue;
        visited.add(neighborId);
        stack.push(neighbor);
      }
    }
    return component;
  }

  private onMatch(component: ColorBall[]): void {
    for (const ball of component) {
      ball.matched = true;
      ball.setHighlight(true);
    }
    this.time.delayedCall(MATCH3_HIGHLIGHT_MS, () => this.removeBalls(component));
  }

  private removeBalls(component: ColorBall[]): void {
    // id тел собираем заранее: после destroy() Phaser обнуляет gameObject.body,
    // и обращение к getBodyId() после удаления привело бы к ошибке.
    const ids = component.map((ball) => ball.getBodyId());
    for (let i = 0; i < component.length; i++) {
      const ball = component[i];
      this.spawnParticles(ball.getX(), ball.getY(), MATCH3_PALETTE[ball.colorIndex]);
      this.bodyMap.delete(ids[i]);
      this.adjacency.delete(ids[i]);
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

  private createZoneVisual(): void {
    const { x, y, width, height } = MATCH3_ZONE;
    this.add
      .rectangle(x + width / 2, y + height / 2, width, height, 0x38bdf8, 0.05)
      .setStrokeStyle(2, ZONE_COLOR, ZONE_ALPHA);
  }

  private createHint(): void {
    const { width, height } = this.scale;
    this.add
      .text(
        width / 2,
        height - 18,
        'ЛКМ — кинуть мяч в стакан · сначала баскетбольный · T — допуск близости',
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
   * углу (вне зоны управления и стакана, поэтому не конфликтует с метателем).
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
