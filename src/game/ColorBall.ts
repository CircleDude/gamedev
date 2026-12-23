import Phaser from 'phaser';
import { BALL_FRICTION_AIR, COLOR_BALL_FRICTION, COLOR_BALL_RESTITUTION } from './constants';

/**
 * Тело MatterJS, которое Phaser вешает напрямую на gameObject.body.
 * Нам нужны id (для карты контактов match-3), позиция и угол.
 */
interface MatterBodyLike {
  id: number;
  position: { x: number; y: number };
  angle: number;
}

type BodySprite = Phaser.GameObjects.Sprite & { body: MatterBodyLike };

/**
 * Модуль MatterJS в Phaser 4 доступен в рантайме как Phaser.Physics.Matter.Matter.
 * setVelocity принимает вектор {x, y} (как в Ball.ts).
 */
const Matter = (
  Phaser.Physics.Matter as unknown as {
    Matter: {
      Body: {
        setVelocity(body: MatterBodyLike, velocity: { x: number; y: number }): void;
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
 * colorIndex — индекс цвета в MATCH3_PALETTE (>= 0). Для баскетбольного мяча
 * match-3 (фаза basketball) colorIndex < 0 — такие мячи в матчах не участвуют.
 */
export class ColorBall {
  readonly colorIndex: number;
  readonly radius: number;
  matched = false;

  private readonly scene: Phaser.Scene;
  private readonly bodySprite: BodySprite;
  private readonly view: Phaser.GameObjects.Image;
  private readonly highlight: Phaser.GameObjects.Image;

  private highlightOn = false;
  private highlightTime = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    textureKey: string,
    highlightTextureKey: string,
    colorIndex: number,
    radius: number,
  ) {
    this.scene = scene;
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

    this.view = scene.add.image(x, y, textureKey);
    this.highlight = scene.add.image(x, y, highlightTextureKey).setVisible(false);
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

  /** Задаёт скорость тела (передача импульса от метателя). */
  setVelocity(vx: number, vy: number): void {
    Matter.Body.setVelocity(this.bodySprite.body, { x: vx, y: vy });
  }

  update(delta: number): void {
    const body = this.bodySprite.body;
    this.view.setPosition(body.position.x, body.position.y);
    this.view.setRotation(body.angle);
    this.highlight.setPosition(body.position.x, body.position.y);
    this.highlight.setRotation(body.angle);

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
    const world = this.scene.matter.world as unknown as { remove(body: unknown): void };
    world.remove(this.bodySprite.body);
    this.bodySprite.destroy();
    this.view.destroy();
    this.highlight.destroy();
  }
}
