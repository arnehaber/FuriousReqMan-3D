// --- GAMEPLAY AND MAIN LOOP ---
const clock = typeof THREE.Timer !== 'undefined' ? new THREE.Timer() : new THREE.Clock(); // Delta-Time Clock / Timer

const container = document.getElementById('game-container'), scoreDisplay = document.getElementById('score-display'), timerDisplay = document.getElementById('timer-display'), ammoDisplay = document.getElementById('ammo-display'), gameOverScreen = document.getElementById('game-over'), loadingScreen = document.getElementById('loading-screen'), finalScoreDisplay = document.getElementById('final-score'), highscoreForm = document.getElementById('highscore-form'), playerNameInput = document.getElementById('player-name'), loadingHighscoreBody = document.getElementById('loading-highscore-body'), gameoverHighscoreBody = document.getElementById('gameover-highscore-body'), instructionsOverlay = document.getElementById('instructions-overlay'), healthValueDisplay = document.getElementById('health-value'), gameOverTitle = document.getElementById('game-over-title'), damageVignette = document.getElementById('damage-vignette'), scoreCalcText = document.getElementById('score-calc-text');
const statsHpCount = document.getElementById('stats-hp-count'), statsTimeCount = document.getElementById('stats-time-count'), statsCoffeeCount = document.getElementById('stats-coffee-count'), statsLightningCount = document.getElementById('stats-lightning-count'), statsFreezeCount = document.getElementById('stats-freeze-count');
const activePowerupsDisplay = document.getElementById('active-powerups-display');
const keysPressed = { w: false, a: false, s: false, d: false };
// --- TOUCH CONTROLS ---
const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
let joyMoveX = 0, joyMoveY = 0;
let joyLookX = 0, joyLookY = 0;
let managerLeft = null, managerRight = null;

let isJumping = false, jumpVelocity = 0, playerCurrentGroundY = 0;
let isGameOver = true;
let collectedHp = 0, collectedTime = 0, collectedCoffee = 0, collectedLightning = 0, collectedFreeze = 0, collectedTreasure = 0; // NEU
let lastTeleportTime = 0; 
let isTransitioningLevel = false;
let levelBannerTimeout = null;
let playerWeapon = null;
let muzzleFlash = null;
let muzzleFlashMesh = null;
let weaponRecoil = 0;

// --- MAP VARIABLES ---
let isMapOpen = false;
let discoveredMaps = []; 
let currentMapLevelHash = "";

// --- 3D ANAGLYPH STATE ---
let anaglyphEffect = null;

function isSettingsOpenSafe() {
    return typeof isSettingsMenuOpen === 'function' && isSettingsMenuOpen();
}

function applyGame3DMode() {
    if (!renderer) return;
    const useAnaglyph = typeof gameSettings !== 'undefined' && gameSettings.mode3D === 'anaglyph';
    if (useAnaglyph && typeof AnaglyphRenderer === 'function') {
        if (!anaglyphEffect) {
            anaglyphEffect = new AnaglyphRenderer(renderer, window.innerWidth, window.innerHeight, gameSettings.anaglyph);
        } else {
            anaglyphEffect.applySettings(gameSettings.anaglyph);
        }
    } else if (anaglyphEffect) {
        anaglyphEffect.dispose();
        anaglyphEffect = null;
    }
}
window.applyGame3DMode = applyGame3DMode;

function refreshHudLocalization() {
    if (scoreDisplay) scoreDisplay.innerText = t('hud_score', { score: score });
    if (timerDisplay) timerDisplay.innerText = t('hud_time', { time: timeLeft });
    if (healthValueDisplay) healthValueDisplay.innerText = t('hud_hp', { hp: hp });
}
window.refreshHudLocalization = refreshHudLocalization;

function applyGameConfiguration() {
    let config;
    if (currentGameMode === 'FREE') {
        config = { timeLeft: 60, currentSpeedMultiplier: 1.0, MAX_AMMO: 10, RELOAD_TIME: 250, HP_HEAL_AMOUNT: 20, MAX_OVERHEAL_HP: 140, TIME_BONUS_AMOUNT: 8, COFFEE_TIMER: 7.0, COFFEE_SPEED_MULTI: 1.4, INFINITE_AMMO_TIMER: 6.0, FREEZE_TIME: 6.0, POWERUP_SCORE_BONUS: 1000, playerBaseSpeed: 0.18, gravity: 0.015 };
    } else {
        config = episodes[activeEpisodeIndex].configuration;
    }

    timeLeft = config.timeLeft !== undefined ? config.timeLeft : 60;
    window.baseSpeedMultiplier = config.currentSpeedMultiplier !== undefined ? config.currentSpeedMultiplier : 1.0;
    currentSpeedMultiplier = window.baseSpeedMultiplier;
    
    MAX_AMMO = config.MAX_AMMO !== undefined ? config.MAX_AMMO : 10;
    RELOAD_TIME = config.RELOAD_TIME !== undefined ? config.RELOAD_TIME : 250;
    HP_HEAL_AMOUNT = config.HP_HEAL_AMOUNT !== undefined ? config.HP_HEAL_AMOUNT : 20;
    MAX_OVERHEAL_HP = config.MAX_OVERHEAL_HP !== undefined ? config.MAX_OVERHEAL_HP : 140;
    TIME_BONUS_AMOUNT = config.TIME_BONUS_AMOUNT !== undefined ? config.TIME_BONUS_AMOUNT : 8;
    COFFEE_TIMER = config.COFFEE_TIMER !== undefined ? config.COFFEE_TIMER : 7.0;
    COFFEE_SPEED_MULTI = config.COFFEE_SPEED_MULTI !== undefined ? config.COFFEE_SPEED_MULTI : 1.4;
    INFINITE_AMMO_TIMER = config.INFINITE_AMMO_TIMER !== undefined ? config.INFINITE_AMMO_TIMER : 6.0;
    FREEZE_TIME = config.FREEZE_TIME !== undefined ? config.FREEZE_TIME : 6.0;
    POWERUP_SCORE_BONUS = config.POWERUP_SCORE_BONUS !== undefined ? config.POWERUP_SCORE_BONUS : 1000;
    playerBaseSpeed = config.playerBaseSpeed !== undefined ? config.playerBaseSpeed : 0.18;
    gravity = config.gravity !== undefined ? config.gravity : 0.015;
    AllPigsShallBeCleared = config.AllPigsShallBeCleared !== undefined ? config.AllPigsShallBeCleared : true;
    if (typeof updateHelpValues === 'function') updateHelpValues();
}

function showLevelBanner(title, subtitle) {
    const banner = document.getElementById('level-title-banner');
    document.getElementById('level-title-text').innerText = title;
    document.getElementById('level-title-sub').innerText = subtitle || "";
    banner.style.display = 'block';
    banner.style.opacity = 1;
    
    if(levelBannerTimeout) clearTimeout(levelBannerTimeout);
    levelBannerTimeout = setTimeout(() => {
        let op = 1;
        const fade = setInterval(() => {
            op -= 0.05;
            banner.style.opacity = op;
            if (op <= 0) { clearInterval(fade); banner.style.display = 'none'; }
        }, 50);
    }, 2500);
}

function transitionToNextLevel() {
    const ep = episodes[activeEpisodeIndex];
    if (ep && activeLevelIndex + 1 < ep.levels.length) {
        activeLevelIndex++;
        applyGameConfiguration();
        buildLevelFromData(ep.levels[activeLevelIndex]);
        showLevelBanner(t(ep.levels[activeLevelIndex].name), t('msg_eliminate_targets'));
        setTimeout(() => isTransitioningLevel = false, 1000);
    } else {
        endGame(false); 
        isTransitioningLevel = false;
    }
}

function startSelectedMode(e) {
    if(e) e.preventDefault();
    if (currentGameMode === 'LEVEL') activeLevelIndex = 0; 
    const levelUi = document.getElementById('level-ui');
    if (levelUi) levelUi.style.display = 'none';
    pressStartButton(); 
}

function dispose3dObject(obj) {
    if (!obj) return;
    obj.traverse(child => { 
        if (child.isMesh) {
            if (child.geometry) child.geometry.dispose(); 
            if (child.material && child.userData.hasClonedMat) child.material.dispose();
        }
    });
}

let lastSavedScoreKey = null;

function getHighscoreKey() {
    if (currentGameMode === 'FREE') return 'HIGHSCORE_FREE_MODE';
    const epName = episodes[activeEpisodeIndex].name.replace(/[^a-zA-Z0-9]/g, '_');
    return 'HIGHSCORE_EPISODE_' + epName;
}

function saveRawData(value) { try { localStorage.setItem(getHighscoreKey(), btoa(encodeURIComponent(value))); } catch(e) {} }
function loadRawData() { try { return localStorage.getItem(getHighscoreKey()); } catch(e) { return null; } }
function loadHighscores() { 
    const raw = loadRawData(); 
    if (!raw) return []; 
    try { 
        const parsed = JSON.parse(decodeURIComponent(atob(raw))); 
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) { 
        try { localStorage.removeItem(getHighscoreKey()); } catch(c) {} 
        return []; 
    } 
}

function saveHighscore(name, score) { 
    const highscores = loadHighscores(); 
    const now = new Date(); 
    const dateString = now.toLocaleDateString('en-US') + ' ' + now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }); 
    const cleanName = name || t('txt_unknown');
    highscores.push({ name: cleanName, score: score, date: dateString }); 
    highscores.sort((a, b) => b.score - a.score); 
    const topHighscores = highscores.slice(0, 10);
    saveRawData(JSON.stringify(topHighscores)); 
    lastSavedScoreKey = `${cleanName}_${score}_${dateString}`;
    displayHighscores(); 
}

function checkHighscoreEligibility(score) { const highscores = loadHighscores(); return highscores.length < 10 || score > highscores[highscores.length - 1].score; }

function displayHighscores() { 
    const highscores = loadHighscores(); 
    const htmlContent = (!Array.isArray(highscores) || highscores.length === 0) 
        ? `<tr><td colspan="4" style="text-align:center; color:#888;">${t('txt_no_entries')}</td></tr>` 
        : highscores.map((entry, index) => {
            const entryName = entry && entry.name ? String(entry.name) : t('txt_unknown');
            const entryScore = entry && entry.score ? entry.score : 0;
            const entryDate = entry && entry.date ? entry.date : '';
            const entryKey = `${entryName}_${entryScore}_${entryDate}`;
            const isHighlighted = (entryKey === lastSavedScoreKey);
            const rowClass = isHighlighted ? ' class="highlighted-score"' : '';
            return `<tr${rowClass}><td class="rank-col">#${index + 1}</td><td>${escapeHtml(entryName)}</td><td class="score-col">${entryScore}</td><td>${entryDate}</td></tr>`;
        }).join(''); 
    
    const bodyStart = document.getElementById('loading-highscore-body');
    const bodyGameOver = document.getElementById('gameover-highscore-body');
    if (bodyStart) bodyStart.innerHTML = htmlContent; 
    if (bodyGameOver) bodyGameOver.innerHTML = htmlContent; 
}

