import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const CMD_NAMES = {
    1: 'GIRANDO IZQUIERDA',
    2: 'AVANZANDO',
    3: 'RETROCEDIENDO',
    4: 'GIRANDO DERECHA',
    5: 'SONIDO',
    6: 'ON/OFF',
    7: 'LUZ',
    8: 'MODO DEMO',
    9: 'BRAZO IZQUIERDA',
    10: 'GARRA ARRIBA',
    11: 'GARRA ABAJO',
    12: 'BRAZO DERECHA',
    13: 'DETENIDO',
};

function injectStyles() {
    if (document.getElementById('exc3d-widget-styles')) return;
    const style = document.createElement('style');
    style.id = 'exc3d-widget-styles';
    style.textContent = `
        .exc3d-widget {
            position: fixed;
            right: 14px;
            bottom: 14px;
            width: 270px;
            background: rgba(15, 23, 42, 0.94);
            border: 1px solid rgba(245, 158, 11, 0.65);
            border-radius: 12px;
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.6);
            z-index: 1080;
            overflow: hidden;
            font-family: system-ui, -apple-system, sans-serif;
            backdrop-filter: blur(6px);
            user-select: none;
        }
        .exc3d-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 6px 10px;
            background: #0b1120;
            border-bottom: 1px solid rgba(148, 163, 184, 0.25);
            font-size: 12px;
            color: #f8fafc;
        }
        .exc3d-title {
            display: flex;
            align-items: center;
            gap: 6px;
            font-weight: 700;
            color: #fbbf24;
        }
        .exc3d-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: #64748b;
            display: inline-block;
        }
        .exc3d-dot.on { background: #22c55e; box-shadow: 0 0 8px #22c55e; }
        .exc3d-dot.err { background: #ef4444; }
        .exc3d-actions {
            display: flex;
            gap: 4px;
        }
        .exc3d-btn {
            background: transparent;
            border: 1px solid rgba(148, 163, 184, 0.35);
            color: #cbd5e1;
            border-radius: 6px;
            padding: 1px 6px;
            font-size: 11px;
            cursor: pointer;
            line-height: 1.4;
        }
        .exc3d-btn:hover { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
        .exc3d-stage {
            width: 100%;
            height: 175px;
            position: relative;
            background: radial-gradient(circle at 50% 35%, #1e293b 0%, #090d16 100%);
        }
        .exc3d-stage canvas {
            display: block;
            width: 100% !important;
            height: 100% !important;
        }
        .exc3d-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 5px 10px;
            background: #0b1120;
            border-top: 1px solid rgba(148, 163, 184, 0.2);
            font-size: 11px;
            color: #94a3b8;
        }
        .exc3d-cmd {
            color: #38bdf8;
            font-weight: 700;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 175px;
        }
        .exc3d-widget.minimized {
            width: auto;
        }
        .exc3d-widget.minimized .exc3d-stage,
        .exc3d-widget.minimized .exc3d-footer {
            display: none;
        }
        @media (max-width: 576px) {
            .exc3d-widget {
                width: 220px;
                right: 8px;
                bottom: 8px;
            }
            .exc3d-stage { height: 140px; }
        }
    `;
    document.head.appendChild(style);
}

