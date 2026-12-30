/**
 * Главное меню: заголовок и 4 кнопки (Играть, Уровни, Скины, Настройки).
 * «Играть» запускает текущий геймплей (Match3Scene). Скин мяча читается из
 * storage и кладётся в registry (его использует игра и оверлей скинов).
 */

import Phaser from 'phaser';
import { MenuButton } from './ui/MenuButton';
import { initBallSkinRegistry } from './ballSkins';
import { loadProgress } from './storage';
import { GAME_WIDTH, GAME_HEIGHT } from './constants';
import { createSnow } from './snow';
import { fitUiCamera } from './viewport';
import { track } from './analytics';
import { onRemoteAction, type RemoteAction } from './sber';

const TITLE_TEXT = 'Новогодние шары';
const TITLE_Y = 85;
const BUTTON_WIDTH = 260;
const BUTTON_HEIGHT = 56;
const BUTTON_X = GAME_WIDTH / 2;
const BUTTON_STEP = 78; // расстояние между центрами кнопок, px
// Блок из 4 кнопок центрирован по вертикали экрана.
const BUTTON_COUNT = 4;
const BUTTON_BLOCK_HEIGHT = BUTTON_STEP * (BUTTON_COUNT - 1) + BUTTON_HEIGHT;
const FIRST_BUTTON_Y =
  GAME_HEIGHT / 2 - BUTTON_BLOCK_HEIGHT / 2 + BUTTON_HEIGHT / 2;

export class MenuScene extends Phaser.Scene {
  private readonly buttons: MenuButton[] = [];
  private focusIndex = 0;

  constructor() {
    super('MenuScene');
  }

  create(): void {
    // Мир центрируется в окне браузера. В портрете камера приближается, чтобы
    // кнопки меню были крупными и удобными для пальца.
    fitUiCamera(this);

    // Падающий снег на фоне (включается/выключается настройкой «Снег»).
    createSnow(this);

    // Скин из storage кладётся в registry (см. initBallSkinRegistry).
    initBallSkinRegistry(this.registry);

    this.createTitle();
    this.createButtons();
    this.setupFocus();
    track('menu_opened');
  }

  private createTitle(): void {
    this.add
      .text(GAME_WIDTH / 2, TITLE_Y, TITLE_TEXT, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5);
  }

  private createButtons(): void {
    this.buttons.length = 0;
    this.addButton(FIRST_BUTTON_Y, 'Играть', () => {
      // Пока обучение не пройдено — ведём в обучение, иначе — на текущий уровень.
      const progress = loadProgress();
      const tutorialDone = progress.tutorialDone;
      this.registry.set('tutorialStage', tutorialDone ? undefined : 0);
      this.registry.set('level', tutorialDone ? progress.last : undefined);
      this.scene.start('Match3Scene');
    });
    this.addButton(FIRST_BUTTON_Y + BUTTON_STEP, 'Уровни', () => {
      this.scene.start('LevelSelectScene');
    });
    // Оверлеи скинов и настроек запускаются поверх меню (scene.launch).
    this.addButton(FIRST_BUTTON_Y + BUTTON_STEP * 2, 'Скины', () => {
      this.scene.launch('SkinOverlayScene');
    });
    this.addButton(FIRST_BUTTON_Y + BUTTON_STEP * 3, 'Настройки', () => {
      this.scene.launch('SettingsOverlayScene');
    });
  }

  /** Добавляет кнопку меню; действия могут не быть (кнопки-заглушки). */
  private addButton(y: number, label: string, onClick?: () => void): void {
    const button = new MenuButton(this, BUTTON_X, y, {
      label,
      width: BUTTON_WIDTH,
      height: BUTTON_HEIGHT,
      withPhysics: false,
      onClick,
    });
    this.buttons.push(button);
  }

  /** Ставит фокус на первую кнопку и подписывается на действия пульта. */
  private setupFocus(): void {
    this.applyFocus(0);
    onRemoteAction(this, (action) => this.onRemote(action));
  }

  /** Навигация пультом по кнопкам меню: вверх/вниз — фокус, OK — активация. */
  private onRemote(action: RemoteAction): void {
    // Пока поверх меню открыт оверлей (скины/настройки) — меню клавиши не обрабатывает.
    if (this.scene.isActive('SkinOverlayScene') || this.scene.isActive('SettingsOverlayScene')) {
      return;
    }
    if (this.buttons.length === 0) return;
    switch (action) {
      case 'up':
        this.applyFocus(this.focusIndex - 1);
        break;
      case 'down':
        this.applyFocus(this.focusIndex + 1);
        break;
      case 'ok':
        this.buttons[this.focusIndex].activate();
        break;
      default:
        break; // в меню влево/вправо и Back не используются
    }
  }

  /** Ставит фокус на кнопку index (по кругу) и снимает его с остальных. */
  private applyFocus(index: number): void {
    const count = this.buttons.length;
    if (count === 0) return;
    const next = (index + count) % count;
    this.buttons.forEach((button, i) => button.setFocused(i === next));
    this.focusIndex = next;
  }
}