function escapeHtml(text) { if (!text) return text; return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

// --- SICHTLINIEN- & WEGFINDUNGS-HELFER ---
function segmentIntersectsAABB2D(x1, z1, x2, z2, minX, maxX, minZ, maxZ) {
    let t0 = 0.0, t1 = 1.0;
    const dx = x2 - x1;
    const dz = z2 - z1;

    const checks = [
        [-dx, x1 - minX],
        [ dx, maxX - x1],
        [-dz, z1 - minZ],
        [ dz, maxZ - z1]
    ];

    for (let i = 0; i < 4; i++) {
        const p = checks[i][0];
        const q = checks[i][1];
        if (Math.abs(p) < 1e-8) {
            if (q < 0) return false;
        } else {
            const t = q / p;
            if (p < 0) {
                if (t > t1) return false;
                if (t > t0) t0 = t;
            } else {
                if (t < t0) return false;
                if (t < t1) t1 = t;
            }
        }
    }
    return t0 <= t1;
}

function hasLineOfSightToPlayer(pig, pigGroundY, solidObstacles) {
    const px = pig.mesh.position.x;
    const pz = pig.mesh.position.z;
    const tx = camera.position.x;
    const tz = camera.position.z;

    if (currentGameMode === 'LEVEL') {
        if (Math.abs(pigGroundY - playerCurrentGroundY) > 1.0) return false;

        for (let w = 0; w < solidObstacles.length; w++) {
            const wall = solidObstacles[w];
            if (Math.abs(wall.y - pigGroundY) < 1.0) {
                const r = wall.radius;
                if (segmentIntersectsAABB2D(px, pz, tx, tz, wall.x - r, wall.x + r, wall.z - r, wall.z + r)) {
                    return false;
                }
            }
        }
        return true;
    } else {
        // Im FREE-Mode blockieren hohe Felsen die Sichtlinie von Schussschweinen
        const segDx = tx - px;
        const segDz = tz - pz;
        const segLenSq = segDx * segDx + segDz * segDz;
        if (segLenSq < 1e-6) return true;

        for (let i = 0; i < obstacles.length; i++) {
            const obs = obstacles[i];
            if (obs.height !== undefined && obs.height < 1.5) continue;
            const t = Math.max(0, Math.min(1, ((obs.x - px) * segDx + (obs.z - pz) * segDz) / segLenSq));
            const closestX = px + t * segDx;
            const closestZ = pz + t * segDz;
            const distSq = (obs.x - closestX) * (obs.x - closestX) + (obs.z - closestZ) * (obs.z - closestZ);
            if (distSq < obs.radius * obs.radius) return false;
        }
        return true;
    }
}

function findNextGridWaypoint(pig, pigGroundY, targetX, targetZ, now) {
    if (typeof episodes === 'undefined' || !episodes[activeEpisodeIndex]) return null;
    const activeEpisode = episodes[activeEpisodeIndex];
    const activeLevel = activeEpisode && activeEpisode.levels ? activeEpisode.levels[activeLevelIndex] : null;
    if (!activeLevel || !activeLevel.layers) return null;

    const layerIdx = Math.round(pigGroundY / LAYER_HEIGHT);
    const layer = activeLevel.layers[layerIdx];
    if (!layer || !levelMaxRows || !levelMaxCols) return null;

    const halfW = (levelMaxCols * TILE_SIZE) / 2;
    const halfH = (levelMaxRows * TILE_SIZE) / 2;

    const startCol = Math.max(0, Math.min(levelMaxCols - 1, Math.round((pig.mesh.position.x + halfW) / TILE_SIZE)));
    const startRow = Math.max(0, Math.min(levelMaxRows - 1, Math.round((pig.mesh.position.z + halfH) / TILE_SIZE)));
    const goalCol = Math.max(0, Math.min(levelMaxCols - 1, Math.round((targetX + halfW) / TILE_SIZE)));
    const goalRow = Math.max(0, Math.min(levelMaxRows - 1, Math.round((targetZ + halfH) / TILE_SIZE)));

    if (startCol === goalCol && startRow === goalRow) {
        return { x: targetX, z: targetZ, reachable: true };
    }

    // Gecachten Wegpunkt verwenden, solange er noch frisch ist und nicht erreicht wurde
    if (pig.pathCache && pig.pathCacheTime && (now - pig.pathCacheTime) < 220 &&
        pig.pathCache.goalCol === goalCol && pig.pathCache.goalRow === goalRow) {
        const distToWp = Math.hypot(pig.pathCache.x - pig.mesh.position.x, pig.pathCache.z - pig.mesh.position.z);
        if (distToWp > 0.45) {
            return pig.pathCache;
        }
    }

    const totalCells = levelMaxRows * levelMaxCols;
    const blockedGrid = new Uint8Array(totalCells);

    for (let r = 0; r < levelMaxRows; r++) {
        const rowData = layer[r];
        for (let c = 0; c < levelMaxCols; c++) {
            const idx = r * levelMaxCols + c;
            const cell = rowData ? rowData[c] : undefined;
            if (cell === undefined || cell === '|') {
                blockedGrid[idx] = 1;
            } else if (cell === 'D' || cell === 'S') {
                const tileX = c * TILE_SIZE - halfW;
                const tileZ = r * TILE_SIZE - halfH;
                const door = levelDoors.find(d =>
                    Math.abs(d.y - pigGroundY) < 1.0 &&
                    Math.abs(d.x - tileX) < TILE_SIZE * 0.6 &&
                    Math.abs(d.z - tileZ) < TILE_SIZE * 0.6
                );
                if (!door || door.state !== 'open') {
                    blockedGrid[idx] = 1;
                }
            }
        }
    }

    // Zusätzliche Hitboxen auf derselben Etage berücksichtigen
    for (let w = 0; w < levelWallHitboxes.length; w++) {
        const wall = levelWallHitboxes[w];
        if (Math.abs(wall.y - pigGroundY) < 1.0) {
            const wc = Math.round((wall.x + halfW) / TILE_SIZE);
            const wr = Math.round((wall.z + halfH) / TILE_SIZE);
            if (wr >= 0 && wr < levelMaxRows && wc >= 0 && wc < levelMaxCols) {
                blockedGrid[wr * levelMaxCols + wc] = 1;
            }
        }
    }

    const startIdx = startRow * levelMaxCols + startCol;
    const goalIdx = goalRow * levelMaxCols + goalCol;
    blockedGrid[startIdx] = 0; // Startkachel immer begehbar halten, falls das Schwein nah an einer Wand steht

    const visited = new Uint8Array(totalCells);
    const parent = new Int32Array(totalCells);
    parent.fill(-1);

    const queue = new Int32Array(totalCells);
    let head = 0, tail = 0;
    queue[tail++] = startIdx;
    visited[startIdx] = 1;

    // 4 Kardinal- + 4 Diagonalrichtungen
    const dirs = [
        [-1,  0, false],
        [ 1,  0, false],
        [ 0, -1, false],
        [ 0,  1, false],
        [-1, -1, true],
        [-1,  1, true],
        [ 1, -1, true],
        [ 1,  1, true]
    ];

    let found = false;
    while (head < tail) {
        const curr = queue[head++];
        if (curr === goalIdx) {
            found = true;
            break;
        }
        const cr = (curr / levelMaxCols) | 0;
        const cc = curr % levelMaxCols;

        for (let d = 0; d < 8; d++) {
            const dr = dirs[d][0];
            const dc = dirs[d][1];
            const isDiag = dirs[d][2];
            const nr = cr + dr;
            const nc = cc + dc;

            if (nr < 0 || nr >= levelMaxRows || nc < 0 || nc >= levelMaxCols) continue;
            const nIdx = nr * levelMaxCols + nc;
            if (visited[nIdx] || blockedGrid[nIdx]) continue;

            // Diagonale Schritte nur erlauben, wenn beide angrenzenden Kacheln frei sind (verhindert Hängenbleiben an Ecken)
            if (isDiag) {
                if (blockedGrid[(cr + dr) * levelMaxCols + cc] || blockedGrid[cr * levelMaxCols + (cc + dc)]) {
                    continue;
                }
            }

            visited[nIdx] = 1;
            parent[nIdx] = curr;
            queue[tail++] = nIdx;
        }
    }

    if (!found) {
        pig.pathCache = null;
        return null;
    }

    // Pfad vom Ziel zurück zum Start verfolgen
    let stepIdx = goalIdx;
    let prevIdx = parent[stepIdx];
    const pathIndices = [stepIdx];
    while (prevIdx !== -1 && prevIdx !== startIdx) {
        pathIndices.push(prevIdx);
        stepIdx = prevIdx;
        prevIdx = parent[stepIdx];
    }

    // Ersten Wegpunkt wählen (oder den zweiten, falls der erste fast schon erreicht ist)
    let chosenIdx = pathIndices[pathIndices.length - 1];
    const firstCol = chosenIdx % levelMaxCols;
    const firstRow = (chosenIdx / levelMaxCols) | 0;
    const firstX = firstCol * TILE_SIZE - halfW;
    const firstZ = firstRow * TILE_SIZE - halfH;

    if (pathIndices.length >= 2 && Math.hypot(firstX - pig.mesh.position.x, firstZ - pig.mesh.position.z) < 0.75) {
        chosenIdx = pathIndices[pathIndices.length - 2];
    }

    const wpCol = chosenIdx % levelMaxCols;
    const wpRow = (chosenIdx / levelMaxCols) | 0;
    const result = {
        x: wpCol * TILE_SIZE - halfW,
        z: wpRow * TILE_SIZE - halfH,
        goalCol,
        goalRow,
        reachable: true
    };
    pig.pathCache = result;
    pig.pathCacheTime = now;
    return result;
}

function updateMapDiscovery(layerIdx, layerData) {
    if (!discoveredMaps[layerIdx]) discoveredMaps[layerIdx] = Array.from({length: levelMaxRows}, () => new Array(levelMaxCols).fill(false));
    let pCol = Math.round((camera.position.x + (levelMaxCols * TILE_SIZE) / 2) / TILE_SIZE);
    let pRow = Math.round((camera.position.z + (levelMaxRows * TILE_SIZE) / 2) / TILE_SIZE);

    for(let r=-1; r<=1; r++) {
        for(let c=-1; c<=1; c++) {
            if(pRow+r >= 0 && pRow+r < levelMaxRows && pCol+c >= 0 && pCol+c < levelMaxCols) {
                discoveredMaps[layerIdx][pRow+r][pCol+c] = true;
            }
        }
    }

    const maxSightTiles = 12; 
    for(let angle=0; angle < Math.PI*2; angle += 0.05) {
        let dx = Math.cos(angle);
        let dy = Math.sin(angle);
        for(let dist=0; dist < maxSightTiles; dist += 0.5) {
            let c = Math.round(pCol + dx * dist);
            let r = Math.round(pRow + dy * dist);
            if(r>=0 && r<levelMaxRows && c>=0 && c<levelMaxCols) {
                discoveredMaps[layerIdx][r][c] = true;
                let cell = layerData[r] && layerData[r][c] ? layerData[r][c] : ' ';
                if(cell === '|') break; 
                if(cell === 'D' || cell === 'S') {
                    let doorObj = levelDoors.find(d => Math.abs(d.y - playerCurrentGroundY) < 1.0 && Math.round((d.x + (levelMaxCols * TILE_SIZE) / 2) / TILE_SIZE) === c && Math.round((d.z + (levelMaxRows * TILE_SIZE) / 2) / TILE_SIZE) === r);
                    if (!doorObj || doorObj.state !== 'open') break; 
                }
            } else break; 
        }
    }
}

function drawMap(layerIdx, layerData) {
    const cvs = document.getElementById('map-canvas');
    if(!cvs) return;
    const ctx = cvs.getContext('2d');
    
    const mapDisplaySize = 300; 
    cvs.width = mapDisplaySize;
    cvs.height = mapDisplaySize;
    
    ctx.clearRect(0, 0, cvs.width, cvs.height);
    
    let pCol = Math.round((camera.position.x + (levelMaxCols * TILE_SIZE) / 2) / TILE_SIZE);
    let pRow = Math.round((camera.position.z + (levelMaxRows * TILE_SIZE) / 2) / TILE_SIZE);

    const cellSize = Math.min(mapDisplaySize / levelMaxCols, mapDisplaySize / levelMaxRows);
    const offsetX = (mapDisplaySize - (levelMaxCols * cellSize)) / 2;
    const offsetY = (mapDisplaySize - (levelMaxRows * cellSize)) / 2;

    if(!discoveredMaps[layerIdx]) return;

    for(let r=0; r<levelMaxRows; r++) {
        for(let c=0; c<levelMaxCols; c++) {
            if(discoveredMaps[layerIdx][r][c]) {
                let cell = layerData[r] && layerData[r][c] ? layerData[r][c] : ' ';
                let x = offsetX + c * cellSize;
                let y = offsetY + r * cellSize;
                
                ctx.fillStyle = '#111';
                if (cell === '|' || cell === 'S') ctx.fillStyle = '#777'; 
                else if (cell === 'D') ctx.fillStyle = '#8b5a2b'; 
                else if (cell === 'E') ctx.fillStyle = '#0088ff'; 
                else if (cell === '+') ctx.fillStyle = '#22aa22'; 
                else if (cell === '-') ctx.fillStyle = '#aa2222'; 
                
                ctx.fillRect(x, y, cellSize+0.5, cellSize+0.5); 
            }
        }
    }

    let px = offsetX + pCol * cellSize + cellSize/2;
    let py = offsetY + pRow * cellSize + cellSize/2;
    
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); 
    let angle = Math.atan2(forward.z, forward.x); 
    
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle + Math.PI / 2);
    
    ctx.fillStyle = '#00ff00';
    ctx.beginPath();
    let size = Math.max(cellSize * 0.6, 4);
    ctx.moveTo(0, -size); 
    ctx.lineTo(-size*0.7, size*0.7);
    ctx.lineTo(size*0.7, size*0.7);
    ctx.closePath();
    ctx.fill();
    
    ctx.restore();
}

let lastMapToggleTime = 0;
function toggleMap(e) {
    if (e) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const now = performance.now();
    if (now - lastMapToggleTime < 250) return;
    lastMapToggleTime = now;

    const mapOverlay = document.getElementById('map-overlay');
    if (!mapOverlay || currentGameMode !== 'LEVEL') return;

    isMapOpen = !isMapOpen;
    mapOverlay.style.display = isMapOpen ? 'flex' : 'none';

    const btnMap = document.getElementById('btn-map');
    if (btnMap) {
        if (isMapOpen) {
            btnMap.classList.add('active');
            btnMap.innerText = '✕';
        } else {
            btnMap.classList.remove('active');
            btnMap.innerText = t('mob_map');
        }
    }
}

function closeMap() {
    isMapOpen = false;
    const mo = document.getElementById('map-overlay');
    if (mo) mo.style.display = 'none';
    const btnMap = document.getElementById('btn-map');
    if (btnMap) {
        btnMap.classList.remove('active');
        btnMap.innerText = t('mob_map');
    }
}

