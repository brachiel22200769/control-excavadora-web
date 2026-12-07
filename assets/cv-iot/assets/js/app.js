import { CONFIG } from "./config.js";
import { CameraManager } from "./camera.js";
import { HandTracker } from "./hand-tracker.js";
import { GestureEngine } from "./gesture-engine.js";
import { CommandController } from "./command-controller.js";
import { ApiClient } from "./api-client.js";
import { WsClient } from "./ws-client.js";
import { UIManager } from "./ui.js";
import { initExcavator3DWidget } from "../../../excavator-3d-widget.js";

const visor3D = initExcavator3DWidget();
const ui = new UIManager();
const api = new ApiClient();
const camera = new CameraManager(ui.el.videoInput, {
  width: CONFIG.CAMERA.WIDTH,
  height: CONFIG.CAMERA.HEIGHT,
});
const tracker = new HandTracker({ mirror: CONFIG.CAMERA.MIRROR });
const engine = new GestureEngine();

const state = {
  apiOk: false,
  wsOk: false,
  user: null,
  vehicleId: null,
  runningLoop: false,
  rafId: null,
  maxFps: CONFIG.CAMERA.DEFAULT_MAX_FPS,
  lastInferenceMs: 0,
  lastVideoTime: -1,
  lastHands: [],
  fpsCounter: 0,
  fpsWindowStart: performance.now(),
  inFlightRequest: false,
};

function canArmRealControl() {
  return Boolean(state.apiOk && state.wsOk && state.user && state.vehicleId && camera.isActive());
}

function refreshArmButton() {
  ui.setArmControls({ armed: controller.armed, canArm: canArmRealControl() });
}

async function dispatchRestCommand(code, reason) {
  if (!state.vehicleId || !api.getToken()) return;
  // Evita ráfagas simultáneas salvo paro prioritario (13)
  if (state.inFlightRequest && code !== CONFIG.CONTROL.STOP_CODE) return;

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
    if (controller.armed) {
      controller.disarmAndStop("ERROR_HTTP", false);
      refreshArmButton();
    }
  }
}

const controller = new CommandController({
  onCommandEmit: ({ code, reason, armed }) => {
    const mode = armed ? "REAL" : "LOCAL";
    ui.setRequestedCommand(code, mode);
    if (!armed) {
      ui.log(`[SIMULACIÓN] Comando ${CONFIG.CATALOG_CODES[code]} (${code}) · Motivo: ${reason}`, "info");
      return;
    }
    dispatchRestCommand(code, reason);
  },
  onStateChange: () => {
    refreshArmButton();
  },
});

const ws = new WsClient({
  onStatusChange: (status, label) => {
    state.wsOk = status === "OPEN";
    visor3D.setConnected(status === "OPEN" ? "on" : status === "ERROR" ? "err" : "off");
    ui.setWsStatus(status, label);
    ui.log(`WSS -> ${status}: ${label}`, status === "OPEN" ? "ok" : status === "ERROR" ? "err" : "warn");

    if (!state.wsOk && controller.armed) {
      controller.disarmAndStop("DESCONEXION_WSS", true);
    }
    refreshArmButton();
  },
  onEvent: (payload) => {
    ui.setWsEvent(payload);
    if (payload.status !== undefined) {
      visor3D.setCommand(payload.status, payload.comando_nombre);
    }
    ui.log(`WSS EVENTO -> ${payload.type || "MSG"} | status=${payload.status ?? "-"} (${payload.comando_nombre || ""})`, "ws");
  },
  onRevoked: (motivo) => {
    ui.log(`Sesión revocada: ${motivo}`, "err");
    controller.disarmAndStop("SESION_REVOCADA", false);
    clearSessionUI();
  },
});

async function checkHealth() {
  const res = await api.getHealth();
  state.apiOk = Boolean(res.ok && res.data?.api === "OK");
  ui.setApiHealth({ apiOk: state.apiOk, rdsStatus: res.data?.rds });

  if (!state.apiOk && controller.armed) {
    controller.disarmAndStop("API_NO_DISPONIBLE", false);
  }
  refreshArmButton();
}

async function selectVehicle(vehicleId) {
  const id = Number(vehicleId);
  if (!id || !api.getToken()) return;

  if (controller.armed) {
    controller.disarmAndStop("CAMBIO_VEHICULO", true);
  }
  state.vehicleId = id;
  const cmdRes = await api.getVehicleCommands(id);
  if (cmdRes.ok) {
    ui.log(`Catálogo validado para unidad #${id} (${cmdRes.data.length} comandos)`, "ok");
  } else {
    ui.log(`No se pudo cargar catálogo de unidad #${id}: ${cmdRes.error}`, "warn");
  }
  ws.connect(id, api.getToken());
  refreshArmButton();
}

function clearSessionUI() {
  sessionStorage.removeItem("excavadora_shared_session");
  ws.disconnect();
  api.setToken(null);
  state.user = null;
  state.vehicleId = null;
  ui.setAuthUI(null, []);
  refreshArmButton();
}

async function startCameraAndTracker() {
  try {
    ui.log("Solicitando permiso de cámara...", "info");
    const dims = await camera.start();
    ui.el.overlayCanvas.width = dims.width;
    ui.el.overlayCanvas.height = dims.height;

    ui.log(`Cargando MediaPipe Hand Landmarker v${CONFIG.MEDIAPIPE.VERSION}...`, "info");
    await tracker.init();

    ui.setCameraState(true);
    state.runningLoop = true;
    state.lastVideoTime = -1;
    state.fpsCounter = 0;
    state.fpsWindowStart = performance.now();
    ui.log(`Cámara activa (${dims.width}x${dims.height}). Inicia en modo simulación local.`, "ok");
    refreshArmButton();
    loop();
  } catch (err) {
    camera.stop();
    ui.setCameraState(false);
    ui.log(`Error al iniciar cámara/MediaPipe: ${err.message}`, "err");
  }
}

