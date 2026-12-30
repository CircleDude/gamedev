/**
 * Оверлей настроек — запускается через scene.launch() поверх MenuScene.
 * Заголовок и одна функциональная настройка: чекбокс «Снег» (включён по умолчанию).
 * Переключение применяется мгновенно (флаг кладётся в общий registry) и
 * сохраняется в storage. Внизу панели — версия игры и дата сборки.
 * Закрытие: клик по подложке, ✕ или Esc → scene.stop().
 */

import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from './constants';
import { loadSettings, saveSettings } from './storage';
import { SNOW_ENABLED_KEY } from './snow';
import { GAME_VERSION, BUILD_DATE, formatBuildDate } from './version';
import { fitUiCamera, visibleWorldBounds } from './viewport';
import { track } from './analytics';
import { onRemoteAction, type RemoteAction } from './sber';

const BACKDROP_COLOR = 0x020617;
const BACKDROP_ALPHA = 0.65;

const PANEL_WIDTH = 520;
const PANEL_HEIGHT = 220;
const PANEL_BG_COLOR = 0x1e293b; // slate-800, как у MenuButton
const PANEL_STROKE_COLOR = 0x38bdf8; // sky-400
// Отступ панели от краёв экрана: в портрете панель сужается, чтобы влезла целиком.
const PANEL_SIDE_MARGIN = 24;

const TITLE_TEXT = 'Настройки';
const TITLE_OFFSET_Y = -70;

const ROW_OFFSET_Y = 0;
const ROW_LABEL_COLOR = '#e2e8f0';
const ROW_PADDING_X = 28; // отступ содержимого от края панели

// Чекбокс «Снег»: подпись слева, квадрат с галочкой справа.
const SNOW_LABEL = 'Снег';
const CHECKBOX_SIZE = 28;
const CHECKBOX_FILL_COLOR = 0x0f172a; // slate-900 — как фон игры
const CHECKBOX_STROKE_COLOR = 0x38bdf8; // sky-400
const CHECKBOX_CHECK_COLOR = 0x38bdf8; // цвет галочки
const CHECKBOX_CHECK_THICKNESS = 4;

const CLOSE_TEXT = '✕';
const CLOSE_OFFSET_X = 24;
const CLOSE_OFFSET_Y = 24;

// Подпись внизу панели: «Версия 0.1.0 · сборка 25.11.2026».
const VERSION_OFFSET_Y = PANEL_HEIGHT / 2 - 24;
const VERSION_FONT_SIZE = '13px';
const VERSION_COLOR = '#64748b'; // slate-500 — не отвлекает от настроек
const VERSION_SEPARATOR = ' · ';

export class SettingsOverlayScene extends Phaser.Scene {
  /** Переключатель «Снег» — общий для клика и OK пульта. */
  private toggleSnow?: () => void;

  constructor() {
    super('SettingsOverlayScene');
  }

  create(): void {
    // Портрет: камера приближена — панель сужаем, чтобы влезла по ширине экрана.
    fitUiCamera(this);
    track('settings_opened');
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

    this.createSnowRow(cx, cy + ROW_OFFSET_Y, panelWidth);
    this.createCloseButton(cx, cy, panelWidth);
    this.createVersionLabel(cx, cy);

    this.input.keyboard?.on('keydown-ESC', () => this.closeOverlay());
    onRemoteAction(this, (action) => this.onRemote(action));
  }

  /** Пульт: OK переключает «Снег», Back закрывает оверлей. */
  private onRemote(action: RemoteAction): void {
    switch (action) {
      case 'ok':
        this.toggleSnow?.();
        break;
      case 'back':
        this.closeOverlay();
        break;
      default:
        break;
    }
  }

  /** Строка «Снег»: подпись слева и чекбокс справа. */
  private createSnowRow(cx: number, cy: number, panelWidth: number): void {
    const innerLeft = cx - panelWidth / 2 + ROW_PADDING_X;
    const innerRight = cx + panelWidth / 2 - ROW_PADDING_X;

    this.add
      .text(innerLeft, cy, SNOW_LABEL, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '18px',
        color: ROW_LABEL_COLOR,
      })
      .setOrigin(0, 0.5);

    // Текущее значение: из registry (его уже выставил фоновый экран), иначе из storage.
    let enabled = this.registry.has(SNOW_ENABLED_KEY)
      ? this.registry.get(SNOW_ENABLED_KEY) !== false
      : loadSettings().snow;

    const boxCx = innerRight - CHECKBOX_SIZE / 2;
    const box = this.add
      .rectangle(boxCx, cy, CHECKBOX_SIZE, CHECKBOX_SIZE, CHECKBOX_FILL_COLOR)
      .setStrokeStyle(2, CHECKBOX_STROKE_COLOR)
      .setInteractive({ useHandCursor: true });

    const check = this.add.graphics();
    const drawCheck = (): void => {
      check.clear();
      if (!enabled) return;
      check.lineStyle(CHECKBOX_CHECK_THICKNESS, CHECKBOX_CHECK_COLOR, 1);
      check.beginPath();
      check.moveTo(boxCx - CHECKBOX_SIZE * 0.28, cy);
      check.lineTo(boxCx - CHECKBOX_SIZE * 0.05, cy + CHECKBOX_SIZE * 0.22);
      check.lineTo(boxCx + CHECKBOX_SIZE * 0.3, cy - CHECKBOX_SIZE * 0.26);
      check.strokePath();
    };
    drawCheck();

    // Переключение вынесено в поле: работает и по клику, и по OK пульта.
    this.toggleSnow = (): void => {
      enabled = !enabled;
      // Мгновенно применяем ко всем экранам (через общий registry) и сохраняем.
      this.registry.set(SNOW_ENABLED_KEY, enabled);
      saveSettings({ version: 1, snow: enabled });
      track('setting_changed', { setting: 'snow', value: enabled });
      drawCheck();
    };
    box.on('pointerup', () => this.toggleSnow?.());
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
