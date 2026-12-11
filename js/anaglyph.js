/**
 * anaglyph.js
 * Konfigurierbarer Anaglyphen-3D-Renderer für Three.js (r187) sowie Live-3D-Vorschau
 * für das Einstellungsmenü.
 */

/**
 * @typedef {Object} AnaglyphSettings
 * @property {'left'|'right'} redSide - Seite des Rot-Kanals ('left' = Links Rot / Rechts Cyan-Grün, 'right' = umgekehrt)
 * @property {'color'|'red-green'|'dubois'} profile - Farbprofil für die Anaglyphen-Mischung
 * @property {number} redGain - Verstärkung des Rot-Kanals (0.0 - 1.5)
 * @property {number} greenGain - Verstärkung des Grün-Kanals (0.0 - 1.5)
 * @property {number} blueGain - Verstärkung des Blau-/Cyan-Kanals (0.0 - 1.5)
 * @property {number} saturation - Farbsättigung zur Reduktion von Farbrivalität (0.0 - 1.0)
 * @property {number} eyeSep - Augenabstand / 3D-Tiefe für StereoCamera (0.01 - 0.25)
 * @property {number} focus - Fokusabstand / Null-Parallaxen-Ebene (1.0 - 25.0)
 */

const ANAGLYPH_VERTEX_SHADER = /* glsl */ `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
    }
`;

const ANAGLYPH_FRAGMENT_SHADER = /* glsl */ `
    uniform sampler2D mapLeft;
    uniform sampler2D mapRight;
    uniform int uRedOnRight;
    uniform int uUseDubois;
    uniform vec3 uChannelGain;
    uniform float uSaturation;

    varying vec2 vUv;

    vec3 linearToSRGB(vec3 c) {
        vec3 clamped = max(c, vec3(0.0));
        return mix(
            pow(clamped, vec3(0.41666)) * 1.055 - vec3(0.055),
            clamped * 12.92,
            vec3(lessThanEqual(clamped, vec3(0.0031308)))
        );
    }

    vec3 applySaturation(vec3 c, float sat) {
        float luma = dot(c, vec3(0.299, 0.587, 0.114));
        return mix(vec3(luma), c, sat);
    }

    void main() {
        vec3 colL = linearToSRGB(texture2D(mapLeft, vUv).rgb);
        vec3 colR = linearToSRGB(texture2D(mapRight, vUv).rgb);

        // Zuordnung: Welches Auge liefert den Rot-Kanal und welches den Grün/Cyan-Kanal?
        vec3 eyeRed = (uRedOnRight == 1) ? colR : colL;
        vec3 eyeCyan = (uRedOnRight == 1) ? colL : colR;

        eyeRed = applySaturation(eyeRed, uSaturation);
        eyeCyan = applySaturation(eyeCyan, uSaturation);

        vec3 outColor;
        if (uUseDubois == 1) {
            // Eric Dubois Red-Cyan Projektionsmatrizen (minimiert Übersprechen / Ghosting)
            float r = (0.456100 * eyeRed.r + 0.500484 * eyeRed.g + 0.176381 * eyeRed.b)
                    + (-0.0434706 * eyeCyan.r - 0.0879388 * eyeCyan.g - 0.00155529 * eyeCyan.b);
            float g = (-0.0400822 * eyeRed.r - 0.0378246 * eyeRed.g - 0.0157589 * eyeRed.b)
                    + (0.378476 * eyeCyan.r + 0.733640 * eyeCyan.g - 0.0184503 * eyeCyan.b);
            float b = (-0.0152161 * eyeRed.r - 0.0205971 * eyeRed.g - 0.00546856 * eyeRed.b)
                    + (-0.0721527 * eyeCyan.r - 0.112961 * eyeCyan.g + 1.226400 * eyeCyan.b);
            outColor = max(vec3(r, g, b), vec3(0.0)) * uChannelGain;
        } else {
            outColor = vec3(
                eyeRed.r * uChannelGain.r,
                eyeCyan.g * uChannelGain.g,
                eyeCyan.b * uChannelGain.b
            );
        }

        gl_FragColor = vec4(clamp(outColor, 0.0, 1.0), 1.0);
    }
`;

