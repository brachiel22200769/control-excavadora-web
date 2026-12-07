import { CONFIG } from "./config.js";
import { SensorManager } from "./sensor-manager.js";
import { OrientationEngine } from "./orientation-engine.js";
import { ShakeEngine } from "./shake-engine.js";
import { CommandController } from "./command-controller.js";
import { ApiClient } from "./api-client.js";
import { WsClient } from "./ws-client.js";
import { UIManager } from "./ui.js";
import { initExcavator3DWidget } from "../../excavator-3d-widget.js";

const visor3D = initExcavator3DWidget();
const ui = new UIManager();
const api = new ApiClient();
const sensors = new SensorManager();
const orientEngine = new OrientationEngine();
const shakeEngine = new ShakeEngine();

const state = {
  apiOk: false,
  wsOk: false,
  user: null,
  vehicleId: null,
  allowedCommands: new Set(Object.keys(CONFIG.CATALOG_CODES).map(Number)),
  actionMap: { ...CONFIG.DEFAULT_ACTION_MAP },
  rafId: null,
  lastOrientEval: null,
  inFlightRequest: false,
  simShakeTimer: null,
};

function canEnableRealMode() {
  return Boolean(
    state.apiOk &&
      state.wsOk &&
      state.user &&
      state.vehicleId &&
      sensors.isActive() &&
      !sensors.isSimulated() &&
      orientEngine.isCalibrated()
  );
}

function refreshUIState() {
  ui.setSensorButtons({
    active: sensors.isActive(),
    simulated: sensors.isSimulated(),
    calibrated: orientEngine.isCalibrated(),
  });
  ui.setControlState({
    realModeEnabled: controller.realModeEnabled,
    canEnableReal: canEnableRealMode(),
    armed: controller.armed,
    requireNeutral: controller.requireNeutral,
    simulated: sensors.isSimulated(),
  });
}

async function dispatchRestCommand(code, reason) {
  if (!state.vehicleId || !api.getToken()) return;
  if (code !== CONFIG.THRESHOLDS.STOP_CODE && !state.allowedCommands.has(code)) {
    ui.log(`Comando ${code} deshabilitado en el catálogo de esta unidad.`, "warn");
    return;
  }
  if (state.inFlightRequest && code !== CONFIG.THRESHOLDS.STOP_CODE) return;

  state.inFlightRequest = true;
  const res = await api.sendMovement(state.vehicleId, code, CONFIG.COMMAND_ORIGIN);
  state.inFlightRequest = false;

  if (res.ok) {
    const label = `${res.data?.comando || CONFIG.CATALOG_CODES[code]} (${res.data?.codigo ?? code}) · HTTP ${res.status}`;
    ui.setHttpAck(label, false);
    ui.log(`REST OK -> ${label} [${reason}]`, "ok");
  } else {
    ui.setHttpAck(`Error: ${res.error}`, true);
    ui.log(`REST ERROR (${code}): ${res.error}`, "err");
    if (controller.armed || controller.realModeEnabled) {
      controller.setRealMode(false, "ERROR_HTTP");
      controller.disarmAndStop("ERROR_HTTP", false);
      refreshUIState();
    }
  }
}

const controller = new CommandController({
  onCommandEmit: ({ code, reason, realMode }) => {
    const modeLabel = realMode ? "REAL" : "LOCAL";
    ui.setRequestedCommand(code, modeLabel);
    if (!realMode) {
      ui.log(`[LOCAL] ${CONFIG.CATALOG_CODES[code]} (${code}) · ${reason}`, "info");
      return;
    }
    dispatchRestCommand(code, reason);
  },
  onStateChange: () => refreshUIState(),
});

