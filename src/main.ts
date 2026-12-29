import './style.css';
import { createGame } from './game/config';
import { track } from './game/analytics';

createGame('game');
track('session_start');
