class NavigationSystem {
    constructor() {
        console.log("Navigation system initialized.");
        this.renderNavigationDashboard();
    }

    renderNavigationDashboard() {
        const navigationSystem = document.getElementById('navigation-system');
        navigationSystem.innerHTML = `
        <h2>Navigation Dashboard</h2>
        <p>Plot a course, set waypoints, and view submarine status.</p>
        <div id="course-display">
            <p>No course plotted.</p>
        </div>
        <button id="set-course-btn">Set Course</button>
        `;

        document.getElementById('set-course-btn').addEventListener('click', this.setCourse.bind(this));
    }

    setCourse() {
        const courseDisplay = document.getElementById('course-display');
        const course = prompt("Enter course (e.g. 120):");
        if (course) {
            courseDisplay.innerHTML = `<p>Course plotted: ${course}</p>`;
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new NavigationSystem();
});