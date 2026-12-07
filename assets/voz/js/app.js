import { CONFIG } from "./config.js";
import { ApiClient } from "./api-client.js";
import { AiClient } from "./ai-client.js";
import { WsClient } from "./ws-client.js";
import { AudioManager } from "./audio-manager.js";
import { CommandController } from "./command-controller.js";
import { UI } from "./ui.js";
import { AssistantManager } from "./assistant-manager.js";
import { initExcavator3DWidget } from '../../excavator-3d-widget.js';

const visor3D = initExcavator3DWidget();
const ui = new UI();
const api = new ApiClient();
const aiClient = new AiClient(api);

const state = {
  user: null,
  vehicleId: null,
  lastProposalData: null,
};

const controller = new CommandController({
  sendMovementFn: (vId, cmdId, origen) => api.sendMovement(vId, cmdId, origen),
  onLog: (msg, lvl) => ui.log(msg, lvl),
  onStateChange: (s) => {
    ui.setModeUI(s.realMode);
    if (!s.pendingProposal) {
      ui.el.btnConfirm.disabled = true;
      ui.el.btnReject.disabled = true;
    }
  },
});

const wsClient = new WsClient({
  onStatus: (status) => {
    ui.setWssStatus(status);
    visor3D.setConnected(status === 'connected' ? 'on' : 'err');
    if (status === "disconnected" && controller.realMode) {
      controller.disarm("WSS desconectado. Envío real desarmado; no se reenviarán comandos.");
    }
  },
  onMessage: (msg) => {
    const label = msg.comando_nombre || CONFIG.CATALOG[msg.status] || `status=${msg.status}`;
    visor3D.setCommand(msg.status, label);
    ui.log(
      `[EVENTO WSS] vehiculo=${msg.vehiculo ?? state.vehicleId} · status=${msg.status} (${label}) · tipo=${msg.type || "EVENTO"}`,
      "wss"
    );
  },
  onLog: (msg, lvl) => ui.log(msg, lvl),
});

const audioManager = new AudioManager({
  canvas: ui.el.waveCanvas,
  onTick: (sec) => ui.setRecordingUI(true, sec),
  onCancel: () => {
    ui.setRecordingUI(false, 0);
    ui.setAudioMeta("Grabación cancelada. Micrófono liberado.");
    ui.log("Grabación de voz cancelada por el usuario.", "info");
  },
  onError: (msg) => {
    ui.setRecordingUI(false, 0);
    ui.setAudioMeta(msg);
    ui.log(`[AUDIO] ${msg}`, "err");
  },
  onFinish: async ({ blob, mimeType, durationSec, sizeBytes }) => {
    ui.setRecordingUI(false, durationSec);
    const kb = (sizeBytes / 1024).toFixed(1);
    const provider = ui.el.selectProvider.value;
    ui.setAudioMeta(`Audio capturado: ${durationSec.toFixed(1)} s · ${kb} KB (${mimeType})`);
    ui.setIaStatus("warn", `Consultando ${provider}...`);
    ui.log(`[IA] Enviando audio (${durationSec.toFixed(1)} s, ${kb} KB) a /api/voice/interpret (${provider})...`, "ia");

    const res = await aiClient.interpretVoice({ blob, mimeType, durationSec, provider });
    ui.setLatency(res.latencyMs);

    if (!res.ok) {
      ui.setIaStatus("err", `HTTP ${res.status || "ERR"}`);
      const detail = res.data?.detail || "Error al interpretar el audio.";
      ui.log(`[IA ERROR HTTP ${res.status}] ${detail}`, "err");
      ui.renderProposal(null, false);
      return;
    }

    const proposal = res.data;
    state.lastProposalData = proposal;
    const verdict = controller.receiveProposal(proposal);
    ui.setIaStatus(verdict.accepted ? "ok" : "warn", `${proposal.proveedor.toUpperCase()} · ${proposal.latencia_ms} ms`);
    ui.renderProposal(proposal, verdict.accepted);

    if (verdict.accepted) {
      ui.log(
        `[PROPUESTA IA] "${proposal.transcripcion}" -> código ${proposal.codigo} (${proposal.comando_nombre}, ${proposal.duracion_ms} ms). Confirma o cancela.`,
        "ia"
      );
    } else {
      ui.log(`[PROPUESTA RECHAZADA] "${proposal.transcripcion || "—"}" -> ${proposal.motivo}`, "warn");
    }
  },
});

