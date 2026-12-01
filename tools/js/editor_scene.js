/**
 * editor_scene.js
 * 3D-Szene, Renderer, Beleuchtung, Helfer und Kamera/Transformations-Steuerung.
 */

// 1. Hintergrund & Kamera
scene.background = new THREE.Color(0x222233);
camera.position.set(4, 3, -5);

// 2. WebGL-Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.physicallyCorrectLights = true;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.NoToneMapping;
renderer.domElement.tabIndex = 0;

document.body.appendChild(renderer.domElement);

// 3. OrbitControls
const orbit = new THREE.OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 1, 0);
orbit.update();

// 4. TransformControls (Gizmo)
const transformControl = new THREE.TransformControls(camera, renderer.domElement);
scene.add(transformControl.getHelper ? transformControl.getHelper() : transformControl);

// 5. Beleuchtung & Helfer
scene.add(new THREE.AmbientLight(0x888888));

const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(5, 10, -5);
scene.add(dirLight);

const dirLight2 = new THREE.DirectionalLight(0xffffff, 0.4);
dirLight2.position.set(-5, 5, 5);
scene.add(dirLight2);

/**
 * Erzeugt eine prozedurale Bodentextur für den 3D-Editor.
 * @returns {THREE.CanvasTexture}
 */
function createEditorGroundTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#2d3a27';
    ctx.fillRect(0, 0, size, size);

    const shades = ['#35462e', '#3f5236', '#283422', '#474232', '#222c1d'];
    for (let i = 0; i < 6000; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const length = Math.random() * 6 + 2;
        ctx.fillStyle = shades[Math.floor(Math.random() * shades.length)];
        ctx.globalAlpha = Math.random() * 0.4 + 0.3;
        ctx.fillRect(x, y, Math.random() * 3 + 1, length);
    }
    ctx.globalAlpha = 1.0;

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(4, 4);
    return texture;
}

/**
 * Liefert die Y-Position des Spielbodens relativ zum Schweine-Ursprung.
 * Im Spiel stehen Schweine bei y = groundY + (type === 1 ? 1.1 : 1.0).
 * @returns {number}
 */
function getEditorGroundY() {
    const pigType = (typeof guiParams !== 'undefined') ? guiParams.pigType : 0;
    return pigType === 1 ? -1.1 : -1.0;
}

const groundGeo = new THREE.PlaneGeometry(10, 10);
const groundMat = new THREE.MeshStandardMaterial({
    map: createEditorGroundTexture(),
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.DoubleSide
});
const groundMesh = new THREE.Mesh(groundGeo, groundMat);
groundMesh.name = 'editorGround';
groundMesh.rotation.x = -Math.PI / 2;
groundMesh.receiveShadow = true;
groundMesh.visible = (typeof guiParams !== 'undefined') ? Boolean(guiParams.showGround) : true;
scene.add(groundMesh);

const gridHelper = new THREE.GridHelper(10, 10, 0x555555, 0x444444);
scene.add(gridHelper);
scene.add(new THREE.AxesHelper(2));

/**
 * Richtet Boden und Gitter auf der korrekten Bodenhöhe des aktuellen Schweins aus.
 */
function updateGroundPosition() {
    const groundY = getEditorGroundY();
    groundMesh.position.y = groundY;
    gridHelper.position.y = groundY + 0.002;
}

/**
 * Schaltet die Sichtbarkeit des Bodens um.
 * @param {boolean} visible
 */
function setGroundVisible(visible) {
    groundMesh.visible = Boolean(visible);
    if (typeof guiParams !== 'undefined') {
        guiParams.showGround = Boolean(visible);
    }
}

updateGroundPosition();

// 6. Werkzeug-Modi & Auswahl-Sperre
function setTransformMode(mode) {
    transformControl.setMode(mode);
    if (typeof guiParams !== 'undefined') guiParams.transformMode = mode;
    ['translate', 'rotate', 'scale'].forEach(m => {
        const el = document.getElementById(`mode-${m}`);
        if (el) el.classList.toggle('active', m === mode);
    });
}

function updateLockStatusUI() {
    const el = document.getElementById('lock-status');
    if (!el) return;
    const locked = Boolean(typeof guiParams !== 'undefined' && guiParams.selectionLocked);
    el.classList.toggle('locked', locked);
    el.innerHTML = locked ? '<kbd>L</kbd> Auswahl: Gesperrt 🔒' : '<kbd>L</kbd> Auswahl: Frei';
}

function toggleSelectionLock(forceState) {
    if (typeof guiParams === 'undefined') return;
    guiParams.selectionLocked = (typeof forceState === 'boolean') ? forceState : !guiParams.selectionLocked;
    updateLockStatusUI();
}
