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
import { fitUiCamera } from './viewport';
import { t } from './i18n';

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
  constructor() {
    super('MenuScene');
  }

  create(): void {
    // Мир центрируется в окне браузера. В портрете камера приближается, чтобы
    // кнопки меню были крупными и удобными для пальца.
    fitUiCamera(this);

    // Скин из storage кладётся в registry (см. initBallSkinRegistry).
    initBallSkinRegistry(this.registry);

    this.createTitle();
    this.createButtons();
  }

  private createTitle(): void {
    this.add
      .text(GAME_WIDTH / 2, TITLE_Y, t('menu.title'), {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5);
  }

  private createButtons(): void {
    this.addButton(FIRST_BUTTON_Y, t('menu.play'), () => {
      // Пока обучение не пройдено — ведём в обучение, иначе — на текущий уровень.
      const progress = loadProgress();
      const tutorialDone = progress.tutorialDone;
      this.registry.set('tutorialStage', tutorialDone ? undefined : 0);
      this.registry.set('level', tutorialDone ? progress.last : undefined);
      this.scene.start('Match3Scene');
    });
    this.addButton(FIRST_BUTTON_Y + BUTTON_STEP, t('menu.levels'), () => {
      this.scene.start('LevelSelectScene');
    });
    // Оверлеи скинов и настроек запускаются поверх меню (scene.launch).
    this.addButton(FIRST_BUTTON_Y + BUTTON_STEP * 2, t('menu.skins'), () => {
      this.scene.launch('SkinOverlayScene');
    });
    this.addButton(FIRST_BUTTON_Y + BUTTON_STEP * 3, t('menu.settings'), () => {
      this.scene.launch('SettingsOverlayScene');
    });
  }

  /** Добавляет кнопку меню; действия могут не быть (кнопки-заглушки). */
  private addButton(y: number, label: string, onClick?: () => void): void {
    new MenuButton(this, BUTTON_X, y, {
      label,
      width: BUTTON_WIDTH,
      height: BUTTON_HEIGHT,
      withPhysics: false,
      onClick,
    });
  }
}
