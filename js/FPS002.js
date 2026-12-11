let scene, camera, renderer, clock;
let isGameActive = false;

let enemies = [], turrets = [], bullets = [], particles = [], missiles = [], obstacles = [], dynamicProps = [], explosions = [];
let lockedTarget = null;
const beamRaycaster = new THREE.Raycaster();
const targetBuffer = [];
let particleLimit = 640;
const PARTICLE_POOL_LIMIT_PER_COLOR = 180;
const particlePools = new Map();
const ENEMY_BULLET_LIMIT = 96;
const ENEMY_BULLET_POOL_LIMIT = 48;
const ENEMY_BULLET_LIFETIME = 3.0;
const enemyBulletPools = new Map();
const MISSILE_POOL_LIMIT = 240;
const missilePools = new Map();
const enemyPools = new Map();
const turretPool = [];
const AUTO_LOCK = { acquireAngle: 0.2, retainAngle: 0.29, maxRange: 500, retainRange: 540 };
const RENDER_QUALITY = {
    high: { pixelRatio: 1.5, particleLimit: 640 },
    medium: { pixelRatio: 1.15, particleLimit: 420 },
    low: { pixelRatio: 0.85, particleLimit: 260 }
};
let renderQuality = 'high';
let obstacleSpatialIndex = new Map();
let autoLockTimer = 0;
let minimapTimer = 0;
let beamReticleTimer = 0;
let cooldownUiTimer = 0;
let bossUiTimer = 0;
let levelUpPending = false;
let gameSettings = { sensitivity: 1, fieldOfView: 75, audioVolume: 0.35, reduceMotion: false };
let isTouchDevice = false;
const touchInput = { x: 0, y: 0, thrust: false };
let audioContext = null;
let audioMasterGain = null;
const EXPLOSION_POOL_LIMIT = 20;
const transientEffectPools = new Map();
const beamVisualPools = new Map();
let minimapContext = null;
let lastCompassDisplay = '';
let animationFrameId = null;
let gameTime = 0;
let enemySpawnTimer = 1.2;
let turretSpawnTimer = 4.0;
let waveNumber = 0;
let waveState = 'intermission';
let waveCountdown = 2.5;
let waveSpawnRemaining = 0;
let waveSpawnTimer = 0;
let waveHasBoss = false;
let waveBossSpawned = false;
let upgradeQueue = [];
let upgradeChoices = [];
let bestScore = 0;
let damageIndicatorTimer = 0;

let screenShakeTime = 0, screenShakeIntensity = 0, hitStopTimer = 0;

const CONFIG = { arenaSize: 600, ceiling: 350, enemyCap: 15, turretCap: 12, gridSize: 30, obstacleCellSize: 120 };

let player = {
    height: 3.0, baseSpeed: 50, gravity: 60, velocity: new THREE.Vector3(),
    health: 100, maxHealth: 100, level: 1, kills: 0, killsToNext: 5, damageMult: 1.0,
    isDashing: false, dashSpeed: 220, dashDuration: 0.15, dashTimer: 0, dashCooldown: 1.0, dashCdTimer: 0, dashDirection: new THREE.Vector3(),
    dashFxTimer: 0,
    moveVelocity: new THREE.Vector3(),
    activeWeapon: 1, railgunCd: 1.8, railgunTimer: 0, skillCooldown: 4.5, skillCdTimer: 0,
    thrustFxTimer: 0, cameraLean: 0, damageReduction: 0, cooldownMult: 1,
    guidanceMult: 1, lockRangeMult: 1, lockAngleBonus: 0
};

const scratch = {
    move: new THREE.Vector3(),
    playerBox: new THREE.Box3(),
    playerBoxSize: new THREE.Vector3(3.5, player.height * 2, 3.5),
    targetPosition: new THREE.Vector3(),
    targetDirection: new THREE.Vector3(),
    forward: new THREE.Vector3(),
    up: new THREE.Vector3(),
    right: new THREE.Vector3(),
    wobble: new THREE.Vector3(),
    playerForward: new THREE.Vector3(),
    bulletEnd: new THREE.Vector3(),
    bulletSegment: new THREE.Vector3(),
    bulletClosest: new THREE.Vector3(),
    bulletOffset: new THREE.Vector3(),
    movementDelta: new THREE.Vector3(),
    particleOrigin: new THREE.Vector3(),
    lineRay: new THREE.Ray(),
    lineDirection: new THREE.Vector3(),
    obstacleBounds: new THREE.Box3(),
    obstacleSegment: new THREE.Vector3(),
    obstacleHitPoint: new THREE.Vector3(),
    obstacleImpact: new THREE.Vector3(),
    obstacleCandidates: [],
    obstacleCandidateSet: new Set(),
    missileStart: new THREE.Vector3(),
    missileEnd: new THREE.Vector3(),
    missileSegment: new THREE.Vector3(),
    missileClosest: new THREE.Vector3(),
    missileOffset: new THREE.Vector3(),
    missileImpact: new THREE.Vector3(),
    missileHitTarget: null,
    beamEnd: new THREE.Vector3(),
    buildingMatrix: new THREE.Matrix4(),
    buildingPosition: new THREE.Vector3(),
    buildingScale: new THREE.Vector3(),
    buildingQuaternion: new THREE.Quaternion()
};

let keys = { w: false, a: false, s: false, d: false, space: false, shift: false, r: false, 1: false, 2: false };
let isFiring = false, lastFireTime = 0, fireSide = 1, score = 0;

const WEAPONS = {
    1: { fireRate: 0.1, damage: 20, color: 0x00aaff, coreColor: 0xffffff }, 
    2: { damage: 450, color: 0x00ffff, coreColor: 0xffffff }                 
};
const GAME_DATA = window.FPS002_DATA;

const sharedRenderAssets = new Map();
const sharedRenderResources = new Set();
const NOVA_TRAIL_HISTORY_LENGTH = 16;
const NOVA_TRAIL_SUBDIVISIONS = 2;
const NOVA_TRAIL_VERTEX_COUNT = (NOVA_TRAIL_HISTORY_LENGTH - 1) * NOVA_TRAIL_SUBDIVISIONS + 1;
const NOVA_TRAIL_SAMPLE_INTERVAL = 0.035;

function getSharedRenderAsset(key, createAsset) {
    if (!sharedRenderAssets.has(key)) {
        const asset = createAsset();
        sharedRenderAssets.set(key, asset);
        sharedRenderResources.add(asset);
    }
    return sharedRenderAssets.get(key);
}

function prepareInstancedMesh(mesh) {
    if (typeof mesh.computeBoundingSphere === 'function') mesh.computeBoundingSphere();
    else mesh.frustumCulled = false;
}

function createNovaMissileRecord() {
    const shapeBuilders = [
        () => new THREE.TetrahedronGeometry(1.2, 0),
        () => new THREE.OctahedronGeometry(1.15, 0),
        () => new THREE.DodecahedronGeometry(1.12, 0),
        () => new THREE.IcosahedronGeometry(1.15, 0),
        () => new THREE.BoxGeometry(1.55, 1.55, 1.55)
    ];
    const palettes = [
        { name: 'amber', shell: 0xff9f1c, core: 0xfff2a6, trail: 0xff5d16 },
        { name: 'cyan', shell: 0x00d9ff, core: 0xd4ffff, trail: 0x426bff },
        { name: 'magenta', shell: 0xff3cc7, core: 0xffddf8, trail: 0x8d35ff },
        { name: 'lime', shell: 0x8dff35, core: 0xf2ffd6, trail: 0x00e5c3 }
    ];
    const shapeIndex = Math.floor(Math.random() * shapeBuilders.length);
    const palette = palettes[Math.floor(Math.random() * palettes.length)];
    const geometry = getSharedRenderAsset(`nova-polyhedron-${shapeIndex}`, shapeBuilders[shapeIndex]);
    const shardGeometry = getSharedRenderAsset('nova-shard-geometry', () => new THREE.TetrahedronGeometry(0.32, 0));
    const outlineMaterial = getSharedRenderAsset(`nova-outline-material-${palette.name}`, () => new THREE.MeshBasicMaterial({ color: palette.shell, wireframe: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    const coreMaterial = getSharedRenderAsset(`nova-core-material-${palette.name}`, () => new THREE.MeshBasicMaterial({ color: palette.core, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false }));
    const shardMaterial = getSharedRenderAsset(`nova-shard-material-${palette.name}`, () => new THREE.MeshBasicMaterial({ color: palette.trail, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }));
    const haloMaterial = getSharedRenderAsset(`nova-halo-material-${palette.name}`, () => new THREE.MeshBasicMaterial({ color: palette.shell, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }));
    const trailGlowMaterial = getSharedRenderAsset(`nova-trail-glow-${palette.name}`, () => new THREE.LineBasicMaterial({ color: palette.trail, transparent: true, opacity: 0.46, blending: THREE.AdditiveBlending, depthWrite: false }));
    const trailCoreMaterial = getSharedRenderAsset(`nova-trail-core-${palette.name}`, () => new THREE.LineBasicMaterial({ color: palette.core, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false }));

    const mesh = new THREE.Group();
    const outline = new THREE.Mesh(geometry, outlineMaterial);
    const core = new THREE.Mesh(geometry, coreMaterial);
    core.scale.setScalar(0.48);
    const halo = new THREE.Mesh(
        getSharedRenderAsset('nova-halo-geometry', () => new THREE.TorusGeometry(1.45, 0.055, 5, 18)),
        haloMaterial
    );
    halo.rotation.x = Math.PI / 2;
    const shards = [new THREE.Mesh(shardGeometry, shardMaterial), new THREE.Mesh(shardGeometry, coreMaterial)];
    shards.forEach((shard, index) => {
        shard.scale.setScalar(index === 0 ? 1 : 0.78);
        mesh.add(shard);
    });
    mesh.add(outline, core, halo);

    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NOVA_TRAIL_VERTEX_COUNT * 3), 3));
    trailGeometry.setDrawRange(0, NOVA_TRAIL_VERTEX_COUNT);
    const trailGlow = new THREE.Line(trailGeometry, trailGlowMaterial);
    const trailCore = new THREE.Line(trailGeometry, trailCoreMaterial);
    trailGlow.frustumCulled = false;
    trailCore.frustumCulled = false;

    return {
        kind: 'nova', mesh, halo, core, outline, shards, trailGeometry, trailGlow, trailCore,
        trailPoints: Array.from({ length: NOVA_TRAIL_HISTORY_LENGTH }, () => new THREE.Vector3()),
        dir: new THREE.Vector3(), target: null, reacquireTimer: 0,
        color: palette.shell, spinRate: 4 + Math.random() * 5,
        trailSampleTimer: 0, trailSampleInterval: NOVA_TRAIL_SAMPLE_INTERVAL
    };
}

function updateNovaTrailGeometry(missile) {
    const points = missile.trailPoints;
    const attribute = missile.trailGeometry.getAttribute('position');
    let vertexIndex = 0;
    const interpolate = (a, b, c, d, t) => 0.5 * (
        2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t
    );

    for (let segment = 0; segment < points.length - 1; segment++) {
        const p0 = points[Math.max(0, segment - 1)];
        const p1 = points[segment];
        const p2 = points[segment + 1];
        const p3 = points[Math.min(points.length - 1, segment + 2)];
        for (let step = 0; step < NOVA_TRAIL_SUBDIVISIONS; step++) {
            const t = step / NOVA_TRAIL_SUBDIVISIONS;
            attribute.setXYZ(
                vertexIndex++,
                interpolate(p0.x, p1.x, p2.x, p3.x, t),
                interpolate(p0.y, p1.y, p2.y, p3.y, t),
                interpolate(p0.z, p1.z, p2.z, p3.z, t)
            );
        }
    }
    const tail = points[points.length - 1];
    attribute.setXYZ(vertexIndex, tail.x, tail.y, tail.z);
    attribute.needsUpdate = true;
}

function resetNovaTrail(missile) {
    missile.trailSampleTimer = 0;
    missile.trailPoints.forEach(point => point.copy(missile.mesh.position));
    updateNovaTrailGeometry(missile);
}

function updateNovaVisuals(missile, delta) {
    missile.core.rotation.x += delta * missile.spinRate;
    missile.core.rotation.y += delta * missile.spinRate * 1.23;
    missile.outline.rotation.z -= delta * missile.spinRate * 0.62;
    missile.halo.rotation.z += delta * missile.spinRate * 0.8;
    missile.shards.forEach((shard, index) => {
        const phase = missile.timeOffset * (index ? -3.8 : 3.1) + index * 2.4;
        const radius = index ? 1.48 : 1.18;
        shard.position.set(Math.cos(phase) * radius, Math.sin(phase * 0.76) * radius, Math.sin(phase) * radius);
        shard.rotation.x += delta * missile.spinRate * (index ? -1.4 : 1.1);
        shard.rotation.y -= delta * missile.spinRate * (index ? 1.2 : 0.9);
    });
    missile.trailSampleTimer += delta;
    const sampleCount = Math.floor(missile.trailSampleTimer / missile.trailSampleInterval);
    if (sampleCount > 0) {
        if (sampleCount >= missile.trailPoints.length) {
            missile.trailPoints.forEach(point => point.copy(missile.mesh.position));
        } else {
            for (let sample = 0; sample < sampleCount; sample++) {
                for (let index = missile.trailPoints.length - 1; index > 0; index--) {
                    missile.trailPoints[index].copy(missile.trailPoints[index - 1]);
                }
            }
        }
        missile.trailSampleTimer %= missile.trailSampleInterval;
        missile.trailPoints[0].copy(missile.mesh.position);
    }
    updateNovaTrailGeometry(missile);
}

function createMissileRecord(kind) {
    if (kind === 'orb') {
        const weapon = WEAPONS[1];
        const group = new THREE.Group();
        const core = new THREE.Mesh(
            getSharedRenderAsset('orb-core-geometry', () => new THREE.IcosahedronGeometry(0.7, 1)),
            getSharedRenderAsset('orb-core-material', () => new THREE.MeshBasicMaterial({ color: weapon.coreColor }))
        );
        const halo = new THREE.Mesh(
            getSharedRenderAsset('orb-halo-geometry', () => new THREE.IcosahedronGeometry(1.4, 2)),
            getSharedRenderAsset('orb-halo-material', () => new THREE.MeshBasicMaterial({ color: weapon.color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, wireframe: true }))
        );
        const shell = new THREE.Mesh(
            getSharedRenderAsset('orb-shell-geometry', () => new THREE.SphereGeometry(1.8, 16, 16)),
            getSharedRenderAsset('orb-shell-material', () => new THREE.MeshBasicMaterial({ color: weapon.color, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending }))
        );
        const trail = new THREE.Line(
            getSharedRenderAsset('orb-trail-geometry', () => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -18), new THREE.Vector3(0, 0, -2)])),
            getSharedRenderAsset('orb-trail-material', () => new THREE.LineBasicMaterial({ color: weapon.color, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending }))
        );
        group.add(core, halo, shell, trail);
        return { kind, mesh: group, halo, dir: new THREE.Vector3(), target: null, reacquireTimer: 0 };
    }

    return createNovaMissileRecord();
}

