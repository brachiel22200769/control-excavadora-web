import * as THREE from 'https://esm.sh/three@0.160.0';
import { OrbitControls } from 'https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js';
import { TWIN_SPECS, CMD_CATALOG } from './twin/specs.js';
import { ExcavatorKinematics } from './twin/kinematics.js';
import { WssTwinBridge } from './twin/wss-bridge.js';
import { buildExcavator970Model } from './twin/model-970.js';

function injectStyles() {
    if (document.getElementById('exc3d-widget-styles')) return;
    const style = document.createElement('style');
    style.id = 'exc3d-widget-styles';
    style.textContent = `
        .exc3d-widget {
            position: fixed;
            right: 14px;
            bottom: 14px;
            width: 300px;
            background: rgba(15, 23, 42, 0.95);
            border: 1px solid rgba(245, 158, 11, 0.7);
            border-radius: 12px;
            box-shadow: 0 12px 32px rgba(0, 0, 0, 0.65);
            z-index: 1080;
            overflow: hidden;
            font-family: system-ui, -apple-system, sans-serif;
            backdrop-filter: blur(6px);
            user-select: none;
            display: flex;
            flex-direction: column;
        }
        .exc3d-widget.expanded {
            inset: 14px;
            width: auto;
            height: auto;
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
            gap: 6px;
        }
        .exc3d-title {
            display: flex;
            align-items: center;
            gap: 6px;
            font-weight: 700;
            color: #fbbf24;
            white-space: nowrap;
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
        .exc3d-actions { display: flex; gap: 4px; }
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
            height: 190px;
            position: relative;
            background: radial-gradient(circle at 50% 35%, #1e293b 0%, #090d16 100%);
            flex: 1 1 auto;
        }
        .exc3d-widget.expanded .exc3d-stage { height: 100%; }
        .exc3d-stage canvas { display: block; width: 100% !important; height: 100% !important; }
        .exc3d-badge-top {
            position: absolute;
            top: 6px;
            left: 6px;
            right: 6px;
            display: flex;
            justify-content: space-between;
            pointer-events: none;
            font-size: 10px;
        }
        .exc3d-pill {
            background: rgba(15, 23, 42, 0.78);
            border: 1px solid rgba(148, 163, 184, 0.3);
            color: #cbd5e1;
            padding: 1px 6px;
            border-radius: 999px;
        }
        .exc3d-error {
            position: absolute;
            inset: 0;
            display: none;
            align-items: center;
            justify-content: center;
            text-align: center;
            padding: 12px;
            color: #fca5a5;
            font-size: 12px;
            background: rgba(15, 23, 42, 0.9);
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
            max-width: 195px;
        }
        .exc3d-widget.minimized { width: auto; height: auto; inset: auto 14px 14px auto; }
        .exc3d-widget.minimized .exc3d-stage,
        .exc3d-widget.minimized .exc3d-footer { display: none; }
        @media (max-width: 576px) {
            .exc3d-widget { width: 235px; right: 8px; bottom: 8px; }
            .exc3d-stage { height: 150px; }
        }
    `;
    document.head.appendChild(style);
}