function animate3D() {
    requestAnimationFrame(animate3D);
    if (clock.update) clock.update();
    const dt = clock.getDelta();
    const clampedDt = Math.min(dt, 0.1);
    const timeScale = clampedDt * 60;

    if (!isGameOver && gameOverScreen.style.display !== 'flex' && loadingScreen.style.display === 'none') {
        handlePlayerMovement(timeScale);
    }
	
    if (!isGameOver && gameOverScreen.style.display !== 'flex' && loadingScreen.style.display === 'none' && isTouchDevice && (joyLookX !== 0 || joyLookY !== 0) && document.getElementById('instructions-overlay').style.display !== 'flex') {
        camera.rotation.y -= joyLookX * 0.035 * timeScale;
        camera.rotation.x += joyLookY * 0.035 * timeScale;
        camera.rotation.x = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, camera.rotation.x));
    }

    if (playerWeapon) {
        if (weaponRecoil > 0) {
            weaponRecoil -= dt * 6;
            if (weaponRecoil < 0) weaponRecoil = 0;
        }

        playerWeapon.position.z = -0.4 + (weaponRecoil * 0.15);
        playerWeapon.position.y = -0.25 + (weaponRecoil * 0.05);
        playerWeapon.rotation.x = weaponRecoil * 0.25;

        if ((keysPressed.w || keysPressed.a || keysPressed.s || keysPressed.d) && !isJumping) {
            const time = performance.now() * 0.008;
            playerWeapon.position.y = -0.25 + Math.sin(time) * 0.01 + (weaponRecoil * 0.05);
            playerWeapon.position.x = 0.25 + Math.cos(time * 0.5) * 0.01;
        } else {
            playerWeapon.position.x = 0.25; 
        }

        if (muzzleFlash && muzzleFlash.intensity > 0) {
            muzzleFlash.intensity -= dt * 15;
            if (muzzleFlash.intensity < 0) muzzleFlash.intensity = 0;
        }
        if (muzzleFlashMesh && muzzleFlashMesh.children[0].material.opacity > 0) {
            muzzleFlashMesh.children.forEach(c => {
                c.material.opacity -= dt * 15;
                if (c.material.opacity < 0) c.material.opacity = 0;
            });
        }
    }

    if (!isGameOver && gameOverScreen.style.display !== 'flex' && !isPaused && timeLeft > 0 && hp > 0 && loadingScreen.style.display === 'none' && instructionsOverlay.style.display !== 'flex') {
		const now = performance.now();
        let activeHtml = '';
        const crosshairElem = document.getElementById('crosshair'); 

		if (coffeeEndTime > now) { activeHtml += `<div class="active-buff buff-coffee">☕ ${Math.ceil((coffeeEndTime - now)/1000)}s</div>`; } 
		else if (currentSpeedMultiplier !== window.baseSpeedMultiplier) { currentSpeedMultiplier = window.baseSpeedMultiplier; camera.fov = 75; camera.updateProjectionMatrix(); }        
        
		if (infiniteAmmoEndTime > now) { 
            activeHtml += `<div class="active-buff buff-lightning">⚡ ${Math.ceil((infiniteAmmoEndTime - now)/1000)}s</div>`; 
            if (crosshairElem && !crosshairElem.classList.contains('infinite-ammo')) crosshairElem.classList.add('infinite-ammo');
        } else {
            if (crosshairElem && crosshairElem.classList.contains('infinite-ammo')) crosshairElem.classList.remove('infinite-ammo');
        }

        if (freezeEndTime > now) { activeHtml += `<div class="active-buff buff-freeze">🧯 ${Math.ceil((freezeEndTime - now)/1000)}s</div>`; }
        if (activePowerupsDisplay.innerHTML !== activeHtml) { activePowerupsDisplay.innerHTML = activeHtml; }

        let playerPos2D = new THREE.Vector3(camera.position.x, 0, camera.position.z);
        for (let k = powerups3D.length - 1;k >= 0;k--) {
            let pup = powerups3D[k];
            pup.mesh.rotation.y += 0.04 * timeScale;
            let distToPup = playerPos2D.distanceTo(new THREE.Vector3(pup.mesh.position.x, 0, pup.mesh.position.z));
            let isSameFloor = Math.abs(pup.mesh.position.y - playerCurrentGroundY) < 2.0;

            if (distToPup < pup.radius + 0.5 && isSameFloor) {
                playPowerupAudio(pup.type);
                let finalBonus = (pup.type === 'treasure') ? 20000 : POWERUP_SCORE_BONUS;
                score += finalBonus;
                scoreDisplay.innerText = t('hud_score', { score: score });
                const popup = document.createElement('div'); popup.className = 'score-popup'; popup.style.left = '50%'; popup.style.top = '40%';

                if (pup.type === 'hp') {
                    hp += HP_HEAL_AMOUNT; if (hp > MAX_OVERHEAL_HP) hp = MAX_OVERHEAL_HP;
                    healthValueDisplay.innerText = t('hud_hp', { hp: hp }); collectedHp++;
                    popup.innerText = t('popup_health', { amount: HP_HEAL_AMOUNT, pts: finalBonus }); popup.style.color = "#ff3333";
                    let alphaValue = Math.max(0, (1 - (hp / 100)) * RED_FILTER_MAX_OPACITY); damageVignette.style.backgroundColor = `rgba(255, 0, 0, ${alphaValue})`;
                    if (hp > 90) clearTimeout(heartbeatTimeout);
                } else if (pup.type === 'time') {
                    timeLeft += TIME_BONUS_AMOUNT; timerDisplay.innerText = t('hud_time', { time: timeLeft });
                    collectedTime++; popup.innerText = t('popup_time', { amount: TIME_BONUS_AMOUNT, pts: finalBonus }); popup.style.color = "#00ffaa";
                } else if (pup.type === 'speed') {
                    coffeeEndTime = Math.max(coffeeEndTime, performance.now()) + (COFFEE_TIMER * 1000); 
                    currentSpeedMultiplier = COFFEE_SPEED_MULTI; collectedCoffee++;
                    camera.fov = 90; camera.updateProjectionMatrix(); popup.innerText = t('popup_coffee', { pts: finalBonus }); popup.style.color = "#ffffff";
                } else if (pup.type === 'infinite') {
                    infiniteAmmoEndTime = Math.max(infiniteAmmoEndTime, performance.now()) + (INFINITE_AMMO_TIMER * 1000); 
                    currentAmmo = MAX_AMMO; updateAmmoUI(); collectedLightning++;
                    popup.innerText = t('popup_infinite', { pts: finalBonus }); popup.style.color = "#ffcc00";
                } else if (pup.type === 'freeze') {
                    freezeEndTime = Math.max(freezeEndTime, performance.now()) + (FREEZE_TIME * 1000); 
                    collectedFreeze++; popup.innerText = t('popup_freeze', { pts: finalBonus }); popup.style.color = "#00ccff";
                } else if (pup.type === 'treasure') {
                    collectedTreasure++; popup.innerText = t('popup_treasure', { pts: finalBonus }); popup.style.color = "#00ffff"; 
                    levelStats.collectedTreasures++;
                }
                container.appendChild(popup); setTimeout(() => popup.remove(), SCORE_POPUP_TIME);
                
                dispose3dObject(pup.mesh);
                scene.remove(pup.mesh); 
                powerups3D.splice(k, 1);
            }
		}

        if (currentGameMode === 'LEVEL') {
            levelDoors.forEach(door => {
                if (door.state === 'opening') {
                    door.slideAmount += 0.08 * timeScale; 
                    if (door.slideAmount >= door.maxSlide) { door.slideAmount = door.maxSlide; door.state = 'open'; }
                    if (door.isRotated) door.mesh.position.z = door.slideAmount; else door.mesh.position.x = door.slideAmount;
                }
            });
        }

        let solidObstacles = [...levelWallHitboxes];
        if (currentGameMode === 'LEVEL') {
            levelDoors.forEach(d => { if (d.state !== 'open') solidObstacles.push(d); });
        }
		
        for (let i = pigs3D.length - 1;i >= 0;i--) {
            let pig = pigs3D[i];
            let pigGroundY = currentGameMode === 'LEVEL' ? Math.round(pig.mesh.position.y / LAYER_HEIGHT) * LAYER_HEIGHT : 0;
            let playerPos2D = new THREE.Vector3(camera.position.x, 0, camera.position.z);
            let distToPlayer = playerPos2D.distanceTo(new THREE.Vector3(pig.mesh.position.x, 0, pig.mesh.position.z));

            // Aktuelle Sichtlinie zum Spieler prüfen
            let canSeePlayer = hasLineOfSightToPlayer(pig, pigGroundY, solidObstacles);

            if (currentGameMode === 'LEVEL' && !pig.hasSeenPlayer) {
                if (canSeePlayer) {
                    pig.hasSeenPlayer = true;
                    pig.lastKnownPos = new THREE.Vector3(camera.position.x, pigGroundY, camera.position.z);
                    playPigScreamAudio(pig.type === 4 ? 0 : undefined);
                } else {
                    continue;
                }
            }

            if (canSeePlayer) {
                if (!pig.lastKnownPos) pig.lastKnownPos = new THREE.Vector3();
                pig.lastKnownPos.set(camera.position.x, pigGroundY, camera.position.z);
            }
            
			if (distToPlayer < 1.4 && canSeePlayer && !pig.isFleeing && freezeEndTime <= now) {
                pig.isFleeing = true; hp -= 10; if (hp < 0) hp = 0; healthValueDisplay.innerText = t('hud_hp', { hp: hp });
                let alphaValue = (1 - (hp / 100)) * RED_FILTER_MAX_OPACITY; damageVignette.style.backgroundColor = `rgba(255, 0, 0, ${alphaValue})`;
                playDamageAudio(); if (hp <= 90 && hp > 0) heartbeatLoop();
                if (hp <= 0) { endGame(true); return; }                
                let fleeDir = new THREE.Vector3().subVectors(pig.mesh.position, camera.position).normalize();
                pig.fleeTarget.set(pig.mesh.position.x + fleeDir.x * 10, pig.mesh.position.y, pig.mesh.position.z + fleeDir.z * 10);
            }

            if (freezeEndTime > now) {
                pig.mesh.traverse(child => {
                    if (child.isMesh && child.material) {
                        if (!child.userData.hasClonedMat) {
                            if (!Array.isArray(child.material)) {
                                child.material = child.material.clone();
                                child.userData.hasClonedMat = true;
                                child.userData.origColor = child.material.color.getHex();
                            }
                        }
                        if (child.userData.hasClonedMat) {
                            child.material.color.setHex(0x3399ff);
                        }
                    }
                });
                continue;
            } 
			else {
                pig.mesh.traverse(child => {
                    if (child.isMesh && child.material && child.userData.hasClonedMat) {
                        child.material.color.setHex(child.userData.origColor);
                    }
                });
            }

            // Zielpunkt bestimmen: direkte Sicht -> Spieler, verdeckt -> Grid-Wegfindung um Wände herum
            let targetPos = pig.isFleeing ? pig.fleeTarget : camera.position;
            let usingWaypoint = false;

            if (!pig.isFleeing && currentGameMode === 'LEVEL') {
                if (canSeePlayer) {
                    pig.pathCache = null;
                    targetPos = camera.position;
                } else {
                    const sameFloor = Math.abs(pigGroundY - playerCurrentGroundY) <= 1.0;
                    const navTargetX = sameFloor ? camera.position.x : (pig.lastKnownPos ? pig.lastKnownPos.x : pig.mesh.position.x);
                    const navTargetZ = sameFloor ? camera.position.z : (pig.lastKnownPos ? pig.lastKnownPos.z : pig.mesh.position.z);

                    const wp = findNextGridWaypoint(pig, pigGroundY, navTargetX, navTargetZ, now);
                    if (wp) {
                        targetPos = new THREE.Vector3(wp.x, pigGroundY, wp.z);
                        usingWaypoint = true;
                    } else if (pig.lastKnownPos) {
                        // Weg durch geschlossene Tür/Wand blockiert -> bis zur letzten bekannten Position laufen und dort warten
                        const fallbackWp = findNextGridWaypoint(pig, pigGroundY, pig.lastKnownPos.x, pig.lastKnownPos.z, now);
                        if (fallbackWp) {
                            targetPos = new THREE.Vector3(fallbackWp.x, pigGroundY, fallbackWp.z);
                            usingWaypoint = true;
                        } else {
                            targetPos = pig.lastKnownPos;
                        }
                    }
                }
            }

            let dirToTarget = new THREE.Vector3().subVectors(targetPos, pig.mesh.position);
            dirToTarget.y = 0;
            let distToTarget = dirToTarget.length();
            if (distToTarget > 0.001) {
                dirToTarget.normalize();
            } else {
                dirToTarget.set(0, 0, 0);
            }

            if (pig.isFleeing && distToTarget < 3.0) { pig.isFleeing = false; playPigScreamAudio(pig.type === 4 ? 0 : undefined); }

            let avoidance = new THREE.Vector3(0, 0, 0);
            if (currentGameMode === 'FREE') {
                obstacles.forEach(obs => {
                    let distToObs = new THREE.Vector3(pig.mesh.position.x, 0, pig.mesh.position.z).distanceTo(new THREE.Vector3(obs.x, 0, obs.z));
                    if(distToObs < obs.radius + 1.2) {
                        let pushDir = new THREE.Vector3(pig.mesh.position.x - obs.x, 0, pig.mesh.position.z - obs.z).normalize();
                        avoidance.addScaledVector(new THREE.Vector3(-pushDir.z, 0, pushDir.x), pig.speed * 1.5 * timeScale);
                    }
                });
                pigPens.forEach(pen => {
                    let distToPen = new THREE.Vector3(pig.mesh.position.x, 0, pig.mesh.position.z).distanceTo(new THREE.Vector3(pen.x, 0, pen.z));
                    if (distToPen < pen.radius + 0.5) { let dx = pig.mesh.position.x - pen.x; let dz = pig.mesh.position.z - pen.z; if (!(dz > 1.5 && Math.abs(dx) < 1.0)) { let pushPen = new THREE.Vector3(dx, 0, dz).normalize(); avoidance.addScaledVector(pushPen, pig.speed * 2.0 * timeScale); } }
                });
            } else if (currentGameMode === 'LEVEL') {
                // WICHTIG: wall.y und door.y mit pigGroundY vergleichen (nicht mit pig.mesh.position.y, da dieses um ~1.0 nach oben versetzt ist)
                levelWallHitboxes.forEach(wall => {
                    if (Math.abs(wall.y - pigGroundY) < 1.0) {
                        let distToWall = Math.hypot(pig.mesh.position.x - wall.x, pig.mesh.position.z - wall.z);
                        if (distToWall < wall.radius + 1.05 && distToWall > 0.001) {
                            let pushDir = new THREE.Vector3(pig.mesh.position.x - wall.x, 0, pig.mesh.position.z - wall.z).normalize();
                            avoidance.addScaledVector(pushDir, pig.speed * 0.85 * timeScale);
                        }
                    }
                });
                levelDoors.forEach(door => {
                    if (door.state !== 'open' && Math.abs(door.y - pigGroundY) < 1.0) {
                        let distToDoor = Math.hypot(pig.mesh.position.x - door.x, pig.mesh.position.z - door.z);
                        if (distToDoor < door.radius + 1.05 && distToDoor > 0.001) {
                            let pushDir = new THREE.Vector3(pig.mesh.position.x - door.x, 0, pig.mesh.position.z - door.z).normalize();
                            avoidance.addScaledVector(pushDir, pig.speed * 0.85 * timeScale);
                        }
                    }
                });
            }

            // ZIELEN & SCHIESSEN FÜR KLASSE 5 ---
            pig.isAiming = false;
            if (pig.isShooter == true && !pig.isFleeing && freezeEndTime <= now) {
                if (!pig.attackState) { 
                    pig.attackState = 'idle'; 
                    pig.aimTimer = 0; 
                    pig.reloadTimer = 0; // Cooldown-Tracker
                }
                
                // Nur zielen, wenn der Spieler tatsächlich sichtbar ist (keine Wand/Tür dazwischen)
                if (pig.attackState === 'idle' && canSeePlayer && distToPlayer <= PIG_RANGED_ATTACK_DIST && (pig.reloadTimer === undefined || now > pig.reloadTimer)) {
                    pig.attackState = 'aiming';
                    pig.aimTimer = now + PIG_RANGED_AIM_TIME; // 2 Sekunden Timer startet
                } 
                
                if (pig.attackState === 'aiming' || pig.attackState === 'recoil') {
                    // Geht der Spieler während des Zielens in Deckung, Zielen sofort abbrechen!
                    if (pig.attackState === 'aiming' && !canSeePlayer) {
                        pig.attackState = 'idle';
                        pig.isAiming = false;
                        pig.gunArm.rotation.x = THREE.MathUtils.lerp(pig.gunArm.rotation.x, -Math.PI / 12, 0.1);
                    } else {
                        pig.isAiming = true;
                        // Bewegung auf Null setzen, das Schwein bleibt zum Schießen stehen!
                        dirToTarget.set(0, 0, 0); 
                        avoidance.set(0, 0, 0);   
                        
                        if (pig.attackState === 'aiming') {
                            // Rechten Arm langsam anheben (Zielen)
                            pig.gunArm.rotation.x = THREE.MathUtils.lerp(pig.gunArm.rotation.x, -Math.PI / 2.1, 0.08);
                            
                            // Peng! Timer ist abgelaufen und Spieler ist immer noch sichtbar.
                            if (now > pig.aimTimer) {
                                pig.attackState = 'recoil';
                                pig.aimTimer = now + 600; // 600ms Rückstoß-/Abklingzeit
                                
                                // Nachlade-Cooldown starten
                                pig.reloadTimer = now + PIG_RANGED_RELOAD_TIME; 
                                
                                pig.gunArm.rotation.x -= 0.6; // Heftiger optischer Rückstoß des Arms
                                
                                // Trefferwahrscheinlichkeit linear berechnen
                                let hitProb = 1.0 - (distToPlayer / PIG_RANGED_ATTACK_DIST) * (1.0 - PIG_RANGED_HIT_PROB_MIN);
                                hitProb = Math.max(PIG_RANGED_HIT_PROB_MIN, Math.min(1.0, hitProb)); 
                                
                                playShotgunAudio(); 
                                
                                // Wurde der Spieler getroffen?
                                if (Math.random() <= hitProb) {
                                    hp -= PIG_RANGED_DAMAGE; 
                                    if (hp < 0) hp = 0; 
                                    healthValueDisplay.innerText = t('hud_hp', { hp: hp });
                                    
                                    let alphaValue = (1 - (hp / 100)) * RED_FILTER_MAX_OPACITY; 
                                    damageVignette.style.backgroundColor = `rgba(255, 0, 0, ${alphaValue})`;
                                    playDamageAudio(); 
                                    
                                    if (hp <= 90 && hp > 0) heartbeatLoop();
                                    if (hp <= 0) { endGame(true); return; } // Game Over
                                }
                            }
                        } else if (pig.attackState === 'recoil') {
                            // Arm nach dem Schuss langsam wieder senken
                            pig.gunArm.rotation.x = THREE.MathUtils.lerp(pig.gunArm.rotation.x, -Math.PI / 12, 0.1);
                            if (now > pig.aimTimer) {
                                pig.attackState = 'idle'; // Geht in den Idle-Zustand (Nachladen läuft im Hintergrund)
                            }
                        }
                    }
                } else {
                    // Im 'idle'-Zustand (auch während des Nachladens beim Laufen)
                    pig.gunArm.rotation.x = THREE.MathUtils.lerp(pig.gunArm.rotation.x, -Math.PI / 12, 0.1);
                }
            }

            let stepSpeed = pig.speed * timeScale;
            if (!canSeePlayer && !usingWaypoint && distToTarget < 0.35) {
                stepSpeed = 0; // An letzter bekannter Position stehen bleiben, wenn keine weitere Route existiert
            }

            let finalMove = dirToTarget.clone().multiplyScalar(stepSpeed).add(avoidance);
            let nextX = pig.mesh.position.x + finalMove.x;
            let nextZ = pig.mesh.position.z + finalMove.z;
            let pigRadius = 0.8;
            let blockedX = false;
            let blockedZ = false;

            if (currentGameMode === 'LEVEL') {
                // WICHTIG: wall.y und door.y gegen pigGroundY prüfen!
                levelWallHitboxes.forEach(wall => {
                    if (Math.abs(wall.y - pigGroundY) < 1.0) {
                        if (Math.abs(nextX - wall.x) < (wall.radius + pigRadius) && Math.abs(pig.mesh.position.z - wall.z) < (wall.radius + pigRadius)) blockedX = true;
                        if (Math.abs(pig.mesh.position.x - wall.x) < (wall.radius + pigRadius) && Math.abs(nextZ - wall.z) < (wall.radius + pigRadius)) blockedZ = true;
                    }
                });
                levelDoors.forEach(door => {
                    if (door.state !== 'open' && Math.abs(door.y - pigGroundY) < 1.0) {
                        if (Math.abs(nextX - door.x) < (door.radius + pigRadius) && Math.abs(pig.mesh.position.z - door.z) < (door.radius + pigRadius)) blockedX = true;
                        if (Math.abs(pig.mesh.position.x - door.x) < (door.radius + pigRadius) && Math.abs(nextZ - door.z) < (door.radius + pigRadius)) blockedZ = true;
                    }
                });
            }

            if (!blockedX) pig.mesh.position.x = nextX;
            if (!blockedZ) pig.mesh.position.z = nextZ;

            if (pig.isFleeing && (blockedX || blockedZ)) {
                let randAngle = Math.random() * Math.PI * 2;
                pig.fleeTarget.set(pig.mesh.position.x + Math.cos(randAngle) * 8, pig.mesh.position.y, pig.mesh.position.z + Math.sin(randAngle) * 8);
            }

            if (currentGameMode === 'FREE') {
                pig.mesh.position.x = Math.max(MAP_MIN_X + 2, Math.min(MAP_MAX_X - 2, pig.mesh.position.x));
                pig.mesh.position.z = Math.max(MAP_MIN_Z + 2, Math.min(MAP_MAX_Z - 2, pig.mesh.position.z));
            }

            let lookTarget = pig.isAiming ? camera.position : targetPos;
            if (Math.hypot(lookTarget.x - pig.mesh.position.x, lookTarget.z - pig.mesh.position.z) > 0.05) {
                pig.mesh.lookAt(new THREE.Vector3(lookTarget.x, pig.mesh.position.y, lookTarget.z));
                pig.mesh.rotateY(Math.PI);
            }

			const time = Date.now() * 0.01 * (pig.speed * 15); 
            pig.mesh.position.y = pigGroundY + (pig.type === 1 ? 1.1 : 1.0) + Math.sin(time) * 0.06;
            
			// Beine animieren (Wackeln)
            if (pig.legs) {
                if (pig.isAiming || stepSpeed === 0) {
                    // Beim Zielen/Schießen oder Warten ruhig stehen bleiben
                    pig.legs.forEach(l => l.rotation.x = 0);
                } else if (pig.legs.length === 4) { 
                    pig.legs[0].rotation.x = Math.sin(time) * 0.4; 
                    pig.legs[1].rotation.x = -Math.sin(time) * 0.4; 
                    pig.legs[2].rotation.x = -Math.sin(time) * 0.4; 
                    pig.legs[3].rotation.x = Math.sin(time) * 0.4; 
                } else if (pig.legs.length >= 2) { 
                    pig.legs[0].rotation.x = Math.sin(time) * 0.5; 
                    pig.legs[1].rotation.x = -Math.sin(time) * 0.5; 
                }
            }
        }

        if (currentGameMode === 'LEVEL') {
            let hash = activeEpisodeIndex + "_" + activeLevelIndex;
            if (currentMapLevelHash !== hash) {
                currentMapLevelHash = hash;
                discoveredMaps = []; 
            }

            const activeEpisode = episodes[activeEpisodeIndex];
            const activeLevel = activeEpisode && activeEpisode.levels ? activeEpisode.levels[activeLevelIndex] : null;
            const layerIdx = Math.round(playerCurrentGroundY / LAYER_HEIGHT);
            const layerData = activeLevel && activeLevel.layers ? activeLevel.layers[layerIdx] : null;
            
            if (layerData) {
                updateMapDiscovery(layerIdx, layerData);
                if (isMapOpen) {
                    document.getElementById('map-title-display').innerHTML = t('map_title', { floor: layerIdx });
                    drawMap(layerIdx, layerData);
                }
            }
        }
    }
    if (anaglyphEffect && typeof gameSettings !== 'undefined' && gameSettings.mode3D === 'anaglyph') {
        anaglyphEffect.render(scene, camera);
    } else {
        renderer.render(scene, camera);
    }
}