const ws = new WsClient({
  onStatusChange: (status, label) => {
    state.wsOk = status === "OPEN";
    visor3D.setConnected(status === "OPEN" ? "on" : status === "ERROR" ? "err" : "off");
    ui.setWsStatus(status, label);
    ui.log(`WSS -> ${status}: ${label}`, status === "OPEN" ? "ok" : status === "ERROR" ? "err" : "warn");
    if (!state.wsOk && controller.realModeEnabled) {
      controller.setRealMode(false, "DESCONEXION_WSS");
      controller.disarmAndStop("DESCONEXION_WSS", false);
    }
    refreshUIState();
  },
  onEvent: (payload) => {
    ui.setWsEvent(payload);
    if (payload.status !== undefined) {
      visor3D.setCommand(payload.status, payload.comando_nombre);
    }
    ui.log(
      `WSS EVENTO -> ${payload.type || "MSG"} | status=${payload.status ?? "-"} (${payload.comando_nombre || ""})`,
      "ws"
    );
  },
  onRevoked: (motivo) => {
    ui.log(`Sesión revocada: ${motivo}`, "err");
    controller.setRealMode(false, "SESION_REVOCADA");
    controller.disarmAndStop("SESION_REVOCADA", false);
    clearSessionUI();
  },
});

async function checkHealth() {
  const res = await api.getHealth();
  state.apiOk = Boolean(res.ok && res.data?.api === "OK");
  ui.setApiHealth({ apiOk: state.apiOk, rdsStatus: res.data?.rds });
  if (!state.apiOk && controller.realModeEnabled) {
    controller.setRealMode(false, "API_NO_DISPONIBLE");
    controller.disarmAndStop("API_NO_DISPONIBLE", false);
  }
  refreshUIState();
}

async function selectVehicle(vehicleId) {
  const id = Number(vehicleId);
  if (!id || !api.getToken()) return;
  if (controller.armed) controller.disarmAndStop("CAMBIO_VEHICULO", true);
  state.vehicleId = id;

  const cmdRes = await api.getVehicleCommands(id);
  if (cmdRes.ok && Array.isArray(cmdRes.data)) {
    state.allowedCommands = new Set(cmdRes.data.filter((c) => c.activo).map((c) => Number(c.codigo)));
    ui.log(`Catálogo validado para unidad #${id} (${state.allowedCommands.size} activos).`, "ok");
  } else {
    ui.log(`No se pudo cargar catálogo de unidad #${id}: ${cmdRes.error}`, "warn");
  }
  ws.connect(id, api.getToken());
  refreshUIState();
}

function clearSessionUI() {
  sessionStorage.removeItem("excavadora_shared_session");
  ws.disconnect();
  api.setToken(null);
  state.user = null;
  state.vehicleId = null;
  ui.setAuthUI(null, []);
  refreshUIState();
}

function startLoop() {
  if (state.rafId) return;
  const tick = () => {
    if (!sensors.isActive()) {
      state.rafId = null;
      return;
    }
    state.rafId = requestAnimationFrame(tick);

    const now = performance.now();
    const snap = sensors.getSnapshot(now, CONFIG.THRESHOLDS.STALE_DATA_MS);
    const orientEval = orientEngine.evaluate(snap.orientation);
    const shakeEval = shakeEngine.evaluate(snap.motion ? snap.motion.worldAz : null, now);

    state.lastOrientEval = orientEval;

    const gestureText = shakeEval.pulseActive
      ? `${shakeEval.gesture} (${shakeEval.commandCode})`
      : shakeEval.isRecognizing
        ? shakeEval.gesture
        : `${orientEval.gesture} (${orientEval.commandCode})`;

    ui.updateTelemetry({
      orientation: snap.orientation,
      motion: snap.motion,
      relative: orientEval.relative,
      gestureText,
    });

    controller.processFrame(orientEval, shakeEval, now);
  };
  state.rafId = requestAnimationFrame(tick);
}

function stopSensorsAll(reason = "SENSORES_DESACTIVADOS") {
  if (controller.armed || controller.realModeEnabled) {
    controller.disarmAndStop(reason, true);
    controller.setRealMode(false, reason);
  }
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  sensors.stop();
  orientEngine.resetCalibration();
  shakeEngine.reset();
  state.lastOrientEval = null;
  ui.updateTelemetry({ orientation: null, motion: null, relative: null, gestureText: "Sensores inactivos" });
  ui.log(`Sensores desactivados y listeners retirados (${reason}).`, "warn");
  refreshUIState();
}

