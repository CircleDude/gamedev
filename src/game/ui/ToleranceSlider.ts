import Phaser from 'phaser';

/**
 * Компактный слайдер для тестов: регулирует числовой параметр (например, допуск
 * близости мячей match-3) и рядом показывает текущее значение.
 *
 * Реализован только средствами Phaser (Rectangle/Graphics/Text + события ввода
 * сцены), без новых зависимостей. Стиль панели — как у MenuButton
 * (slate-фон, sky-контур).
 *
 * Жизненный цикл: слайдер НЕ следит за сценой сам — сцена обязана вызвать
 * destroy() при shutdown, иначе обработчики ввода сцены «протекут» при рестарте.
 */

const PANEL_BG_COLOR = 0x0f172a; // slate-900
const PANEL_STROKE_COLOR = 0x38bdf8; // sky-400 (как у MenuButton)
const PANEL_STROKE_WIDTH = 2;
const TRACK_COLOR = 0x334155; // slate-700
const TRACK_FILL_COLOR = 0x38bdf8; // sky-400
const KNOB_COLOR = 0xe2e8f0; // slate-200
const LABEL_COLOR = '#e2e8f0';
const HINT_COLOR = '#94a3b8'; // slate-400

const PANEL_PADDING = 14; // внутренний отступ панели, px
const LABEL_Y = 18; // строка подписи (локальная координата), px
const TRACK_Y = 46; // дорожка слайдера (локальная координата), px
const TRACK_HEIGHT = 6; // толщина дорожки, px
const KNOB_RADIUS = 9; // радиус ползунка, px
const GRAB_HEIGHT = 30; // высота зоны захвата дорожки, px

/** Слой отрисовки панели: выше линий/мячей/стен сцены. */
const SLIDER_DEPTH = 100;

export interface ToleranceSliderOptions {
  /** Ширина панели, px. */
  width: number;
  /** Высота панели, px. */
  height: number;
  min: number;
  max: number;
  /** Начальное значение (зажимается в [min, max]). */
  value: number;
  /** Вызывается при изменении значения перетаскиванием. */
  onChange: (value: number) => void;
}

export class ToleranceSlider {
  private readonly scene: Phaser.Scene;
  /** Ссылка на плагин ввода сцены: нужна для снятия слушателей в destroy(). */
  private readonly input: Phaser.Input.InputPlugin;
  private readonly onChange: (value: number) => void;
  private readonly min: number;
  private readonly max: number;

  private readonly container: Phaser.GameObjects.Container;
  private readonly track: Phaser.GameObjects.Graphics;
  private readonly knob: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;

  /** Локальные (внутри контейнера) x краёв дорожки. */
  private readonly trackLeft: number;
  private readonly trackRight: number;
  /** Мировые x краёв дорожки и y дорожки — для проверки попадания курсора. */
  private readonly worldLeft: number;
  private readonly worldRight: number;
  private readonly worldTrackY: number;
  /** Мировые границы всей панели — для блокировки кликов сцены поверх слайдера. */
  private readonly panelLeft: number;
  private readonly panelTop: number;
  private readonly panelRight: number;
  private readonly panelBottom: number;

  private value: number;
  private dragging = false;