function handlePlayerMovement(timeScale) {
    if (isGameOver || gameOverScreen.style.display === 'flex' || loadingScreen.style.display !== 'none' || isSettingsOpenSafe()) return;
    if ((!isTouchDevice && document.pointerLockElement !== document.body) || isPaused || instructionsOverlay.style.display === 'flex' || hp <= 0 || timeLeft <= 0) return;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion); forward.y = 0; forward.normalize(); right.y = 0; right.normalize();
    
    let moveVector = new THREE.Vector3(0, 0, 0);
    let dynamicSpeed = playerBaseSpeed * currentSpeedMultiplier * timeScale;
    
    let moveF = (keysPressed.w ? 1 : 0) - (keysPressed.s ? 1 : 0) + joyMoveY;
    let moveR = (keysPressed.d ? 1 : 0) - (keysPressed.a ? 1 : 0) + joyMoveX;

    let moveLength = Math.sqrt(moveF * moveF + moveR * moveR);
    if (moveLength > 1) { moveF /= moveLength; moveR /= moveLength; }

    if (moveF !== 0) moveVector.addScaledVector(forward, dynamicSpeed * moveF);
    if (moveR !== 0) moveVector.addScaledVector(right, dynamicSpeed * moveR);
    let targetX = camera.position.x + moveVector.x; let targetZ = camera.position.z + moveVector.z; let targetGroundY = currentGameMode === 'LEVEL' ? playerCurrentGroundY : 0; let playerRadius = 0.6; let collisionBlocked = false;

    if (currentGameMode === 'FREE') {
        for(let i = 0; i < obstacles.length; i++) {
            let obs = obstacles[i]; let dx = targetX - obs.x; let dz = targetZ - obs.z;
            if (Math.sqrt(dx * dx + dz * dz) < obs.radius + playerRadius) { if ((isJumping || camera.position.y - playerHeightOffset > obs.height - 0.5) && obs.type === 'rock') { targetGroundY = obs.height; } else { collisionBlocked = true; } }
        }
        pigPens.forEach(pen => { let dx = targetX - pen.x; let dz = targetZ - pen.z; if (Math.sqrt(dx * dx + dz * dz) < pen.radius + playerRadius) { if (!(dz > 1.8 && Math.abs(dx) < 1.1)) collisionBlocked = true; } });
        if (targetX < MAP_MIN_X + 1.2 || targetX > MAP_MAX_X - 1.2 || targetZ < MAP_MIN_Z + 1.2 || targetZ > MAP_MAX_Z - 1.2) { collisionBlocked = true; }
    }
    
    const now = performance.now();

    if (currentGameMode === 'LEVEL') {
        const activeEpisode = episodes[activeEpisodeIndex];
        const activeLevel = activeEpisode && activeEpisode.levels ? activeEpisode.levels[activeLevelIndex] : null;
        if (!activeLevel || !activeLevel.layers) return;
        const layerIdx = Math.round(playerCurrentGroundY / LAYER_HEIGHT);
        const layer = activeLevel.layers[layerIdx];
        
        if (layer) {
            const col = Math.round((targetX + (levelMaxCols * TILE_SIZE) / 2) / TILE_SIZE);
            const row = Math.round((targetZ + (levelMaxRows * TILE_SIZE) / 2) / TILE_SIZE);
            if (row < 0 || row >= layer.length || col < 0 || col >= layer[row].length || layer[row][col] === undefined) {
                collisionBlocked = true;
            }
        }

        levelWallHitboxes.forEach(wall => {
            if (Math.abs(wall.y - playerCurrentGroundY) < 1.0) {
                let dx = targetX - wall.x; let dz = targetZ - wall.z;
                if (Math.abs(dx) < (wall.radius + playerRadius) && Math.abs(dz) < (wall.radius + playerRadius)) {
                    collisionBlocked = true;
                }
            }
        });
		
        levelDoors.forEach(door => {
            if (door.state !== 'open' && Math.abs(door.y - playerCurrentGroundY) < 1.0) {
                let dx = targetX - door.x; let dz = targetZ - door.z;
                if (Math.abs(dx) < (door.radius + playerRadius) && Math.abs(dz) < (door.radius + playerRadius)) {
                    collisionBlocked = true;
                }
            }
        });
	
        if (typeof window.tpCooldowns === 'undefined') window.tpCooldowns = {};
        let nowTime = Date.now();
        let teleportedThisFrame = false; 

        levelTeleporters.forEach(tp => {
            if (teleportedThisFrame) return; 
            if (Math.abs(tp.y - playerCurrentGroundY) < 1.0) {
                let distToTp = new THREE.Vector3(camera.position.x, 0, camera.position.z).distanceTo(new THREE.Vector3(tp.x, 0, tp.z));
                let stairKey = Math.round(tp.x) + "_" + Math.round(tp.z);
                let lastUsedTime = window.tpCooldowns[stairKey] || 0; 
                if (distToTp < 1.5 && (nowTime - lastUsedTime > 1500)) {
                    playerCurrentGroundY = tp.targetY;
					targetGroundY = tp.targetY;
                    camera.position.y = tp.targetY + playerBaseY;
                    window.tpCooldowns[stairKey] = nowTime;
                    teleportedThisFrame = true;
                }
            }
        });

		levelExits.forEach(exit => {
	        if (Math.abs(exit.y - playerCurrentGroundY) < 1.0) {
	            let distToExit = new THREE.Vector3(camera.position.x, 0, camera.position.z).distanceTo(new THREE.Vector3(exit.x, 0, exit.z));
	            if (distToExit < 1.8) {
	                if (AllPigsShallBeCleared && pigs3D.length > 0) {
	                    const warning = document.getElementById('exit-warning');
	                    if (warning) {
	                        warning.style.display = 'block';
	                        setTimeout(() => { warning.style.display = 'none'; }, 1500);
	                    }
	                }
                    else {
	                    levelExits = [];
	                    showLevelEndScreen(); 
	                } 
	            }
	        }
	    });
    }

    if (!collisionBlocked) { camera.position.x = targetX; camera.position.z = targetZ; playerCurrentGroundY = targetGroundY; }

    if (isJumping) { 
        camera.position.y += jumpVelocity * timeScale; 
        jumpVelocity -= gravity * timeScale; 
        
        if (currentGameMode === 'LEVEL') {
            let ceilingLimit = playerCurrentGroundY + LAYER_HEIGHT - 0.5;
            if (camera.position.y > ceilingLimit) {
                camera.position.y = ceilingLimit;
                if (jumpVelocity > 0) jumpVelocity = -0.05; 
            }
        }

        let checkGround = playerCurrentGroundY + playerHeightOffset; 
        if (camera.position.y <= checkGround) { 
            camera.position.y = checkGround; isJumping = false; jumpVelocity = 0; 
        } 
    } else { 
        let targetEyeHeight = playerCurrentGroundY + playerHeightOffset; 
        if(camera.position.y > targetEyeHeight) { 
            camera.position.y -= 0.2 * timeScale; 
            if(camera.position.y < targetEyeHeight) camera.position.y = targetEyeHeight; 
        } else { 
            camera.position.y = targetEyeHeight; 
        } 
    }
    if (currentGameMode === 'FREE') {
        camera.position.x = Math.max(MAP_MIN_X + 1.2, Math.min(MAP_MAX_X - 1.2, camera.position.x));
        camera.position.z = Math.max(MAP_MIN_Z + 1.2, Math.min(MAP_MAX_Z - 1.2, camera.position.z));
    }
}