// --- Eventos de sensores y calibración ---
ui.el.btnStartSensors.addEventListener("click", async () => {
  try {
    ui.log("Solicitando permisos de sensores inerciales...", "info");
    await sensors.requestPermissionsAndStart();
    orientEngine.resetCalibration();
    shakeEngine.reset();
    startLoop();
    ui.log("Sensores activos. Presiona 'Calibrar neutral' antes de operar.", "ok");
    refreshUIState();
  } catch (err) {
    ui.log(`No se pudieron activar los sensores: ${err.message}`, "err");
  }
});

ui.el.btnStopSensors.addEventListener("click", () => stopSensorsAll("DESACTIVACION_USUARIO"));

ui.el.btnSimMode.addEventListener("click", () => {
  if (controller.realModeEnabled) {
    controller.setRealMode(false, "SIMULADOR_SOLO_LOCAL");
  }
  sensors.startSimulator();
  orientEngine.calibrate({ alpha: 0, beta: 0, gamma: 0 });
  shakeEngine.reset();
  ui.el.simAlpha.value = "0";
  ui.el.simBeta.value = "0";
  ui.el.simGamma.value = "0";
  startLoop();
  ui.log("Simulador de escritorio iniciado (exclusivo Modo Local).", "info");
  refreshUIState();
});

ui.el.btnCalibrate.addEventListener("click", () => {
  const snap = sensors.getSnapshot(performance.now(), CONFIG.THRESHOLDS.STALE_DATA_MS);
  if (!snap.orientation) {
    ui.log("No hay lectura válida de orientación para calibrar.", "warn");
    return;
  }
  orientEngine.calibrate(snap.orientation);
  shakeEngine.reset();
  ui.log(
    `Postura neutral calibrada (α=${snap.orientation.alpha.toFixed(1)}°, β=${snap.orientation.beta.toFixed(1)}°, γ=${snap.orientation.gamma.toFixed(1)}°).`,
    "ok"
  );
  refreshUIState();
});

// --- Modo real y habilitación mantenida (Dead-Man's Switch) ---
ui.el.switchRealMode.addEventListener("change", (e) => {
  const wantReal = e.target.checked;
  if (wantReal && !canEnableRealMode()) {
    e.target.checked = false;
    ui.log("Para habilitar envío real necesitas sensores físicos calibrados, sesión, API OK y WSS abierto.", "err");
    return;
  }
  controller.setRealMode(wantReal, "SWITCH_USUARIO");
  ui.log(wantReal ? `Modo REAL habilitado hacia unidad #${state.vehicleId}.` : "Vuelve a Modo LOCAL (simulación).", wantReal ? "ok" : "warn");
  refreshUIState();
});

const handleHoldStart = (e) => {
  e.preventDefault();
  if (!sensors.isActive() || !orientEngine.isCalibrated()) {
    ui.log("Activa y calibra los sensores antes de operar.", "warn");
    return;
  }
  const isNeutral = Boolean(state.lastOrientEval?.isNeutral);
  const res = controller.setHoldToOperate(true, isNeutral, "BOTON_MANTENER");
  if (!res.ok) {
    ui.log(res.message, "warn");
  } else {
    ui.log("Operación armada (mantén presionado para enviar movimientos).", "ok");
  }
};

const handleHoldEnd = () => {
  if (controller.holdToOperate || controller.armed) {
    controller.setHoldToOperate(false, false, "BOTON_MANTENER");
    ui.log("Botón soltado -> desarmado y STOP (13) solicitado.", "warn");
  }
};

ui.el.btnHoldOperate.addEventListener("pointerdown", handleHoldStart);
ui.el.btnHoldOperate.addEventListener("pointerup", handleHoldEnd);
ui.el.btnHoldOperate.addEventListener("pointerleave", handleHoldEnd);
ui.el.btnHoldOperate.addEventListener("pointercancel", handleHoldEnd);

