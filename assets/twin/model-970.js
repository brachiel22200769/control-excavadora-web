import * as THREE from 'https://esm.sh/three@0.160.0';
import { TWIN_SPECS } from './specs.js';

function createDecalTexture(text, bgColor, textColor, subText = '') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = textColor;
    ctx.font = 'bold 58px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, subText ? 52 : 66);
    if (subText) {
        ctx.font = 'bold 26px Arial, sans-serif';
        ctx.fillText(subText, 128, 96);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createTrackCleatsTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#181c24';
    ctx.fillRect(0, 0, 64, 256);
    ctx.fillStyle = '#334155';
    for (let y = 0; y < 256; y += 24) {
        ctx.fillRect(4, y, 56, 10);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 5);
    return tex;
}

function createHydraulicPiston(scene, radius = 0.0065) {
    const matBarrel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
    const matRod = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.2, metalness: 0.9 });

    const barrelGroup = new THREE.Group();
    const barrelMesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 10), matBarrel);
    barrelMesh.rotation.x = Math.PI / 2;
    barrelMesh.position.z = 0.5;
    barrelMesh.castShadow = true;
    barrelGroup.add(barrelMesh);

    const rodGroup = new THREE.Group();
    const rodMesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, 1, 10), matRod);
    rodMesh.rotation.x = Math.PI / 2;
    rodMesh.position.z = 0.5;
    rodMesh.castShadow = true;
    rodGroup.add(rodMesh);

    scene.add(barrelGroup, rodGroup);

    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();

    return {
        update(anchorA, anchorB) {
            anchorA.getWorldPosition(pA);
            anchorB.getWorldPosition(pB);
            const dist = Math.max(0.005, pA.distanceTo(pB));

            barrelGroup.position.copy(pA);
            barrelGroup.lookAt(pB);
            barrelMesh.scale.set(1, dist * 0.56, 1);
            barrelMesh.position.z = dist * 0.28;

            rodGroup.position.copy(pB);
            rodGroup.lookAt(pA);
            rodMesh.scale.set(1, dist * 0.62, 1);
            rodMesh.position.z = dist * 0.31;
        },
    };
}

