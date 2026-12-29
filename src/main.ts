import './style.css';
import { createGame } from './game/config';
import { track } from './game/analytics';
import { initVk } from './game/vk';

// VKWebAppInit уходит первым — до тяжёлой инициализации игры (требование VK).
initVk();
createGame('game');
track('session_start');
