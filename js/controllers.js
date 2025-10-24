// js/controllers.js
import { Ship } from './models.js';
import { Display } from './views.js';

export const Controllers = {
    init() {
        this.bindDisplayButtons();
        this.bindKeyboard();
    },
    bindDisplayButtons() {
        document.querySelectorAll('#display-selector button').forEach(btn => {
            btn.onclick = () => {
                const mode = btn.id.replace('btn-', '');
                Ship.setDisplayMode(mode);
                Display.updateAll();
            };
        });
    },
    bindKeyboard() {
        document.addEventListener('keydown', e => {
            switch (e.key.toLowerCase()) {
                case 'q': Ship.adjustDepth(-100); break;
                case 'e': Ship.adjustDepth(100); break;
                case 'z': Ship.adjustHeading(-10); break;
                case 'x': Ship.adjustHeading(10); break;
                case '=': Ship.adjustSpeed(5); break;
                case '-': Ship.adjustSpeed(-5); break;
            }
            Display.updateAll();
        });
    }
};