  private readonly onPointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (!this.container.visible) return;
    if (!pointer.leftButtonDown()) return;
    if (!this.hitTest(pointer.worldX, pointer.worldY)) return;
    this.dragging = true;
    this.applyPointer(pointer.worldX);
  };

  private readonly onPointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (!this.dragging) return;
    this.applyPointer(pointer.worldX);
  };

  private readonly onPointerUp = (): void => {
    this.dragging = false;
  };

  constructor(scene: Phaser.Scene, x: number, y: number, options: ToleranceSliderOptions) {
    this.scene = scene;
    this.input = scene.input;
    this.onChange = options.onChange;
    this.min = options.min;
    this.max = options.max;
    this.value = Phaser.Math.Clamp(options.value, options.min, options.max);

    this.trackLeft = PANEL_PADDING;
    this.trackRight = options.width - PANEL_PADDING;
    this.worldLeft = x + this.trackLeft;
    this.worldRight = x + this.trackRight;
    this.worldTrackY = y + TRACK_Y;
    this.panelLeft = x;
    this.panelTop = y;
    this.panelRight = x + options.width;
    this.panelBottom = y + options.height;

    const bg = scene.add
      .rectangle(
        options.width / 2,
        options.height / 2,
        options.width,
        options.height,
        PANEL_BG_COLOR,
        0.9,
      )
      .setStrokeStyle(PANEL_STROKE_WIDTH, PANEL_STROKE_COLOR);

    this.label = scene.add.text(PANEL_PADDING, LABEL_Y, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '14px',
      color: LABEL_COLOR,
    });
    this.label.setOrigin(0, 0.5);

    const hint = scene.add.text(options.width - PANEL_PADDING, LABEL_Y, 'T — скрыть', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '11px',
      color: HINT_COLOR,
    });
    hint.setOrigin(1, 0.5);

    this.track = scene.add.graphics();
    this.knob = scene.add.graphics();

    this.container = scene.add.container(x, y, [bg, this.label, hint, this.track, this.knob]);
    this.container.setDepth(SLIDER_DEPTH);

    this.render();
    this.updateLabel();

    scene.input.on('pointerdown', this.onPointerDown);
    scene.input.on('pointermove', this.onPointerMove);
    scene.input.on('pointerup', this.onPointerUp);
    scene.input.on('pointerupoutside', this.onPointerUp);
  }

  /** Показать/скрыть панель целиком. */
  setVisible(visible: boolean): void {
    this.container.setVisible(visible);
    if (!visible) this.dragging = false;
  }

  isVisible(): boolean {
    return this.container.visible;
  }

  /** Внутри ли точка панели слайдера (для блокировки кликов сцены поверх панели). */
  containsPoint(worldX: number, worldY: number): boolean {
    return (
      worldX >= this.panelLeft &&
      worldX <= this.panelRight &&
      worldY >= this.panelTop &&
      worldY <= this.panelBottom
    );
  }

  /** Снять обработчики ввода и удалить объекты (вызывать при shutdown сцены). */
  destroy(): void {
    this.dragging = false;
    this.input.off('pointerdown', this.onPointerDown);
    this.input.off('pointermove', this.onPointerMove);
    this.input.off('pointerup', this.onPointerUp);
    this.input.off('pointerupoutside', this.onPointerUp);
    this.container.destroy();
  }

  private hitTest(worldX: number, worldY: number): boolean {
    return (
      worldX >= this.worldLeft &&
      worldX <= this.worldRight &&
      Math.abs(worldY - this.worldTrackY) <= GRAB_HEIGHT / 2
    );
  }

  /** Переводит мировую x курсора в значение и обновляет ползунок. */
  private applyPointer(worldX: number): void {
    const ratio = Phaser.Math.Clamp(
      (worldX - this.worldLeft) / (this.worldRight - this.worldLeft),
      0,
      1,
    );
    // Округляем до целых px: подпись всегда совпадает со значением допуска.
    this.setValue(Math.round(this.min + ratio * (this.max - this.min)));
  }

  private setValue(value: number): void {
    if (value === this.value) return;
    this.value = value;
    this.render();
    this.updateLabel();
    this.onChange(value);
  }

  /** Локальная x ползунка по текущему значению. */
  private knobX(): number {
    const ratio = (this.value - this.min) / (this.max - this.min);
    return this.trackLeft + ratio * (this.trackRight - this.trackLeft);
  }

  private render(): void {
    const kx = this.knobX();

    this.track.clear();
    // Базовая дорожка и заполненная часть до ползунка.
    this.track.lineStyle(TRACK_HEIGHT, TRACK_COLOR, 1);
    this.track.lineBetween(this.trackLeft, TRACK_Y, this.trackRight, TRACK_Y);
    this.track.lineStyle(TRACK_HEIGHT, TRACK_FILL_COLOR, 1);
    this.track.lineBetween(this.trackLeft, TRACK_Y, kx, TRACK_Y);

    this.knob.clear();
    this.knob.fillStyle(KNOB_COLOR, 1);
    this.knob.fillCircle(kx, TRACK_Y, KNOB_RADIUS);
    this.knob.lineStyle(PANEL_STROKE_WIDTH, PANEL_STROKE_COLOR, 1);
    this.knob.strokeCircle(kx, TRACK_Y, KNOB_RADIUS);
  }

  private updateLabel(): void {
    this.label.setText(`Допуск близости: ${this.value} px`);
  }
}