function stopCameraAndTracker(reason = "CIERRE_CAMARA") {
  state.runningLoop = false;
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  if (controller.armed) {
    controller.disarmAndStop(reason, true);
  }
  camera.stop();
  tracker.close();
  state.lastHands = [];
  ui.setCameraState(false);
  ui.log(`Cámara cerrada y tracks liberados (${reason}).`, "warn");
  refreshArmButton();
}

function loop() {
  if (!state.runningLoop) return;
  state.rafId = requestAnimationFrame(loop);

  const now = performance.now();
  const minInterval = 1000 / state.maxFps;
  if (now - state.lastInferenceMs < minInterval) return;

  const video = ui.el.videoInput;
  if (video.readyState < 2 || video.currentTime === state.lastVideoTime) return;

  state.lastInferenceMs = now;
  state.lastVideoTime = video.currentTime;

  const hands = tracker.detect(video, now);
  state.lastHands = hands;
  tracker.drawFrame(ui.el.overlayCanvas, video, hands);

  const evaluation = engine.evaluate(hands);
  ui.setDetectionMetrics(evaluation);
  controller.processEvaluation(evaluation, now);

  state.fpsCounter += 1;
  if (now - state.fpsWindowStart >= 1000) {
    ui.setFps(state.fpsCounter);
    state.fpsCounter = 0;
    state.fpsWindowStart = now;
  }
}

// --- Eventos de interfaz ---
ui.el.btnStartCam.addEventListener("click", startCameraAndTracker);
ui.el.btnStopCam.addEventListener("click", () => stopCameraAndTracker("CIERRE_USUARIO"));

ui.el.btnCalibrate.addEventListener("click", () => {
  const updated = engine.calibrateFromHands(state.lastHands);
  if (updated.length) {
    ui.log(`Centro calibrado para mano(s): ${updated.join(", ")}`, "ok");
  } else {
    engine.resetCalibration();
    ui.log("No había manos visibles; calibración restablecida a 0.", "warn");
  }
});

ui.el.btnToggleArm.addEventListener("click", () => {
  if (controller.armed) {
    controller.disarmAndStop("DESARMADO_USUARIO", true);
    ui.log("Envío real deshabilitado (vuelve a simulación local).", "warn");
    return;
  }
  if (!canArmRealControl()) {
    ui.log("No se puede armar: requiere cámara activa, sesión iniciada, API OK y WSS abierto.", "err");
    return;
  }
  controller.setArmed(true, "ARMADO_USUARIO");
  ui.log(`Envío real HABILITADO hacia unidad #${state.vehicleId}.`, "ok");
});

ui.el.btnEmergencyStop.addEventListener("click", () => {
  controller.triggerEmergencyStop("BOTON_DETENER_PRIORITARIO", true);
});

ui.el.rangeHoldMs.addEventListener("input", (e) => {
  ui.el.valHoldMs.textContent = e.target.value;
  controller.setHoldConfirmMs(Number(e.target.value));
});

ui.el.rangeDeadzone.addEventListener("input", (e) => {
  ui.el.valDeadzone.textContent = e.target.value;
  engine.setThresholds({ DEADZONE: Number(e.target.value) });
});

ui.el.rangeFps.addEventListener("input", (e) => {
  ui.el.valFps.textContent = e.target.value;
  state.maxFps = Number(e.target.value);
});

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
  if (vehicles.length) {
    await selectVehicle(vehicles[0].id_vehiculo);
  } else {
    ui.log("Tu cuenta no tiene vehículos asignados.", "warn");
  }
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
  if (vehicles.length) {
    await selectVehicle(vehicles[0].id_vehiculo);
  }
});

ui.el.btnLogout.addEventListener("click", async () => {
  if (controller.armed) {
    controller.disarmAndStop("LOGOUT", true);
  }
  await api.logout();
  clearSessionUI();
  ui.log("Sesión cerrada correctamente.", "info");
});

ui.el.selectVehicle.addEventListener("change", (e) => {
  if (e.target.value) selectVehicle(Number(e.target.value));
});

ui.el.btnClearLog.addEventListener("click", () => ui.clearLog());

// Atajo de teclado seguro: barra espaciadora -> DETENER (13)
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space") return;
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  e.preventDefault();
  controller.triggerEmergencyStop("TECLA_ESPACIO_STOP", true);
});

// Seguridad ante pestaña oculta o cierre de ventana
document.addEventListener("visibilitychange", () => {
  if (document.hidden && controller.armed) {
    controller.disarmAndStop("PAGINA_OCULTA", true);
    ui.log("Página oculta: control desarmado y STOP solicitado.", "warn");
  }
});

window.addEventListener("beforeunload", () => {
  if (controller.armed) {
    controller.disarmAndStop("CIERRE_VENTANA", true);
  }
  camera.stop();
  tracker.close();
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
ui.log(`Laboratorio CV listo. API configurada en ${CONFIG.API_BASE_URL}`, "info");
(async () => {
  await checkHealth();
  await restoreSharedSession();
})();
setInterval(checkHealth, CONFIG.HEALTH_POLL_MS);