ui.el.btnEmergencyStop.addEventListener("click", () => {
  controller.triggerEmergencyStop("BOTON_STOP_PRIORITARIO");
  ui.log("STOP prioritario (13) ejecutado.", "err");
});

// --- Controles del simulador de escritorio ---
const updateSimSliders = () => {
  sensors.setSimulatedOrientation({
    alpha: Number(ui.el.simAlpha.value),
    beta: Number(ui.el.simBeta.value),
    gamma: Number(ui.el.simGamma.value),
  });
};
ui.el.simAlpha.addEventListener("input", updateSimSliders);
ui.el.simBeta.addEventListener("input", updateSimSliders);
ui.el.simGamma.addEventListener("input", updateSimSliders);

ui.el.btnSimNeutral.addEventListener("click", () => {
  ui.el.simAlpha.value = "0";
  ui.el.simBeta.value = "0";
  ui.el.simGamma.value = "0";
  updateSimSliders();
});

function simulateVerticalShake(directionSign) {
  if (!sensors.isSimulated()) return;
  clearTimeout(state.simShakeTimer);
  sensors.setSimulatedMotion({ ax: 0, ay: 0, az: directionSign * 7.5 });
  state.simShakeTimer = setTimeout(() => {
    sensors.setSimulatedMotion({ ax: 0, ay: 0, az: -directionSign * 4.5 });
    state.simShakeTimer = setTimeout(() => {
      sensors.setSimulatedMotion({ ax: 0, ay: 0, az: 0 });
    }, 120);
  }, 150);
}
ui.el.btnSimShakeUp.addEventListener("click", () => simulateVerticalShake(1));
ui.el.btnSimShakeDown.addEventListener("click", () => simulateVerticalShake(-1));

// --- Umbrales ajustables y reasignación de acciones ---
ui.el.rangeDzTracks.addEventListener("input", (e) => {
  ui.el.txtDzTracks.textContent = e.target.value;
  orientEngine.setThresholds({ TRACKS_DEADZONE_DEG: Number(e.target.value) });
});
ui.el.rangeDzCabin.addEventListener("input", (e) => {
  ui.el.txtDzCabin.textContent = e.target.value;
  orientEngine.setThresholds({ CABIN_DEADZONE_DEG: Number(e.target.value) });
});
ui.el.rangeHoldMs.addEventListener("input", (e) => {
  ui.el.txtHoldMs.textContent = e.target.value;
  controller.setHoldConfirmMs(Number(e.target.value));
});
ui.el.rangeShakeTh.addEventListener("input", (e) => {
  ui.el.txtShakeTh.textContent = e.target.value;
  shakeEngine.setThresholds({ SHAKE_THRESHOLD_MS2: Number(e.target.value) });
});

function applyActionMap() {
  orientEngine.setActionMap(state.actionMap);
  shakeEngine.setActionMap(state.actionMap);
}

ui.buildActionMapControls(state.actionMap, (gestureKey, newCode) => {
  state.actionMap[gestureKey] = newCode;
  applyActionMap();
  ui.log(`Acción reasignada: ${gestureKey} -> ${CONFIG.CATALOG_CODES[newCode]} (${newCode})`, "info");
});

ui.el.btnResetMap.addEventListener("click", () => {
  state.actionMap = { ...CONFIG.DEFAULT_ACTION_MAP };
  applyActionMap();
  ui.buildActionMapControls(state.actionMap, (k, c) => {
    state.actionMap[k] = c;
    applyActionMap();
  });
  ui.log("Asignación de acciones restablecida a valores iniciales.", "info");
});

ui.buildAuxButtons((code) => {
  controller.triggerManualAux(code, "BOTON_AUXILIAR");
});

