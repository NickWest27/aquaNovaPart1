// js/mfd.js
import { Ship, WaypointSystem } from './models.js';
import { Display } from './views.js';
import { CONFIG } from './constants.js';

// ======================================================
// MULTI-FUNCTION DISPLAY CONTROLLER
// ======================================================
export const MFD = {
  currentPage: null,
  inputBuffer: '',
  displayLines: [],

  init() {
    this.displayLines = [
      document.getElementById('mfd-line1'),
      document.getElementById('mfd-line2'),
      document.getElementById('mfd-line3')
    ];

    document.querySelectorAll('#mfd-panel button').forEach(btn => {
      const key = btn.dataset.key || btn.textContent.trim();
      btn.onclick = () => this.handleKeyPress(key);
    });

    this.setPage(HelmPage);
  },

  setPage(page) {
    if (this.currentPage?.exit) this.currentPage.exit();
    this.currentPage = page;
    this.inputBuffer = '';
    if (page.enter) page.enter();
  },

  handleKeyPress(key) {
    if (key.startsWith('F')) {
      this.currentPage?.handleSoftKey?.(key);
      return;
    }

    if (/^[A-Z0-9]$/i.test(key)) {
      this.inputBuffer += key;
    } else if (key === 'SPC') this.inputBuffer += ' ';
    else if (key === 'BCK') this.inputBuffer = this.inputBuffer.slice(0, -1);
    else if (key === 'CLR') this.inputBuffer = '';
    else if (key === '.') this.inputBuffer += '.';
    else if (key === '+/-')
      this.inputBuffer = this.inputBuffer.startsWith('-')
        ? this.inputBuffer.slice(1)
        : '-' + this.inputBuffer;
    else if (key === 'ENT') this.currentPage?.handleInput?.(this.inputBuffer);

    this.currentPage?.updateDisplay?.();
  },

  setSoftKeyLabel(num, text) {
    const key = document.querySelector(`#mfd-panel button[data-key="F${num}"]`);
    if (key) key.textContent = text;
  },

  hideSoftKeys(list) {
    list.forEach(n => {
      const key = document.querySelector(`#mfd-panel button[data-key="F${n}"]`);
      if (key) key.style.visibility = 'hidden';
    });
  },

  showAllSoftKeys() {
    for (let i = 1; i <= 9; i++) {
      const key = document.querySelector(`#mfd-panel button[data-key="F${i}"]`);
      if (key) {
        key.style.visibility = 'visible';
        key.textContent = `F${i}`;
      }
    }
  },

  scrollDisplay(text) {
    this.displayLines[2].textContent = this.displayLines[1].textContent;
    this.displayLines[1].textContent = this.displayLines[0].textContent;
    this.displayLines[0].textContent = text;
  },

  showKeypads() {
    document.querySelector('.mfd-number-grid')?.classList.add('active');
    document.querySelector('.mfd-letter-grid')?.classList.add('active');
  },

  hideKeypads() {
    document.querySelector('.mfd-number-grid')?.classList.remove('active');
    document.querySelector('.mfd-letter-grid')?.classList.remove('active');
  }
};

// ======================================================
// PAGE DEFINITIONS
// ======================================================

// ---------- HELM ----------
export const HelmPage = {
  enter() { MFD.hideKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F4': MFD.setPage(SpeedPage); break;
      case 'F5': MFD.setPage(HeadingPage); break;
      case 'F6': MFD.setPage(DepthPage); break;
      case 'F7': MFD.setPage(RangePage); break;
      case 'F8': MFD.setPage(NavPage); break;
    }
  },
  updateDisplay() {
    MFD.displayLines[0].textContent = 'HELM';
    MFD.displayLines[1].textContent = Ship.getTime('utc');
    MFD.displayLines[2].textContent = Ship.formatPosition();
    this.updateSoftKeys();
  },
  updateSoftKeys() {
    MFD.showAllSoftKeys();
    MFD.setSoftKeyLabel(4, 'SPD');
    MFD.setSoftKeyLabel(5, 'HDG');
    MFD.setSoftKeyLabel(6, 'DEP');
    MFD.setSoftKeyLabel(7, 'RNG');
    MFD.setSoftKeyLabel(8, 'NAV');
    MFD.hideSoftKeys([1, 2, 3, 9]);
  },
  exit() {}
};

