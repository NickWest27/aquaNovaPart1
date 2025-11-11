// ui/bridge/bridge.js
// ========================================
// UI BRIDGE MODULE
// ========================================

// UI scaling: scale wrapper to fit window
        function applyScale() {
            const baseW = 1920;
            const baseH = 1080;
            const scale = Math.min(window.innerWidth / baseW, window.innerHeight / baseH);
            document.documentElement.style.setProperty('--ui-scale', scale.toFixed(4));
        }

        window.addEventListener('resize', applyScale);
        window.addEventListener('load', applyScale);

        // ========================================
        // GLOBAL CONSTANTS AND UTILITIES
        // ========================================

        const COLORS = {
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

        // ========================================
        // Ship CONSTANTS
        // ========================================

        const CONFIG = {
            SPEED: { STEP: 5, MAX_RATE: 1, MIN: -15, MAX: 160 },
            DEPTH: { STEP: 100, MAX_RATE: 10, MIN: 0, MAX: 2400, CRUSH: 3000 },
            HEADING: { STEP: 10, MAX_RATE: 3 },
            PHYSICS_HZ: 20,
            RENDER_HZ: 2,
            ND_RANGES: [5, 10, 20, 40, 80, 160, 320, 640, 1280, 2560]
        };

        // ========================================
        // UTILITY FUNCTIONS
        // ========================================

        const Utils = {
            normalizeHeading(deg) {
                return ((deg % 360) + 360) % 360;
            },
            
            clamp(value, min, max) {
                return Math.max(min, Math.min(max, value));
            },
            
            shortestAngle(from, to) {
                return ((to - from + 540) % 360) - 180;
            }
        };

        // ========================================
        // MODEL - OPERATIONS SYSTEM
        // ========================================

        const OPERATIONS = {
        "shakedown_dive": {
            id: "shakedown_dive",
            name: "Shakedown Dive",
            status: "available", // available, active, completed, failed
            category: "commissioning",
            briefing: {
            from: "operationsDirector",
            subject: "Initial Systems Test",
            message: "Captain, it's time for Aqua Nova's first deep dive. We need to test all major systems at 2000m depth. Collect baseline environmental data and verify all equipment is functioning properly. This is a crucial step before we can certify the vessel for full operations."
            },
            objectives: {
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
            rewards: {
            credits: 5000,
            unlocks: ["mission_first_response"]
            },
            triggerEvents: [
            {
                condition: { depth: 2000, objectiveComplete: "reach_depth" },
                event: "discover_wreck"
            }
            ]
        }
        };

        // ========================================
        // OPERATIONS SYSTEM
        // ========================================

        const OperationSystem = {
            activeMission: null,
            availableMissions: [],
            completedMissions: [],
            missionLog: [],
            
            init() {
                // Load missions from OPERATIONS object
                Object.values(OPERATIONS).forEach(mission => {
                    if (mission.status === 'available') {
                        this.availableMissions.push(mission);
                    }
                });
            },
            
            startMission(missionId) {
              const mission = OPERATIONS[missionId];
              if (!mission) return false;

              this.activeMission = { ...mission };
              this.activeMission.startTime = Date.now();
              this.activeMission.status = 'active';

              // Send initial briefing to comms
              CommSystem.receiveMessage({
                from: mission.briefing.from,
                subject: mission.briefing.subject,
                message: mission.briefing.message,
                timestamp: Date.now(),
                type: 'mission_briefing'
              });

              // Communicator voice line for new mission
              CrewComm.say({
                from: 'communications',
                message: `Captain, incoming communication from ${mission.briefing.from}.`,
                type: 'monologue'
              });

              this.logEvent(`Mission started: ${mission.name}`);
              return true;
            },
            
            checkObjectives() {
                if (!this.activeMission) return;
                
                const mission = this.activeMission;
                let allPrimaryComplete = true;
                
                // Check primary objectives
                mission.objectives.primary.forEach(obj => {
                    if (obj.completed) return;
                    
                    switch(obj.type) {
                        case 'depth':
                            if (Ship.depth >= obj.target) {
                                obj.completed = true;
                                this.logEvent(`Objective complete: ${obj.desc}`);
                                this.checkTriggerEvents();
                            }
                            break;
                            
                        case 'samples':
                            // This will be updated by the sampling system
                            if (obj.current >= obj.target) {
                                obj.completed = true;
                                this.logEvent(`Objective complete: ${obj.desc}`);
                            }
                            break;
                    }
                    
                    if (!obj.completed) allPrimaryComplete = false;
                });
                
                // Check if mission is complete
                if (allPrimaryComplete) {
                    this.completeMission();
                }
            },
            
            checkTriggerEvents() {
                if (!this.activeMission) return;
                
                this.activeMission.triggerEvents?.forEach(trigger => {
                    if (trigger.triggered) return;
                    
                    let shouldTrigger = true;
                    Object.entries(trigger.condition).forEach(([key, value]) => {
                        if (key === 'depth' && Ship.depth < value) shouldTrigger = false;
                        if (key === 'objectiveComplete') {
                            const obj = this.findObjective(value);
                            if (!obj || !obj.completed) shouldTrigger = false;
                        }
                    });
                    
                    if (shouldTrigger) {
                        trigger.triggered = true;
                        this.triggerEvent(trigger.event);
                    }
                });
            },
            
            triggerEvent(eventId) {
                const events = {
                    discover_wreck: () => {
                        CommSystem.receiveMessage({
                            from: 'sensors',
                            subject: 'Unusual Contact Detected',
                            message: 'Captain, I\'m picking up metallic echoes at bearing 270, range 18.5nm. Pattern suggests artificial origin. Not on any charts.',
                            timestamp: Date.now(),
                            type: 'event',
                            choices: [
                                { text: 'Investigate', action: () => this.investigateWreck() },
                                { text: 'Mark and continue', action: () => this.markWreck() },
                                { text: 'Ignore', action: () => this.logEvent('Ignored anomaly') }
                            ]
                        });
                    }
                };
                
                if (events[eventId]) events[eventId]();
            },
            
            updateObjective(objectiveId, progress) {
                if (!this.activeMission) return;
                
                const obj = this.findObjective(objectiveId);
                if (obj) {
                    if (obj.type === 'samples' || obj.type === 'specimens') {
                        obj.current = progress;
                    } else if (obj.type === 'manual') {
                        obj.completed = true;
                    }
                    this.checkObjectives();
                }
            },
            
            findObjective(id) {
                if (!this.activeMission) return null;
                
                let found = this.activeMission.objectives.primary.find(o => o.id === id);
                if (!found) {
                    found = this.activeMission.objectives.secondary.find(o => o.id === id);
                }
                return found;
            },
            
            completeMission() {
                if (!this.activeMission) return;
                
                const mission = this.activeMission;
                mission.status = 'completed';
                mission.endTime = Date.now();
                
                this.completedMissions.push(mission);
                this.logEvent(`Mission complete: ${mission.name}`);
                
                // Unlock rewards
                mission.rewards.unlocks?.forEach(missionId => {
                    const nextMission = OPERATIONS[missionId];
                    if (nextMission) {
                        nextMission.status = 'available';
                        this.availableMissions.push(nextMission);

                        // Communicator notice for new task/communication
                        CrewComm.say({
                            from: 'CommunicationsOfficer',
                            message: `Captain, new communication received: "${nextMission.name}" is now available.`,
                            type: 'monologue'
                        });
                    }
                });
                
                CommSystem.receiveMessage({
                    from: 'operationsDirector',
                    subject: 'Mission Complete',
                    message: `Excellent work, Captain. Mission "${mission.name}" is complete. The UEO is funding you ${mission.rewards.credits} credits. Return to port for debriefing.`,
                    timestamp: Date.now(),
                    type: 'mission_complete'
                });
                
                this.activeMission = null;
            },
            
            logEvent(message) {
                this.missionLog.push({
                    timestamp: Date.now(),
                    message: message
                });
            }
        };

        // ========================================
        // MODEL - SHIP STATE
        // ========================================

        const Ship = {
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
            ndViewMode: 'forward', // 'forward' | 'full'  (Helm uses this)
            toggleNDView() { this.ndViewMode = this.ndViewMode === 'forward' ? 'full' : 'forward'; },

            missionStartTime: Date.now(),

            
            increaseNDRange() {
                const currentIndex = this.ndRangeOptions.indexOf(this.ndRange);
                if (currentIndex < this.ndRangeOptions.length - 1) {
                    this.ndRange = this.ndRangeOptions[currentIndex + 1];
                }
            },

            decreaseNDRange() {
                const currentIndex = this.ndRangeOptions.indexOf(this.ndRange);
                if (currentIndex > 0) {
                    this.ndRange = this.ndRangeOptions[currentIndex - 1];
                }
            },
            
            adjustSpeed(delta) {
                this.targetSpeed = Utils.clamp(this.targetSpeed + delta, CONFIG.SPEED.MIN, CONFIG.SPEED.MAX);
            },
            
            adjustDepth(delta) {
                this.targetDepth = Utils.clamp(this.targetDepth + delta, CONFIG.DEPTH.MIN, CONFIG.DEPTH.MAX);
            },

            adjustHeading(delta) {
                this.targetHeading = Utils.normalizeHeading(this.targetHeading + delta);
            },

            updateRates(delta) {
                this.speedRate = (this.speed - this.previousSpeed) / delta;
                this.depthRate = (this.depth - this.previousDepth) / delta;
                this.headingRate = (this.heading - this.previousHeading) / delta;
                this.previousSpeed = this.speed;
                this.previousDepth = this.depth;
                this.previousHeading = this.heading;
            },

            updateState(delta) {
                const updates = [
                    { current: 'speed', target: 'targetSpeed', maxRate: CONFIG.SPEED.MAX_RATE, min: CONFIG.SPEED.MIN, max: CONFIG.SPEED.MAX },
                    { current: 'depth', target: 'targetDepth', maxRate: CONFIG.DEPTH.MAX_RATE, min: CONFIG.DEPTH.MIN, max: CONFIG.DEPTH.MAX }
                ];
                
                updates.forEach(({ current, target, maxRate, min, max }) => {
                    const diff = this[target] - this[current];
                    const step = Math.sign(diff) * Math.min(Math.abs(diff), maxRate * delta);
                    this[current] = Utils.clamp(Math.round(this[current] + step), min, max);
                });
                
                const headingDiff = Utils.shortestAngle(this.heading, this.targetHeading);
                const headingStep = Math.sign(headingDiff) * Math.min(Math.abs(headingDiff), CONFIG.HEADING.MAX_RATE * delta);
                this.heading = Utils.normalizeHeading(Math.round(this.heading + headingStep));

                if (this.depth > CONFIG.DEPTH.CRUSH) {
                    this.hullIntegrity = Math.max(0, this.hullIntegrity - 10 * delta);
                }
            },
            
            toggleLights() { this.lights = !this.lights; },
            toggleSonar() { this.sonar = !this.sonar; },
            setDisplayMode(mode) { this.displayMode = mode; },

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
            },

            updatePosition() {
                const now = Date.now();
                const deltaTime = (now - this.lastPositionUpdate) / 1000;
                this.lastPositionUpdate = now;
                
                const distanceNm = (this.speed * deltaTime) / 3600;
                const headingRad = this.heading * Math.PI / 180;
                
                const deltaLat = (distanceNm / 60) * Math.cos(headingRad);
                const deltaLon = (distanceNm / 60) * Math.sin(headingRad) / Math.cos(this.lat * Math.PI / 180);
                
                this.lat += deltaLat;
                this.lon += deltaLon;
                
                if (this.lon > 180) this.lon -= 360;
                if (this.lon < -180) this.lon += 360;
                this.lat = Utils.clamp(this.lat, -90, 90);
            },

            formatPosition() {
                const latDir = this.lat >= 0 ? 'N' : 'S';
                const lonDir = this.lon >= 0 ? 'E' : 'W';
                const latStr = `${latDir}${Math.abs(this.lat).toFixed(4)}`;
                const lonStr = `${lonDir}${Math.abs(this.lon).toFixed(4)}`;
                return `${latStr} ${lonStr}`;
            }
        };

        // ========================================
        // MODEL - COMMUNICATION SYSTEM
        // ========================================

        const CommSystem = {
            // Ship commSystem logic moved here:
            commMode: 'SATELLITE', // SATELLITE, QUANTUM, LASER
            satellites: 12,
            encryption: 'AES-2048', // QUANTUM-KEY, LASER-SYNC.
            dataRate: 'HIGH', // LOW, MEDIUM, HIGH
            latency: 0.5, // nanoseconds
            signalStrength: 90,
            bandwidth: 100,
            interference: 30,

            update() {
                // Simulate satellite availability based on position and depth
                const depthFactor = Math.max(0, 1 - (Ship.depth / 3000));
                this.satellites = Math.floor(3 + Math.random() * 5 * depthFactor);
                
                // Signal strength affected by depth, speed, and random interference
                const baseStrength = 85 + Math.random() * 15;
                const depthPenalty = (Ship.depth / 2400) * 40;
                const speedBonus = Math.min(5, Ship.speed / 10);
                this.interference = Math.random() * 10;
                this.signalStrength = Math.max(0, Math.min(100, Math.round(baseStrength - depthPenalty + speedBonus - this.interference)));
            },
            
            getStatus() {
                return {
                    satellites: this.satellites,
                    signalStrength: this.signalStrength,
                    commMode: this.commMode,
                    dataRate: this.dataRate,
                    latency: this.latency,
                    encryption: this.encryption,
                    bandwidth: this.bandwidth,
                    interference: this.interference
                };
            },

            getSignalBars() {
                if (this.signalStrength > 80) return '▂▃▅▆█';
                if (this.signalStrength > 60) return '▂▃▅▆░';
                if (this.signalStrength > 40) return '▂▃▅░░';
                if (this.signalStrength > 20) return '▂▃░░░';
                return '▂░░░░';
            },
            
            getSignalColor() {
                if (this.signalStrength > 70) return COLORS.primaryGreen;
                if (this.signalStrength > 40) return COLORS.primaryOrange;
                return COLORS.errorRed;
            },

            // Existing CommSystem properties and methods
            messages: [],
            unreadCount: 0,
            
            receiveMessage(msg) {
                this.messages.unshift({
                    ...msg,
                    read: false,
                    id: Date.now() + Math.random()
                });
                this.unreadCount++;
                
                // Show notification
                this.showNotification(msg);
                
                // Refresh comm display if it's active
                if (Ship.displayMode === 'comms' && CommDisplay) {
                    CommDisplay.refresh();
                }
            },
            
            showNotification(msg) {
                // Flash the comms button or show a visual indicator
                const commsBtn = document.getElementById('btn-comms');
                if (commsBtn && CommSystem.unreadCount > 0) {
                    commsBtn.style.animation = 'pulse 0.5s ease-in-out infinite';
                }
            },
            
            markAsRead(msgId) {
                const msg = this.messages.find(m => m.id === msgId);
                if (msg && !msg.read) {
                    msg.read = true;
                    this.unreadCount--;
                }
            },
            
            getContactInfo(contactId) {
                // Look up in crew first, then contacts
                const contacts = window.contactsData || {};
                return contacts.crew?.[contactId] || contacts.contacts?.[contactId];
            }
        };

        // ========================================
        // CREW COMMUNICATOR SYSTEM (Ethereal Communicator Hybrid)
        // ========================================

        const CrewComm = {
          lastMessage: null,
          overlay: null,

          say({ from, to = "Captain", message, type = "monologue", options = [] }) {
            this.lastMessage = { from, to, message, type, options };
            if (this.overlay && document.body.contains(this.overlay)) this.overlay.remove();

            // Resolve contact info if available
            let displayFrom = from;
            const contact = CommSystem.getContactInfo(from);
            if (contact) {
              displayFrom = `${contact.name}${contact.role ? ' – ' + contact.role : ''}`;
            }

            const el = document.createElement('div');
            el.id = 'communicator-overlay';
            el.innerHTML = `
              <div class="comm-glass">
                <div class="comm-header">${displayFrom}</div>
                <div class="comm-message">${message}</div>
                ${type === "dialogue"
                  ? `<div class="comm-options">${options.map(o =>
                      `<span class="comm-dialogue-text" onclick="CrewComm.respond('${o.text}')">${o.text}</span>`
                    ).join('')}</div>`
                  : ''}
              </div>
            `;
            document.body.appendChild(el);
            this.overlay = el;

            // Allow click-away dismissal for monologues only
            el.addEventListener('click', (e) => {
              if (type === 'monologue') {
                const bubble = el.querySelector('.comm-glass');
                if (bubble && !bubble.contains(e.target)) {
                  this.close();
                }
              }
            });
          },

          recallLast() {
            if (this.lastMessage) {
              this.say(this.lastMessage);
            }
          },

          renderOptions(options) {
            // Not used in new overlay, options rendered inline in say()
            return "";
          },

          respond(choice) {
            console.log("CrewComm response:", choice);
            this.close();
          },

          close() {
            // Only allow closing if it’s a monologue
            if (!this.overlay) return;
            const isDialogue = this.overlay.querySelector(".comm-options");
            if (isDialogue) return; // require a choice instead

            if (this.overlay && document.body.contains(this.overlay)) {
              this.overlay.classList.add("fade-out");
              setTimeout(() => {
                if (this.overlay && document.body.contains(this.overlay)) {
                  this.overlay.remove();
                }
                this.overlay = null;
              }, 400);
            }
          },
        };

        // ========================================
        // MODEL - SCIENCE LAB SYSTEM
        // ========================================

        const LabSystem = {
            samples: [],
            nextSampleId: 1,
            storageCapacity: 20,
            analysisQueue: [],
            
            // Sample types with their requirements and properties
            sampleTypes: {
                WATER: {
                    name: 'Water Sample',
                    collectionTime: 2000, // ms
                    analysisTime: 5000,
                    depthRange: { min: 0, max: 2400 },
                    maxSpeed: 10,
                    color: '#4da6ff'
                },
                BIOLOGICAL: {
                    name: 'Biological Specimen',
                    collectionTime: 4000,
                    analysisTime: 10000,
                    depthRange: { min: 200, max: 2400 },
                    maxSpeed: 5,
                    color: '#00ff88'
                },
                SEDIMENT: {
                    name: 'Sediment Core',
                    collectionTime: 6000,
                    analysisTime: 8000,
                    depthRange: { min: 500, max: 2400 },
                    maxSpeed: 2,
                    color: '#cd853f'
                },
                CHEMICAL: {
                    name: 'Chemical Sample',
                    collectionTime: 3000,
                    analysisTime: 7000,
                    depthRange: { min: 0, max: 2400 },
                    maxSpeed: 8,
                    color: '#ffa500'
                }
            },
            
            // Check if conditions are suitable for sample collection
            canCollect(sampleType) {
                const type = this.sampleTypes[sampleType];
                if (!type) return { can: false, reason: 'Invalid sample type' };
                
                if (this.samples.length >= this.storageCapacity) {
                    return { can: false, reason: 'Storage full' };
                }
                
                if (Ship.depth < type.depthRange.min || Ship.depth > type.depthRange.max) {
                    return { can: false, reason: `Depth must be ${type.depthRange.min}-${type.depthRange.max}m` };
                }
                
                if (Math.abs(Ship.speed) > type.maxSpeed) {
                    return { can: false, reason: `Speed too high (max ${type.maxSpeed} kts)` };
                }
                
                return { can: true };
            },
            
            // Start collecting a sample
            collectSample(sampleType, callback) {
                const check = this.canCollect(sampleType);
                if (!check.can) {
                    if (callback) callback(false, check.reason);
                    return;
                }
                
                const type = this.sampleTypes[sampleType];
                MFD.scrollDisplay(`COLLECTING ${sampleType}...`);
                
                setTimeout(() => {
                    const sample = {
                        id: this.nextSampleId++,
                        type: sampleType,
                        typeName: type.name,
                        depth: Ship.depth,
                        location: { lat: Ship.lat, lon: Ship.lon },
                        timestamp: Date.now(),
                        analyzed: false,
                        quality: this.calculateQuality(sampleType),
                        results: null
                    };
                    
                    this.samples.push(sample);
                    MFD.scrollDisplay(`${sampleType} COLLECTED`);
                    
                    if (callback) callback(true, sample);
                    
                    // Update mission objectives if applicable
                    if (OperationSystem.activeMission) {
                        const sampleObj = OperationSystem.findObjective('collect_data');
                        if (sampleObj && sampleObj.type === 'samples') {
                            sampleObj.current = this.samples.length;
                            OperationSystem.checkObjectives();
                        }
                    }
                }, type.collectionTime);
            },
            
            // Calculate sample quality based on conditions
            calculateQuality(sampleType) {
                const type = this.sampleTypes[sampleType];
                let quality = 100;
                
                // Speed penalty
                const speedRatio = Math.abs(Ship.speed) / type.maxSpeed;
                quality -= speedRatio * 20;
                
                // Depth optimality (best quality in middle of range)
                const depthRange = type.depthRange.max - type.depthRange.min;
                const optimalDepth = type.depthRange.min + (depthRange / 2);
                const depthDeviation = Math.abs(Ship.depth - optimalDepth) / (depthRange / 2);
                quality -= depthDeviation * 15;
                
                // Random variation
                quality += (Math.random() - 0.5) * 10;
                
                return Math.max(50, Math.min(100, Math.round(quality)));
            },
            
            // Start analyzing a sample
            analyzeSample(sampleId, callback) {
                const sample = this.samples.find(s => s.id === sampleId);
                if (!sample) {
                    if (callback) callback(false, 'Sample not found');
                    return;
                }
                
                if (sample.analyzed) {
                    if (callback) callback(false, 'Already analyzed');
                    return;
                }
                
                // Check if already in queue
                if (this.analysisQueue.find(a => a.sampleId === sampleId)) {
                    if (callback) callback(false, 'Already analyzing');
                    return;
                }
                
                const type = this.sampleTypes[sample.type];
                MFD.scrollDisplay(`ANALYZING ${sample.type}...`);
                
                const analysis = {
                    sampleId: sampleId,
                    startTime: Date.now(),
                    duration: type.analysisTime,
                    callback: callback
                };
                
                this.analysisQueue.push(analysis);
            },
            
            // Update analysis queue (called by game loop)
            updateAnalysis() {
                const now = Date.now();
                const completed = [];
                
                this.analysisQueue.forEach((analysis, index) => {
                    if (now - analysis.startTime >= analysis.duration) {
                        completed.push(index);
                        
                        const sample = this.samples.find(s => s.id === analysis.sampleId);
                        if (sample) {
                            sample.analyzed = true;
                            sample.results = this.generateResults(sample);
                            
                            MFD.scrollDisplay(`${sample.type} COMPLETE`);
                            
                            if (analysis.callback) {
                                analysis.callback(true, sample);
                            }
                            
                            // Check for discoveries
                            this.checkDiscovery(sample);
                        }
                    }
                });
                
                // Remove completed analyses (in reverse to maintain indices)
                completed.reverse().forEach(index => {
                    this.analysisQueue.splice(index, 1);
                });
            },
            
            // Generate analysis results based on sample type and quality
            generateResults(sample) {
                const results = {
                    quality: sample.quality,
                    findings: []
                };
                
                switch(sample.type) {
                    case 'WATER':
                        results.temperature = (15 - (sample.depth / 200)).toFixed(1) + '°C';
                        results.salinity = (34 + (sample.depth / 500)).toFixed(1) + ' PSU';
                        results.ph = (7.8 - (sample.depth / 2000)).toFixed(2);
                        results.oxygen = Math.max(2, (8 - (sample.depth / 400))).toFixed(1) + ' mg/L';
                        
                        if (sample.quality > 80) {
                            results.findings.push('Trace minerals detected');
                        }
                        if (sample.depth > 1000 && Math.random() > 0.7) {
                            results.findings.push('Unusual chemical signature');
                        }
                        break;
                        
                    case 'BIOLOGICAL':
                        const speciesCount = Math.floor(sample.quality / 20) + 1;
                        results.organisms = speciesCount;
                        results.findings.push(`${speciesCount} organism(s) identified`);
                        
                        if (sample.quality > 85 && Math.random() > 0.6) {
                            results.findings.push('Potential new species');
                            results.discovery = 'NEW_SPECIES';
                        }
                        if (sample.depth > 1500) {
                            results.findings.push('Bioluminescent properties');
                        }
                        break;
                        
                    case 'SEDIMENT':
                        results.age = Math.floor((sample.depth * 1000) + Math.random() * 10000) + ' years';
                        results.composition = ['Silica', 'Clay', 'Organic matter'];
                        
                        if (sample.quality > 80) {
                            results.findings.push('Well-preserved core');
                        }
                        if (Math.random() > 0.8) {
                            results.findings.push('Volcanic ash layer detected');
                        }
                        break;
                        
                    case 'CHEMICAL':
                        results.compounds = ['NaCl', 'MgSO4', 'CaCO3'];
                        results.concentration = (sample.depth / 100).toFixed(2) + ' ppm';
                        
                        if (sample.depth > 1200 && Math.random() > 0.7) {
                            results.findings.push('Hydrothermal activity indicators');
                            results.discovery = 'VENT_SIGNATURE';
                        }
                        break;
                }
                
                return results;
            },
            
            // Check if sample reveals a discovery
            checkDiscovery(sample) {
                if (!sample.results.discovery) return;
                
                switch(sample.results.discovery) {
                    case 'NEW_SPECIES':
                        CommSystem.receiveMessage({
                            from: 'labTechnician',
                            subject: 'Significant Discovery',
                            message: `Captain, the specimen from ${sample.depth}m shows DNA sequences we've never seen before. This could be a new species! Recommend we collect more samples from this depth range.`,
                            timestamp: Date.now(),
                            type: 'event'
                        });
                        
                        // Update mission objective
                        if (OperationSystem.activeMission) {
                            const speciesObj = OperationSystem.findObjective('catalog_species');
                            if (speciesObj) {
                                speciesObj.current++;
                                OperationSystem.checkObjectives();
                            }
                        }
                        break;
                        
                    case 'VENT_SIGNATURE':
                        CommSystem.receiveMessage({
                            from: 'labTechnician',
                            subject: 'Chemical Anomaly',
                            message: `Chemical analysis indicates hydrothermal vent activity nearby. The sulfur and mineral concentrations are off the charts. This could be a major discovery if we can locate the source.`,
                            timestamp: Date.now(),
                            type: 'event'
                        });
                        break;
                }
            },
            
            // Get sample by ID
            getSample(id) {
                return this.samples.find(s => s.id === id);
            },
            
            // Delete a sample
            deleteSample(id) {
                const index = this.samples.findIndex(s => s.id === id);
                if (index !== -1) {
                    this.samples.splice(index, 1);
                    return true;
                }
                return false;
            },
            
            // Get storage info
            getStorageInfo() {
                return {
                    used: this.samples.length,
                    capacity: this.storageCapacity,
                    percentFull: Math.round((this.samples.length / this.storageCapacity) * 100)
                };
            }
        };

        // ========================================
        // VIEW - COMMUNICATION DISPLAY
        // ========================================

        const CommDisplay = {
            currentPage: 0,
            messagesPerPage: 8,
            selectedMessageId: null,
            
            init() {
                const prevBtn = document.getElementById('comm-prev');
                const nextBtn = document.getElementById('comm-next');
                
                if (prevBtn) prevBtn.onclick = () => this.prevPage();
                if (nextBtn) nextBtn.onclick = () => this.nextPage();
                
                // Select first message by default if available
                if (CommSystem.messages.length > 0) {
                    this.selectedMessageId = CommSystem.messages[0].id;
                }
                
                this.updateMessageList();
                this.updateMessageDetail();
            },

            updateCommStatus() {
                const statusDisplay = document.getElementById('comm-status-display');
                if (!statusDisplay) return;
                
                CommSystem.update(); // Update signal strength, satellites, etc.
                const status = CommSystem.getStatus();
                
                let html = '';
                html += `<div style="color: ${COLORS.primaryCyan};">MODE: ${status.commMode}</div>`;
                html += `<div style="color: ${COLORS.primaryCyan};">SATS: ${status.satellites}</div>`;
                html += `<div style="color: ${CommSystem.getSignalColor()};">SIGNAL: ${CommSystem.getSignalBars()} ${status.signalStrength}%</div>`;
                html += `<div style="color: ${COLORS.primaryCyan};">ENCRYPTION: ${status.encryption}</div>`;
                html += `<div style="color: ${COLORS.primaryCyan};">DATA RATE: ${status.dataRate}</div>`;
                html += `<div style="color: ${COLORS.primaryCyan};">LATENCY: ${status.latency}ms</div>`;
                
                statusDisplay.innerHTML = html;
            },
            
            updateMessageList() {
                const listElement = document.getElementById('comm-list');
                if (!listElement) return;
                
                if (CommSystem.messages.length === 0) {
                    listElement.innerHTML = `
                        <div style="text-align: center; padding: 20px;">
                            <p style="color: ${COLORS.textGray};">NO MESSAGES</p>
                            <p style="color: ${COLORS.textGray}; font-size: 10px; margin-top: 10px;">
                                Messages from crew<br>and mission control<br>will appear here
                            </p>
                        </div>
                    `;
                    return;
                }
                
                let html = `<div style="border-bottom: 1px solid ${COLORS.primaryCyan}; padding-bottom: 5px; margin-bottom: 5px;">`;
                html += `<span style="color: ${COLORS.primaryGreen};">MESSAGES (${CommSystem.messages.length})</span>`;
                if (CommSystem.unreadCount > 0) {
                    html += `<span style="color: ${COLORS.primaryOrange}; margin-left: 10px;">${CommSystem.unreadCount} NEW</span>`;
                }
                html += `</div>`;
                
                const startIdx = this.currentPage * this.messagesPerPage;
                const endIdx = Math.min(startIdx + this.messagesPerPage, CommSystem.messages.length);
                const pageMessages = CommSystem.messages.slice(startIdx, endIdx);
                
                pageMessages.forEach((msg, idx) => {
                    const contact = CommSystem.getContactInfo(msg.from);
                    const isSelected = msg.id === this.selectedMessageId;
                    const isUnread = !msg.read;
                    
                    const bgColor = isSelected ? COLORS.buttonActive : 'transparent';
                    const textColor = isUnread ? COLORS.primaryGreen : COLORS.textGray;
                    const marker = isSelected ? '►' : ' ';
                    const unreadMarker = isUnread ? '●' : ' ';
                    
                    const typeColor = msg.type === 'mission_briefing' ? COLORS.primaryOrange : 
                                    msg.type === 'event' ? COLORS.primaryCyan : 
                                    COLORS.primaryGreen;
                    
                    html += `<div style="color: ${textColor}; margin: 3px 0; font-size: 11px; cursor: pointer; 
                                        padding: 4px; background-color: ${bgColor}; border-left: 3px solid ${typeColor};" 
                                onmouseover="this.style.backgroundColor='${COLORS.buttonActive}'" 
                                onmouseout="this.style.backgroundColor='${isSelected ? COLORS.buttonActive : 'transparent'}'"
                                onclick="CommDisplay.selectMessage(${msg.id});">`;
                    
                    html += `<div style="display: flex; justify-content: space-between;">`;
                    html += `<span>${marker}${unreadMarker} ${contact?.name.substring(0, 15) || 'Unknown'}</span>`;
                    const time = new Date(msg.timestamp);
                    html += `<span style="font-size: 9px;">${time.toLocaleTimeString().substring(0, 5)}</span>`;
                    html += `</div>`;
                    
                    html += `<div style="color: ${COLORS.textWhite}; font-size: 10px; margin-left: 15px; 
                                        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">`;
                    html += msg.subject.substring(0, 25);
                    html += `</div>`;
                    
                    html += `</div>`;
                });
                
                const totalPages = Math.ceil(CommSystem.messages.length / this.messagesPerPage);
                if (totalPages > 1) {
                    html += `<div style="border-top: 1px solid ${COLORS.textGray}; margin-top: 10px; 
                                        padding-top: 5px; text-align: center; color: ${COLORS.textGray}; font-size: 10px;">`;
                    html += `PAGE ${this.currentPage + 1}/${totalPages}</div>`;
                }
                
                listElement.innerHTML = html;
            },
            
            updateMessageDetail() {
                const detailElement = document.getElementById('comm-message-detail');
                if (!detailElement) return;
                
                const msg = CommSystem.messages.find(m => m.id === this.selectedMessageId);
                
                if (!msg) {
                    detailElement.innerHTML = `
                        <div style="text-align: center; padding: 40px; color: ${COLORS.textGray};">
                            <p>SELECT A MESSAGE</p>
                        </div>
                    `;
                    return;
                }
                
                // Mark as read
                CommSystem.markAsRead(msg.id);
                
                const contact = CommSystem.getContactInfo(msg.from);
                const typeColor = msg.type === 'mission_briefing' ? COLORS.primaryOrange : 
                                msg.type === 'event' ? COLORS.primaryCyan : 
                                COLORS.primaryGreen;
                
                let html = '';
                
                // Header
                html += `<div style="border-bottom: 2px solid ${typeColor}; padding-bottom: 10px; margin-bottom: 15px;">`;
                html += `<div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 8px;">`;
                html += `<div>`;
                html += `<div style="color: ${typeColor}; font-weight: bold; font-size: 16px;">${contact?.name || 'Unknown'}</div>`;
                html += `<div style="color: ${COLORS.textGray}; font-size: 11px;">${contact?.role || ''}</div>`;
                html += `</div>`;
                const time = new Date(msg.timestamp);
                html += `<div style="color: ${COLORS.textGray}; font-size: 11px; text-align: right;">`;
                html += `${time.toLocaleTimeString()}<br>${time.toLocaleDateString()}`;
                html += `</div>`;
                html += `</div>`;
                html += `<div style="color: ${COLORS.textWhite}; font-size: 14px; font-weight: bold;">${msg.subject}</div>`;
                html += `</div>`;
                
                // Message body
                html += `<div style="color: ${COLORS.textWhite}; font-size: 13px; line-height: 1.6; 
                                    flex-grow: 1; margin-bottom: 15px;">`;
                html += msg.message;
                html += `</div>`;
                
                // Mission objectives (if mission briefing)
                if (msg.type === 'mission_briefing' && OperationSystem.activeMission) {
                    const mission = OperationSystem.activeMission;
                    html += `<div style="border-top: 1px solid ${COLORS.textGray}; padding-top: 15px; margin-top: 15px;">`;
                    html += `<div style="color: ${COLORS.primaryGreen}; font-weight: bold; margin-bottom: 10px;">PRIMARY OBJECTIVES:</div>`;
                    
                    mission.objectives.primary.forEach((obj, idx) => {
                        const status = obj.completed ? '✓' : '○';
                        const statusColor = obj.completed ? COLORS.primaryGreen : COLORS.textGray;
                        html += `<div style="color: ${statusColor}; font-size: 12px; margin-bottom: 5px;">`;
                        html += `${status} ${obj.desc}`;
                        if (obj.type === 'samples' || obj.type === 'specimens') {
                            html += ` (${obj.current}/${obj.target})`;
                        }
                        html += `</div>`;
                    });
                    
                    if (mission.objectives.secondary.length > 0) {
                        html += `<div style="color: ${COLORS.primaryCyan}; font-weight: bold; margin-top: 10px; margin-bottom: 10px;">SECONDARY OBJECTIVES:</div>`;
                        mission.objectives.secondary.forEach((obj, idx) => {
                            const status = obj.completed ? '✓' : '○';
                            const statusColor = obj.completed ? COLORS.primaryGreen : COLORS.textGray;
                            html += `<div style="color: ${statusColor}; font-size: 12px; margin-bottom: 5px;">`;
                            html += `${status} ${obj.desc}`;
                            if (obj.type === 'samples' || obj.type === 'specimens') {
                                html += ` (${obj.current}/${obj.target})`;
                            }
                            html += `</div>`;
                        });
                    }
                    html += `</div>`;
                }
                
                // Choices (if event with choices)
                if (msg.choices && msg.choices.length > 0) {
                    MFDDisplay.setScratchpad('RESPONSE: ' + msg.subject);
                }
                
                detailElement.innerHTML = html;
                
                // Update message list to reflect read status
                this.updateMessageList();
            },
            
            selectMessage(messageId) {
                this.selectedMessageId = messageId;
                this.updateMessageDetail();
                this.updateMessageList();
            },
            
            handleChoiceResponse(messageId) {
                // Remove choices from the message after responding
                const msg = CommSystem.messages.find(m => m.id === messageId);
                if (msg) {
                    delete msg.choices;
                }
                this.updateMessageDetail();
            },
            
            nextPage() {
                const totalPages = Math.ceil(CommSystem.messages.length / this.messagesPerPage);
                if (this.currentPage < totalPages - 1) {
                    this.currentPage++;
                    this.updateMessageList();
                }
            },
            
            prevPage() {
                if (this.currentPage > 0) {
                    this.currentPage--;
                    this.updateMessageList();
                }
            },
            
            refresh() {
                this.updateMessageList();
                this.updateMessageDetail();
            }
        };

        // ========================================
        // VIEW - LAB DISPLAY
        // ========================================

        const LabDisplay = {
            selectedSampleId: null,
            
            init() {
                this.updateStorageDisplay();
                this.updateSampleList();
                this.updateSampleDetail();
                
                // Set up refresh interval
                this.refreshInterval = setInterval(() => {
                    if (Ship.displayMode === 'lab') {
                        this.updateStorageDisplay();
                        this.updateSampleList();
                        if (this.selectedSampleId) {
                            this.updateSampleDetail();
                        }
                    }
                }, 1000);
            },
            
            updateStorageDisplay() {
                const display = document.getElementById('lab-storage-display');
                if (!display) return;
                
                const storage = LabSystem.getStorageInfo();
                const analyzing = LabSystem.analysisQueue.length;
                
                let html = '';
                html += `<div style="color: ${COLORS.primaryCyan};">CAPACITY: ${storage.used}/${storage.capacity}</div>`;
                html += `<div style="color: ${storage.percentFull > 80 ? COLORS.errorRed : COLORS.primaryCyan};">USAGE: ${storage.percentFull}%</div>`;
                html += `<div style="color: ${COLORS.primaryCyan};">ANALYZING: ${analyzing}</div>`;
                
                // Storage bar
                const barWidth = 100;
                const fillWidth = Math.floor(barWidth * storage.percentFull / 100);
                const barColor = storage.percentFull > 80 ? COLORS.errorRed : COLORS.primaryGreen;
                html += `<div style="margin-top: 8px; width: ${barWidth}px; height: 8px; border: 1px solid ${COLORS.primaryCyan}; background: ${COLORS.screenBg};">`;
                html += `<div style="width: ${fillWidth}px; height: 100%; background: ${barColor};"></div>`;
                html += `</div>`;
                
                display.innerHTML = html;
            },
            
            updateSampleList() {
                const listElement = document.getElementById('lab-sample-list');
                if (!listElement) return;
                
                if (LabSystem.samples.length === 0) {
                    listElement.innerHTML = `
                        <div style="text-align: center; padding: 20px;">
                            <p style="color: ${COLORS.textGray};">NO SAMPLES</p>
                            <p style="color: ${COLORS.textGray}; font-size: 10px; margin-top: 10px;">
                                Use MFD COLLECT<br>to gather samples
                            </p>
                        </div>
                    `;
                    return;
                }
                
                let html = `<div style="border-bottom: 1px solid ${COLORS.primaryCyan}; padding-bottom: 5px; margin-bottom: 5px;">`;
                html += `<span style="color: ${COLORS.primaryGreen};">SAMPLES (${LabSystem.samples.length})</span>`;
                html += `</div>`;
                
                LabSystem.samples.forEach((sample, idx) => {
                    const isSelected = sample.id === this.selectedSampleId;
                    const isAnalyzing = LabSystem.analysisQueue.find(a => a.sampleId === sample.id);
                    
                    const bgColor = isSelected ? COLORS.buttonActive : 'transparent';
                    const type = LabSystem.sampleTypes[sample.type];
                    const statusColor = sample.analyzed ? COLORS.primaryGreen : 
                                      isAnalyzing ? COLORS.primaryOrange : COLORS.textGray;
                    const marker = isSelected ? '►' : ' ';
                    const statusText = sample.analyzed ? '✓' : isAnalyzing ? '⟳' : '○';
                    
                    html += `<div style="color: ${COLORS.textWhite}; margin: 3px 0; font-size: 11px; cursor: pointer; 
                                        padding: 4px; background-color: ${bgColor}; border-left: 3px solid ${type.color};" 
                                onmouseover="this.style.backgroundColor='${COLORS.buttonActive}'" 
                                onmouseout="this.style.backgroundColor='${isSelected ? COLORS.buttonActive : 'transparent'}'"
                                onclick="LabDisplay.selectSample(${sample.id});">`;
                    
                    html += `<div style="display: flex; justify-content: space-between;">`;
                    html += `<span>${marker} ${sample.type}</span>`;
                    html += `<span style="color: ${statusColor};">${statusText}</span>`;
                    html += `</div>`;
                    
                    html += `<div style="color: ${COLORS.textGray}; font-size: 10px; margin-left: 15px;">`;
                    html += `${sample.depth}m • Q${sample.quality}%`;
                    html += `</div>`;
                    
                    html += `</div>`;
                });
                
                listElement.innerHTML = html;
            },
            
            updateSampleDetail() {
                const detailElement = document.getElementById('lab-sample-detail');
                if (!detailElement) return;
                
                const sample = LabSystem.getSample(this.selectedSampleId);
                
                if (!sample) {
                    detailElement.innerHTML = `
                        <div style="text-align: center; padding: 40px; color: ${COLORS.textGray};">
                            <p>SELECT A SAMPLE</p>
                        </div>
                    `;
                    return;
                }
                
                const type = LabSystem.sampleTypes[sample.type];
                const isAnalyzing = LabSystem.analysisQueue.find(a => a.sampleId === sample.id);
                
                let html = '';
                
                // Header
                html += `<div style="border-bottom: 2px solid ${type.color}; padding-bottom: 10px; margin-bottom: 15px;">`;
                html += `<div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 8px;">`;
                html += `<div>`;
                html += `<div style="color: ${type.color}; font-weight: bold; font-size: 16px;">${type.name}</div>`;
                html += `<div style="color: ${COLORS.textGray}; font-size: 11px;">ID: ${String(sample.id).padStart(4, '0')}</div>`;
                html += `</div>`;
                const time = new Date(sample.timestamp);
                html += `<div style="color: ${COLORS.textGray}; font-size: 11px; text-align: right;">`;
                html += `${time.toLocaleTimeString()}<br>${time.toLocaleDateString()}`;
                html += `</div>`;
                html += `</div>`;
                html += `</div>`;
                
                // Collection Info
                html += `<div style="margin-bottom: 15px;">`;
                html += `<div style="color: ${COLORS.primaryCyan}; font-weight: bold; font-size: 13px; margin-bottom: 8px;">COLLECTION DATA</div>`;
                html += `<div style="color: ${COLORS.textWhite}; font-size: 12px; line-height: 1.8;">`;
                html += `<div>Depth: <span style="color: ${COLORS.primaryGreen};">${sample.depth}m</span></div>`;
                html += `<div>Location: <span style="color: ${COLORS.primaryGreen};">${sample.location.lat.toFixed(4)}°, ${sample.location.lon.toFixed(4)}°</span></div>`;
                html += `<div>Quality: <span style="color: ${sample.quality > 80 ? COLORS.primaryGreen : sample.quality > 60 ? COLORS.primaryOrange : COLORS.errorRed};">${sample.quality}%</span></div>`;
                html += `</div>`;
                html += `</div>`;
                
                // Analysis Status
                if (isAnalyzing) {
                    const progress = ((Date.now() - isAnalyzing.startTime) / isAnalyzing.duration) * 100;
                    html += `<div style="border: 1px solid ${COLORS.primaryOrange}; padding: 10px; margin-bottom: 15px; background: rgba(255,165,0,0.1);">`;
                    html += `<div style="color: ${COLORS.primaryOrange}; font-weight: bold; margin-bottom: 8px;">ANALYSIS IN PROGRESS</div>`;
                    html += `<div style="width: 100%; height: 12px; border: 1px solid ${COLORS.primaryOrange}; background: ${COLORS.screenBg};">`;
                    html += `<div style="width: ${progress}%; height: 100%; background: ${COLORS.primaryOrange};"></div>`;
                    html += `</div>`;
                    html += `<div style="color: ${COLORS.textGray}; font-size: 10px; margin-top: 4px; text-align: center;">${Math.round(progress)}%</div>`;
                    html += `</div>`;
                } else if (sample.analyzed && sample.results) {
                    // Analysis Results
                    html += `<div style="border: 1px solid ${COLORS.primaryGreen}; padding: 10px; margin-bottom: 15px; background: rgba(0,255,136,0.05);">`;
                    html += `<div style="color: ${COLORS.primaryGreen}; font-weight: bold; margin-bottom: 8px;">ANALYSIS COMPLETE</div>`;
                    
                    const results = sample.results;
                    html += `<div style="color: ${COLORS.textWhite}; font-size: 12px; line-height: 1.8;">`;
                    
                    // Type-specific results
                    Object.entries(results).forEach(([key, value]) => {
                        if (key === 'findings' || key === 'discovery' || key === 'quality') return;
                        
                        const label = key.charAt(0).toUpperCase() + key.slice(1);
                        if (Array.isArray(value)) {
                            html += `<div>${label}: <span style="color: ${COLORS.primaryCyan};">${value.join(', ')}</span></div>`;
                        } else {
                            html += `<div>${label}: <span style="color: ${COLORS.primaryCyan};">${value}</span></div>`;
                        }
                    });
                    
                    html += `</div>`;
                    
                    // Findings
                    if (results.findings && results.findings.length > 0) {
                        html += `<div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid ${COLORS.textGray};">`;
                        html += `<div style="color: ${COLORS.primaryOrange}; font-weight: bold; font-size: 12px; margin-bottom: 5px;">FINDINGS:</div>`;
                        results.findings.forEach(finding => {
                            html += `<div style="color: ${COLORS.textWhite}; font-size: 11px; margin-bottom: 3px;">• ${finding}</div>`;
                        });
                        html += `</div>`;
                    }
                    
                    html += `</div>`;
                } else {
                    html += `<div style="border: 1px solid ${COLORS.textGray}; padding: 10px; margin-bottom: 15px;">`;
                    html += `<div style="color: ${COLORS.textGray}; text-align: center;">NOT YET ANALYZED</div>`;
                    html += `<div style="color: ${COLORS.textGray}; font-size: 10px; text-align: center; margin-top: 5px;">Use MFD to start analysis</div>`;
                    html += `</div>`;
                }
                
                detailElement.innerHTML = html;
            },
            
            selectSample(sampleId) {
                this.selectedSampleId = sampleId;
                this.updateSampleDetail();
                this.updateSampleList();
            },
            
            refresh() {
                this.updateStorageDisplay();
                this.updateSampleList();
                this.updateSampleDetail();
            }
        };

        // ========================================
        // VIEW - MFD DISPLAY
        // ========================================
        // This should be used but isn't.
        const MFDDisplay = {
            currentMode: 'HELM',
            currentVariable: '',
            scratchpad: '',

            updateDisplay() {
                document.getElementById('mfd-line1').innerText = this.currentMode;
                document.getElementById('mfd-line2').innerText = this.currentVariable;
                document.getElementById('mfd-line3').innerText = this.scratchpad;
            },

            setMode(mode) {
                this.currentMode = mode.toUpperCase();
                this.updateDisplay();
            },

            setVariable(varName) {
                this.currentVariable = varName.toUpperCase();
                this.updateDisplay();
            },

            setScratchpad(text) {
                this.scratchpad = text;
                this.updateDisplay();
            },

            clearScratchpad() {
                this.scratchpad = '';
                this.updateDisplay();
            }
        };

        // ========================================
        // MODEL - WAYPOINT SYSTEM
        // ========================================

        const WaypointSystem = {
            waypoints: [],
            nextId: 1,
            activeWaypointId: null,
            
            categories: {
                NAVIGATION: { color: '#ffffff', types: ['WAYPOINT', 'TURN', 'BOUNDARY', 'GATE'] },
                CONTROL: { color: '#64ffda', types: ['WRECK', 'REEF', 'HARBOR', 'HAZARD', 'MARKER'] },
                RESEARCH: { color: '#ffa500', types: ['SURVEY', 'SAMPLE', 'ANOMALY', 'STATION'] }
            },
            
            createWaypoint(name, lat, lon, depth, category, type) {
                const catDef = this.categories[category] || this.categories.NAVIGATION;

                const wp = {
                    id: this.nextId++,
                    name,
                    lat,
                    lon,
                    depth,
                    category,
                    type,
                    color: catDef.color || '#ffffff'
                };
                this.waypoints.push(wp);
                return wp;
            },
            
            deleteWaypoint(id) {
                const index = this.waypoints.findIndex(w => w.id === id);
                if (index !== -1) {
                    const deleted = this.waypoints.splice(index, 1)[0];
                    if (this.activeWaypointId === id) this.activeWaypointId = null;
                    return true;
                }
                return false;
            },
            
            getWaypoint(id) {
                return this.waypoints.find(w => w.id === id);
            },
            
            setActiveWaypoint(id) {
                if (this.getWaypoint(id)) {
                    this.activeWaypointId = id;
                    return true;
                }
                return false;
            },
            
            calculateBearingDistance(fromLat, fromLon, toLat, toLon) {
                if (isNaN(fromLat) || isNaN(fromLon) || isNaN(toLat) || isNaN(toLon)) {
                    console.error('Invalid coordinates:', { fromLat, fromLon, toLat, toLon });
                    return { bearing: 0, distance: 0 };
                }
                
                const lat1 = fromLat * Math.PI / 180;
                const lat2 = toLat * Math.PI / 180;
                const dLon = (toLon - fromLon) * Math.PI / 180;
                
                const y = Math.sin(dLon) * Math.cos(lat2);
                const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
                let bearing = Math.atan2(y, x) * 180 / Math.PI;
                bearing = (bearing + 360) % 360;
                
                const dLat = lat2 - lat1;
                const a = Math.sin(dLat/2) * Math.sin(dLat/2) + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon/2) * Math.sin(dLon/2);
                const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
                const distance = 3440.065 * c;
                
                return { bearing: Math.round(bearing), distance: distance.toFixed(1) };
            },
            
            getWaypointInfo(waypointId) {
                const waypoint = this.getWaypoint(waypointId);
                if (!waypoint) return null;
                
                const { bearing, distance } = this.calculateBearingDistance(Ship.lat, Ship.lon, waypoint.lat, waypoint.lon);
                return { ...waypoint, bearing, distance, isActive: this.activeWaypointId === waypointId };
            },
            
            getAllWaypointsWithInfo() {
                return this.waypoints.map(w => this.getWaypointInfo(w.id));
            },
            
            validateLatLon(lat, lon) {
                if (lat < -90 || lat > 90) return { valid: false, error: 'LAT: -90 to 90' };
                if (lon < -180 || lon > 180) return { valid: false, error: 'LON: -180 to 180' };
                return { valid: true };
            },

            directTo(waypointId) {
                const waypoint = this.getWaypoint(waypointId);
                if (!waypoint) return false;
                
                const { bearing } = this.calculateBearingDistance(Ship.lat, Ship.lon, waypoint.lat, waypoint.lon);
                this.setActiveWaypoint(waypointId);
                Ship.targetHeading = bearing;
                Ship.targetDepth = waypoint.depth;
                return true;
            }
        };
        
        // ========================================
        // VIEW - MAIN DISPLAY MANAGER
        // ========================================

        const Display = {
            screen: document.getElementById('main-screen'),
            screenContent: document.getElementById('main-screen-content'),
            
            updateAll() {
                this.updateScreen();
                this.updateButtons();
                MFDDisplay.updateDisplay();
            },
            
            updateScreen() {
                this.screen.style.backgroundColor = 
                    (Ship.displayMode === 'external' && Ship.lights) ? '#1a3a52' : COLORS.screenBg;
                
                const renderMethod = this[`render${Ship.displayMode.charAt(0).toUpperCase() + Ship.displayMode.slice(1)}`];
                if (renderMethod) renderMethod.call(this);
            },
            
            renderExternal() {
                this.screenContent.innerHTML = `
                    <div class="screen-content">
                        <p class="screen-title">EXTERNAL VIEW</p>
                        <p>Ocean conditions: Normal</p>
                    </div>
                `;
            },

            renderHelm() {
                this.screenContent.innerHTML = `
                    <div style="display: flex; height: 100%; gap: 10px;">
                        <!-- Left Panel: Flight Instruments -->
                        <div style="width: 35%; display: flex; flex-direction: column; gap: 10px; height: 100%;">
                          <div style="
                              position: relative;
                              background-color: ${COLORS.secondaryBg};
                              border: 2px solid ${COLORS.primaryCyan};
                              border-radius: 4px;
                              flex: 1;
                              overflow: hidden;
                          ">
                            <!-- Title -->
                            <div style="
                                color: ${COLORS.primaryGreen};
                                font-weight: bold;
                                font-size: 14px;
                                text-align: center;
                                border-bottom: 1px solid ${COLORS.primaryCyan};
                                padding: 5px 0;
                                position: relative;
                                z-index: 5;
                                background: rgba(17,34,64,0.85);
                            ">
                              FLIGHT INSTRUMENTS
                            </div>

                            <!-- Full background horizon -->
                            <canvas id="canvas-horizon"
                              width="500" height="500"
                              style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%);
                                    width:100%; height:100%); z-index:1;">
                            </canvas>

                            <!-- Speed tape -->
                            <canvas id="canvas-speed"
                              width="60" height="500"
                              style="position:absolute; top:50%; left:0; transform:translateY(-50%); z-index:2;">
                            </canvas>

                            <!-- Depth tape -->
                            <canvas id="canvas-depth"
                              width="60" height="500"
                              style="position:absolute; top:50%; right:0; transform:translateY(-50%); z-index:2;">
                            </canvas>

                            <!-- Heading tape -->
                            <canvas id="canvas-heading"
                              width="500" height="60"
                              style="position:absolute; bottom:0; left:50%; transform:translateX(-50%); z-index:2;">
                            </canvas>
                          </div>
                        </div>
    
                        <!-- Right Panel: Navigation Display (ND) -->
                        <div style="width: 65%; background-color: ${COLORS.screenBg}; border: 2px solid ${COLORS.primaryCyan}; padding: 10px; display: flex; align-items: center; justify-content: center;">
                            <div style="display: flex; flex-direction: column; width: 100%; height: 100%; align-items: center; justify-content: center;">
                                <div style="color: ${COLORS.primaryGreen}; font-weight: bold; font-size: 14px; margin-bottom: 6px; text-align: center; border-bottom: 1px solid ${COLORS.primaryCyan}; padding-bottom: 4px; width: 100%;">NAV DISPLAY</div>
                                <canvas id="canvas-nd" width="1200" height="500"></canvas>
                            </div>
                        </div>
                    </div>
                `;
                Instruments.init();
                Instruments.drawAll(); // includes ND via drawNavigationDisplay()
            },

            renderComms() {
                this.screenContent.innerHTML = `
                    <div style="display: flex; height: 100%; gap: 10px;">
                        <!-- Left Panel: Message List and Comm Status -->
                        <div id="comm-panel" style="width: 35%; display: flex; flex-direction: column; gap: 10px;">
                            <!-- Communication System Status -->
                            <div style="background-color: ${COLORS.secondaryBg}; border: 2px solid ${COLORS.primaryCyan}; 
                                        padding: 10px; border-radius: 4px;">
                                <div style="color: ${COLORS.primaryGreen}; font-weight: bold; font-size: 14px; 
                                            margin-bottom: 8px; text-align: center; border-bottom: 1px solid ${COLORS.primaryCyan}; 
                                            padding-bottom: 5px;">COMM STATUS</div>
                                <div id="comm-status-display" style="font-family: 'Courier New', monospace; font-size: 11px; 
                                                                    line-height: 1.5;"></div>
                            </div>
                            
                            <!-- Message List -->
                            <div style="background-color: ${COLORS.screenBg}; border: 2px solid ${COLORS.primaryCyan}; 
                                        padding: 10px; flex-grow: 1; overflow-y: auto; font-family: 'Courier New', monospace;">
                                <div id="comm-list" style="color: ${COLORS.primaryCyan}; font-size: 12px; line-height: 1.4;"></div>
                            </div>
                        </div>
                        
                        <!-- Right Panel: Message Detail -->
                        <div id="comm-detail" style="width: 65%; background-color: ${COLORS.screenBg}; 
                                                            border: 2px solid ${COLORS.primaryCyan}; padding: 20px; 
                                                            overflow-y: auto; display: flex; flex-direction: column;">
                            <div id="comm-message-detail"></div>
                        </div>
                    </div>
                `;
                
                // Initialize the comm system UI
                CommDisplay.init();
                CommDisplay.updateCommStatus();
            },

            renderSensors() {
                this.screenContent.innerHTML = `
                    <div class="screen-content">
                        <h3 class="screen-subtitle">SENSORS</h3>
                        <p>Sonar: ${Ship.sonar ? 'SCANNING' : 'STANDBY'}</p>
                        <p>[Detailed sensor systems - To be implemented]</p>
                    </div>
                `;
            },

            renderNav() {
                this.screenContent.innerHTML = `
                    <div style="display: flex; height: 100%; gap: 10px;">
                        <!-- Left Panel: FMC -->
                        <div style="width: 30%; display: flex; flex-direction: column; gap: 5px;">
                            <div style="background-color: ${COLORS.screenBg}; border: 2px solid ${COLORS.primaryCyan}; padding: 10px; border-radius: 4px;">
                                <div style="color: ${COLORS.primaryGreen}; font-weight: bold; font-size: 14px; margin-bottom: 8px; text-align: center; border-bottom: 1px solid ${COLORS.primaryCyan}; padding-bottom: 5px;">
                                    NAV FMC
                                </div>
                                <div id="fmc-content" style="color: ${COLORS.primaryCyan}; font-size: 12px; line-height: 1.4; font-family: 'Courier New', monospace; max-height: calc(100% - 40px); overflow-y: auto;"></div>
                            </div>
                        </div>

                        <!-- Right Panel: Navigation Display -->
                        <div style="width: 70%; background-color: ${COLORS.screenBg}; border: 2px solid ${COLORS.primaryCyan}; padding: 10px; display: flex; align-items: center; justify-content: center;">
                            <div style="display: flex; flex-direction: column; width: 100%; height: 100%; align-items: center; justify-content: center;">
                                <div style="color: ${COLORS.primaryGreen}; font-weight: bold; font-size: 14px; margin-bottom: 6px; text-align: center; border-bottom: 1px solid ${COLORS.primaryCyan}; padding-bottom: 4px; width: 100%;">NAV DISPLAY</div>
                                <canvas id="canvas-nav-nd" width="500" height="500"></canvas>
                            </div>
                        </div>
                    </div>
                `;

                NavigationDisplay.drawNavND();
                NavFMC.init();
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
            },

            renderLab() {
                this.screenContent.innerHTML = `
                    <div style="display: flex; height: 100%; gap: 10px;">
                        <!-- Left Panel: Sample Inventory -->
                        <div style="width: 35%; display: flex; flex-direction: column; gap: 10px;">
                            <!-- Storage Status -->
                            <div style="background-color: ${COLORS.secondaryBg}; border: 2px solid ${COLORS.primaryCyan}; 
                                        padding: 10px; border-radius: 4px;">
                                <div style="color: ${COLORS.primaryGreen}; font-weight: bold; font-size: 14px; 
                                            margin-bottom: 8px; text-align: center; border-bottom: 1px solid ${COLORS.primaryCyan}; 
                                            padding-bottom: 5px;">SAMPLE STORAGE</div>
                                <div id="lab-storage-display" style="font-family: 'Courier New', monospace; font-size: 11px; 
                                                                    line-height: 1.5;"></div>
                            </div>
                            
                            <!-- Sample List -->
                            <div style="background-color: ${COLORS.screenBg}; border: 2px solid ${COLORS.primaryCyan}; 
                                        padding: 10px; flex-grow: 1; overflow-y: auto; font-family: 'Courier New', monospace;">
                                <div id="lab-sample-list" style="color: ${COLORS.primaryCyan}; font-size: 12px; line-height: 1.4;"></div>
                            </div>
                        </div>
                        
                        <!-- Right Panel: Sample Detail / Analysis -->
                        <div style="width: 65%; background-color: ${COLORS.screenBg}; 
                                    border: 2px solid ${COLORS.primaryCyan}; padding: 20px; 
                                    overflow-y: auto; display: flex; flex-direction: column;">
                            <div id="lab-sample-detail"></div>
                        </div>
                    </div>
                `;
                
                LabDisplay.init();
            },

            updateInstruments() {
                if (Ship.displayMode === 'helm') {
                    Instruments.drawSpeedTape();
                    Instruments.drawDepthTape();
                    Instruments.drawHeadingTape();
                }
            },
            
            updateButtons() {
                document.querySelectorAll('#display-selector button').forEach(btn => btn.classList.remove('active'));
                
                const activeBtn = document.getElementById(`btn-${Ship.displayMode}`);
                if (activeBtn) activeBtn.classList.add('active');
                MFDDisplay.setMode(Ship.displayMode);
            }
        };

        // ========================================
        // VIEW - INSTRUMENTS (HELM)
        // 🔧 To move later to Instruments.js
        // ========================================

        const Instruments = {
            speedCtx: null,
            depthCtx: null,
            horizonCtx: null,
            headingCtx: null,
            ndCtx: null,
            
            init() {
                const canvases = { speed: 'canvas-speed', depth: 'canvas-depth', horizon: 'canvas-horizon', heading: 'canvas-heading', nd: 'canvas-nd' };
                Object.entries(canvases).forEach(([key, id]) => {
                    const canvas = document.getElementById(id);
                    if (canvas) this[`${key}Ctx`] = canvas.getContext('2d');
                });
                
                const ndCanvas = document.getElementById('canvas-nd');
                if (ndCanvas) ndCanvas.onclick = (e) => NavigationDisplay.handleClick(e, ndCanvas);
            },
            
            drawAll() {
                this.drawSpeedTape();
                this.drawDepthTape();
                this.drawHorizon();
                this.drawHeadingTape();
                this.drawNavigationDisplay();
            },
            
            drawTape(ctx, config) {
                if (!ctx) return;
                
                const { value, target, range, step, pixelsPerUnit, majorInterval, formatValue, isReversed } = config;
                const canvas = ctx.canvas;
                const w = canvas.width, h = canvas.height, cy = h / 2;
                
                ctx.fillStyle = COLORS.screenBg;
                ctx.fillRect(0, 0, w, h);
                
                ctx.strokeStyle = COLORS.primaryCyan;
                ctx.fillStyle = COLORS.primaryCyan;
                ctx.font = '14px Courier New';
                ctx.textAlign = 'right';
                ctx.lineWidth = 1;
                
                const start = Math.floor((value - range) / step) * step;
                const end = Math.ceil((value + range) / step) * step;
                
                for (let val = start; val <= end; val += step) {
                    if (val < 0 && config.noNegative) continue;
                    
                    const offset = (val - value) * pixelsPerUnit * (isReversed ? 1 : -1);
                    const y = cy + offset;
                    
                    if (y > 10 && y < h - 10) {
                        ctx.beginPath();
                        ctx.moveTo(w - 15, y);
                        ctx.lineTo(w - 5, y);
                        ctx.stroke();
                        
                        if (val % majorInterval === 0) {
                            ctx.fillText(formatValue(val), w - 18, y + 4);
                        }
                    }
                }
                
                if (target !== null) {
                    const bugY = cy + (target - value) * pixelsPerUnit * (isReversed ? 1 : -1);
                    if (bugY > 0 && bugY < h) {
                        ctx.fillStyle = COLORS.primaryOrange;
                        ctx.beginPath();
                        ctx.moveTo(5, bugY);
                        ctx.lineTo(15, bugY - 5);
                        ctx.lineTo(15, bugY + 5);
                        ctx.fill();
                        
                        ctx.font = '10px Courier New';
                        ctx.textAlign = 'left';
                        ctx.fillText(target, 18, bugY + 3);
                    }
                }
                
                ctx.fillStyle = COLORS.secondaryBg;
                ctx.fillRect(0, cy - 18, w, 36);
                ctx.strokeStyle = COLORS.primaryGreen;
                ctx.lineWidth = 2;
                ctx.strokeRect(0, cy - 18, w, 36);
                
                ctx.fillStyle = value < 0 ? COLORS.errorRed : COLORS.primaryGreen;
                ctx.font = 'bold 18px Courier New';
                ctx.textAlign = 'center';
                ctx.fillText(formatValue(value), w / 2, cy + 6);
                
                if (config.rate !== undefined && Math.abs(config.rate) > config.rateThreshold) {
                    this.drawTrendArrow(ctx, config.rate, cy, w, h, isReversed);
                }
            },
            
            drawTrendArrow(ctx, rate, cy, w, h, isReversed) {
                const arrowX = isReversed ? 10 : w - 10;
                const arrowBaseY = cy + 25;
                const isIncreasing = isReversed ? rate > 0 : rate < 0;
                
                ctx.strokeStyle = isIncreasing ? COLORS.primaryGreen : COLORS.errorRed;
                ctx.fillStyle = isIncreasing ? COLORS.primaryGreen : COLORS.errorRed;
                ctx.lineWidth = 2;
                
                ctx.beginPath();
                if (isIncreasing) {
                    ctx.moveTo(arrowX, arrowBaseY - 8);
                    ctx.lineTo(arrowX - 4, arrowBaseY);
                    ctx.lineTo(arrowX + 4, arrowBaseY);
                } else {
                    ctx.moveTo(arrowX, arrowBaseY);
                    ctx.lineTo(arrowX - 4, arrowBaseY - 8);
                    ctx.lineTo(arrowX + 4, arrowBaseY - 8);
                }
                ctx.closePath();
                ctx.fill();
                
                ctx.font = '9px Courier New';
                ctx.textAlign = isReversed ? 'left' : 'right';
                ctx.fillText(Math.abs(rate).toFixed(1), arrowX + (isReversed ? -3 : 3), arrowBaseY + 12);
            },

            drawSpeedTape() {
                this.drawTape(this.speedCtx, {
                    value: Ship.speed, target: Ship.targetSpeed, range: 30, step: 5,
                    pixelsPerUnit: 6, majorInterval: 10, formatValue: v => v.toString(),
                    isReversed: false, rate: Ship.speedRate, rateThreshold: 0.1
                });
            },
            
            drawDepthTape() {
                this.drawTape(this.depthCtx, {
                    value: Ship.depth, target: Ship.targetDepth, range: 500, step: 100,
                    pixelsPerUnit: 0.3, majorInterval: 200, formatValue: v => v.toString(),
                    isReversed: true, noNegative: true, rate: Ship.depthRate, rateThreshold: 0.5
                });
            },
            
            drawHorizon() {
                if (!this.horizonCtx) return;
                
                const ctx = this.horizonCtx;
                const canvas = ctx.canvas;
                const centerX = canvas.width / 2;
                const centerY = canvas.height / 2;
                
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                
                const pitch = Math.sin(Date.now() / 1500) * 15;
                
                ctx.fillStyle = COLORS.horizonSky;
                ctx.fillRect(0, 0, canvas.width, centerY + pitch);
                ctx.fillStyle = COLORS.horizonWater;
                ctx.fillRect(0, centerY + pitch, canvas.width, canvas.height);
                
                ctx.strokeStyle = COLORS.primaryCyan;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(0, centerY + pitch);
                ctx.lineTo(canvas.width, centerY + pitch);
                ctx.stroke();
                
                ctx.strokeStyle = COLORS.primaryCyan;
                ctx.lineWidth = 1;
                ctx.font = '11px Courier New';
                ctx.fillStyle = COLORS.primaryCyan;
                
                for (let angle = -20; angle <= 20; angle += 10) {
                    if (angle === 0) continue;
                    const y = centerY + pitch - angle * 2.5;
                    if (y > 20 && y < canvas.height - 20) {
                        ctx.beginPath();
                        ctx.moveTo(centerX - 40, y);
                        ctx.lineTo(centerX + 40, y);
                        ctx.stroke();
                        
                        ctx.textAlign = 'right';
                        ctx.fillText(angle + '°', centerX - 45, y + 4);
                        ctx.textAlign = 'left';
                        ctx.fillText(angle + '°', centerX + 45, y + 4);
                    }
                }
                
                ctx.strokeStyle = COLORS.primaryGreen;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.moveTo(centerX - 50, centerY);
                ctx.lineTo(centerX - 10, centerY);
                ctx.moveTo(centerX + 10, centerY);
                ctx.lineTo(centerX + 50, centerY);
                ctx.stroke();
                
                ctx.fillStyle = COLORS.primaryGreen;
                ctx.beginPath();
                ctx.arc(centerX, centerY, 3, 0, Math.PI * 2);
                ctx.fill();
            },

            drawHeadingTape() {
                if (!this.headingCtx) return;

                const ctx = this.headingCtx;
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
                        
                        if (displayHeading % 10 === 0) {
                            ctx.fillText(displayHeading, x, h - 25);
                        }
                        if (cardinals[displayHeading]) {
                            ctx.fillText(cardinals[displayHeading], x, h - 40);
                        }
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

            drawNavigationDisplay() {
                NavigationDisplay.drawHelmND();
            }
        };

        // ========================================
        // VIEW - NAVIGATION DISPLAY SYSTEM
        // ========================================

        const NavigationDisplay = {
            // === CORE DRAWING METHODS ===
            
            /**
             * Main entry point - draws complete ND on any canvas
             * @param {string} canvasId - ID of canvas element
             * @param {object} options - Display options
             */

            drawHelmND() {
              this.draw('canvas-nd', {
                showLabels: true,
                ownshipSize: 'normal',
                enableClick: true,
                headingBoxY: 25,
                viewMode: Ship.ndViewMode // 'forward' | 'full'
              });
            },
            
            drawNavND() {
              this.draw('canvas-nav-nd', {
                showLabels: true,
                ownshipSize: 'large',
                enableClick: true,
                headingBoxY: 30,
                viewMode: 'full'
              });
            },

            draw(canvasId, options = {}) {
              const canvas = document.getElementById(canvasId);
              if (!canvas) return;

              const ctx = canvas.getContext('2d');
              const w = canvas.width;
              const h = canvas.height;

              // Choose mode: explicit in options; otherwise Helm uses Ship.ndViewMode, Nav uses 'full'
              const inferred = (canvasId === 'canvas-nd') ? (Ship.ndViewMode || 'forward') : 'full';
              const view = options.viewMode || inferred; // 'forward' | 'full'

              // Circle geometry to FILL the canvas in both modes
              let centerX = w / 2;
              let centerY, radius;

              if (view === 'forward') {
                // Reserve bottom margin equal to the ownship triangle height (+padding) so the apex is visible
                const shipTriangleH = (options.ownshipSize === 'large') ? 24 : (options.ownshipSize === 'small') ? 18 : 20;
                const ownshipMargin = shipTriangleH + 8; // padding below the apex
                radius = Math.min(w / 2, h - ownshipMargin);
                centerY = radius; // top of arc at y=0; apex inside canvas at y=centerY
              } else {
                // Full circle inside canvas with a small margin
                const margin = options.padding ?? 20;
                radius = Math.min(w, h) / 2 - margin;
                centerY = h / 2;
              }

              // Ownship placement
              const ownshipY = centerY; // Apex of ownship = ship position = range-ring center

              // Background
              ctx.clearRect(0, 0, w, h);
              ctx.fillStyle = COLORS.screenBg;
              ctx.fillRect(0, 0, w, h);

              // Rotating compass rose
              ctx.save();
              ctx.translate(centerX, centerY);
              ctx.rotate(-(Ship.heading + 90) * Math.PI / 180);
              this.drawCompassRose(ctx, radius);
              ctx.restore();

              // Static overlays
              this.drawRangeRings(ctx, centerX, centerY, radius, Ship.ndRange);
              this.drawWaypoints(ctx, centerX, centerY, radius, Ship.ndRange, Ship.heading, !!options.showLabels);

              // Ownship + heading box
              this.drawOwnship(ctx, centerX, ownshipY, options.ownshipSize || 'normal');
              this.drawHeadingBox(ctx, centerX, centerY, Ship.heading, options.headingBoxY || 25);

              if (options.showRange !== false) this.drawRangeIndicator(ctx, w, h);
              if (options.showPosition !== false) this.drawPositionInfo(ctx, w, h);

              // Click to add waypoint
              if (options.enableClick) {
                canvas.onclick = (e) => this.handleClick(e, canvas);
              }
            },
            
            // === RENDERING PRIMITIVES ===
            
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

                    if (deg % 30 === 0) {
                        const textX = Math.cos(angle) * (radius - 35);
                        const textY = Math.sin(angle) * (radius - 35);
                        const displayDeg = deg === 0 ? 360 : deg;

                        ctx.save();
                        ctx.translate(textX, textY);
                        ctx.rotate(angle + Math.PI / 2);
                        ctx.fillText(displayDeg.toString(), 0, 0);
                        ctx.restore();
                    }
                }

                const cardinals = [
                    { dir: 'N', angle: 0 }, { dir: 'E', angle: 90 },
                    { dir: 'S', angle: 180 }, { dir: 'W', angle: 270 }
                ];

                ctx.font = 'bold 24px Arial';
                cardinals.forEach(({ dir, angle }) => {
                    const rad = angle * Math.PI / 180;
                    const x = Math.cos(rad) * (radius - 60);
                    const y = Math.sin(rad) * (radius - 60);
                    ctx.save();
                    ctx.translate(x, y);
                    ctx.rotate(rad + Math.PI / 2);
                    ctx.fillText(dir, 0, 0);
                    ctx.restore();
                });
            },
            
            drawRangeRings(ctx, centerX, centerY, radius, range) {
                ctx.strokeStyle = COLORS.textGray;
                ctx.lineWidth = 1;
                ctx.setLineDash([5, 5]);

                for (let i = 1; i < 4; i++) {
                    const ringRadius = (i / 4) * radius;
                    ctx.beginPath();
                    ctx.arc(centerX, centerY, ringRadius, 0, Math.PI * 2);
                    ctx.stroke();
                }

                ctx.setLineDash([]);
                ctx.fillStyle = COLORS.textGray;
                ctx.font = '13px Courier New';
                ctx.textAlign = 'center';

                const labelAngles = [-135 * Math.PI / 180, -45 * Math.PI / 180];
                labelAngles.forEach(angle => {
                    for (let i = 1; i < 4; i++) {
                        const ringRadius = (i / 4) * radius;
                        const distance = (i / 4) * range;
                        const x = centerX + Math.cos(angle) * ringRadius;
                        const y = centerY + Math.sin(angle) * ringRadius;
                        ctx.fillText(distance.toFixed(1), x, y);
                    }
                });
            },
            
            drawWaypoints(ctx, centerX, centerY, radius, range, heading, showLabels) {
                if (!WaypointSystem.waypoints.length) return;
                
                
                WaypointSystem.waypoints.forEach(wp => {
                    ctx.save();
                    ctx.strokeStyle = wp.color;
                    ctx.fillStyle = wp.color;

                    // Convert waypoint lat/lon to display coordinates
                    const pos = NavigationDisplay.latLonToScreen(wp.lat, wp.lon, centerX, centerY, radius, range, heading);
                    if (!pos) { ctx.restore(); return; }

                    // Draw different symbols per category
                    const size = 6;
                    ctx.beginPath();

                    switch (wp.category) {
                        case 'NAVIGATION':
                            ctx.arc(pos.x, pos.y, size, 0, 2 * Math.PI);
                            break;
                        case 'CONTROL':
                            ctx.moveTo(pos.x, pos.y - size);
                            ctx.lineTo(pos.x + size, pos.y + size);
                            ctx.lineTo(pos.x - size, pos.y + size);
                            ctx.closePath();
                            break;
                        case 'RESEARCH':
                            ctx.moveTo(pos.x, pos.y - size);
                            ctx.lineTo(pos.x + size, pos.y);
                            ctx.lineTo(pos.x, pos.y + size);
                            ctx.lineTo(pos.x - size, pos.y);
                            ctx.closePath();
                            break;
                        default:
                            ctx.arc(pos.x, pos.y, size, 0, 2 * Math.PI);
                    }
                    ctx.stroke();
                    ctx.fill();

                    // Label with name
                    if (showLabels) {
                        ctx.font = '12px sans-serif';
                        ctx.textAlign = 'center';
                        ctx.fillText(wp.name, pos.x, pos.y - 10);
                    }

                    ctx.restore();
                });
            },

            // Helper: Convert lat/lon to screen coordinates for ND
            latLonToScreen(lat, lon, centerX, centerY, radius, range, heading) {
                // If called as NavigationDisplay.latLonToScreen(wp.lat, wp.lon), fallback to Ship position
                // Use Ship.lat, Ship.lon as center
                if (typeof centerX === 'undefined') {
                    // fallback for usage: NavigationDisplay.latLonToScreen(lat, lon)
                    // Assume ND radius 200, range Ship.ndRange, heading Ship.heading, center at (200,200)
                    centerX = 200;
                    centerY = 200;
                    radius = 200;
                    range = Ship.ndRange;
                    heading = Ship.heading;
                }
                // Calculate bearing/distance from ownship to waypoint
                const { bearing, distance } = WaypointSystem.calculateBearingDistance(Ship.lat, Ship.lon, lat, lon);
                if (distance > range) return null;
                const angle = (bearing - heading) * Math.PI / 180;
                const distPx = (distance / range) * radius;
                const x = centerX + Math.sin(angle) * distPx;
                const y = centerY - Math.cos(angle) * distPx;
                return { x, y };
            },
            
            drawWaypointSymbol(ctx, x, y, type, color, isActive) {
                const size = isActive ? 6 : 5;
                ctx.fillStyle = color;
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                
                if (['WAYPOINT', 'TURN', 'GATE', 'BOUNDARY'].includes(type)) {
                    ctx.beginPath();
                    ctx.moveTo(x, y - size);
                    ctx.lineTo(x + size, y);
                    ctx.lineTo(x, y + size);
                    ctx.lineTo(x - size, y);
                    ctx.closePath();
                    ctx.fill();
                } else if (['WRECK', 'REEF', 'HAZARD'].includes(type)) {
                    ctx.beginPath();
                    ctx.moveTo(x, y - size);
                    ctx.lineTo(x + size, y + size);
                    ctx.lineTo(x - size, y + size);
                    ctx.closePath();
                    ctx.fill();
                } else if (['HARBOR', 'MARKER'].includes(type)) {
                    ctx.fillRect(x - size, y - size, size * 2, size * 2);
                } else {
                    ctx.beginPath();
                    ctx.arc(x, y, size, 0, Math.PI * 2);
                    ctx.fill();
                }
            },
            
            drawOwnship(ctx, x, y, size = 'normal') {
              ctx.save();
              ctx.strokeStyle = COLORS.textWhite;
              ctx.lineWidth = 2;
              ctx.fillStyle = COLORS.textWhite;

              // Preserve your current scaling
              const h = (size === 'large') ? 24 : (size === 'small') ? 18 : 20;
              const base = h * 0.8;

              // Instead of centering on (x, y), treat it as the TOP (apex) of the triangle
              const apexX = x;
              const apexY = y;           // Ship position = range-ring center
              const baseY = y + h;       // Base sits below the apex

              const leftX = x - base / 2;
              const rightX = x + base / 2;

              // Draw your same shape — apex up
              ctx.beginPath();
              ctx.moveTo(apexX, apexY);      // apex (ship position)
              ctx.lineTo(leftX, baseY);
              ctx.lineTo(rightX, baseY);
              ctx.closePath();
              ctx.stroke();

              ctx.restore();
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
            
            // === INTERACTION ===
            handleClick(event, canvas) {
              const rect = canvas.getBoundingClientRect();
              const x = event.clientX - rect.left;
              const y = event.clientY - rect.top;

              const w = canvas.width;
              const h = canvas.height;
              const isHelm = canvas.id === 'canvas-nd';
              const view = isHelm ? (Ship.ndViewMode || 'forward') : 'full';

              // Same geometry as draw()
              let centerX = w / 2;
              let centerY, radius;
              if (view === 'forward') {
                const shipTriangleH = (canvas.id === 'canvas-nav-nd') ? 24 : 20; // nav uses 'large', helm uses 'normal'
                const ownshipMargin = shipTriangleH + 8;
                radius = Math.min(w / 2, h - ownshipMargin);
                centerY = radius;
              } else {
                const margin = 20;
                radius = Math.min(w, h) / 2 - margin;
                centerY = h / 2;
              }

              const relX = x - centerX;
              const relY = y - centerY;

              // Bearing clockwise from up; then add ship heading
              const angle = Math.atan2(relX, -relY) * 180 / Math.PI;
              const bearing = Utils.normalizeHeading(Ship.heading + angle);

              // Range in current ND range units
              const distance = Math.sqrt(relX * relX + relY * relY) / radius * Ship.ndRange;

              // Convert to lat/lon (assumes ND range in NM)
              const dNm = distance;
              const brgRad = bearing * Math.PI / 180;

              const R = 3440.065; // Earth radius (NM)
              const lat1 = Ship.lat * Math.PI / 180;
              const lon1 = Ship.lon * Math.PI / 180;
              const dr = dNm / R;

              const lat2 = Math.asin(Math.sin(lat1) * Math.cos(dr) + Math.cos(lat1) * Math.sin(dr) * Math.cos(brgRad));
              const lon2 = lon1 + Math.atan2(
                Math.sin(brgRad) * Math.sin(dr) * Math.cos(lat1),
                Math.cos(dr) - Math.sin(lat1) * Math.sin(lat2)
              );

              const lat = lat2 * 180 / Math.PI;
              const lon = lon2 * 180 / Math.PI;

              WaypointSystem.createWaypoint(null, lat, lon, Ship.depth, 'NAVIGATION', 'WAYPOINT');

              // Refresh active display
              if (Ship.displayMode === 'nav') {
                if (typeof NavFMC !== 'undefined' && NavFMC && typeof NavFMC.update === 'function') {
                  NavFMC.update();
                }
                NavigationDisplay.drawNavND();
              } else {
                NavigationDisplay.drawHelmND();
              }
            }
        };

        // ========================================
        // VIEW - NAVIGATION FMC DISPLAY
        // ========================================

        const NavFMC = {
            currentPage: 0,
            itemsPerPage: 10,
            
            init() {
                const prevBtn = document.getElementById('fmc-prev');
                const nextBtn = document.getElementById('fmc-next');
                
                if (prevBtn) prevBtn.onclick = () => this.prevPage();
                if (nextBtn) nextBtn.onclick = () => this.nextPage();
                
                this.update();
            },
            
            update() {
                const content = document.getElementById('fmc-content');
                if (!content) return;
                
                const waypoints = WaypointSystem.getAllWaypointsWithInfo();
                
                if (waypoints.length === 0) {
                    content.innerHTML = `
                        <div style="text-align: center; padding: 20px;">
                            <p style="color: ${COLORS.textGray};">NO WAYPOINTS</p>
                            <p style="color: ${COLORS.textGray}; font-size: 10px; margin-top: 10px;">
                                Click ND to add<br>or use MFD WPT menu
                            </p>
                        </div>
                    `;
                    return;
                }
                
                let html = `<div style="border-bottom: 1px solid ${COLORS.primaryCyan}; padding-bottom: 5px; margin-bottom: 5px;">`;
                html += `<span style="color: ${COLORS.primaryGreen};">WAYPOINTS (${waypoints.length})</span></div>`;
                
                const startIdx = this.currentPage * this.itemsPerPage;
                const endIdx = Math.min(startIdx + this.itemsPerPage, waypoints.length);
                const pageWaypoints = waypoints.slice(startIdx, endIdx);
                
                pageWaypoints.forEach((wpt, idx) => {
                    const isActive = wpt.isActive;
                    const color = isActive ? COLORS.primaryGreen : COLORS.textWhite;
                    const marker = isActive ? '▶' : ' ';
                    const num = startIdx + idx + 1;
                    
                    html += `<div style="color: ${color}; margin: 3px 0; font-size: 11px; cursor: pointer; padding: 2px;" 
                                onmouseover="this.style.backgroundColor='${COLORS.buttonActive}'" 
                                onmouseout="this.style.backgroundColor='transparent'"
                                onclick="WaypointSystem.directTo(${wpt.id}); NavFMC.update(); NavigationDisplay.drawNavND();">`;
                    html += `${marker}${String(num).padStart(2, '0')} ${(wpt.name + ' '.repeat(12)).substring(0, 12)}</div>`;
                    
                    html += `<div style="color: ${COLORS.textGray}; margin-left: 15px; font-size: 10px;">`;
                    html += `${wpt.bearing.toString().padStart(3, '0')}° ${wpt.distance}nm ${wpt.category.substring(0,3)}</div>`;
                });
                
                const totalPages = Math.ceil(waypoints.length / this.itemsPerPage);
                if (totalPages > 1) {
                    html += `<div style="border-top: 1px solid ${COLORS.textGray}; margin-top: 10px; padding-top: 5px; text-align: center; color: ${COLORS.textGray}; font-size: 10px;">`;
                    html += `PAGE ${this.currentPage + 1}/${totalPages}</div>`;
                }
                
                content.innerHTML = html;
            },
            
            nextPage() {
                const totalPages = Math.ceil(WaypointSystem.waypoints.length / this.itemsPerPage);
                if (this.currentPage < totalPages - 1) {
                    this.currentPage++;
                    this.update();
                }
            },
            
            prevPage() {
                if (this.currentPage > 0) {
                    this.currentPage--;
                    this.update();
                }
            }
        };

        // ========================================
        // MFD CORE SYSTEM
        // ========================================

        const MFD = {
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
                    if (this.currentPage?.handleSoftKey) {
                        this.currentPage.handleSoftKey(key);
                    }
                } else if (/^[A-Z0-9]$/i.test(key)) {
                    this.inputBuffer += key;
                    if (this.currentPage?.updateDisplay) this.currentPage.updateDisplay();
                } else if (key === 'ENT') {
                    if (this.currentPage?.handleInput) {
                        this.currentPage.handleInput(this.inputBuffer);
                    }
                } else if (key === 'CLR') {
                    this.inputBuffer = '';
                    if (this.currentPage?.updateDisplay) this.currentPage.updateDisplay();
                } else if (key === 'SPC') {
                    this.inputBuffer += ' ';
                    if (this.currentPage?.updateDisplay) this.currentPage.updateDisplay();
                } else if (key === 'BCK') {
                    this.inputBuffer = this.inputBuffer.slice(0, -1);
                    if (this.currentPage?.updateDisplay) this.currentPage.updateDisplay();
                } else if (key === '.') {
                    this.inputBuffer += '.';
                    if (this.currentPage?.updateDisplay) this.currentPage.updateDisplay();
                } else if (key === '+/-') {
                    if (this.inputBuffer.startsWith('-')) {
                        this.inputBuffer = this.inputBuffer.slice(1);
                    } else {
                        this.inputBuffer = '-' + this.inputBuffer;  // Remove the length check
                    }
                    if (this.currentPage?.updateDisplay) this.currentPage.updateDisplay();
                }
            },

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
                const numPad = document.querySelector('.mfd-number-grid');
                const letterPad = document.querySelector('.mfd-letter-grid');
                if (numPad) numPad.classList.add('active');
                if (letterPad) letterPad.classList.add('active');
            },

            hideKeypads() {
                const numPad = document.querySelector('.mfd-number-grid');
                const letterPad = document.querySelector('.mfd-letter-grid');
                if (numPad) numPad.classList.remove('active');
                if (letterPad) letterPad.classList.remove('active');
            }
        };

        // ========================================
        // MFD PAGES
        // ========================================

        // EXTERNAL MAIN PAGE (placeholder)
        const ExternalMainPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                // No functions yet
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'EXTERNAL';
                MFD.displayLines[1].textContent = Ship.getTime('utc');
                MFD.displayLines[2].textContent = Ship.formatPosition();
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.hideSoftKeys([1, 2, 3, 4, 5, 6, 7, 8, 9]);
            },

            exit() {}
        };

        // ENGINEERING MAIN PAGE (placeholder)
        const EngineeringMainPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                // No functions yet
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'ENGINEERING';
                MFD.displayLines[1].textContent = Ship.getTime('utc');
                MFD.displayLines[2].textContent = Ship.formatPosition();
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.hideSoftKeys([1, 2, 3, 4, 5, 6, 7, 8, 9]);
            },

            exit() {}
        };

        // HELM MAIN PAGE
        const HelmMainPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F4': MFD.setPage(SpeedPage); break;
                    case 'F5': MFD.setPage(HeadingPage); break;
                    case 'F6': MFD.setPage(DepthPage); break;
                    case 'F7': MFD.setPage(RangePage); break;
                    case 'F8':
                      Ship.toggleNDView();
                      this.updateDisplay();
                      if (Ship.displayMode === 'helm') NavigationDisplay.drawHelmND();
                      break;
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
                MFD.setSoftKeyLabel(4, 'SPEED');
                MFD.setSoftKeyLabel(5, 'HEADING');
                MFD.setSoftKeyLabel(6, 'DEPTH');
                MFD.setSoftKeyLabel(7, 'RANGE');
                MFD.setSoftKeyLabel(8, Ship.ndViewMode === 'forward' ? 'VIEW:FULL' : 'VIEW:FWD');
                MFD.hideSoftKeys([1, 2, 3, 9]);
            },

            exit() {}
        };

        // SPEED SUB-PAGE
        const SpeedPage = {
            enter() {
                MFD.showKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F2': Ship.adjustSpeed(5); this.updateDisplay(); Display.updateInstruments(); break;
                    case 'F5': MFD.setPage(HelmMainPage); break;
                    case 'F8': Ship.adjustSpeed(-5); this.updateDisplay(); Display.updateInstruments(); break;
                }
            },

            handleInput(input) {
                const value = parseFloat(input);
                if (!isNaN(value) && value >= CONFIG.SPEED.MIN && value <= CONFIG.SPEED.MAX) {
                    Ship.targetSpeed = value;
                    MFD.scrollDisplay(`SPD SET: ${value} kts`);
                    Display.updateInstruments();
                } else {
                    MFD.scrollDisplay(`ERR: ${CONFIG.SPEED.MIN}-${CONFIG.SPEED.MAX}`);
                }
                MFD.inputBuffer = '';
                this.updateDisplay();
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'SPEED';
                MFD.displayLines[1].textContent = `${Ship.speed} → ${Ship.targetSpeed} kts`;
                MFD.displayLines[2].textContent = MFD.inputBuffer ? `> ${MFD.inputBuffer}` : '> ENT SPEED';
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(2, '↑');
                MFD.setSoftKeyLabel(5, 'SPEED');
                MFD.setSoftKeyLabel(8, '↓');
                MFD.hideSoftKeys([1, 3, 4, 6, 7, 9]);
            },

            exit() {
                MFD.hideKeypads();
            }
        };

        // HEADING SUB-PAGE
        const HeadingPage = {
            enter() {
                MFD.showKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F4': Ship.adjustHeading(-10); this.updateDisplay(); Display.updateInstruments(); break;
                    case 'F5': MFD.setPage(HelmMainPage); break;
                    case 'F6': Ship.adjustHeading(10); this.updateDisplay(); Display.updateInstruments(); break;
                }
            },

            handleInput(input) {
                const value = parseFloat(input);
                if (!isNaN(value) && value >= 0 && value <= 360) {
                    Ship.targetHeading = Utils.normalizeHeading(value);
                    MFD.scrollDisplay(`HDG SET: ${value}°`);
                    Display.updateInstruments();
                } else {
                    MFD.scrollDisplay('ERR: 0-360');
                }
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

            exit() {
                MFD.hideKeypads();
            }
        };

        // DEPTH SUB-PAGE
        const DepthPage = {
            enter() {
                MFD.showKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F2': Ship.adjustDepth(-100); this.updateDisplay(); Display.updateInstruments(); break;
                    case 'F5': MFD.setPage(HelmMainPage); break;
                    case 'F8': Ship.adjustDepth(100); this.updateDisplay(); Display.updateInstruments(); break;
                }
            },

            handleInput(input) {
                const value = parseFloat(input);
                if (!isNaN(value) && value >= CONFIG.DEPTH.MIN && value <= CONFIG.DEPTH.MAX) {
                    Ship.targetDepth = value;
                    MFD.scrollDisplay(`DEP SET: ${value}m`);
                    Display.updateInstruments();
                } else {
                    MFD.scrollDisplay(`ERR: ${CONFIG.DEPTH.MIN}-${CONFIG.DEPTH.MAX}`);
                }
                MFD.inputBuffer = '';
                this.updateDisplay();
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'DEPTH';
                MFD.displayLines[1].textContent = `${Ship.depth}m → ${Ship.targetDepth}m`;
                MFD.displayLines[2].textContent = MFD.inputBuffer ? `> ${MFD.inputBuffer}` : '> ENT DEPTH';
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(2, '↑');
                MFD.setSoftKeyLabel(5, 'DEPTH');
                MFD.setSoftKeyLabel(8, '↓');
                MFD.hideSoftKeys([1, 3, 4, 6, 7, 9]);
            },

            exit() {
                MFD.hideKeypads();
            }
        };

        // RANGE SUB-PAGE
        const RangePage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F2': 
                        Ship.increaseNDRange(); 
                        this.updateDisplay(); 
                        if (Ship.displayMode === 'helm') Instruments.drawNavigationDisplay();
                        if (Ship.displayMode === 'nav') NavigationDisplay.draw();
                        break;
                    case 'F5': MFD.setPage(HelmMainPage); break;
                    case 'F8': 
                        Ship.decreaseNDRange(); 
                        this.updateDisplay(); 
                        if (Ship.displayMode === 'helm') Instruments.drawNavigationDisplay();
                        if (Ship.displayMode === 'nav') NavigationDisplay.draw();
                        break;
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'ND RANGE';
                MFD.displayLines[1].textContent = `${Ship.ndRange}nm`;
                MFD.displayLines[2].textContent = 'USE ↑/↓';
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

        // NAV MAIN PAGE
        const NavMainPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F5': MFD.setPage(WaypointMenuPage); break;
                    case 'F7': MFD.setPage(RangePage); break;
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'NAVIGATION';
                MFD.displayLines[1].textContent = Ship.getTime('utc');
                MFD.displayLines[2].textContent = Ship.formatPosition();
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(5, 'WAYPT');
                MFD.setSoftKeyLabel(7, 'RANGE');
                MFD.hideSoftKeys([1, 2, 3, 4, 6, 8, 9]);
            },

            exit() {}
        };

        // COMM MAIN PAGE
        const CommMainPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F8': MFD.setPage(MissionMainPage); break;
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'COMMUNICATIONS';
                MFD.displayLines[1].textContent = `${Ship.speed}kts ${Ship.heading}° ${Ship.depth}m`;
                MFD.displayLines[2].textContent = Ship.formatPosition();
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(8, 'TASKS');
                MFD.hideSoftKeys([1, 2, 3, 4, 5, 6, 7, 9]);
            },

            exit() {}
        };

        // SENSORS MAIN PAGE
        const SensorsMainPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F5': MFD.setPage(NavMainPage); break; // Change to sonar sub-page
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'SENSORS';
                MFD.displayLines[1].textContent = `${Ship.speed}kts ${Ship.heading}° ${Ship.depth}m`;
                MFD.displayLines[2].textContent = Ship.formatPosition();
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.hideSoftKeys([1, 2, 3, 4, 5, 6, 7, 8, 9]);
            },

            exit() {}
        };

        // LAB MAIN PAGE
        const LabMainPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F2': MFD.setPage(CollectSamplePage); break;
                    case 'F3': MFD.setPage(AnalyzeSamplePage); break;
                    case 'F4': MFD.setPage(DeleteSamplePage); break;
                }
            },

            updateDisplay() {
                const storage = LabSystem.getStorageInfo();
                const analyzing = LabSystem.analysisQueue.length;
                
                MFD.displayLines[0].textContent = 'SCIENCE LAB';
                MFD.displayLines[1].textContent = `${storage.used}/${storage.capacity} SAMPLES`;
                MFD.displayLines[2].textContent = `${analyzing} ANALYZING`;
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(2, 'COLLECT');
                MFD.setSoftKeyLabel(3, 'ANALYZE');
                MFD.setSoftKeyLabel(4, 'DELETE');
                MFD.hideSoftKeys([1, 5, 6, 7, 8, 9]);
            },

            exit() {}
        };

        // COLLECT SAMPLE PAGE
        const CollectSamplePage = {
            sampleTypes: ['WATER', 'BIOLOGICAL', 'SEDIMENT', 'CHEMICAL'],
            
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                const keyNum = parseInt(key.substring(1));
                
                if (keyNum >= 1 && keyNum <= 4) {
                    const sampleType = this.sampleTypes[keyNum - 1];
                    const check = LabSystem.canCollect(sampleType);
                    
                    if (check.can) {
                        LabSystem.collectSample(sampleType, (success, result) => {
                            if (success) {
                                // Update lab display if visible
                                if (Ship.displayMode === 'lab') {
                                    LabDisplay.refresh();
                                }
                            }
                        });
                    } else {
                        MFD.scrollDisplay(check.reason);
                    }
                } else if (key === 'F5') {
                    MFD.setPage(LabMainPage);
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'COLLECT SAMPLE';
                MFD.displayLines[1].textContent = `${Ship.depth}m ${Ship.speed}kts`;
                MFD.displayLines[2].textContent = 'SELECT TYPE';
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                
                this.sampleTypes.forEach((type, idx) => {
                    const check = LabSystem.canCollect(type);
                    const label = type.substring(0, 3);
                    MFD.setSoftKeyLabel(idx + 1, label);
                    
                    const btn = document.querySelector(`#mfd-panel button[data-key="F${idx + 1}"]`);
                    if (btn) {
                        btn.style.color = check.can ? COLORS.primaryGreen : COLORS.textGray;
                    }
                });
                
                MFD.setSoftKeyLabel(5, 'LAB');
                MFD.hideSoftKeys([6, 7, 8, 9]);
            },

            exit() {
                // Reset button colors
                for (let i = 1; i <= 4; i++) {
                    const btn = document.querySelector(`#mfd-panel button[data-key="F${i}"]`);
                    if (btn) btn.style.color = '';
                }
            }
        };

        // ANALYZE SAMPLE PAGE
        const AnalyzeSamplePage = {
            enter() {
                if (LabSystem.samples.length === 0) {
                    MFD.scrollDisplay('NO SAMPLES');
                    MFD.setPage(LabMainPage);
                    return;
                }
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                if (key === 'F5') {
                    MFD.setPage(LabMainPage);
                    return;
                }
                
                const fNum = parseInt(key.substring(1));
                if (fNum >= 1 && fNum <= 9 && fNum !== 5) {
                    const sampleIndex = fNum - 1;
                    if (sampleIndex < LabSystem.samples.length) {
                        const sample = LabSystem.samples[sampleIndex];
                        
                        LabSystem.analyzeSample(sample.id, (success, result) => {
                            if (!success) {
                                MFD.scrollDisplay(result);
                            } else {
                                // Update lab display if visible
                                if (Ship.displayMode === 'lab') {
                                    LabDisplay.refresh();
                                }
                            }
                        });
                        
                        this.updateDisplay();
                    }
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'ANALYZE SAMPLE';
                MFD.displayLines[1].textContent = 'SELECT SAMPLE';
                MFD.displayLines[2].textContent = `${LabSystem.samples.length} TOTAL`;
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(5, 'LAB');
                
                const keysToHide = [];
                for (let i = 1; i <= 9; i++) {
                    if (i === 5) continue;
                    const sampleIndex = i - 1;
                    if (sampleIndex < LabSystem.samples.length) {
                        const sample = LabSystem.samples[sampleIndex];
                        const label = sample.type.substring(0, 3);
                        MFD.setSoftKeyLabel(i, label);
                        
                        const btn = document.querySelector(`#mfd-panel button[data-key="F${i}"]`);
                        if (btn) {
                            const isAnalyzing = LabSystem.analysisQueue.find(a => a.sampleId === sample.id);
                            btn.style.color = sample.analyzed ? COLORS.primaryGreen : 
                                            isAnalyzing ? COLORS.primaryOrange : COLORS.textWhite;
                        }
                    } else {
                        keysToHide.push(i);
                    }
                }
                MFD.hideSoftKeys(keysToHide);
            },

            exit() {
                // Reset button colors
                for (let i = 1; i <= 9; i++) {
                    if (i === 5) continue;
                    const btn = document.querySelector(`#mfd-panel button[data-key="F${i}"]`);
                    if (btn) btn.style.color = '';
                }
            }
        };

        // DELETE SAMPLE PAGE
        const DeleteSamplePage = {
            enter() {
                if (LabSystem.samples.length === 0) {
                    MFD.scrollDisplay('NO SAMPLES');
                    MFD.setPage(LabMainPage);
                    return;
                }
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                if (key === 'F5') {
                    MFD.setPage(LabMainPage);
                    return;
                }
                
                const fNum = parseInt(key.substring(1));
                if (fNum >= 1 && fNum <= 9 && fNum !== 5) {
                    const sampleIndex = fNum - 1;
                    if (sampleIndex < LabSystem.samples.length) {
                        const sample = LabSystem.samples[sampleIndex];
                        LabSystem.deleteSample(sample.id);
                        MFD.scrollDisplay(`${sample.type} DELETED`);
                        
                        if (Ship.displayMode === 'lab') {
                            LabDisplay.refresh();
                        }
                        
                        if (LabSystem.samples.length === 0) {
                            MFD.setPage(LabMainPage);
                        } else {
                            this.updateDisplay();
                        }
                    }
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'DELETE SAMPLE';
                MFD.displayLines[1].textContent = 'SELECT SAMPLE';
                MFD.displayLines[2].textContent = `${LabSystem.samples.length} SAMPLES`;
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(5, 'LAB');
                
                const keysToHide = [];
                for (let i = 1; i <= 9; i++) {
                    if (i === 5) continue;
                    const sampleIndex = i - 1;
                    if (sampleIndex < LabSystem.samples.length) {
                        const sample = LabSystem.samples[sampleIndex];
                        MFD.setSoftKeyLabel(i, sample.type.substring(0, 3));
                    } else {
                        keysToHide.push(i);
                    }
                }
                MFD.hideSoftKeys(keysToHide);
            },

            exit() {}
        };


        // WAYPOINT MENU SUB-PAGE
        const WaypointMenuPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F2': MFD.setPage(AddWaypointPage); break;
                    case 'F5': MFD.setPage(NavMainPage); break;
                    case 'F1': MFD.setPage(DirectToPage); break;
                    case 'F3': MFD.setPage(DeleteWaypointPage); break;
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'WAYPOINTS';
                MFD.displayLines[1].textContent = Ship.getTime('utc');
                MFD.displayLines[2].textContent = Ship.formatPosition();
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(1, 'D→');
                MFD.setSoftKeyLabel(2, 'ADD');
                MFD.setSoftKeyLabel(3, 'DEL');
                MFD.setSoftKeyLabel(5, 'WAYPT');
                MFD.hideSoftKeys([4, 6, 7, 8, 9]);
            },

            exit() {}
        };

        // ADD WAYPOINT SUB-PAGE
        const AddWaypointPage = {
            steps: ['lat', 'lon', 'depth', 'category', 'type', 'name'],
            stepIndex: 0,
            tempWaypoint: {},
            categoryIndex: 0,
            categories: ['NAVIGATION', 'CONTROL', 'RESEARCH'],

            enter() {
                this.stepIndex = 0;
                this.categoryIndex = 0;
                this.tempWaypoint = {
                    name: 'WPT' + WaypointSystem.nextId,
                    lat: Ship.lat,
                    lon: Ship.lon,
                    depth: Ship.depth,
                    category: 'NAVIGATION',
                    type: 'WAYPOINT'
                };
                MFD.showKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                const step = this.steps[this.stepIndex];
                
                // --- F5 = BACK ---
                if (key === 'F5') {
                    if (this.stepIndex === 0) {
                        MFD.setPage(WaypointMenuPage);
                    } else {
                        this.stepIndex--;
                        MFD.inputBuffer = '';
                        this.updateDisplay();
                    }
                    return;
                }

                // --- CATEGORY SELECTION ---
                if (step === 'category') {
                    if (key === 'F2' || key === 'F8') {
                        const direction = key === 'F2' ? 1 : -1;
                        this.categoryIndex = (this.categoryIndex + direction + this.categories.length) % this.categories.length;
                        this.tempWaypoint.category = this.categories[this.categoryIndex];

                        // Reset type to first available in this new category
                        const types = WaypointSystem.categories[this.tempWaypoint.category].types;
                        this.tempWaypoint.type = types[0];

                        this.updateDisplay();
                    }
                }

                // --- TYPE SELECTION ---
                else if (step === 'type') {
                    if (key === 'F2' || key === 'F8') {
                        const types = WaypointSystem.categories[this.tempWaypoint.category].types;
                        const currentIndex = types.indexOf(this.tempWaypoint.type);
                        const direction = key === 'F2' ? 1 : -1;
                        let newIndex = (currentIndex + direction + types.length) % types.length;
                        this.tempWaypoint.type = types[newIndex];
                        this.updateDisplay();
                    }
                }
            },

            handleInput(input) {
                const step = this.steps[this.stepIndex];
                const trimmedInput = (input || '').trim();

                switch(step) {
                    case 'lat': {
                        const lat = trimmedInput === '' ? Ship.lat : parseFloat(trimmedInput);
                        if (isNaN(lat)) {
                            MFD.scrollDisplay('ERR: INVALID LAT');
                            MFD.inputBuffer = '';
                            break;
                        }
                        const latValid = WaypointSystem.validateLatLon(lat, 0);
                        if (latValid.valid) {
                            this.tempWaypoint.lat = lat;
                            this.nextStep();
                        } else {
                            MFD.scrollDisplay(latValid.error);
                            MFD.inputBuffer = '';
                        }
                        break;
                    }

                    case 'lon': {
                        const lon = trimmedInput === '' ? Ship.lon : parseFloat(trimmedInput);
                        if (isNaN(lon)) {
                            MFD.scrollDisplay('ERR: INVALID LON');
                            MFD.inputBuffer = '';
                            break;
                        }
                        const lonValid = WaypointSystem.validateLatLon(0, lon);
                        if (lonValid.valid) {
                            this.tempWaypoint.lon = lon;
                            this.nextStep();
                        } else {
                            MFD.scrollDisplay(lonValid.error);
                            MFD.inputBuffer = '';
                        }
                        break;
                    }

                    case 'depth': {
                        const depth = trimmedInput === '' ? Ship.depth : parseFloat(trimmedInput);
                        if (!isNaN(depth) && depth >= 0 && depth <= CONFIG.DEPTH.MAX) {
                            this.tempWaypoint.depth = depth;
                            this.nextStep();
                        } else {
                            MFD.scrollDisplay(`ERR: 0-${CONFIG.DEPTH.MAX}`);
                            MFD.inputBuffer = '';
                        }
                        break;
                    }

                    case 'category':
                        this.tempWaypoint.category = trimmedInput.toUpperCase() || 'NAVIGATION';
                        this.nextStep();
                        break;

                    case 'type':
                        this.tempWaypoint.type = trimmedInput.toUpperCase() || 'WAYPOINT';
                        this.nextStep();
                        break;

                    case 'name': {
                        // Determine prefix based on category
                        const prefixMap = {
                            NAVIGATION: 'WPT',
                            CONTROL: 'CTL',
                            RESEARCH: 'RCH'
                        };
                        const prefix = prefixMap[this.tempWaypoint.category] || 'WPT';

                        // Default name if blank input
                        this.tempWaypoint.name = trimmedInput.toUpperCase() || `${prefix}${String(WaypointSystem.nextId).padStart(3, '0')}`;

                        // Create the waypoint now that all data is entered
                        const wp = WaypointSystem.createWaypoint(
                            this.tempWaypoint.name,
                            this.tempWaypoint.lat,
                            this.tempWaypoint.lon,
                            this.tempWaypoint.depth,
                            this.tempWaypoint.category,
                            this.tempWaypoint.type
                        );

                        MFD.scrollDisplay(`${wp.name} CREATED`);

                        if (Ship.displayMode === 'nav') {
                            NavFMC.update();
                            NavigationDisplay.drawNavND();
                        }

                        MFD.setPage(WaypointMenuPage);
                        break;
                    }
                }
            },

            nextStep() {
                if (this.stepIndex < this.steps.length - 1) {
                    this.stepIndex++;
                    MFD.inputBuffer = '';

                    // If category or type steps are skipped later,
                    // you can still auto-fill them here if desired.
                    const step = this.steps[this.stepIndex];
                    if (step === 'category') {
                        this.categoryIndex = this.categories.indexOf(this.tempWaypoint.category);
                    }

                    this.updateDisplay();
                }
            },

            updateDisplay() {
                const step = this.steps[this.stepIndex];
                const prompts = {
                    name: 'NAME',
                    lat: 'LATITUDE',
                    lon: 'LONGITUDE',
                    depth: 'DEPTH (m)',
                    category: 'CATEGORY',
                    type: 'TYPE'
                };
                
                const values = {
                    name: this.tempWaypoint.name || '<NONE>',
                    lat: this.tempWaypoint.lat?.toFixed?.(4) ?? '<NONE>',
                    lon: this.tempWaypoint.lon?.toFixed?.(4) ?? '<NONE>',
                    depth: `${this.tempWaypoint.depth ?? '--'}m`,
                    category: this.tempWaypoint.category || '<NONE>',
                    type: this.tempWaypoint.type || '<NONE>'
                };
                
                // Defensive fallback in case an unexpected step appears
                const promptText = prompts[step] || '---';
                const valueText = values[step] || '';
                
                MFD.displayLines[0].textContent = promptText;
                MFD.displayLines[1].textContent = valueText;
                MFD.displayLines[2].textContent = MFD.inputBuffer ? `> ${MFD.inputBuffer}` : '';
                
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                const step = this.steps[this.stepIndex];
                MFD.showAllSoftKeys();
                
                if (step === 'category' || step === 'type') {
                    MFD.setSoftKeyLabel(2, '↑');
                    MFD.setSoftKeyLabel(5, 'BACK');
                    MFD.setSoftKeyLabel(8, '↓');
                    MFD.hideSoftKeys([1, 3, 4, 6, 7, 9]);
                } else {
                    MFD.setSoftKeyLabel(5, 'BACK');
                    MFD.hideSoftKeys([1, 2, 3, 4, 6, 7, 8, 9]);
                }
            },

            exit() {
                MFD.hideKeypads();
            }
        };

        // DELETE WAYPOINT SUB-PAGE
        const DeleteWaypointPage = {
            enter() {
                if (WaypointSystem.waypoints.length === 0) {
                    MFD.scrollDisplay('NO WAYPOINTS');
                    MFD.setPage(WaypointMenuPage);
                    return;
                }
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                if (key === 'F5') {
                    MFD.setPage(WaypointMenuPage);
                    return;
                }
                
                const fNum = parseInt(key.substring(1));
                if (fNum >= 1 && fNum <= 9 && fNum !== 5) {
                    const wptIndex = fNum - 1;
                    if (wptIndex < WaypointSystem.waypoints.length) {
                        const wpt = WaypointSystem.waypoints[wptIndex];
                        WaypointSystem.deleteWaypoint(wpt.id);
                        MFD.scrollDisplay(`${wpt.name} DELETED`);
                        
                        if (Ship.displayMode === 'nav') {
                            NavFMC.update();
                            NavigationDisplay.draw();
                        }
                        
                        if (WaypointSystem.waypoints.length === 0) {
                            MFD.setPage(WaypointMenuPage);
                        } else {
                            this.updateDisplay();
                        }
                    }
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'DELETE WAYPOINT';
                MFD.displayLines[1].textContent = 'SELECT NUMBER';
                MFD.displayLines[2].textContent = `${WaypointSystem.waypoints.length} WPTS`;
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(5, 'EXIT');
                
                const keysToHide = [];
                for (let i = 1; i <= 9; i++) {
                    if (i === 5) continue;
                    const wptIndex = i - 1;
                    if (wptIndex < WaypointSystem.waypoints.length) {
                        const wpt = WaypointSystem.waypoints[wptIndex];
                        MFD.setSoftKeyLabel(i, wpt.name.substring(0, 3));
                    } else {
                        keysToHide.push(i);
                    }
                }
                MFD.hideSoftKeys(keysToHide);
            },

            exit() {}
        };

        // DIRECT TO SUB-PAGE
        const DirectToPage = {
            enter() {
                if (WaypointSystem.waypoints.length === 0) {
                    MFD.scrollDisplay('NO WAYPOINTS');
                    MFD.setPage(WaypointMenuPage);
                    return;
                }
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                if (key === 'F5') {
                    MFD.setPage(WaypointMenuPage);
                    return;
                }
                
                const fNum = parseInt(key.substring(1));
                if (fNum >= 1 && fNum <= 9 && fNum !== 5) {
                    const wptIndex = fNum - 1;
                    if (wptIndex < WaypointSystem.waypoints.length) {
                        const wpt = WaypointSystem.waypoints[wptIndex];
                        if (WaypointSystem.directTo(wpt.id)) {
                            MFD.scrollDisplay(`DIRECT ${wpt.name}`);
                            
                            if (Ship.displayMode === 'nav') {
                                NavFMC.update();
                                NavigationDisplay.draw();
                            }
                            
                            MFD.setPage(WaypointMenuPage);
                        }
                    }
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'DIRECT TO';
                MFD.displayLines[1].textContent = 'SELECT WAYPOINT';
                MFD.displayLines[2].textContent = `${WaypointSystem.waypoints.length} WPTS`;
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(5, 'EXIT');
                
                const keysToHide = [];
                for (let i = 1; i <= 9; i++) {
                    if (i === 5) continue;
                    const wptIndex = i - 1;
                    if (wptIndex < WaypointSystem.waypoints.length) {
                        const wpt = WaypointSystem.waypoints[wptIndex];
                        MFD.setSoftKeyLabel(i, wpt.name.substring(0, 3));
                    } else {
                        keysToHide.push(i);
                    }
                }
                MFD.hideSoftKeys(keysToHide);
            },

            exit() {}
        };


        // TASK MAIN PAGE
        const MissionMainPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F1': 
                        if (OperationSystem.availableMissions.length > 0) {
                            MFD.setPage(MissionSelectPage);
                        }
                        break;
                    case 'F2':
                        if (OperationSystem.activeMission) {
                            MFD.setPage(MissionStatusPage);
                        }
                        break;
                    case 'F3':
                        if (OperationSystem.missionLog.length > 0) {
                            MFD.setPage(MissionLogPage);
                        }
                        break;
                    case 'F5': MFD.setPage(CommMainPage); break;
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'TASK LIST';
                
                if (OperationSystem.activeMission) {
                    MFD.displayLines[1].textContent = `ACTIVE: ${OperationSystem.activeMission.name}`;
                } else if (OperationSystem.availableMissions.length > 0) {
                    MFD.displayLines[1].textContent = `${OperationSystem.availableMissions.length} AVAILABLE`;
                } else {
                    MFD.displayLines[1].textContent = 'NO OPERATIONS';
                }
                
                MFD.displayLines[2].textContent = 'SELECT FUNCTION';
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(1, 'NEW');
                MFD.setSoftKeyLabel(2, 'STAT');
                MFD.setSoftKeyLabel(3, 'LOG');
                MFD.setSoftKeyLabel(5, 'COMM');
                MFD.hideSoftKeys([4, 6, 7, 8, 9]);
            },

            exit() {}
        };

        // TASK SELECT SUB-PAGE
        const MissionSelectPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                if (key === 'F5') {
                    MFD.setPage(MissionMainPage);
                    return;
                }
                
                const fNum = parseInt(key.substring(1));
                if (fNum >= 1 && fNum <= 9 && fNum !== 5) {
                    const missionIndex = fNum - 1;
                    if (missionIndex < OperationSystem.availableMissions.length) {
                        const mission = OperationSystem.availableMissions[missionIndex];
                        MFD.setPage(MissionBriefingPage);
                        MissionBriefingPage.setMission(mission);
                    }
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'AVAILABLE TASKS';
                MFD.displayLines[1].textContent = `${OperationSystem.availableMissions.length} TASKS`;
                MFD.displayLines[2].textContent = 'SELECT TO VIEW';
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(5, 'EXIT');
                
                const keysToHide = [];
                for (let i = 1; i <= 9; i++) {
                    if (i === 5) continue;
                    const missionIndex = i - 1;
                    if (missionIndex < OperationSystem.availableMissions.length) {
                        const mission = OperationSystem.availableMissions[missionIndex];
                        MFD.setSoftKeyLabel(i, mission.name.substring(0, 3).toUpperCase());
                    } else {
                        keysToHide.push(i);
                    }
                }
                MFD.hideSoftKeys(keysToHide);
            },

            exit() {}
        };

        // BRIEFING SUB-PAGE
        const MissionBriefingPage = {
            selectedMission: null,
            
            setMission(mission) {
                this.selectedMission = mission;
            },

            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F2':
                        if (this.selectedMission && !OperationSystem.activeMission) {
                            OperationSystem.startMission(this.selectedMission.id);
                            MFD.scrollDisplay('TASK STARTED');
                            MFD.setPage(MissionMainPage);
                        }
                        break;
                    case 'F5': 
                        MFD.setPage(MissionSelectPage); 
                        break;
                }
            },

            updateDisplay() {
                if (!this.selectedMission) {
                    MFD.displayLines[0].textContent = 'NO TASK SELECTED';
                    MFD.displayLines[1].textContent = '';
                    MFD.displayLines[2].textContent = '';
                    return;
                }
                
                MFD.displayLines[0].textContent = this.selectedMission.name.substring(0, 12);
                MFD.displayLines[1].textContent = this.selectedMission.category.toUpperCase();
                MFD.displayLines[2].textContent = OperationSystem.activeMission ? 'IN PROGRESS' : 'READY';
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                
                if (OperationSystem.activeMission) {
                    MFD.setSoftKeyLabel(2, '---');
                } else {
                    MFD.setSoftKeyLabel(2, 'START');
                }
                
                MFD.setSoftKeyLabel(5, 'BACK');
                MFD.hideSoftKeys([1, 3, 4, 6, 7, 8, 9]);
            },

            exit() {}
        };

        // TASK STATUS SUB-PAGE
        const MissionStatusPage = {
            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                if (key === 'F5') {
                    MFD.setPage(MissionMainPage);
                }
            },

            updateDisplay() {
                if (!OperationSystem.activeMission) {
                    MFD.displayLines[0].textContent = 'NO ACTIVE TASKS';
                    MFD.displayLines[1].textContent = '';
                    MFD.displayLines[2].textContent = '';
                    return;
                }
                
                const mission = OperationSystem.activeMission;
                const completedPrimary = mission.objectives.primary.filter(o => o.completed).length;
                const totalPrimary = mission.objectives.primary.length;
                
                MFD.displayLines[0].textContent = mission.name.substring(0, 12);
                MFD.displayLines[1].textContent = `OBJ: ${completedPrimary}/${totalPrimary}`;
                
                // Show next incomplete objective
                const nextObj = mission.objectives.primary.find(o => !o.completed);
                if (nextObj) {
                    MFD.displayLines[2].textContent = nextObj.desc.substring(0, 12);
                } else {
                    MFD.displayLines[2].textContent = 'COMPLETE!';
                }
                
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(5, 'EXIT');
                MFD.hideSoftKeys([1, 2, 3, 4, 6, 7, 8, 9]);
            },

            exit() {}
        };

        // TASK LOG SUB-PAGE
        const MissionLogPage = {
            currentPage: 0,
            logsPerPage: 3,

            enter() {
                MFD.hideKeypads();
                this.updateDisplay();
            },

            handleSoftKey(key) {
                switch(key) {
                    case 'F2':
                        const totalPages = Math.ceil(OperationSystem.missionLog.length / this.logsPerPage);
                        if (this.currentPage < totalPages - 1) {
                            this.currentPage++;
                            this.updateDisplay();
                        }
                        break;
                    case 'F5': 
                        MFD.setPage(MissionMainPage); 
                        break;
                    case 'F8':
                        if (this.currentPage > 0) {
                            this.currentPage--;
                            this.updateDisplay();
                        }
                        break;
                }
            },

            updateDisplay() {
                MFD.displayLines[0].textContent = 'CAPTAINS LOG';
                
                const startIdx = this.currentPage * this.logsPerPage;
                const logs = OperationSystem.missionLog.slice(startIdx, startIdx + this.logsPerPage);
                
                if (logs.length > 0) {
                    const latestLog = logs[0];
                    MFD.displayLines[1].textContent = latestLog.message.substring(0, 12);
                    const time = new Date(latestLog.timestamp);
                    MFD.displayLines[2].textContent = time.toLocaleTimeString().substring(0, 8);
                } else {
                    MFD.displayLines[1].textContent = 'NO ENTRIES';
                    MFD.displayLines[2].textContent = '';
                }
                
                this.updateSoftKeys();
            },

            updateSoftKeys() {
                MFD.showAllSoftKeys();
                MFD.setSoftKeyLabel(2, '↑');
                MFD.setSoftKeyLabel(5, 'EXIT');
                MFD.setSoftKeyLabel(8, '↓');
                MFD.hideSoftKeys([1, 3, 4, 6, 7, 9]);
            },

            exit() {
                this.currentPage = 0;
            }
        };

        // ========================================
        // CONTROLLER - Event Handlers
        // ========================================

        const Controls = {
            init() {
                
                // Display mode buttons
                document.getElementById('btn-external').onclick = () => {
                    Ship.setDisplayMode('external');
                    MFD.setPage(ExternalMainPage);
                    Display.updateAll();
                };
                
                document.getElementById('btn-helm').onclick = () => {
                    Ship.setDisplayMode('helm');
                    MFD.setPage(HelmMainPage);
                    Display.updateAll();
                };
                
                document.getElementById('btn-nav').onclick = () => {
                    Ship.setDisplayMode('nav');
                    MFD.setPage(NavMainPage);
                    Display.updateAll();
                };
                
                document.getElementById('btn-comms').onclick = () => {
                    Ship.setDisplayMode('comms');
                    MFD.setPage(CommMainPage);
                    Display.updateAll();
                    // Stop pulsing animation when viewed
                    const commsBtn = document.getElementById('btn-comms');
                    if (commsBtn) commsBtn.style.animation = 'none';
                };

                document.getElementById('btn-sensors').onclick = () => {
                    Ship.setDisplayMode('sensors');
                    MFD.setPage(SensorsMainPage);
                    Display.updateAll();
                };

                document.getElementById('btn-engineering').onclick = () => {
                    Ship.setDisplayMode('engineering');
                    MFD.setPage(EngineeringMainPage);
                    Display.updateAll();
                };

                document.getElementById('btn-lab').onclick = () => {
                    Ship.setDisplayMode('lab');
                    MFD.setPage(LabMainPage);
                    Display.updateAll();
                };
                
                // Initial render
                Display.updateAll();
            }
        };
                
        // ========================================
        // CREW COMM SHORTCUT KEY
        // ========================================
        document.addEventListener('keydown', (e) => {
          if (e.key.toLowerCase() === 'c') {
            if (CrewComm.overlay) {
              CrewComm.close();
            } else {
              CrewComm.recallLast();
            }
          }
        });

        // ========================================
        // MISSION CLOCK
        // ========================================

        function updateClock() {
            document.getElementById('mission-clock').textContent = 
                'Mission Time: ' + Ship.getTime('mission');
        }

        setInterval(updateClock, 1000);
        updateClock();

        // ========================================
        // INITIALIZE
        // ========================================

        // Load contacts data
        window.contactsData = {
            "crew": {
                "sensors": {
                    "id": "sensors",
                    "name": "Specialist Alex Torres",
                    "role": "Sensor Operations Officer",
                    "bio": "Alex is a former sonar technician with exceptional analytical skills. His ability to interpret sensor data and detect anomalies makes him invaluable for deep-sea exploration."

                },
                "executiveOfficer": {
                    "id": "executiveOfficer",
                    "name": "Commander AREA",
                    "role": "Executive Officer",
                    "bio": "AREA is a state of the art AI, designed to assist in ship operations and crew management. She is efficient, logical, and always ready to help."

                },
                "communications": {
                    "id": "communications",
                    "name": "Specialist Nicole Brooks",
                    "role": "Communications Officer",
                    "bio": "Nicole manages all communications, both internal and external. Her quick thinking and technical skills keep the crew connected to the outside world."
                },
                "labTechnician": {
                    "id": "labTechnician",
                    "name": "Dr. Sarah Chen",
                    "role": "Chief Science Officer",
                    "bio": "Dr. Chen is a marine biologist with a passion for deep-sea ecosystems. Her expertise in sample analysis and species identification has led to numerous discoveries in extreme environments."
                }
            },
            "contacts": {
                "operationsDirector": {
                    "id": "operationsDirector",
                    "name": "Admiral Elena Vasquez",
                    "role": "Director of Operations",
                    "bio": "Admiral Vasquez oversees all O.E.R.A operations. With decades of experience in maritime exploration, she is a respected leader known for her strategic vision and commitment to scientific discovery."

                }
            }
        };

        // Initialize all systems
        Controls.init();
        OperationSystem.init();
        MFD.init();

        // Start first mission after a brief delay
        setTimeout(() => {
            // Start the mission (this automatically sends the message via CommSystem)
            OperationSystem.startMission('shakedown_dive');
            
            // Flash comms button to alert player
            const commsBtn = document.getElementById('btn-comms');
            if (commsBtn) {
                commsBtn.style.animation = 'pulse 0.5s ease-in-out infinite';
            }
        }, 3000); // 3 seconds after page load

        // ========================================
        // GAME LOOP
        // ========================================

        // Update state and rates periodically
        let lastUpdateTime = Date.now();
        setInterval(() => {
            const now = Date.now();
            const delta = (now - lastUpdateTime) / 1000;
            Ship.updateState(delta);
            Ship.updateRates(delta);
            Ship.updatePosition();
            OperationSystem.checkObjectives();
            LabSystem.updateAnalysis(); 
            lastUpdateTime = now;
            
            // Update displays based on current mode
            if (Ship.displayMode === 'helm') {
                Instruments.drawSpeedTape();
                Instruments.drawDepthTape();
                Instruments.drawHeadingTape();
                NavigationDisplay.drawHelmND();
            } else if (Ship.displayMode === 'nav') {
                NavigationDisplay.drawNavND();
                NavFMC.update();
            }

            // Update MFD display to show live data
            if (MFD.currentPage?.updateDisplay) {
                MFD.currentPage.updateDisplay();
            }
        }, 500);