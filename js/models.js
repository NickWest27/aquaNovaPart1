// js/models.js
import { CONFIG, COLORS, Utils, OPERATIONS } from './constants.js';

// ======================================================
// SHIP MODEL
// ======================================================
export const Ship = {
  speed: 15,
  heading: 270,
  depth: 1000,
  hullIntegrity: 100,
  power: true,
  lifeSupport: true,
  lights: false,
  sonar: false,
  radio: true,
  displayMode: 'helm',

  previousSpeed: 15,
  previousDepth: 1000,
  previousHeading: 270,
  speedRate: 0,
  depthRate: 0,
  headingRate: 0,

  targetSpeed: 15,
  targetDepth: 1000,
  targetHeading: 270,

  lat: 33.7,
  lon: -118.5,
  lastPositionUpdate: Date.now(),

  ndRange: 10,
  ndRangeOptions: CONFIG.ND_RANGES,
  missionStartTime: Date.now(),

  adjustSpeed(delta) {
    this.targetSpeed = Utils.clamp(this.targetSpeed + delta, CONFIG.SPEED.MIN, CONFIG.SPEED.MAX);
  },

  adjustDepth(delta) {
    this.targetDepth = Utils.clamp(this.targetDepth + delta, CONFIG.DEPTH.MIN, CONFIG.DEPTH.MAX);
  },

  adjustHeading(delta) {
    this.targetHeading = Utils.normalizeHeading(this.targetHeading + delta);
  },

  increaseNDRange() {
    const i = this.ndRangeOptions.indexOf(this.ndRange);
    if (i < this.ndRangeOptions.length - 1) this.ndRange = this.ndRangeOptions[i + 1];
  },

  decreaseNDRange() {
    const i = this.ndRangeOptions.indexOf(this.ndRange);
    if (i > 0) this.ndRange = this.ndRangeOptions[i - 1];
  },

  toggleLights() { this.lights = !this.lights; },
  toggleSonar() { this.sonar = !this.sonar; },
  setDisplayMode(mode) { this.displayMode = mode; },

  updateRates(dt) {
    this.speedRate = (this.speed - this.previousSpeed) / dt;
    this.depthRate = (this.depth - this.previousDepth) / dt;
    this.headingRate = (this.heading - this.previousHeading) / dt;
    this.previousSpeed = this.speed;
    this.previousDepth = this.depth;
    this.previousHeading = this.heading;
  },

    updateState(dt) {
    // Store previous for rate calculation
    const prevSpeed = this.speed;
    const prevDepth = this.depth;
    const prevHeading = this.heading;

    const updates = [
        { current: 'speed', target: 'targetSpeed', maxRate: CONFIG.SPEED.MAX_RATE, min: CONFIG.SPEED.MIN, max: CONFIG.SPEED.MAX },
        { current: 'depth', target: 'targetDepth', maxRate: CONFIG.DEPTH.MAX_RATE, min: CONFIG.DEPTH.MIN, max: CONFIG.DEPTH.MAX }
    ];

    updates.forEach(({ current, target, maxRate, min, max }) => {
        const diff = this[target] - this[current];
        const step = Math.sign(diff) * Math.min(Math.abs(diff), maxRate * dt);
        this[current] = Math.round(Utils.clamp(this[current] + step, min, max));
    });

    const diff = Utils.shortestAngle(this.heading, this.targetHeading);
    const step = Math.sign(diff) * Math.min(Math.abs(diff), CONFIG.HEADING.MAX_RATE * dt);
    this.heading = Utils.normalizeHeading(Math.round(this.heading + step));

    // Calculate rates
    this.speedRate = (this.speed - prevSpeed) / dt;
    this.depthRate = (this.depth - prevDepth) / dt;
    this.headingRate = (this.heading - prevHeading) / dt;

    if (this.depth > CONFIG.DEPTH.CRUSH) {
        this.hullIntegrity = Math.max(0, this.hullIntegrity - 10 * dt);
    }
    },

  updatePosition() {
    const now = Date.now();
    const deltaTime = (now - this.lastPositionUpdate) / 1000;
    this.lastPositionUpdate = now;

    const distanceNm = (this.speed * deltaTime) / 3600;
    const headingRad = this.heading * Math.PI / 180;

    const deltaLat = (distanceNm / 60) * Math.cos(headingRad);
    const deltaLon = (distanceNm / 60) * Math.sin(headingRad) / Math.cos(this.lat * Math.PI / 180);

    this.lat = Utils.clamp(this.lat + deltaLat, -90, 90);
    this.lon = ((this.lon + deltaLon + 540) % 360) - 180;
  },

  formatPosition() {
    const latDir = this.lat >= 0 ? 'N' : 'S';
    const lonDir = this.lon >= 0 ? 'E' : 'W';
    return `${latDir}${Math.abs(this.lat).toFixed(4)} ${lonDir}${Math.abs(this.lon).toFixed(4)}`;
  },

  getTime(type = 'local', includeDate = false) {
    const now = new Date();
    if (type === 'utc') {
      const utcTime = [now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds()]
        .map(n => String(n).padStart(2, '0')).join(':');
      return includeDate ? `${now.toISOString().split('T')[0]} ${utcTime} UTC` : `${utcTime} UTC`;
    } else if (type === 'mission') {
      const elapsed = now - this.missionStartTime;
      const hours = Math.floor(elapsed / 3600000);
      const minutes = Math.floor((elapsed % 3600000) / 60000);
      const seconds = Math.floor((elapsed % 60000) / 1000);
      return [hours, minutes, seconds].map(n => String(n).padStart(2, '0')).join(':');
    }
    const localTime = [now.getHours(), now.getMinutes(), now.getSeconds()]
      .map(n => String(n).padStart(2, '0')).join(':');
    return includeDate ? `${now.toLocaleDateString()} ${localTime}` : localTime;
  }
};

