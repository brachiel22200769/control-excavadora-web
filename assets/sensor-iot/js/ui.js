import { CONFIG } from "./config.js";

const ACTION_LABELS = {
  TILT_FORWARD: "Inclinar adelante (Beta -)",
  TILT_BACKWARD: "Inclinar atrás (Beta +)",
  TILT_LEFT: "Inclinar izquierda (Gamma -)",
  TILT_RIGHT: "Inclinar derecha (Gamma +)",
  ROTATE_LEFT: "Rotar izquierda (Alpha +)",
  ROTATE_RIGHT: "Rotar derecha (Alpha -)",
  SHAKE_UP: "Sacudida arriba (Z +)",
  SHAKE_DOWN: "Sacudida abajo (Z -)",
};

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
      badgeArm: document.getElementById("badgeArm"),
      badgeCalib: document.getElementById("badgeCalib"),

      phoneModel: document.getElementById("phoneModel"),
      valAlpha: document.getElementById("valAlpha"),
      valBeta: document.getElementById("valBeta"),
      valGamma: document.getElementById("valGamma"),
      valRelAlpha: document.getElementById("valRelAlpha"),
      valRelBeta: document.getElementById("valRelBeta"),
      valRelGamma: document.getElementById("valRelGamma"),
      valAx: document.getElementById("valAx"),
      valAy: document.getElementById("valAy"),
      valAz: document.getElementById("valAz"),
      valWorldAz: document.getElementById("valWorldAz"),
      txtGravMode: document.getElementById("txtGravMode"),

      btnStartSensors: document.getElementById("btnStartSensors"),
      btnStopSensors: document.getElementById("btnStopSensors"),
      btnCalibrate: document.getElementById("btnCalibrate"),
      btnSimMode: document.getElementById("btnSimMode"),
      switchRealMode: document.getElementById("switchRealMode"),
      btnHoldOperate: document.getElementById("btnHoldOperate"),
      btnEmergencyStop: document.getElementById("btnEmergencyStop"),

      simPanel: document.getElementById("simPanel"),
      simAlpha: document.getElementById("simAlpha"),
      simBeta: document.getElementById("simBeta"),
      simGamma: document.getElementById("simGamma"),
      btnSimShakeUp: document.getElementById("btnSimShakeUp"),
      btnSimShakeDown: document.getElementById("btnSimShakeDown"),
      btnSimNeutral: document.getElementById("btnSimNeutral"),

      rangeDzTracks: document.getElementById("rangeDzTracks"),
      txtDzTracks: document.getElementById("txtDzTracks"),
      rangeDzCabin: document.getElementById("rangeDzCabin"),
      txtDzCabin: document.getElementById("txtDzCabin"),
      rangeHoldMs: document.getElementById("rangeHoldMs"),
      txtHoldMs: document.getElementById("txtHoldMs"),
      rangeShakeTh: document.getElementById("rangeShakeTh"),
      txtShakeTh: document.getElementById("txtShakeTh"),

      auxButtonsWrap: document.getElementById("auxButtonsWrap"),
      actionMapGrid: document.getElementById("actionMapGrid"),
      btnResetMap: document.getElementById("btnResetMap"),

      loginForm: document.getElementById("loginForm"),
      inputUser: document.getElementById("inputUser"),
      inputPass: document.getElementById("inputPass"),
      btnLogin: document.getElementById("btnLogin"),
      btnGuest: document.getElementById("btnGuest"),
      btnLogout: document.getElementById("btnLogout"),
      badgeAuth: document.getElementById("badgeAuth"),
      selectVehicle: document.getElementById("selectVehicle"),

      txtGesture: document.getElementById("txtGesture"),
      txtRequested: document.getElementById("txtRequested"),
      txtHttpAck: document.getElementById("txtHttpAck"),
      txtWsEvent: document.getElementById("txtWsEvent"),
      eventConsole: document.getElementById("eventConsole"),
      btnClearLog: document.getElementById("btnClearLog"),
    };
  }

  buildAuxButtons(onAuxClick) {
    this.el.auxButtonsWrap.textContent = "";
    CONFIG.AUX_BUTTONS.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-sm btn-outline-warning";
      btn.textContent = item.label;
      btn.dataset.code = String(item.code);
      btn.addEventListener("click", () => onAuxClick(item.code));
      this.el.auxButtonsWrap.appendChild(btn);
    });
  }

  buildActionMapControls(currentMap, onChange) {
    this.el.actionMapGrid.textContent = "";
    Object.entries(ACTION_LABELS).forEach(([key, label]) => {
      const col = document.createElement("div");
      col.className = "col-12 col-sm-6";

      const lbl = document.createElement("label");
      lbl.className = "form-label small text-secondary mb-1";
      lbl.textContent = label;
      lbl.htmlFor = `map_${key}`;

      const sel = document.createElement("select");
      sel.id = `map_${key}`;
      sel.className = "form-select form-select-sm bg-dark text-light border-secondary";

      Object.entries(CONFIG.CATALOG_CODES).forEach(([code, name]) => {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = `${code} — ${name}`;
        if (Number(currentMap[key]) === Number(code)) opt.selected = true;
        sel.appendChild(opt);
      });

      sel.addEventListener("change", () => onChange(key, Number(sel.value)));
      col.append(lbl, sel);
      this.el.actionMapGrid.appendChild(col);
    });
  }

  setApiHealth({ apiOk, rdsStatus }) {
    this.el.ledApi.className = `led ${apiOk ? "led-ok" : "led-err"}`;
    this.el.txtApi.textContent = apiOk ? "OK" : "Error";

    if (rdsStatus === "OK" || rdsStatus === true) {
      this.el.ledRds.className = "led led-ok";
      this.el.txtRds.textContent = "OK";
    } else if (rdsStatus === "ERROR" || rdsStatus === false) {
      this.el.ledRds.className = "led led-err";
      this.el.txtRds.textContent = "Error";
    } else {
      this.el.ledRds.className = "led led-warn";
      this.el.txtRds.textContent = "Sin verificar";
    }
  }

  setWsStatus(status, label) {
    const cls = status === "OPEN" ? "led-ok" : status === "ERROR" ? "led-err" : status === "CLOSED" ? "led-off" : "led-warn";
    this.el.ledWss.className = `led ${cls}`;
    this.el.txtWss.textContent = label;
  }

  setAuthUI(user, vehicles = []) {
    if (!user) {
      this.el.badgeAuth.className = "badge bg-secondary";
      this.el.badgeAuth.textContent = "Sin sesión";
      this.el.btnLogin.classList.remove("d-none");
      this.el.btnGuest.classList.remove("d-none");
      this.el.btnLogout.classList.add("d-none");
      this.el.selectVehicle.textContent = "";
      this.el.selectVehicle.disabled = true;
      return;
    }

    this.el.badgeAuth.className = "badge bg-success";
    this.el.badgeAuth.textContent = `${user.username || user.nombre} (${user.rol})`;
    this.el.btnLogin.classList.add("d-none");
    this.el.btnGuest.classList.add("d-none");
    this.el.btnLogout.classList.remove("d-none");

    this.el.selectVehicle.textContent = "";
    vehicles.forEach((v) => {
      const opt = document.createElement("option");
      opt.value = String(v.id_vehiculo);
      opt.textContent = `#${v.id_vehiculo} · ${v.nombre}`;
      this.el.selectVehicle.appendChild(opt);
    });
    this.el.selectVehicle.disabled = vehicles.length === 0;
  }

  setSensorButtons({ active, simulated, calibrated }) {
    this.el.btnStartSensors.disabled = active && !simulated;
    this.el.btnStopSensors.disabled = !active;
    this.el.btnCalibrate.disabled = !active;
    this.el.simPanel.classList.toggle("d-none", !simulated);

    this.el.badgeCalib.className = `badge ${calibrated ? "bg-success" : "bg-secondary"}`;
    this.el.badgeCalib.textContent = calibrated ? "Calibrado" : "Sin calibrar";
  }

  setControlState({ realModeEnabled, canEnableReal, armed, requireNeutral, simulated }) {
    this.el.switchRealMode.checked = realModeEnabled;
    this.el.switchRealMode.disabled = !canEnableReal && !realModeEnabled;

    this.el.badgeModo.className = `badge ${realModeEnabled ? "bg-danger" : "bg-info text-dark"}`;
    this.el.badgeModo.textContent = realModeEnabled
      ? "ENVÍO REAL (REST + WSS)"
      : simulated
        ? "MODO LOCAL (SIMULADOR)"
        : "MODO LOCAL (SIMULACIÓN)";

    this.el.badgeArm.className = `badge ${armed ? "bg-success" : requireNeutral ? "bg-warning text-dark" : "bg-secondary"}`;
    this.el.badgeArm.textContent = armed
      ? "ARMADO (OPERANDO)"
      : requireNeutral
        ? "DESARMADO · REQUIERE NEUTRAL"
        : "DESARMADO";

    this.el.btnHoldOperate.className = armed
      ? "btn btn-success btn-lg w-100 fw-bold hold-btn active-hold"
      : "btn btn-outline-success btn-lg w-100 fw-bold hold-btn";
    this.el.btnHoldOperate.textContent = armed
      ? "🔓 MANTENIENDO — OPERACIÓN ACTIVA (Suelta para STOP)"
      : "🔒 MANTÉN PRESIONADO PARA OPERAR (Requiere Neutral)";
  }

  updateTelemetry({ orientation, motion, relative, gestureText }) {
    const fmt = (n) => (Number.isFinite(n) ? n.toFixed(1) : "—");
    const fmt2 = (n) => (Number.isFinite(n) ? n.toFixed(2) : "—");

    this.el.valAlpha.textContent = orientation ? `${fmt(orientation.alpha)}°` : "—";
    this.el.valBeta.textContent = orientation ? `${fmt(orientation.beta)}°` : "—";
    this.el.valGamma.textContent = orientation ? `${fmt(orientation.gamma)}°` : "—";

    this.el.valRelAlpha.textContent = relative ? `${fmt(relative.alpha)}°` : "—";
    this.el.valRelBeta.textContent = relative ? `${fmt(relative.beta)}°` : "—";
    this.el.valRelGamma.textContent = relative ? `${fmt(relative.gamma)}°` : "—";

    this.el.valAx.textContent = motion ? `${fmt2(motion.ax)} m/s²` : "—";
    this.el.valAy.textContent = motion ? `${fmt2(motion.ay)} m/s²` : "—";
    this.el.valAz.textContent = motion ? `${fmt2(motion.az)} m/s²` : "—";
    this.el.valWorldAz.textContent = motion ? `${fmt2(motion.worldAz)} m/s²` : "—";
    this.el.txtGravMode.textContent = motion
      ? motion.usedGravityEstimate
        ? "Gravedad estimada (filtro)"
        : "Aceleración lineal nativa"
      : "Sin señal de acelerómetro";

    if (this.el.phoneModel) {
      const rx = relative ? Math.max(-55, Math.min(55, relative.beta)) : 0;
      const ry = relative ? Math.max(-55, Math.min(55, relative.gamma)) : 0;
      const rz = relative ? Math.max(-60, Math.min(60, -relative.alpha)) : 0;
      this.el.phoneModel.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`;
    }

    if (gestureText) {
      this.el.txtGesture.textContent = gestureText;
    }
  }

  setRequestedCommand(code, mode) {
    const name = CONFIG.CATALOG_CODES[code] || `CMD ${code}`;
    this.el.txtRequested.textContent = `${name} (${code}) · [${mode}]`;
  }

  setHttpAck(text, isError = false) {
    this.el.txtHttpAck.textContent = text;
    this.el.txtHttpAck.className = isError ? "text-danger" : "text-success";
  }

  setWsEvent(payload) {
    const code = payload.status ?? "-";
    const name = payload.comando_nombre || CONFIG.CATALOG_CODES[code] || "";
    const time = new Date().toLocaleTimeString("es-MX");
    this.el.txtWsEvent.textContent = `${payload.type || "EVENTO"} · ${name} (${code}) · ${time}`;
    this.el.txtWsEvent.className = "text-info";
  }

  log(message, type = "info") {
    const li = document.createElement("li");
    li.className = `log-item log-${type}`;
    const time = new Date().toLocaleTimeString("es-MX");
    li.textContent = `[${time}] ${message}`;
    this.el.eventConsole.prepend(li);
    while (this.el.eventConsole.children.length > 60) {
      this.el.eventConsole.lastElementChild.remove();
    }
  }

  clearLog() {
    this.el.eventConsole.textContent = "";
  }
}