// js/mfd.js
import { Ship, WaypointSystem, OperationsSystem } from './models.js';
import { Display } from './views.js';
import { CONFIG, Utils } from './constants.js';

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

    // Handle all MFD panel buttons (F keys and keypad)
    document.querySelectorAll('#mfd-panel button').forEach(btn => {
      const identity = btn.dataset.key || btn.textContent.trim();
      btn.onclick = () => this.handleKeyPress(identity);
    });

    this.setPage(HelmMainPage);
  },

  setPage(page) {
    if (this.currentPage?.exit) this.currentPage.exit();
    this.currentPage = page;
    this.inputBuffer = '';
    if (page.enter) page.enter();
  },

  handleKeyPress(key) {
    if (key.startsWith('F')) {
      if (this.currentPage?.handleSoftKey) this.currentPage.handleSoftKey(key);
    } else if (/^[A-Z0-9]$/i.test(key)) {
      this.inputBuffer += key;
      this.currentPage?.updateDisplay?.();
    } else if (key === 'ENT') {
      this.currentPage?.handleInput?.(this.inputBuffer);
    } else if (key === 'CLR') {
      this.inputBuffer = '';
      this.currentPage?.updateDisplay?.();
    } else if (key === 'SPC') {
      this.inputBuffer += ' ';
      this.currentPage?.updateDisplay?.();
    } else if (key === 'BCK') {
      this.inputBuffer = this.inputBuffer.slice(0, -1);
      this.currentPage?.updateDisplay?.();
    } else if (key === '.') {
      this.inputBuffer += '.';
      this.currentPage?.updateDisplay?.();
    } else if (key === '+/-') {
      this.inputBuffer = this.inputBuffer.startsWith('-')
        ? this.inputBuffer.slice(1)
        : '-' + this.inputBuffer;
      this.currentPage?.updateDisplay?.();
    }
  },

  // Soft key utilities
  setSoftKeyLabel(num, text) {
    const key = document.querySelector(`#mfd-panel button[data-key="F${num}"]`);
    if (key) key.textContent = text;
  },

  hideSoftKeys(list) {
    list.forEach(num => {
      const key = document.querySelector(`#mfd-panel button[data-key="F${num}"]`);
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

// ----------------------
// MFD PAGE DEFINITIONS
// ----------------------

export const HelmMainPage = {
  enter() { MFD.hideKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F4': MFD.setPage(SpeedPage); break;
      case 'F5': MFD.setPage(HeadingPage); break;
      case 'F6': MFD.setPage(DepthPage); break;
      case 'F7': MFD.setPage(RangePage); break;
    }
  },
  updateDisplay() {
    MFD.displayLines[0].textContent = 'HELM';
    MFD.displayLines[1].textContent = Ship.getTime?.('utc') ?? '';
    MFD.displayLines[2].textContent = Ship.formatPosition?.() ?? '';
    this.updateSoftKeys();
  },
  updateSoftKeys() {
    MFD.showAllSoftKeys();
    MFD.setSoftKeyLabel(4, 'SPEED');
    MFD.setSoftKeyLabel(5, 'HEADING');
    MFD.setSoftKeyLabel(6, 'DEPTH');
    MFD.setSoftKeyLabel(7, 'RANGE');
    MFD.hideSoftKeys([1, 2, 3, 8, 9]);
  },
  exit() {}
};

export const SpeedPage = {
  enter() { MFD.showKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F2': Ship.adjustSpeed(5); break;
      case 'F5': MFD.setPage(HelmMainPage); break;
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
    } else {
      MFD.scrollDisplay(`ERR: ${CONFIG.SPEED.MIN}-${CONFIG.SPEED.MAX}`);
    }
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
    MFD.setSoftKeyLabel(5, 'SPEED');
    MFD.setSoftKeyLabel(8, '↓');
    MFD.hideSoftKeys([1, 3, 4, 6, 7, 9]);
  },
  exit() { MFD.hideKeypads(); }
};

export const HeadingPage = {
  enter() { MFD.showKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F4': Ship.adjustHeading(-10); break;
      case 'F5': MFD.setPage(HelmMainPage); break;
      case 'F6': Ship.adjustHeading(10); break;
    }
    Display.updateAll();
    this.updateDisplay();
  },
  handleInput(input) {
    const v = parseFloat(input);
    if (!isNaN(v) && v >= 0 && v <= 360) {
      Ship.targetHeading = Utils.normalizeHeading(v);
      MFD.scrollDisplay(`HDG ${v}°`);
    } else MFD.scrollDisplay('ERR:0-360');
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
    MFD.setSoftKeyLabel(5, 'HEADING');
    MFD.setSoftKeyLabel(6, '→');
    MFD.hideSoftKeys([1, 2, 3, 7, 8, 9]);
  },
  exit() { MFD.hideKeypads(); }
};

export const DepthPage = {
  enter() { MFD.showKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F2': Ship.adjustDepth(-100); break;
      case 'F5': MFD.setPage(HelmMainPage); break;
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
    } else MFD.scrollDisplay(`ERR:${CONFIG.DEPTH.MIN}-${CONFIG.DEPTH.MAX}`);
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
    MFD.setSoftKeyLabel(5, 'DEPTH');
    MFD.setSoftKeyLabel(8, '↓');
    MFD.hideSoftKeys([1, 3, 4, 6, 7, 9]);
  },
  exit() { MFD.hideKeypads(); }
};

export const RangePage = {
  enter() { MFD.hideKeypads(); this.updateDisplay(); },
  handleSoftKey(key) {
    switch (key) {
      case 'F2': Ship.increaseNDRange?.(); break;
      case 'F5': MFD.setPage(HelmMainPage); break;
      case 'F8': Ship.decreaseNDRange?.(); break;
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
    MFD.setSoftKeyLabel(5, 'RANGE');
    MFD.setSoftKeyLabel(8, '↓');
    MFD.hideSoftKeys([1, 3, 4, 6, 7, 9]);
  },
  exit() {}
};