// ======================================================
// COMMUNICATIONS SYSTEM
// ======================================================
export const CommSystem = {
  Mode: 'SATELLITE',
  satellites: 12,
  encryption: 'AES-2048',
  dataRate: 'HIGH',
  latency: 0.5,
  signalStrength: 90,
  bandwidth: 100,
  interference: 30,
  messages: [],
  unreadCount: 0,

  update() {
    const depthFactor = Math.max(0, 1 - (Ship.depth / 3000));
    this.satellites = Math.floor(3 + Math.random() * 5 * depthFactor);
    const base = 85 + Math.random() * 15;
    const penalty = (Ship.depth / 2400) * 40;
    this.signalStrength = Math.max(0, Math.min(100, Math.round(base - penalty)));
  },

  receiveMessage(msg) {
    this.messages.unshift({ ...msg, read: false, id: Date.now() + Math.random() });
    this.unreadCount++;
  }
};

// ======================================================
// MISSION / OPERATIONS SYSTEM
// ======================================================
export const MissionSystem = {
  activeMission: null,
  availableMissions: [],
  completedMissions: [],
  missionLog: [],

  init() {
    Object.values(OPERATIONS).forEach(op => {
      if (op.status === 'available') this.availableMissions.push(op);
    });
  },

  startMission(id) {
    const mission = OPERATIONS[id];
    if (!mission) return false;
    this.activeMission = { ...mission, startTime: Date.now(), status: 'active' };
    this.logEvent(`Mission started: ${mission.name}`);
    return true;
  },

  checkObjectives() {
    if (!this.activeMission) return;
    const mission = this.activeMission;
    let allComplete = true;

    mission.tasks.primary.forEach(t => {
      if (t.completed) return;
      if (t.type === 'depth' && Ship.depth >= t.target) {
        t.completed = true;
        this.logEvent(`Objective complete: ${t.desc}`);
      }
      if (!t.completed) allComplete = false;
    });

    if (allComplete) this.completeMission();
  },

  completeMission() {
    if (!this.activeMission) return;
    const m = this.activeMission;
    m.status = 'completed';
    m.endTime = Date.now();
    this.completedMissions.push(m);
    this.logEvent(`Mission complete: ${m.name}`);
    this.activeMission = null;
  },

  logEvent(message) {
    this.missionLog.push({ timestamp: Date.now(), message });
  }
};

// ======================================================
// WAYPOINT SYSTEM
// ======================================================
export const WaypointSystem = {
  waypoints: [],
  nextId: 1,
  activeWaypointId: null,

  categories: {
    NAVIGATION: { color: '#ffffff', prefix: 'WPT', types: ['WAYPOINT', 'TURN', 'BOUNDARY'] },
    CONTROL:    { color: '#64ffda', prefix: 'CTL', types: ['HARBOR', 'MARKER', 'HAZARD'] },
    RESEARCH:   { color: '#ffa500', prefix: 'RCH', types: ['SURVEY', 'SAMPLE', 'STATION'] }
  },

  // Create new waypoint
  createWaypoint(name = null, lat, lon, depth = 0, category = 'NAVIGATION') {
    const cat = this.categories[category] || this.categories.NAVIGATION;
    const wpName = name || `${cat.prefix}${String(this.nextId).padStart(3, '0')}`;
    const wp = {
      id: this.nextId++,
      name: wpName,
      lat,
      lon,
      depth,
      color: cat.color,
      category
    };
    this.waypoints.push(wp);
    this.activeWaypointId = wp.id;
    return wp;
  },

  // Select waypoint near click position (for potential future selection logic)
  selectClosest(lat, lon, rangeNm = 0.2) {
    let closest = null;
    let minDist = Infinity;
    for (const wp of this.waypoints) {
      const { distance } = this.calculateBearingDistance(lat, lon, wp.lat, wp.lon);
      if (distance < minDist && distance <= rangeNm) {
        minDist = distance;
        closest = wp;
      }
    }
    if (closest) this.activeWaypointId = closest.id;
    return closest;
  },

  clearAll() {
    this.waypoints = [];
    this.nextId = 1;
    this.activeWaypointId = null;
  },

  // Calculate bearing and distance between two lat/lon points
  calculateBearingDistance(lat1, lon1, lat2, lon2) {
    const R = 3440.065; // nautical miles
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) ** 2 +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;

    let y = Math.sin(Δλ) * Math.cos(φ2);
    let x = Math.cos(φ1) * Math.sin(φ2) -
            Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
    let bearing = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;

    return { bearing: Math.round(bearing), distance: Math.round(distance * 10) / 10 };
  }
};