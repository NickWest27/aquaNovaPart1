// js/views.js
import { COLORS } from './constants.js';
import { Ship, WaypointSystem } from './models.js';
import { Utils } from './constants.js';

// ======================================================
// DISPLAY MANAGER
// ======================================================
export const Display = {
  screen: null,
  screenContent: null,

  init() {
    this.screen = document.getElementById('main-screen');
    this.screenContent = document.getElementById('main-screen-content');
  },

  updateAll() {
    this.updateScreen();
    this.updateButtons();
  },

  updateScreen() {
    if (!this.screen) return;

    this.screen.style.backgroundColor =
      (Ship.displayMode === 'external' && Ship.lights)
        ? '#1a3a52'
        : COLORS.screenBg;

    const methodName = `render${Ship.displayMode.charAt(0).toUpperCase() + Ship.displayMode.slice(1)}`;
    const method = this[methodName];
    if (method) method.call(this);
  },

  updateButtons() {
    document.querySelectorAll('#display-selector button').forEach(b => b.classList.remove('active'));
    const activeBtn = document.getElementById(`btn-${Ship.displayMode}`);
    if (activeBtn) activeBtn.classList.add('active');
  },

  // ========== VIEW RENDERING METHODS ==========

  renderExternal() {
    this.screenContent.innerHTML = `
      <div class="screen-content">
        <p class="screen-title">EXTERNAL VIEW</p>
        <p>Ocean conditions: Normal</p>
      </div>`;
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
      <div style="display:flex;gap:10px;height:100%;">
        <div style="width:30%;background-color:${COLORS.screenBg};border:2px solid ${COLORS.primaryCyan};padding:10px;">
          <div id="fmc-content" style="font-family:'Courier New',monospace;font-size:12px;color:${COLORS.primaryCyan};line-height:1.4;overflow-y:auto;"></div>
        </div>
        <div style="flex:1;display:flex;justify-content:center;align-items:center;">
          <canvas id="canvas-nav-nd" width="500" height="500"></canvas>
        </div>
      </div>
    `;
    NavigationDisplay.drawNavND();
  },

  renderComms() {
    this.screenContent.innerHTML = `
      <div class="screen-content">
        <h3 class="screen-subtitle">COMMUNICATIONS</h3>
        <p>Signal Strength: ${Ship.radio ? 'ONLINE' : 'OFFLINE'}</p>
        <p>Encryption: AES-2048</p>
        <p>Satellites in Range: ${Math.floor(Math.random() * 8) + 3}</p>
      </div>`;
  },

  renderSensors() {
    this.screenContent.innerHTML = `
      <div class="screen-content">
        <h3 class="screen-subtitle">SENSORS</h3>
        <p>Sonar: ${Ship.sonar ? 'SCANNING' : 'STANDBY'}</p>
        <p>[Detailed sensor systems – To be implemented]</p>
      </div>`;
  },

  renderEngineering() {
    this.screenContent.innerHTML = `
      <div class="screen-content">
        <h3 class="screen-subtitle">ENGINEERING</h3>
        <p>Hull Integrity: ${Ship.hullIntegrity}%</p>
        <p>Power Systems: ${Ship.power ? 'NOMINAL' : 'OFFLINE'}</p>
        <p>Life Support: ${Ship.lifeSupport ? 'OPTIMAL' : 'CRITICAL'}</p>
      </div>`;
  }
};

// ======================================================
// HELM INSTRUMENTS
// ======================================================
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

  drawTape(ctx, value, target, range, step, pixelsPerUnit, reverse, unit) {
    if (!ctx) return;
    const w = ctx.canvas.width, h = ctx.canvas.height, cy = h / 2;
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

    const bugY = cy + (target - value) * pixelsPerUnit * (reverse ? 1 : -1);
    ctx.fillStyle = COLORS.primaryOrange;
    ctx.beginPath();
    ctx.moveTo(5, bugY);
    ctx.lineTo(15, bugY - 5);
    ctx.lineTo(15, bugY + 5);
    ctx.fill();

    ctx.fillStyle = COLORS.secondaryBg;
    ctx.fillRect(0, cy - 18, w, 36);
    ctx.strokeStyle = COLORS.primaryGreen;
    ctx.strokeRect(0, cy - 18, w, 36);

    ctx.fillStyle = COLORS.primaryGreen;
    ctx.font = 'bold 18px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText(value.toFixed(0) + unit, w / 2, cy + 6);
  },

  drawSpeedTape() {
    this.drawTape(this.speedCtx, Ship.speed, Ship.targetSpeed, 30, 5, 6, false, 'kts');
  },

  drawDepthTape() {
    this.drawTape(this.depthCtx, Ship.depth, Ship.targetDepth, 500, 100, 0.3, true, 'm');
  },

  drawHeadingTape() {
    const ctx = this.headingCtx;
    if (!ctx) return;
    const w = ctx.canvas.width, h = ctx.canvas.height, cx = w / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COLORS.screenBg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = COLORS.primaryCyan;
    ctx.fillStyle = COLORS.primaryCyan;
    ctx.font = '14px Courier New';
    ctx.textAlign = 'center';

    const pixelsPerDeg = 3;
    const start = Math.floor((Ship.heading - 60) / 5) * 5;
    const end = Math.ceil((Ship.heading + 60) / 5) * 5;
    const cardinals = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

    for (let deg = start; deg <= end; deg += 5) {
      const displayHeading = Utils.normalizeHeading(deg);
      const x = cx + (deg - Ship.heading) * pixelsPerDeg;
      if (x > 10 && x < w - 10) {
        const tick = displayHeading % 10 === 0 ? 20 : 10;
        ctx.beginPath();
        ctx.moveTo(x, h - tick);
        ctx.lineTo(x, h);
        ctx.stroke();
        if (displayHeading % 10 === 0) ctx.fillText(displayHeading, x, h - 25);
        if (cardinals[displayHeading]) ctx.fillText(cardinals[displayHeading], x, h - 40);
      }
    }

    if (Ship.targetHeading != null) {
      const diff = Utils.shortestAngle(Ship.heading, Ship.targetHeading);
      const bugX = cx + diff * pixelsPerDeg;
      ctx.strokeStyle = COLORS.primaryOrange;
      ctx.fillStyle = COLORS.primaryOrange;
      ctx.beginPath();
      ctx.moveTo(bugX, h - 5);
      ctx.lineTo(bugX - 5, h - 15);
      ctx.lineTo(bugX + 5, h - 15);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = COLORS.secondaryBg;
    ctx.fillRect(cx - 30, 5, 60, 30);
    ctx.strokeStyle = COLORS.primaryGreen;
    ctx.strokeRect(cx - 30, 5, 60, 30);
    ctx.fillStyle = COLORS.primaryGreen;
    ctx.font = 'bold 18px Courier New';
    ctx.fillText(Ship.heading, cx, 26);
  },

    drawHorizon() {
    const ctx = this.horizonCtx;
    if (!ctx) return;
    const w = ctx.canvas.width, h = ctx.canvas.height;
    const cx = w / 2, cy = h / 2;

    // Get realistic ship motion
    const pitch = Ship.pitch || 0; // degrees nose up/down
    const roll = Ship.roll || 0;   // degrees left/right bank

    // Scale pitch into pixels (e.g., 2 px per degree)
    const pitchOffset = pitch * 2;

    ctx.clearRect(0, 0, w, h);

    // Save state and transform to simulate roll
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((roll * Math.PI) / 180);

    // Draw sky and water layers relative to pitch, correctly aligned
    // Gradient for sky
    const skyGrad = ctx.createLinearGradient(0, -h, 0, pitchOffset);
    skyGrad.addColorStop(0, '#004a99');
    skyGrad.addColorStop(1, COLORS.horizonSky);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-w, -h, w * 2, pitchOffset + h);

    // Gradient for water
    const seaGrad = ctx.createLinearGradient(0, pitchOffset, 0, h);
    seaGrad.addColorStop(0, COLORS.horizonWater);
    seaGrad.addColorStop(1, '#2b1a0f');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(-w, pitchOffset, w * 2, h - pitchOffset);

    // Draw horizon line
    ctx.strokeStyle = COLORS.primaryCyan;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w, pitchOffset);
    ctx.lineTo(w, pitchOffset);
    ctx.stroke();

    // Draw pitch ladder every 10 degrees
    ctx.strokeStyle = COLORS.primaryGreen;
    ctx.fillStyle = COLORS.primaryGreen;
    ctx.font = '12px Courier New';
    ctx.textAlign = 'center';
    for (let i = -30; i <= 30; i += 10) {
        if (i === 0) continue;
        const y = pitchOffset - i * 4;
        ctx.beginPath();
        ctx.moveTo(-25, y);
        ctx.lineTo(25, y);
        ctx.stroke();
        ctx.fillText(`${i > 0 ? '+' : ''}${i}°`, 0, y - 5);
    }

    ctx.restore();

    // Fixed reticle (never rotates)
    ctx.strokeStyle = COLORS.primaryGreen;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 25, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.moveTo(cx + 8, cy);
    ctx.lineTo(cx + 25, cy);
    ctx.stroke();
    }
};

// ======================================================
// NAVIGATION DISPLAY (FULLY RESTORED)
// ======================================================
export const NavigationDisplay = {
  drawHelmND() {
    this.draw('canvas-nd', { showLabels: true, enableClick: false, headingBoxY: 25, padding: 20 });
  },

  drawNavND() {
    this.draw('canvas-nav-nd', { showLabels: true, enableClick: true, headingBoxY: 30, padding: 30 });
  },

  draw(canvasId, options = {}) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const cx = w / 2, cy = h / 2;
    const radius = Math.min(w, h) / 2 - (options.padding || 20);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COLORS.screenBg;
    ctx.fillRect(0, 0, w, h);

    // Compass rose (track-up, rotates with heading)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-(Ship.heading + 90) * Math.PI / 180);
    this.drawCompassRose(ctx, radius);
    ctx.restore();

    this.drawRangeRings(ctx, cx, cy, radius, Ship.ndRange);
    this.drawWaypoints(ctx, cx, cy, radius, Ship.ndRange, Ship.heading, options.showLabels);
    this.drawOwnship(ctx, cx, cy);
    this.drawHeadingBox(ctx, cx, cy, Ship.heading, options.headingBoxY);
    this.drawRangeIndicator(ctx, w, h);
    this.drawPositionInfo(ctx, w, h);

    if (options.enableClick) {
      canvas.onclick = e => this.handleClick(e, canvas, cx, cy, radius);
    }
  },

    handleClick(e, canvas, cx, cy, r) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - cx;
    const y = e.clientY - rect.top - cy;

    // Convert canvas click to range and bearing
    const angle = Math.atan2(y, x);
    const distance = Math.sqrt(x ** 2 + y ** 2);
    const rangeNm = (distance / r) * Ship.ndRange;
    const bearing = (angle * 180 / Math.PI + 90 + Ship.heading + 360) % 360;

    const latRad = Ship.lat * Math.PI / 180;
    const deltaLat = (rangeNm / 60) * Math.cos(bearing * Math.PI / 180);
    const deltaLon = (rangeNm / 60) * Math.sin(bearing * Math.PI / 180) / Math.cos(latRad);
    const newLat = Ship.lat + deltaLat;
    const newLon = Ship.lon + deltaLon;

    // Check if click is near an existing waypoint
    const nearbyWp = WaypointSystem.selectClosest(newLat, newLon, 0.3); // 0.3 nm tolerance

    if (nearbyWp) {
        // Select existing waypoint
        WaypointSystem.activeWaypointId = nearbyWp.id;
        console.log(`Selected waypoint: ${nearbyWp.name}`);
    } else {
        // Create a new waypoint
        const wp = WaypointSystem.createWaypoint(null, newLat, newLon, Ship.depth);
        console.log(`Created new waypoint: ${wp.name}`);
    }

    Display.updateAll();
    },

  drawCompassRose(ctx, r) {
    ctx.strokeStyle = COLORS.textWhite;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    for (let deg = 0; deg < 360; deg += 10) {
      const angle = deg * Math.PI / 180;
      const tick = deg % 30 === 0 ? 20 : 10;
      const x1 = Math.cos(angle) * r;
      const y1 = Math.sin(angle) * r;
      const x2 = Math.cos(angle) * (r - tick);
      const y2 = Math.sin(angle) * (r - tick);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    const cardinals = ['N', 'E', 'S', 'W'];
    ctx.font = 'bold 20px Arial';
    cardinals.forEach((dir, i) => {
      const angle = (i * 90) * Math.PI / 180;
      const x = Math.cos(angle) * (r - 40);
      const y = Math.sin(angle) * (r - 40);
      ctx.fillStyle = COLORS.textWhite;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dir, x, y);
    });
  },

  drawOwnship(ctx, cx, cy) {
    ctx.strokeStyle = COLORS.textWhite;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx + 10, cy + 12);
    ctx.lineTo(cx - 10, cy + 12);
    ctx.closePath();
    ctx.stroke();
  },

  drawRangeRings(ctx, cx, cy, r, rangeNm) {
    ctx.strokeStyle = COLORS.textGray;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    for (let i = 1; i <= 3; i++) {
      const rr = (i / 3) * r;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
      const labelRange = Math.round((i / 3) * rangeNm);
      ctx.fillStyle = COLORS.textGray;
      ctx.font = '10px Courier New';
      ctx.textAlign = 'left';
      ctx.fillText(`${labelRange}nm`, cx + rr + 5, cy + 3);
    }
    ctx.setLineDash([]);
  },

  drawHeadingBox(ctx, cx, cy, heading, boxY) {
    const bw = 70, bh = 35, bx = cx - bw / 2;
    ctx.fillStyle = COLORS.secondaryBg;
    ctx.fillRect(bx, boxY, bw, bh);
    ctx.strokeStyle = COLORS.textWhite;
    ctx.strokeRect(bx, boxY, bw, bh);
    ctx.fillStyle = COLORS.primaryGreen;
    ctx.font = 'bold 20px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText(heading, cx, boxY + bh / 2 + 7);
  },

  drawRangeIndicator(ctx, w, h) {
    ctx.fillStyle = COLORS.textWhite;
    ctx.font = '14px Courier New';
    ctx.textAlign = 'right';
    ctx.fillText(`RNG: ${Ship.ndRange}nm`, w - 20, h - 20);
  },

  drawPositionInfo(ctx, w, h) {
    ctx.fillStyle = COLORS.primaryCyan;
    ctx.font = '12px Courier New';
    ctx.textAlign = 'left';
    ctx.fillText(Ship.formatPosition(), 20, h - 20);
  },

  drawWaypoints(ctx, cx, cy, r, range, heading, showLabels) {
    if (!WaypointSystem.waypoints.length) return;

    WaypointSystem.waypoints.forEach(wp => {
      const { bearing, distance } =
        WaypointSystem.calculateBearingDistance(Ship.lat, Ship.lon, wp.lat, wp.lon);
      if (distance > range) return;
      const angle = (bearing - heading) * Math.PI / 180;
      const distPx = (distance / range) * r;
      const x = cx + Math.sin(angle) * distPx;
      const y = cy - Math.cos(angle) * distPx;

      // Bearing line
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
      ctx.strokeStyle = COLORS.textGray;
      ctx.setLineDash([3, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = wp.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const s = 6;
      switch (wp.category) {
        case 'CONTROL':
          ctx.moveTo(x, y - s);
          ctx.lineTo(x + s, y + s);
          ctx.lineTo(x - s, y + s);
          break;
        case 'RESEARCH':
          ctx.arc(x, y, s, 0, Math.PI * 2);
          break;
        default:
          ctx.moveTo(x - s, y - s);
          ctx.lineTo(x + s, y - s);
          ctx.lineTo(x, y + s);
      }
      ctx.closePath();
      ctx.stroke();

      if (wp.id === WaypointSystem.activeWaypointId) {
        ctx.strokeStyle = COLORS.primaryGreen;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (showLabels) {
        const label = `${wp.name} ${bearing}° / ${distance}nm`;
        ctx.font = '10px Courier New';
        ctx.fillStyle = COLORS.textWhite;
        ctx.textAlign = 'center';
        ctx.fillText(label, x, y - 12);
      }
    });
  }
};