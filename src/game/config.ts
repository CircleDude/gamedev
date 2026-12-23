import Phaser from 'phaser';
import { MenuScene } from './MenuScene';
import { Match3Scene } from './Match3Scene';
import { LevelSelectScene } from './LevelSelectScene';
import { SkinOverlayScene } from './SkinOverlayScene';
import { SettingsOverlayScene } from './SettingsOverlayScene';
import { PauseOverlayScene } from './PauseOverlayScene';
import { GAME_WIDTH, GAME_HEIGHT, GRAVITY_Y } from './constants';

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
      // Холст занимает всё окно браузера — зона управления становится «всё окно».
      // Мир 960×640 камеры сцен масштабирует и центрирует (см. viewport.ts).
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
  };

  return new Phaser.Game(config);
}