function toggleHelp() {
    if (isSettingsOpenSafe()) return;
    initAudio();
    if (instructionsOverlay.style.display === 'flex') {
        instructionsOverlay.style.display = 'none';
        if (helpSourceScreen === 'loading') { loadingScreen.style.display = 'flex'; } 
        else if (helpSourceScreen === 'gameover') { gameOverScreen.style.display = 'flex'; } 
        else {
            isPaused = false; 
			if (!isTouchDevice) document.body.requestPointerLock();
			else document.getElementById('mobile-ui').style.display = 'block';
            gameInterval = setInterval(updateTimer, 1000); 
            if (currentGameMode === 'FREE') spawnInterval = setInterval(spawnSchwein, 1000);
            powerupInterval = setInterval(spawnPowerUpPair, POWERUP_SPAWN_INTERVAL);
            const now = performance.now();
            if(coffeeEndTime > 0) coffeeEndTime = now + coffeeEndTime;
            if(infiniteAmmoEndTime > 0) infiniteAmmoEndTime = now + infiniteAmmoEndTime;
            if(freezeEndTime > 0) freezeEndTime = now + freezeEndTime;
            if (hp <= 90) heartbeatLoop(); 
            if (isReloading) { isReloading = false; reload(); }
        }
        helpSourceScreen = null;
    } 
    else {
        if (loadingScreen.style.display === 'flex') { helpSourceScreen = 'loading'; loadingScreen.style.display = 'none'; } 
        else if (gameOverScreen.style.display === 'flex') { helpSourceScreen = 'gameover'; gameOverScreen.style.display = 'none'; } 
        else {
            if (timeLeft <= 0 || hp <= 0) return; 
            helpSourceScreen = 'game'; isPaused = true; 
			document.exitPointerLock();
			if (isTouchDevice) document.getElementById('mobile-ui').style.display = 'block';
            clearInterval(gameInterval); clearInterval(spawnInterval); clearInterval(powerupInterval); clearTimeout(heartbeatTimeout);
            const now = performance.now();
            if(coffeeEndTime > now) coffeeEndTime = coffeeEndTime - now; else coffeeEndTime = 0;
            if(infiniteAmmoEndTime > now) infiniteAmmoEndTime = infiniteAmmoEndTime - now; else infiniteAmmoEndTime = 0;
            if(freezeEndTime > now) freezeEndTime = freezeEndTime - now; else freezeEndTime = 0;
            if (isReloading) clearInterval(reloadInterval);
        }
        instructionsOverlay.style.display = 'flex';
    }
}

function startPlayerJump() { if (isJumping || isPaused || isSettingsOpenSafe() || timeLeft <= 0 || hp <= 0 || loadingScreen.style.display !== 'none' || instructionsOverlay.style.display === 'flex') return; isJumping = true; jumpVelocity = 0.42; }

window.addEventListener('mousedown', (e) => {
    if (isPaused || isSettingsOpenSafe() || timeLeft <= 0 || hp <= 0 || loadingScreen.style.display !== 'none' || instructionsOverlay.style.display === 'flex') return;
    initAudio(); 
    if (e.button === 0 && document.pointerLockElement === document.body) {
        if (isReloading) return; 
        if (infiniteAmmoEndTime > performance.now()) { 
            perform3DShoot(); 
        } else if (currentAmmo > 0) { 
            currentAmmo--; 
            updateAmmoUI(); 
            perform3DShoot(); 
        } else {
            playEmptyClickAudio();
        }
    } else if (e.button === 2 && infiniteAmmoEndTime <= performance.now()) { 
        reload(); 
    }
});

function perform3DShoot() {
	playShotgunAudio();
    weaponRecoil = 1.0;
    if (muzzleFlash) muzzleFlash.intensity = 2.5;
    if (muzzleFlashMesh) {
        muzzleFlashMesh.rotation.z = Math.random() * Math.PI; 
        const scale = 0.4 + Math.random() * 0.25; 
        muzzleFlashMesh.scale.set(scale, scale, scale);
        muzzleFlashMesh.children.forEach(c => c.material.opacity = 1.0);
    }
	
	const raycaster = new THREE.Raycaster(); 
	raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    pigs3D.forEach(p => p.mesh.updateMatrixWorld(true));
    let allPigMeshes = []; pigs3D.forEach(p => { p.mesh.traverse(child => { if(child.isMesh) { child.userDataPig = p; allPigMeshes.push(child); } }); });
    const intersects = raycaster.intersectObjects(allPigMeshes, false);
    
    if (intersects.length > 0) {
        let hitPart = intersects[0].object; let pigData = hitPart.userDataPig;
        if (pigData) { 
            let isHeadshot = false;
            let localHit = intersects[0].point.clone();
            pigData.mesh.worldToLocal(localHit);

            const headshotY = pigData.headshotY !== undefined ? pigData.headshotY : (pigData.headHeight !== undefined ? pigData.headHeight : pigData.headY);
            if (headshotY !== undefined) {
                const headshotZ = pigData.headshotZ !== undefined ? pigData.headshotZ : (pigData.type === 1 ? -0.5 : undefined);
                if (localHit.y > headshotY && (headshotZ === undefined || localHit.z < headshotZ)) {
                    isHeadshot = true;
                }
            } else {
                if (pigData.type === 1 && localHit.y > 0.1 && localHit.z < -0.5) isHeadshot = true;
                if (pigData.type === 2 && localHit.y > 1.2) isHeadshot = true;
                if (pigData.type === 3 && localHit.y > 1.1) isHeadshot = true;
                if (pigData.type === 4 && localHit.y > 1.15) isHeadshot = true;
                if (pigData.type === 5 && localHit.y > 1.2) isHeadshot = true;
                if (pigData.type === 6 && localHit.y > 1.6) isHeadshot = true;
            }
            
            hit3DPig(pigData, isHeadshot); return; 
        }
    }    
}

function hit3DPig(pig, isHeadshot) {
    let shotDistance = camera.position.distanceTo(pig.mesh.position);
    let basePoints = Math.round(shotDistance * pig.speed * 4500); if (basePoints < 100) basePoints = 100; 
    let finalPoints = isHeadshot ? basePoints : Math.round(basePoints / 5);
    
    playAudio('hit'); 
    playPigSqueakAudio(); 

    score += finalPoints; 
    scoreDisplay.innerText = t('hud_score', { score: score });
    
    const popup = document.createElement('div'); 
    popup.className = 'score-popup'; 
    popup.innerText = isHeadshot ? t('popup_headshot', { pts: finalPoints }) : t('popup_bodyshot', { pts: finalPoints }); 
    if(isHeadshot) popup.style.color = "#ffcc00"; 
    popup.style.left = '50%'; popup.style.top = '45%'; 
    container.appendChild(popup); 
    setTimeout(() => popup.remove(), SCORE_POPUP_TIME);
    
    let distanceScale = Math.max(0.08, 1.5 / (0.5 + shotDistance * 0.08));

    for (let i = 0; i < 7; i++) {
        const blood = document.createElement('div');
        blood.className = 'blood-splatter';
        blood.style.left = '50%';
        blood.style.top = '50%';
        let bWidth = 12 * distanceScale;
        let bHeight = 16 * distanceScale;
        blood.style.width = `${bWidth}px`;
        blood.style.height = `${bHeight}px`;
        const randX = ((Math.random() - 0.5) * 160 * distanceScale) + 'px';
        const randY = ((Math.random() - 0.5) * 160 * distanceScale) + 'px';
        blood.style.setProperty('--rand-x', randX);
        blood.style.setProperty('--rand-y', randY);
        container.appendChild(blood);
        setTimeout(() => blood.remove(), 500);
    }

    dispose3dObject(pig.mesh);
    scene.remove(pig.mesh); 
    pigs3D = pigs3D.filter(p => p !== pig);
    levelStats.killedPigs++;
}

