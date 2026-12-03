import { CONFIG } from "./config.js";

function formatHoraLocal(date = new Date()) {
  return date.toLocaleTimeString("es-MX", {
    hour12: false,
    timeZone: "America/Mexico_City",
  });
}

export class UIManager {
  constructor() {
    this.el = {
      ledApi: document.getElementById("ledApi"),
      txtApi: document.getElementById("txtApi"),
      ledRds: document.getElementById("ledRds"),
      txtRds: document.getElementById("txtRds"),
      ledWss: document.getElementById("ledWss"),
      txtWss: document.getElementById("txtWss"),

      badgeModo: document.getElementById("badgeModo"),
      badgeFps: document.getElementById("badgeFps"),
      videoInput: document.getElementById("videoInput"),
      overlayCanvas: document.getElementById("overlayCanvas"),
      cameraPlaceholder: document.getElementById("cameraPlaceholder"),

      btnStartCam: document.getElementById("btnStartCam"),
      btnStopCam: document.getElementById("btnStopCam"),
      btnCalibrate: document.getElementById("btnCalibrate"),
      btnToggleArm: document.getElementById("btnToggleArm"),
      btnEmergencyStop: document.getElementById("btnEmergencyStop"),

      rangeHoldMs: document.getElementById("rangeHoldMs"),
      valHoldMs: document.getElementById("valHoldMs"),
      rangeDeadzone: document.getElementById("rangeDeadzone"),
      valDeadzone: document.getElementById("valDeadzone"),
      rangeFps: document.getElementById("rangeFps"),
      valFps: document.getElementById("valFps"),

      badgeAuth: document.getElementById("badgeAuth"),
      loginForm: document.getElementById("loginForm"),
      inputUser: document.getElementById("inputUser"),
      inputPass: document.getElementById("inputPass"),
      btnLogin: document.getElementById("btnLogin"),
      btnGuest: document.getElementById("btnGuest"),
      btnLogout: document.getElementById("btnLogout"),
      selectVehicle: document.getElementById("selectVehicle"),

      txtHands: document.getElementById("txtHands"),
      txtGesture: document.getElementById("txtGesture"),
      txtScores: document.getElementById("txtScores"),
      txtRequested: document.getElementById("txtRequested"),
      txtHttpAck: document.getElementById("txtHttpAck"),
      txtWsEvent: document.getElementById("txtWsEvent"),

      btnClearLog: document.getElementById("btnClearLog"),
      eventConsole: document.getElementById("eventConsole"),
    };
  }

  _setLed(ledEl, state) {
    ledEl.className = "led";
    if (state === "ok") ledEl.classList.add("led-ok");
    else if (state === "warn") ledEl.classList.add("led-warn");
    else if (state === "err") ledEl.classList.add("led-err");
    else ledEl.classList.add("led-off");
  }

  setApiHealth({ apiOk, rdsStatus }) {
    this._setLed(this.el.ledApi, apiOk ? "ok" : "err");
    this.el.txtApi.textContent = apiOk ? "OK" : "Sin conexión";

    if (!apiOk) {
      this._setLed(this.el.ledRds, "warn");
      this.el.txtRds.textContent = "Sin verificar";
      return;
    }

    const rdsOk = String(rdsStatus || "").toUpperCase() === "OK";
    this._setLed(this.el.ledRds, rdsOk ? "ok" : "warn");
    this.el.txtRds.textContent = rdsOk ? "OK" : "Sin verificar";
  }

  setWsStatus(status, label) {
    const map = {
      OPEN: "ok",
      CONNECTING: "warn",
      RECONNECTING: "warn",
      ERROR: "err",
      CLOSED: "off",
    };
    this._setLed(this.el.ledWss, map[status] || "off");
    this.el.txtWss.textContent = label || status;
  }

  setCameraState(active) {
    this.el.cameraPlaceholder.classList.toggle("d-none", active);
    this.el.btnStartCam.disabled = active;
    this.el.btnStopCam.disabled = !active;
    this.el.btnCalibrate.disabled = !active;
    if (!active) {
      this.el.badgeFps.textContent = "0 FPS";
      const ctx = this.el.overlayCanvas.getContext("2d");
      ctx.clearRect(0, 0, this.el.overlayCanvas.width, this.el.overlayCanvas.height);
    }
  }

