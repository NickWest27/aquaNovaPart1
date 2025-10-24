// js/main.js
import { Ship, MissionSystem, CommSystem } from './models.js';
import { Display } from './views.js';
import { Controllers } from './controllers.js';
import { MFD } from './mfd.js';

// ======================================================
// AQUA NOVA MAIN LOOP
// ======================================================
let lastUpdate = Date.now();

// --- Initialize on DOM Ready ---
window.addEventListener('DOMContentLoaded', () => {
  MissionSystem.init();
  Display.init();
  Controllers.init();
  MFD.init();
  startMissionClock();
  gameLoop();
});

// --- Mission Clock ---
function startMissionClock() {
  const clockElement = document.getElementById('mission-clock');
  if (!clockElement) return;

  function updateClock() {
    const time = Ship.getTime('mission');
    clockElement.textContent = `Operation Time: ${time}`;
  }

  updateClock();
  setInterval(updateClock, 1000);
}

// --- Main Update Loop ---
function gameLoop() {
  const now = Date.now();
  const dt = (now - lastUpdate) / 1000;

  Ship.updateState(dt);
  Ship.updatePosition();

  MissionSystem.checkObjectives();
  CommSystem.update();
  Display.updateAll();

  lastUpdate = now;
  requestAnimationFrame(gameLoop);
}