// --- Sesión REST + WSS ---
ui.el.loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await api.login(ui.el.inputUser.value, ui.el.inputPass.value);
  if (!res.ok) {
    ui.log(`Login fallido: ${res.error}`, "err");
    return;
  }
  ui.el.inputPass.value = "";
  state.user = res.data.usuario;
  const vRes = await api.getMyVehicles();
  const vehicles = vRes.ok && Array.isArray(vRes.data) ? vRes.data : [];
  ui.setAuthUI(state.user, vehicles);
  ui.log(`Sesión iniciada como ${state.user.username} (${state.user.rol}).`, "ok");
  if (vehicles.length) await selectVehicle(vehicles[0].id_vehiculo);
});

ui.el.btnGuest.addEventListener("click", async () => {
  const res = await api.startGuest();
  if (!res.ok) {
    ui.log(`Modo Invitado no disponible: ${res.error}`, "err");
    return;
  }
  state.user = res.data.usuario;
  const vehicles = res.data.vehiculo ? [res.data.vehiculo] : [];
  ui.setAuthUI(state.user, vehicles);
  ui.log("Sesión de Modo Invitado iniciada.", "ok");
  if (vehicles.length) await selectVehicle(vehicles[0].id_vehiculo);
});

ui.el.btnLogout.addEventListener("click", async () => {
  if (controller.armed || controller.realModeEnabled) {
    controller.disarmAndStop("LOGOUT", true);
    controller.setRealMode(false, "LOGOUT");
  }
  await api.logout();
  clearSessionUI();
  ui.log("Sesión cerrada.", "info");
});

ui.el.selectVehicle.addEventListener("change", (e) => {
  if (e.target.value) selectVehicle(Number(e.target.value));
});

ui.el.btnClearLog.addEventListener("click", () => ui.clearLog());

// --- Seguridad global (pestaña oculta, cierre, teclado Espacio) ---
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space") return;
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  e.preventDefault();
  controller.triggerEmergencyStop("TECLA_ESPACIO_STOP");
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && (controller.armed || controller.realModeEnabled)) {
    controller.disarmAndStop("PANTALLA_OCULTA", true);
    controller.setRealMode(false, "PANTALLA_OCULTA");
    ui.log("Pantalla oculta -> desarmado y STOP solicitado.", "warn");
  }
});

window.addEventListener("beforeunload", () => {
  if (controller.armed) controller.disarmAndStop("CIERRE_VENTANA", true);
  sensors.stop();
  ws.disconnect();
});

async function restoreSharedSession() {
  const raw = sessionStorage.getItem("excavadora_shared_session");
  if (!raw) return;

  try {
    const shared = JSON.parse(raw);
    if (!shared?.token || !shared?.user) return;

    api.setToken(shared.token);
    const vRes = await api.getMyVehicles();

    if (!vRes.ok) {
      api.setToken(null);
      sessionStorage.removeItem("excavadora_shared_session");
      ui.log("La sesión heredada expiró; inicia sesión manualmente.", "warn");
      return;
    }

    const vehicles = Array.isArray(vRes.data) ? vRes.data : [];
    state.user = shared.user;
    ui.setAuthUI(state.user, vehicles);
    ui.log(
      `Sesión heredada desde CONTROL como ${state.user.username || state.user.nombre} (${state.user.rol}).`,
      "ok"
    );

    if (vehicles.length) {
      const targetId = vehicles.some((v) => Number(v.id_vehiculo) === Number(shared.vehicleId))
        ? Number(shared.vehicleId)
        : Number(vehicles[0].id_vehiculo);

      if (ui.el.selectVehicle) {
        ui.el.selectVehicle.value = String(targetId);
      }
      await selectVehicle(targetId);
    } else {
      ui.log("Tu cuenta no tiene vehículos asignados.", "warn");
    }
  } catch {
    api.setToken(null);
    sessionStorage.removeItem("excavadora_shared_session");
  }
}

// Arranque inicial
ui.log(`Laboratorio Sensorial listo. API: ${CONFIG.API_BASE_URL}`, "info");
refreshUIState();
(async () => {
  await checkHealth();
  await restoreSharedSession();
})();
setInterval(checkHealth, CONFIG.HEALTH_POLL_MS);