// js/models.js
import { CONFIG, COLORS, Utils, OPERATIONS } from './constants.js';

export const Ship = {
    speed: 15, heading: 270, depth: 1000,
    hullIntegrity: 100, power: true, lifeSupport: true, lights: false, sonar: false, radio: true,
    displayMode: 'helm',
    previousSpeed: 15, previousDepth: 1000, previousHeading: 270,
    speedRate: 0, depthRate: 0, headingRate: 0,
    targetSpeed: 15, targetDepth: 1000, targetHeading: 270,
    lat: 33.7, lon: -118.5, lastPositionUpdate: Date.now(),
    ndRange: 10, ndRangeOptions: CONFIG.ND_RANGES,
    missionStartTime: Date.now(),

    adjustSpeed(delta) { this.targetSpeed = Utils.clamp(this.targetSpeed + delta, CONFIG.SPEED.MIN, CONFIG.SPEED.MAX); },
    adjustDepth(delta) { this.targetDepth = Utils.clamp(this.targetDepth + delta, CONFIG.DEPTH.MIN, CONFIG.DEPTH.MAX); },
    adjustHeading(delta) { this.targetHeading = Utils.normalizeHeading(this.targetHeading + delta); },
    toggleLights() { this.lights = !this.lights; },
    toggleSonar() { this.sonar = !this.sonar; },
    setDisplayMode(mode) { this.displayMode = mode; },

    updateRates(dt) {
        this.speedRate = (this.speed - this.previousSpeed) / dt;
        this.depthRate = (this.depth - this.previousDepth) / dt;
        this.headingRate = (this.heading - this.previousHeading) / dt;
        this.previousSpeed = this.speed; this.previousDepth = this.depth; this.previousHeading = this.heading;
    },

    updateState(dt) {
        const updates = [
            { current: 'speed', target: 'targetSpeed', maxRate: CONFIG.SPEED.MAX_RATE, min: CONFIG.SPEED.MIN, max: CONFIG.SPEED.MAX },
            { current: 'depth', target: 'targetDepth', maxRate: CONFIG.DEPTH.MAX_RATE, min: CONFIG.DEPTH.MIN, max: CONFIG.DEPTH.MAX }
        ];
        updates.forEach(({ current, target, maxRate, min, max }) => {
            const diff = this[target] - this[current];
            const step = Math.sign(diff) * Math.min(Math.abs(diff), maxRate * dt);
            this[current] = Utils.clamp(Math.round(this[current] + step), min, max);
        });

        const diff = Utils.shortestAngle(this.heading, this.targetHeading);
        const step = Math.sign(diff) * Math.min(Math.abs(diff), CONFIG.HEADING.MAX_RATE * dt);
        this.heading = Utils.normalizeHeading(Math.round(this.heading + step));

        if (this.depth > CONFIG.DEPTH.CRUSH) this.hullIntegrity = Math.max(0, this.hullIntegrity - 10 * dt);
    },

    updatePosition() {
        const now = Date.now();
        const deltaTime = (now - this.lastPositionUpdate) / 1000;
        this.lastPositionUpdate = now;
        const distNm = (this.speed * deltaTime) / 3600;
        const rad = this.heading * Math.PI / 180;
        const dLat = (distNm / 60) * Math.cos(rad);
        const dLon = (distNm / 60) * Math.sin(rad) / Math.cos(this.lat * Math.PI / 180);
        this.lat = Utils.clamp(this.lat + dLat, -90, 90);
        this.lon = ((this.lon + dLon + 540) % 360) - 180;
    },

    formatPosition() {
        const latDir = this.lat >= 0 ? 'N' : 'S';
        const lonDir = this.lon >= 0 ? 'E' : 'W';
        return `${lonDir}${Math.abs(this.lon).toFixed(4)} ${latDir}${Math.abs(this.lat).toFixed(4)}`;
    }
};

export const OperationsSystem = {
    activeOperation: null,
    availableOperations: [],
    completedOperations: [],
    operationsLog: [],

    init() {
        Object.values(OPERATIONS).forEach(o => { if (o.status === 'available') this.availableOperations.push(o); });
    },
    startOperation(id) {
        const op = OPERATIONS[id]; if (!op) return false;
        this.activeOperation = { ...op, startTime: Date.now(), status: 'active' };
        return true;
    },
    checkTasks() {
        if (!this.activeOperation) return;
        const op = this.activeOperation;
        let allDone = true;
        op.tasks.primary.forEach(task => {
            if (!task.completed && task.type === 'depth' && Ship.depth >= task.target) task.completed = true;
            if (!task.completed) allDone = false;
        });
        if (allDone) this.completeOperation();
    },
    completeOperation() {
        if (!this.activeOperation) return;
        const op = this.activeOperation;
        op.status = 'completed'; op.endTime = Date.now();
        this.completedOperations.push(op);
        this.operationsLog.push({ timestamp: Date.now(), message: `Operation complete: ${op.name}` });
        this.activeOperation = null;
    }
};

export const CommSystem = {
    Mode: 'SATELLITE', satellites: 12, encryption: 'AES-2048', dataRate: 'HIGH',
    latency: 0.5, signalStrength: 90, bandwidth: 100, interference: 30,
    messages: [], unreadCount: 0,
    update() {
        const depthFactor = Utils.clamp(1 - (Ship.depth / 3000), 0, 1);
        this.satellites = Math.floor(3 + Math.random() * 5 * depthFactor);
        const base = 85 + Math.random() * 15;
        const penalty = (Ship.depth / 2400) * 40;
        this.signalStrength = Math.max(0, Math.min(100, Math.round(base - penalty)));
    }
};

export const WaypointSystem = {
    waypoints: [],
    createWaypoint(name, lat, lon, depth) {
        this.waypoints.push({ id: Date.now(), name, lat, lon, depth });
    }
};