function acquireMissile(kind) {
    if (!missilePools.has(kind)) missilePools.set(kind, []);
    const pool = missilePools.get(kind);
    const missile = pool.pop() || createMissileRecord(kind);
    missile.mesh.visible = true;
    missile.mesh.scale.set(1, 1, 1);
    if (missile.trailGlow) { missile.trailGlow.visible = true; scene.add(missile.trailGlow); }
    if (missile.trailCore) { missile.trailCore.visible = true; scene.add(missile.trailCore); }
    if (missile.halo) missile.halo.rotation.set(0, 0, 0);
    missile.target = null;
    missile.reacquireTimer = 0;
    missile.dir.set(0, 0, 1);
    scene.add(missile.mesh);
    return missile;
}

function releaseMissile(missile) {
    if (missile.mesh.parent) missile.mesh.parent.remove(missile.mesh);
    if (missile.trailGlow && missile.trailGlow.parent) missile.trailGlow.parent.remove(missile.trailGlow);
    if (missile.trailCore && missile.trailCore.parent) missile.trailCore.parent.remove(missile.trailCore);
    missile.mesh.visible = false;
    missile.mesh.scale.set(1, 1, 1);
    missile.target = null;
    missile.life = 0;
    const pool = missilePools.get(missile.kind);
    if (pool && pool.length < MISSILE_POOL_LIMIT) pool.push(missile);
    else {
        removeAndDispose(missile.mesh);
        if (missile.trailGeometry) missile.trailGeometry.dispose();
    }
}

const DRONE_TYPES = {
    ASSAULT: { color: 0xff0055, health: 80, speed: 45, fireRate: 0.7, bulletSpeed: 120, bulletSize: 0.3, score: 100, yRange: [20, 100] },
    HEAVY: { color: 0xff4400, health: 400, speed: 18, fireRate: 2.2, bulletSpeed: 70, bulletSize: 0.7, score: 250, yRange: [80, 200] },
    SNIPER: { color: 0xb36bff, health: 150, speed: 28, fireRate: 1.7, bulletSpeed: 190, bulletSize: 0.48, score: 180, yRange: [130, 230] },
    BOSS: { color: 0xffb000, health: 1400, speed: 16, fireRate: 1.2, bulletSpeed: 105, bulletSize: 0.85, score: 1200, yRange: [120, 220] }
};

function init() {
    loadGameSettings();
    bestScore = loadBestScore();
    document.getElementById('best-score').textContent = bestScore.toLocaleString();
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x010102);
    scene.fog = new THREE.FogExp2(0x010102, 0.0012);

    camera = new THREE.PerspectiveCamera(gameSettings.fieldOfView, window.innerWidth / window.innerHeight, 0.1, 4000);
    camera.position.set(0, player.height, 0);

    try {
        const savedQuality = localStorage.getItem('fps002-render-quality');
        if (savedQuality && RENDER_QUALITY[savedQuality]) renderQuality = savedQuality;
    } catch (error) {}
    document.getElementById('graphics-quality').value = renderQuality;

    renderer = new THREE.WebGLRenderer({ antialias: renderQuality !== 'low', powerPreference: "high-performance" });
    renderer.setSize(window.innerWidth, window.innerHeight);
    applyRenderQuality(false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    document.body.appendChild(renderer.domElement);

    minimapContext = document.getElementById('minimap').getContext('2d');
    clock = new THREE.Clock();
    initializeSettingsControls();
    buildEnvironment(); setupInputs();
    renderer.render(scene, camera);
}

function applyRenderQuality(save = true) {
    const qualitySelect = document.getElementById('graphics-quality');
    if (qualitySelect && RENDER_QUALITY[qualitySelect.value]) renderQuality = qualitySelect.value;
    const settings = RENDER_QUALITY[renderQuality] || RENDER_QUALITY.high;
    particleLimit = settings.particleLimit;
    if (renderer) {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));
        renderer.setSize(window.innerWidth, window.innerHeight);
        if (!isGameActive && scene && camera && scene.children.length > 0) renderer.render(scene, camera);
    }
    if (save) {
        try { localStorage.setItem('fps002-render-quality', renderQuality); } catch (error) {}
    }
}

function loadGameSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem(GAME_DATA.storageKeys.settings) || '{}');
        gameSettings = { ...GAME_DATA.defaultSettings, ...saved };
    } catch (error) {
        gameSettings = { ...GAME_DATA.defaultSettings };
    }
}

function updateSettingsReadouts() {
    document.getElementById('mouse-sensitivity-value').textContent = `${Math.round(gameSettings.sensitivity * 100)}%`;
    document.getElementById('field-of-view-value').textContent = `${Math.round(gameSettings.fieldOfView)}°`;
    document.getElementById('audio-volume-value').textContent = `${Math.round(gameSettings.audioVolume * 100)}%`;
}

function applyGameSettings(save = true) {
    const sensitivity = document.getElementById('mouse-sensitivity');
    const fov = document.getElementById('field-of-view');
    const volume = document.getElementById('audio-volume');
    const reduceMotion = document.getElementById('reduce-motion');
    gameSettings.sensitivity = Number(sensitivity.value) / 100;
    gameSettings.fieldOfView = Number(fov.value);
    gameSettings.audioVolume = Number(volume.value) / 100;
    gameSettings.reduceMotion = reduceMotion.checked;
    document.body.classList.toggle('reduced-motion', gameSettings.reduceMotion);
    if (camera) {
        camera.fov = gameSettings.fieldOfView;
        camera.updateProjectionMatrix();
    }
    if (audioMasterGain && audioContext) audioMasterGain.gain.setTargetAtTime(gameSettings.audioVolume, audioContext.currentTime, 0.04);
    updateSettingsReadouts();
    if (save) {
        try { localStorage.setItem(GAME_DATA.storageKeys.settings, JSON.stringify(gameSettings)); } catch (error) {}
    }
}

function initializeSettingsControls() {
    document.getElementById('mouse-sensitivity').value = Math.round(gameSettings.sensitivity * 100);
    document.getElementById('field-of-view').value = gameSettings.fieldOfView;
    document.getElementById('audio-volume').value = Math.round(gameSettings.audioVolume * 100);
    document.getElementById('reduce-motion').checked = gameSettings.reduceMotion;
    applyGameSettings(false);
}

function ensureAudioContext() {
    if (!window.AudioContext && !window.webkitAudioContext) return;
    if (!audioContext) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioContext = new AudioContextClass();
        audioMasterGain = audioContext.createGain();
        audioMasterGain.gain.value = gameSettings.audioVolume;
        audioMasterGain.connect(audioContext.destination);
    }
    if (audioContext.state === 'suspended') audioContext.resume();
}

function playSfx(name) {
    if (gameSettings.audioVolume <= 0) return;
    ensureAudioContext();
    if (!audioContext || !audioMasterGain) return;
    const sound = GAME_DATA.sounds[name];
    if (!sound) return;
    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    oscillator.type = sound.type;
    oscillator.frequency.setValueAtTime(sound.startHz, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, sound.endHz), now + sound.duration);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(sound.gain, now + Math.min(0.018, sound.duration * 0.25));
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + sound.duration);
    oscillator.connect(envelope);
    envelope.connect(audioMasterGain);
    oscillator.start(now);
    oscillator.stop(now + sound.duration + 0.01);
}

function applyCameraLook(deltaX, deltaY) {
    if (!camera) return;
    camera.rotation.order = 'YXZ';
    const sensitivity = 0.0018 * gameSettings.sensitivity;
    camera.rotation.y -= deltaX * sensitivity;
    camera.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, camera.rotation.x - deltaY * sensitivity));
}

function setGameActive(active) {
    isGameActive = active;
    document.body.classList.toggle('game-active', active);
    document.getElementById('overlay').style.display = active ? 'none' : 'flex';
    document.getElementById('ui-layer').style.display = active ? 'flex' : 'none';
    if (!active && player.health > 0) {
        document.getElementById('start-panel').style.display = 'block';
        document.getElementById('game-over-panel').style.display = 'none';
        document.getElementById('start-btn').textContent = gameTime > 0 ? '返回戰場' : '開始出擊';
    }
    for (const key in keys) keys[key] = false;
    isFiring = false;
    touchInput.x = 0; touchInput.y = 0; touchInput.thrust = false;
    if (isGameActive) {
        ensureAudioContext();
        clock.start();
        requestGameFrame();
    } else {
        clock.stop();
        if (animationFrameId !== null) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }
        player.isDashing = false;
        player.dashTimer = 0;
        player.dashFxTimer = 0;
        player.velocity.set(0, 0, 0);
        player.moveVelocity.set(0, 0, 0);
        player.cameraLean = 0;
        camera.rotation.z = 0;
        document.getElementById('speed-lines').style.opacity = '0';
        document.getElementById('speed-lines').classList.remove('active');
        screenShakeTime = 0;
        screenShakeIntensity = 0;
        hitStopTimer = 0;
        document.body.style.transform = 'none';
        camera.fov = gameSettings.fieldOfView;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
    }
}

function beginGameFromMenu() {
    if (player.health <= 0) resetGame();
    ensureAudioContext();
    if (isTouchDevice || !document.body.requestPointerLock) setGameActive(true);
    else Promise.resolve(document.body.requestPointerLock()).catch(() => setGameActive(true));
}

function pauseGame() {
    if (document.pointerLockElement === document.body) document.exitPointerLock();
    else setGameActive(false);
}

function setupTouchControls() {
    isTouchDevice = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    if (!isTouchDevice) return;
    document.body.classList.add('touch-mode');
    document.getElementById('touch-controls').setAttribute('aria-hidden', 'false');
    const lookArea = document.getElementById('touch-look-area');
    const stick = document.getElementById('touch-stick');
    const knob = document.getElementById('touch-stick-knob');
    let lookPointer = null;
    let lastLookX = 0, lastLookY = 0;
    let stickPointer = null;

    lookArea.addEventListener('pointerdown', event => {
        lookPointer = event.pointerId;
        lastLookX = event.clientX; lastLookY = event.clientY;
        lookArea.setPointerCapture(event.pointerId);
        event.preventDefault();
    });
    lookArea.addEventListener('pointermove', event => {
        if (event.pointerId !== lookPointer || !isGameActive || levelUpPending) return;
        applyCameraLook(event.clientX - lastLookX, event.clientY - lastLookY);
        lastLookX = event.clientX; lastLookY = event.clientY;
    });
    const releaseLook = event => { if (event.pointerId === lookPointer) lookPointer = null; };
    lookArea.addEventListener('pointerup', releaseLook);
    lookArea.addEventListener('pointercancel', releaseLook);

    const updateStick = event => {
        const rect = stick.getBoundingClientRect();
        const radius = rect.width * 0.34;
        const dx = Math.max(-radius, Math.min(radius, event.clientX - (rect.left + rect.width / 2)));
        const dy = Math.max(-radius, Math.min(radius, event.clientY - (rect.top + rect.height / 2)));
        const magnitude = Math.hypot(dx, dy);
        const scale = magnitude > radius ? radius / magnitude : 1;
        const x = dx * scale, y = dy * scale;
        touchInput.x = x / radius;
        touchInput.y = -y / radius;
        knob.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    };
    stick.addEventListener('pointerdown', event => {
        stickPointer = event.pointerId;
        stick.setPointerCapture(event.pointerId);
        updateStick(event);
        event.preventDefault();
    });
    stick.addEventListener('pointermove', event => { if (event.pointerId === stickPointer) updateStick(event); });
    const releaseStick = event => {
        if (event.pointerId !== stickPointer) return;
        stickPointer = null;
        touchInput.x = 0; touchInput.y = 0;
        knob.style.transform = 'translate(-50%, -50%)';
    };
    stick.addEventListener('pointerup', releaseStick);
    stick.addEventListener('pointercancel', releaseStick);

    document.querySelectorAll('[data-touch-action]').forEach(button => {
        const action = button.dataset.touchAction;
        button.addEventListener('pointerdown', event => {
            event.preventDefault();
            button.setPointerCapture(event.pointerId);
            if (action === 'fire') isFiring = true;
            if (action === 'thrust') touchInput.thrust = true;
            if (action === 'dash' && player.dashCdTimer <= 0 && !player.isDashing) startDash();
            if (action === 'skill' && player.skillCdTimer <= 0) { useSupernova(); player.skillCdTimer = player.skillCooldown; }
            if (action === 'weapon') { player.activeWeapon = player.activeWeapon === 1 ? 2 : 1; updateWeaponUI(); }
            if (action === 'pause') pauseGame();
        });
        const releaseAction = () => {
            if (action === 'fire') isFiring = false;
            if (action === 'thrust') touchInput.thrust = false;
        };
        button.addEventListener('pointerup', releaseAction);
        button.addEventListener('pointercancel', releaseAction);
        button.addEventListener('lostpointercapture', releaseAction);
    });
}

function loadBestScore() {
    try { return Math.max(0, Number(localStorage.getItem(GAME_DATA.storageKeys.bestScore)) || 0); }
    catch (error) { return 0; }
}

function saveBestScore() {
    if (score <= bestScore) return;
    bestScore = score;
    try { localStorage.setItem(GAME_DATA.storageKeys.bestScore, String(bestScore)); } catch (error) {}
    document.getElementById('best-score').textContent = bestScore.toLocaleString();
}

function drawUpgradeChoices() {
    const container = document.getElementById('upgrade-choices');
    upgradeChoices = [...GAME_DATA.upgrades]
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);
    container.replaceChildren(...upgradeChoices.map((upgrade, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'upgrade-choice';
        button.innerHTML = `<span class="upgrade-key">${index + 1} · CORE ${upgrade.icon}</span><strong></strong><span></span>`;
        button.querySelector('strong').textContent = upgrade.title;
        button.querySelectorAll('span')[1].textContent = upgrade.description;
        button.addEventListener('click', () => selectUpgrade(index));
        return button;
    }));
    document.getElementById('levelup-panel').classList.add('active');
    levelUpPending = true;
    isFiring = false;
}

function queueLevelUp() {
    upgradeQueue.push(true);
    if (!levelUpPending) showNextUpgrade();
}

function showNextUpgrade() {
    if (upgradeQueue.length === 0 || player.health <= 0) {
        levelUpPending = false;
        document.getElementById('levelup-panel').classList.remove('active');
        return;
    }
    upgradeQueue.shift();
    drawUpgradeChoices();
}

function selectUpgrade(index) {
    if (!levelUpPending || !upgradeChoices[index]) return;
    applyUpgrade(upgradeChoices[index].id);
    player.level++;
    document.getElementById('player-level').textContent = player.level;
    document.getElementById('stat-boost-text').textContent = `火力 +${Math.round((player.damageMult - 1) * 100)}% | 機動 ${Math.round((player.baseSpeed / 50) * 100)}%`;
    updateHealthUI();
    playSfx('upgrade');
    createExplosion(camera.position.clone().add(new THREE.Vector3(0, 0, -15).applyQuaternion(camera.quaternion)), 0x00ffcc, 8);
    levelUpPending = false;
    document.getElementById('levelup-panel').classList.remove('active');
    if (upgradeQueue.length) showNextUpgrade();
}

