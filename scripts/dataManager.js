class DataManager {
    static saveData(key, data) {
        localStorage.setItem(key, JSON.stringify(data));
        console.log(`Data saved under key: ${key}`, data);
    }

    static loadData(key) {
        const data = JSON.parse(localStorage.getItem(key));
        console.log(`Data loaded from key: ${key}`, data);
        return data || null;
    }
}

export default DataManager;