function reload() {
    if (isReloading || isSettingsOpenSafe() || currentAmmo === MAX_AMMO || timeLeft <= 0 || hp <= 0 || loadingScreen.style.display !== 'none' || instructionsOverlay.style.display === 'flex') return;
    isReloading = true;
    reloadInterval = setInterval(() => {
        if (isPaused) return;
        if (currentAmmo < MAX_AMMO) { currentAmmo++; updateAmmoUI(); playAudio('reload_click'); }
        if (currentAmmo >= MAX_AMMO) { clearInterval(reloadInterval); isReloading = false; }
    }, RELOAD_TIME);
}

function updateAmmoUI() {
    ammoDisplay.innerHTML = '';
    for (let i = 0; i < MAX_AMMO; i++) {
        const img = document.createElement('img'); img.src = 'img/bullet.png'; img.className = 'bullet-sprite';
        if (i >= currentAmmo) img.classList.add('bullet-spent'); ammoDisplay.appendChild(img);
    }
}

function onMouseMove(e) { if (document.pointerLockElement !== document.body || isPaused || isSettingsOpenSafe() || loadingScreen.style.display !== 'none' || instructionsOverlay.style.display === 'flex' || hp <= 0) return; camera.rotation.y -= e.movementX * 0.0022; camera.rotation.x -= e.movementY * 0.0022; camera.rotation.x = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, camera.rotation.x)); }
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (anaglyphEffect) {
        anaglyphEffect.setSize(window.innerWidth, window.innerHeight);
    }
}

function initLoadingScreen(preserveSelection = false) { 
    updateAmmoUI(); 
    
    const startSelect = document.getElementById('episode-select');
    const gameOverSelect = document.getElementById('gameover-episode-select');
    
    function updateHighscoreTitle(val) {
        let modeName = (val === 'FREE') ? t('mode_free') : (t(episodes[parseInt(val)].name));
        let titleText = t('highscore_title', { mode: modeName });
        
        let startTitle = document.getElementById('highscore-title-start');
        let goTitle = document.getElementById('highscore-title-gameover');
        
        if (startTitle) startTitle.innerText = titleText;
        if (goTitle) goTitle.innerText = titleText;
    }

    function setupEpisodeDropdown(selectElement) {
        if (!selectElement) return;
        selectElement.innerHTML = '';
        
        let freeOption = document.createElement('option');
        freeOption.value = 'FREE';
        freeOption.innerText = t('mode_free');
        selectElement.appendChild(freeOption);
        
        episodes.forEach((ep, index) => {
            let option = document.createElement('option');
            option.value = index;
            option.innerText = t(ep.name);
            selectElement.appendChild(option);
        });
        
        selectElement.onchange = (e) => {
            const val = e.target.value;
            if (val === 'FREE') {
                currentGameMode = 'FREE';
            } else {
                currentGameMode = 'LEVEL';
                activeEpisodeIndex = parseInt(val);
                activeLevelIndex = 0;
            }
            if (startSelect && startSelect !== selectElement) startSelect.value = val;
            if (gameOverSelect && gameOverSelect !== selectElement) gameOverSelect.value = val;
            updateHighscoreTitle(val); 
            displayHighscores(); 
        };
    }

    setupEpisodeDropdown(startSelect);
    setupEpisodeDropdown(gameOverSelect);
    
    const targetVal = preserveSelection
        ? (currentGameMode === 'FREE' ? 'FREE' : String(activeEpisodeIndex))
        : 'FREE';
    if (!preserveSelection) {
        currentGameMode = 'FREE';
    }
    if (startSelect) startSelect.value = targetVal;
    if (gameOverSelect) gameOverSelect.value = targetVal;
    updateHighscoreTitle(targetVal);
    
    displayHighscores(); 
    updateLoadButtonsState();
}

// --- SAVE & LOAD SYSTEM ---
const SAVEGAME_KEY = 'furious_reqman_savegame';

function hasSaveGame() {
    try {
        return !!localStorage.getItem(SAVEGAME_KEY);
    } catch(e) {
        return false;
    }
}

function getSaveGameData() {
    try {
        const raw = localStorage.getItem(SAVEGAME_KEY);
        if (!raw) return null;
        try {
            return JSON.parse(decodeURIComponent(atob(raw)));
        } catch(e) {
            return JSON.parse(raw);
        }
    } catch(e) {
        return null;
    }
}

function setSaveGameData(data) {
    try {
        const json = JSON.stringify(data);
        localStorage.setItem(SAVEGAME_KEY, btoa(encodeURIComponent(json)));
        return true;
    } catch(e) {
        console.error("Failed to save game", e);
        return false;
    }
}

function updateLoadButtonsState() {
    const canLoad = hasSaveGame();
    const loadButtons = document.querySelectorAll('.btn-load-game');
    loadButtons.forEach(btn => {
        btn.disabled = !canLoad;
        if (!canLoad) {
            btn.classList.add('disabled-btn');
        } else {
            btn.classList.remove('disabled-btn');
        }
    });
}

function showPauseMenu() {
    const pauseMenu = document.getElementById('pause-menu');
    if (!pauseMenu) return;

    if (pauseMenu.style.display === 'flex') {
        resumeGameFromPauseMenu();
        return;
    }

    if (isGameOver || isSettingsOpenSafe() || (loadingScreen && loadingScreen.style.display !== 'none') || (gameOverScreen && gameOverScreen.style.display === 'flex') || (instructionsOverlay && instructionsOverlay.style.display === 'flex')) return;
    const editorOverlay = document.getElementById('editor-overlay');
    if (editorOverlay && editorOverlay.style.display === 'flex') return;
    if (typeof isAtLevelEnd !== 'undefined' && isAtLevelEnd) return;

    isPaused = true;
    closeMap();
    document.exitPointerLock();

    const now = performance.now();
    if (coffeeEndTime > now) coffeeEndTime = coffeeEndTime - now; else coffeeEndTime = 0;
    if (infiniteAmmoEndTime > now) infiniteAmmoEndTime = infiniteAmmoEndTime - now; else infiniteAmmoEndTime = 0;
    if (freezeEndTime > now) freezeEndTime = freezeEndTime - now; else freezeEndTime = 0;

    if (isReloading) clearInterval(reloadInterval);
    if (typeof gameInterval !== 'undefined') clearInterval(gameInterval);
    if (typeof spawnInterval !== 'undefined') clearInterval(spawnInterval);
    if (typeof powerupInterval !== 'undefined') clearInterval(powerupInterval);
    if (typeof heartbeatTimeout !== 'undefined') clearTimeout(heartbeatTimeout);

    keysPressed.w = false; keysPressed.a = false; keysPressed.s = false; keysPressed.d = false;

    pauseMenu.style.display = 'flex';
    const feedback = document.getElementById('pause-feedback');
    if (feedback) feedback.style.display = 'none';

    updateLoadButtonsState();
}

function resumeGameFromPauseMenu() {
    const pauseMenu = document.getElementById('pause-menu');
    if (pauseMenu) pauseMenu.style.display = 'none';

    isPaused = false;
    if (!isTouchDevice) {
        document.body.requestPointerLock();
    } else {
        const mobileUi = document.getElementById('mobile-ui');
        if (mobileUi) mobileUi.style.display = 'block';
    }

    gameInterval = setInterval(updateTimer, 1000);
    if (currentGameMode === 'FREE') spawnInterval = setInterval(spawnSchwein, 1000);
    powerupInterval = setInterval(spawnPowerUpPair, POWERUP_SPAWN_INTERVAL);

    const now = performance.now();
    if (coffeeEndTime > 0) coffeeEndTime = now + coffeeEndTime;
    if (infiniteAmmoEndTime > 0) infiniteAmmoEndTime = now + infiniteAmmoEndTime;
    if (freezeEndTime > 0) freezeEndTime = now + freezeEndTime;

    if (hp <= 90 && hp > 0) heartbeatLoop();
    if (isReloading) { isReloading = false; reload(); }
}

function saveCurrentGame() {
    if (isGameOver || (loadingScreen && loadingScreen.style.display !== 'none')) return;

    const remainingCoffee = isPaused ? coffeeEndTime : Math.max(0, coffeeEndTime - performance.now());
    const remainingInfiniteAmmo = isPaused ? infiniteAmmoEndTime : Math.max(0, infiniteAmmoEndTime - performance.now());
    const remainingFreeze = isPaused ? freezeEndTime : Math.max(0, freezeEndTime - performance.now());

    let customEpData = null;
    if (episodes[activeEpisodeIndex] && episodes[activeEpisodeIndex].name && episodes[activeEpisodeIndex].name.startsWith("[TEST]")) {
        customEpData = JSON.parse(JSON.stringify(episodes[activeEpisodeIndex]));
    }

    const saveData = {
        version: 1,
        timestamp: Date.now(),
        gameMode: currentGameMode,
        activeEpisodeIndex: activeEpisodeIndex,
        activeLevelIndex: activeLevelIndex,
        customEpisode: customEpData,
        discoveredMaps: discoveredMaps,
        currentMapLevelHash: currentMapLevelHash,
        player: {
            x: camera.position.x,
            y: camera.position.y,
            z: camera.position.z,
            rotX: camera.rotation.x,
            rotY: camera.rotation.y,
            rotZ: camera.rotation.z,
            playerCurrentGroundY: playerCurrentGroundY,
            hp: hp,
            score: score,
            currentAmmo: currentAmmo,
            timeLeft: timeLeft,
            isJumping: isJumping,
            jumpVelocity: jumpVelocity,
            collectedHp: collectedHp,
            collectedTime: collectedTime,
            collectedCoffee: collectedCoffee,
            collectedLightning: collectedLightning,
            collectedFreeze: collectedFreeze,
            collectedTreasure: collectedTreasure,
            coffeeRemaining: remainingCoffee,
            infiniteAmmoRemaining: remainingInfiniteAmmo,
            freezeRemaining: remainingFreeze,
            currentSpeedMultiplier: currentSpeedMultiplier
        },
        levelStats: {
            totalPigs: levelStats.totalPigs,
            killedPigs: levelStats.killedPigs,
            totalSecrets: levelStats.totalSecrets,
            foundSecrets: levelStats.foundSecrets,
            totalTreasures: levelStats.totalTreasures,
            collectedTreasures: levelStats.collectedTreasures
        },
        doors: levelDoors.map(d => ({
            x: d.x,
            y: d.y,
            z: d.z,
            state: d.state,
            slideAmount: d.slideAmount,
            isRotated: d.isRotated,
            isSecret: d.isSecret
        })),
        powerups: powerups3D.map(p => ({
            x: p.mesh.position.x,
            y: p.mesh.position.y,
            z: p.mesh.position.z,
            type: p.type
        })),
        pigs: pigs3D.map(p => ({
            type: p.type,
            isShooter: Boolean(p.isShooter || p.type === 5),
            x: p.mesh.position.x,
            y: p.mesh.position.y,
            z: p.mesh.position.z,
            rotY: p.mesh.rotation.y,
            speed: p.speed,
            hasSeenPlayer: Boolean(p.hasSeenPlayer),
            isFleeing: Boolean(p.isFleeing),
            fleeTarget: p.fleeTarget ? { x: p.fleeTarget.x, y: p.fleeTarget.y, z: p.fleeTarget.z } : null,
            lastKnownPos: p.lastKnownPos ? { x: p.lastKnownPos.x, y: p.lastKnownPos.y, z: p.lastKnownPos.z } : null,
            attackState: p.attackState || 'idle'
        }))
    };

    setSaveGameData(saveData);
    updateLoadButtonsState();

    const fb = document.getElementById('pause-feedback');
    if (fb) {
        fb.innerText = t('msg_game_saved');
        fb.style.color = '#5cb85c';
        fb.style.display = 'block';
        setTimeout(() => { if (fb) fb.style.display = 'none'; }, 2000);
    }
}

