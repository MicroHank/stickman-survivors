import './style.css';
import { SurvivorEngine } from './engine';
import { GameUI } from './ui';

const app = document.getElementById('app');
if (!app) {
  throw new Error('找不到 #app 節點');
}

const canvas = document.createElement('canvas');
canvas.className = 'game-canvas';
app.appendChild(canvas);

let ui: GameUI | null = null;
const engine = new SurvivorEngine(canvas, (snap) => {
  ui?.update(snap);
});
ui = new GameUI(app, engine);
// Trigger initial menu render after UI mounts
engine.returnToMenu();