const assistant = new AssistantManager({
  onStatus: (st) => {
    ui.setAssistantState(st);
    if (st === "idle") ui.setAssistantLive("Asistente apagado.");
    if (st === "listening") ui.setAssistantLive('Escuchando... di "Dora" seguido de un comando.');
  },
  onHeard: (text, isFinal) => {
    ui.setAssistantLive(isFinal ? `🗣️ "${text}"` : `… ${text}`);
  },
  onError: (msg) => {
    ui.log(`[ASISTENTE] ${msg}`, "err");
    ui.setAssistantLive(msg);
  },
  onWakeCommand: async (phrase) => {
    const provider = ui.el.selectProvider.value;
    assistant.setBusy(true);
    ui.setIaStatus("warn", `Asistente (${provider})...`);
    ui.log(`[ASISTENTE] Activado por "${CONFIG.WAKE_WORD}": "${phrase}"`, "ia");

    const res = await aiClient.interpretText({ texto: phrase, provider });
    ui.setLatency(res.latencyMs);

    if (!res.ok) {
      ui.setIaStatus("err", `HTTP ${res.status || "ERR"}`);
      ui.log(`[ASISTENTE ERROR HTTP ${res.status}] ${res.data?.detail || "Error IA"}`, "err");
      assistant.setBusy(false);
      return;
    }

    const proposal = res.data;
    state.lastProposalData = proposal;
    const verdict = controller.receiveProposal(proposal);
    ui.setIaStatus(verdict.accepted ? "ok" : "warn", `${proposal.proveedor.toUpperCase()} · ${proposal.latencia_ms} ms`);

    if (!verdict.accepted) {
      ui.renderProposal(proposal, false);
      ui.log(`[ASISTENTE RECHAZADO] ${proposal.motivo}`, "warn");
      assistant.speak("Orden rechazada");
      assistant.setBusy(false);
      return;
    }

    // Ejecución automática sin confirmación manual
    ui.renderProposal(proposal, false);
    ui.log(`[ASISTENTE AUTO] Ejecutando código ${proposal.codigo} (${proposal.comando_nombre}) sin confirmación.`, "ok");
    const execRes = await controller.confirmProposal();
    if (execRes.latencyMs !== undefined) ui.setLatency(execRes.latencyMs);
    if (execRes.ok) {
      assistant.speak(`Ejecutando ${proposal.comando_nombre.toLowerCase()}`);
    }
    assistant.setBusy(false);
  },
});

async function checkHealth() {
  const res = await api.health();
  if (res.ok && res.data) {
    ui.setApiHealth(true, res.data.rds);
  } else {
    ui.setApiHealth(false, "SIN VERIFICAR");
  }
}

async function selectVehicle(vehicleId) {
  state.vehicleId = vehicleId ? Number(vehicleId) : null;
  if (!state.vehicleId) {
    wsClient.disconnect();
    controller.setVehicle(null, []);
    return;
  }

  const cmdRes = await api.getVehicleCommands(state.vehicleId);
  const commands = cmdRes.ok && Array.isArray(cmdRes.data) ? cmdRes.data : [];
  controller.setVehicle(state.vehicleId, commands);
  wsClient.connect(state.vehicleId, api.getToken());
  ui.log(`Unidad #${state.vehicleId} cargada (${commands.length} comandos activos).`, "info");
}

async function tryRestoreSharedSession() {
  try {
    const raw = sessionStorage.getItem("excavadora_shared_session");
    if (!raw) return false;

    const shared = JSON.parse(raw);
    const token = shared.token || shared.access_token;
    if (!token) return false;

    api.setToken(token);
    state.user = shared.user || {
      username: shared.username || "operador",
      rol: shared.rol || "USUARIO",
    };

    const vehRes = await api.getMyVehicles();
    if (!vehRes.ok || !Array.isArray(vehRes.data) || vehRes.data.length === 0) {
      api.setToken(null);
      state.user = null;
      return false;
    }

    const vehicles = vehRes.data;
    ui.setAuthUI(state.user, vehicles);

    const targetId = Number(shared.vehicleId || shared.id_vehiculo || vehicles[0].id_vehiculo);
    const exists = vehicles.some((v) => Number(v.id_vehiculo) === targetId);
    const selectedId = exists ? targetId : Number(vehicles[0].id_vehiculo);

    ui.el.selectVehicle.value = String(selectedId);
    await selectVehicle(selectedId);

    ui.log(`Sesión heredada desde Control (${state.user.username}) · Unidad #${selectedId}.`, "ok");
    return true;
  } catch (err) {
    ui.log("No se pudo restaurar la sesión compartida; inicia sesión manualmente.", "warn");
    return false;
  }
}

function clearSessionUI() {
  assistant.stop();
  audioManager.cancel();
  wsClient.disconnect();
  api.setToken(null);
  state.user = null;
  state.vehicleId = null;
  controller.disarm("Sesión cerrada.");
  ui.setAuthUI(null, []);
  ui.renderProposal(null, false);
}

// --- Eventos de Autenticación ---
ui.el.formLogin.addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = ui.el.inputUser.value.trim();
  const password = ui.el.inputPass.value;
  if (!username || !password) return;

  const res = await api.login(username, password);
  ui.setLatency(res.latencyMs);
  if (!res.ok) {
    ui.log(`Error de login (HTTP ${res.status}): ${res.data?.detail || "Credenciales inválidas"}`, "err");
    return;
  }

  api.setToken(res.data.access_token);
  state.user = res.data.usuario;
  const vRes = await api.getMyVehicles();
  const vehicles = vRes.ok && Array.isArray(vRes.data) ? vRes.data : [];
  ui.setAuthUI(state.user, vehicles);
  ui.log(`Sesión iniciada como ${state.user.username} (${state.user.rol}).`, "ok");
  if (vehicles.length) {
    await selectVehicle(vehicles[0].id_vehiculo);
  }
});