export function initExcavator3DWidget() {
    if (window.excavator3D) return window.excavator3D;
    injectStyles();

    const root = document.createElement('div');
    root.className = 'exc3d-widget';
    root.setAttribute('aria-label', 'Gemelo Digital 3D Excavadora 970 TOP');
    root.innerHTML = `
        <div class="exc3d-header">
            <div class="exc3d-title">
                <span class="exc3d-dot" id="exc3dDot"></span>
                <span>🚜 Gemelo 970</span>
            </div>
            <div class="exc3d-actions">
                <button type="button" class="exc3d-btn" id="exc3dReset" title="Centrar cámara y pose">↺</button>
                <button type="button" class="exc3d-btn" id="exc3dExpand" title="Pantalla completa / Expandir">⛶</button>
                <button type="button" class="exc3d-btn" id="exc3dToggle" title="Minimizar / Restaurar">—</button>
            </div>
        </div>
        <div class="exc3d-stage" id="exc3dStage">
            <div class="exc3d-badge-top">
                <span class="exc3d-pill" id="exc3dPoseTag">Pose estimada</span>
                <span class="exc3d-pill" id="exc3dFps">-- FPS</span>
            </div>
            <div class="exc3d-error" id="exc3dError"></div>
        </div>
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
    const fpsEl = root.querySelector('#exc3dFps');
    const errEl = root.querySelector('#exc3dError');
    const btnToggle = root.querySelector('#exc3dToggle');
    const btnExpand = root.querySelector('#exc3dExpand');
    const btnReset = root.querySelector('#exc3dReset');

    const kinematics = new ExcavatorKinematics(TWIN_SPECS);
    const bridge = new WssTwinBridge();

    let renderer, scene, camera, controls, model, grid;
    let minimized = false;
    let expanded = false;

    try {
        scene = new THREE.Scene();

        camera = new THREE.PerspectiveCamera(40, Math.max(1, stage.clientWidth) / Math.max(1, stage.clientHeight), 0.01, 20);
        camera.position.set(-0.28, 0.26, -0.36); // 3.ª persona trasera (izquierda = izquierda)

        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(stage.clientWidth, stage.clientHeight);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        stage.appendChild(renderer.domElement);

        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.minDistance = 0.22;
        controls.maxDistance = 1.25;
        controls.maxPolarAngle = Math.PI / 2 - 0.04;
        controls.target.set(0, 0.075, 0.05);
        controls.update();

        // Luces + sombras
        scene.add(new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.85));
        const sun = new THREE.DirectionalLight(0xfffbeb, 1.3);
        sun.position.set(0.45, 0.9, 0.55);
        sun.castShadow = true;
        sun.shadow.mapSize.set(512, 512);
        sun.shadow.camera.near = 0.1;
        sun.shadow.camera.far = 3;
        const sBound = 0.5;
        sun.shadow.camera.left = -sBound;
        sun.shadow.camera.right = sBound;
        sun.shadow.camera.top = sBound;
        sun.shadow.camera.bottom = -sBound;
        scene.add(sun);

        // Suelo con sombras + cuadrícula deslizable
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(3, 3),
            new THREE.ShadowMaterial({ opacity: 0.38 })
        );
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);

        grid = new THREE.GridHelper(2.0, 20, 0xf59e0b, 0x334155);
        grid.position.y = 0.001;
        scene.add(grid);

        model = buildExcavator970Model(scene);
    } catch (err) {
        errEl.style.display = 'flex';
        errEl.textContent = `WebGL no disponible: ${err.message}`;
    }

    function resize() {
        if (!renderer || !camera || minimized) return;
        const w = Math.max(1, stage.clientWidth);
        const h = Math.max(1, stage.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
    }

    if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(resize).observe(stage);
    }
    window.addEventListener('resize', resize);

    function updateHud() {
        cmdEl.textContent = kinematics.lastCommandName;
        codeEl.textContent = `CMD ${kinematics.lastCommandCode}`;
    }

    function setConnected(state) {
        const isOn = state === 'on';
        dotEl.className = `exc3d-dot ${isOn ? 'on' : state === 'err' ? 'err' : ''}`;
        bridge.setConnected(isOn);

        // Seguridad: pérdida WSS implica parada visual inmediata
        if (!isOn) {
            kinematics.forceStop('WSS OFF');
            updateHud();
        }
    }

    function setCommand(code, nombre) {
        const verdict = bridge.processPayload({ status: code, comando_nombre: nombre });
        if (!verdict.apply) return;
        kinematics.applyCommand(verdict.code, verdict.name || CMD_CATALOG[verdict.code]);
        updateHud();
    }

    function handleWsPayload(payload) {
        const verdict = bridge.processPayload(payload);
        if (!verdict.apply) return;
        kinematics.applyCommand(verdict.code, verdict.name || CMD_CATALOG[verdict.code]);
        updateHud();
    }

    function setVehicleId(id) {
        bridge.setVehicleId(id);
    }

    function resetPose() {
        kinematics.reset();
        if (camera && controls) {
            camera.position.set(-0.28, 0.26, -0.36);
            controls.target.set(0, 0.075, 0.05);
            controls.update();
        }
        updateHud();
    }

    btnReset.addEventListener('click', resetPose);

    btnToggle.addEventListener('click', () => {
        minimized = !minimized;
        if (minimized && expanded) {
            expanded = false;
            root.classList.remove('expanded');
        }
        root.classList.toggle('minimized', minimized);
        btnToggle.textContent = minimized ? '▢' : '—';
        if (!minimized) resize();
    });

    btnExpand.addEventListener('click', () => {
        if (minimized) {
            minimized = false;
            root.classList.remove('minimized');
            btnToggle.textContent = '—';
        }
        expanded = !expanded;
        root.classList.toggle('expanded', expanded);
        btnExpand.textContent = expanded ? '🗗' : '⛶';
        setTimeout(resize, 30);
    });

    // Bucle de renderizado con delta acotado + contador FPS
    const clock = new THREE.Clock();
    let frameCount = 0;
    let lastFpsMs = performance.now();

    function tick() {
        requestAnimationFrame(tick);
        if (!renderer || minimized) return;

        const dt = clock.getDelta();
        const now = performance.now();
        const pose = kinematics.step(dt, Date.now());

        if (grid) {
            grid.position.x = pose.gridOffsetX;
            grid.position.z = pose.gridOffsetZ;
        }
        if (model) {
            model.applyPose(pose, clock.elapsedTime);
        }
        if (controls) controls.update();
        renderer.render(scene, camera);

        frameCount += 1;
        if (now - lastFpsMs >= 500) {
            const fps = Math.round((frameCount * 1000) / (now - lastFpsMs));
            fpsEl.textContent = `${fps} FPS`;
            frameCount = 0;
            lastFpsMs = now;
        }
    }
    tick();

    const api = { setCommand, setConnected, resetPose, handleWsPayload, setVehicleId };
    window.excavator3D = api;
    return api;
}