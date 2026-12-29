import Phaser from 'phaser';
import { BALL_RADIUS } from './constants';
import { loadSkinId } from './storage';

/**
 * Скины мяча: каждый скин — конфиг цветов + тип узора.
 * Текстура генерируется один раз на canvas и кэшируется в TextureManager,
 * поэтому добавление нового скина = один объект в BALL_SKINS.
 */

export type BallPattern = 'basketball' | 'soccer' | 'candy' | 'ornament' | 'beach' | 'eight';

export interface BallSkin {
  id: string;
  name: string;
  base: number; // основной цвет
  edge: number; // цвет контура
  seams: number; // цвет швов/узора
  pattern: BallPattern;
}

export const BALL_SKINS: BallSkin[] = [
  {
    id: 'classic',
    name: 'Баскетбольный',
    base: 0xf97316,
    edge: 0x9a3412,
    seams: 0x7c2d12,
    pattern: 'basketball',
  },
  {
    id: 'soccer',
    name: 'Футбольный',
    base: 0xf8fafc,
    edge: 0x334155,
    seams: 0x1e293b,
    pattern: 'soccer',
  },
  {
    id: 'candy',
    name: 'Конфета',
    base: 0xfff1f2,
    edge: 0x9f1239,
    seams: 0xdc2626,
    pattern: 'candy',
  },
  {
    id: 'ornament',
    name: 'Снеговик',
    base: 0x1d4ed8,
    edge: 0x1e3a8a,
    seams: 0xf8fafc,
    pattern: 'ornament',
  },
  {
    id: 'beach',
    name: 'Пляжный',
    base: 0xf87171,
    edge: 0x7f1d1d,
    seams: 0x38bdf8,
    pattern: 'beach',
  },
  {
    id: 'eight',
    name: 'Восьмёрка',
    base: 0x1e293b,
    edge: 0x020617,
    seams: 0xf8fafc,
    pattern: 'eight',
  },
];

/** Скин по умолчанию — «Конфета»; применяется, пока игрок не выбрал другой. */
const DEFAULT_SKIN = BALL_SKINS.find((skin) => skin.id === 'candy') ?? BALL_SKINS[0];
const DEFAULT_SKIN_ID = DEFAULT_SKIN.id;
const TEX_SIZE = 56; // запас вокруг мяча (радиус 18), чтобы поворот не срезал края
const CENTER = TEX_SIZE / 2;
const R = BALL_RADIUS;

/** Возвращает скин по id; неизвестный/пустой id → скин по умолчанию. */
export function getBallSkin(id: string | null | undefined): BallSkin {
  return BALL_SKINS.find((skin) => skin.id === id) ?? DEFAULT_SKIN;
}

/** Следующий скин по кругу — для переключения одной клавишей. */
export function getNextBallSkinId(id: string): string {
  const index = BALL_SKINS.findIndex((skin) => skin.id === id);
  return BALL_SKINS[(index + 1) % BALL_SKINS.length].id;
}

/**
 * Инициализирует registry['ballSkin'] из localStorage, если значение ещё не
 * задано. Единственная точка инициализации скина: игра стартует сразу с
 * геймплея, меню открывается по Esc/P, поэтому оба входа вызывают её.
 */
export function initBallSkinRegistry(registry: Phaser.Data.DataManager): void {
  if (registry.get('ballSkin') === undefined) {
    registry.set('ballSkin', loadSkinId() ?? DEFAULT_SKIN_ID);
  }
}

function css(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

function tracePolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  rotation: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
}

function drawBasketball(ctx: CanvasRenderingContext2D, skin: BallSkin): void {
  ctx.strokeStyle = css(skin.seams);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(CENTER - R, CENTER);
  ctx.lineTo(CENTER + R, CENTER);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(CENTER, CENTER - R);
  ctx.lineTo(CENTER, CENTER + R);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTER - R * 1.5, CENTER, R * 1.05, -0.6, 0.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTER + R * 1.5, CENTER, R * 1.05, Math.PI - 0.6, Math.PI + 0.6);
  ctx.stroke();
}

