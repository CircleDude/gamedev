/**
 * Экран выбора уровней — «змейка» из шаров по синус-кривой.
 * Первый шар — «Обучение», далее 12 уровней. Открытые/пройденные шары цветные
 * и с номером, закрытые — тёмные и без надписи. Линия-связь (как у близких
 * мячей match-3) рисуется между шаром и следующим, если шар пройден.
 * Клик по цветному шару запускает уровень (или обучение); Esc/«Назад» — в меню.
 */

import Phaser from 'phaser';
import { MenuButton } from './ui/MenuButton';
import { ensureSolidBallTexture } from './ballSkins';
import {
  GAME_WIDTH,
  LEVEL_BALL_COLORS,
  LEVEL_BALL_HOVER_SCALE,
  LEVEL_BALL_LOCKED_ALPHA,
  LEVEL_BALL_LOCKED_COLOR,
  LEVEL_BALL_NUMBER_COLOR,
  LEVEL_BALL_NUMBER_SIZE,
  LEVEL_BALL_NUMBER_STROKE,
  LEVEL_BALL_RADIUS,
  LEVEL_BALL_TUTORIAL_COLOR,
  LEVEL_BALL_TUTORIAL_MARK,
} from './constants';
import { LEVEL_NODES, type LevelNode } from './levels';
import { drawBallLink, snakePositions, snakeVerticalPositions, type SnakePoint } from './levelSnake';
import { loadProgress, setLastLevel } from './storage';
import { createSnow } from './snow';
import { fitUiCamera, isPortrait, visibleWorldBounds } from './viewport';
import { track } from './analytics';
import { onRemoteAction, type RemoteAction } from './sber';

const TITLE_TEXT = 'Выбор уровня';
const TITLE_Y = 64;
const BACK_BUTTON_Y = 560;
const BACK_BUTTON_WIDTH = 220;
// Рамка фокуса пульта вокруг выбранного шара уровня (жёлтая, как у MenuButton).
const FOCUS_RING_COLOR = 0xfacc15; // yellow-400
const FOCUS_RING_EXTRA = 10; // насколько рамка шире шара, px

// Портрет: «змейка» идёт снизу вверх плавной вертикальной синусоидой по всей
// высоте экрана (горизонтальная кривая на узком экране дала бы наложения шаров).
// Шаг вдоль волны и радиус шаров подбираются так, чтобы соседние не перекрывались.
const PORTRAIT_TITLE_TOP = 56; // отступ заголовка от верхнего края видимой области
const PORTRAIT_BACK_BOTTOM = 72; // отступ кнопки «Назад» от нижнего края
const PORTRAIT_SNAKE_GAP = 96; // зазор между «змейкой» и заголовком/кнопкой
const PORTRAIT_SNAKE_AMPLITUDE = 150; // размах волны по горизонтали, px
const PORTRAIT_SNAKE_WAVES = 1.5; // число полных периодов волны (мягкая синусоида)
const PORTRAIT_SIDE_MARGIN = 16; // отступ крайних шаров от краёв экрана
const PORTRAIT_BALL_GAP = 8; // минимальный зазор между соседними шарами вдоль волны
const PORTRAIT_MIN_BALL_RADIUS = 14; // ниже этого радиуса шары не уменьшаем

/** Ключ текстуры закрытого (тёмного) шара — общий для всех закрытых уровней. */
const LOCKED_TEXTURE_KEY = 'level-ball-locked';

/** Состояние узла змейки для отрисовки. */
interface NodeState {
  unlocked: boolean;
  completed: boolean;
}

/** Итоговая раскладка экрана: позиции шаров и вертикальные позиции заголовка и «Назад». */
interface LevelLayout {
  positions: SnakePoint[];
  titleY: number;
  backY: number;
}

export class LevelSelectScene extends Phaser.Scene {
  /** Радиус шаров: в портрете уменьшается, чтобы шары влезли вдоль «змейки». */
  private ballRadius = LEVEL_BALL_RADIUS;
  private positions: SnakePoint[] = [];
  private states: NodeState[] = [];
  private focusIndex = 0;
  private focusRing?: Phaser.GameObjects.Arc;

  constructor() {
    super('LevelSelectScene');
  }