  setArmControls({ armed, canArm }) {
    this.el.btnToggleArm.disabled = !armed && !canArm;
    if (armed) {
      this.el.btnToggleArm.textContent = "🔓 Deshabilitar envío real";
      this.el.btnToggleArm.className = "btn btn-success fw-bold";
      this.el.badgeModo.textContent = "ENVÍO REAL HABILITADO (REST + WSS)";
      this.el.badgeModo.className = "badge bg-success";
    } else {
      this.el.btnToggleArm.textContent = "🔒 Habilitar envío real";
      this.el.btnToggleArm.className = "btn btn-outline-success";
      this.el.badgeModo.textContent = "MODO LOCAL (SIMULACIÓN)";
      this.el.badgeModo.className = "badge bg-info text-dark";
    }
  }

  setAuthUI(user, vehicles = []) {
    const loggedIn = Boolean(user);
    this.el.badgeAuth.textContent = loggedIn ? `${user.username} (${user.rol})` : "Sin sesión";
    this.el.badgeAuth.className = loggedIn ? "badge bg-success" : "badge bg-secondary";
    this.el.btnLogout.classList.toggle("d-none", !loggedIn);
    this.el.btnLogin.disabled = loggedIn;
    this.el.btnGuest.disabled = loggedIn;
    this.el.inputUser.disabled = loggedIn;
    this.el.inputPass.disabled = loggedIn;

    this.el.selectVehicle.replaceChildren();
    if (!vehicles.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "—";
      this.el.selectVehicle.appendChild(opt);
      this.el.selectVehicle.disabled = true;
      return;
    }

    for (const v of vehicles) {
      const opt = document.createElement("option");
      opt.value = String(v.id_vehiculo);
      opt.textContent = `#${v.id_vehiculo} · ${v.nombre}`;
      this.el.selectVehicle.appendChild(opt);
    }
    this.el.selectVehicle.disabled = false;
  }

  setDetectionMetrics(evaluation) {
    if (!evaluation.handsSummary.length) {
      this.el.txtHands.textContent = "Ninguna";
      this.el.txtScores.textContent = "—";
    } else {
      this.el.txtHands.textContent = evaluation.handsSummary
        .map((h) => `${h.handedness === "Left" ? "Izq" : "Der"} (${Math.round(h.handednessScore * 100)}%)`)
        .join(" + ");
      this.el.txtScores.textContent = `Heurístico: ${Math.round(evaluation.heuristicScore * 100)}%`;
    }

    const cmdName = evaluation.commandCode ? CONFIG.CATALOG_CODES[evaluation.commandCode] : "NINGUNO";
    this.el.txtGesture.textContent = `${evaluation.gestureName} → ${cmdName}`;
  }

  setRequestedCommand(code, modeLabel) {
    const name = CONFIG.CATALOG_CODES[code] || `CMD ${code}`;
    this.el.txtRequested.textContent = `${name} (${code}) · ${modeLabel}`;
  }

  setHttpAck(text, isError = false) {
    this.el.txtHttpAck.textContent = text;
    this.el.txtHttpAck.className = isError ? "text-danger" : "text-success";
  }

  setWsEvent(payload) {
    const hora = formatHoraLocal(payload.receivedAt || new Date());
    const name = payload.comando_nombre || CONFIG.CATALOG_CODES[payload.status] || `CMD ${payload.status ?? "?"}`;
    const type = payload.type || "EVENTO";
    this.el.txtWsEvent.textContent = `[${hora}] ${type}: ${name} (${payload.status ?? "-"})`;
    this.el.txtWsEvent.className = "text-info";
  }

  setFps(fps) {
    this.el.badgeFps.textContent = `${fps} FPS`;
  }

  log(message, level = "info") {
    const li = document.createElement("li");
    li.className = `log-${level}`;
    li.textContent = `[${formatHoraLocal()}] ${message}`;
    this.el.eventConsole.prepend(li);

    while (this.el.eventConsole.children.length > CONFIG.MAX_LOG_ENTRIES) {
      this.el.eventConsole.removeChild(this.el.eventConsole.lastElementChild);
    }
  }

  clearLog() {
    this.el.eventConsole.replaceChildren();
  }
}