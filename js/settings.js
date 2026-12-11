/**
 * settings.js
 * Verwaltung der Spieleinstellungen (Sprache, 3D-Modus, Anaglyphen-Konfiguration)
 * mit Persistenz im localStorage sowie Steuerung des Einstellungsmenüs.
 */

const GAME_SETTINGS_STORAGE_KEY = 'furious_reqman_settings_v1';

/**
 * Standard-Einstellungen für das Spiel.
 */
const DEFAULT_GAME_SETTINGS = {
    mode3D: 'off', // 'off' | 'anaglyph'
    anaglyph: {
        redSide: 'left',     // 'left' (Links Rot / Rechts Cyan-Grün) | 'right' (Links Cyan-Grün / Rechts Rot)
        profile: 'color',    // 'color' | 'red-green' | 'dubois'
        redGain: 1.0,        // 0.0 - 1.5
        greenGain: 1.0,      // 0.0 - 1.5
        blueGain: 1.0,       // 0.0 - 1.5
        saturation: 0.85,    // 0.0 - 1.0
        eyeSep: 0.064,       // 0.01 - 0.25
        focus: 6.0           // 1.0 - 25.0
    }
};

/**
 * Erzeugt eine tiefe Kopie der Standard-Einstellungen.
 * @returns {typeof DEFAULT_GAME_SETTINGS}
 */
function cloneDefaultSettings() {
    return {
        mode3D: DEFAULT_GAME_SETTINGS.mode3D,
        anaglyph: Object.assign({}, DEFAULT_GAME_SETTINGS.anaglyph)
    };
}

/**
 * Lädt gespeicherte Einstellungen aus dem localStorage und validiert alle Werte.
 * @returns {typeof DEFAULT_GAME_SETTINGS}
 */
function loadGameSettings() {
    const defaults = cloneDefaultSettings();
    try {
        const raw = localStorage.getItem(GAME_SETTINGS_STORAGE_KEY);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return defaults;

        if (parsed.mode3D === 'off' || parsed.mode3D === 'anaglyph') {
            defaults.mode3D = parsed.mode3D;
        }
        if (parsed.anaglyph && typeof parsed.anaglyph === 'object') {
            const a = parsed.anaglyph;
            if (a.redSide === 'left' || a.redSide === 'right') defaults.anaglyph.redSide = a.redSide;
            if (a.profile === 'color' || a.profile === 'red-green' || a.profile === 'dubois') defaults.anaglyph.profile = a.profile;
            if (Number.isFinite(Number(a.redGain))) defaults.anaglyph.redGain = clampNumber(Number(a.redGain), 0, 1.5);
            if (Number.isFinite(Number(a.greenGain))) defaults.anaglyph.greenGain = clampNumber(Number(a.greenGain), 0, 1.5);
            if (Number.isFinite(Number(a.blueGain))) defaults.anaglyph.blueGain = clampNumber(Number(a.blueGain), 0, 1.5);
            if (Number.isFinite(Number(a.saturation))) defaults.anaglyph.saturation = clampNumber(Number(a.saturation), 0, 1.0);
            if (Number.isFinite(Number(a.eyeSep))) defaults.anaglyph.eyeSep = clampNumber(Number(a.eyeSep), 0.01, 0.25);
            if (Number.isFinite(Number(a.focus))) defaults.anaglyph.focus = clampNumber(Number(a.focus), 1.0, 25.0);
        }
    } catch (e) {
        console.warn('Konnte Spieleinstellungen nicht laden, verwende Standardwerte.', e);
    }
    return defaults;
}

