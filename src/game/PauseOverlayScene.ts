/**
 * Оверлей паузы — запускается поверх Match3Scene, которая при этом встаёт
 * на паузу (её update и физика останавливаются). Две кнопки: «Продолжить»
 * (снять паузу и вернуться в игру) и «Главное меню» (выйти из игры).
 * Закрытие: «Продолжить», Esc или P → resumeGame().
 */

import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from './constants';
import { MenuButton } from './ui/MenuButton';
import { fitUiCamera, visibleWorldBounds } from './viewport';
import { track } from './analytics';

const BACKDROP_COLOR = 0x020617;
const BACKDROP_ALPHA = 0.65;

const PANEL_WIDTH = 360;
const PANEL_HEIGHT = 240;
const PANEL_BG_COLOR = 0x1e293b; // slate-800, как у MenuButton
const PANEL_STROKE_COLOR = 0x38bdf8; // sky-400

const TITLE_TEXT = 'Пауза';
const TITLE_OFFSET_Y = -70;

const BUTTON_WIDTH = 260;
const BUTTON_HEIGHT = 56;
const CONTINUE_OFFSET_Y = 4;
const MENU_OFFSET_Y = 80;

/** Ключ сцены геймплея, которую ставим на паузу и возобновляем. */
const GAMEPLAY_SCENE = 'Match3Scene';

export class PauseOverlayScene extends Phaser.Scene {
  constructor() {
    super('PauseOverlayScene');
  }

  create(): void {
    // Портрет: камера приближена, панель и кнопки остаются центрированными.
    fitUiCamera(this);
    track('pause_opened', { ...this.runParams() });
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const view = visibleWorldBounds(this);

    // Подложка на всё окно (без закрытия по клику — пауза требует выбора).
    this.add.rectangle(cx, cy, view.width, view.height, BACKDROP_COLOR, BACKDROP_ALPHA);

    this.add
      .rectangle(cx, cy, PANEL_WIDTH, PANEL_HEIGHT, PANEL_BG_COLOR)
      .setStrokeStyle(2, PANEL_STROKE_COLOR);

    this.add
      .text(cx, cy + TITLE_OFFSET_Y, TITLE_TEXT, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5);

    const continueButton = new MenuButton(this, cx, cy + CONTINUE_OFFSET_Y, {
      label: 'Продолжить',
      width: BUTTON_WIDTH,
      height: BUTTON_HEIGHT,
      withPhysics: false,
      onClick: () => this.resumeGame(),
    });
    continueButton.container.setDepth(1);

    const menuButton = new MenuButton(this, cx, cy + MENU_OFFSET_Y, {
      label: 'Главное меню',
      width: BUTTON_WIDTH,
      height: BUTTON_HEIGHT,
      withPhysics: false,
      onClick: () => this.goToMenu(),
    });
    menuButton.container.setDepth(1);

    this.input.keyboard?.on('keydown-ESC', () => this.resumeGame());
    this.input.keyboard?.on('keydown-P', () => this.resumeGame());
  }

  /** Снять паузу с геймплея и закрыть оверлей. */
  private resumeGame(): void {
    track('pause_resumed', { ...this.runParams() });
    this.scene.resume(GAMEPLAY_SCENE);
    this.scene.stop();
  }

  /** Выйти из игры: остановить геймплей и открыть главное меню. */
  private goToMenu(): void {
    // scene.stop геймплея завершит попытку (Match3Scene отправит game_over).
    this.scene.stop(GAMEPLAY_SCENE);
    track('quit_to_menu', { source: 'pause', ...this.runParams() });
    this.scene.start('MenuScene');
  }

  /** Параметры текущей попытки из registry: уровень и признак обучения. */
  private runParams(): { level: number; is_tutorial: boolean } {
    const level = (this.registry.get('level') as number | undefined) ?? -1;
    const isTutorial = typeof this.registry.get('tutorialStage') === 'number';
    return { level, is_tutorial: isTutorial };
  }
}