class AnaglyphRenderer {
    /**
     * @param {THREE.WebGLRenderer} webglRenderer
     * @param {number} width
     * @param {number} height
     * @param {AnaglyphSettings} [initialSettings]
     */
    constructor(webglRenderer, width = window.innerWidth, height = window.innerHeight, initialSettings = null) {
        this.renderer = webglRenderer;
        this.stereo = new THREE.StereoCamera();
        this.stereo.eyeSep = 0.064;
        this.focusDistance = 6.0;

        const isWebGL2 = Boolean(webglRenderer.capabilities && webglRenderer.capabilities.isWebGL2);
        const rtParams = {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.NearestFilter,
            format: THREE.RGBAFormat,
            type: isWebGL2 && THREE.HalfFloatType ? THREE.HalfFloatType : THREE.UnsignedByteType
        };

        const pixelRatio = webglRenderer.getPixelRatio ? webglRenderer.getPixelRatio() : 1;
        const rtW = Math.max(1, Math.floor(width * pixelRatio));
        const rtH = Math.max(1, Math.floor(height * pixelRatio));

        this.renderTargetL = new THREE.WebGLRenderTarget(rtW, rtH, rtParams);
        this.renderTargetR = new THREE.WebGLRenderTarget(rtW, rtH, rtParams);

        this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.quadScene = new THREE.Scene();

        this.material = new THREE.ShaderMaterial({
            uniforms: {
                mapLeft: { value: this.renderTargetL.texture },
                mapRight: { value: this.renderTargetR.texture },
                uRedOnRight: { value: 0 },
                uUseDubois: { value: 0 },
                uChannelGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
                uSaturation: { value: 0.85 }
            },
            vertexShader: ANAGLYPH_VERTEX_SHADER,
            fragmentShader: ANAGLYPH_FRAGMENT_SHADER,
            depthTest: false,
            depthWrite: false
        });

        this.quadGeometry = new THREE.PlaneGeometry(2, 2);
        this.quadMesh = new THREE.Mesh(this.quadGeometry, this.material);
        this.quadScene.add(this.quadMesh);

        if (initialSettings) {
            this.applySettings(initialSettings);
        }
    }

    /**
     * Übernimmt alle Anaglyphen-Einstellungen in Echtzeit.
     * @param {AnaglyphSettings} settings
     */
    applySettings(settings) {
        if (!settings) return;
        const u = this.material.uniforms;
        u.uRedOnRight.value = settings.redSide === 'right' ? 1 : 0;
        u.uUseDubois.value = settings.profile === 'dubois' ? 1 : 0;
        u.uChannelGain.value.set(
            Number.isFinite(settings.redGain) ? settings.redGain : 1.0,
            Number.isFinite(settings.greenGain) ? settings.greenGain : 1.0,
            Number.isFinite(settings.blueGain) ? settings.blueGain : 1.0
        );
        u.uSaturation.value = Number.isFinite(settings.saturation) ? settings.saturation : 0.85;
        this.stereo.eyeSep = Number.isFinite(settings.eyeSep) ? settings.eyeSep : 0.064;
        this.focusDistance = Number.isFinite(settings.focus) ? settings.focus : 6.0;
    }

    /**
     * Passt die RenderTargets an die aktuelle Viewport-Größe an.
     * @param {number} width
     * @param {number} height
     */
    setSize(width, height) {
        const pixelRatio = this.renderer.getPixelRatio ? this.renderer.getPixelRatio() : 1;
        const rtW = Math.max(1, Math.floor(width * pixelRatio));
        const rtH = Math.max(1, Math.floor(height * pixelRatio));
        this.renderTargetL.setSize(rtW, rtH);
        this.renderTargetR.setSize(rtW, rtH);
    }

    /**
     * Rendert die Szene aus linker und rechter Augenperspektive und mischt das Anaglyphenbild.
     * @param {THREE.Scene} targetScene
     * @param {THREE.PerspectiveCamera} targetCamera
     */
    render(targetScene, targetCamera) {
        const r = this.renderer;
        const prevRenderTarget = r.getRenderTarget();
        const prevAutoClear = r.autoClear;

        if (targetScene.matrixWorldAutoUpdate === true) targetScene.updateMatrixWorld();
        if (targetCamera.parent === null && targetCamera.matrixWorldAutoUpdate === true) {
            targetCamera.updateMatrixWorld();
        }

        const prevFocus = targetCamera.focus;
        targetCamera.focus = this.focusDistance;
        this.stereo.update(targetCamera);
        this.stereo.cameraL.updateMatrixWorld();
        this.stereo.cameraR.updateMatrixWorld();
        targetCamera.focus = prevFocus;

        r.autoClear = true;

        // 1. Linkes Auge rendern
        r.setRenderTarget(this.renderTargetL);
        r.clear();
        r.render(targetScene, this.stereo.cameraL);

        // 2. Rechtes Auge rendern
        r.setRenderTarget(this.renderTargetR);
        r.clear();
        r.render(targetScene, this.stereo.cameraR);

        // 3. Beide Augenbilder über den Anaglyph-Shader zusammensetzen
        r.setRenderTarget(prevRenderTarget);
        r.clear();
        r.render(this.quadScene, this.quadCamera);

        r.autoClear = prevAutoClear;
    }

