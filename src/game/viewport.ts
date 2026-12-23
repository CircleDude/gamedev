/**
 * Адаптация фиксированного игрового мира 960×640 под окно браузера.
 *
 * Холст занимает всё окно (Scale.RESIZE), а игровой мир остаётся 960×640 —
 * координаты сцен заданы под этот размер. Камера сцены масштабирует мир так,
 * чтобы он целиком помещался в окно (как FIT), и центрирует его. Область вокруг
 * мира — это фон холста; по ней тоже можно двигать мяч, поэтому зона управления
 * получается «всё окно браузера».
 */

import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, UI_PORTRAIT_VIEW_WIDTH } from './constants';

/**
 * Предел плотности пикселей холста. Выше 2× не рендерим: на слабых телефонах
 * (DPR 3) квадратичный рост числа пикселей бьёт по FPS, а выигрыш в резкости
 * уже почти незаметен.
 */
const MAX_PIXEL_RATIO = 2;

/** Видимая область мира в мировых координатах. */
export interface VisibleBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Масштаб мира под текущий размер холста (как FIT): может быть < 1 на маленьком окне. */
export function worldZoom(scene: Phaser.Scene): number {
  return Math.min(scene.scale.width / GAME_WIDTH, scene.scale.height / GAME_HEIGHT);
}

/**
 * Масштабирует и центрирует камеру сцены так, чтобы мир 960×640 был виден целиком.
 * Вызывается в create() сцены; при изменении размера окна пересчитывается.
 *
 * @param portraitViewWidth — желаемая видимая ширина мира (px) в портретной
 *   ориентации. Если задана и окно выше, чем шире, камера приближается так, чтобы
 *   видимая ширина мира стала равна этому значению (мир обрезается по бокам, но
 *   остаётся центрированным). Нужно, чтобы стакан геймплея занимал почти всю
 *   ширину экрана телефона. В ландшафте и без параметра — обычный FIT.
 */
export function fitWorldCamera(scene: Phaser.Scene, portraitViewWidth?: number): void {
  const apply = (): void => {
    const cam = scene.cameras.main;
    let zoom = worldZoom(scene);
    // Портрет: приближаем по ширине, но не мельче, чем даёт обычный FIT.
    if (portraitViewWidth && cam.height > cam.width) {
      zoom = Math.max(zoom, cam.width / portraitViewWidth);
    }
    cam.setZoom(zoom);
    // Центр мира (GAME_WIDTH/2, GAME_HEIGHT/2) ставим в центр холста.
    cam.setScroll(GAME_WIDTH / 2 - cam.width / 2, GAME_HEIGHT / 2 - cam.height / 2);
  };
  apply();
  scene.scale.on(Phaser.Scale.Events.RESIZE, apply);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, apply);
  });
}

/**
 * Портретная ориентация окна (выше, чем шире). Считается по размеру холста в
 * физических пикселях; соотношение сторон при Hi-DPI не меняется.
 */
export function isPortrait(scene: Phaser.Scene): boolean {
  return scene.scale.height > scene.scale.width;
}

/**
 * Подгоняет камеру UI-сцены (меню, выбор уровней, оверлеи) под окно: в портрете
 * приближает по ширине до UI_PORTRAIT_VIEW_WIDTH, чтобы кнопки и панели были
 * крупными и удобными для пальца, в ландшафте — обычный FIT. При смене
 * ориентации перезапускает сцену, чтобы раскладка пересобралась под новое
 * соотношение сторон.
 */
export function fitUiCamera(scene: Phaser.Scene): void {
  fitWorldCamera(scene, UI_PORTRAIT_VIEW_WIDTH);
  const portraitAtCreate = isPortrait(scene);
  let restartScheduled = false;
  const onResize = (): void => {
    if (restartScheduled) return;
    if (isPortrait(scene) !== portraitAtCreate) {
      restartScheduled = true;
      scene.scene.restart();
    }
  };
  scene.scale.on(Phaser.Scale.Events.RESIZE, onResize);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, onResize);
  });
}

/**
 * Видимая область мира (мир + поля фона) в мировых координатах.
 *
 * Считается из scroll/zoom камеры, а не из `camera.worldView`: worldView
 * заполняется только на рендере, поэтому на первом кадре он ещё пуст — и логика,
 * завязанная на него (например, возврат улетевших мячей), срабатывала бы неверно.
 */
export function visibleWorldBounds(scene: Phaser.Scene): VisibleBounds {
  const cam = scene.cameras.main;
  const zoom = cam.zoomX;
  const width = cam.width / zoom;
  const height = cam.height / zoom;
  const x = cam.scrollX + (cam.width - width) / 2;
  const y = cam.scrollY + (cam.height - height) / 2;
  return { x, y, width, height };
}

/**
 * Рендерит холст в физическом разрешении экрана: размер буфера канваса =
 * размер окна × `devicePixelRatio`, а CSS-размер остаётся размером окна.
 *
 * Без этого холст рисуется в CSS-пикселях, и браузер растягивает картинку под
 * физические пиксели экрана — на телефоне (DPR 2–3) текст и графика выглядят
 * размытыми, «низкого разрешения». Работает в паре с `Phaser.Scale.NONE`:
 * размером канваса управляем сами (см. config.ts).
 *
 * Вызывается один раз после старта игры; при изменении окна пересчитывается.
 */
export function setupHiDpiCanvas(game: Phaser.Game, parent: HTMLElement): void {
  const apply = (): void => {
    if (!game.canvas) {
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const cssWidth = parent.clientWidth;
    const cssHeight = parent.clientHeight;
    if (cssWidth === 0 || cssHeight === 0) {
      return;
    }
    // ВАЖНО: сначала задаём CSS-размер холста, и только потом меняем размер
    // буфера. game.scale.resize() вызывает refresh() → updateBounds(), который
    // считает displayScale как baseSize / canvasBounds из ТЕКУЩЕГО CSS-размера.
    // Если поменять порядок, displayScale станет 1 вместо dpr — и на телефоне
    // (dpr 2–3) координаты тапов/движения пальца уедут: кнопки «не нажимаются»,
    // мяч не следует за пальцем 1:1. При zoom = 1 resize() не трогает style,
    // поэтому выставленный CSS-размер сохраняется.
    game.canvas.style.width = cssWidth + 'px';
    game.canvas.style.height = cssHeight + 'px';
    // Буфер канваса — в физических пикселях; game.scale.width/height растут
    // пропорционально, поэтому камера мира (viewport.ts) тоже рендерит резче.
    game.scale.resize(Math.round(cssWidth * dpr), Math.round(cssHeight * dpr));
  };
  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', apply);
}
