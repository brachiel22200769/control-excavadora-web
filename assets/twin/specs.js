export const CMD_CATALOG = Object.freeze({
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
});

export const TWIN_SPECS = Object.freeze({
    modelName: 'Excavadora RC 970 TOP / TRUCK (Escala 1:18)',
    assumptionsDeclared: true,
    dimensions: {
        trackLength: 0.19,
        trackHeight: 0.042,
        trackWidth: 0.032,
        trackGauge: 0.093, // distancia entre centros de orugas
        bodyLength: 0.145,
        bodyWidth: 0.105,
        bodyHeight: 0.052,
        cabinLength: 0.068,
        cabinWidth: 0.050,
        cabinHeight: 0.062,
        boomSeg1: 0.105,
        boomSeg2: 0.095,
        stickLength: 0.115,
        bucketWidth: 0.046,
    },
    speeds: {
        linearMps: 0.24,      // m/s avance/retroceso estimado
        chassisYawRps: 1.25,  // rad/s giro diferencial de orugas
        turretYawRps: 1.15,   // rad/s giro de cabina
        armRatePerSec: 0.55,  // progreso normalizado por segundo
    },
    limits: {
        turretMinRad: -Math.PI * 1.88, // -340° aprox.
        turretMaxRad: Math.PI * 1.88,  // +340° aprox.
        armMin: 0.0,
        armMax: 1.0,
        maxDeltaSec: 0.05,             // acote de delta para evitar saltos numéricos
        maxContinuousMs: 15000,        // watchdog visual si no llega STOP
    },
});