    /**
     * Gibt GPU-Ressourcen sauber frei.
     */
    dispose() {
        if (this.renderTargetL) this.renderTargetL.dispose();
        if (this.renderTargetR) this.renderTargetR.dispose();
        if (this.quadGeometry) this.quadGeometry.dispose();
        if (this.material) this.material.dispose();
    }
}

/**
 * Live-3D-Anaglyphen-Vorschau im Einstellungsmenü.
 * Rendert ein 3D-Kalibrierungsbild mit Vorder-, Mittel- und Hintergrundobjekten
 * über denselben AnaglyphRenderer wie das Hauptspiel.
 */
class AnaglyphPreview {
    /**
     * @param {HTMLCanvasElement} canvas
     */
    constructor(canvas) {
        this.canvas = canvas;
        this.width = 400;
        this.height = 250;
        this.rafId = null;
        this.isRunning = false;
        this.startTime = performance.now();
        this.initialized = false;

        this.renderer = null;
        this.effect = null;
        this.scene = null;
        this.camera = null;
        this.pigGroup = null;
        this.frontRing = null;
        this.frontCube = null;
        this.backOrb = null;
    }

    init(settings) {
        if (this.initialized || !this.canvas) return;
        try {
            this.renderer = new THREE.WebGLRenderer({
                canvas: this.canvas,
                antialias: true,
                alpha: false
            });
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            this.renderer.setSize(this.width, this.height, false);

            this.scene = new THREE.Scene();
            this.scene.background = new THREE.Color(0x0c0a0d);
            this.scene.fog = new THREE.FogExp2(0x0c0a0d, 0.055);

            this.camera = new THREE.PerspectiveCamera(55, this.width / this.height, 0.1, 100);
            this.camera.position.set(0, 0.35, 5.2);
            this.camera.lookAt(0, 0.1, 0);

            this.effect = new AnaglyphRenderer(this.renderer, this.width, this.height, settings);

            this._buildCalibrationScene();
            this.initialized = true;
        } catch (err) {
            console.warn('AnaglyphPreview WebGL init failed:', err);
        }
    }

    _buildCalibrationScene() {
        const s = this.scene;

        // Beleuchtung
        s.add(new THREE.AmbientLight(0xffffff, 0.7));
        const keyLight = new THREE.DirectionalLight(0xfff0dd, 1.1);
        keyLight.position.set(4, 6, 5);
        s.add(keyLight);
        const rimLight = new THREE.DirectionalLight(0x66ccff, 0.5);
        rimLight.position.set(-4, 2, -4);
        s.add(rimLight);

        // Tiefengitter (Boden & Decke) zur Tiefenwahrnehmung
        const floorGrid = new THREE.GridHelper(18, 18, 0xaaaaaa, 0x444444);
        floorGrid.position.set(0, -1.6, -2.5);
        s.add(floorGrid);

        // Fokus-Rahmen (Referenzebene bei Z = 0)
        const frameGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(3.8, 2.3, 0.05));
        const frameMat = new THREE.LineBasicMaterial({ color: 0xffffff });
        const focusFrame = new THREE.LineSegments(frameGeo, frameMat);
        focusFrame.position.set(0, 0.1, 0);
        s.add(focusFrame);

