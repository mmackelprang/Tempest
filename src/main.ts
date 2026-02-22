import { Game } from './game.js';

const game = new Game();

// Expose for debugging
(window as any).__game = game;
