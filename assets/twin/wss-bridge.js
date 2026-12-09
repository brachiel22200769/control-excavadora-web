export class WssTwinBridge {
    constructor({ vehicleId = null, dedupeWindowMs = 120 } = {}) {
        this.vehicleId = vehicleId;
        this.dedupeWindowMs = dedupeWindowMs;
        this.lastSeq = -1;
        this.lastSignature = '';
        this.lastEventMs = 0;
        this.connected = false;
        this.poseSource = 'POSE ESTIMADA (Sin encoders)';
    }

    setVehicleId(id) {
        this.vehicleId = id ? Number(id) : null;
        this.lastSeq = -1;
        this.lastSignature = '';
    }

    setConnected(isConnected) {
        this.connected = Boolean(isConnected);
        if (!this.connected) {
            // Al reconectar no se hace replay de secuencias viejas
            this.lastSeq = -1;
            this.lastSignature = '';
        }
    }

    processPayload(payload, nowMs = Date.now()) {
        if (!payload || typeof payload !== 'object') {
            return { apply: false, reason: 'PAYLOAD_INVALIDO' };
        }

        // 1. Filtrar por vehículo activo si ambos existen
        if (this.vehicleId && payload.vehiculo !== undefined && Number(payload.vehiculo) !== this.vehicleId) {
            return { apply: false, reason: 'OTRO_VEHICULO' };
        }

        // 2. Ignorar eventos sin código de comando
        if (payload.status === undefined || payload.status === null) {
            return { apply: false, reason: 'SIN_STATUS' };
        }

        const code = Number(payload.status);
        if (!Number.isInteger(code) || code < 1 || code > 13) {
            return { apply: false, reason: 'CODIGO_FUERA_DE_RANGO' };
        }

        // 3. Ignorar eventos obsoletos si existe número de secuencia
        const seq = payload.seq ?? payload.sequence ?? payload.id_evento;
        if (seq !== undefined && Number.isFinite(Number(seq))) {
            const nSeq = Number(seq);
            if (nSeq <= this.lastSeq) {
                return { apply: false, reason: 'EVENTO_OBSOLETO' };
            }
            this.lastSeq = nSeq;
        }

        // 4. Ignorar duplicados exactos en ventana corta (salvo toggles 5,6,7,8 y STOP 13)
        const isPriorityOrToggle = [5, 6, 7, 8, 13].includes(code);
        const signature = `${payload.vehiculo ?? ''}:${code}:${payload.type ?? ''}:${seq ?? ''}`;
        if (!isPriorityOrToggle && signature === this.lastSignature && nowMs - this.lastEventMs < this.dedupeWindowMs) {
            return { apply: false, reason: 'DUPLICADO' };
        }

        this.lastSignature = signature;
        this.lastEventMs = nowMs;

        return {
            apply: true,
            code,
            name: payload.comando_nombre || null,
            eventType: payload.type || 'EVENTO_WSS',
            estimatedPose: true,
        };
    }
}