function applyUpgrade(id) {
    if (id === 'damage') player.damageMult *= 1.18;
    if (id === 'hull') { player.maxHealth += 30; player.health = player.maxHealth; }
    if (id === 'agility') { player.baseSpeed *= 1.12; player.dashSpeed *= 1.12; }
    if (id === 'cooldown') {
        player.cooldownMult *= 0.85;
        player.skillCooldown *= 0.85;
        player.railgunCd *= 0.85;
        player.skillCdTimer = Math.min(player.skillCdTimer, player.skillCooldown);
        player.railgunTimer = Math.min(player.railgunTimer, player.railgunCd);
    }
    if (id === 'armor') player.damageReduction = Math.min(0.48, player.damageReduction + 0.08);
    if (id === 'guidance') { player.guidanceMult *= 1.25; player.lockRangeMult *= 1.2; player.lockAngleBonus = Math.min(0.1, player.lockAngleBonus + 0.015); }
}

function buildEnvironment() {
    scene.add(new THREE.AmbientLight(0x829dff, 0.22));
    const sun = new THREE.DirectionalLight(0x46baff, 0.75); sun.position.set(200, 500, 200); scene.add(sun);
    const underLight = new THREE.DirectionalLight(0xff347a, 0.2); underLight.position.set(-200, -100, -200); scene.add(underLight);

    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(CONFIG.arenaSize * 2.2, CONFIG.arenaSize * 2.2),
        new THREE.MeshBasicMaterial({ color: 0x030713, side: THREE.DoubleSide })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.35;
    scene.add(ground);

    const floorRingMaterials = [
        new THREE.MeshBasicMaterial({ color: 0x00bfff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }),
        new THREE.MeshBasicMaterial({ color: 0xff267a, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }),
        new THREE.MeshBasicMaterial({ color: 0x216bff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false })
    ];
    [90, 180, 330, 500].forEach((radius, index) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, index === 0 ? 1.4 : 0.8, 6, 128), floorRingMaterials[index % floorRingMaterials.length]);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.025 + index * 0.006;
        scene.add(ring);
        if (index > 1) dynamicProps.push({ mesh: ring, rot: new THREE.Vector3(0, index % 2 ? 0.00008 : -0.00008, 0) });
    });

    const floorMarks = [];
    for (let i = 0; i < 24; i++) {
        const angle = (i / 24) * Math.PI * 2;
        const innerRadius = i % 3 === 0 ? 65 : 90;
        const outerRadius = i % 3 === 0 ? 575 : 520;
        floorMarks.push(
            Math.cos(angle) * innerRadius, 0.045, Math.sin(angle) * innerRadius,
            Math.cos(angle) * outerRadius, 0.045, Math.sin(angle) * outerRadius
        );
    }
    const floorMarkGeometry = new THREE.BufferGeometry();
    floorMarkGeometry.setAttribute('position', new THREE.Float32BufferAttribute(floorMarks, 3));
    scene.add(new THREE.LineSegments(floorMarkGeometry, new THREE.LineBasicMaterial({ color: 0x2498c2, transparent: true, opacity: 0.3 })));

    const gridMat = new THREE.LineBasicMaterial({ color: 0x004466, transparent: true, opacity: 0.5 });
    const gridGeo = new THREE.BufferGeometry();
    const gridPts = []; const size = CONFIG.arenaSize * 2; const step = 40;
    for (let i = -size; i <= size; i += step) { gridPts.push(-size, 0, i, size, 0, i); gridPts.push(i, 0, -size, i, 0, size); }
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
    scene.add(new THREE.LineSegments(gridGeo, gridMat));

    const wallGeo = new THREE.BoxGeometry(CONFIG.arenaSize * 2, CONFIG.ceiling * 2, 4);
    const wallMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, wireframe: true, transparent: true, opacity: 0.055 });
    const w1 = new THREE.Mesh(wallGeo, wallMat); w1.position.set(0, CONFIG.ceiling/2, -CONFIG.arenaSize);
    const w2 = new THREE.Mesh(wallGeo, wallMat); w2.position.set(0, CONFIG.ceiling/2, CONFIG.arenaSize);
    const w3 = new THREE.Mesh(wallGeo, wallMat); w3.position.set(-CONFIG.arenaSize, CONFIG.ceiling/2, 0); w3.rotation.y = Math.PI/2;
    const w4 = new THREE.Mesh(wallGeo, wallMat); w4.position.set(CONFIG.arenaSize, CONFIG.ceiling/2, 0); w4.rotation.y = Math.PI/2;
    scene.add(w1); scene.add(w2); scene.add(w3); scene.add(w4);

    const beaconColors = [0x00d9ff, 0xff347a, 0x58ffbd, 0xffc857];
    const beaconShaft = new THREE.CylinderGeometry(3, 8, 120, 6);
    const beaconRing = new THREE.TorusGeometry(11, 0.8, 6, 24);
    const beaconCore = new THREE.SphereGeometry(4, 8, 8);
    const beaconPositions = [
        [0, -CONFIG.arenaSize - 18], [0, CONFIG.arenaSize + 18],
        [-CONFIG.arenaSize - 18, 0], [CONFIG.arenaSize + 18, 0]
    ];
    beaconPositions.forEach((position, index) => {
        const color = beaconColors[index];
        const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72 });
        const glowMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
        const beacon = new THREE.Group();
        const shaft = new THREE.Mesh(beaconShaft, material);
        shaft.position.y = 60;
        beacon.add(shaft);
        const collar = new THREE.Mesh(beaconRing, glowMaterial);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 91;
        beacon.add(collar);
        const core = new THREE.Mesh(beaconCore, glowMaterial);
        core.position.y = 123;
        beacon.add(core);
        beacon.position.set(position[0], 0, position[1]);
        scene.add(beacon);
    });

    const starCount = 1400;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
        const index = i * 3;
        const angle = Math.random() * Math.PI * 2;
        const radius = 1200 + Math.random() * 1200;
        starPositions[index] = Math.cos(angle) * radius;
        starPositions[index + 1] = 420 + Math.random() * 1500;
        starPositions[index + 2] = Math.sin(angle) * radius;
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xa9d8ff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.72, fog: false })));

    const moon = new THREE.Group();
    const moonBody = new THREE.Mesh(new THREE.SphereGeometry(190, 24, 16), new THREE.MeshBasicMaterial({ color: 0x152344, fog: false }));
    const moonHalo = new THREE.Mesh(new THREE.SphereGeometry(235, 20, 14), new THREE.MeshBasicMaterial({ color: 0x1676b8, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const moonRing = new THREE.Mesh(new THREE.TorusGeometry(245, 2.2, 6, 96), new THREE.MeshBasicMaterial({ color: 0x4dcaff, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, fog: false }));
    moonRing.rotation.x = Math.PI / 2.7;
    moon.add(moonHalo); moon.add(moonBody); moon.add(moonRing);
    moon.position.set(-1150, 930, -1550);
    scene.add(moon);

    const buildingMat = new THREE.MeshPhongMaterial({ color: 0x030305, emissive: 0x000510, flatShading: true });
    const accentMat = new THREE.LineBasicMaterial({ color: 0x00aaff, opacity: 0.15, transparent: true });
    const windowGeo = new THREE.PlaneGeometry(1, 1);
    const windowMats = [
        new THREE.MeshBasicMaterial({ color: 0x00caff, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
        new THREE.MeshBasicMaterial({ color: 0xff347a, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    ];
    const mapSegments = 12; const segSize = (CONFIG.arenaSize * 2) / mapSegments;
    const buildingTransforms = [];
    const windowTransforms = [[], []];

    for (let x = 0; x < mapSegments; x++) {
        for (let z = 0; z < mapSegments; z++) {
            if (Math.random() < 0.6) continue;
            const mid = mapSegments / 2; if (Math.abs(x - mid) < 2 && Math.abs(z - mid) < 2) continue;

            const isAerial = Math.random() > 0.5;
            const width = 20 + Math.random() * 50, depth = 20 + Math.random() * 50;
            const height = isAerial ? 10 + Math.random() * 20 : 60 + Math.random() * 200;
            
            const px = -CONFIG.arenaSize + (x * segSize) + (Math.random() * segSize);
            const pz = -CONFIG.arenaSize + (z * segSize) + (Math.random() * segSize);
            const py = isAerial ? 100 + Math.random() * 120 : height / 2;

            scratch.buildingPosition.set(px, py, pz);
            scratch.buildingScale.set(width, height, depth);
            const buildingMatrix = scratch.buildingMatrix.compose(scratch.buildingPosition, scratch.buildingQuaternion, scratch.buildingScale).clone();
            buildingTransforms.push(buildingMatrix);
            if (!isAerial && height > 75) {
                const windowMaterialIndex = Math.random() < 0.72 ? 0 : 1;
                for (let strip = 0; strip < 2; strip++) {
                    scratch.buildingPosition.set(px + (strip === 0 ? -1 : 1) * width * 0.22, py, pz + depth / 2 + 0.06);
                    scratch.buildingScale.set(1.4, Math.min(height * 0.68, 145), 1);
                    windowTransforms[windowMaterialIndex].push(scratch.buildingMatrix.compose(scratch.buildingPosition, scratch.buildingQuaternion, scratch.buildingScale).clone());
                }
            }

            const obstacleSize = scratch.buildingScale.set(width, height, depth);
            obstacles.push({
                position: new THREE.Vector3(px, py, pz),
                geometry: { parameters: { height } },
                userData: { box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(px, py, pz), obstacleSize) }
            });
        }
    }

    if (buildingTransforms.length > 0) {
        const buildingUnitGeometry = new THREE.BoxGeometry(1, 1, 1);
        const buildingMesh = new THREE.InstancedMesh(buildingUnitGeometry, buildingMat, buildingTransforms.length);
        buildingTransforms.forEach((matrix, index) => buildingMesh.setMatrixAt(index, matrix));
        buildingMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
        prepareInstancedMesh(buildingMesh);
        scene.add(buildingMesh);

        const unitEdges = new THREE.EdgesGeometry(buildingUnitGeometry);
        const edgePositions = unitEdges.getAttribute('position');
        const mergedEdgePositions = new Float32Array(buildingTransforms.length * edgePositions.count * 3);
        const edgeVertex = new THREE.Vector3();
        let edgeOffset = 0;
        buildingTransforms.forEach(matrix => {
            for (let vertexIndex = 0; vertexIndex < edgePositions.count; vertexIndex++) {
                edgeVertex.fromBufferAttribute(edgePositions, vertexIndex).applyMatrix4(matrix);
                mergedEdgePositions[edgeOffset++] = edgeVertex.x;
                mergedEdgePositions[edgeOffset++] = edgeVertex.y;
                mergedEdgePositions[edgeOffset++] = edgeVertex.z;
            }
        });
        const mergedEdges = new THREE.BufferGeometry();
        mergedEdges.setAttribute('position', new THREE.BufferAttribute(mergedEdgePositions, 3));
        scene.add(new THREE.LineSegments(mergedEdges, accentMat));
        unitEdges.dispose();

        windowTransforms.forEach((transforms, materialIndex) => {
            if (transforms.length === 0) return;
            const windowMesh = new THREE.InstancedMesh(windowGeo, windowMats[materialIndex], transforms.length);
            transforms.forEach((matrix, index) => windowMesh.setMatrixAt(index, matrix));
            windowMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
            prepareInstancedMesh(windowMesh);
            scene.add(windowMesh);
        });
    }
    buildObstacleSpatialIndex();

    for(let i=0; i<10; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(80 + Math.random() * 100, 4, 16, 64), new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.05, wireframe: true }));
        ring.position.set((Math.random()-0.5)*CONFIG.arenaSize*1.5, 100 + Math.random()*150, (Math.random()-0.5)*CONFIG.arenaSize*1.5);
        ring.rotation.set(Math.random()*Math.PI, Math.random()*Math.PI, 0);
        scene.add(ring);
        dynamicProps.push({ mesh: ring, rot: new THREE.Vector3((Math.random()-0.5)*0.01, (Math.random()-0.5)*0.01, (Math.random()-0.5)*0.01) });
    }

    const dustGeo = new THREE.BufferGeometry(); const dustCount = 2500; const dustPos = new Float32Array(dustCount * 3);
    for(let i=0; i<dustCount * 3; i+=3) {
        dustPos[i] = (Math.random()-0.5)*CONFIG.arenaSize*2.5; dustPos[i+1] = Math.random() * CONFIG.ceiling; dustPos[i+2] = (Math.random()-0.5)*CONFIG.arenaSize*2.5;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0x00aaff, size: 1.5, transparent: true, opacity: 0.3 })));
}

function obstacleCellKey(x, z) {
    return `${x},${z}`;
}

function buildObstacleSpatialIndex() {
    obstacleSpatialIndex.clear();
    const cellSize = CONFIG.obstacleCellSize;
    for (const obstacle of obstacles) {
        const box = obstacle.userData.box;
        const minX = Math.floor(box.min.x / cellSize), maxX = Math.floor(box.max.x / cellSize);
        const minZ = Math.floor(box.min.z / cellSize), maxZ = Math.floor(box.max.z / cellSize);
        for (let x = minX; x <= maxX; x++) {
            for (let z = minZ; z <= maxZ; z++) {
                const key = obstacleCellKey(x, z);
                if (!obstacleSpatialIndex.has(key)) obstacleSpatialIndex.set(key, []);
                obstacleSpatialIndex.get(key).push(obstacle);
            }
        }
    }
}

function getObstacleCandidates(start, end, padding = 0) {
    const candidates = scratch.obstacleCandidates;
    const seen = scratch.obstacleCandidateSet;
    candidates.length = 0;
    seen.clear();

    const cellSize = CONFIG.obstacleCellSize;
    const minX = Math.floor((Math.min(start.x, end.x) - padding) / cellSize);
    const maxX = Math.floor((Math.max(start.x, end.x) + padding) / cellSize);
    const minZ = Math.floor((Math.min(start.z, end.z) - padding) / cellSize);
    const maxZ = Math.floor((Math.max(start.z, end.z) + padding) / cellSize);
    for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
            const bucket = obstacleSpatialIndex.get(obstacleCellKey(x, z));
            if (!bucket) continue;
            for (const obstacle of bucket) {
                if (seen.has(obstacle)) continue;
                seen.add(obstacle);
                candidates.push(obstacle);
            }
        }
    }
    return candidates;
}