// ---------- SPEED ----------
export const SpeedPage = {
  enter() { MFD.showKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F2': Ship.adjustSpeed(5); break;
      case 'F5': MFD.setPage(HelmPage); break;
      case 'F8': Ship.adjustSpeed(-5); break;
    }
    Display.updateAll();
    this.updateDisplay();
  },
  handleInput(input) {
    const v = parseFloat(input);
    if (!isNaN(v) && v >= CONFIG.SPEED.MIN && v <= CONFIG.SPEED.MAX) {
      Ship.targetSpeed = v;
      MFD.scrollDisplay(`SPD SET ${v}`);
    } else MFD.scrollDisplay(`ERR ${CONFIG.SPEED.MIN}-${CONFIG.SPEED.MAX}`);
    MFD.inputBuffer = '';
    this.updateDisplay();
  },
  updateDisplay() {
    MFD.displayLines[0].textContent = 'SPEED';
    MFD.displayLines[1].textContent = `${Ship.speed} → ${Ship.targetSpeed}`;
    MFD.displayLines[2].textContent = MFD.inputBuffer ? `> ${MFD.inputBuffer}` : '> ENT SPD';
    this.updateSoftKeys();
  },
  updateSoftKeys() {
    MFD.showAllSoftKeys();
    MFD.setSoftKeyLabel(2, '↑');
    MFD.setSoftKeyLabel(5, 'SPD');
    MFD.setSoftKeyLabel(8, '↓');
    MFD.hideSoftKeys([1, 3, 4, 6, 7, 9]);
  },
  exit() { MFD.hideKeypads(); }
};

// ---------- HEADING ----------
export const HeadingPage = {
  enter() { MFD.showKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F4': Ship.adjustHeading(-10); break;
      case 'F5': MFD.setPage(HelmPage); break;
      case 'F6': Ship.adjustHeading(10); break;
    }
    Display.updateAll();
    this.updateDisplay();
  },
  handleInput(input) {
    const v = parseFloat(input);
    if (!isNaN(v) && v >= 0 && v <= 360) {
      Ship.targetHeading = v;
      MFD.scrollDisplay(`HDG ${v}°`);
    } else MFD.scrollDisplay('ERR 0–360');
    MFD.inputBuffer = '';
    this.updateDisplay();
  },
  updateDisplay() {
    MFD.displayLines[0].textContent = 'HEADING';
    MFD.displayLines[1].textContent = `${Ship.heading}° → ${Ship.targetHeading}°`;
    MFD.displayLines[2].textContent = MFD.inputBuffer ? `> ${MFD.inputBuffer}` : '> ENT HDG';
    this.updateSoftKeys();
  },
  updateSoftKeys() {
    MFD.showAllSoftKeys();
    MFD.setSoftKeyLabel(4, '←');
    MFD.setSoftKeyLabel(5, 'HDG');
    MFD.setSoftKeyLabel(6, '→');
    MFD.hideSoftKeys([1, 2, 3, 7, 8, 9]);
  },
  exit() { MFD.hideKeypads(); }
};

// ---------- DEPTH ----------
export const DepthPage = {
  enter() { MFD.showKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F2': Ship.adjustDepth(-100); break;
      case 'F5': MFD.setPage(HelmPage); break;
      case 'F8': Ship.adjustDepth(100); break;
    }
    Display.updateAll();
    this.updateDisplay();
  },
  handleInput(input) {
    const v = parseFloat(input);
    if (!isNaN(v) && v >= CONFIG.DEPTH.MIN && v <= CONFIG.DEPTH.MAX) {
      Ship.targetDepth = v;
      MFD.scrollDisplay(`DEP ${v}m`);
    } else MFD.scrollDisplay(`ERR ${CONFIG.DEPTH.MIN}-${CONFIG.DEPTH.MAX}`);
    MFD.inputBuffer = '';
    this.updateDisplay();
  },
  updateDisplay() {
    MFD.displayLines[0].textContent = 'DEPTH';
    MFD.displayLines[1].textContent = `${Ship.depth}m → ${Ship.targetDepth}m`;
    MFD.displayLines[2].textContent = MFD.inputBuffer ? `> ${MFD.inputBuffer}` : '> ENT DEP';
    this.updateSoftKeys();
  },
  updateSoftKeys() {
    MFD.showAllSoftKeys();
    MFD.setSoftKeyLabel(2, '↑');
    MFD.setSoftKeyLabel(5, 'DEP');
    MFD.setSoftKeyLabel(8, '↓');
    MFD.hideSoftKeys([1, 3, 4, 6, 7, 9]);
  },
  exit() { MFD.hideKeypads(); }
};

