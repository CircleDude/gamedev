/**
 * Падающий снег на фоне экрана.
 *
 * Снежинки — простые белые кружки: они падают вниз и одновременно покачиваются
 * по горизонтали по синусоиде (у каждой своя скорость, амплитуда и фаза).
 * Слой рисуется позади контента сцены (отрицательный depth) и не перехватывает
 * ввод, поэтому не мешает игре и кнопкам.
 *
 * Включение/выключение берётся из общего registry (ключ snowEnabled); изменение
 * значения из оверлея настроек применяется мгновенно (событие changedata).
 * Если значения в registry ещё нет — читается сохранённая настройка из storage.
 */

import Phaser from 'phaser';
import {
  SNOW_COLOR,
  SNOW_COUNT,
  SNOW_DRIFT_AMPLITUDE_MAX,
  SNOW_DRIFT_AMPLITUDE_MIN,
  SNOW_DRIFT_SPEED_MAX,
  SNOW_DRIFT_SPEED_MIN,
  SNOW_FALL_SPEED_MAX,
  SNOW_FALL_SPEED_MIN,
  SNOW_MAX_ALPHA,
  SNOW_MAX_RADIUS,
  SNOW_MIN_ALPHA,
  SNOW_MIN_RADIUS,
} from './constants';
import { loadSettings } from './storage';
import { visibleWorldBounds } from './viewport';

/** Ключ флага включённого снега в общем registry игры (см. настройки). */
export const SNOW_ENABLED_KEY = 'snowEnabled';

/** Слой снега рисуется за контентом сцены — отрицательный depth. */
const SNOW_DEPTH = -1000;

/** Запас за границами видимой области: снежинки появляются/исчезают за краем. */
const SNOW_EDGE_MARGIN = 40;

/** Одна снежинка: кружок и параметры его движения. */
interface Flake {
  circle: Phaser.GameObjects.Arc;
  fallSpeed: number; // px/s — вертикальная скорость падения
  driftAmplitude: number; // px — амплитуда горизонтального покачивания
  driftSpeed: number; // рад/с — скорость покачивания
  driftPhase: number; // рад — текущая фаза покачивания
  baseX: number; // px — «средняя» x, вокруг которой покачивается снежинка
}

/** Случайное число в диапазоне [min, max]. */
function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Создаёт слой падающего снега в сцене. Возвращает контейнер слоя.
 * Область движения берётся из видимой области мира, поэтому снег корректно
 * работает и в ландшафте, и в портрете.
 */
export function createSnow(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const bounds = visibleWorldBounds(scene);
  const left = bounds.x - SNOW_EDGE_MARGIN;
  const right = bounds.x + bounds.width + SNOW_EDGE_MARGIN;
  const top = bounds.y - SNOW_EDGE_MARGIN;
  const bottom = bounds.y + bounds.height + SNOW_EDGE_MARGIN;

  const container = scene.add.container(0, 0).setDepth(SNOW_DEPTH);
  const flakes: Flake[] = [];

  for (let i = 0; i < SNOW_COUNT; i++) {
    const radius = rand(SNOW_MIN_RADIUS, SNOW_MAX_RADIUS);
    const x = rand(left, right);
    const y = rand(top, bottom);
    // Чем крупнее снежинка, тем она заметнее — размер задаёт и прозрачность.
    const alpha = Phaser.Math.Linear(
      SNOW_MIN_ALPHA,
      SNOW_MAX_ALPHA,
      (radius - SNOW_MIN_RADIUS) / (SNOW_MAX_RADIUS - SNOW_MIN_RADIUS),
    );
    const circle = scene.add.circle(x, y, radius, SNOW_COLOR, alpha);
    container.add(circle);
    flakes.push({
      circle,
      fallSpeed: rand(SNOW_FALL_SPEED_MIN, SNOW_FALL_SPEED_MAX),
      driftAmplitude: rand(SNOW_DRIFT_AMPLITUDE_MIN, SNOW_DRIFT_AMPLITUDE_MAX),
      driftSpeed: rand(SNOW_DRIFT_SPEED_MIN, SNOW_DRIFT_SPEED_MAX),
      driftPhase: Math.random() * Math.PI * 2,
      baseX: x,
    });
  }

  let enabled = readEnabled(scene);
  container.setVisible(enabled);

  const update = (_time: number, delta: number): void => {
    if (!enabled) return;
    const dt = delta / 1000; // сек
    for (const flake of flakes) {
      flake.circle.y += flake.fallSpeed * dt;
      if (flake.circle.y > bottom) {
        // Снежинка ушла за нижний край — возвращаем её наверх в новой колонке.
        flake.circle.y = top;
        flake.baseX = rand(left, right);
        flake.circle.x = flake.baseX;
        flake.driftPhase = Math.random() * Math.PI * 2;
      } else {
        flake.driftPhase += flake.driftSpeed * dt;
        flake.circle.x = flake.baseX + Math.sin(flake.driftPhase) * flake.driftAmplitude;
      }
    }
  };

  const applyEnabled = (_parent: unknown, value: unknown): void => {
    enabled = value !== false;
    container.setVisible(enabled);
  };

  scene.events.on(Phaser.Scenes.Events.UPDATE, update);
  scene.registry.events.on(`changedata-${SNOW_ENABLED_KEY}`, applyEnabled);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, update);
    scene.registry.events.off(`changedata-${SNOW_ENABLED_KEY}`, applyEnabled);
  });

  return container;
}

/** Читает флаг снега из registry; если его там нет — берёт сохранённую настройку. */
function readEnabled(scene: Phaser.Scene): boolean {
  if (!scene.registry.has(SNOW_ENABLED_KEY)) {
    scene.registry.set(SNOW_ENABLED_KEY, loadSettings().snow);
  }
  return scene.registry.get(SNOW_ENABLED_KEY) !== false;
}
