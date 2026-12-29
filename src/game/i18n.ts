/**
 * Локализация интерфейса (ru/en).
 *
 * Язык определяется на старте игры из Yandex Games SDK
 * (ysdk.environment.i18n.lang), вне площадки — из языка браузера.
 * Определение должно происходить до отрисовки сцен, а не во время геймплея
 * (требование площадки п. 2.14), поэтому initI18n() вызывается в main.ts
 * до createGame().
 *
 * Строки читаются через t(key, params); неизвестный ключ возвращается как есть.
 */

export type Lang = 'ru' | 'en';

type Dict = Record<string, string>;

const ru: Dict = {
  // Главное меню
  'menu.title': 'Игра',
  'menu.play': 'Играть',
  'menu.levels': 'Уровни',
  'menu.skins': 'Скины',
  'menu.settings': 'Настройки',

  // Выбор уровня
  'levels.title': 'Выбор уровня',
  'levels.back': 'Назад',

  // Пауза
  'pause.title': 'Пауза',
  'pause.resume': 'Продолжить',
  'pause.menu': 'Главное меню',

  // Настройки
  'settings.title': 'Настройки',
  'settings.sound': 'Громкость звука',
  'settings.soon': 'скоро',
  'settings.version': 'Версия {v} · сборка {d}',

  // Скины мяча
  'skins.title': 'Скины',
  'skins.classic': 'Баскетбольный',
  'skins.soccer': 'Футбольный',
  'skins.tennis': 'Теннисный',
  'skins.beach': 'Пляжный',
  'skins.eight': 'Восьмёрка',

  // Геймплей
  'hud.pause': 'Пауза',
  'hud.hint.tutorialRed':
    'Обучение: бросайте только красные мячи — соберите 3 одного цвета',
  'hud.hint.tutorial': 'Обучение: соберите 3 мяча одного цвета',
  'hud.hint.default':
    'Пробел, тап или свайп вниз — сбросить мяч · Esc, P или «Пауза» — пауза',

  // Экран завершения
  'win.tutorialDone': 'Обучение пройдено!',
  'win.toLevel1': 'К уровню 1',
  'win.great': 'Отлично!',
  'win.next': 'Дальше',
  'win.levelDone': 'Уровень {n} пройден!',
  'win.nextLevel': 'Следующий',
  'win.allDone': 'Все уровни пройдены!',
  'win.menu': 'В меню',
};

const en: Dict = {
  // Main menu
  'menu.title': 'Game',
  'menu.play': 'Play',
  'menu.levels': 'Levels',
  'menu.skins': 'Skins',
  'menu.settings': 'Settings',

  // Level select
  'levels.title': 'Select level',
  'levels.back': 'Back',

  // Pause
  'pause.title': 'Paused',
  'pause.resume': 'Resume',
  'pause.menu': 'Main menu',

  // Settings
  'settings.title': 'Settings',
  'settings.sound': 'Sound volume',
  'settings.soon': 'soon',
  'settings.version': 'Version {v} · build {d}',

  // Ball skins
  'skins.title': 'Skins',
  'skins.classic': 'Basketball',
  'skins.soccer': 'Soccer',
  'skins.tennis': 'Tennis',
  'skins.beach': 'Beach',
  'skins.eight': 'Eight-ball',

  // Gameplay
  'hud.pause': 'Pause',
  'hud.hint.tutorialRed':
    'Tutorial: drop only red balls — match 3 of the same color',
  'hud.hint.tutorial': 'Tutorial: match 3 balls of the same color',
  'hud.hint.default':
    'Space, tap or swipe down — drop the ball · Esc, P or "Pause" — pause',

  // Finish screen
  'win.tutorialDone': 'Tutorial complete!',
  'win.toLevel1': 'To level 1',
  'win.great': 'Great!',
  'win.next': 'Next',
  'win.levelDone': 'Level {n} complete!',
  'win.nextLevel': 'Next',
  'win.allDone': 'All levels complete!',
  'win.menu': 'To menu',
};

const DICTS: Record<Lang, Dict> = { ru, en };
/** Язык по умолчанию (основной язык игры). */
const DEFAULT_LANG: Lang = 'ru';

let current: Lang = DEFAULT_LANG;

/** Нормализует код языка (ru-RU, en-US, de) к поддерживаемому. */
function normalize(lang: string | null | undefined): Lang {
  const code = (lang ?? '').slice(0, 2).toLowerCase();
  if (code === 'ru') return 'ru';
  if (code === 'en') return 'en';
  // Неизвестный язык: если он вообще был определён — английский, иначе основной.
  return lang ? 'en' : DEFAULT_LANG;
}

/**
 * Инициализирует язык. Приоритет: язык площадки (SDK), затем язык браузера,
 * затем язык по умолчанию. Вызывать до создания игровых сцен.
 */
export function initI18n(platformLang?: string | null): void {
  const detected =
    platformLang ?? (typeof navigator !== 'undefined' ? navigator.language : null);
  current = normalize(detected);
  if (import.meta.env.DEV) {
    console.log('[i18n] язык:', current, '· определён:', detected);
  }
}

/** Текущий язык интерфейса. */
export function getLang(): Lang {
  return current;
}

/**
 * Возвращает строку по ключу. Параметры вида {n} подставляются из params.
 * Нет ключа в текущем языке — берём из основного (ru), иначе возвращаем ключ.
 */
export function t(key: string, params?: Record<string, string | number>): string {
  let text = DICTS[current][key] ?? DICTS[DEFAULT_LANG][key] ?? key;
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      text = text.replace(`{${name}}`, String(value));
    }
  }
  return text;
}
