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
import { drawBallLink, snakeGridPositions, snakePositions, type SnakePoint } from './levelSnake';
import { loadProgress, setLastLevel } from './storage';
import { fitUiCamera, isPortrait } from './viewport';

const TITLE_TEXT = 'Выбор уровня';
const TITLE_Y = 64;
const BACK_BUTTON_Y = 560;
const BACK_BUTTON_WIDTH = 220;

// Портрет: горизонтальная синус-кривая на узком экране даёт наложения шаров
// (шаг вдоль кривой меньше диаметра), поэтому раскладываем их «лесенкой» по двум
// колонкам — шары крупные и врозь. Заголовок и «Назад» разносим к краям экрана.
const PORTRAIT_TITLE_Y = 60;
const PORTRAIT_BACK_BUTTON_Y = 580;
const PORTRAIT_SNAKE_TOP_Y = 130;
const PORTRAIT_SNAKE_BOTTOM_Y = 520;
const PORTRAIT_SNAKE_COLUMN_OFFSET = 120;

/** Ключ текстуры закрытого (тёмного) шара — общий для всех закрытых уровней. */
const LOCKED_TEXTURE_KEY = 'level-ball-locked';
/** Размер текстуры шара: radius*2 + padding*2 (как в ensureSolidBallTexture). */
const BALL_TEXTURE_SIZE = LEVEL_BALL_RADIUS * 2 + 8;

/** Состояние узла змейки для отрисовки. */
interface NodeState {
  unlocked: boolean;
  completed: boolean;
}

export class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('LevelSelectScene');
  }

  create(): void {
    // Мир центрируется в окне браузера. В портрете камера приближается, чтобы
    // шары уровней и кнопка «Назад» были крупными и удобными для пальца.
    fitUiCamera(this);
    const portrait = isPortrait(this);

    const progress = loadProgress();
    const states = this.buildStates(progress.unlocked, progress.completed, progress.tutorialDone);
    const positions = portrait
      ? snakeGridPositions(
          LEVEL_NODES.length,
          GAME_WIDTH / 2,
          PORTRAIT_SNAKE_TOP_Y,
          PORTRAIT_SNAKE_BOTTOM_Y,
          PORTRAIT_SNAKE_COLUMN_OFFSET,
        )
      : snakePositions(LEVEL_NODES.length);

    this.add
      .text(GAME_WIDTH / 2, portrait ? PORTRAIT_TITLE_Y : TITLE_Y, TITLE_TEXT, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5);

    this.drawLinks(states, positions);
    for (let i = 0; i < LEVEL_NODES.length; i++) {
      this.createNode(LEVEL_NODES[i], i, positions[i], states[i]);
    }
    this.highlightCurrent(states, positions);

    new MenuButton(this, GAME_WIDTH / 2, portrait ? PORTRAIT_BACK_BUTTON_Y : BACK_BUTTON_Y, {
      label: 'Назад',
      width: BACK_BUTTON_WIDTH,
      height: 56,
      withPhysics: false,
      onClick: () => this.scene.start('MenuScene'),
    });

    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('MenuScene'));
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
    const radius = LEVEL_BALL_RADIUS;
    if (!state.unlocked) {
      ensureSolidBallTexture(this, LOCKED_TEXTURE_KEY, LEVEL_BALL_LOCKED_COLOR, radius);
      this.add.image(pos.x, pos.y, LOCKED_TEXTURE_KEY).setAlpha(LEVEL_BALL_LOCKED_ALPHA).setDepth(1);
      return;
    }

    const color = this.nodeColor(index);
    const key = ensureSolidBallTexture(this, `level-ball-${color}`, color, radius);
    const ball = this.add.image(pos.x, pos.y, key).setDepth(1);

    // Номер уровня / метка обучения поверх шара.
    this.add
      .text(pos.x, pos.y, this.nodeLabel(node), {
        fontFamily: 'system-ui, sans-serif',
        fontSize: `${LEVEL_BALL_NUMBER_SIZE}px`,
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
    ball.setInteractive(
      new Phaser.Geom.Circle(BALL_TEXTURE_SIZE / 2, BALL_TEXTURE_SIZE / 2, LEVEL_BALL_RADIUS),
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

  /** Пульсирующее кольцо вокруг последнего открытого узла («текущий уровень»). */
  private highlightCurrent(states: NodeState[], positions: SnakePoint[]): void {
    let current = -1;
    for (let i = 0; i < states.length; i++) {
      if (states[i].unlocked) current = i;
    }
    if (current < 0) return;
    const ring = this.add
      .circle(positions[current].x, positions[current].y, LEVEL_BALL_RADIUS + 6, 0x000000, 0)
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
