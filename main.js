// main.js - Bootstrap and splash screen for Aqua Nova
// Orchestrates initialization
// Connects GameState ↔ SaveManager
// Handles UI bootstrap

import gameStateInstance from './game/state.js';
//import saveManagerInstance from '/game/saveManager.js';
//import displayManager from '/utils/displayManager.js';
//import { initPDAOverlay } from '/utils/pdaOverlay.js';
//import { initCommunicatorOverlay } from '/utils/communicatorOverlay.js';
//import missionManager from '/game/systems/missionManager.js';
//import interactiveElementManager from '/utils/interactiveElements.js';


class SplashScreen {
    constructor() {
        this.initialized = false;
    }

    async initialize() {
        console.log('Initializing Aqua Nova...');
        this.updateConsole('System initializing...');

        // Initialize systems
        await this.initializeSystems();
        this.bindControls();
    
        this.updateConsole('Press ENTER to board');
        this.initialized = true;
    }

    async initializeSystems() {
        try {
            this.updateConsole('Initializing game systems...');
            
            // Initialize SaveManager with GameState
            //const success = await saveManagerInstance.init(gameStateInstance);
            //if (!success) throw new Error('System initialization failed');
            
            // Update display with current state
            this.updateDisplay();
            
            //const summary = saveManagerInstance.getSummary();
            //this.updateConsole(`Loaded: ${summary.activeLogbook} (${summary.activeEntries} entries)`);
            
        } catch (error) {
            console.error('Initialization error:', error);
            this.updateConsole('Error: System initialization failed');
        }
    }

    updateConsole(message) {
        const consoleElement = document.getElementById('console-info');
        if (consoleElement) {
            consoleElement.textContent = message;
        }
        console.log('Console:', message);
    }

    updateDisplay() {
        const state = gameStateInstance.getState();
        this.updateHelmInfo(state);
        this.updateLocationInfo(state);
    }

    updateHelmInfo(state) {
        const helmInfo = document.querySelector('.helm-info');
        if (helmInfo && state.navigation) {
            helmInfo.innerHTML = `
                Speed: ${state.navigation.speed} kts<br>
                Heading: ${state.navigation.heading}°M<br>
                Depth: ${state.navigation.depth} M
            `;
        }
    }

    updateLocationInfo(state) {
        const coordInfo = document.querySelector('.coordinate-info');
        if (coordInfo && state.navigation?.location) {
            const location = state.navigation.location;
            const coords = location.geometry.coordinates;
            
            let status = 'OFFLINE';
            
            coordInfo.innerHTML = `
                Status: ${status}<br>
                Location: ${location.properties.name}<br>
                LAT: ${this.convertToDMS(coords[1], 'lat')}<br>
                LON: ${this.convertToDMS(coords[0], 'lon')}<br>
                Course: ${state.navigation.course}°M
            `;
        }
    }

    convertToDMS(decimal, type) {
        const absolute = Math.abs(decimal);
        const degrees = Math.floor(absolute);
        const minutesFloat = (absolute - degrees) * 60;
        const minutes = Math.floor(minutesFloat);
        const seconds = Math.floor((minutesFloat - minutes) * 60);
        
        const direction = type === 'lat' 
            ? (decimal >= 0 ? 'N' : 'S') 
            : (decimal >= 0 ? 'E' : 'W');
            
        return `${direction} ${degrees}°${minutes.toString().padStart(2, '0')}'${seconds.toString().padStart(2, '0')}"`;
    }

    bindControls() {
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.handleBoard();
        });
        
        document.addEventListener('click', () => {
            if (this.initialized) this.handleBoard();
        });
    }

    handleBoard() {
        if (!this.initialized) {
            this.updateConsole('System not ready. Please wait...');
            return;
        }

        this.updateConsole('... boarding Aqua Nova ...');
        
        setTimeout(() => {
            this.updateConsole('Accessing ship systems...');
        }, 1000);
        
        setTimeout(() => {
            this.updateConsole('Loading bridge...');
        }, 2000);
        
        setTimeout(() => {
            window.location.href = 'ui/bridge/bridge.html';
        }, 3000);
    }


    showError(message) {
        console.error('ERROR:', message);
        alert(`Error: ${message}`);
    }

}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', async () => {
    const splash = new SplashScreen();
    await splash.initialize();
});

export default SplashScreen;