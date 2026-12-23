/**
 * Геометрия и отрисовка змейки из шаров для экрана выбора уровней.
 * Позиции шаров раскладываются по синус-кривой; линия-связь повторяет стиль
 * соединительных линий близких мячей из match-3 (тёмная окантовка + цвет).
 */

import Phaser from 'phaser';
import {
  GAME_WIDTH,
  LEVEL_SNAKE_AMPLITUDE,
  LEVEL_SNAKE_CENTER_Y,
  LEVEL_SNAKE_MARGIN_X,
  LEVEL_SNAKE_WAVES,
  MATCH3_LINK_HALO_DARKEN,
  MATCH3_LINK_HALO_EXTRA,
  MATCH3_LINK_WIDTH,
} from './constants';

export interface SnakePoint {
  x: number;
  y: number;
}

/**
 * Раскладывает count точек по синус-кривой слева-направо.
 * count <= 1 → единственная точка по центру ширины.
 */
export function snakePositions(count: number): SnakePoint[] {
  const span = GAME_WIDTH - LEVEL_SNAKE_MARGIN_X * 2;
  const points: SnakePoint[] = [];
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 0.5 : i / (count - 1);
    points.push({
      x: LEVEL_SNAKE_MARGIN_X + t * span,
      y: LEVEL_SNAKE_CENTER_Y + LEVEL_SNAKE_AMPLITUDE * Math.sin(t * Math.PI * LEVEL_SNAKE_WAVES),
    });
  }
  return points;
}

/** Линия-связь между шарами: тёмная окантовка + цветная линия (как в match-3). */
export function drawBallLink(
  graphics: Phaser.GameObjects.Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: number,
): void {
  graphics.lineStyle(
    MATCH3_LINK_WIDTH + MATCH3_LINK_HALO_EXTRA,
    darkenColor(color, MATCH3_LINK_HALO_DARKEN),
    1,
  );
  graphics.lineBetween(x1, y1, x2, y2);
  graphics.lineStyle(MATCH3_LINK_WIDTH, color, 1);
  graphics.lineBetween(x1, y1, x2, y2);
}

/**
 * Портретная раскладка змейки: плавная синусоида снизу вверх (0-й узел — внизу,
 * дальше уровни идут вверх). Точки ложатся на вертикальную синус-волну
 * (waves полных периодов) с заданной амплитудой — это и даёт вид «змейки».
 * Шаг вдоль вертикали и радиус шаров подбираются снаружи так, чтобы соседние
 * шары не накладывались.
 */
export function snakeVerticalPositions(
  count: number,
  centerX: number,
  topY: number,
  bottomY: number,
  amplitude: number,
  waves: number,
): SnakePoint[] {
  const span = bottomY - topY;
  const points: SnakePoint[] = [];
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 0.5 : i / (count - 1);
    points.push({
      x: centerX + amplitude * Math.sin(t * Math.PI * 2 * waves),
      y: bottomY - t * span, // снизу вверх: 0-й узел внизу
    });
  }
  return points;
}

/** Затемняет цвет (доля сохранённой яркости) — тёмная окантовка линии. */
function darkenColor(color: number, factor: number): number {
  const r = Math.round(((color >> 16) & 0xff) * factor);
  const g = Math.round(((color >> 8) & 0xff) * factor);
  const b = Math.round((color & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}
