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
import { GAME_WIDTH, GAME_HEIGHT } from './constants';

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
 */
export function fitWorldCamera(scene: Phaser.Scene): void {
  const apply = (): void => {
    const cam = scene.cameras.main;
    cam.setZoom(worldZoom(scene));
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
