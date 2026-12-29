/**
 * Обёртка над VK Bridge: единая точка обмена с платформой VK Games.
 * Библиотека подключается один раз в index.html (выставляет window.vkBridge),
 * здесь — только вызовы, чтобы игровой код не зависел от деталей SDK.
 *
 * Вне VK (прямая ссылка на GitHub Pages, локальная разработка) мост недоступен —
 * все функции безопасно ничего не делают, и игра открывается как обычно.
 */

/** Минимальный контракт используемых методов VK Bridge. */
interface VkBridge {
  send(method: string, params: Record<string, unknown>): Promise<unknown>;
}

/** VK Bridge доступен только внутри платформы VK (скрипт из index.html). */
function getBridge(): VkBridge | null {
  const bridge = (window as Window & { vkBridge?: VkBridge }).vkBridge;
  return typeof bridge?.send === 'function' ? bridge : null;
}

/**
 * Сообщает платформе о старте игры (VKWebAppInit). Отправлять нужно до других
 * сообщений и тяжёлой загрузки, допустимый интервал — 30 секунд.
 * Ошибки моста не должны ломать игру — поэтому no-op вне VK и перехват промиса.
 */
export function initVk(): void {
  const bridge = getBridge();
  if (!bridge) return;
  bridge.send('VKWebAppInit', {}).catch((error: unknown) => {
    console.warn('VK Bridge init error', error);
  });
}
