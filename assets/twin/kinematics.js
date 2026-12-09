import { TWIN_SPECS, CMD_CATALOG } from './specs.js';

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

export class ExcavatorKinematics {
    constructor(specs = TWIN_SPECS) {
        this.specs = specs;
        this.reset();
    }

    reset() {
        this.activeMotion = 13;
        this.lastCommandCode = 13;
        this.lastCommandName = CMD_CATALOG[13];
        this.motionStartedAt = 0;

        this.chassisYaw = 0;
        this.turretYaw = 0;
        this.armProgress = 0.45; // pose inicial segura sin interpenetración

        this.leftTrackOffset = 0;
        this.rightTrackOffset = 0;
        this.gridOffsetX = 0;
        this.gridOffsetZ = 0;

        this.lightsOn = false;
        this.engineOn = true;
        this.demoMode = false;
        this.hornPulse = 0;
    }

    applyCommand(code, name = null, nowMs = Date.now()) {
        const c = Number(code);
        if (!Number.isInteger(c) || c < 1 || c > 13) {
            return { accepted: false, reason: 'CODIGO_INVALIDO' };
        }

        this.lastCommandCode = c;
        this.lastCommandName = name || CMD_CATALOG[c] || `CMD ${c}`;

        if (c === 5) {
            this.hornPulse = 1.0;
            return { accepted: true, type: 'TOGGLE_PULSE', code: c };
        }
        if (c === 6) {
            this.engineOn = !this.engineOn;
            if (!this.engineOn) this.activeMotion = 13;
            return { accepted: true, type: 'TOGGLE', code: c };
        }
        if (c === 7) {
            this.lightsOn = !this.lightsOn;
            return { accepted: true, type: 'TOGGLE', code: c };
        }
        if (c === 8) {
            this.demoMode = !this.demoMode;
            return { accepted: true, type: 'TOGGLE', code: c };
        }

        this.activeMotion = c;
        this.motionStartedAt = c === 13 ? 0 : nowMs;
        return { accepted: true, type: c === 13 ? 'STOP' : 'MOTION', code: c };
    }

    forceStop(reason = 'STOP_SEGURIDAD') {
        this.activeMotion = 13;
        this.lastCommandCode = 13;
        this.lastCommandName = `DETENIDO (${reason})`;
        this.motionStartedAt = 0;
    }

    step(dtRaw, nowMs = Date.now()) {
        const dt = clamp(Number(dtRaw) || 0, 0, this.specs.limits.maxDeltaSec);
        const { linearMps, chassisYawRps, turretYawRps, armRatePerSec } = this.specs.speeds;
        const { turretMinRad, turretMaxRad, armMin, armMax, maxContinuousMs } = this.specs.limits;

        // Watchdog visual por duración máxima continua
        if (
            this.activeMotion !== 13 &&
            this.motionStartedAt > 0 &&
            nowMs - this.motionStartedAt > maxContinuousMs
        ) {
            this.forceStop('WATCHDOG');
        }

        let leftSpeed = 0;
        let rightSpeed = 0;

        if (this.engineOn) {
            switch (this.activeMotion) {
                case 1: // GIRANDO IZQUIERDA (diferencial: oruga izq atrás, der adelante)
                    this.chassisYaw += chassisYawRps * dt;
                    leftSpeed = -linearMps * 0.85;
                    rightSpeed = linearMps * 0.85;
                    break;
                case 4: // GIRANDO DERECHA (diferencial: oruga izq adelante, der atrás)
                    this.chassisYaw -= chassisYawRps * dt;
                    leftSpeed = linearMps * 0.85;
                    rightSpeed = -linearMps * 0.85;
                    break;
                case 2: // AVANZANDO (+Z local)
                    leftSpeed = linearMps;
                    rightSpeed = linearMps;
                    this.gridOffsetX = (this.gridOffsetX - Math.sin(this.chassisYaw) * linearMps * dt) % 0.1;
                    this.gridOffsetZ = (this.gridOffsetZ - Math.cos(this.chassisYaw) * linearMps * dt) % 0.1;
                    break;
                case 3: // RETROCEDIENDO (-Z local)
                    leftSpeed = -linearMps;
                    rightSpeed = -linearMps;
                    this.gridOffsetX = (this.gridOffsetX + Math.sin(this.chassisYaw) * linearMps * dt) % 0.1;
                    this.gridOffsetZ = (this.gridOffsetZ + Math.cos(this.chassisYaw) * linearMps * dt) % 0.1;
                    break;
                case 9: // CABINA IZQUIERDA
                    this.turretYaw = clamp(this.turretYaw + turretYawRps * dt, turretMinRad, turretMaxRad);
                    break;
                case 12: // CABINA DERECHA
                    this.turretYaw = clamp(this.turretYaw - turretYawRps * dt, turretMinRad, turretMaxRad);
                    break;
                case 10: // SUBIR BRAZO / GARRA ARRIBA
                    this.armProgress = clamp(this.armProgress + armRatePerSec * dt, armMin, armMax);
                    break;
                case 11: // BAJAR BRAZO / GARRA ABAJO
                    this.armProgress = clamp(this.armProgress - armRatePerSec * dt, armMin, armMax);
                    break;
                default:
                    break;
            }
        }

        // Normalización angular para evitar deriva numérica
        if (this.chassisYaw > Math.PI * 2) this.chassisYaw -= Math.PI * 2;
        if (this.chassisYaw < -Math.PI * 2) this.chassisYaw += Math.PI * 2;

        this.leftTrackOffset = (this.leftTrackOffset + leftSpeed * dt) % 1;
        this.rightTrackOffset = (this.rightTrackOffset + rightSpeed * dt) % 1;

        if (this.hornPulse > 0) {
            this.hornPulse = Math.max(0, this.hornPulse - dt * 1.8);
        }

        return this.getJointAngles();
    }

    getJointAngles() {
        const p = this.armProgress;
        // Signos en mano derecha (+Z frente, +Y arriba, +X izquierda):
        // Rotación X negativa eleva la pluma hacia arriba; límites evitan golpear cabina o piso.
        return {
            chassisYaw: this.chassisYaw,
            turretYaw: this.turretYaw,
            boomPitch: 0.10 + (-0.82 - 0.10) * p,
            stickPitch: -0.35 + (0.52 - -0.35) * p,
            bucketPitch: -0.45 + (0.65 - -0.45) * p,
            leftTrackOffset: this.leftTrackOffset,
            rightTrackOffset: this.rightTrackOffset,
            gridOffsetX: this.gridOffsetX,
            gridOffsetZ: this.gridOffsetZ,
            lightsOn: this.lightsOn,
            engineOn: this.engineOn,
            demoMode: this.demoMode,
            hornPulse: this.hornPulse,
        };
    }
}