        // Hintergrund-Säulen & Kugel (tiefer im Raum, Z = -4.0)
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.4 });
        const pillarGeo = new THREE.CylinderGeometry(0.18, 0.18, 3.2, 16);
        [-2.4, 2.4].forEach(x => {
            const pillar = new THREE.Mesh(pillarGeo, pillarMat);
            pillar.position.set(x, 0, -3.5);
            s.add(pillar);
        });

        this.backOrb = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.65, 1),
            new THREE.MeshStandardMaterial({ color: 0x55ccff, roughness: 0.25, metalness: 0.3, wireframe: false })
        );
        this.backOrb.position.set(-1.6, 0.65, -3.0);
        s.add(this.backOrb);

        // Mittelgrund: Stilisiertes 3D-Zombie-Schwein (Z = -0.3)
        this.pigGroup = new THREE.Group();
        this.pigGroup.position.set(0, 0.1, -0.3);

        const skinMat = new THREE.MeshStandardMaterial({ color: 0xd992a4, roughness: 0.65 });
        const snoutMat = new THREE.MeshStandardMaterial({ color: 0xe6a8b8, roughness: 0.55 });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 });
        const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffff55, emissive: 0x88aa00, emissiveIntensity: 0.6 });

        const head = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 1.05), skinMat);
        this.pigGroup.add(head);

        const snout = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.38), snoutMat);
        snout.position.set(0, -0.14, 0.62);
        this.pigGroup.add(snout);

        [-0.14, 0.14].forEach(x => {
            const nostril = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10), darkMat);
            nostril.rotation.x = Math.PI / 2;
            nostril.position.set(x, -0.14, 0.82);
            this.pigGroup.add(nostril);
        });

        [-0.3, 0.3].forEach(x => {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), eyeMat);
            eye.position.set(x, 0.22, 0.53);
            this.pigGroup.add(eye);
            const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), darkMat);
            pupil.position.set(x, 0.22, 0.64);
            this.pigGroup.add(pupil);
        });

        [-0.48, 0.48].forEach(x => {
            const ear = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 4), skinMat);
            ear.position.set(x, 0.66, 0.05);
            ear.rotation.z = x < 0 ? 0.35 : -0.35;
            this.pigGroup.add(ear);
        });

        s.add(this.pigGroup);

        // Vordergrund-Objekte (kommen plastisch aus dem Bildschirm heraus, Z = +1.7 bis +2.1)
        this.frontRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.42, 0.09, 14, 28),
            new THREE.MeshStandardMaterial({ color: 0xffcc44, roughness: 0.25, metalness: 0.4 })
        );
        this.frontRing.position.set(1.35, -0.35, 1.75);
        s.add(this.frontRing);

        this.frontCube = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 0.45, 0.45),
            new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.3, metalness: 0.2 })
        );
        this.frontCube.position.set(-1.35, -0.45, 1.9);
        s.add(this.frontCube);
    }

    /**
     * Aktualisiert die Anaglyph-Parameter der Live-Vorschau.
     * @param {AnaglyphSettings} settings
     */
    updateSettings(settings) {
        if (!this.initialized) {
            this.init(settings);
        }
        if (this.effect) {
            // Fokus für die Mini-Vorschau proportional an den Abstand der Vorschaukamera (5.2) skalieren,
            // damit der Fokus-Regler auch in der Vorschau klar spürbar ist.
            const previewSettings = Object.assign({}, settings, {
                focus: Math.max(1.5, Math.min(14.0, (settings.focus || 6.0) * 0.85))
            });
            this.effect.applySettings(previewSettings);
            if (!this.isRunning) {
                this.renderOnce();
            }
        }
    }

    renderOnce() {
        if (!this.initialized || !this.effect) return;
        const elapsed = (performance.now() - this.startTime) * 0.001;
        if (this.pigGroup) {
            this.pigGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.45;
            this.pigGroup.rotation.x = Math.sin(elapsed * 0.6) * 0.1;
            this.pigGroup.position.y = 0.1 + Math.sin(elapsed * 1.6) * 0.08;
        }
        if (this.frontRing) {
            this.frontRing.rotation.x = elapsed * 0.9;
            this.frontRing.rotation.y = elapsed * 1.2;
        }
        if (this.frontCube) {
            this.frontCube.rotation.x = elapsed * 0.7;
            this.frontCube.rotation.y = -elapsed * 1.0;
        }
        if (this.backOrb) {
            this.backOrb.rotation.y = -elapsed * 0.5;
            this.backOrb.rotation.z = elapsed * 0.3;
        }
        this.effect.render(this.scene, this.camera);
    }

    start(settings) {
        this.init(settings);
        if (!this.initialized) return;
        this.updateSettings(settings);
        if (this.isRunning) return;
        this.isRunning = true;
        const loop = () => {
            if (!this.isRunning) return;
            this.renderOnce();
            this.rafId = requestAnimationFrame(loop);
        };
        this.rafId = requestAnimationFrame(loop);
    }

    stop() {
        this.isRunning = false;
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }
}

window.AnaglyphRenderer = AnaglyphRenderer;
window.AnaglyphPreview = AnaglyphPreview;
