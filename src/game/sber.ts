/**
 * Управление пультом Sber (и клавиатурой как запасной вариант для отладки).
 *
 * Пульт умных устройств Sber эмулирует клавиши Android:
 * UP=19, DOWN=20, LEFT=21, RIGHT=22, OK(CENTER)=23, BACK=4.
 * См. https://developers.sber.ru/docs/ru/va/html/step-by-step/script
 *
 * Здесь — единая карта «код клавиши → логическое действие» и помощник подписки.
 * Используем Phaser keyboard.addKey(code): работает для любых кодов, в том числе
 * не входящих в таблицу имён Phaser. Вне Sber ничего не ломается — на десктопе те
 * же действия приходят от стрелок/Enter/Backspace.
 */

import Phaser from 'phaser';

/** Логическое действие игрока — не зависит от источника ввода (пульт/клавиатура). */
export type RemoteAction = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back';

/**
 * Карта кодов клавиш. Слева — физический код (Android keycode пульта или
 * привычная клавиша ПК), справа — логическое действие.
 * Esc (27) и Space (32) намеренно не добавлены: их уже обрабатывают сцены
 * (пауза P/Esc, бросок Space), иначе действие срабатывало бы дважды.
 */
export const REMOTE_KEYCODES: Readonly<Record<number, RemoteAction>> = {
  // Пульт Sber
  19: 'up',
  20: 'down',
  21: 'left',
  22: 'right',
  23: 'ok', // OK / центр
  4: 'back', // Назад
  // Клавиатура ПК (отладка)
  38: 'up',
  40: 'down',
  37: 'left',
  39: 'right',
  13: 'ok', // Enter
  8: 'back', // Backspace
};

/**
 * Подписывает сцену на действия пульта. Возвращает функцию отписки; она же
 * вызывается автоматически при `shutdown` сцены, поэтому повторный запуск
 * сцены не накапливает обработчики.
 *
 * Внутри — на каждое действие по одному Key: `addKey` умеет работать с любым
 * числовым кодом, включая Android-keycodes пульта.
 */
export function onRemoteAction(
  scene: Phaser.Scene,
  handler: (action: RemoteAction) => void,
): () => void {
  const keyboard = scene.input.keyboard;
  if (!keyboard) return () => {};

  const keys: Phaser.Input.Keyboard.Key[] = [];
  for (const code of Object.keys(REMOTE_KEYCODES)) {
    const key = keyboard.addKey(Number(code));
    key.on('down', () => handler(REMOTE_KEYCODES[Number(code)]));
    keys.push(key);
  }

  const dispose = (): void => {
    for (const key of keys) {
      key.removeAllListeners();
      keyboard.removeKey(key);
    }
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dispose);
  return dispose;
}
