/**
 * editor_animation.js
 * Laufanimation-Vorschau für Schweine im 3D Model Editor (entspricht der Spiel-Animation in gameplay.js).
 */

const walkAnimState = {
    active: false,
    phase: 0,
    lastTimestamp: null,
    pigBaseY: 0,
    legBaseRotX: new Map()
};

/**
 * Ermittelt alle Bein-Objekte des aktuell geladenen Schweins.
 * Bevorzugt benannte Beine (leg0, leg1, ...) wie beim Code-Export, mit Fallback auf pigData.legs.
 * @returns {THREE.Object3D[]}
 */
function getActivePigLegs() {
    if (!currentPig) return [];

    const detected = [];
    currentPig.traverse(obj => {
        if (obj === currentPig || !obj.name) return;
        const match = obj.name.match(/^leg(\d+)$/i);
        if (match) {
            detected.push({ index: parseInt(match[1], 10), obj });
        }
    });

    if (detected.length > 0) {
        detected.sort((a, b) => a.index - b.index);
        return detected.map(entry => entry.obj);
    }

    if (Array.isArray(currentPigLegs) && currentPigLegs.length > 0) {
        const descendants = new Set();
        currentPig.traverse(c => descendants.add(c));
        return currentPigLegs.filter(leg => leg && descendants.has(leg));
    }

    return [];
}

/**
 * Prüft, ob die Laufanimation aktuell läuft.
 * @returns {boolean}
 */
function isWalkAnimationActive() {
    return walkAnimState.active;
}

/**
 * Prüft, ob ein Objekt direkt von der Laufanimation beeinflusst wird.
 * @param {THREE.Object3D} obj
 * @returns {boolean}
 */
function isObjectControlledByWalkAnim(obj) {
    if (!obj || !currentPig) return false;
    if (obj === currentPig) return true;
    return walkAnimState.legBaseRotX.has(obj) || getActivePigLegs().includes(obj);
}

/**
 * Speichert die aktuelle Ruhepose (Y-Position und Bein-Rotationen) des Schweins.
 */
function captureWalkRestPose() {
    walkAnimState.legBaseRotX.clear();
    if (!currentPig) return;
    walkAnimState.pigBaseY = currentPig.position.y;
    const legs = getActivePigLegs();
    legs.forEach(leg => {
        walkAnimState.legBaseRotX.set(leg, leg.rotation.x);
    });
}

/**
 * Stellt die gespeicherte Ruhepose von Schwein und Beinen wieder her.
 */
function restoreWalkRestPose() {
    if (!currentPig) return;
    if (walkAnimState.legBaseRotX.size > 0 || walkAnimState.active) {
        currentPig.position.y = walkAnimState.pigBaseY;
        walkAnimState.legBaseRotX.forEach((baseRotX, leg) => {
            if (leg && leg.rotation) {
                leg.rotation.x = baseRotX;
            }
        });
    }
    if (selectedObject && (selectedObject === currentPig || walkAnimState.legBaseRotX.has(selectedObject))) {
        if (typeof updateGuiFromObject === 'function') {
            updateGuiFromObject(selectedObject, false);
        }
    }
}

/**
 * Aktualisiert die Status-Anzeige der Laufanimation in der Info-Leiste.
 */
function updateWalkStatusUI() {
    const el = document.getElementById('walk-status');
    if (!el) return;
    const running = Boolean(typeof guiParams !== 'undefined' && guiParams.walkAnimation);
    el.classList.toggle('active', running);
    el.innerHTML = running ? '<kbd>Leertaste</kbd> Laufen: An 🏃' : '<kbd>Leertaste</kbd> Laufen: Aus';
}

/**
 * Aktiviert oder deaktiviert die Laufanimation des Schweins.
 * @param {boolean} enabled
 */
function setWalkAnimationEnabled(enabled) {
    const nextState = Boolean(enabled);
    if (typeof guiParams !== 'undefined') {
        guiParams.walkAnimation = nextState;
    }

    if (nextState) {
        if (typeof commitPendingGuiTransform === 'function') commitPendingGuiTransform();
        if (!walkAnimState.active) {
            captureWalkRestPose();
            walkAnimState.phase = 0;
            walkAnimState.lastTimestamp = performance.now();
            walkAnimState.active = true;
        }
    } else {
        if (walkAnimState.active) {
            restoreWalkRestPose();
            walkAnimState.active = false;
            walkAnimState.lastTimestamp = null;
            walkAnimState.legBaseRotX.clear();
        }
    }

    updateWalkStatusUI();
}

/**
 * Schaltet die Laufanimation um.
 */
function toggleWalkAnimation() {
    setWalkAnimationEnabled(!(typeof guiParams !== 'undefined' && guiParams.walkAnimation));
}

/**
 * Bereitet die Laufanimation nach dem Laden oder Neuerstellen eines Schweins vor.
 * Ist die Laufanimation aktiv, läuft sie nahtlos mit dem neuen Modell weiter.
 * @param {THREE.Object3D[]} [legsFromFactory]
 */
function resetWalkAnimationForNewPig(legsFromFactory = []) {
    currentPigLegs = Array.isArray(legsFromFactory) ? legsFromFactory : [];
    walkAnimState.legBaseRotX.clear();
    walkAnimState.phase = 0;
    walkAnimState.lastTimestamp = performance.now();

    if (typeof guiParams !== 'undefined' && guiParams.walkAnimation) {
        captureWalkRestPose();
        walkAnimState.active = true;
    } else {
        walkAnimState.active = false;
    }
    updateWalkStatusUI();
}

/**
 * Führt einen Animationsschritt pro Render-Frame aus (identisch zur Laufanimation in js/gameplay.js).
 * @param {number} [now]
 */
function updateWalkAnimation(now = performance.now()) {
    if (!walkAnimState.active || !currentPig) return;

    if (walkAnimState.lastTimestamp === null) {
        walkAnimState.lastTimestamp = now;
    }
    const dtMs = Math.min(Math.max(now - walkAnimState.lastTimestamp, 0), 100);
    walkAnimState.lastTimestamp = now;

    const speed = (typeof guiParams !== 'undefined' && Number.isFinite(guiParams.walkSpeed))
        ? guiParams.walkSpeed
        : 0.065;

    walkAnimState.phase += dtMs * 0.01 * (speed * 15);
    const phase = walkAnimState.phase;
    const sinVal = Math.sin(phase);

    // Leichtes Auf- und Abwippen des Körpers wie im Spiel
    currentPig.position.y = walkAnimState.pigBaseY + sinVal * 0.06;

    // Beine animieren (4-Beiner oder 2-Beiner)
    const legs = getActivePigLegs();
    legs.forEach(leg => {
        if (!walkAnimState.legBaseRotX.has(leg)) {
            walkAnimState.legBaseRotX.set(leg, leg.rotation.x);
        }
    });

    if (legs.length === 4) {
        legs[0].rotation.x = walkAnimState.legBaseRotX.get(legs[0]) + sinVal * 0.4;
        legs[1].rotation.x = walkAnimState.legBaseRotX.get(legs[1]) - sinVal * 0.4;
        legs[2].rotation.x = walkAnimState.legBaseRotX.get(legs[2]) - sinVal * 0.4;
        legs[3].rotation.x = walkAnimState.legBaseRotX.get(legs[3]) + sinVal * 0.4;
    } else if (legs.length >= 2) {
        legs[0].rotation.x = walkAnimState.legBaseRotX.get(legs[0]) + sinVal * 0.5;
        legs[1].rotation.x = walkAnimState.legBaseRotX.get(legs[1]) - sinVal * 0.5;
    }
}