function getNearestObstacleHitDistance(start, end, radius = 0, outHitPoint = null) {
    const segment = scratch.obstacleSegment.subVectors(end, start);
    const length = segment.length();
    if (length <= 1e-6) return Infinity;

    const ray = scratch.lineRay;
    ray.origin.copy(start);
    ray.direction.copy(segment).multiplyScalar(1 / length);
    let nearest = Infinity;
    const candidates = getObstacleCandidates(start, end, radius);
    for (const obstacle of candidates) {
        const bounds = scratch.obstacleBounds.copy(obstacle.userData.box);
        if (radius > 0) bounds.expandByScalar(radius);
        if (bounds.containsPoint(start)) {
            if (outHitPoint) outHitPoint.copy(start);
            return 0;
        }
        const hitPoint = ray.intersectBox(bounds, scratch.obstacleHitPoint);
        if (!hitPoint) continue;
        const distance = hitPoint.distanceTo(start);
        if (distance <= length && distance < nearest) {
            nearest = distance;
            if (outHitPoint) outHitPoint.copy(hitPoint);
        }
    }
    return nearest;
}

function findMissileCollision(start, end, targets) {
    const segment = scratch.missileSegment.subVectors(end, start);
    const segmentLengthSq = segment.lengthSq();
    const segmentLength = Math.sqrt(segmentLengthSq);
    scratch.missileHitTarget = null;
    if (segmentLength <= 1e-6) return null;

    const blockerDistance = getNearestObstacleHitDistance(start, end, 1.2, scratch.obstacleImpact);
    let nearestTargetDistance = Infinity;
    const targetPosition = scratch.targetPosition;
    const closestPoint = scratch.missileClosest;
    for (let index = 0; index < targets.length; index++) {
        const target = targets[index];
        if (!target || !target.userData || target.userData.health <= 0) continue;
        targetPosition.copy(target.position);
        if (target.userData.head) targetPosition.y += 6;

        const projection = scratch.missileOffset.subVectors(targetPosition, start).dot(segment) / segmentLengthSq;
        const amount = Math.max(0, Math.min(1, projection));
        closestPoint.copy(start).addScaledVector(segment, amount);
        const hitRadius = getTargetHitRadius(target);
        if (closestPoint.distanceToSquared(targetPosition) <= hitRadius * hitRadius) {
            const hitDistance = amount * segmentLength;
            if (hitDistance < nearestTargetDistance) {
                nearestTargetDistance = hitDistance;
                scratch.missileHitTarget = target;
                scratch.missileImpact.copy(closestPoint);
            }
        }
    }

    if (scratch.missileHitTarget && nearestTargetDistance < blockerDistance) return 'target';
    if (blockerDistance <= segmentLength) {
        scratch.missileImpact.copy(scratch.obstacleImpact);
        return 'obstacle';
    }
    return null;
}

function getTargetHitRadius(target) {
    if (target.userData.head) return 6;
    if (target.userData.isBoss) return 14;
    if (target.userData.type === 'HEAVY') return 6;
    if (target.userData.type === 'SNIPER') return 5;
    return 4;
}

function createEnemyRecord(typeKey) {
    const isHeavy = typeKey === 'HEAVY';
    const isBoss = typeKey === 'BOSS';
    const specs = DRONE_TYPES[typeKey];
    const drone = new THREE.Group();
    const body = new THREE.Mesh(
        getSharedRenderAsset(`${typeKey}-body-geometry`, () => isBoss ? new THREE.IcosahedronGeometry(6.5, 1) : (isHeavy ? new THREE.IcosahedronGeometry(4.5, 0) : new THREE.OctahedronGeometry(typeKey === 'SNIPER' ? 3 : 2.5, 0))),
        new THREE.MeshPhongMaterial({ color: 0x1a0505, emissive: 0x3a0000, flatShading: true })
    );
    const eye = new THREE.Mesh(
        getSharedRenderAsset('drone-eye-geometry', () => new THREE.BoxGeometry(2, 1, 2)),
        new THREE.MeshBasicMaterial({ color: specs.color })
    );
    eye.position.z = isBoss ? 6 : (isHeavy ? 3 : (typeKey === 'SNIPER' ? 2.2 : 1.8));

    const ringGroup = new THREE.Group();
    const innerRadius = isBoss ? 15 : (isHeavy ? 8 : (typeKey === 'SNIPER' ? 5.8 : 4.5));
    const outerRadius = isBoss ? 11 : (isHeavy ? 6 : (typeKey === 'SNIPER' ? 4.4 : 3.5));
    const r1 = new THREE.Mesh(
        getSharedRenderAsset(`${typeKey}-ring-geometry-outer`, () => new THREE.TorusGeometry(outerRadius, isBoss ? 0.5 : 0.2, 4, 16)),
        new THREE.MeshBasicMaterial({ color: specs.color, blending: THREE.AdditiveBlending })
    );
    const r2 = new THREE.Mesh(
        getSharedRenderAsset(`${typeKey}-ring-geometry-inner`, () => new THREE.TorusGeometry(innerRadius, isBoss ? 0.28 : 0.1, 4, 16)),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending })
    );
    r1.rotation.x = Math.PI / 2;
    r2.rotation.x = Math.PI / 2;
    ringGroup.add(r1, r2);
    drone.add(body, eye, ringGroup);
    drone.userData.poolType = typeKey;
    drone.userData.body = body;
    drone.userData.ringMesh = ringGroup;
    return drone;
}

function spawnEnemy(typeOverride = null) {
    const typeKey = typeOverride || chooseEnemyArchetype();
    const specs = DRONE_TYPES[typeKey];
    if (!enemyPools.has(typeKey)) enemyPools.set(typeKey, []);
    const pool = enemyPools.get(typeKey);
    const drone = pool.pop() || createEnemyRecord(typeKey);
    drone.visible = true;
    drone.children[0].material.emissive.setHex(0x3a0000);
    const health = typeKey === 'BOSS' ? specs.health + Math.max(0, waveNumber - 3) * 260 : specs.health;
    drone.userData = {
        poolType: typeKey, type: typeKey, specs, health, maxHealth: health, isBoss: typeKey === 'BOSS', ringMesh: drone.children[2],
        body: drone.children[0], lastFire: Math.random() * 2,
        targetY: specs.yRange[0] + Math.random() * (specs.yRange[1] - specs.yRange[0]),
        yChangeTimer: 0, orbitAngle: Math.random() * Math.PI * 2, orbitDir: Math.random() < 0.5 ? 1 : -1
    };
    drone.position.set((Math.random() - 0.5) * CONFIG.arenaSize * 1.5, specs.yRange[1] + 30, (Math.random() - 0.5) * CONFIG.arenaSize * 1.5);
    drone.rotation.set(0, 0, 0);
    drone.userData.ringMesh.rotation.set(0, 0, 0);
    scene.add(drone);
    enemies.push(drone);
}

function chooseEnemyArchetype() {
    const roll = Math.random();
    if (waveNumber >= 2 && roll < Math.min(0.2, 0.08 + waveNumber * 0.015)) return 'SNIPER';
    if (roll < 0.28) return 'HEAVY';
    return 'ASSAULT';
}

function setWaveMessage(message) {
    const display = document.getElementById('wave-info');
    if (display.textContent !== message) display.textContent = message;
}

function beginNextWave() {
    waveNumber++;
    waveHasBoss = waveNumber % 3 === 0;
    waveBossSpawned = false;
    waveSpawnRemaining = Math.min(12, 3 + waveNumber * 2);
    waveSpawnTimer = 0.35;
    waveState = 'spawning';
    setWaveMessage(`第 ${waveNumber} 波 · 敵機接近`);
    playSfx('wave');
}

function updateBossHealth() {
    const boss = enemies.find(enemy => enemy.userData && enemy.userData.isBoss && enemy.userData.health > 0);
    const panel = document.getElementById('boss-health');
    panel.classList.toggle('active', Boolean(boss));
    if (!boss) return;
    const ratio = Math.max(0, Math.min(1, boss.userData.health / boss.userData.maxHealth));
    document.getElementById('boss-health-fill').style.width = `${ratio * 100}%`;
}

function completeWave() {
    score += waveNumber * 250;
    document.getElementById('score').textContent = score;
    waveState = 'intermission';
    waveCountdown = 4.5;
    setWaveMessage(`第 ${waveNumber} 波完成 · 獎勵 ${waveNumber * 250} 分`);
    playSfx('waveClear');
}

function updateWave(delta) {
    if (waveState === 'intermission') {
        waveCountdown -= delta;
        if (waveCountdown <= 0) beginNextWave();
    } else if (waveState === 'spawning') {
        waveSpawnTimer -= delta;
        if (waveSpawnRemaining > 0 && enemies.length < CONFIG.enemyCap && waveSpawnTimer <= 0) {
            spawnEnemy();
            waveSpawnRemaining--;
            waveSpawnTimer = Math.max(0.55, 1.2 - waveNumber * 0.025) * (0.85 + Math.random() * 0.3);
        }
        if (waveSpawnRemaining === 0) {
            waveState = 'combat';
            setWaveMessage(`第 ${waveNumber} 波 · 清除剩餘敵機`);
        }
    } else if (waveState === 'combat' && enemies.length === 0) {
        if (waveHasBoss && !waveBossSpawned) {
            waveBossSpawned = true;
            spawnEnemy('BOSS');
            waveState = 'boss';
            setWaveMessage(`第 ${waveNumber} 波 · Boss 接近`);
            playSfx('boss');
        } else {
            completeWave();
        }
    } else if (waveState === 'boss' && enemies.length === 0) {
        completeWave();
    }

    bossUiTimer -= delta;
    if (bossUiTimer <= 0) {
        updateBossHealth();
        bossUiTimer = 0.1;
    }
}

function releaseEnemy(enemy) {
    if (enemy.parent) enemy.parent.remove(enemy);
    enemy.visible = false;
    if (enemy.userData.body && enemy.userData.body.material) enemy.userData.body.material.emissive.setHex(0x3a0000);
    enemy.userData.health = 0;
    if (lockedTarget === enemy) lockedTarget = null;
    missiles.forEach(missile => { if (missile.target === enemy) missile.target = null; });
    const typeKey = enemy.userData.poolType;
    const pool = enemyPools.get(typeKey);
    if (pool && pool.length < CONFIG.enemyCap) pool.push(enemy);
    else removeAndDispose(enemy);
}

function spawnTurret() {
    const turret = turretPool.pop() || new THREE.Group();
    let head = turret.userData.head;
    if (!head) {
        const baseGroup = new THREE.Group();
        const baseMat = getSharedRenderAsset('turret-base-material', () => new THREE.MeshPhongMaterial({ color: 0x111111, flatShading: true }));
        baseGroup.add(new THREE.Mesh(
            getSharedRenderAsset('turret-base-geometry', () => new THREE.CylinderGeometry(6, 8, 4, 12)), baseMat
        ).translateY(2));
        for (let i = 0; i < 4; i++) {
            const leg = new THREE.Mesh(getSharedRenderAsset('turret-leg-geometry', () => new THREE.BoxGeometry(4, 4, 12)), baseMat);
            const angle = (i * Math.PI) / 2;
            leg.position.set(Math.cos(angle) * 7, 2, Math.sin(angle) * 7);
            leg.lookAt(new THREE.Vector3(0, 2, 0));
            baseGroup.add(leg);
        }

        head = new THREE.Group();
        head.position.y = 6;
        head.add(new THREE.Mesh(
            getSharedRenderAsset('turret-head-geometry', () => new THREE.BoxGeometry(7, 6, 8)),
            new THREE.MeshPhongMaterial({ color: 0x1a0505, emissive: 0x110000 })
        ));
        const eye = new THREE.Mesh(
            getSharedRenderAsset('turret-eye-geometry', () => new THREE.CylinderGeometry(2.5, 2.5, 1, 16).rotateX(Math.PI / 2)),
            getSharedRenderAsset('turret-eye-material', () => new THREE.MeshBasicMaterial({ color: 0xff003c }))
        );
        eye.position.set(0, 0, 4);
        head.add(eye);
        const barrelMat = getSharedRenderAsset('turret-barrel-material', () => new THREE.MeshPhongMaterial({ color: 0x333333 }));
        const barrelGeometry = getSharedRenderAsset('turret-barrel-geometry', () => new THREE.CylinderGeometry(0.8, 0.6, 12).rotateX(Math.PI / 2));
        const b1 = new THREE.Mesh(barrelGeometry, barrelMat); b1.position.set(-2, 0, 8); head.add(b1);
        const b2 = new THREE.Mesh(barrelGeometry, barrelMat); b2.position.set(2, 0, 8); head.add(b2);
        turret.add(baseGroup, head);
    }

    let py = 0, px = 0, pz = 0;
    if(Math.random() < 0.7 && obstacles.length > 0) {
        const obs = obstacles[Math.floor(Math.random() * obstacles.length)];
        px = obs.position.x; pz = obs.position.z; py = obs.position.y + obs.geometry.parameters.height/2; 
    } else {
        for(let attempts=0; attempts<15; attempts++) {
            px = (Math.random()-0.5)*CONFIG.arenaSize*1.6; pz = (Math.random()-0.5)*CONFIG.arenaSize*1.6;
            if(Math.abs(px) < 50 && Math.abs(pz) < 50) continue;
            if(obstacles.every(obs => Math.abs(obs.position.x - px) > 15 || Math.abs(obs.position.z - pz) > 15)) break;
        }
    }

    turret.position.set(px, py, pz);
    const warningLine = turret.userData.warningLine || null;
    turret.userData = { head, health: 500, state: 'AIM', timer: 0, warningLine, sightTimer: 0, canSeePlayer: false };
    turret.visible = true;
    head.rotation.set(0, 0, 0);
    head.children[0].material.emissive.setHex(0x110000);
    scene.add(turret); turrets.push(turret);
}

function releaseTurret(turret) {
    if (turret.userData.warningLine) turret.userData.warningLine.visible = false;
    if (turret.parent) turret.parent.remove(turret);
    turret.visible = false;
    turret.userData.health = 0;
    turret.userData.head.children[0].material.emissive.setHex(0x110000);
    if (lockedTarget === turret) lockedTarget = null;
    missiles.forEach(missile => { if (missile.target === turret) missile.target = null; });
    if (turretPool.length < CONFIG.turretCap) turretPool.push(turret);
    else {
        if (turret.userData.warningLine && !turret.userData.warningLine.parent) removeAndDispose(turret.userData.warningLine);
        removeAndDispose(turret);
    }
}

