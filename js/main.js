// js/main.js
import { Ship, OperationsSystem, CommSystem } from './models.js';
import { Display } from './views.js';
import { Controllers } from './controllers.js';
import { MFD } from './mfd.js';

let lastUpdate = Date.now();

function gameLoop() {
    const now = Date.now();
    const dt = (now - lastUpdate) / 1000;
    Ship.updateState(dt);
    Ship.updateRates(dt);
    Ship.updatePosition();
    OperationsSystem.checkTasks();
    CommSystem.update();
    Display.updateAll();
    lastUpdate = now;
    requestAnimationFrame(gameLoop);
}

window.addEventListener('DOMContentLoaded', () => {
    OperationsSystem.init();
    Display.init();
    Controllers.init();
    MFD.init();
    gameLoop();
});