function loadSavedGame(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    const saveData = getSaveGameData();
    if (!saveData) return;

    initAudio();

    if (typeof heartbeatTimeout !== 'undefined') clearTimeout(heartbeatTimeout);
    if (typeof gameInterval !== 'undefined') clearInterval(gameInterval);
    if (typeof spawnInterval !== 'undefined') clearInterval(spawnInterval);
    if (typeof reloadInterval !== 'undefined') clearInterval(reloadInterval);
    if (typeof powerupInterval !== 'undefined') clearInterval(powerupInterval);

    currentGameMode = saveData.gameMode || 'LEVEL';

    if (saveData.customEpisode) {
        const existingIdx = episodes.findIndex(ep => ep.name === saveData.customEpisode.name);
        if (existingIdx !== -1) {
            episodes[existingIdx] = saveData.customEpisode;
            activeEpisodeIndex = existingIdx;
        } else {
            activeEpisodeIndex = episodes.length;
            episodes.push(saveData.customEpisode);
        }
    } else {
        activeEpisodeIndex = (saveData.activeEpisodeIndex !== undefined && episodes[saveData.activeEpisodeIndex]) ? saveData.activeEpisodeIndex : 0;
    }
    activeLevelIndex = saveData.activeLevelIndex !== undefined ? saveData.activeLevelIndex : 0;

    applyGameConfiguration();

    if (currentGameMode === 'FREE') {
        buildFreeModeEnvironment();
        pigs3D.forEach(p => { dispose3dObject(p.mesh); scene.remove(p.mesh); });
        pigs3D = [];
        powerups3D.forEach(pup => { dispose3dObject(pup.mesh); scene.remove(pup.mesh); });
        powerups3D = [];
    } else {
        const ep = episodes[activeEpisodeIndex];
        if (ep && ep.levels && ep.levels[activeLevelIndex]) {
            buildLevelFromData(ep.levels[activeLevelIndex]);
            pigs3D.forEach(p => { dispose3dObject(p.mesh); scene.remove(p.mesh); });
            pigs3D = [];
            powerups3D.forEach(pup => { dispose3dObject(pup.mesh); scene.remove(pup.mesh); });
            powerups3D = [];
        }
    }

    if (Array.isArray(saveData.pigs)) {
        saveData.pigs.forEach(pSaved => {
            const pig = createPigByType(pSaved.type);
            if (pig) {
                pig.mesh.position.set(pSaved.x, pSaved.y, pSaved.z);
                pig.mesh.rotation.y = pSaved.rotY || 0;
                pig.speed = pSaved.speed;
                pig.hasSeenPlayer = pSaved.hasSeenPlayer;
                pig.isFleeing = pSaved.isFleeing;
                if (pSaved.fleeTarget) pig.fleeTarget = new THREE.Vector3(pSaved.fleeTarget.x, pSaved.fleeTarget.y, pSaved.fleeTarget.z);
                if (pSaved.lastKnownPos) pig.lastKnownPos = new THREE.Vector3(pSaved.lastKnownPos.x, pSaved.lastKnownPos.y, pSaved.lastKnownPos.z);
                if (pSaved.attackState) pig.attackState = pSaved.attackState;
                scene.add(pig.mesh);
                pigs3D.push(pig);
            }
        });
    }

    if (Array.isArray(saveData.powerups)) {
        saveData.powerups.forEach(pupSaved => {
            spawnSpecificPowerUp(pupSaved.x, pupSaved.y, pupSaved.z, pupSaved.type);
        });
    }

    if (Array.isArray(saveData.doors) && levelDoors.length > 0) {
        saveData.doors.forEach((savedDoor, index) => {
            let door = levelDoors[index];
            if (!door || Math.abs(door.x - savedDoor.x) > 0.5 || Math.abs(door.z - savedDoor.z) > 0.5) {
                door = levelDoors.find(d => Math.abs(d.x - savedDoor.x) < 0.5 && Math.abs(d.z - savedDoor.z) < 0.5);
            }
            if (door) {
                door.state = savedDoor.state;
                door.slideAmount = savedDoor.slideAmount || 0;
                if (door.isRotated) {
                    door.mesh.position.z = door.slideAmount;
                } else {
                    door.mesh.position.x = door.slideAmount;
                }
            }
        });
    }

    if (saveData.levelStats) {
        levelStats.totalPigs = saveData.levelStats.totalPigs;
        levelStats.killedPigs = saveData.levelStats.killedPigs;
        levelStats.totalSecrets = saveData.levelStats.totalSecrets;
        levelStats.foundSecrets = saveData.levelStats.foundSecrets;
        levelStats.totalTreasures = saveData.levelStats.totalTreasures;
        levelStats.collectedTreasures = saveData.levelStats.collectedTreasures;
    }

    discoveredMaps = saveData.discoveredMaps || [];
    currentMapLevelHash = saveData.currentMapLevelHash || "";

    const pl = saveData.player;
    camera.position.set(pl.x, pl.y, pl.z);
    camera.rotation.set(pl.rotX || 0, pl.rotY || 0, pl.rotZ || 0, "YXZ");
    playerCurrentGroundY = pl.playerCurrentGroundY || 0;
    hp = pl.hp;
    score = pl.score;
    currentAmmo = pl.currentAmmo;
    timeLeft = pl.timeLeft;
    isJumping = pl.isJumping || false;
    jumpVelocity = pl.jumpVelocity || 0;
    collectedHp = pl.collectedHp || 0;
    collectedTime = pl.collectedTime || 0;
    collectedCoffee = pl.collectedCoffee || 0;
    collectedLightning = pl.collectedLightning || 0;
    collectedFreeze = pl.collectedFreeze || 0;
    collectedTreasure = pl.collectedTreasure || 0;

    const now = performance.now();
    coffeeEndTime = pl.coffeeRemaining > 0 ? (now + pl.coffeeRemaining) : 0;
    infiniteAmmoEndTime = pl.infiniteAmmoRemaining > 0 ? (now + pl.infiniteAmmoRemaining) : 0;
    freezeEndTime = pl.freezeRemaining > 0 ? (now + pl.freezeRemaining) : 0;
    currentSpeedMultiplier = pl.currentSpeedMultiplier || window.baseSpeedMultiplier || 1.0;
    camera.fov = (coffeeEndTime > now) ? 90 : 75;
    camera.updateProjectionMatrix();

    scoreDisplay.innerText = t('hud_score', { score: score });
    timerDisplay.innerText = t('hud_time', { time: timeLeft });
    healthValueDisplay.innerText = t('hud_hp', { hp: hp });
    updateAmmoUI();

    const crosshairElem = document.getElementById('crosshair');
    if (crosshairElem) {
        if (infiniteAmmoEndTime > now) crosshairElem.classList.add('infinite-ammo');
        else crosshairElem.classList.remove('infinite-ammo');
    }

    let alphaValue = Math.max(0, (1 - (hp / 100)) * RED_FILTER_MAX_OPACITY);
    damageVignette.style.backgroundColor = `rgba(255, 0, 0, ${alphaValue})`;

    isGameOver = false;
    isPaused = false;
    isReloading = false;
    isTransitioningLevel = false;
    keysPressed.w = false; keysPressed.a = false; keysPressed.s = false; keysPressed.d = false;

    if (loadingScreen) {
        loadingScreen.style.display = 'none';
        loadingScreen.style.opacity = 0;
    }
    if (gameOverScreen) gameOverScreen.style.display = 'none';
    if (instructionsOverlay) instructionsOverlay.style.display = 'none';
    const pauseMenu = document.getElementById('pause-menu');
    if (pauseMenu) pauseMenu.style.display = 'none';
    applyGame3DMode();

    const startSelect = document.getElementById('episode-select');
    if (startSelect) {
        startSelect.value = (currentGameMode === 'FREE') ? 'FREE' : String(activeEpisodeIndex);
    }

    if (isTouchDevice) {
        const mobileUi = document.getElementById('mobile-ui');
        if (mobileUi) mobileUi.style.display = 'block';
    } else {
        document.body.requestPointerLock();
    }

    gameInterval = setInterval(updateTimer, 1000);
    if (currentGameMode === 'FREE') {
        spawnInterval = setInterval(spawnSchwein, 1000);
        powerupInterval = setInterval(spawnPowerUpPair, POWERUP_SPAWN_INTERVAL);
    }
    if (hp <= 90 && hp > 0) heartbeatLoop();
    if (clock.reset) clock.reset(); else if (clock.getDelta) clock.getDelta();

    const currentLevelName = (currentGameMode === 'FREE') 
        ? t('mode_free') 
        : t(episodes[activeEpisodeIndex]?.levels?.[activeLevelIndex]?.name || 'Level');
    showLevelBanner(currentLevelName, t('msg_game_loaded'));
}

function returnToMainMenu() {
    const pauseMenu = document.getElementById('pause-menu');
    if (pauseMenu) pauseMenu.style.display = 'none';
    const settingsOverlay = document.getElementById('settings-overlay');
    if (settingsOverlay) settingsOverlay.style.display = 'none';

    isGameOver = true;
    isPaused = false;
    isReloading = false;

    if (typeof heartbeatTimeout !== 'undefined') clearTimeout(heartbeatTimeout);
    if (typeof gameInterval !== 'undefined') clearInterval(gameInterval);
    if (typeof spawnInterval !== 'undefined') clearInterval(spawnInterval);
    if (typeof reloadInterval !== 'undefined') clearInterval(reloadInterval);
    if (typeof powerupInterval !== 'undefined') clearInterval(powerupInterval);

    closeMap();
    document.exitPointerLock();

    if (isTouchDevice) {
        const mobileUi = document.getElementById('mobile-ui');
        if (mobileUi) mobileUi.style.display = 'none';
    }

    if (loadingScreen) {
        loadingScreen.style.display = 'flex';
        loadingScreen.style.opacity = 1;
    }
    if (gameOverScreen) gameOverScreen.style.display = 'none';
    if (instructionsOverlay) instructionsOverlay.style.display = 'none';

    updateLoadButtonsState();
    displayHighscores();
}

window.saveCurrentGame = saveCurrentGame;
window.loadSavedGame = loadSavedGame;
window.resumeGameFromPauseMenu = resumeGameFromPauseMenu;
window.returnToMainMenu = returnToMainMenu;
window.showPauseMenu = showPauseMenu;
window.updateLoadButtonsState = updateLoadButtonsState;

function pressStartButton(e) { 
    if(e) { e.stopPropagation(); e.preventDefault(); } 
    initAudio(); 
    if (instructionsOverlay.style.display === 'flex' || isSettingsOpenSafe()) return; 
    
    if (!isTouchDevice) document.body.requestPointerLock(); 
    loadingScreen.style.opacity = 0; 
    gameOverScreen.style.display = 'none'; 
    
    setTimeout(() => { 
        loadingScreen.style.display = 'none'; 
        startGame(); 
    }, 800); 
}

function initPlayerWeapon() {
    playerWeapon = new THREE.Group();
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.8, roughness: 0.2 });
    const stockMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 });
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 16), barrelMat); barrelL.rotation.x = Math.PI / 2; barrelL.position.set(-0.045, 0, -0.2); playerWeapon.add(barrelL);
    const barrelR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 16), barrelMat); barrelR.rotation.x = Math.PI / 2; barrelR.position.set(0.045, 0, -0.2); playerWeapon.add(barrelR);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.5), stockMat); stock.position.set(0, -0.04, 0.15); playerWeapon.add(stock);

    muzzleFlash = new THREE.PointLight(0xffaa00, 0, 5); muzzleFlash.decay = 1; muzzleFlash.position.set(0, 0, -0.6); playerWeapon.add(muzzleFlash);
    const flashGeo = new THREE.PlaneGeometry(0.4, 0.4);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });

    muzzleFlashMesh = new THREE.Group();
    for (let i = 0;i < 3;i++) {
        const plane = new THREE.Mesh(flashGeo, flashMat);
        plane.rotation.z = (Math.PI / 3) * i;
        muzzleFlashMesh.add(plane);
    }
    muzzleFlashMesh.position.set(0, 0, -0.6); playerWeapon.add(muzzleFlashMesh);
    playerWeapon.position.set(0.25, -0.25, -0.4); camera.add(playerWeapon);
}

function init3D() {
    scene = new THREE.Scene(); scene.background = new THREE.Color(0x050404); scene.fog = new THREE.FogExp2(0x050404, 0.012);
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, playerBaseY, 0); camera.rotation.order = "YXZ"; camera.lookAt(0, 2, -30);
    scene.add(camera);
    initPlayerWeapon(); 

    renderer = new THREE.WebGLRenderer({ antialias: true }); 
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    container.insertBefore(renderer.domElement, container.firstChild);
    applyGame3DMode();

    ambientLight = new THREE.AmbientLight(0xffffff, AMBIENT_LIGHT * 0.5); scene.add(ambientLight);
    dirLight = new THREE.DirectionalLight(0xffcccc, GLOBAL_DIR_LIGHT * 0.6); dirLight.position.set(10, 20, -10); scene.add(dirLight);

    window.addEventListener('resize', onWindowResize);
    document.body.addEventListener('click', () => { initAudio(); if (!isPaused && !isSettingsOpenSafe() && timeLeft > 0 && hp > 0 && loadingScreen.style.display === 'none' && gameOverScreen.style.display === 'none' && instructionsOverlay.style.display !== 'flex') { if (!isTouchDevice) document.body.requestPointerLock(); } });
    document.body.addEventListener('contextmenu', e => e.preventDefault()); 
    document.addEventListener('mousemove', onMouseMove);

    document.addEventListener('pointerlockchange', () => {
        if (document.pointerLockElement !== document.body) {
            const pauseMenu = document.getElementById('pause-menu');
            const isPauseOpen = pauseMenu && pauseMenu.style.display === 'flex';
            if (!isGameOver && !isPaused && !isPauseOpen && !isSettingsOpenSafe() && (!loadingScreen || loadingScreen.style.display === 'none') && (!gameOverScreen || gameOverScreen.style.display === 'none') && (!instructionsOverlay || instructionsOverlay.style.display !== 'flex')) {
                showPauseMenu();
            }
        }
    });

	window.addEventListener('keydown', (e) => {
	    const editorOverlay = document.getElementById('editor-overlay');
	    if (editorOverlay && editorOverlay.style.display === 'flex') return;

        if (e.key === "Escape" || e.key === "Esc") {
            if (isSettingsOpenSafe()) {
                e.preventDefault();
                closeSettingsMenu();
                return;
            }
            const pauseMenu = document.getElementById('pause-menu');
            if (pauseMenu && pauseMenu.style.display === 'flex') {
                e.preventDefault();
                resumeGameFromPauseMenu();
                return;
            }
            if (instructionsOverlay && instructionsOverlay.style.display === 'flex') {
                e.preventDefault();
                toggleHelp();
                return;
            }
            if (!isGameOver && (!loadingScreen || loadingScreen.style.display === 'none') && (!gameOverScreen || gameOverScreen.style.display === 'none')) {
                e.preventDefault();
                showPauseMenu();
                return;
            }
        }

	    if (isSettingsOpenSafe()) return;
	    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;

	    const key = e.key.toLowerCase();
        if (key in keysPressed) keysPressed[key] = true;
        
        if (key === 'r') { initAudio(); reload(); }
        if (key === ' ' || e.key === 'Spacebar') { e.preventDefault(); startPlayerJump(); }
        if (e.key === "F1") { e.preventDefault(); initAudio(); toggleHelp(); }
        if (key === 'm') toggleMap();

        if (key === 'e' && currentGameMode === 'LEVEL') {
            levelDoors.forEach(door => {
                if (door.state === 'closed' && Math.abs(door.y - playerCurrentGroundY) < 1.0) {
                    let dx = camera.position.x - door.x; let dz = camera.position.z - door.z;
                    if (Math.sqrt(dx * dx + dz * dz) < 3.5) {
                        door.state = 'opening';
                        playAudio('hit'); 
                        if (door.isSecret) levelStats.foundSecrets++;
                    }
                }
            });
        }
    });
    window.addEventListener('keyup', (e) => { const key = e.key.toLowerCase(); if (key in keysPressed) keysPressed[key] = false; });
    triggerThunderstorm();
}

