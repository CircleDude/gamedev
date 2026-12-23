import Phaser from 'phaser';
import { MenuScene } from './MenuScene';
import { Match3Scene } from './Match3Scene';
import { LevelSelectScene } from './LevelSelectScene';
import { SkinOverlayScene } from './SkinOverlayScene';
import { SettingsOverlayScene } from './SettingsOverlayScene';
import { PauseOverlayScene } from './PauseOverlayScene';
import { GAME_WIDTH, GAME_HEIGHT, GRAVITY_Y } from './constants';
import { setupHiDpiCanvas } from './viewport';

export function createGame(parent: string): Phaser.Game {
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    // Телефону нужны два одновременных касания: одним ведём мяч, вторым бросаем.
    input: {
      activePointers: 2,
    },
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#0f172a',
    // Первая в массиве сцена стартует автоматически — это геймплей (Match3Scene).
    // Пауза из игры по Esc/P открывает PauseOverlayScene поверх замершей сцены
    // (см. Match3Scene.setupInput).
    // Оверлеи идут последними — рендерятся поверх всех остальных сцен.
    scene: [
      Match3Scene,
      MenuScene,
      LevelSelectScene,
      SkinOverlayScene,
      SettingsOverlayScene,
      PauseOverlayScene,
    ],
    physics: {
      default: 'matter',
      matter: {
        gravity: { x: 0, y: GRAVITY_Y },
      },
    },
    scale: {
      // Размером холста управляем сами (setupHiDpiCanvas): буфер канваса —
      // в физических пикселях экрана (devicePixelRatio), CSS-размер — во всё окно.
      // Мир 960×640 камеры сцен масштабирует и центрирует (см. viewport.ts).
      mode: Phaser.Scale.NONE,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
  };

  const game = new Phaser.Game(config);

  // Холст в физическом разрешении экрана. Если игра уже загрузилась (boot
  // в конструкторе синхронный) — включаем сразу, иначе ждём событие READY.
  const parentElement = document.getElementById(parent);
  if (parentElement) {
    if (game.isBooted) {
      setupHiDpiCanvas(game, parentElement);
    } else {
      game.events.once(Phaser.Core.Events.READY, () =>
        setupHiDpiCanvas(game, parentElement),
      );
    }
  }

  return game;
}
