import Phaser from 'phaser';
import {
  BALL_FRICTION_AIR,
  BALL_SQUASH_MAX,
  BALL_SQUASH_MS,
  BALL_SQUASH_SPEED,
  COLOR_BALL_FRICTION,
  COLOR_BALL_RESTITUTION,
  MATCH3_SETTLE_MS,
  MATCH3_SETTLE_SPEED,
  MATTER_VELOCITY_SCALE,
} from './constants';

/**
 * Тело MatterJS, которое Phaser вешает напрямую на gameObject.body.
 * Нам нужны id (для карты контактов match-3), позиция, скорость и угол.
 */
interface MatterBodyLike {
  id: number;
  position: { x: number; y: number };
  velocity: { x: number; y: number };
  speed: number;
  angle: number;
}

/** Пара столкновения Matter — достаточно нормали контакта и участвующих тел. */
interface CollisionPairLike {
  bodyA: MatterBodyLike;
  bodyB: MatterBodyLike;
  collision: { normal: { x: number; y: number } };
}

type BodySprite = Phaser.GameObjects.Sprite & { body: MatterBodyLike };

/** Мир Matter (в типах Phaser 4 описан не полностью) — подписки и удаление тела. */
interface MatterWorldLike {
  on(event: string, fn: unknown, context?: unknown): void;
  off(event: string, fn: unknown, context?: unknown): void;
  remove(body: unknown): void;
}

/**
 * Модуль MatterJS в Phaser 4 доступен в рантайме как Phaser.Physics.Matter.Matter.
 * setVelocity/setPosition принимают вектор {x, y} (как в Ball.ts).
 */
const Matter = (
  Phaser.Physics.Matter as unknown as {
    Matter: {
      Body: {
        setVelocity(body: MatterBodyLike, velocity: { x: number; y: number }): void;
        setPosition(body: MatterBodyLike, position: { x: number; y: number }): void;
        setAngularVelocity(body: MatterBodyLike, value: number): void;
      };
    };
  }
).Matter;

/** Пульс подсветки: период, мс. */
const HIGHLIGHT_PULSE_MS = 200;
const HIGHLIGHT_ALPHA_MIN = 0.3;
const HIGHLIGHT_ALPHA_MAX = 0.7;

/**
 * Лёгкий физический мяч для match-3: скрытый физический спрайт (Matter-круг)
 * + видимый образ + белая подсветка. Физика шагается вручную (см. matterStep.ts),
 * поэтому позиция/угол видимых объектов синхронизируются вручную каждый кадр
 * — тот же приём, что в Ball.
 *
 * Видимый образ — контейнер с осью деформации (как в Ball): при ударе мяч
 * сжимается вдоль нормали контакта. Сжатие включается только у «недавно
 * брошенного» мяча (markActive) и гаснет, когда мяч успокаивается.
 *
 * colorIndex — индекс цвета в MATCH3_PALETTE (>= 0). Для баскетбольного мяча
 * match-3 (фаза basketball) colorIndex < 0 — такие мячи в матчах не участвуют.
 */
export class ColorBall {
  readonly colorIndex: number;
  readonly radius: number;
  matched = false;

  private readonly world: MatterWorldLike;
  private readonly bodySprite: BodySprite;
  /**
   * Видимый узел: контейнер с осью деформации (rotation = угол сжатия,
   * scale = деформация). Ориентация узора живёт в дочернем ballImage.
   */
  private readonly view: Phaser.GameObjects.Container;
  private readonly ballImage: Phaser.GameObjects.Image;
  private readonly highlight: Phaser.GameObjects.Image;

  private highlightOn = false;
  private highlightTime = 0;

  /** «Недавно брошен»: мяч сжимается при ударах, пока не успокоится. */
  private active = false;
  private settleTime = 0;

