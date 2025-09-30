document.addEventListener('DOMContentLoaded', () => {
    const logbookSystem = document.getElementById('logbook-system');
    const navigationSystem = document.getElementById('navigation-system');

    document.getElementById('logbook-nav').addEventListener('click', () => {
        logbookSystem.style.display = 'block';
        navigationSystem.style.display = 'none';
    });

    document.getElementById('navigation-nav').addEventListener('click', () => {
        logbookSystem.style.display = 'none';
        navigationSystem.style.display = 'block';
    });
});