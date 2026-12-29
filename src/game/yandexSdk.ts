/**
 * Обёртка над Yandex Games SDK — единственная точка работы с площадкой.
 *
 * SDK подключается динамически (это разрешённый документацией способ): скрипт
 * /sdk.js грузится с того же домена, где открыта игра. Если игра запущена вне
 * площадки (GitHub Pages, обычный dev-сервер без прокси), скрипт не загрузится —
 * тогда все вызовы ниже становятся безопасными заглушками, и игра работает как
 * обычная браузерная (язык берётся из браузера, рекламы и разметки нет).
 */

/** Минимальная типизация SDK — только то, что используем. */
export interface YandexSDK {
  environment: {
    i18n: { lang: string };
  };
  features?: {
    LoadingAPI?: { ready(): void };
    GameplayAPI?: { start(): void; stop(): void };
  };
  adv?: {
    showFullscreenAdv(options?: {
      callbacks?: {
        onOpen?: () => void;
        onClose?: (wasShown: boolean) => void;
        onError?: (error: unknown) => void;
      };
    }): void;
  };
  on?(event: string, listener: () => void): void;
  off?(event: string, listener: () => void): void;
}

interface YaGamesGlobal {
  init(): Promise<YandexSDK>;
}

declare global {
  interface Window {
    YaGames?: YaGamesGlobal;
  }
}

/** Путь к SDK на сервере площадки. Относительный — требование модерации (п. 1.7). */
const SDK_SCRIPT_URL = '/sdk.js';
/** Сколько ждать загрузки sdk.js, мс. Вне площадки скрипта нет — не ждём вечно. */
const SDK_SCRIPT_TIMEOUT_MS = 5000;

let ysdk: YandexSDK | null = null;
let initPromise: Promise<YandexSDK | null> | null = null;

/** Грузит /sdk.js один раз; reject по ошибке загрузки или таймауту. */
function loadSdkScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SDK_SCRIPT_URL;
    script.async = true;
    const timer = window.setTimeout(() => {
      script.remove();
      reject(new Error('Yandex Games SDK: время ожидания истекло'));
    }, SDK_SCRIPT_TIMEOUT_MS);
    script.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      script.remove();
      reject(new Error('Yandex Games SDK: скрипт не загрузился'));
    };
    document.head.append(script);
  });
}

/**
 * Инициализирует SDK. Возвращает инстанс ysdk или null, если площадка недоступна.
 * Повторные вызовы возвращают тот же результат — инициализация выполняется один раз.
 */
export function initYandexSdk(): Promise<YandexSDK | null> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      if (!window.YaGames) await loadSdkScript();
      if (!window.YaGames) throw new Error('YaGames недоступен');
      ysdk = await window.YaGames.init();
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[yandex] SDK недоступен, работаем без площадки', error);
      }
      ysdk = null;
    }
    return ysdk;
  })();
  return initPromise;
}

/** Язык интерфейса площадки (ISO 639-1) или null, если SDK недоступен. */
export function getPlatformLang(): string | null {
  return ysdk?.environment.i18n.lang ?? null;
}

/** Сообщает площадке, что игра загрузилась и готова к игре (LoadingAPI.ready). */
export function signalGameReady(): void {
  ysdk?.features?.LoadingAPI?.ready();
}

/** Разметка геймплея: игрок начал или возобновил игру. */
export function startGameplay(): void {
  ysdk?.features?.GameplayAPI?.start();
}

/** Разметка геймплея: игрок поставил паузу, завершил уровень или вышел в меню. */
export function stopGameplay(): void {
  ysdk?.features?.GameplayAPI?.stop();
}

/**
 * Показывает полноэкранную рекламу. Возвращает Promise<boolean>:
 * true — реклама показана и закрыта, false — не показана или SDK недоступен.
 * Вызывать только в логической паузе (завершение уровня, возврат в меню),
 * не во время геймплея.
 */
export function showFullscreenAdv(): Promise<boolean> {
  const adv = ysdk?.adv;
  if (!adv) return Promise.resolve(false);
  return new Promise((resolve) => {
    adv.showFullscreenAdv({
      callbacks: {
        onClose: (wasShown) => resolve(wasShown),
        onError: () => resolve(false),
      },
    });
  });
}

/** Подписка на паузу от платформы (реклама, свёртывание вкладки). Вне площадки — no-op. */
export function onPlatformPause(listener: () => void): void {
  ysdk?.on?.('game_api_pause', listener);
}

/** Подписка на возобновление от платформы. Вне площадки — no-op. */
export function onPlatformResume(listener: () => void): void {
  ysdk?.on?.('game_api_resume', listener);
}