  create(): void {
    // Мир центрируется в окне браузера. В портрете камера приближается, чтобы
    // шары уровней и кнопка «Назад» были крупными и удобными для пальца.
    fitUiCamera(this);

    // Падающий снег на фоне (включается/выключается настройкой «Снег»).
    createSnow(this);

    track('level_select_opened');

    const portrait = isPortrait(this);

    const progress = loadProgress();
    const states = this.buildStates(progress.unlocked, progress.completed, progress.tutorialDone);
    const layout = portrait ? this.portraitLayout() : this.landscapeLayout();

    this.add
      .text(GAME_WIDTH / 2, layout.titleY, TITLE_TEXT, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5);

    this.drawLinks(states, layout.positions);
    for (let i = 0; i < LEVEL_NODES.length; i++) {
      this.createNode(LEVEL_NODES[i], i, layout.positions[i], states[i]);
    }
    this.highlightCurrent(states, layout.positions);

    new MenuButton(this, GAME_WIDTH / 2, layout.backY, {
      label: 'Назад',
      width: BACK_BUTTON_WIDTH,
      height: 56,
      withPhysics: false,
      onClick: () => this.scene.start('MenuScene'),
    });

    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('MenuScene'));

    // Навигация пультом по шарам уровней (см. setupFocus).
    this.positions = layout.positions;
    this.states = states;
    this.setupFocus();
  }

  /** Ландшафт: прежняя горизонтальная синус-кривая во весь мир. */
  private landscapeLayout(): LevelLayout {
    this.ballRadius = LEVEL_BALL_RADIUS;
    return {
      positions: snakePositions(LEVEL_NODES.length),
      titleY: TITLE_Y,
      backY: BACK_BUTTON_Y,
    };
  }

  /**
   * Портрет: «змейка» плавной вертикальной волной по всей высоте видимой области.
   * Радиус шаров уменьшается, если шаг вдоль волны меньше диаметра, — иначе шары
   * наложились бы в точках разворота волны.
   */
  private portraitLayout(): LevelLayout {
    const view = visibleWorldBounds(this);
    const titleY = view.y + PORTRAIT_TITLE_TOP;
    const backY = view.y + view.height - PORTRAIT_BACK_BOTTOM;
    const top = titleY + PORTRAIT_SNAKE_GAP;
    const bottom = backY - PORTRAIT_SNAKE_GAP;
    const count = LEVEL_NODES.length;
    const step = count <= 1 ? 0 : (bottom - top) / (count - 1);
    this.ballRadius = Math.min(
      LEVEL_BALL_RADIUS,
      Math.max(PORTRAIT_MIN_BALL_RADIUS, (step - PORTRAIT_BALL_GAP) / 2),
    );
    const amplitude = Math.min(
      PORTRAIT_SNAKE_AMPLITUDE,
      view.width / 2 - this.ballRadius - PORTRAIT_SIDE_MARGIN,
    );
    return {
      positions: snakeVerticalPositions(
        count,
        GAME_WIDTH / 2,
        top,
        bottom,
        amplitude,
        PORTRAIT_SNAKE_WAVES,
      ),
      titleY,
      backY,
    };
  }

  /** Состояние каждого узла: открыт (цветной) и пройден (связь с следующим). */
  private buildStates(unlocked: number, completed: boolean[], tutorialDone: boolean): NodeState[] {
    return LEVEL_NODES.map((node) => {
      if (node.kind === 'tutorial') {
        return { unlocked: true, completed: tutorialDone };
      }
      const levelIndex = node.levelIndex ?? 0;
      return {
        unlocked: levelIndex < unlocked,
        completed: completed[levelIndex] === true,
      };
    });
  }

  /** Связь рисуется между шаром и следующим, если шар пройден (тёмные не связаны). */
  private drawLinks(states: NodeState[], positions: SnakePoint[]): void {
    const graphics = this.add.graphics();
    graphics.setDepth(0);
    for (let i = 0; i < states.length - 1; i++) {
      if (!states[i].completed) continue;
      const color = this.nodeColor(i);
      drawBallLink(graphics, positions[i].x, positions[i].y, positions[i + 1].x, positions[i + 1].y, color);
    }
  }

  /** Цвет шара узла: «Обучение» — отдельный, уровни — по палитре. */
  private nodeColor(index: number): number {
    const node = LEVEL_NODES[index];
    if (node.kind === 'tutorial') return LEVEL_BALL_TUTORIAL_COLOR;
    return LEVEL_BALL_COLORS[(node.levelIndex ?? 0) % LEVEL_BALL_COLORS.length];
  }

  /** Шар узла: цветной с номером (открыт) или тёмный без надписи (закрыт). */
  private createNode(node: LevelNode, index: number, pos: SnakePoint, state: NodeState): void {
    const radius = this.ballRadius;
    if (!state.unlocked) {
      ensureSolidBallTexture(this, LOCKED_TEXTURE_KEY, LEVEL_BALL_LOCKED_COLOR, radius);
      this.add.image(pos.x, pos.y, LOCKED_TEXTURE_KEY).setAlpha(LEVEL_BALL_LOCKED_ALPHA).setDepth(1);
      return;
    }

    const color = this.nodeColor(index);
    const key = ensureSolidBallTexture(this, `level-ball-${color}`, color, radius);
    const ball = this.add.image(pos.x, pos.y, key).setDepth(1);

    // Номер уровня / метка обучения поверх шара (размер пропорционален шару).
    const numberSize = Math.round(LEVEL_BALL_NUMBER_SIZE * (radius / LEVEL_BALL_RADIUS));
    this.add
      .text(pos.x, pos.y, this.nodeLabel(node), {
        fontFamily: 'system-ui, sans-serif',
        fontSize: `${numberSize}px`,
        fontStyle: 'bold',
        color: LEVEL_BALL_NUMBER_COLOR,
        stroke: LEVEL_BALL_NUMBER_STROKE,
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(2);

    this.makeInteractive(ball, node);
  }

  /** Надпись на шаре: номер уровня или метка обучения. */
  private nodeLabel(node: LevelNode): string {
    return node.kind === 'tutorial' ? LEVEL_BALL_TUTORIAL_MARK : `${(node.levelIndex ?? 0) + 1}`;
  }

  /** Клик по цветному шару запускает обучение или уровень. */
  private makeInteractive(ball: Phaser.GameObjects.Image, node: LevelNode): void {
    const textureSize = this.ballRadius * 2 + 8;
    ball.setInteractive(
      new Phaser.Geom.Circle(textureSize / 2, textureSize / 2, this.ballRadius),
      Phaser.Geom.Circle.Contains,
    );
    ball.on('pointerover', () => ball.setScale(LEVEL_BALL_HOVER_SCALE));
    ball.on('pointerout', () => ball.setScale(1));
    ball.on('pointerup', () => this.startNode(node));
  }

  /** Запуск обучения (ступень 0) или уровня; сцена геймплея читает registry. */
  private startNode(node: LevelNode): void {
    if (node.kind === 'tutorial') {
      this.registry.set('tutorialStage', 0);
      this.registry.set('level', 0);
    } else {
      const levelIndex = node.levelIndex ?? 0;
      this.registry.set('tutorialStage', undefined);
      this.registry.set('level', levelIndex);
      setLastLevel(levelIndex);
    }
    this.scene.start('Match3Scene');
  }

  /** Ставит фокус на текущий уровень и слушает действия пульта. */
  private setupFocus(): void {
    const initial = this.lastUnlockedIndex(this.states);
    this.focusIndex = initial >= 0 ? initial : 0;
    const pos = this.positions[this.focusIndex];
    this.focusRing = this.add
      .circle(pos.x, pos.y, this.ballRadius + FOCUS_RING_EXTRA, 0x000000, 0)
      .setStrokeStyle(4, FOCUS_RING_COLOR)
      .setDepth(3);
    onRemoteAction(this, (action) => this.onRemote(action));
  }

  /** Навигация пультом: влево/вправо — смена шара, OK — запуск, Back — в меню. */
  private onRemote(action: RemoteAction): void {
    switch (action) {
      case 'left':
        this.moveFocus(-1);
        break;
      case 'right':
        this.moveFocus(1);
        break;
      case 'ok':
        this.startNode(LEVEL_NODES[this.focusIndex]);
        break;
      case 'back':
        this.scene.start('MenuScene');
        break;
      default:
        break;
    }
  }

  /** Двигает фокус к следующему открытому шару; у края «змейки» остаётся на месте. */
  private moveFocus(delta: number): void {
    const count = this.states.length;
    let i = this.focusIndex;
    for (let step = 0; step < count; step++) {
      i += delta;
      if (i < 0 || i >= count) return;
      if (this.states[i].unlocked) {
        this.focusIndex = i;
        const pos = this.positions[i];
        this.focusRing?.setPosition(pos.x, pos.y);
        return;
      }
    }
  }

  /** Индекс последнего открытого узла (текущий уровень); -1 — открытых нет. */
  private lastUnlockedIndex(states: NodeState[]): number {
    let current = -1;
    for (let i = 0; i < states.length; i++) {
      if (states[i].unlocked) current = i;
    }
    return current;
  }

  /** Пульсирующее кольцо вокруг последнего открытого узла («текущий уровень»). */
  private highlightCurrent(states: NodeState[], positions: SnakePoint[]): void {
    const current = this.lastUnlockedIndex(states);
    if (current < 0) return;
    const ring = this.add
      .circle(positions[current].x, positions[current].y, this.ballRadius + 6, 0x000000, 0)
      .setStrokeStyle(3, 0xffffff, 0.9)
      .setDepth(0);
    this.tweens.add({
      targets: ring,
      scaleX: 1.12,
      scaleY: 1.12,
      alpha: 0.5,
      yoyo: true,
      repeat: -1,
      duration: 700,
    });
  }
}
