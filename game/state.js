// game/state.js
// Central game state management for Aqua Nova DSV
// Single source of truth for ALL game data
// Pure state management - no persistence logic
// Observer pattern for UI updates
// Simple get/set/update methods

class GameState {
    constructor() {
        this.state = this.getDefaultState();
        this.observers = [];
    }

    // Get the current state
    getDefaultState() {
        return {
            // Game meta information
            gameInfo: {
                version: "1.0.0",
                lastUpdated: new Date().toISOString(),
                playTime: 0,
                lastLogbookEntryId: null
            },

            // Ship navigation
            navigation: {
                location: {
                    type: "Feature",
                    geometry: {
                        type: "Point",
                        coordinates: [-70.6709, 41.5223]
                    },
                    properties: {
                        name: "Woods Hole Oceanographic Institute",
                        type: "dock",
                        description: "Primary research dock and submarine base."
                    }
                },
                depth: 0,
                heading: 0,
                course: 0,
                speed: 0,
                destination: null,
                displaySettings: {
                    navDisplayRange: 10,  // Default range in nautical miles
                }
            },

            // Ship systems
            shipSystems: {
                hull: {
                    integrity: 100,
                    dockingBay: "Open",
                    moonPool: "Closed",
                    wskrsBay: "Closed"
                },
                power: {
                    leftReactorHealth: 100,
                    leftReactorOutput: 10,
                    leftReactorElectricalDraw: 0.5,
                    rightReactorHealth: 100,
                    rightReactorOutput: 10,
                    rightReactorElectricalDraw: 0.5
                },
                helm: {
                    leftDrivetrainHealth: 100,
                    rightDrivetrainHealth: 100,
                    ballastSystemHealth: 100,
                    trimSystemHealth: 100,
                    leftThrust: 0,
                    rightThrust: 0,
                    fwdBallast: 0,
                    aftBallast: 0,
                    portBallast: 0,
                    starboardBallast: 0,
                    rollTrim: 0,
                    pitchTrim: 0,
                    bowPlane: 45,
                    sternPlane: 45,
                    rudder: 0,
                    bowThrusters: 0,
                    sternThrusters: 0
                },
                lifeSupport: {
                    oxygenTankQuantity: 98,
                    nitrogenTankQuantity: 100,
                    waterTankQuantity: 50,
                    nitrogenLevels: 78.08,
                    oxygenLevels: 20.95,
                    co2Levels: 0.04,
                    co2: 400,
                    co2ScrubbersEfficiency: 100,
                    airTemperature: 22,
                    humidity: 45
                },
                sensors: {
                    shipSonar: 100,
                    wskrs: {
                        Triton: {
                            bearing: null,
                            distance: null,
                            depth: null,
                            heading: null,
                            speed: null,
                            status: "docked",
                            linkQuality: 100,
                            health: 100
                        },
                        Thalassa: {
                            bearing: null,
                            distance: null,
                            depth: null,
                            heading: null,
                            speed: null,
                            status: "docked",
                            linkQuality: 100,
                            health: 100
                        },
                        Oceanus: {
                            bearing: null,
                            distance: null,
                            depth: null,
                            heading: null,
                            speed: null,
                            status: "docked",
                            linkQuality: 100,
                            health: 100
                        }
                    },
                    radar: 100,
                    gravimeter: 100,
                    magnetometer: 100,
                    passiveAcoustics: 100,
                    cameras: 100
                },
                communications: {
                    commHealth: 100,
                    satelliteLink: 100,
                    dataDownload: 15,
                    dataUpload: 5,
                    radios: {
                        VHF1: { frequency: 156.8, status: "RX" },
                        VHF2: { frequency: 157.1, status: "OFF" },
                        UHF: { frequency: 400.0, status: "ON" },
                        HF: { frequency: 3.0, status: "OFF" }
                    },
                    quantumCommunication: {
                        status: "operational",
                        linkQuality: 100,
                        linkLoadPercentage: 0
                    },
                    communicator: { log: [] }
                }
            }
        };
    }
    
    // Core state methods
    getState() {
        return JSON.parse(JSON.stringify(this.state));
    }
    
    // Observer pattern
    addObserver(callback) {
        if (typeof callback === 'function') {
            this.observers.push(callback);
        }
    }

    removeObserver(callback) {
        this.observers = this.observers.filter(obs => obs !== callback);
    }

    notifyObservers() {
        this.observers.forEach(callback => {
            try {
                callback(this.getState());
            } catch (error) {
                console.error('Observer callback error:', error);
            }
        });
    }
}

// Singleton instance
const gameStateInstance = new GameState();

export default gameStateInstance;
export { GameState };