function drawSoccer(ctx: CanvasRenderingContext2D, skin: BallSkin): void {
  ctx.fillStyle = css(skin.seams);
  tracePolygon(ctx, CENTER, CENTER, 7, 5, -Math.PI / 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
    const cx = CENTER + Math.cos(a) * 16;
    const cy = CENTER + Math.sin(a) * 16;
    tracePolygon(ctx, cx, cy, 6.5, 5, a + Math.PI);
    ctx.fill();
  }
}

/** Детали снеговика на ёлочной игрушке: глаза и морковка-нос. */
const SNOWMAN_EYE_COLOR = 0x1e293b;
const SNOWMAN_CARROT_COLOR = 0xf97316;

/** Новогодняя конфета: волнистые диагональные полосы-«леденец» по светлой основе. */
function drawCandy(ctx: CanvasRenderingContext2D, skin: BallSkin): void {
  const stripe = 4; // толщина красной волнистой полосы, px
  const step = 9; // шаг между полосами; чем меньше — тем тоньше светлые промежутки, px
  const span = R * 2.4; // с запасом за края круга — стыки полос уходят под клип
  const waveAmplitude = 2.5; // амплитуда волны, px
  const waveLength = 18; // длина волны, px
  ctx.save();
  ctx.translate(CENTER, CENTER);
  ctx.rotate(-Math.PI / 4);
  ctx.strokeStyle = css(skin.seams);
  ctx.lineWidth = stripe;
  ctx.lineCap = 'round';
  for (let x = -span; x < span; x += step) {
    ctx.beginPath();
    for (let y = -span; y <= span; y += 2) {
      const px = x + Math.sin((y / waveLength) * Math.PI * 2) * waveAmplitude;
      if (y === -span) {
        ctx.moveTo(px, y);
      } else {
        ctx.lineTo(px, y);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Ёлочная игрушка со снеговиком: снеговик (туловище, голова, глаза, нос). */
function drawOrnament(ctx: CanvasRenderingContext2D, skin: BallSkin): void {
  ctx.fillStyle = css(skin.seams); // белый снег
  ctx.beginPath();
  ctx.arc(CENTER, CENTER + 4.5, 8.5, 0, Math.PI * 2); // туловище
  ctx.fill();
  ctx.beginPath();
  ctx.arc(CENTER, CENTER - 4, 5.5, 0, Math.PI * 2); // голова
  ctx.fill();

  ctx.fillStyle = css(SNOWMAN_EYE_COLOR);
  ctx.beginPath();
  ctx.arc(CENTER - 2, CENTER - 5, 1, 0, Math.PI * 2);
  ctx.arc(CENTER + 2, CENTER - 5, 1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = css(SNOWMAN_CARROT_COLOR);
  ctx.beginPath();
  ctx.moveTo(CENTER + 1, CENTER - 3.5);
  ctx.lineTo(CENTER + 7, CENTER - 3);
  ctx.lineTo(CENTER + 1, CENTER - 2.5);
  ctx.closePath();
  ctx.fill();
}

function drawBeach(ctx: CanvasRenderingContext2D, skin: BallSkin): void {
  const colors = [css(skin.base), css(skin.seams)];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = colors[i % 2];
    ctx.beginPath();
    ctx.moveTo(CENTER, CENTER);
    ctx.arc(CENTER, CENTER, R, (i * Math.PI) / 3, ((i + 1) * Math.PI) / 3);
    ctx.closePath();
    ctx.fill();
  }
}

function drawEight(ctx: CanvasRenderingContext2D, skin: BallSkin): void {
  ctx.fillStyle = css(skin.seams);
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(skin.base);
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('8', CENTER, CENTER + 1);
}

function drawPattern(ctx: CanvasRenderingContext2D, skin: BallSkin): void {
  switch (skin.pattern) {
    case 'basketball':
      drawBasketball(ctx, skin);
      break;
    case 'soccer':
      drawSoccer(ctx, skin);
      break;
    case 'candy':
      drawCandy(ctx, skin);
      break;
    case 'ornament':
      drawOrnament(ctx, skin);
      break;
    case 'beach':
      drawBeach(ctx, skin);
      break;
    case 'eight':
      drawEight(ctx, skin);
      break;
  }
}

/**
 * Объём сферы: мягкий свет сверху-слева, затенение к нижне-правому краю,
 * резкий спекулярный блик и слабый отражённый свет снизу.
 */
function drawShading(
  ctx: CanvasRenderingContext2D,
  center = CENTER,
  radius = R,
  size = TEX_SIZE,
): void {
  // Точка, обращённая к источнику света (верх-лево).
  const lightX = center - radius * 0.38;
  const lightY = center - radius * 0.42;

  // 1) Объём: от света к тени через весь диск (сфера не выглядит плоской).
  const volume = ctx.createRadialGradient(
    lightX,
    lightY,
    radius * 0.05,
    center,
    center,
    radius * 1.15,
  );
  volume.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
  volume.addColorStop(0.45, 'rgba(255, 255, 255, 0.06)');
  volume.addColorStop(0.72, 'rgba(0, 0, 0, 0.1)');
  volume.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  ctx.fillStyle = volume;
  ctx.fillRect(0, 0, size, size);

  // 2) Спекулярный блик: маленькое яркое пятно, слегка сжатое по вертикали.
  const specRadius = radius * 0.32;
  ctx.save();
  ctx.translate(lightX, lightY);
  ctx.scale(1, 0.72);
  const specular = ctx.createRadialGradient(0, 0, 0, 0, 0, specRadius);
  specular.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  specular.addColorStop(0.4, 'rgba(255, 255, 255, 0.5)');
  specular.addColorStop(0.75, 'rgba(255, 255, 255, 0.1)');
  specular.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = specular;
  ctx.beginPath();
  ctx.arc(0, 0, specRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3) Отражённый свет снизу — тень не выглядит «мёртвой», край читается.
  const bounce = ctx.createRadialGradient(
    center + radius * 0.25,
    center + radius * 0.7,
    radius * 0.05,
    center + radius * 0.25,
    center + radius * 0.7,
    radius * 0.6,
  );
  bounce.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  bounce.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = bounce;
  ctx.fillRect(0, 0, size, size);
}

/** Затемняет цвет (доля сохранённой яркости) — контур одноцветного мяча. */
function shade(color: number, factor: number): number {
  const r = Math.round(((color >> 16) & 0xff) * factor);
  const g = Math.round(((color >> 8) & 0xff) * factor);
  const b = Math.round((color & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

/**
 * Создаёт canvas-текстуру скина, если её ещё нет, и возвращает ключ текстуры.
 * Текстура кэшируется в TextureManager — повторные вызовы бесплатны.
 */
export function ensureBallTexture(scene: Phaser.Scene, skin: BallSkin): string {
  const key = `ball-skin-${skin.id}`;
  if (scene.textures.exists(key)) {
    return key;
  }

  const canvasTex = scene.textures.createCanvas(key, TEX_SIZE, TEX_SIZE);
  if (!canvasTex) {
    return key;
  }
  const ctx = canvasTex.getContext();

  ctx.save();
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = css(skin.base);
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  drawPattern(ctx, skin);
  drawShading(ctx);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(CENTER, CENTER, R - 1, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = css(skin.edge);
  ctx.stroke();

  canvasTex.refresh();
  return key;
}

/**
 * Создаёт canvas-текстуру однотонного мяча заданного радиуса (для match-3):
 * цветной круг с бликом и затемнённым контуром. Кэшируется по ключу.
 * Отдельная функция нужна, т.к. ensureBallTexture завязан на фиксированный
 * BALL_RADIUS и узоры скинов.
 */
export function ensureSolidBallTexture(
  scene: Phaser.Scene,
  key: string,
  color: number,
  radius: number,
): string {
  if (scene.textures.exists(key)) {
    return key;
  }

  const padding = 4;
  const size = Math.ceil(radius * 2 + padding * 2);
  const center = size / 2;
  const canvasTex = scene.textures.createCanvas(key, size, size);
  if (!canvasTex) {
    return key;
  }
  const ctx = canvasTex.getContext();

  ctx.save();
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = css(color);
  ctx.fillRect(0, 0, size, size);
  drawShading(ctx, center, radius, size);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(center, center, radius - 1, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = css(shade(color, 0.55));
  ctx.stroke();

  canvasTex.refresh();
  return key;
}