// ==========================================
// 武器與戰鬥系統 (Combat & Weapon Mechanics)
// ==========================================
function fireWeapon1() {
    // HOMING ORBS: 使用 Icosahedron 產生多面體能量球
    const weapon = WEAPONS[1];
    const centerAim = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const offset = new THREE.Vector3(fireSide * 2.5, -1.2, -1.0).applyQuaternion(camera.quaternion);
    const origin = camera.position.clone().add(offset);

    const dir = centerAim.clone();
    const shotTarget = lockedTarget && lockedTarget.userData && lockedTarget.userData.health > 0 ? lockedTarget : null;
    if (shotTarget) {
        getTargetAimPosition(shotTarget, scratch.targetPosition);
        dir.subVectors(scratch.targetPosition, origin).normalize();
    } else {
        const spread = 0.32;
        scratch.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
        scratch.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
        dir.addScaledVector(scratch.right, (Math.random() - 0.5) * spread);
        dir.addScaledVector(scratch.up, (Math.random() - 0.5) * spread).normalize();
    }

    const missile = acquireMissile('orb');
    missile.mesh.position.copy(origin);
    missile.mesh.quaternion.setFromUnitVectors(scratch.up.set(0, 0, 1), dir);
    missile.dir.copy(dir);
    missile.speed = 200;
    missile.damage = weapon.damage * player.damageMult;
    missile.life = 3.5;
    missile.isHoming = Boolean(shotTarget);
    missile.target = shotTarget;
    missile.reacquireTimer = 0;
    missile.color = weapon.color;
    missile.turnSpeed = 12;
    missile.timeOffset = Math.random() * 10;
    missile.wobbleFreq = 12 + Math.random() * 8;
    missile.wobbleAmp = shotTarget ? 3.5 : 0;
    missiles.push(missile);
    
    fireSide *= -1; camera.rotation.x += 0.003;
    pulseWeaponUI('slot-1');
    playSfx('fire');
}

function fireWeapon2() {
    if (player.railgunTimer > 0) return;
    player.railgunTimer = player.railgunCd;

    const centerAim = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const origin = camera.position.clone();

    createBeamVisual('railgun', origin, centerAim, 0.8);

    const allTargets = [...enemies, ...turrets];
    const beamHits = getBeamTargetHits(origin, centerAim, 1000, allTargets);
    const heavyHitLanded = beamHits.length > 0;
    const beamHitPosition = beamHits[0]?.point.clone() ?? null;
    beamHits.forEach(({ target }) => {
        if (!target.userData || target.userData.health <= 0) return;
        target.userData.health -= WEAPONS[2].damage * player.damageMult;
        if (target.userData.health <= 0) {
            if (target.userData.head) handleTurretDeath(target);
            else handleEnemyDeath(target);
        }
    });
    if (heavyHitLanded) showHitMarker();

    createBeamMuzzle(origin, WEAPONS[2].color);
    if (beamHitPosition) createBeamImpact(beamHitPosition, centerAim, WEAPONS[2].color);
    camera.rotation.x += 0.12; triggerScreenShake(30, 0.2);
    pulseWeaponUI('slot-2');
    if (heavyHitLanded) hitStopTimer = 0.05;
    playSfx('beam');
}

function getBeamTargetHits(origin, direction, range, targets) {
    const liveTargets = targets.filter(target => target && target.userData && target.userData.health > 0);
    const targetRoots = new Set(liveTargets);
    liveTargets.forEach(target => target.updateMatrixWorld(true));
    beamRaycaster.set(origin, direction);
    beamRaycaster.near = 0;
    beamRaycaster.far = range;

    const beamEnd = scratch.beamEnd.copy(origin).addScaledVector(direction, range);
    const blockingDistance = getNearestObstacleHitDistance(origin, beamEnd);
    const intersections = beamRaycaster.intersectObjects(liveTargets, true);
    const seenTargets = new Set();
    const targetHits = [];
    intersections.forEach(intersection => {
        if (intersection.distance >= blockingDistance) return;
        let target = intersection.object;
        while (target && !targetRoots.has(target)) target = target.parent;
        if (!target || seenTargets.has(target) || target.userData.health <= 0) return;
        seenTargets.add(target);
        targetHits.push({ target, point: intersection.point, distance: intersection.distance });
    });
    return targetHits;
}

function updateBeamReticle() {
    const crosshair = document.getElementById('crosshair');
    if (player.activeWeapon !== 2) {
        crosshair.classList.remove('beam-ready');
        return;
    }
    const direction = scratch.forward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    const hits = getBeamTargetHits(camera.position, direction, 1000, targetBuffer);
    crosshair.classList.toggle('beam-ready', hits.length > 0);
}

function getTargetAimPosition(target, out) {
    out.copy(target.position);
    if (target.userData && target.userData.head) out.y += 5;
    return out;
}

function useSupernova() {
    playSfx('skill');
    triggerSkillFlash();
    createParticles(camera.position, 0xffea00, 88, 0.42, { type: 'nova' });
    createExplosion(camera.position, 0xffea00, 5);
    const allTargets = [...enemies, ...turrets];
    for(let i=0; i<80; i++) {
        const missile = acquireMissile('nova');
        missile.dir.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        missile.mesh.position.copy(camera.position);
        missile.mesh.quaternion.setFromUnitVectors(scratch.up.set(0, 0, 1), missile.dir);
        missile.mesh.scale.setScalar(0.82 + Math.random() * 0.42);
        resetNovaTrail(missile);
        const target = allTargets.length > 0 ? allTargets[Math.floor(Math.random() * allTargets.length)] : null;
        missile.speed = 120 + Math.random() * 100;
        missile.damage = 120 * player.damageMult;
        missile.life = 7;
        missile.isHoming = true;
        missile.target = target;
        missile.reacquireTimer = 0;
        missile.turnSpeed = 12;
        missile.timeOffset = Math.random() * 10;
        missile.wobbleFreq = 25;
        missile.wobbleAmp = 6;
        missiles.push(missile);
    }
    triggerScreenShake(50, 0.3);
}

function createEnemyBulletRecord(size) {
    const group = new THREE.Group();
    const sizeKey = String(size);
    group.add(new THREE.Mesh(
        getSharedRenderAsset(`enemy-bullet-core-geometry-${sizeKey}`, () => new THREE.CylinderGeometry(0, size*1.5, size*5, 6).rotateX(Math.PI/2)),
        getSharedRenderAsset('enemy-bullet-core-material', () => new THREE.MeshBasicMaterial({ color: 0xffffff }))
    ));
    group.add(new THREE.Mesh(
        getSharedRenderAsset(`enemy-bullet-glow-geometry-${sizeKey}`, () => new THREE.SphereGeometry(size*6, 12, 12)),
        getSharedRenderAsset('enemy-bullet-glow-material', () => new THREE.MeshBasicMaterial({ color: 0xff003c, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending }))
    ));
    group.add(new THREE.Line(
        getSharedRenderAsset('enemy-bullet-trail-geometry', () => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -14), new THREE.Vector3(0, 0, -2)])),
        getSharedRenderAsset('enemy-bullet-trail-material', () => new THREE.LineBasicMaterial({ color: 0xff174f, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending }))
    ));
    group.visible = false;
    return { mesh: group, dir: new THREE.Vector3(), speed: 0, life: 0, damage: 0, hitRadius: 0.5, poolKey: sizeKey };
}

function createEnemyBullet(origin, direction, speed, damage, size) {
    if (bullets.length >= ENEMY_BULLET_LIMIT) return false;

    const poolKey = String(size);
    if (!enemyBulletPools.has(poolKey)) enemyBulletPools.set(poolKey, []);
    const pool = enemyBulletPools.get(poolKey);
    const bullet = pool.pop() || createEnemyBulletRecord(size);
    bullet.dir.copy(direction).normalize();
    bullet.speed = speed;
    bullet.life = ENEMY_BULLET_LIFETIME;
    bullet.damage = damage;
    bullet.hitRadius = 0.5 + size * 0.5;
    bullet.mesh.scale.set(1, 1, 1);
    bullet.mesh.position.copy(origin).addScaledVector(bullet.dir, 6);
    bullet.mesh.quaternion.setFromUnitVectors(scratch.up.set(0, 0, 1), bullet.dir);
    bullet.mesh.visible = true;
    scene.add(bullet.mesh);
    bullets.push(bullet);
    return true;
}

function releaseEnemyBullet(bullet) {
    if (bullet.mesh.parent) bullet.mesh.parent.remove(bullet.mesh);
    bullet.mesh.visible = false;
    bullet.mesh.scale.set(1, 1, 1);
    bullet.life = 0;
    const pool = enemyBulletPools.get(bullet.poolKey);
    if (pool && pool.length < ENEMY_BULLET_POOL_LIMIT) pool.push(bullet);
    else removeAndDispose(bullet.mesh);
}

function enemyBulletHitsObstacle(start, end, radius) {
    return getNearestObstacleHitDistance(start, end, radius) <= start.distanceTo(end);
}

function enemyBulletHitsPlayer(start, direction, distance, radius) {
    const segment = scratch.bulletSegment.copy(direction).multiplyScalar(distance);
    const segmentLengthSq = segment.lengthSq();
    let amount = 0;
    if (segmentLengthSq > 1e-8) {
        const projection = scratch.bulletOffset.subVectors(camera.position, start).dot(segment) / segmentLengthSq;
        amount = Math.max(0, Math.min(1, projection));
    }
    const closest = scratch.bulletClosest.copy(start).addScaledVector(segment, amount);
    return closest.distanceToSquared(camera.position) <= (3.5 + radius) * (3.5 + radius);
}