function startGame() {
	applyGameConfiguration(); 
    applyGame3DMode(); 
	
    isGameOver = false;
    score = 0; currentAmmo = MAX_AMMO; hp = 100; isReloading = false; isPaused = false; isJumping = false; jumpVelocity = 0; playerCurrentGroundY = 0;
    collectedHp = 0; collectedTime = 0; collectedCoffee = 0; collectedLightning = 0; collectedFreeze = 0; collectedTreasure = 0;
    coffeeEndTime = 0; infiniteAmmoEndTime = 0; freezeEndTime = 0; activePowerupsDisplay.innerHTML = '';
    
    closeMap();

    if (isTouchDevice) {
        const mobileUi = document.getElementById('mobile-ui');
        if (mobileUi) mobileUi.style.display = 'block';
        if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => {});
        } else if (document.documentElement.webkitRequestFullscreen) {
            document.documentElement.webkitRequestFullscreen();
        }
    }

    camera.fov = 75; camera.updateProjectionMatrix();
    isTransitioningLevel = false;
    
    scoreDisplay.innerText = t('hud_score', { score: score }); timerDisplay.innerText = t('hud_time', { time: timeLeft }); healthValueDisplay.innerText = t('hud_hp', { hp: hp }); updateAmmoUI();
    damageVignette.style.backgroundColor = `rgba(255, 0, 0, 0)`; gameOverScreen.style.display = 'none'; highscoreForm.style.display = 'none'; instructionsOverlay.style.display = 'none';
    
    if (currentGameMode === 'FREE') {
        buildFreeModeEnvironment(); 
        powerupInterval = setInterval(spawnPowerUpPair, POWERUP_SPAWN_INTERVAL);
        spawnInterval = setInterval(spawnSchwein, 1000);
        camera.position.set(0, playerBaseY, 0); 
    } else {
        clearInterval(powerupInterval); 
        clearInterval(spawnInterval);   
        activeLevelIndex = 0; 
        buildLevelFromData(episodes[activeEpisodeIndex].levels[activeLevelIndex]);
        showLevelBanner(t(episodes[activeEpisodeIndex].levels[activeLevelIndex].name), t('msg_eliminate_targets'));
    }
    
    if(typeof heartbeatTimeout !== 'undefined') clearTimeout(heartbeatTimeout); 
    if(typeof gameInterval !== 'undefined') clearInterval(gameInterval); 
    if(typeof reloadInterval !== 'undefined') clearInterval(reloadInterval);
    
    initAudio(); 
    gameInterval = setInterval(updateTimer, 1000);
    if (clock.reset) clock.reset(); else if (clock.getDelta) clock.getDelta(); 
}

function restartAndPlay() { initAudio(); gameOverScreen.style.display = 'none'; loadingScreen.style.display = 'none'; if (!isTouchDevice) document.body.requestPointerLock(); startGame(); }
function updateTimer() { timeLeft--; if(timeLeft < 0) timeLeft = 0; timerDisplay.innerText = t('hud_time', { time: timeLeft }); if (timeLeft <= 0) endGame(false); }

function endGame(diedFromHp) { 
    isGameOver = true;
    joyMoveX = 0; joyMoveY = 0; joyLookX = 0; joyLookY = 0;
    if(typeof heartbeatTimeout !== 'undefined') clearTimeout(heartbeatTimeout); 
    if(typeof gameInterval !== 'undefined') clearInterval(gameInterval); 
    if(typeof spawnInterval !== 'undefined') clearInterval(spawnInterval); 
    if(typeof reloadInterval !== 'undefined') clearInterval(reloadInterval); 
    if(typeof powerupInterval !== 'undefined') clearInterval(powerupInterval);
    
    document.exitPointerLock(); 
    closeMap();

    if (isTouchDevice) {
        const mobileUi = document.getElementById('mobile-ui');
        if (mobileUi) mobileUi.style.display = 'none';
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        } else if (document.webkitFullscreenElement) {
            document.webkitExitFullscreen();
        }
    }

    const timeBonus = Math.max(0, timeLeft) * 50;
    const hpMultiplier = hp / 100;
    const finalCalculatedScore = Math.max(0, Math.round((score + timeBonus) * hpMultiplier));
	scoreCalcText.innerText = t('go_calc', { score: score, time: timeLeft, timeBonus: timeBonus, hp: hp, hpMulti: hpMultiplier.toFixed(2) });
	finalScoreDisplay.innerText = t('go_final_score', { score: finalCalculatedScore });
    
    statsHpCount.innerText = `x${collectedHp}`;
    statsTimeCount.innerText = `x${collectedTime}`;
    statsCoffeeCount.innerText = `x${collectedCoffee}`;
    statsLightningCount.innerText = `x${collectedLightning}`;
    statsFreezeCount.innerText = `x${collectedFreeze}`;

    if(diedFromHp) {
        gameOverTitle.innerText = t('go_title_failed'); gameOverTitle.style.textShadow = "4px 4px 4px #000, 0 0 25px #ff0000";
        damageVignette.style.backgroundColor = `rgba(255, 0, 0, ${RED_FILTER_MAX_OPACITY})`; 
    } else {
        gameOverTitle.innerText = t('go_title_success'); gameOverTitle.style.textShadow = "4px 4px 4px #000, 0 0 25px #5cb85c";
    }
    gameOverScreen.style.display = 'flex'; displayHighscores(); updateLoadButtonsState(); 
    if (finalCalculatedScore > 0 && checkHighscoreEligibility(finalCalculatedScore)) {
        highscoreForm.style.display = 'block'; playerNameInput.focus();
        window.submitHighscore = function(event) {
            if (event) event.preventDefault();
            saveHighscore(playerNameInput.value.trim(), finalCalculatedScore);
            highscoreForm.style.display = 'none';
        }
    }
}

function updateHelpValues() {
    document.getElementById('help-val-hp').innerText = HP_HEAL_AMOUNT;
    document.getElementById('help-val-hpmax').innerText = MAX_OVERHEAL_HP;
    document.getElementById('help-val-time').innerText = TIME_BONUS_AMOUNT;
    document.getElementById('help-val-speed').innerText = Math.round((COFFEE_SPEED_MULTI - 1.0) * 100);
    document.getElementById('help-val-coffeetime').innerText = COFFEE_TIMER;
    document.getElementById('help-val-ammotime').innerText = INFINITE_AMMO_TIMER;
    document.getElementById('help-val-freezetime').innerText = FREEZE_TIME;
}

function initMobileControls() {
    if (!isTouchDevice) return;
    
    managerLeft = nipplejs.create({ zone: document.getElementById('joystick-left'), mode: 'dynamic', color: 'white', size: 120 });
    managerLeft.on('move', (evt) => {
        const force = Math.min(evt.data.force, 1.0);
        joyMoveX = Math.cos(evt.data.angle.radian) * force;
        joyMoveY = Math.sin(evt.data.angle.radian) * force;
    });
    managerLeft.on('end', () => { joyMoveX = 0; joyMoveY = 0; });
    
    managerRight = nipplejs.create({ zone: document.getElementById('joystick-right'), mode: 'dynamic', color: 'red', size: 120 });
    managerRight.on('move', (evt) => {
        const force = Math.min(evt.data.force, 1.0);
        joyLookX = Math.cos(evt.data.angle.radian) * force;
        joyLookY = Math.sin(evt.data.angle.radian) * force;
    });
    managerRight.on('end', () => { joyLookX = 0; joyLookY = 0; });

    document.getElementById('btn-shoot').addEventListener('touchstart', (e) => {
        e.preventDefault();
        initAudio();
        if (isReloading || isPaused || timeLeft <= 0 || hp <= 0) return;
        if (infiniteAmmoEndTime > performance.now()) { perform3DShoot(); } 
        else if (currentAmmo > 0) { currentAmmo--; updateAmmoUI(); perform3DShoot(); } 
        else { playEmptyClickAudio(); }
    }, {passive: false});

    document.getElementById('btn-reload').addEventListener('touchstart', (e) => { e.preventDefault(); reload(); }, {passive: false});
    document.getElementById('btn-jump').addEventListener('touchstart', (e) => { e.preventDefault(); startPlayerJump(); }, {passive: false});
    
    const btnMap = document.getElementById('btn-map');
    if (btnMap) {
        btnMap.addEventListener('touchstart', toggleMap, {passive: false});
        btnMap.addEventListener('click', toggleMap);
    }
    const mapCloseBtn = document.getElementById('map-close-btn');
    if (mapCloseBtn) {
        mapCloseBtn.addEventListener('touchstart', toggleMap, {passive: false});
        mapCloseBtn.addEventListener('click', toggleMap);
    }
    const mapBottomCloseBtn = document.getElementById('map-bottom-close-btn');
    if (mapBottomCloseBtn) {
        mapBottomCloseBtn.addEventListener('touchstart', toggleMap, {passive: false});
        mapBottomCloseBtn.addEventListener('click', toggleMap);
    }

    document.getElementById('btn-door').addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (currentGameMode === 'LEVEL') {
            levelDoors.forEach(door => {
                if (door.state === 'closed' && Math.abs(door.y - playerCurrentGroundY) < 1.0) {
                    let dx = camera.position.x - door.x; let dz = camera.position.z - door.z;
                    if (Math.sqrt(dx * dx + dz * dz) < 3.5) { door.state = 'opening'; playAudio('hit'); }
                }
            });
        }
    }, {passive: false});
}

let isAtLevelEnd = false; 

function showLevelEndScreen() {
    const calculatePercentage = (current, total) => {
        if (total === 0) return 100;
        return Math.round((current / total) * 100);
    };

    document.getElementById('stat-pigs').innerText = calculatePercentage(levelStats.killedPigs, levelStats.totalPigs) + '%';
    document.getElementById('stat-secrets').innerText = calculatePercentage(levelStats.foundSecrets, levelStats.totalSecrets) + '%';
    document.getElementById('stat-treasures').innerText = calculatePercentage(levelStats.collectedTreasures, levelStats.totalTreasures) + '%';

    document.getElementById('level-end-screen').style.display = 'flex';

    isAtLevelEnd = true;
    isPaused = true; 
    document.exitPointerLock();
    
    if (typeof gameInterval !== 'undefined') clearInterval(gameInterval);
    if (typeof spawnInterval !== 'undefined') clearInterval(spawnInterval);
    if (typeof powerupInterval !== 'undefined') clearInterval(powerupInterval);
    if (typeof heartbeatTimeout !== 'undefined') clearTimeout(heartbeatTimeout);

    document.addEventListener('keydown', nextLevelListener);
    
    if (isTouchDevice) {
        document.getElementById('level-end-screen').addEventListener('touchstart', proceedToNextLevelOrEnd, {once: true});
    }
}

function nextLevelListener(e) {
    if (e.code === 'Space' && isAtLevelEnd) {
        document.removeEventListener('keydown', nextLevelListener);
        proceedToNextLevelOrEnd();
    }
}

function proceedToNextLevelOrEnd() {
    if (!isAtLevelEnd) return;
    isAtLevelEnd = false;
    isPaused = false;
    document.getElementById('level-end-screen').style.display = 'none';
    
    const ep = episodes[activeEpisodeIndex];
    if (ep && activeLevelIndex + 1 < ep.levels.length) {
        activeLevelIndex++;
        buildLevelFromData(ep.levels[activeLevelIndex]);
        showLevelBanner(t(ep.levels[activeLevelIndex].name), t('msg_eliminate_targets'));
        
        gameInterval = setInterval(updateTimer, 1000); 
        powerupInterval = setInterval(spawnPowerUpPair, POWERUP_SPAWN_INTERVAL);
        if (!isTouchDevice) document.body.requestPointerLock();
    } else {
        endGame(false); 
    }
}

// Initialisiere Lokalisierung, Einstellungen, UI und dann die 3D Engine
initLocalization(currentLang).then(() => {
    if (typeof initSettingsUI === 'function') initSettingsUI();
    initMobileControls();
    updateHelpValues(); 
    init3D(); 
    animate3D(); 
    initLoadingScreen();
});