export function initExcavator3DWidget() {
    if (window.excavator3D) return window.excavator3D;
    injectStyles();

    // --- DOM flotante ---
    const root = document.createElement('div');
    root.className = 'exc3d-widget';
    root.innerHTML = `
        <div class="exc3d-header">
            <div class="exc3d-title">
                <span class="exc3d-dot" id="exc3dDot"></span>
                <span>🚜 3D en Vivo</span>
            </div>
            <div class="exc3d-actions">
                <button type="button" class="exc3d-btn" id="exc3dReset" title="Centrar excavadora">↺</button>
                <button type="button" class="exc3d-btn" id="exc3dToggle" title="Minimizar / Expandir">—</button>
            </div>
        </div>
        <div class="exc3d-stage" id="exc3dStage"></div>
        <div class="exc3d-footer">
            <span class="exc3d-cmd" id="exc3dCmd">DETENIDO</span>
            <span id="exc3dCode">CMD 13</span>
        </div>
    `;
    document.body.appendChild(root);

    const stage = root.querySelector('#exc3dStage');
    const dotEl = root.querySelector('#exc3dDot');
    const cmdEl = root.querySelector('#exc3dCmd');
    const codeEl = root.querySelector('#exc3dCode');
    const btnToggle = root.querySelector('#exc3dToggle');
    const btnReset = root.querySelector('#exc3dReset');

    // --- Escena Three.js ---
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, stage.clientWidth / stage.clientHeight, 0.1, 50);
    camera.position.set(3.4, 2.7, 3.8);
    camera.lookAt(0, 0.7, 0.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(stage.clientWidth, stage.clientHeight);
    stage.appendChild(renderer.domElement);

    // Luces
    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
    dirLight.position.set(4, 7, 5);
    scene.add(dirLight);

    // Piso con cuadrícula deslizable (da sensación de avance sin salir de cámara)
    const grid = new THREE.GridHelper(18, 18, 0xf59e0b, 0x334155);
    grid.position.y = 0;
    scene.add(grid);

    // Materiales
    const matYellow = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.25 });
    const matDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.3 });
    const matSteel = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.65 });
    const matGlass = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.65 });
    const matHeadlight = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0x000000, emissiveIntensity: 0 });
    const matBeacon = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x000000, emissiveIntensity: 0 });

    // --- Modelo 3D procedural de la excavadora ---
    const chassis = new THREE.Group();
    scene.add(chassis);

    // Orugas (izquierda y derecha)
    const trackGeo = new THREE.BoxGeometry(0.36, 0.34, 1.75);
    const leftTrack = new THREE.Mesh(trackGeo, matDark);
    leftTrack.position.set(-0.62, 0.17, 0);
    const rightTrack = new THREE.Mesh(trackGeo, matDark);
    rightTrack.position.set(0.62, 0.17, 0);
    chassis.add(leftTrack, rightTrack);

    // Eje central / chasis inferior
    const underBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 1.2), matSteel);
    underBody.position.set(0, 0.26, 0);
    chassis.add(underBody);

    // Torreta / Cabina giratoria (códigos 9 y 12)
    const turret = new THREE.Group();
    turret.position.set(0, 0.42, 0);
    chassis.add(turret);

    // Cuerpo trasero + contrapeso
    const bodyMain = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.52, 1.38), matYellow);
    bodyMain.position.set(0, 0.28, -0.1);
    turret.add(bodyMain);

    const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.46, 0.32), matDark);
    counterWeight.position.set(0, 0.28, -0.82);
    turret.add(counterWeight);

    // Cabina del operador
    const cabinFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.66, 0.72), matYellow);
    cabinFrame.position.set(-0.24, 0.82, 0.14);
    turret.add(cabinFrame);

    const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.44, 0.66), matGlass);
    cabinGlass.position.set(-0.24, 0.86, 0.18);
    turret.add(cabinGlass);

    // Faros delanteros (código 7: LUZ)
    const lampGeo = new THREE.BoxGeometry(0.16, 0.1, 0.06);
    const lampL = new THREE.Mesh(lampGeo, matHeadlight);
    lampL.position.set(-0.38, 0.4, 0.6);
    const lampR = new THREE.Mesh(lampGeo, matHeadlight);
    lampR.position.set(0.38, 0.4, 0.6);
    turret.add(lampL, lampR);

    const headSpot = new THREE.PointLight(0xfef08a, 0, 5);
    headSpot.position.set(0, 0.45, 0.95);
    turret.add(headSpot);

    // Torreta de baliza (código 8: MODO DEMO)
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.16, 12), matBeacon);
    beacon.position.set(-0.24, 1.22, 0.12);
    turret.add(beacon);

    // Onda visual de claxon (código 5: SONIDO)
    const hornRing = new THREE.Mesh(
        new THREE.RingGeometry(0.25, 0.36, 24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0 })
    );
    hornRing.rotation.x = -Math.PI / 2;
    hornRing.position.set(0, 1.35, 0.2);
    turret.add(hornRing);

    // --- Brazo articulado y garra (códigos 10 y 11) ---
    const boomPivot = new THREE.Group();
    boomPivot.position.set(0.28, 0.45, 0.52);
    turret.add(boomPivot);

    const boomMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 1.35), matYellow);
    boomMesh.position.set(0, 0, 0.65);
    boomPivot.add(boomMesh);

    const stickPivot = new THREE.Group();
    stickPivot.position.set(0, 0, 1.28);
    boomPivot.add(stickPivot);

    const stickMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 1.05), matYellow);
    stickMesh.position.set(0, -0.46, 0.1);
    stickMesh.rotation.x = Math.PI / 2.2;
    stickPivot.add(stickMesh);

    const bucketPivot = new THREE.Group();
    bucketPivot.position.set(0, -0.95, 0.16);
    stickPivot.add(bucketPivot);

    const bucketMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.42), matSteel);
    bucketMesh.position.set(0, -0.12, 0.12);
    bucketPivot.add(bucketMesh);

    // --- Estado de animación ---
    const anim = {
        activeMotion: 13,
        armProgress: 0.45, // 0 = abajo, 1 = arriba
        lightsOn: false,
        engineOn: true,
        demoMode: false,
        hornPulse: 0,
        gridX: 0,
        gridZ: 0,
        minimized: false,
    };

    function applyArmPose() {
        boomPivot.rotation.x = THREE.MathUtils.lerp(0.12, -0.82, anim.armProgress);
        stickPivot.rotation.x = THREE.MathUtils.lerp(-0.25, 0.45, anim.armProgress);
        bucketPivot.rotation.x = THREE.MathUtils.lerp(-0.4, 0.65, anim.armProgress);
    }
    applyArmPose();

    function resetPose() {
        chassis.rotation.y = 0;
        turret.rotation.y = 0;
        anim.armProgress = 0.45;
        anim.activeMotion = 13;
        anim.gridX = 0;
        anim.gridZ = 0;
        grid.position.set(0, 0, 0);
        applyArmPose();
    }

    function setConnected(state) {
        dotEl.className = `exc3d-dot ${state === 'on' ? 'on' : state === 'err' ? 'err' : ''}`;
    }

    function setCommand(code, nombre) {
        const c = Number(code);
        if (!Number.isFinite(c)) return;
        const label = nombre || CMD_NAMES[c] || `CMD ${c}`;
        cmdEl.textContent = label;
        codeEl.textContent = `CMD ${c}`;

        if (c === 5) {
            anim.hornPulse = 1.0;
            return;
        }
        if (c === 6) {
            anim.engineOn = !anim.engineOn;
            return;
        }
        if (c === 7) {
            anim.lightsOn = !anim.lightsOn;
            matHeadlight.emissive.setHex(anim.lightsOn ? 0xfef08a : 0x000000);
            matHeadlight.emissiveIntensity = anim.lightsOn ? 2.2 : 0;
            headSpot.intensity = anim.lightsOn ? 2.4 : 0;
            return;
        }
        if (c === 8) {
            anim.demoMode = !anim.demoMode;
            if (!anim.demoMode) {
                matBeacon.emissive.setHex(0x000000);
                matBeacon.emissiveIntensity = 0;
            }
            return;
        }

        // Movimientos continuos (1..4, 9..12) y parada (13)
        anim.activeMotion = c;
    }

    btnToggle.addEventListener('click', () => {
        anim.minimized = !anim.minimized;
        root.classList.toggle('minimized', anim.minimized);
        btnToggle.textContent = anim.minimized ? '▢' : '—';
    });

    btnReset.addEventListener('click', resetPose);

    // --- Bucle de renderizado ---
    const clock = new THREE.Clock();
    function tick() {
        requestAnimationFrame(tick);
        const dt = Math.min(clock.getDelta(), 0.05);
        if (anim.minimized) return;

        const t = clock.elapsedTime;
        const moveSpeed = 2.2;
        const turnSpeed = 1.35;
        const armSpeed = 0.65;

        // 1..4 Orugas y chasis
        if (anim.activeMotion === 1) {
            chassis.rotation.y += turnSpeed * dt; // GIRANDO IZQUIERDA
        } else if (anim.activeMotion === 4) {
            chassis.rotation.y -= turnSpeed * dt; // GIRANDO DERECHA
        } else if (anim.activeMotion === 2 || anim.activeMotion === 3) {
            const dir = anim.activeMotion === 2 ? 1 : -1;
            const rot = chassis.rotation.y;
            anim.gridX = (anim.gridX - Math.sin(rot) * moveSpeed * dir * dt) % 1;
            anim.gridZ = (anim.gridZ - Math.cos(rot) * moveSpeed * dir * dt) % 1;
            grid.position.x = anim.gridX;
            grid.position.z = anim.gridZ;
        }

        // 9 y 12 Giro de cabina/brazo
        if (anim.activeMotion === 9) {
            turret.rotation.y += turnSpeed * dt;
        } else if (anim.activeMotion === 12) {
            turret.rotation.y -= turnSpeed * dt;
        }

        // 10 y 11 Subir / bajar garra
        if (anim.activeMotion === 10) {
            anim.armProgress = Math.min(1, anim.armProgress + armSpeed * dt);
            applyArmPose();
        } else if (anim.activeMotion === 11) {
            anim.armProgress = Math.max(0, anim.armProgress - armSpeed * dt);
            applyArmPose();
        }

        // Vibración sutil si motor encendido
        turret.position.y = anim.engineOn ? 0.42 + Math.sin(t * 28) * 0.004 : 0.42;

        // Baliza en modo demo (8)
        if (anim.demoMode) {
            const blink = Math.sin(t * 10) > 0;
            matBeacon.emissive.setHex(blink ? 0xf97316 : 0x000000);
            matBeacon.emissiveIntensity = blink ? 2.5 : 0;
        }

        // Pulso visual de sonido/claxon (5)
        if (anim.hornPulse > 0) {
            anim.hornPulse = Math.max(0, anim.hornPulse - dt * 1.8);
            const scale = 1 + (1 - anim.hornPulse) * 2.4;
            hornRing.scale.set(scale, scale, 1);
            hornRing.material.opacity = anim.hornPulse * 0.85;
        }

        renderer.render(scene, camera);
    }
    tick();

    const api = { setCommand, setConnected, resetPose };
    window.excavator3D = api;
    return api;
}