function disposeObject3D(object) {
    const geometries = new Set();
    const materials = new Set();
    object.traverse(child => {
        if (child.geometry && !sharedRenderResources.has(child.geometry)) geometries.add(child.geometry);
        if (Array.isArray(child.material)) child.material.forEach(material => { if (!sharedRenderResources.has(material)) materials.add(material); });
        else if (child.material && !sharedRenderResources.has(child.material)) materials.add(child.material);
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
}

function removeAndDispose(object) {
    if (object.parent) object.parent.remove(object);
    disposeObject3D(object);
}

function releaseParticle(particle) {
    const mesh = particle.mesh;
    if (mesh.parent) mesh.parent.remove(mesh);
    mesh.visible = false;
    mesh.scale.set(1, 1, 1);
    const pool = particlePools.get(particle.poolKey);
    if (pool && pool.length < PARTICLE_POOL_LIMIT_PER_COLOR) pool.push(mesh);
}

// ==========================================
// 視覺回饋與特效系統 (Visual FX)
// ==========================================
function createParticles(position, color, count = 10, scale = 1, effect = null) {
    const available = Math.max(0, particleLimit - particles.length);
    const requestedCount = gameSettings.reduceMotion ? Math.ceil(count * 0.45) : count;
    const emitCount = Math.min(Math.floor(requestedCount), available);
    if (emitCount <= 0) return;

    const effectType = effect && effect.type ? effect.type : 'burst';
    const colorKey = (Number(color) >>> 0).toString(16);
    const poolKey = `burst-${colorKey}`;
    if (!particlePools.has(poolKey)) particlePools.set(poolKey, []);
    const pool = particlePools.get(poolKey);
    const geometry = getSharedRenderAsset('burst-particle-geometry', () => new THREE.CylinderGeometry(0.05, 0.05, 1.5, 4).rotateX(Math.PI/2));
    const material = getSharedRenderAsset(`burst-particle-material-${colorKey}`, () => new THREE.MeshBasicMaterial({ color: Number(color) >>> 0, blending: THREE.AdditiveBlending }));

    for(let i=0; i<emitCount; i++) {
        const mesh = pool.pop() || new THREE.Mesh(geometry, material);
        const velocity = mesh.userData.burstVelocity || (mesh.userData.burstVelocity = new THREE.Vector3());
        let life, gravity, drag, stretch;
        if (effectType === 'dash') {
            velocity.set(Math.random()-0.5, Math.random()-0.5, Math.random()-0.5);
            if (effect.direction) velocity.addScaledVector(effect.direction, -1.35);
            velocity.normalize().multiplyScalar(45 + Math.random() * 35);
            life = 0.18 + Math.random() * 0.15;
            gravity = 1;
            drag = 1.6;
            stretch = 2.5 + Math.random() * 1.5;
        } else if (effectType === 'thrust') {
            velocity.set((Math.random()-0.5) * 0.55, -1, (Math.random()-0.5) * 0.55).normalize();
            velocity.multiplyScalar(18 + Math.random() * 12);
            life = 0.3 + Math.random() * 0.24;
            gravity = 0;
            drag = 1.1;
            stretch = 2.8 + Math.random() * 1.2;
        } else if (effectType === 'nova') {
            velocity.set(Math.random()-0.5, Math.random()-0.5, Math.random()-0.5).normalize();
            velocity.multiplyScalar(55 + Math.random() * 80);
            life = 0.52 + Math.random() * 0.3;
            gravity = 1.5;
            drag = 0.2;
            stretch = 1.6 + Math.random() * 2.2;
        } else {
            velocity.set(Math.random()-0.5, Math.random()-0.5, Math.random()-0.5).normalize();
            velocity.multiplyScalar(20 + Math.random() * 40);
            life = 0.2 + Math.random() * 0.3;
            gravity = 30;
            drag = 0;
            stretch = 1.2 + Math.random() * 0.8;
        }
        const baseScale = scale * (0.7 + Math.random() * 0.6);
        mesh.position.copy(position);
        mesh.quaternion.setFromUnitVectors(scratch.forward.set(0, 0, 1), velocity);
        mesh.scale.set(baseScale, baseScale, baseScale * stretch);
        mesh.visible = true;
        scene.add(mesh);

        particles.push({ mesh, vel: velocity, life, maxLife: life, baseScale, gravity, drag, stretch, poolKey });
    }
}

function acquireTransientEffect(shape, color) {
    const colorKey = (Number(color) >>> 0).toString(16);
    const poolKey = `${shape}:${colorKey}`;
    if (!transientEffectPools.has(poolKey)) transientEffectPools.set(poolKey, []);
    const pool = transientEffectPools.get(poolKey);
    let mesh = pool.pop();
    if (!mesh) {
        const geometry = shape === 'ring'
            ? getSharedRenderAsset('transient-effect-ring-geometry', () => new THREE.TorusGeometry(1.6, 0.12, 6, 24))
            : getSharedRenderAsset('transient-effect-sphere-geometry', () => new THREE.SphereGeometry(1, 12, 8));
        const material = new THREE.MeshBasicMaterial({ color: Number(color) >>> 0, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
        mesh = new THREE.Mesh(geometry, material);
        mesh.userData.effectPoolKey = poolKey;
    }
    mesh.visible = true;
    mesh.scale.set(1, 1, 1);
    mesh.quaternion.identity();
    mesh.material.opacity = 1;
    scene.add(mesh);
    return mesh;
}

function createTransientExplosion(shape, position, color, life, maxScale, baseScale, options = {}) {
    const mesh = acquireTransientEffect(shape, color);
    mesh.position.copy(position);
    if (options.direction) mesh.quaternion.setFromUnitVectors(scratch.up.set(0, 0, 1), options.direction);
    if (options.randomRotation) mesh.quaternion.setFromEuler(new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, 0));
    explosions.push({ mesh, life, maxLife: life, maxScale, baseScale, type: shape, poolKey: mesh.userData.effectPoolKey });
    return mesh;
}

function releaseTransientExplosion(effect) {
    const mesh = effect.mesh;
    if (mesh.parent) mesh.parent.remove(mesh);
    mesh.visible = false;
    mesh.scale.set(1, 1, 1);
    mesh.quaternion.identity();
    if (effect.type === 'laser') {
        mesh.material.opacity = mesh.userData.baseOpacity;
        mesh.children.forEach(child => { child.material.opacity = child.userData.baseOpacity; });
        const beamPool = beamVisualPools.get(effect.poolKey);
        if (beamPool && beamPool.length < EXPLOSION_POOL_LIMIT) beamPool.push(mesh);
        else removeAndDispose(mesh);
        return;
    }
    mesh.material.opacity = 1;
    const pool = transientEffectPools.get(effect.poolKey);
    if (pool && pool.length < EXPLOSION_POOL_LIMIT) pool.push(mesh);
    else removeAndDispose(mesh);
}

function acquireBeamVisual(style) {
    const poolKey = `beam:${style}`;
    if (!beamVisualPools.has(poolKey)) beamVisualPools.set(poolKey, []);
    const pool = beamVisualPools.get(poolKey);
    let beam = pool.pop();
    if (!beam) {
        const isRailgun = style === 'railgun';
        const length = isRailgun ? 1000 : 500;
        const color = isRailgun ? WEAPONS[2].coreColor : 0xff003c;
        const baseOpacity = isRailgun ? 0.98 : 0.9;
        beam = new THREE.Mesh(
            getSharedRenderAsset(`${poolKey}-body-geometry`, () => new THREE.CylinderGeometry(isRailgun ? 3 : 4, isRailgun ? 3 : 4, length, isRailgun ? 16 : 12).rotateX(Math.PI / 2)),
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: baseOpacity, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        beam.userData.baseOpacity = baseOpacity;
        if (isRailgun) {
            beam.add(new THREE.Mesh(
                getSharedRenderAsset('railgun-glow-geometry', () => new THREE.CylinderGeometry(6, 6, 1000, 12).rotateX(Math.PI / 2)),
                new THREE.MeshBasicMaterial({ color: WEAPONS[2].color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
            ));
            beam.add(new THREE.Mesh(
                getSharedRenderAsset('railgun-white-core-geometry', () => new THREE.CylinderGeometry(0.8, 0.8, 1000, 8).rotateX(Math.PI / 2)),
                new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
            ));
            beam.children[0].userData.baseOpacity = 0.5;
            beam.children[1].userData.baseOpacity = 0.95;
        } else {
            beam.add(new THREE.Mesh(
                getSharedRenderAsset('turret-fire-beam-core-geometry', () => new THREE.CylinderGeometry(0.65, 0.65, 500, 8).rotateX(Math.PI / 2)),
                new THREE.MeshBasicMaterial({ color: 0xffe6eb, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
            ));
            beam.children[0].userData.baseOpacity = 0.95;
        }
        beam.userData.beamStyle = style;
    }
    beam.visible = true;
    beam.scale.set(1, 1, 1);
    beam.material.opacity = beam.userData.baseOpacity;
    beam.children.forEach(child => { child.material.opacity = child.userData.baseOpacity; });
    scene.add(beam);
    return beam;
}

function createBeamVisual(style, origin, direction, life, visibleLength = null) {
    const beam = acquireBeamVisual(style);
    const fullLength = style === 'railgun' ? 1000 : 500;
    const length = Math.max(0, Math.min(fullLength, visibleLength === null ? fullLength : visibleLength));
    beam.position.copy(origin).addScaledVector(direction, length / 2);
    beam.quaternion.setFromUnitVectors(scratch.up.set(0, 0, 1), direction);
    beam.scale.z = length / fullLength;
    explosions.push({ mesh: beam, life, maxLife: life, maxScale: 0.1, type: 'laser', poolKey: `beam:${style}` });
    return beam;
}

function createExplosion(position, color, scale = 1) {
    createParticles(position, color, 30, scale);
    createTransientExplosion('sphere', position, color, 0.5, scale * 4, scale * 3);
    createTransientExplosion('ring', position, 0xffffff, 0.4, scale * 8, scale * 1.25, { randomRotation: true });
}

function createProjectileImpact(position, color, scale = 1, direction = null) {
    createTransientExplosion('sphere', position, color, 0.2, 1.8, scale * 0.55);
    createTransientExplosion('ring', position, 0xffffff, 0.24, 2.8, scale * 0.55, { direction });
}

function createBeamMuzzle(position, color) {
    createTransientExplosion('sphere', position, color, 0.14, 2.2, 1.6);
}

function createBeamImpact(position, direction, color) {
    createTransientExplosion('ring', position, 0xffffff, 0.28, 3.5, 2, { direction });
    createTransientExplosion('sphere', position, color, 0.18, 2.4, 1);
}

function triggerScreenShake(intensity, duration) {
    if (gameSettings.reduceMotion) { screenShakeTime = 0; screenShakeIntensity = 0; return; }
    screenShakeIntensity = intensity; screenShakeTime = duration;
}

function showHitMarker() {
    const marker = document.getElementById('hit-marker');
    marker.style.opacity = '1'; marker.style.transform = 'translate(-50%, -50%) scale(1.3)';
    setTimeout(() => { marker.style.opacity = '0'; marker.style.transform = 'translate(-50%, -50%) scale(1.0)'; }, 100);
}

function pulseWeaponUI(slotId) {
    const slot = document.getElementById(slotId);
    slot.classList.remove('firing');
    void slot.offsetWidth;
    slot.classList.add('firing');
    setTimeout(() => slot.classList.remove('firing'), 180);
}

function triggerSkillFlash() {
    if (gameSettings.reduceMotion) return;
    const flash = document.getElementById('skill-flash');
    flash.classList.remove('active');
    void flash.offsetWidth;
    flash.classList.add('active');
}

function updateCooldownReadout(elementId, slotSelector, remaining) {
    const readout = document.getElementById(elementId);
    const ready = remaining <= 0;
    const label = ready ? '就緒' : `${Math.ceil(remaining * 10) / 10} 秒`;
    if (readout.textContent !== label) readout.textContent = label;
    readout.closest(slotSelector).classList.toggle('ready', ready);
}

// ==========================================
// 玩家輸入控制
// ==========================================
function setupInputs() {
    document.getElementById('start-btn').addEventListener('click', beginGameFromMenu);
    document.getElementById('restart-btn').addEventListener('click', () => { resetGame(); beginGameFromMenu(); });
    document.getElementById('pause-btn').addEventListener('click', pauseGame);
    document.addEventListener('pointerlockchange', () => setGameActive(document.pointerLockElement === document.body));
    document.addEventListener('mousemove', event => {
        if (!isGameActive || isTouchDevice || hitStopTimer > 0 || levelUpPending) return;
        applyCameraLook(event.movementX, event.movementY);
    });
    document.addEventListener('keydown', event => {
        if (levelUpPending) {
            if (/^Digit[123]$/.test(event.code)) { event.preventDefault(); selectUpgrade(Number(event.code.slice(-1)) - 1); }
            if (event.code === 'Space' || event.code === 'Escape') event.preventDefault();
            return;
        }
        if (!isGameActive) return;
        if (event.code === 'Space') { event.preventDefault(); keys.space = true; }
        if (event.code === 'KeyW') keys.w = true;
        if (event.code === 'KeyS') keys.s = true;
        if (event.code === 'KeyA') keys.a = true;
        if (event.code === 'KeyD') keys.d = true;
        if (event.code === 'KeyR' && player.skillCdTimer <= 0) { useSupernova(); player.skillCdTimer = player.skillCooldown; }
        if (event.code === 'ShiftLeft' && player.dashCdTimer <= 0 && !player.isDashing) startDash();
        if (event.code === 'Digit1') { player.activeWeapon = 1; updateWeaponUI(); }
        if (event.code === 'Digit2') { player.activeWeapon = 2; updateWeaponUI(); }
        if (event.code === 'KeyP') pauseGame();
    });
    document.addEventListener('keyup', event => {
        if (event.code === 'KeyW') keys.w = false;
        if (event.code === 'KeyS') keys.s = false;
        if (event.code === 'KeyA') keys.a = false;
        if (event.code === 'KeyD') keys.d = false;
        if (event.code === 'Space') keys.space = false;
    });
    document.addEventListener('mousedown', event => { if (isGameActive && !levelUpPending && event.button === 0) isFiring = true; });
    document.addEventListener('mouseup', event => { if (event.button === 0) isFiring = false; });
    window.addEventListener('blur', () => { isFiring = false; for (const key in keys) keys[key] = false; });
    ['mouse-sensitivity', 'field-of-view', 'audio-volume', 'reduce-motion'].forEach(id => {
        document.getElementById(id).addEventListener('input', () => applyGameSettings());
        document.getElementById(id).addEventListener('change', () => applyGameSettings());
    });
    document.getElementById('graphics-quality').addEventListener('change', () => applyRenderQuality());
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        applyRenderQuality(false);
    });
    document.addEventListener('wheel', event => {
        if (!isGameActive) return;
        player.activeWeapon = player.activeWeapon === 1 ? 2 : 1;
        updateWeaponUI();
    });
    setupTouchControls();
}

function startDash() {
    player.isDashing = true; player.dashTimer = player.dashDuration; player.dashCdTimer = player.dashCooldown;
    player.dashFxTimer = 0;
    const forward = Number(keys.w) - Number(keys.s) + touchInput.y;
    const right = Number(keys.d) - Number(keys.a) + touchInput.x;
    const dashForward = forward === 0 && right === 0 ? 1 : forward;
    player.dashDirection.set(right, 0, -dashForward).normalize().applyAxisAngle(scratch.up.set(0, 1, 0), camera.rotation.y);
    player.dashDirection.y = 0; player.dashDirection.normalize();
    const speedLines = document.getElementById('speed-lines');
    speedLines.style.opacity = gameSettings.reduceMotion ? '0' : '0.92';
    speedLines.classList.add('active');
    playSfx('dash');
}

function updateWeaponUI() {
    document.getElementById('slot-1').classList.toggle('active', player.activeWeapon === 1);
    document.getElementById('slot-2').classList.toggle('active', player.activeWeapon === 2);
    const crosshair = document.getElementById('crosshair');
    crosshair.classList.toggle('beam-mode', player.activeWeapon === 2);
    crosshair.classList.toggle('locked', player.activeWeapon === 1 && lockedTarget !== null);
    if (player.activeWeapon !== 2) crosshair.classList.remove('beam-ready');
}

// ==========================================
// 主遊戲邏輯迴圈
// ==========================================
function playerTouchesObstacle() {
    const playerBox = scratch.playerBox.setFromCenterAndSize(camera.position, scratch.playerBoxSize);
    const candidates = getObstacleCandidates(camera.position, camera.position, 2);
    for (let i = 0; i < candidates.length; i++) {
        const box = candidates[i].userData.box;
        if (box && box.intersectsBox(playerBox)) return true;
    }
    return false;
}

function updatePlayer(delta) {
    if(player.dashCdTimer > 0) player.dashCdTimer -= delta;
    if(player.skillCdTimer > 0) player.skillCdTimer -= delta;
    if(player.railgunTimer > 0) player.railgunTimer -= delta;
    cooldownUiTimer -= delta;
    if (cooldownUiTimer <= 0) {
        document.getElementById('dash-cd-bar').style.transform = `scaleY(${Math.max(0, player.dashCdTimer/player.dashCooldown)})`;
        document.getElementById('skill-cd-bar').style.transform = `scaleY(${Math.max(0, player.skillCdTimer/player.skillCooldown)})`;
        document.getElementById('railgun-cd-bar').style.transform = `scaleY(${Math.max(0, player.railgunTimer/player.railgunCd)})`;
        updateCooldownReadout('dash-status', '.skill-box', player.dashCdTimer);
        updateCooldownReadout('skill-status', '.skill-box', player.skillCdTimer);
        updateCooldownReadout('railgun-status', '.weapon-slot', player.railgunTimer);
        cooldownUiTimer = 0.05;
    }

    const movementDelta = scratch.movementDelta;
    movementDelta.set(0, 0, 0);

    if (player.isDashing) {
        player.dashTimer -= delta;
        player.dashFxTimer -= delta;
        movementDelta.copy(player.dashDirection).multiplyScalar(player.dashSpeed * delta);
        player.velocity.y = 0; 
        if (player.dashFxTimer <= 0) {
            const trailPosition = scratch.particleOrigin.copy(camera.position).addScaledVector(player.dashDirection, -4);
            trailPosition.y -= 0.7;
            createParticles(trailPosition, 0x66f5ff, 4, 0.45, { type: 'dash', direction: player.dashDirection });
            player.dashFxTimer = 0.035;
        }
        
        if (player.dashTimer <= 0) {
            player.isDashing = false; document.getElementById('speed-lines').style.opacity = '0';
            document.getElementById('speed-lines').classList.remove('active');
            player.moveVelocity.copy(player.dashDirection).multiplyScalar(player.baseSpeed * 0.6);
        }
    } else {
        if ((keys.space || touchInput.thrust) && camera.position.y < CONFIG.ceiling - 1) {
            player.velocity.y += 200 * delta; 
            player.thrustFxTimer -= delta;
            if (player.thrustFxTimer <= 0) {
                const plumePosition = scratch.particleOrigin.copy(camera.position);
                plumePosition.y = Math.max(0.6, camera.position.y - player.height + 1.2);
                createParticles(plumePosition, 0x00ffff, 2, 0.32, { type: 'thrust' });
                player.thrustFxTimer = 0.055;
            }
        }
        player.velocity.y -= player.gravity * delta;
        player.velocity.y = Math.max(-90, Math.min(70, player.velocity.y)); 

        const moveDir = scratch.move.set(Number(keys.d)-Number(keys.a) + touchInput.x, 0, Number(keys.s)-Number(keys.w) - touchInput.y).clampLength(0, 1);
        if (moveDir.lengthSq() > 0) moveDir.normalize();
        moveDir.applyAxisAngle(scratch.up.set(0, 1, 0), camera.rotation.y);
        const acceleration = moveDir.lengthSq() > 0 ? 14 : 18;
        player.moveVelocity.lerp(moveDir.multiplyScalar(player.baseSpeed), 1 - Math.exp(-acceleration * delta));
        movementDelta.copy(player.moveVelocity).multiplyScalar(delta);
    }

    if (!player.isDashing) camera.position.y += player.velocity.y * delta;
    const startX = camera.position.x;
    const startZ = camera.position.z;
    camera.position.x = Math.max(-CONFIG.arenaSize, Math.min(CONFIG.arenaSize, startX + movementDelta.x));
    if (playerTouchesObstacle()) camera.position.x = startX;
    camera.position.z = Math.max(-CONFIG.arenaSize, Math.min(CONFIG.arenaSize, startZ + movementDelta.z));
    if (playerTouchesObstacle()) camera.position.z = startZ;

    if (camera.position.y <= player.height) { camera.position.y = player.height; player.velocity.y = 0; }
    camera.position.y = Math.min(CONFIG.ceiling, camera.position.y);

    const strafe = Number(keys.d) - Number(keys.a) + touchInput.x;
    const targetLean = player.isDashing ? -strafe * 0.1 : -strafe * 0.035;
    player.cameraLean += (targetLean - player.cameraLean) * Math.min(1, delta * 7);
    camera.rotation.z = player.cameraLean;
}

function updateAutoLock() {
    const centerAim = scratch.forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    let currentLockScore = Infinity;

    if (lockedTarget) {
        if (!lockedTarget.userData || lockedTarget.userData.health <= 0) {
            lockedTarget = null;
        } else {
            getTargetAimPosition(lockedTarget, scratch.targetPosition);
            const lockedDirection = scratch.targetDirection.subVectors(scratch.targetPosition, camera.position).normalize();
            const lockedAngle = centerAim.angleTo(lockedDirection);
            const lockedDistance = camera.position.distanceTo(scratch.targetPosition);
            if (lockedAngle > AUTO_LOCK.retainAngle + player.lockAngleBonus || lockedDistance > AUTO_LOCK.retainRange * player.lockRangeMult || !checkLineOfSight(camera.position, scratch.targetPosition)) {
                lockedTarget = null;
            } else {
                currentLockScore = (lockedAngle / AUTO_LOCK.acquireAngle) * 0.72 + (lockedDistance / AUTO_LOCK.maxRange) * 0.28;
            }
        }
    }

    let bestTarget = null;
    let bestScore = Infinity;
    for (let index = 0; index < targetBuffer.length; index++) {
        const target = targetBuffer[index];
        if (!target || !target.userData || target.userData.health <= 0) continue;
        getTargetAimPosition(target, scratch.targetPosition);
        const distance = camera.position.distanceTo(scratch.targetPosition);
        if (distance >= AUTO_LOCK.maxRange * player.lockRangeMult) continue;

        const direction = scratch.targetDirection.subVectors(scratch.targetPosition, camera.position).normalize();
        const angle = centerAim.angleTo(direction);
        if (angle >= AUTO_LOCK.acquireAngle + player.lockAngleBonus || !checkLineOfSight(camera.position, scratch.targetPosition)) continue;
        const score = (angle / (AUTO_LOCK.acquireAngle + player.lockAngleBonus)) * 0.72 + (distance / (AUTO_LOCK.maxRange * player.lockRangeMult)) * 0.28;
        if (score < bestScore) { bestScore = score; bestTarget = target; }
    }
    if (bestTarget && (!lockedTarget || (bestTarget !== lockedTarget && bestScore + 0.16 < currentLockScore))) lockedTarget = bestTarget;
}

function updateCombat(delta, time) {
    if (isFiring) {
        if(player.activeWeapon === 1 && time - lastFireTime > WEAPONS[1].fireRate) { fireWeapon1(); lastFireTime = time; }
        else if(player.activeWeapon === 2) { fireWeapon2(); }
    }

    // --- 智慧輔助瞄準 (黏性鎖定 + UI 投影) ---
    targetBuffer.length = 0;
    for (let i = 0; i < enemies.length; i++) targetBuffer.push(enemies[i]);
    for (let i = 0; i < turrets.length; i++) targetBuffer.push(turrets[i]);
    autoLockTimer -= delta;
    if (autoLockTimer <= 0) {
        updateAutoLock();
        autoLockTimer = 0.08;
    }
    
    document.getElementById('crosshair').classList.toggle('locked', player.activeWeapon === 1 && lockedTarget !== null);

    // 更新 2D 追蹤框 (Target Box)
    const targetBox = document.getElementById('target-box');
    if (lockedTarget && player.activeWeapon === 1) {
        scratch.targetPosition.copy(lockedTarget.position);
        if (lockedTarget.userData.head) scratch.targetPosition.y += 5;
        const dist = camera.position.distanceTo(scratch.targetPosition);
        const vector = scratch.targetPosition.project(camera);
        
        // 確保在相機前方
        if (vector.z < 1) {
            const x = (vector.x * 0.5 + 0.5) * window.innerWidth;
            const y = (vector.y * -0.5 + 0.5) * window.innerHeight;
            targetBox.style.display = 'block';
            targetBox.style.left = `${x}px`;
            targetBox.style.top = `${y}px`;
            
            // 根據距離縮放框框
            const scale = Math.max(0.6, Math.min(1.5, 150 / dist));
            targetBox.style.transform = `translate(-50%, -50%) scale(${scale})`;
        } else {
            targetBox.style.display = 'none';
        }
    } else {
        targetBox.style.display = 'none';
    }

    dynamicProps.forEach(p => { p.mesh.rotation.x += p.rot.x; p.mesh.rotation.y += p.rot.y; p.mesh.rotation.z += p.rot.z; });

    // --- 玩家導彈更新 ---
    for (let i = missiles.length - 1; i >= 0; i--) {
        const m = missiles[i]; m.life -= delta; m.timeOffset += delta;
        
        if (m.isHoming) {
            let target = m.target;
            if (!target && m.kind === 'orb') {
                m.isHoming = false;
            } else if (target && (!target.userData || target.userData.health <= 0)) {
                target = null;
                m.target = null;
                if (m.kind === 'orb') m.isHoming = false;
            }
            m.reacquireTimer -= delta;
            if (m.isHoming && m.kind !== 'orb' && !target && m.reacquireTimer <= 0) {
                let newMinDist = Infinity;
                for (let targetIndex = 0; targetIndex < targetBuffer.length; targetIndex++) {
                    const e = targetBuffer[targetIndex];
                    if (!e || !e.userData || e.userData.health <= 0) continue;
                    scratch.targetPosition.copy(e.position);
                    if (e.userData.head) scratch.targetPosition.y += 5;
                    const d = m.mesh.position.distanceTo(scratch.targetPosition);
                    const towardTarget = scratch.targetDirection.subVectors(scratch.targetPosition, m.mesh.position).normalize();
                    if (d < newMinDist && m.dir.dot(towardTarget) > -0.2) { newMinDist = d; target = e; }
                }
                m.target = target;
                m.reacquireTimer = 0.18;
            }

            if (target) {
                scratch.targetPosition.copy(target.position);
                if (target.userData.head) scratch.targetPosition.y += 5;
                scratch.targetDirection.subVectors(scratch.targetPosition, m.mesh.position).normalize();
                m.dir.lerp(scratch.targetDirection, delta * m.turnSpeed * player.guidanceMult).normalize();
            }
        }

        const missileStart = scratch.missileStart.copy(m.mesh.position);
        m.mesh.position.addScaledVector(m.dir, m.speed * delta);
        m.mesh.quaternion.setFromUnitVectors(scratch.forward.set(0, 0, 1), m.dir);
        
        if(m.kind === 'orb' && m.halo) {
            m.halo.rotation.z += delta * 10;
            m.halo.rotation.x += delta * 5;
        }

        if(m.wobbleAmp) {
            const up = scratch.up.set(0, 1, 0).applyQuaternion(m.mesh.quaternion);
            const right = scratch.right.set(1, 0, 0).applyQuaternion(m.mesh.quaternion);
            const wobble = scratch.wobble.copy(up).multiplyScalar(Math.cos(m.timeOffset * m.wobbleFreq));
            wobble.addScaledVector(right, Math.sin(m.timeOffset * m.wobbleFreq));
            m.mesh.position.addScaledVector(wobble, m.wobbleAmp * delta * 15);
        }

        if (m.kind === 'nova') updateNovaVisuals(m, delta);

        const missileEnd = scratch.missileEnd.copy(m.mesh.position);
        const collisionType = findMissileCollision(missileStart, missileEnd, targetBuffer);
        let hit = collisionType !== null;
        if (collisionType === 'target') {
            const t = scratch.missileHitTarget;
            createProjectileImpact(scratch.missileImpact, m.color, 1.5, m.dir);
            showHitMarker();
            t.userData.health -= m.damage;

            const meshToFlash = t.userData.head ? t.userData.head.children[0] : t.children[0];
            if (meshToFlash && meshToFlash.material) {
                meshToFlash.material.emissive.setHex(0xffffff);
                setTimeout(() => { if(meshToFlash && t.userData && t.userData.health > 0 && meshToFlash.material) meshToFlash.material.emissive.setHex(t.userData.head ? 0x110000 : 0x3a0000); }, 50);
            }
            if (t.userData.health <= 0) { if(t.userData.head) handleTurretDeath(t); else handleEnemyDeath(t); }
        } else if (collisionType === 'obstacle') {
            createProjectileImpact(scratch.missileImpact, m.color, 0.85, m.dir);
        }

        if (hit || m.life <= 0) { releaseMissile(m); missiles.splice(i, 1); }
    }

    // --- 敵方子彈更新 ---
    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i]; b.life -= delta;
        const start = b.mesh.position;
        const travelDistance = b.speed * delta;
        const end = scratch.bulletEnd.copy(start).addScaledVector(b.dir, travelDistance);
        const hitObstacle = enemyBulletHitsObstacle(start, end, b.hitRadius);
        let hit = hitObstacle;

        if (!hit && !player.isDashing && enemyBulletHitsPlayer(start, b.dir, travelDistance, b.hitRadius)) {
            const impactPosition = scratch.bulletClosest.clone();
            hit = true;
            b.mesh.position.copy(end);
            takeDamage(b.damage, start);
            createProjectileImpact(impactPosition, 0xff003c, 1.5, b.dir);
            triggerScreenShake(30, 0.2);
        }

        b.mesh.position.copy(end);
        if (b.life < 0.3) b.mesh.scale.setScalar(Math.max(0.3, b.life / 0.3));

        if (hit || b.life <= 0) {
            releaseEnemyBullet(b);
            bullets.splice(i, 1);
        }
    }

    // --- 粒子與爆炸更新 ---
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]; p.life -= delta; 
        p.vel.y -= p.gravity * delta;
        if (p.drag > 0) p.vel.multiplyScalar(Math.exp(-p.drag * delta));
        p.mesh.position.addScaledVector(p.vel, delta);
        const lifeScale = p.baseScale * Math.max(0.08, p.life / p.maxLife);
        p.mesh.scale.set(lifeScale, lifeScale, lifeScale * p.stretch);
        if (p.vel.lengthSq() > 0.1) {
            scratch.targetDirection.copy(p.vel).normalize();
            p.mesh.quaternion.setFromUnitVectors(scratch.forward.set(0, 0, 1), scratch.targetDirection);
        }
        if (p.life <= 0) { releaseParticle(p); particles.splice(i, 1); }
    }
    
    for (let i = explosions.length - 1; i >= 0; i--) {
        const ex = explosions[i]; ex.life -= delta;
        const progress = 1 - (ex.life / ex.maxLife);
        
        if(ex.type === 'sphere') {
            ex.mesh.scale.setScalar((ex.baseScale || 1) * (1 + progress * ex.maxScale));
            ex.mesh.material.opacity = 1.0 * (1 - progress);
        } else if(ex.type === 'laser') {
            const beamFade = 1 - progress;
            const beamPulse = 0.88 + Math.sin(progress * Math.PI * 5) * 0.12;
            ex.mesh.scale.x = Math.max(0.01, (1 - progress*1.2) * beamPulse);
            ex.mesh.scale.y = Math.max(0.01, (1 - progress*1.2) * beamPulse);
            ex.mesh.material.opacity = ex.mesh.userData.baseOpacity * beamFade;
            ex.mesh.children.forEach(child => { child.material.opacity = child.userData.baseOpacity * beamFade; });
        } else if(ex.type === 'ring') {
            ex.mesh.scale.setScalar((ex.baseScale || 1) * (1 + progress * ex.maxScale));
            ex.mesh.material.opacity = 0.8 * (1 - progress);
        }
        
        if (ex.life <= 0) { releaseTransientExplosion(ex); explosions.splice(i, 1); }
    }

    // ================= 地電砲臺 AI =================
    if (turrets.length < CONFIG.turretCap) {
        turretSpawnTimer -= delta;
        if (turretSpawnTimer <= 0) {
            spawnTurret();
            turretSpawnTimer = Math.max(4.2, 7.5 - (player.level - 1) * 0.15) * (0.9 + Math.random() * 0.2);
        }
    } else {
        turretSpawnTimer = 2.5;
    }
    for (let turretIndex = 0; turretIndex < turrets.length; turretIndex++) {
        const t = turrets[turretIndex];
        if(!t || !t.userData || t.userData.health <= 0) continue;

        const dist = t.position.distanceTo(camera.position);
        const origin = scratch.targetPosition.copy(t.position);
        origin.y += 8;
        t.userData.sightTimer -= delta;
        if (t.userData.sightTimer <= 0) {
            t.userData.canSeePlayer = checkLineOfSight(origin, camera.position);
            t.userData.sightTimer = 0.1;
        }
        const canSee = t.userData.canSeePlayer;
        
        t.userData.timer += delta;
        
        if (t.userData.state === 'AIM') {
            const targetDir = scratch.targetDirection.subVectors(camera.position, origin).normalize();
            const currentDir = scratch.forward.set(0, 0, 1).applyQuaternion(t.userData.head.quaternion);
            currentDir.lerp(targetDir, delta * 5).normalize();
            t.userData.head.quaternion.setFromUnitVectors(scratch.up.set(0, 0, 1), currentDir);
            
            if (dist < 350 && canSee && t.userData.timer > 3.5) {
                t.userData.state = 'WARN'; t.userData.timer = 0;
                if (!t.userData.warningLine) {
                    const geo = getSharedRenderAsset('turret-warning-beam-geometry', () => new THREE.CylinderGeometry(0.3, 0.3, 500).rotateX(Math.PI / 2));
                    const mat = new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
                    t.userData.warningLine = new THREE.Mesh(geo, mat);
                    t.userData.warningLine.add(new THREE.Mesh(
                        getSharedRenderAsset('turret-warning-core-geometry', () => new THREE.CylinderGeometry(0.08, 0.08, 500, 6).rotateX(Math.PI / 2)),
                        new THREE.MeshBasicMaterial({ color: 0xffd9d9, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
                    ));
                    t.userData.warningLine.position.z = 250;
                }
                t.userData.warningLine.visible = true;
                t.userData.head.add(t.userData.warningLine);
            }
        } else if (t.userData.state === 'WARN') {
            if (t.userData.warningLine) {
                const pulse = 0.22 + (0.28 * (0.5 + 0.5 * Math.sin(t.userData.timer * 18)));
                t.userData.warningLine.material.opacity = pulse;
                t.userData.warningLine.children[0].material.opacity = 0.35 + pulse;
            }
            if(t.userData.timer < 0.6) t.userData.head.lookAt(camera.position); 
            if(t.userData.timer > 1.0) { 
                t.userData.state = 'FIRE'; t.userData.timer = 0;
                if(t.userData.warningLine) {
                    t.userData.warningLine.visible = false;
                    t.userData.head.remove(t.userData.warningLine);
                }
                
                const fireDir = scratch.targetDirection.set(0, 0, 1).applyQuaternion(t.userData.head.quaternion);
                origin.copy(t.position);
                origin.y += 8;
                
                const beamEnd = scratch.beamEnd.copy(origin).addScaledVector(fireDir, 500);
                const wallDistance = getNearestObstacleHitDistance(origin, beamEnd);
                const beamLength = Math.min(500, wallDistance);
                createBeamVisual('turret', origin, fireDir, 0.6, beamLength);
                
                if(!player.isDashing) {
                    const pToOrigin = scratch.move.subVectors(camera.position, origin);
                    const projLength = pToOrigin.dot(fireDir);
                    if(projLength > 0 && projLength < beamLength) {
                        if(pToOrigin.addScaledVector(fireDir, -projLength).length() < 6.0) {
                            takeDamage(50, origin); triggerScreenShake(50, 0.3);
                        }
                    }
                }
            }
        } else if (t.userData.state === 'FIRE') {
            if(t.userData.timer > 2.0) { t.userData.state = 'AIM'; t.userData.timer = 0; }
        }
    }

    // ================= 無人機 AI =================
    for (let enemyIndex = 0; enemyIndex < enemies.length; enemyIndex++) {
        const enemy = enemies[enemyIndex];
        if(!enemy || !enemy.userData || enemy.userData.health <= 0) continue;
        
        const specs = enemy.userData.specs;
        enemy.lookAt(camera.position);
        
        if(enemy.userData.ringMesh) enemy.userData.ringMesh.rotation.z += delta * specs.speed * 0.1;

        enemy.userData.yChangeTimer -= delta;
        if (enemy.userData.yChangeTimer <= 0) {
            enemy.userData.targetY = specs.yRange[0] + Math.random() * (specs.yRange[1] - specs.yRange[0]);
            enemy.userData.yChangeTimer = 2 + Math.random() * 4; enemy.userData.orbitDir *= -1; 
        }
        enemy.position.y += (enemy.userData.targetY - enemy.position.y) * delta * 2.0;
        
        const dist = enemy.position.distanceTo(camera.position);
        enemy.userData.orbitAngle += delta * (specs.speed / 25) * enemy.userData.orbitDir;
        const orbitRadius = enemy.userData.isBoss ? 105 : (enemy.userData.type === 'SNIPER' ? 230 : (enemy.userData.type === 'HEAVY' ? 70 : 35));
        
        const targetPos = scratch.targetPosition.copy(camera.position);
        targetPos.x += Math.cos(enemy.userData.orbitAngle) * orbitRadius; targetPos.z += Math.sin(enemy.userData.orbitAngle) * orbitRadius; targetPos.y = enemy.position.y;

        if (enemy.userData.type === 'SNIPER' && dist < orbitRadius * 0.82) {
            const retreatDirection = scratch.targetDirection.subVectors(enemy.position, camera.position).normalize();
            retreatDirection.y = 0;
            enemy.position.addScaledVector(retreatDirection, specs.speed * delta);
        } else if (dist > orbitRadius * 1.5 || (enemy.userData.type === 'SNIPER' && dist > orbitRadius * 1.15)) {
            const straightDir = scratch.targetDirection.subVectors(camera.position, enemy.position).normalize();
            straightDir.y = 0;
            enemy.position.addScaledVector(straightDir, specs.speed * delta);
        } else {
            const orbitDirection = scratch.targetDirection.subVectors(targetPos, enemy.position).normalize();
            enemy.position.addScaledVector(orbitDirection, specs.speed * delta);
        }

        const fireRange = enemy.userData.isBoss ? 440 : (enemy.userData.type === 'SNIPER' ? 520 : 200);
        if (dist < fireRange && time - enemy.userData.lastFire > specs.fireRate && checkLineOfSight(enemy.position, camera.position)) {
            const aimDirection = scratch.targetDirection.subVectors(camera.position, enemy.position).normalize().clone();
            const volley = enemy.userData.isBoss ? [-0.24, 0, 0.24] : [0];
            const damage = enemy.userData.isBoss ? 22 : (enemy.userData.type === 'SNIPER' ? 26 : (enemy.userData.type === 'HEAVY' ? 20 : 10));
            volley.forEach(spread => {
                const bulletDirection = aimDirection.clone().applyAxisAngle(scratch.up.set(0, 1, 0), spread);
                createEnemyBullet(enemy.position, bulletDirection, specs.bulletSpeed, damage, specs.bulletSize);
            });
            playSfx('enemyShot');
            if (enemy.userData.type === 'SNIPER') createParticles(enemy.position, specs.color, 3, 0.35);
            enemy.userData.lastFire = time + (Math.random() * 0.3);
        }
    }

    updateWave(delta);
    
    minimapTimer -= delta;
    if (minimapTimer <= 0) {
        updateMinimap();
        minimapTimer = 0.1;
    }
    beamReticleTimer -= delta;
    if (beamReticleTimer <= 0) {
        updateBeamReticle();
        beamReticleTimer = 0.05;
    }
}

function checkLineOfSight(start, end) {
    const length = scratch.lineDirection.subVectors(end, start).length();
    if (length <= 2) return true;
    const firstBlocker = getNearestObstacleHitDistance(start, end);
    return firstBlocker >= length - 2;
}

// ==========================================
// 生命週期與事件處理
// ==========================================
function handleEnemyDeath(enemy) {
    createExplosion(enemy.position, enemy.userData.specs.color, enemy.userData.type === 'HEAVY' ? 6 : 3.5);
    addScore(enemy.userData.specs.score);
    const index = enemies.indexOf(enemy); if(index > -1) enemies.splice(index, 1);
    releaseEnemy(enemy);
    addExp();
}

function handleTurretDeath(turret) {
    createExplosion(turret.position.clone().setY(turret.position.y+5), 0xff0000, 8);
    addScore(300);
    const index = turrets.indexOf(turret); if(index > -1) turrets.splice(index, 1);
    releaseTurret(turret);
    addExp();
}

function addExp() {
    player.kills++;
    while (player.kills >= player.killsToNext) {
        player.kills -= player.killsToNext;
        player.killsToNext = Math.max(player.killsToNext + 1, Math.floor(player.killsToNext * 1.5));
        queueLevelUp();
    }
    document.getElementById('player-kills').innerText = player.kills;
    document.getElementById('player-kills-next').innerText = player.killsToNext;
}

function updateMinimap() {
    const ctx = minimapContext;
    ctx.clearRect(0, 0, 180, 180);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(90, 78); ctx.lineTo(84, 98); ctx.lineTo(90, 94); ctx.lineTo(96, 98); ctx.closePath(); ctx.fill();

    const scale = 180 / (CONFIG.arenaSize * 2.2);
    const playerDir = camera.getWorldDirection(scratch.playerForward);
    const playerRot = Math.atan2(playerDir.x, playerDir.z);
    const heading = (Math.atan2(playerDir.x, -playerDir.z) * 180 / Math.PI + 360) % 360;
    const roundedHeading = Math.round(heading) % 360;
    const cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(heading / 45) % 8];
    const compassDisplay = `${cardinal}|${String(roundedHeading).padStart(3, '0')}°`;
    if (compassDisplay !== lastCompassDisplay) {
        document.getElementById('compass-cardinal').textContent = cardinal;
        document.getElementById('compass-heading').textContent = `${String(roundedHeading).padStart(3, '0')}°`;
        lastCompassDisplay = compassDisplay;
    }

    const drawBlip = (obj, color, size = 3) => {
        if(!obj || obj.userData.health <= 0) return;
        const dx = obj.position.x - camera.position.x, dz = obj.position.z - camera.position.z;
        const cos = Math.cos(-playerRot + Math.PI), sin = Math.sin(-playerRot + Math.PI);
        const mx = 90 + (dx * cos - dz * sin) * scale, my = 90 + (dx * sin + dz * cos) * scale;
        if(mx > 5 && mx < 175 && my > 5 && my < 175) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(mx, my, size, 0, Math.PI*2); ctx.fill(); }
    };

    enemies.forEach(e => drawBlip(e, '#ff0055', e.userData.type === 'HEAVY' ? 4 : 2.5));
    turrets.forEach(t => drawBlip(t, '#ff0000', 4));
}

function updateHealthUI() {
    const hpPercent = Math.max(0, (player.health / player.maxHealth) * 100);
    const hb = document.getElementById('health-bar'); hb.style.width = hpPercent + '%';
    document.getElementById('health-value').textContent = `${Math.max(0, Math.ceil(player.health))} / ${player.maxHealth}`;
    if (hpPercent < 30) { hb.style.background = 'linear-gradient(90deg, #ff0000, #ff0055)'; hb.style.boxShadow = '0 0 20px #ff0000'; } 
    else { hb.style.background = 'linear-gradient(90deg, #00ffff, #00ffaa)'; hb.style.boxShadow = '0 0 20px #00ffff'; }
}

function takeDamage(amount, sourcePosition = null) {
    if (player.health <= 0) return;
    const appliedDamage = Math.max(1, amount * (1 - player.damageReduction));
    player.health -= appliedDamage;
    updateHealthUI();

    const overlay = document.getElementById('damage-overlay');
    if (!gameSettings.reduceMotion) {
        overlay.style.opacity = '1';
        setTimeout(() => { overlay.style.opacity = '0'; }, 150);
    }
    if (sourcePosition) {
        const towardSource = scratch.targetDirection.subVectors(sourcePosition, camera.position).normalize();
        const forward = scratch.forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
        const right = scratch.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
        const bearing = Math.atan2(towardSource.dot(right), towardSource.dot(forward)) * 180 / Math.PI;
        const indicator = document.getElementById('damage-direction');
        indicator.style.transform = `translate(-50%, -50%) rotate(${bearing}deg) translateY(-54px)`;
        indicator.style.opacity = '1';
        damageIndicatorTimer = 0.55;
    }
    playSfx('hit');
    if (player.health <= 0) gameOver();
}

function addScore(pts) { score += pts; document.getElementById('score').innerText = score; }

function gameOver() {
    saveBestScore();
    levelUpPending = false;
    upgradeQueue = [];
    document.getElementById('levelup-panel').classList.remove('active');
    if (document.pointerLockElement === document.body) document.exitPointerLock();
    setGameActive(false);
    document.getElementById('ui-layer').style.display = 'none'; document.getElementById('overlay').style.display = 'flex';
    document.getElementById('start-panel').style.display = 'none'; document.getElementById('game-over-panel').style.display = 'block';
    document.getElementById('final-score').innerText = score; document.getElementById('final-level').innerText = player.level;
}

function resetGame() {
    player.level = 1; player.kills = 0; player.killsToNext = 5; player.damageMult = 1.0; player.maxHealth = 100; player.health = player.maxHealth;
    player.baseSpeed = 50; player.dashSpeed = 220; player.dashCdTimer = 0; player.skillCdTimer = 0; player.railgunTimer = 0; player.thrustFxTimer = 0; player.cameraLean = 0; score = 0; 
    player.damageReduction = 0; player.cooldownMult = 1; player.guidanceMult = 1; player.lockRangeMult = 1; player.lockAngleBonus = 0;
    player.isDashing = false; player.dashTimer = 0; player.dashFxTimer = 0; player.velocity.set(0, 0, 0); player.moveVelocity.set(0, 0, 0);
    gameTime = 0; lastFireTime = 0; enemySpawnTimer = 1.2; turretSpawnTimer = 4.0;
    waveNumber = 0; waveState = 'intermission'; waveCountdown = 2.5; waveSpawnRemaining = 0; waveSpawnTimer = 0; waveHasBoss = false; waveBossSpawned = false; bossUiTimer = 0;
    levelUpPending = false; upgradeQueue = []; upgradeChoices = []; damageIndicatorTimer = 0;
    autoLockTimer = 0; minimapTimer = 0; beamReticleTimer = 0; cooldownUiTimer = 0;
    lastCompassDisplay = '';
    
    updateHealthUI();
    document.getElementById('player-level').innerText = player.level; document.getElementById('player-kills').innerText = player.kills;
    document.getElementById('player-kills-next').innerText = player.killsToNext; document.getElementById('stat-boost-text').innerText = `火力 +0% | 機動 100%`;
    document.getElementById('score').innerText = score;
    document.getElementById('wave-info').textContent = '準備進入第 1 波';
    document.getElementById('boss-health').classList.remove('active');
    document.getElementById('boss-health-fill').style.width = '100%';
    document.getElementById('levelup-panel').classList.remove('active');
    document.getElementById('start-panel').style.display = 'block';
    document.getElementById('game-over-panel').style.display = 'none';
    
    enemies.forEach(releaseEnemy); enemies = [];
    turrets.forEach(releaseTurret); turrets = [];
    bullets.forEach(releaseEnemyBullet); bullets = [];
    particles.forEach(releaseParticle); particles = [];
    explosions.forEach(releaseTransientExplosion); explosions = [];
    missiles.forEach(releaseMissile); missiles = [];
    targetBuffer.length = 0;
    
    lockedTarget = null; document.getElementById('crosshair').classList.remove('locked'); document.getElementById('target-box').style.display = 'none';
    player.activeWeapon = 1; updateWeaponUI();
    camera.position.set(0, player.height, 0); camera.rotation.set(0, 0, 0);
    document.getElementById('damage-direction').style.opacity = '0';
}

function requestGameFrame() {
    if (isGameActive && animationFrameId === null) {
        animationFrameId = requestAnimationFrame(animate);
    }
}

function animate() {
    animationFrameId = null;
    if (!isGameActive) return;
    const delta = Math.min(clock.getDelta(), 0.1);
    if (levelUpPending) {
        renderer.render(scene, camera);
        requestGameFrame();
        return;
    }
    gameTime += delta;
    const time = gameTime;

    if (hitStopTimer > 0) {
        hitStopTimer -= delta;
    } else {
        updatePlayer(delta); updateCombat(delta, time);
    }

    if (screenShakeTime > 0) {
        screenShakeTime -= delta;
        if (!gameSettings.reduceMotion) document.body.style.transform = `translate(${(Math.random() - 0.5) * screenShakeIntensity}px, ${(Math.random() - 0.5) * screenShakeIntensity}px)`;
    } else if (screenShakeTime < 0) {
        screenShakeTime = 0; document.body.style.transform = 'none';
    }

    const isMoving = player.moveVelocity.lengthSq() > 100;
    damageIndicatorTimer -= delta;
    if (damageIndicatorTimer <= 0) document.getElementById('damage-direction').style.opacity = '0';
    const targetFov = gameSettings.reduceMotion ? gameSettings.fieldOfView : (player.isDashing ? Math.min(110, gameSettings.fieldOfView + 35) : ((keys.space || touchInput.thrust) ? Math.min(82, gameSettings.fieldOfView + 7) : (isMoving ? Math.min(78, gameSettings.fieldOfView + 3) : gameSettings.fieldOfView)));
    const fovBlend = 1 - Math.pow(player.isDashing && !gameSettings.reduceMotion ? 0.7 : 0.8, delta * 60);
    const nextFov = camera.fov + (targetFov - camera.fov) * fovBlend;
    if (Math.abs(nextFov - camera.fov) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);
    requestGameFrame();
}
window.onload = init;
