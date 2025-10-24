// js/controllers.js
import { Ship } from './models.js';
import { Display } from './views.js';
import { MFD } from './mfd.js';

// ======================================================
// CONTROLLERS – USER INPUT HANDLING
// ======================================================
export const Controllers = {
  init() {
    this.bindDisplayButtons();
    this.bindKeyboard();
  },

  // -----------------------------------------------
  // Display selector buttons (External / Helm / Nav / etc.)
  // -----------------------------------------------
  bindDisplayButtons() {
    document.querySelectorAll('#display-selector button').forEach(btn => {
      btn.onclick = () => {
        const mode = btn.id.replace('btn-', '');
        Ship.setDisplayMode(mode);
        Display.updateAll();

        // Reset the MFD when changing stations
        if (mode === 'helm') MFD.setPage(HelmPage);
        else if (mode === 'nav') MFD.setPage(NavPage);
        else if (mode === 'comms') MFD.setPage(CommsPage);
        else MFD.setPage(HelmPage); // default
      };
    });
  },

  // -----------------------------------------------
  // Keyboard flight-style controls
  // -----------------------------------------------
  bindKeyboard() {
    document.addEventListener('keydown', e => {
      switch (e.key.toLowerCase()) {
        case 'q': Ship.adjustDepth(-100); break;     // Ascend
        case 'e': Ship.adjustDepth(100); break;      // Descend
        case 'z': Ship.adjustHeading(-10); break;    // Yaw left
        case 'x': Ship.adjustHeading(10); break;     // Yaw right
        case '=': Ship.adjustSpeed(5); break;        // Throttle up
        case '-': Ship.adjustSpeed(-5); break;       // Throttle down
        case 'l': Ship.toggleLights(); break;        // Toggle lights
        case 's': Ship.toggleSonar(); break;         // Toggle sonar
      }
      Display.updateAll();
    });
  }
};

// Import after declaration to avoid circular import conflicts
import { HelmPage, NavPage, CommsPage } from './mfd.js';