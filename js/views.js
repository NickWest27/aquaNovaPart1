// js/views.js
import { COLORS } from './constants.js';
import { Ship, WaypointSystem } from './models.js';
import { Utils } from './constants.js';

// ----------------------------
// DISPLAY MANAGER
// ----------------------------
export const Display = {
  screen: null,
  screenContent: null,
  init() {
    this.screen = document.getElementById('main-screen');
    this.screenContent = document.getElementById('main-screen-content');
  },

  updateAll() {
    this.updateScreen();
  },

  updateScreen() {
    if (!this.screen) return;

    this.screen.style.backgroundColor =
      (Ship.displayMode === 'external' && Ship.lights)
        ? '#1a3a52'
        : COLORS.screenBg;

    const renderMethod = this[`render${Ship.displayMode.charAt(0).toUpperCase() + Ship.displayMode.slice(1)}`];
    if (renderMethod) renderMethod.call(this);
  },

  renderHelm() {
    this.screenContent.innerHTML = `
      <div class="helm-display">
        <div class="helm-half">
          <div class="helm-instruments-row">
            <div class="helm-instrument"><canvas id="canvas-speed" width="60" height="300"></canvas></div>
            <div class="helm-instrument"><canvas id="canvas-horizon" width="300" height="300"></canvas></div>
            <div class="helm-instrument"><canvas id="canvas-depth" width="60" height="300"></canvas></div>
          </div>
          <div class="helm-instrument"><canvas id="canvas-heading" width="420" height="60"></canvas></div>
        </div>
        <div class="helm-half">
          <canvas id="canvas-nd" width="400" height="400"></canvas>
        </div>
      </div>
    `;
    Instruments.init();
    Instruments.drawAll();
  },

  renderNav() {
    this.screenContent.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;">
        <canvas id="canvas-nav-nd" width="500" height="500"></canvas>
      </div>
    `;
    NavigationDisplay.drawNavND();
  },

  renderExternal() {
    this.screenContent.innerHTML = `
      <div class="screen-content">
        <p class="screen-title">EXTERNAL VIEW</p>
        <p>Ocean conditions: Normal</p>
      </div>
    `;
  },

  renderEngineering() {
    this.screenContent.innerHTML = `
      <div class="screen-content">
        <h3 class="screen-subtitle">ENGINEERING</h3>
        <p>Hull Integrity: ${Ship.hullIntegrity}%</p>
        <p>Power Systems: ${Ship.power ? 'NOMINAL' : 'OFFLINE'}</p>
        <p>Life Support: ${Ship.lifeSupport ? 'OPTIMAL' : 'CRITICAL'}</p>
      </div>
    `;
  }
};

// ----------------------------
// HELM INSTRUMENTS
// ----------------------------
export const Instruments = {
  init() {
    this.speedCtx = document.getElementById('canvas-speed')?.getContext('2d');
    this.depthCtx = document.getElementById('canvas-depth')?.getContext('2d');
    this.horizonCtx = document.getElementById('canvas-horizon')?.getContext('2d');
    this.headingCtx = document.getElementById('canvas-heading')?.getContext('2d');
    this.ndCtx = document.getElementById('canvas-nd')?.getContext('2d');
  },

  drawAll() {
    this.drawSpeedTape();
    this.drawDepthTape();
    this.drawHorizon();
    this.drawHeadingTape();
    NavigationDisplay.drawHelmND();
  },

  drawSpeedTape() {
    const ctx = this.speedCtx;
    if (!ctx) return;
    this.drawTape(ctx, Ship.speed, Ship.targetSpeed, 30, 5, 6, false, 'kts');
  },

  drawDepthTape() {
    const ctx = this.depthCtx;
    if (!ctx) return;
    this.drawTape(ctx, Ship.depth, Ship.targetDepth, 500, 100, 0.3, true, 'm');
  },

  drawTape(ctx, value, target, range, step, pixelsPerUnit, reverse, unit) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const cy = h / 2;
    ctx.fillStyle = COLORS.screenBg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = COLORS.primaryCyan;
    ctx.fillStyle = COLORS.primaryCyan;
    ctx.font = '14px Courier New';
    ctx.textAlign = 'right';

    for (let v = value - range; v <= value + range; v += step) {
      const offset = (v - value) * pixelsPerUnit * (reverse ? 1 : -1);
      const y = cy + offset;
      if (y > 10 && y < h - 10) {
        ctx.beginPath();
        ctx.moveTo(w - 15, y);
        ctx.lineTo(w - 5, y);
        ctx.stroke();
        if (v % (step * 2) === 0)
          ctx.fillText(v.toFixed(0), w - 18, y + 4);
      }
    }

    // Target bug
    const bugY = cy + (target - value) * pixelsPerUnit * (reverse ? 1 : -1);
    ctx.fillStyle = COLORS.primaryOrange;
    ctx.beginPath();
    ctx.moveTo(5, bugY);
    ctx.lineTo(15, bugY - 5);
    ctx.lineTo(15, bugY + 5);
    ctx.fill();

    // Center box
    ctx.fillStyle = COLORS.secondaryBg;
    ctx.fillRect(0, cy - 18, w, 36);
    ctx.strokeStyle = COLORS.primaryGreen;
    ctx.strokeRect(0, cy - 18, w, 36);

    // Current value
    ctx.fillStyle = COLORS.primaryGreen;
    ctx.font = 'bold 18px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText(value.toFixed(0) + unit, w / 2, cy + 6);
  },

  drawHeadingTape() {
    const ctx = this.headingCtx;
    if (!ctx) return;
    const canvas = ctx.canvas;
    const w = canvas.width, h = canvas.height, centerX = w / 2;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COLORS.screenBg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = COLORS.primaryCyan;
    ctx.fillStyle = COLORS.primaryCyan;
    ctx.font = '14px Courier New';
    ctx.textAlign = 'center';
    ctx.lineWidth = 1;

    const pixelsPerDegree = 3;
    const start = Math.floor((Ship.heading - 60) / 5) * 5;
    const end = Math.ceil((Ship.heading + 60) / 5) * 5;
    const cardinals = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

    for (let deg = start; deg <= end; deg += 5) {
      const displayHeading = Utils.normalizeHeading(deg);
      const x = centerX + (deg - Ship.heading) * pixelsPerDegree;
      if (x > 10 && x < w - 10) {
        const tickHeight = (displayHeading % 10 === 0) ? 20 : 10;
        ctx.beginPath();
        ctx.moveTo(x, h - tickHeight);
        ctx.lineTo(x, h);
        ctx.stroke();
        if (displayHeading % 10 === 0) ctx.fillText(displayHeading, x, h - 25);
        if (cardinals[displayHeading]) ctx.fillText(cardinals[displayHeading], x, h - 40);
      }
    }

    if (Ship.targetHeading !== null) {
      const headingDiff = Utils.shortestAngle(Ship.heading, Ship.targetHeading);
      const bugX = centerX + headingDiff * pixelsPerDegree;
      if (bugX > 0 && bugX < w) {
        ctx.strokeStyle = COLORS.primaryOrange;
        ctx.fillStyle = COLORS.primaryOrange;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bugX, h - 5);
        ctx.lineTo(bugX - 5, h - 15);
        ctx.lineTo(bugX + 5, h - 15);
        ctx.closePath();
        ctx.fill();
        ctx.font = '10px Courier New';
        ctx.fillText(Ship.targetHeading, bugX, h - 18);
      }
    }

    ctx.fillStyle = COLORS.secondaryBg;
    ctx.fillRect(centerX - 30, 5, 60, 30);
    ctx.strokeStyle = COLORS.primaryGreen;
    ctx.lineWidth = 2;
    ctx.strokeRect(centerX - 30, 5, 60, 30);

    ctx.fillStyle = COLORS.primaryGreen;
    ctx.font = 'bold 18px Courier New';
    ctx.fillText(Ship.heading, centerX, 26);

    ctx.beginPath();
    ctx.moveTo(centerX, 35);
    ctx.lineTo(centerX - 5, 42);
    ctx.moveTo(centerX, 35);
    ctx.lineTo(centerX + 5, 42);
    ctx.stroke();
  },

  drawHorizon() {
    const ctx = this.horizonCtx;
    if (!ctx) return;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const pitch = Math.sin(Date.now() / 1500) * 15;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COLORS.horizonSky;
    ctx.fillRect(0, 0, w, cy + pitch);
    ctx.fillStyle = COLORS.horizonWater;
    ctx.fillRect(0, cy + pitch, w, h);
    ctx.strokeStyle = COLORS.primaryCyan;
    ctx.beginPath();
    ctx.moveTo(0, cy + pitch);
    ctx.lineTo(w, cy + pitch);
    ctx.stroke();

    ctx.fillStyle = COLORS.primaryGreen;
    ctx.fillRect(cx - 50, cy - 2, 100, 4);
  }
};

export const NavigationDisplay = {
  drawHelmND() {
    this.draw('canvas-nd', {
      showLabels: true,
      ownshipSize: 'normal',
      enableClick: true,
      headingBoxY: 25,
      padding: 20
    });
  },

  drawNavND() {
    this.draw('canvas-nav-nd', {
      showLabels: true,
      ownshipSize: 'large',
      enableClick: true,
      headingBoxY: 30,
      padding: 30
    });
  },

  draw(canvasId, options = {}) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const centerX = w / 2, centerY = h / 2;
    const radius = Math.min(w, h) / 2 - (options.padding || 20);

    // Clear
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COLORS.screenBg;
    ctx.fillRect(0, 0, w, h);

    // Rotating compass rose (rotates opposite ship heading)
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(-(Ship.heading + 90) * Math.PI / 180);
    this.drawCompassRose(ctx, radius);
    ctx.restore();

    // Static overlays
    this.drawRangeRings(ctx, centerX, centerY, radius, Ship.ndRange);
    this.drawWaypoints(ctx, centerX, centerY, radius, Ship.ndRange, Ship.heading, options.showLabels || false);
    this.drawOwnship(ctx, centerX, centerY, options.ownshipSize || 'normal'); // white hollow triangle
    this.drawHeadingBox(ctx, centerX, centerY, Ship.heading, options.headingBoxY || 25);

    // Info overlays
    this.drawRangeIndicator(ctx, w, h);
    this.drawPositionInfo?.(ctx, w, h);

    // Optional click handler
    if (options.enableClick) {
      canvas.onclick = (e) => this.handleClick?.(e, canvas);
    }
  },

  // ==== PRIMITIVES FROM ORIGINAL ====

  drawCompassRose(ctx, radius) {
    ctx.strokeStyle = COLORS.textWhite;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = COLORS.textWhite;
    ctx.font = '16px Courier New';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let deg = 0; deg < 360; deg += 10) {
      const angle = deg * Math.PI / 180;
      const x1 = Math.cos(angle) * radius;
      const y1 = Math.sin(angle) * radius;
      const tickLength = (deg % 30 === 0) ? 20 : 10;
      const x2 = Math.cos(angle) * (radius - tickLength);
      const y2 = Math.sin(angle) * (radius - tickLength);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  },

  drawOwnship(ctx, centerX, centerY, size) {
    const scale = size === 'large' ? 1.2 : 1;
    ctx.strokeStyle = COLORS.textWhite;    // stroke = white
    ctx.fillStyle = COLORS.screenBg;       // fill = screen bg (hollow look)
    ctx.lineWidth = size === 'large' ? 3 : 2;

    ctx.beginPath();
    ctx.moveTo(centerX, centerY - 12 * scale);
    ctx.lineTo(centerX + 10 * scale, centerY + 12 * scale);
    ctx.lineTo(centerX - 10 * scale, centerY + 12 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },

  drawHeadingBox(ctx, centerX, centerY, heading, boxY) {
    const boxWidth = 70, boxHeight = 35;
    const boxX = centerX - boxWidth / 2;

    ctx.fillStyle = COLORS.secondaryBg;
    ctx.fillRect(boxX, boxY, boxWidth, boxHeight);
    ctx.strokeStyle = COLORS.textWhite;
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX, boxY, boxWidth, boxHeight);

    ctx.fillStyle = COLORS.primaryGreen;
    ctx.font = 'bold 20px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText(heading, centerX, boxY + boxHeight / 2 + 7);

    ctx.strokeStyle = COLORS.textGray;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(centerX, boxY + boxHeight);
    ctx.lineTo(centerX, centerY);
    ctx.stroke();
  },

  drawRangeRings(ctx, cx, cy, r, rangeNm) {
    ctx.strokeStyle = COLORS.textGray;
    ctx.lineWidth = 1;
    const rings = 3;
    for (let i = 1; i <= rings; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (r / rings) * i, 0, Math.PI * 2);
      ctx.stroke();
    }
  },

  drawRangeIndicator(ctx, w, h) {
    ctx.fillStyle = COLORS.textWhite;
    ctx.font = '14px Courier New';
    ctx.textAlign = 'right';
    ctx.fillText(`RNG: ${Ship.ndRange}nm`, w - 20, h - 20);
  },

  drawWaypoints(ctx, centerX, centerY, radius, range, heading, showLabels) {
    if (!WaypointSystem?.getAllWaypointsWithInfo) return;
    ctx.save();
    WaypointSystem.getAllWaypointsWithInfo().forEach(({ waypoint, bearing, distance, isActive }) => {
      if (distance > range) return;
      const angle = (bearing - heading) * Math.PI / 180;
      const distPx = (distance / range) * radius;
      const x = centerX + Math.sin(angle) * distPx;
      const y = centerY - Math.cos(angle) * distPx;

      const color = isActive ? COLORS.primaryGreen : COLORS.textWhite;
      const size = isActive ? 6 : 5;

      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - size);
      ctx.lineTo(x + size, y);
      ctx.lineTo(x, y + size);
      ctx.lineTo(x - size, y);
      ctx.closePath();
      ctx.fill();

      if (showLabels) {
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(waypoint.name, x, y - 10);
      }
    });
    ctx.restore();
  }
};