ui.el.btnGuest.addEventListener("click", async () => {
  const res = await api.guestLogin();
  ui.setLatency(res.latencyMs);
  if (!res.ok) {
    ui.log(`Modo invitado no disponible (HTTP ${res.status}): ${res.data?.detail || "Error"}`, "err");
    return;
  }
  api.setToken(res.data.access_token);
  state.user = res.data.usuario;
  const vehicles = res.data.vehiculo ? [res.data.vehiculo] : [];
  ui.setAuthUI(state.user, vehicles);
  ui.log("Sesión de Modo Invitado iniciada.", "ok");
  if (vehicles.length) {
    await selectVehicle(vehicles[0].id_vehiculo);
  }
});

ui.el.btnLogout.addEventListener("click", async () => {
  await api.logout();
  clearSessionUI();
});

ui.el.selectVehicle.addEventListener("change", (e) => {
  selectVehicle(e.target.value);
});

// --- Eventos de Voz y Control ---
ui.el.selectProvider.addEventListener("change", (e) => {
  ui.setIaStatus("warn", e.target.value === "gemini" ? "Gemini" : "Groq");
});

ui.el.chkRealMode.addEventListener("change", (e) => {
  if (e.target.checked && (!state.user || !state.vehicleId || !wsClient.isConnected())) {
    e.target.checked = false;
    ui.log("Para habilitar envío real necesitas sesión activa, unidad seleccionada y WSS conectado.", "warn");
    return;
  }
  controller.setRealMode(e.target.checked);
});

ui.el.btnRecord.addEventListener("click", () => {
  if (!state.user) {
    ui.log("Inicia sesión primero para autenticar el servicio auxiliar de IA.", "warn");
    return;
  }
  assistant.stop();
  if (audioManager.isRecording()) {
    audioManager.stop();
  } else {
    audioManager.start();
  }
});

ui.el.btnCancelRec.addEventListener("click", () => audioManager.cancel());

ui.el.btnConfirm.addEventListener("click", async () => {
  const res = await controller.confirmProposal();
  if (res.latencyMs !== undefined) ui.setLatency(res.latencyMs);
  ui.renderProposal(state.lastProposalData, false);
});

ui.el.btnReject.addEventListener("click", () => {
  controller.clearProposal("Propuesta descartada manualmente.");
  ui.renderProposal(null, false);
});

ui.el.btnStopDirect.addEventListener("click", async () => {
  assistant.stop();
  audioManager.cancel();
  const res = await controller.stopDirect("Botón STOP DIRECTO (13)");
  if (res?.latencyMs !== undefined) ui.setLatency(res.latencyMs);
  ui.renderProposal(null, false);
});

ui.el.btnClearLog.addEventListener("click", () => ui.clearLog());

// --- Asistente inteligente ---
ui.el.btnToggleAssistant.addEventListener("click", () => {
  if (!state.user) {
    ui.log("Inicia sesión primero para usar el asistente inteligente.", "warn");
    return;
  }
  if (assistant.isActive()) {
    assistant.stop();
    ui.log("Asistente inteligente detenido.", "info");
  } else {
    audioManager.cancel();
    assistant.start();
    ui.log('Asistente inteligente activo. Di "Dora" seguido de un comando.', "ok");
  }
});

ui.el.chkAssistantVoice.addEventListener("change", (e) => {
  assistant.setVoiceReply(e.target.checked);
});

// --- Accesibilidad por teclado ---
document.addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

  if (e.code === "Space") {
    e.preventDefault();
    ui.el.btnStopDirect.click();
  } else if (e.key.toLowerCase() === "r") {
    e.preventDefault();
    ui.el.btnRecord.click();
  } else if (e.key === "Enter" && !ui.el.btnConfirm.disabled) {
    e.preventDefault();
    ui.el.btnConfirm.click();
  } else if (e.key === "Escape") {
    if (audioManager.isRecording()) ui.el.btnCancelRec.click();
    else if (!ui.el.btnReject.disabled) ui.el.btnReject.click();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    assistant.stop();
    audioManager.cancel();
    if (controller.realMode) {
      controller.stopDirect("Pestaña oculta o pantalla bloqueada");
      controller.disarm("Envío real desarmado al ocultar la pantalla.");
    }
  }
});

// --- Arranque inicial ---
ui.log(`Control por Voz IA listo. Palabra clave: "${CONFIG.WAKE_WORD}". Arranca en Modo Local.`, "info");
ui.setIaStatus("warn", "Gemini");
await checkHealth();
await tryRestoreSharedSession();
setInterval(checkHealth, CONFIG.HEALTH_POLL_MS);