  // Визуальное сжатие при ударе: вдоль нормали контакта (как в Ball).
  private squashTimer = 0;
  private squashPower = 0;
  private squashAngle = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    textureKey: string,
    highlightTextureKey: string,
    colorIndex: number,
    radius: number,
  ) {
    this.colorIndex = colorIndex;
    this.radius = radius;

    this.bodySprite = scene.add.sprite(x, y, textureKey) as BodySprite;
    scene.matter.add.gameObject(this.bodySprite, {
      shape: { type: 'circle', radius },
      restitution: COLOR_BALL_RESTITUTION,
      friction: COLOR_BALL_FRICTION,
      frictionAir: BALL_FRICTION_AIR,
    });
    this.bodySprite.setVisible(false);

    this.view = scene.add.container(x, y);
    this.ballImage = scene.add.image(0, 0, textureKey);
    this.view.add(this.ballImage);
    this.highlight = scene.add.image(x, y, highlightTextureKey).setVisible(false);

    // Ссылку на мир берём заранее: при shutdown сцены scene.matter уже null,
    // и обращение к нему в callback ломает рестарт сцены.
    this.world = scene.matter.world as unknown as MatterWorldLike;
    this.world.on('collisionstart', this.onCollisionStart, this);
    scene.events.once('shutdown', () => {
      this.world.off('collisionstart', this.onCollisionStart, this);
    });
  }

  getBody(): MatterBodyLike {
    return this.bodySprite.body;
  }

  getBodyId(): number {
    return this.bodySprite.body.id;
  }

  getX(): number {
    return this.bodySprite.body.position.x;
  }

  getY(): number {
    return this.bodySprite.body.position.y;
  }

  /** Задаёт скорость тела (передача импульса от метателя/возврата). */
  setVelocity(vx: number, vy: number): void {
    Matter.Body.setVelocity(this.bodySprite.body, { x: vx, y: vy });
  }

  /** Телепорт тела (возврат улетевшего мяча): сброс вращения и синхронизация вида. */
  setPosition(x: number, y: number): void {
    Matter.Body.setPosition(this.bodySprite.body, { x, y });
    Matter.Body.setAngularVelocity(this.bodySprite.body, 0);
    this.syncView();
  }

  /** Помечает мяч как «недавно брошен» — он будет сжиматься при ударах. */
  markActive(): void {
    this.active = true;
    this.settleTime = 0;
  }

  update(delta: number): void {
    const body = this.bodySprite.body;
    this.syncView();
    this.highlight.setPosition(body.position.x, body.position.y);
    this.highlight.setRotation(body.angle);

    // «Недавно брошенный» мяч сжимается при ударах, пока не успокоится.
    if (this.active) {
      const speedPxS = body.speed / MATTER_VELOCITY_SCALE;
      if (speedPxS < MATCH3_SETTLE_SPEED) {
        this.settleTime += delta;
        if (this.settleTime >= MATCH3_SETTLE_MS) this.active = false;
      } else {
        this.settleTime = 0;
      }
    }

    // Сжатие вдоль нормали контакта: нарастает и плавно спадает.
    if (this.squashTimer > 0) {
      this.squashTimer -= delta;
      const t = Math.max(this.squashTimer, 0) / BALL_SQUASH_MS;
      const pulse = Math.sin(t * Math.PI);
      const s = this.squashPower * pulse;
      this.view.rotation = this.squashAngle;
      this.view.scaleX = 1 - BALL_SQUASH_MAX * s;
      this.view.scaleY = 1 + BALL_SQUASH_MAX * 0.6 * s;
      this.ballImage.rotation = body.angle - this.squashAngle;
      if (this.squashTimer <= 0) {
        this.squashTimer = 0;
        this.resetVisual();
      }
    } else {
      this.resetVisual();
    }

    if (this.highlightOn) {
      this.highlightTime += delta;
      const t = Math.sin((this.highlightTime / HIGHLIGHT_PULSE_MS) * Math.PI * 2) * 0.5 + 0.5;
      this.highlight.setAlpha(HIGHLIGHT_ALPHA_MIN + t * (HIGHLIGHT_ALPHA_MAX - HIGHLIGHT_ALPHA_MIN));
    }
  }

  /** Подсветка перед исчезновением: белый пульсирующий ореол поверх мяча. */
  setHighlight(on: boolean): void {
    this.highlightOn = on;
    this.highlight.setVisible(on);
    if (on) {
      this.highlightTime = 0;
      this.highlight.setAlpha(HIGHLIGHT_ALPHA_MAX);
    }
  }

  /** Удаляет тело из мира и все видимые объекты. */
  destroy(): void {
    this.world.off('collisionstart', this.onCollisionStart, this);
    this.world.remove(this.bodySprite.body);
    this.bodySprite.destroy();
    this.ballImage.destroy();
    this.view.destroy();
    this.highlight.destroy();
  }

  /** Копирует позицию/угол физического тела в видимый узел. */
  private syncView(): void {
    const body = this.bodySprite.body;
    this.view.x = body.position.x;
    this.view.y = body.position.y;
    this.ballImage.rotation = body.angle;
  }

  /** Возвращает видимый узел к недеформированному виду с поворотом тела. */
  private resetVisual(): void {
    this.view.scaleX = 1;
    this.view.scaleY = 1;
    this.view.rotation = 0;
    this.ballImage.rotation = this.bodySprite.body.angle;
  }

  private onCollisionStart = (event: { pairs: CollisionPairLike[] }): void => {
    if (!this.active) return;
    for (const pair of event.pairs) {
      if (pair.bodyA !== this.bodySprite.body && pair.bodyB !== this.bodySprite.body) continue;
      const normal = pair.collision.normal;
      const speedPxS = this.bodySprite.body.speed / MATTER_VELOCITY_SCALE;
      this.startSquash(normal.x, normal.y, speedPxS);
    }
  };

  /**
   * Запускает пульс сжатия (как в Ball): ось — вдоль нормали удара, сила — от
   * скорости, ограничения одинаковые: clamp(скорость / BALL_SQUASH_SPEED, 0, 1).
   */
  private startSquash(normalX: number, normalY: number, speedPxS: number): void {
    this.squashAngle = Math.atan2(normalY, normalX);
    this.squashPower = Phaser.Math.Clamp(speedPxS / BALL_SQUASH_SPEED, 0, 1);
    this.squashTimer = BALL_SQUASH_MS;
  }
}
