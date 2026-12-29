import './style.css';
import { createGame } from './game/config';
import { initI18n } from './game/i18n';
import {
  getPlatformLang,
  initYandexSdk,
  onPlatformPause,
  onPlatformResume,
  signalGameReady,
} from './game/yandexSdk';

/**
 * Запуск игры: сначала подключаем Yandex Games SDK и определяем язык
 * (требование площадки — автоопределение на старте, а не в геймплее),
 * затем создаём игру и сообщаем площадке о готовности.
 */
async function bootstrap(): Promise<void> {
  await initYandexSdk();
  initI18n(getPlatformLang());

  const game = createGame('game');

  // Платформа сама показывает полноэкранную рекламу на старте игры и сообщает
  // об этом событиями game_api_pause/resume. На паузе останавливаем игровой
  // цикл, на возобновлении — продолжаем. Разметку GameplayAPI (start/stop)
  // площадка синхронизирует с этими событиями сама, поэтому здесь её не трогаем.
  let platformPaused = false;
  onPlatformPause(() => {
    platformPaused = true;
    game.loop.pause();
  });
  onPlatformResume(() => {
    if (!platformPaused) return;
    platformPaused = false;
    game.loop.resume();
  });

  // Сообщаем площадке, что игра загрузилась и готова к игре (LoadingAPI.ready).
  signalGameReady();
}

void bootstrap();
