/**
 * Оверлей-заглушка настроек — запускается через scene.launch() поверх MenuScene.
 * Заголовок + неактивные строки-плейсхолдеры («скоро») с заделом под громкость
 * звука (тип Settings уже зафиксирован в storage.ts). Функциональных настроек нет.
 * Внизу панели — версия игры и дата сборки.
 * Закрытие: клик по подложке, ✕ или Esc → scene.stop().
 */

import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from './constants';
import { GAME_VERSION, BUILD_DATE, formatBuildDate } from './version';
import { fitUiCamera, visibleWorldBounds } from './viewport';

const BACKDROP_COLOR = 0x020617;
const BACKDROP_ALPHA = 0.65;

const PANEL_WIDTH = 520;
const PANEL_HEIGHT = 280;
const PANEL_BG_COLOR = 0x1e293b; // slate-800, как у MenuButton
const PANEL_STROKE_COLOR = 0x38bdf8; // sky-400
// Отступ панели от краёв экрана: в портрете панель сужается, чтобы влезла целиком.
const PANEL_SIDE_MARGIN = 24;

const TITLE_TEXT = 'Настройки';
const TITLE_OFFSET_Y = -80;

const ROW_OFFSET_Y = 0;
const ROW_LABEL_COLOR = '#e2e8f0';
const SOON_COLOR = '#94a3b8';
const SOON_TEXT = 'скоро';

// Раскладка строки: подпись слева, «скоро» справа, ползунок — между ними.
const ROW_PADDING_X = 28; // отступ содержимого от края панели
const LABEL_GAP = 24; // зазор между подписью и ползунком
const SOON_GAP = 20; // зазор между ползунком и надписью «скоро»

// Плейсхолдер-слайдер: линия + ручка, полупрозрачные (неинтерактивные).
const SLIDER_KNOB_RADIUS = 8;
const SLIDER_KNOB_POSITION = 0.6; // положение ручки вдоль линии (0..1)
const SLIDER_COLOR = 0x475569;
const SLIDER_KNOB_COLOR = 0x94a3b8;
const SLIDER_ALPHA = 0.5;

const CLOSE_TEXT = '✕';
const CLOSE_OFFSET_X = 24;
const CLOSE_OFFSET_Y = 24;

// Подпись внизу панели: «Версия 0.1.0 · сборка 25.11.2026».
const VERSION_OFFSET_Y = PANEL_HEIGHT / 2 - 24;
const VERSION_FONT_SIZE = '13px';
const VERSION_COLOR = '#64748b'; // slate-500 — не отвлекает от настроек
const VERSION_SEPARATOR = ' · ';

export class SettingsOverlayScene extends Phaser.Scene {
  constructor() {
    super('SettingsOverlayScene');
  }

  create(): void {
    // Портрет: камера приближена — панель сужаем, чтобы влезла по ширине экрана.
    fitUiCamera(this);
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const view = visibleWorldBounds(this);
    const panelWidth = Math.min(PANEL_WIDTH, view.width - PANEL_SIDE_MARGIN * 2);

    this.add
      .rectangle(cx, cy, view.width, view.height, BACKDROP_COLOR, BACKDROP_ALPHA)
      .setInteractive()
      .on('pointerup', () => this.closeOverlay());

    this.add
      .rectangle(cx, cy, panelWidth, PANEL_HEIGHT, PANEL_BG_COLOR)
      .setStrokeStyle(2, PANEL_STROKE_COLOR)
      .setInteractive();

    this.add
      .text(cx, cy + TITLE_OFFSET_Y, TITLE_TEXT, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5);

    this.createSoundRow(cx, cy + ROW_OFFSET_Y, panelWidth);
    this.createCloseButton(cx, cy, panelWidth);
    this.createVersionLabel(cx, cy);

    this.input.keyboard?.on('keydown-ESC', () => this.closeOverlay());
  }

  /** Строка «Громкость звука» с неактивным слайдером-заглушкой и пометкой «скоро». */
  private createSoundRow(cx: number, cy: number, panelWidth: number): void {
    const innerLeft = cx - panelWidth / 2 + ROW_PADDING_X;
    const innerRight = cx + panelWidth / 2 - ROW_PADDING_X;

    const label = this.add
      .text(innerLeft, cy, 'Громкость звука', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '18px',
        color: ROW_LABEL_COLOR,
      })
      .setOrigin(0, 0.5);

    const soon = this.add
      .text(innerRight, cy, SOON_TEXT, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '14px',
        color: SOON_COLOR,
      })
      .setOrigin(1, 0.5);

    // Ползунок занимает свободное место между подписью и пометкой «скоро»,
    // поэтому не выходит за панель и не наезжает на текст.
    const sliderLeft = label.x + label.width + LABEL_GAP;
    const sliderRight = soon.x - soon.width - SOON_GAP;
    const sliderWidth = Math.max(sliderRight - sliderLeft, 0);

    this.add
      .rectangle(sliderLeft, cy, sliderWidth, 4, SLIDER_COLOR, SLIDER_ALPHA)
      .setOrigin(0, 0.5);
    this.add.circle(
      sliderLeft + sliderWidth * SLIDER_KNOB_POSITION,
      cy,
      SLIDER_KNOB_RADIUS,
      SLIDER_KNOB_COLOR,
      SLIDER_ALPHA,
    );
  }

  /** Версия и дата сборки внизу панели — чтобы по скриншоту было видно, какой билд у игрока. */
  private createVersionLabel(cx: number, cy: number): void {
    const label = `Версия ${GAME_VERSION}${VERSION_SEPARATOR}сборка ${formatBuildDate(BUILD_DATE)}`;
    this.add
      .text(cx, cy + VERSION_OFFSET_Y, label, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: VERSION_FONT_SIZE,
        color: VERSION_COLOR,
      })
      .setOrigin(0.5, 0.5);
  }

  private createCloseButton(cx: number, cy: number, panelWidth: number): void {
    this.add
      .text(cx + panelWidth / 2 - CLOSE_OFFSET_X, cy - PANEL_HEIGHT / 2 + CLOSE_OFFSET_Y, CLOSE_TEXT, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '24px',
        color: '#94a3b8',
      })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerup', () => this.closeOverlay());
  }

  private closeOverlay(): void {
    this.scene.stop();
  }
}