export function buildExcavator970Model(scene) {
    const d = TWIN_SPECS.dimensions;

    // Materiales PBR inspirados en la 970 TOP / TRUCK
    const matAmber = new THREE.MeshStandardMaterial({ color: 0xe8a317, roughness: 0.36, metalness: 0.22 });
    const matWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.1 });
    const matDarkGray = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.65, metalness: 0.35 });
    const matFrameGray = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.5 });
    const matBucketMetal = new THREE.MeshStandardMaterial({ color: 0x525b66, roughness: 0.38, metalness: 0.72 });
    const matGlass = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.12,
        metalness: 0.3,
        transparent: true,
        opacity: 0.78,
    });
    const matRoofLed = new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0x000000, emissiveIntensity: 0 });
    const matBeacon = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x000000, emissiveIntensity: 0 });

    const leftTrackTex = createTrackCleatsTexture();
    const rightTrackTex = createTrackCleatsTexture();
    const matTrackL = new THREE.MeshStandardMaterial({ map: leftTrackTex, roughness: 0.85 });
    const matTrackR = new THREE.MeshStandardMaterial({ map: rightTrackTex, roughness: 0.85 });

    const decal970 = new THREE.MeshStandardMaterial({
        map: createDecalTexture('970', '#e8a317', '#111827', 'TOP'),
        roughness: 0.4,
    });
    const decalTruck = new THREE.MeshStandardMaterial({
        map: createDecalTexture('TRUCK', '#e8a317', '#b91c1c'),
        roughness: 0.4,
    });

    // === RAÍZ / CHASIS ===
    const root = new THREE.Group();
    root.name = 'excavator_970_root';
    scene.add(root);

    const chassis = new THREE.Group();
    chassis.name = 'chassis_undercarriage';
    root.add(chassis);

    // Orugas izquierda (+X) y derecha (-X) con bastidor gris y ruedas motrices
    function buildTrack(sideSign, trackMat, name) {
        const grp = new THREE.Group();
        grp.name = name;
        grp.position.set(sideSign * (d.trackGauge / 2), d.trackHeight / 2, 0);

        const belt = new THREE.Mesh(
            new THREE.BoxGeometry(d.trackWidth, d.trackHeight, d.trackLength),
            trackMat
        );
        belt.castShadow = true;
        belt.receiveShadow = true;
        grp.add(belt);

        // Bastidor lateral gris
        const frame = new THREE.Mesh(
            new THREE.BoxGeometry(d.trackWidth + 0.004, d.trackHeight * 0.52, d.trackLength * 0.76),
            matFrameGray
        );
        grp.add(frame);

        // Ruedas motriz trasera y tensora delantera
        const wheelGeo = new THREE.CylinderGeometry(d.trackHeight * 0.48, d.trackHeight * 0.48, d.trackWidth + 0.003, 14);
        wheelGeo.rotateZ(Math.PI / 2);
        const wheelF = new THREE.Mesh(wheelGeo, matDarkGray);
        wheelF.position.z = d.trackLength * 0.42;
        const wheelB = new THREE.Mesh(wheelGeo, matDarkGray);
        wheelB.position.z = -d.trackLength * 0.42;
        grp.add(wheelF, wheelB);

        return grp;
    }

    chassis.add(buildTrack(1, matTrackL, 'track_left'));
    chassis.add(buildTrack(-1, matTrackR, 'track_right'));

    // Puente inferior y corona de giro (slew ring)
    const underBridge = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.018, 0.11), matDarkGray);
    underBridge.position.set(0, 0.032, 0);
    underBridge.castShadow = true;
    chassis.add(underBridge);

    const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.012, 18), matDarkGray);
    slewRing.position.set(0, 0.045, 0);
    chassis.add(slewRing);

    // === PLATAFORMA / TORRETA GIRATORIA ===
    const turret = new THREE.Group();
    turret.name = 'turret_platform';
    turret.position.set(0, 0.052, 0);
    chassis.add(turret);

    // Cuerpo amarillo principal + franja inferior gris
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(d.bodyWidth, d.bodyHeight, d.bodyLength), matAmber);
    mainBody.position.set(0, d.bodyHeight / 2, -0.018);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    turret.add(mainBody);

    const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(d.bodyWidth + 0.002, 0.012, d.bodyLength + 0.002), matFrameGray);
    lowerTrim.position.set(0, 0.006, -0.018);
    turret.add(lowerTrim);

    // Calcomanía lateral "970 TOP" (ambos lados)
    const plate970L = new THREE.Mesh(new THREE.PlaneGeometry(0.058, 0.030), decal970);
    plate970L.position.set(d.bodyWidth / 2 + 0.001, 0.030, -0.028);
    plate970L.rotation.y = Math.PI / 2;
    const plate970R = plate970L.clone();
    plate970R.position.x = -(d.bodyWidth / 2 + 0.001);
    plate970R.rotation.y = -Math.PI / 2;
    turret.add(plate970L, plate970R);

    // Rejilla / barandal superior gris oscuro
    const topVent = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.012, 0.068), matDarkGray);
    topVent.position.set(0, d.bodyHeight + 0.006, -0.045);
    turret.add(topVent);

    // Cabina blanca lado izquierdo (+X)
    const cabin = new THREE.Group();
    cabin.name = 'operator_cabin_white';
    cabin.position.set(0.026, d.bodyHeight * 0.55, 0.022);
    turret.add(cabin);

    const cabinShell = new THREE.Mesh(new THREE.BoxGeometry(d.cabinWidth, d.cabinHeight, d.cabinLength), matWhite);
    cabinShell.position.y = d.cabinHeight / 2;
    cabinShell.castShadow = true;
    cabin.add(cabinShell);

    const cabinWindow = new THREE.Mesh(
        new THREE.BoxGeometry(d.cabinWidth + 0.003, d.cabinHeight * 0.55, d.cabinLength * 0.72),
        matGlass
    );
    cabinWindow.position.set(0, d.cabinHeight * 0.62, 0.008);
    cabin.add(cabinWindow);

    // Luz LED naranja en techo de cabina (CMD 7) + baliza demo (CMD 8)
    const roofLamp = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 12), matRoofLed);
    roofLamp.position.set(0, d.cabinHeight + 0.005, 0.01);
    cabin.add(roofLamp);

    const roofPointLight = new THREE.PointLight(0xffb703, 0, 0.9);
    roofPointLight.position.set(0, d.cabinHeight + 0.02, 0.03);
    cabin.add(roofPointLight);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.012, 10), matBeacon);
    beacon.position.set(-0.012, d.cabinHeight + 0.006, -0.018);
    cabin.add(beacon);

    // Onda visual de sonido/claxon (CMD 5)
    const hornRing = new THREE.Mesh(
        new THREE.RingGeometry(0.025, 0.034, 24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0 })
    );
    hornRing.rotation.x = -Math.PI / 2;
    hornRing.position.set(0.02, d.bodyHeight + 0.085, 0.02);
    turret.add(hornRing);

    // === PLUMA CURVA (BOOM) ===
    const boomPivot = new THREE.Group();
    boomPivot.name = 'boom_pivot';
    boomPivot.position.set(-0.022, 0.042, 0.046);
    turret.add(boomPivot);

    // Tramo 1 (ascendente)
    const boom1 = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, d.boomSeg1), matAmber);
    boom1.position.set(0, 0.025, d.boomSeg1 * 0.45);
    boom1.rotation.x = -0.45;
    boom1.castShadow = true;
    boomPivot.add(boom1);

    // Tramo 2 (inclinado hacia el codo, con calcomanía TRUCK)
    const boom2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, d.boomSeg2), matAmber);
    boom2.position.set(0, 0.068, d.boomSeg1 * 0.85 + d.boomSeg2 * 0.42);
    boom2.rotation.x = 0.22;
    boom2.castShadow = true;
    boomPivot.add(boom2);

    const truckPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.018), decalTruck);
    truckPlate.position.set(0.012, 0.068, d.boomSeg1 * 0.85 + d.boomSeg2 * 0.35);
    truckPlate.rotation.y = Math.PI / 2;
    boomPivot.add(truckPlate);

    // === BRAZO SECUNDARIO (STICK) ===
    const stickPivot = new THREE.Group();
    stickPivot.name = 'stick_pivot';
    stickPivot.position.set(0, 0.058, d.boomSeg1 * 0.85 + d.boomSeg2 * 0.88);
    boomPivot.add(stickPivot);

    const stickMesh = new THREE.Mesh(new THREE.BoxGeometry(0.020, d.stickLength, 0.024), matAmber);
    stickMesh.position.set(0, -d.stickLength * 0.42, 0.008);
    stickMesh.rotation.x = -0.18;
    stickMesh.castShadow = true;
    stickPivot.add(stickMesh);

    // === CUCHARÓN CON DIENTES (BUCKET) ===
    const bucketPivot = new THREE.Group();
    bucketPivot.name = 'bucket_pivot';
    bucketPivot.position.set(0, -d.stickLength * 0.88, 0.024);
    stickPivot.add(bucketPivot);

    const bucketBody = new THREE.Mesh(new THREE.BoxGeometry(d.bucketWidth, 0.036, 0.044), matBucketMetal);
    bucketBody.position.set(0, -0.016, 0.012);
    bucketBody.castShadow = true;
    bucketPivot.add(bucketBody);

    // 4 dientes metálicos frontales
    for (let i = -1.5; i <= 1.5; i += 1) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.0038, 0.016, 4), matDarkGray);
        tooth.rotation.x = Math.PI / 2;
        tooth.position.set(i * 0.011, -0.030, 0.038);
        bucketPivot.add(tooth);
    }

    // === ANCLAJES DE LOS 3 PISTONES HIDRÁULICOS ===
    const mkAnchor = (parent, x, y, z) => {
        const a = new THREE.Object3D();
        a.position.set(x, y, z);
        parent.add(a);
        return a;
    };

    const p1Base = mkAnchor(turret, -0.022, 0.024, 0.068);
    const p1Tip = mkAnchor(boomPivot, 0, 0.044, 0.075);

    const p2Base = mkAnchor(boomPivot, 0, 0.072, 0.088);
    const p2Tip = mkAnchor(stickPivot, 0, 0.022, -0.006);

    const p3Base = mkAnchor(stickPivot, 0, -0.015, 0.024);
    const p3Tip = mkAnchor(bucketPivot, 0, 0.006, 0.028);

    const pistonBoom = createHydraulicPiston(scene, 0.0062);
    const pistonStick = createHydraulicPiston(scene, 0.0052);
    const pistonBucket = createHydraulicPiston(scene, 0.0045);

    function applyPose(pose, elapsedSec) {
        chassis.rotation.y = pose.chassisYaw;
        turret.rotation.y = pose.turretYaw;
        boomPivot.rotation.x = pose.boomPitch;
        stickPivot.rotation.x = pose.stickPitch;
        bucketPivot.rotation.x = pose.bucketPitch;

        // Orugas independientes (scroll UV)
        leftTrackTex.offset.y = pose.leftTrackOffset;
        rightTrackTex.offset.y = pose.rightTrackOffset;

        // Vibración sutil del motor
        turret.position.y = pose.engineOn ? 0.052 + Math.sin(elapsedSec * 30) * 0.0005 : 0.052;

        // Luz LED de cabina (CMD 7)
        matRoofLed.emissive.setHex(pose.lightsOn ? 0xffb703 : 0x000000);
        matRoofLed.emissiveIntensity = pose.lightsOn ? 2.6 : 0;
        roofPointLight.intensity = pose.lightsOn ? 1.8 : 0;

        // Baliza modo demo (CMD 8)
        if (pose.demoMode) {
            const blink = Math.sin(elapsedSec * 10) > 0;
            matBeacon.emissive.setHex(blink ? 0xf97316 : 0x000000);
            matBeacon.emissiveIntensity = blink ? 2.8 : 0;
        } else {
            matBeacon.emissive.setHex(0x000000);
            matBeacon.emissiveIntensity = 0;
        }

        // Pulso visual de sonido (CMD 5)
        if (pose.hornPulse > 0) {
            const s = 1 + (1 - pose.hornPulse) * 2.2;
            hornRing.scale.set(s, s, 1);
            hornRing.material.opacity = pose.hornPulse * 0.85;
        } else {
            hornRing.material.opacity = 0;
        }

        // Actualizar matrices y pistones hidráulicos entre anclajes reales
        root.updateMatrixWorld(true);
        pistonBoom.update(p1Base, p1Tip);
        pistonStick.update(p2Base, p2Tip);
        pistonBucket.update(p3Base, p3Tip);
    }

    return { root, chassis, turret, boomPivot, stickPivot, bucketPivot, applyPose };
}