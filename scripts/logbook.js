class LogbookSystem {
    constructor() {
        console.log("Logbook system initialized.");
        this.currentEntryId = 1;
        this.renderLogbook();
    }

    renderLogbook() {
        const logbookSystem = document.getElementById('logbook-system');
        logbookSystem.innerHTML = `
            <h2>Logbook System</h2>
            <div class="logbook-entries"></div>
            <div class="logbook-controls">
                <button id="new-log-entry-btn">New Log Entry</button>
                <button id="save-logbook-btn">Save Logbook</button>
                <button id="load-logbook-btn">Load Logbook</button>
            </div>
        `;

        document.getElementById('new-log-entry-btn').addEventListener('click', () => this.createNewEntry());
        document.getElementById('save-logbook-btn').addEventListener('click', () => this.saveLogbook());
        document.getElementById('load-logbook-btn').addEventListener('click', () => this.loadLogbook());
    }

    createNewEntry() {
        const logbookEntries = document.querySelector('.logbook-entries');
        const newEntry = document.createElement('div');
        newEntry.className = 'log-entry';
        newEntry.innerHTML = `
            <p>Log Entry ${this.currentEntryId}</p>
            <textarea placeholder="Write your log..."></textarea>
            <button class="save-log-btn">Save</button>
        `;
        logbookEntries.appendChild(newEntry);

        const saveButton = newEntry.querySelector('.save-log-btn');
        saveButton.addEventListener('click', () => {
            alert(`Log Entry ${this.currentEntryId} saved.`);
            this.currentEntryId++;
        });
    }

    saveLogbook() {
        const logEntries = [];
        document.querySelectorAll('.log-entry').forEach(entry => {
            const content = entry.querySelector('textarea').value;
            logEntries.push(content);
        });

        DataManager.saveData('logbook', logEntries);
        alert('Logbook data saved.');
    }

    loadLogbook() {
        const logEntries = DataManager.loadData('logbook');
        if (!logEntries) {
            alert('No logbook data found.');
            return;
        }

        const logbookEntries = document.querySelector('.logbook-entries');
        logbookEntries.innerHTML = ''; // Clear existing entries
        logEntries.forEach((content, index) => {
            const newEntry = document.createElement('div');
            newEntry.className = 'log-entry';
            newEntry.innerHTML = `
                <p>Log Entry ${index + 1}</p>
                <textarea>${content}</textarea>
                <button class="save-log-btn">Save</button>
            `;
            logbookEntries.appendChild(newEntry);
        });

        alert('Logbook data loaded.');
    }

}

document.addEventListener('DOMContentLoaded', () => {
    new LogbookSystem();
});