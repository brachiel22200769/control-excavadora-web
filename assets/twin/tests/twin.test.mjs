import assert from 'node:assert/strict';
import { ExcavatorKinematics } from '../kinematics.js';
import { WssTwinBridge } from '../wss-bridge.js';

// 1. Prueba de límites de brazo (sin interpenetración)
{
    const k = new ExcavatorKinematics();
    k.applyCommand(10, 'GARRA ARRIBA', 1000);
    for (let i = 0; i < 100; i++) k.step(0.05, 1000 + i * 50);
    assert.equal(k.armProgress, 1.0, 'El brazo no debe superar el límite superior (1.0)');

    k.applyCommand(11, 'GARRA ABAJO', 7000);
    for (let i = 0; i < 100; i++) k.step(0.05, 7000 + i * 50);
    assert.equal(k.armProgress, 0.0, 'El brazo no debe bajar del límite inferior (0.0)');
}

// 2. Prueba de signos y orugas diferenciales (CMD 1 = Izquierda, CMD 4 = Derecha)
{
    const k = new ExcavatorKinematics();
    k.applyCommand(1, 'GIRANDO IZQUIERDA', 1000);
    const poseLeft = k.step(0.05, 1050);
    assert.ok(poseLeft.chassisYaw > 0, 'CMD 1 debe girar chasis a la izquierda (+Y)');
    assert.ok(poseLeft.leftTrackOffset < 0 && poseLeft.rightTrackOffset > 0, 'Orugas deben girar opuestas');

    k.reset();
    k.applyCommand(4, 'GIRANDO DERECHA', 2000);
    const poseRight = k.step(0.05, 2050);
    assert.ok(poseRight.chassisYaw < 0, 'CMD 4 debe girar chasis a la derecha (-Y)');
}

// 3. Prueba de STOP prioritario y watchdog visual
{
    const k = new ExcavatorKinematics();
    k.applyCommand(2, 'AVANZANDO', 1000);
    k.step(0.05, 20000); // > 15s sin STOP
    assert.equal(k.activeMotion, 13, 'El watchdog debe forzar STOP (13)');

    k.applyCommand(2, 'AVANZANDO', 21000);
    k.forceStop('WSS OFF');
    assert.equal(k.activeMotion, 13, 'forceStop debe detener de inmediato');
}

// 4. Prueba de filtro WSS (vehículo, duplicados y obsoletos)
{
    const b = new WssTwinBridge({ vehicleId: 1 });
    assert.equal(b.processPayload({ vehiculo: 2, status: 2 }).apply, false, 'Debe ignorar otro vehículo');
    assert.equal(b.processPayload({ vehiculo: 1, status: 2, seq: 10 }, 1000).apply, true, 'Debe aceptar válido');
    assert.equal(b.processPayload({ vehiculo: 1, status: 3, seq: 9 }, 1050).apply, false, 'Debe ignorar obsoleto');
    assert.equal(b.processPayload({ vehiculo: 1, status: 2, seq: 10 }, 1050).apply, false, 'Debe ignorar duplicado');
    assert.equal(b.processPayload({ vehiculo: 1, status: 13 }, 1060).apply, true, 'STOP 13 siempre pasa');
}

console.log('✅ Todas las pruebas unitarias de cinemática y WSS pasaron.');