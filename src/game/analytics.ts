/**
 * Аналитика Яндекс.Метрики: единая точка отправки целей.
 * Счётчик подключается в index.html, здесь — только вызовы reachGoal,
 * чтобы игровой код не зависел от деталей Метрики.
 *
 * К каждому событию автоматически добавляется общий контекст:
 * - game_version — версия сборки (см. version.ts);
 * - player_id — псевдонимный id игрока (создаётся один раз, хранится в localStorage);
 * - run_id — id текущей попытки (новый на каждый забег, см. startRun).
 * Персональных данных не собираем (см. COURSE_RULES.md §9).
 */
import { GAME_VERSION } from './version';

type Params = Record<string, string | number | boolean>;
type Metrika = (id: number, method: 'reachGoal', goal: string, params: Params) => void;

/** Номер счётчика Метрики (тот же, что в index.html). */
const COUNTER_ID = 114661714;

/** Ключ псевдонимного id игрока в localStorage. */
const PLAYER_ID_KEY = 'playerId';

/**
 * Контракт событий: схема — договор между кодом и настройкой целей в Метрике.
 * Идентификатор цели на сайте = имя события. Менять имена только вместе с целями.
 */
export type AnalyticsEvent =
  | 'session_start'
  | 'menu_opened'
  | 'level_select_opened'
  | 'skin_opened'
  | 'settings_opened'
  | 'skin_changed'
  | 'setting_changed'
  | 'game_start'
  | 'first_throw'
  | 'color_phase_started'
  | 'first_match'
  | 'level_completed'
  | 'tutorial_completed'
  | 'next_level'
  | 'game_over'
  | 'restart'
  | 'pause_opened'
  | 'pause_resumed'
  | 'quit_to_menu';

/** Текущий id попытки (run_id); null — попытка ещё не начата. */
let currentRunId: string | null = null;

/** Случайный идентификатор: UUID, если доступен, иначе — из времени и Math.random. */
function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Псевдонимный id игрока: создаётся один раз и переиспользуется между запусками.
 * Если localStorage недоступен — возвращаем общий 'anon' (игра не ломается).
 */
export function getPlayerId(): string {
  try {
    const stored = localStorage.getItem(PLAYER_ID_KEY);
    if (stored) return stored;
    const id = createId();
    localStorage.setItem(PLAYER_ID_KEY, id);
    return id;
  } catch {
    return 'anon';
  }
}

/** Начинает новую попытку: новый run_id связывает события одного забега. */
export function startRun(): string {
  currentRunId = createId();
  return currentRunId;
}

/** Id текущей попытки или null, если попытка не начата. */
export function getRunId(): string | null {
  return currentRunId;
}

/** Общий контекст, который добавляется к каждому событию. */
function baseParams(): Params {
  const params: Params = { game_version: GAME_VERSION, player_id: getPlayerId() };
  if (currentRunId) params.run_id = currentRunId;
  return params;
}

/**
 * Отправляет цель в Яндекс.Метрику.
 * В dev-режиме событие дублируется в консоль, чтобы не ждать отчёта.
 * Ошибки аналитики не должны ломать игру — поэтому try/catch.
 */
export function track(event: AnalyticsEvent, params: Params = {}): void {
  const data = { ...baseParams(), ...params };
  if (import.meta.env.DEV) console.log('[analytics]', event, data);

  const ym = (window as Window & { ym?: Metrika }).ym;
  if (typeof ym !== 'function') return;

  try {
    ym(COUNTER_ID, 'reachGoal', event, data);
  } catch (error) {
    console.warn('Analytics error', error);
  }
}
