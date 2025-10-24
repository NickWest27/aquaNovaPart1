// js/constants.js
export const COLORS = {
    screenBg: '#001529',
    primaryCyan: '#64ffda',
    primaryGreen: '#00ff88',
    primaryOrange: '#ffa500',
    secondaryBg: '#112240',
    errorRed: '#ff6600',
    textGray: '#8892b0',
    textWhite: '#e6f1ff',
    horizonSky: '#0066cc',
    horizonWater: '#8b4513'
};

export const CONFIG = {
    SPEED: { STEP: 5, MAX_RATE: 1, MIN: -15, MAX: 160 },
    DEPTH: { STEP: 100, MAX_RATE: 10, MIN: 0, MAX: 2400, CRUSH: 2400 },
    HEADING: { STEP: 10, MAX_RATE: 3 },
    PHYSICS_HZ: 20,
    RENDER_HZ: 2,
    ND_RANGES: [5, 10, 20, 40, 80, 160, 320, 640, 1280, 2560]
};

export const Utils = {
    normalizeHeading(deg) { return ((deg % 360) + 360) % 360; },
    clamp(value, min, max) { return Math.max(min, Math.min(max, value)); },
    shortestAngle(from, to) { return ((to - from + 540) % 360) - 180; }
};

export const OPERATIONS = {
    shakedown_dive: {
        id: "shakedown_dive",
        name: "Shakedown Dive",
        status: "available",
        category: "commissioning",
        briefing: {
            from: "operationsDirector",
            subject: "Initial Systems Test",
            message: "Captain, it's time for Aqua Nova's first deep dive..."
        },
        tasks: {
            primary: [
                { id: "reach_depth", desc: "Descend to 2000m", type: "depth", target: 2000, completed: false },
                { id: "test_systems", desc: "Test all major systems", type: "manual", completed: false },
                { id: "collect_data", desc: "Collect environmental baseline", type: "samples", target: 3, current: 0, completed: false }
            ],
            secondary: [
                { id: "catalog_species", desc: "Catalog 5 new species", type: "specimens", target: 5, current: 0, completed: false },
                { id: "test_drones", desc: "Deploy and test remote drones", type: "manual", completed: false }
            ]
        },
        rewards: { credits: 5000, unlocks: [] },
        triggerEvents: [{ condition: { depth: 2000, taskComplete: "reach_depth" }, event: "discover_wreck" }]
    }
};