function clampNumber(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

function saveGameSettings() {
    try {
        localStorage.setItem(GAME_SETTINGS_STORAGE_KEY, JSON.stringify(gameSettings));
    } catch (e) {
        console.warn('Konnte Spieleinstellungen nicht speichern.', e);
    }
}

const gameSettings = loadGameSettings();
let settingsSourceScreen = null; // 'loading' | 'pause' | 'gameover'
let anaglyphPreviewInstance = null;

/**
 * Prüft, ob das Einstellungsmenü aktuell geöffnet ist.
 * @returns {boolean}
 */
function isSettingsMenuOpen() {
    const overlay = document.getElementById('settings-overlay');
    return Boolean(overlay && overlay.style.display === 'flex');
}

/**
 * Aktualisiert alle UI-Steuerelemente im Einstellungsmenü anhand von gameSettings.
 */
function syncSettingsUI() {
    const modeSelect = document.getElementById('setting-3d-mode');
    const anaglyphPanel = document.getElementById('anaglyph-settings-panel');
    const sideSelect = document.getElementById('setting-anaglyph-side');
    const profileSelect = document.getElementById('setting-anaglyph-profile');
    const langSelect = document.getElementById('language-select');

    if (langSelect && typeof currentLang !== 'undefined') {
        langSelect.value = currentLang;
    }

    if (modeSelect) modeSelect.value = gameSettings.mode3D;
    if (sideSelect) sideSelect.value = gameSettings.anaglyph.redSide;
    if (profileSelect) profileSelect.value = gameSettings.anaglyph.profile;

    const a = gameSettings.anaglyph;
    setSliderUI('setting-red-gain', 'val-red-gain', a.redGain, v => `${Math.round(v * 100)}%`);
    setSliderUI('setting-green-gain', 'val-green-gain', a.greenGain, v => `${Math.round(v * 100)}%`);
    setSliderUI('setting-blue-gain', 'val-blue-gain', a.blueGain, v => `${Math.round(v * 100)}%`);
    setSliderUI('setting-saturation', 'val-saturation', a.saturation, v => `${Math.round(v * 100)}%`);
    setSliderUI('setting-eye-sep', 'val-eye-sep', a.eyeSep, v => `${(v * 1000).toFixed(0)} mm`);
    setSliderUI('setting-focus', 'val-focus', a.focus, v => `${v.toFixed(1)} m`);

    const isAnaglyph = gameSettings.mode3D === 'anaglyph';
    if (anaglyphPanel) {
        anaglyphPanel.style.display = isAnaglyph ? 'grid' : 'none';
    }

    // Live-Vorschau nur rendern, wenn Einstellungsmenü offen UND Anaglyph gewählt ist
    if (isSettingsMenuOpen() && isAnaglyph) {
        ensureAnaglyphPreview();
        if (anaglyphPreviewInstance) {
            anaglyphPreviewInstance.start(gameSettings.anaglyph);
        }
    } else if (anaglyphPreviewInstance) {
        anaglyphPreviewInstance.stop();
    }
}

function setSliderUI(inputId, labelId, value, formatter) {
    const input = document.getElementById(inputId);
    const label = document.getElementById(labelId);
    if (input) input.value = String(value);
    if (label) label.textContent = formatter(value);
}

function ensureAnaglyphPreview() {
    if (anaglyphPreviewInstance) return;
    const canvas = document.getElementById('anaglyph-preview-canvas');
    if (canvas && typeof AnaglyphPreview === 'function') {
        anaglyphPreviewInstance = new AnaglyphPreview(canvas);
    }
}

/**
 * Speichert Änderungen, aktualisiert Live-Vorschau und Hauptspiel-Renderer.
 */
function commitSettingsChange() {
    saveGameSettings();
    syncSettingsUI();
    if (anaglyphPreviewInstance && isSettingsMenuOpen() && gameSettings.mode3D === 'anaglyph') {
        anaglyphPreviewInstance.updateSettings(gameSettings.anaglyph);
    }
    if (typeof applyGame3DMode === 'function') {
        applyGame3DMode();
    }
}

/**
 * Öffnet das Einstellungsmenü vom Hauptmenü, Pause-Menü oder Game-Over-Screen aus.
 * @param {'loading'|'pause'|'gameover'} [source]
 */
function openSettingsMenu(source) {
    const overlay = document.getElementById('settings-overlay');
    if (!overlay) return;

    const loadScr = document.getElementById('loading-screen');
    const pauseMenu = document.getElementById('pause-menu');
    const goScr = document.getElementById('game-over');

    if (source) {
        settingsSourceScreen = source;
    } else if (pauseMenu && pauseMenu.style.display === 'flex') {
        settingsSourceScreen = 'pause';
    } else if (goScr && goScr.style.display === 'flex') {
        settingsSourceScreen = 'gameover';
    } else {
        settingsSourceScreen = 'loading';
    }

    if (settingsSourceScreen === 'loading' && loadScr) {
        loadScr.style.display = 'none';
    } else if (settingsSourceScreen === 'pause' && pauseMenu) {
        pauseMenu.style.display = 'none';
    } else if (settingsSourceScreen === 'gameover' && goScr) {
        goScr.style.display = 'none';
    }

    overlay.style.display = 'flex';
    syncSettingsUI();
}

/**
 * Schließt das Einstellungsmenü und kehrt zum Ursprungsmenü zurück.
 */
function closeSettingsMenu() {
    const overlay = document.getElementById('settings-overlay');
    if (overlay) overlay.style.display = 'none';

    if (anaglyphPreviewInstance) {
        anaglyphPreviewInstance.stop();
    }

    const loadScr = document.getElementById('loading-screen');
    const pauseMenu = document.getElementById('pause-menu');
    const goScr = document.getElementById('game-over');

    if (settingsSourceScreen === 'pause' && pauseMenu) {
        pauseMenu.style.display = 'flex';
    } else if (settingsSourceScreen === 'gameover' && goScr) {
        goScr.style.display = 'flex';
    } else if (loadScr) {
        loadScr.style.display = 'flex';
        loadScr.style.opacity = 1;
    }
    settingsSourceScreen = null;
}

/**
 * Setzt die Anaglyphen-Konfiguration auf Standardwerte zurück.
 */
function resetAnaglyphSettings() {
    gameSettings.anaglyph = Object.assign({}, DEFAULT_GAME_SETTINGS.anaglyph);
    commitSettingsChange();
}

/**
 * Initialisiert alle Event-Listener des Einstellungsmenüs.
 */
function initSettingsUI() {
    const modeSelect = document.getElementById('setting-3d-mode');
    if (modeSelect) {
        modeSelect.addEventListener('change', (e) => {
            gameSettings.mode3D = e.target.value === 'anaglyph' ? 'anaglyph' : 'off';
            commitSettingsChange();
        });
    }

    const sideSelect = document.getElementById('setting-anaglyph-side');
    if (sideSelect) {
        sideSelect.addEventListener('change', (e) => {
            gameSettings.anaglyph.redSide = e.target.value === 'right' ? 'right' : 'left';
            commitSettingsChange();
        });
    }

    const profileSelect = document.getElementById('setting-anaglyph-profile');
    if (profileSelect) {
        profileSelect.addEventListener('change', (e) => {
            const val = e.target.value;
            gameSettings.anaglyph.profile = val;
            // Profil-Voreinstellungen für die Farbkanäle anwenden (weiterhin über Regler feinjustierbar)
            if (val === 'red-green') {
                gameSettings.anaglyph.redGain = 1.0;
                gameSettings.anaglyph.greenGain = 1.0;
                gameSettings.anaglyph.blueGain = 0.0;
            } else if (val === 'dubois') {
                gameSettings.anaglyph.redGain = 1.0;
                gameSettings.anaglyph.greenGain = 1.0;
                gameSettings.anaglyph.blueGain = 1.0;
                gameSettings.anaglyph.saturation = 1.0;
            } else {
                gameSettings.anaglyph.redGain = 1.0;
                gameSettings.anaglyph.greenGain = 1.0;
                gameSettings.anaglyph.blueGain = 1.0;
                gameSettings.anaglyph.saturation = 0.85;
            }
            commitSettingsChange();
        });
    }

    const sliderBindings = [
        { id: 'setting-red-gain', key: 'redGain' },
        { id: 'setting-green-gain', key: 'greenGain' },
        { id: 'setting-blue-gain', key: 'blueGain' },
        { id: 'setting-saturation', key: 'saturation' },
        { id: 'setting-eye-sep', key: 'eyeSep' },
        { id: 'setting-focus', key: 'focus' }
    ];

    sliderBindings.forEach(({ id, key }) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', (e) => {
            const num = parseFloat(e.target.value);
            if (!Number.isFinite(num)) return;
            gameSettings.anaglyph[key] = num;
            commitSettingsChange();
        });
    });

    const resetBtn = document.getElementById('btn-anaglyph-reset');
    if (resetBtn) {
        resetBtn.addEventListener('click', resetAnaglyphSettings);
    }

    const closeBtn = document.getElementById('btn-settings-close');
    if (closeBtn) {
        closeBtn.addEventListener('click', closeSettingsMenu);
    }

    syncSettingsUI();
}

window.gameSettings = gameSettings;
window.openSettingsMenu = openSettingsMenu;
window.closeSettingsMenu = closeSettingsMenu;
window.isSettingsMenuOpen = isSettingsMenuOpen;
window.resetAnaglyphSettings = resetAnaglyphSettings;
window.initSettingsUI = initSettingsUI;
window.syncSettingsUI = syncSettingsUI;