// ---------- RANGE ----------
export const RangePage = {
  enter() { MFD.hideKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F2': Ship.increaseNDRange(); break;
      case 'F5': MFD.setPage(HelmPage); break;
      case 'F8': Ship.decreaseNDRange(); break;
    }
    Display.updateAll();
    this.updateDisplay();
  },
  updateDisplay() {
    MFD.displayLines[0].textContent = 'ND RANGE';
    MFD.displayLines[1].textContent = `${Ship.ndRange} nm`;
    MFD.displayLines[2].textContent = 'USE ↑ / ↓';
    this.updateSoftKeys();
  },
  updateSoftKeys() {
    MFD.showAllSoftKeys();
    MFD.setSoftKeyLabel(2, '↑');
    MFD.setSoftKeyLabel(5, 'RNG');
    MFD.setSoftKeyLabel(8, '↓');
    MFD.hideSoftKeys([1, 3, 4, 6, 7, 9]);
  },
  exit() {}
};

// ---------- NAVIGATION ----------
export const NavPage = {
  enter() { MFD.hideKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F4': MFD.setPage(WptPage); break;
      case 'F5': MFD.setPage(HelmPage); break;
    }
  },
  updateDisplay() {
    MFD.displayLines[0].textContent = 'NAVIGATION';
    MFD.displayLines[1].textContent = `${WaypointSystem.waypoints.length} WAYPOINTS`;
    MFD.displayLines[2].textContent = 'F4: ADD WPT';
    this.updateSoftKeys();
  },
  updateSoftKeys() {
    MFD.showAllSoftKeys();
    MFD.setSoftKeyLabel(4, 'WPT');
    MFD.setSoftKeyLabel(5, 'BACK');
    MFD.hideSoftKeys([1, 2, 3, 6, 7, 8, 9]);
  },
  exit() {}
};

// ---------- WAYPOINT ----------
export const WptPage = {
  enter() {
    this.clickMode = true;
    MFD.showKeypads();
    MFD.scrollDisplay('CLICK ND TO ADD WAYPOINT');
    this.updateDisplay();
  },
  handleSoftKey(key) {
    if (key === 'F5') MFD.setPage(NavPage);
  },
  handleInput(input) {
    // Optional manual entry mode (not used in original)
    MFD.scrollDisplay(`INPUT IGNORED: CLICK ND`);
  },
  updateDisplay() {
    MFD.displayLines[0].textContent = 'WAYPOINT MODE';
    MFD.displayLines[1].textContent = `${WaypointSystem.waypoints.length} WPT`;
    MFD.displayLines[2].textContent = MFD.inputBuffer ? `> ${MFD.inputBuffer}` : '> CLICK ND';
    this.updateSoftKeys();
  },
  updateSoftKeys() {
    MFD.showAllSoftKeys();
    MFD.setSoftKeyLabel(5, 'BACK');
    MFD.hideSoftKeys([1, 2, 3, 4, 6, 7, 8, 9]);
  },
  exit() {
    this.clickMode = false;
    MFD.hideKeypads();
  }
};

// ---------- COMMS ----------
export const CommsPage = {
  enter() { MFD.hideKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    if (key === 'F5') MFD.setPage(HelmPage);
  },
  updateDisplay() {
    MFD.displayLines[0].textContent = 'COMMS';
    MFD.displayLines[1].textContent = 'Signal ONLINE';
    MFD.displayLines[2].textContent = 'F5: BACK';
    this.updateSoftKeys();
  },
  updateSoftKeys() {
    MFD.showAllSoftKeys();
    MFD.setSoftKeyLabel(5, 'BACK');
    MFD.hideSoftKeys([1, 2, 3, 4, 6, 7, 8, 9]);
  },
  exit() { MFD.hideKeypads(); }
};