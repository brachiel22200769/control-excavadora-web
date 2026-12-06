export class UI {
  constructor() {
    this.el = {
      ledApi: document.getElementById("ledApi"),
      txtApi: document.getElementById("txtApi"),
      ledRds: document.getElementById("ledRds"),
      txtRds: document.getElementById("txtRds"),
      ledWss: document.getElementById("ledWss"),
      txtWss: document.getElementById("txtWss"),
      ledIa: document.getElementById("ledIa"),
      txtIa: document.getElementById("txtIa"),

      badgeUser: document.getElementById("badgeUser"),
      formLogin: document.getElementById("formLogin"),
      inputUser: document.getElementById("inputUser"),
      inputPass: document.getElementById("inputPass"),
      btnLogin: document.getElementById("btnLogin"),
      btnGuest: document.getElementById("btnGuest"),
      btnLogout: document.getElementById("btnLogout"),
      selectVehicle: document.getElementById("selectVehicle"),

      badgeRecTime: document.getElementById("badgeRecTime"),
      selectProvider: document.getElementById("selectProvider"),
      chkRealMode: document.getElementById("chkRealMode"),
      txtModeHint: document.getElementById("txtModeHint"),
      waveCanvas: document.getElementById("waveCanvas"),
      txtAudioMeta: document.getElementById("txtAudioMeta"),
      btnRecord: document.getElementById("btnRecord"),
      btnCancelRec: document.getElementById("btnCancelRec"),
      btnStopDirect: document.getElementById("btnStopDirect"),

      badgeProposalStatus: document.getElementById("badgeProposalStatus"),
      txtTranscription: document.getElementById("txtTranscription"),
      txtProposedCode: document.getElementById("txtProposedCode"),
      txtProposedName: document.getElementById("txtProposedName"),
      txtProposedDur: document.getElementById("txtProposedDur"),
      preProposalJson: document.getElementById("preProposalJson"),
      btnConfirm: document.getElementById("btnConfirm"),
      btnReject: document.getElementById("btnReject"),

      badgeLatency: document.getElementById("badgeLatency"),
      btnClearLog: document.getElementById("btnClearLog"),
      consoleLog: document.getElementById("consoleLog"),


      badgeAssistantState: document.getElementById("badgeAssistantState"),
      txtAssistantLive: document.getElementById("txtAssistantLive"),
      btnToggleAssistant: document.getElementById("btnToggleAssistant"),
      chkAssistantVoice: document.getElementById("chkAssistantVoice"),
    };
  }

  _setLed(ledEl, txtEl, state, label) {
    if (!ledEl || !txtEl) return;
    ledEl.className = `led led-${state}`;
    txtEl.textContent = label;
  }

  setApiHealth(apiOk, rdsStatus) {
    this._setLed(this.el.ledApi, this.el.txtApi, apiOk ? "ok" : "err", apiOk ? "OK" : "Sin conexión");
    if (!apiOk) {
      this._setLed(this.el.ledRds, this.el.txtRds, "off", "Sin verificar");
    } else if (rdsStatus === "OK") {
      this._setLed(this.el.ledRds, this.el.txtRds, "ok", "OK");
    } else {
      this._setLed(this.el.ledRds, this.el.txtRds, "warn", "Sin verificar");
    }
  }

  setWssStatus(status) {
    const map = {
      connected: ["ok", "Conectado"],
      connecting: ["warn", "Conectando"],
      error: ["err", "Error"],
      disconnected: ["off", "Desconectado"],
    };
    const [led, text] = map[status] || ["off", "Desconectado"];
    this._setLed(this.el.ledWss, this.el.txtWss, led, text);
  }

  setIaStatus(state, label) {
    this._setLed(this.el.ledIa, this.el.txtIa, state, label);
  }

  setAuthUI(user, vehicles = []) {
    const logged = Boolean(user);
    this.el.inputUser.disabled = logged;
    this.el.inputPass.disabled = logged;
    this.el.btnLogin.classList.toggle("d-none", logged);
    this.el.btnGuest.classList.toggle("d-none", logged);
    this.el.btnLogout.classList.toggle("d-none", !logged);

    if (logged) {
      this.el.badgeUser.textContent = `${user.username || user.nombre} (${user.rol})`;
      this.el.badgeUser.className = "badge text-bg-success";
      this.el.selectVehicle.disabled = false;
      this.el.selectVehicle.replaceChildren();
      if (!vehicles.length) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "Sin vehículos asignados";
        this.el.selectVehicle.appendChild(opt);
      } else {
        for (const v of vehicles) {
          const opt = document.createElement("option");
          opt.value = String(v.id_vehiculo);
          opt.textContent = `#${v.id_vehiculo} — ${v.nombre} (${v.modelo || "IoT"})`;
          this.el.selectVehicle.appendChild(opt);
        }
      }
    } else {
      this.el.badgeUser.textContent = "Sin sesión";
      this.el.badgeUser.className = "badge text-bg-secondary";
      this.el.selectVehicle.disabled = true;
      this.el.selectVehicle.replaceChildren();
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "Inicia sesión para cargar unidades...";
      this.el.selectVehicle.appendChild(opt);
    }
  }

  setRecordingUI(recording, elapsedSec = 0) {
    this.el.btnRecord.setAttribute("aria-pressed", String(recording));
    this.el.btnRecord.classList.toggle("btn-danger", recording);
    this.el.btnRecord.classList.toggle("btn-primary", !recording);
    this.el.btnRecord.classList.toggle("recording-pulse", recording);
    this.el.btnRecord.textContent = recording ? "⏹ Detener y Analizar (R)" : "🎙️ Grabar orden (R)";
    this.el.btnCancelRec.disabled = !recording;
    this.el.badgeRecTime.textContent = `${elapsedSec.toFixed(1)} s / 8.0 s`;
    this.el.badgeRecTime.className = recording ? "badge text-bg-danger" : "badge text-bg-secondary";
  }

  setAudioMeta(text) {
    this.el.txtAudioMeta.textContent = text;
  }

  setModeUI(realMode) {
    this.el.chkRealMode.checked = Boolean(realMode);
    this.el.txtModeHint.textContent = realMode
      ? "ENVÍO REAL (REST + WSS)"
      : "Modo local (simulación)";
    this.el.txtModeHint.className = realMode ? "text-warning fw-bold d-block" : "text-info d-block";
  }

  renderProposal(data, canConfirm) {
    if (!data) {
      this.el.badgeProposalStatus.textContent = "Sin propuesta";
      this.el.badgeProposalStatus.className = "badge text-bg-secondary";
      this.el.txtTranscription.textContent = "—";
      this.el.txtProposedCode.textContent = "—";
      this.el.txtProposedName.textContent = "—";
      this.el.txtProposedDur.textContent = "—";
      this.el.preProposalJson.textContent = "{}";
      this.el.btnConfirm.disabled = true;
      this.el.btnReject.disabled = true;
      return;
    }

    this.el.txtTranscription.textContent = data.transcripcion || "(vacío)";
    this.el.txtProposedCode.textContent = data.codigo !== null && data.codigo !== undefined ? String(data.codigo) : "—";
    this.el.txtProposedName.textContent = data.comando_nombre || "Rechazado";
    this.el.txtProposedDur.textContent =
      `${data.duracion_ms ?? "—"} ms / ${data.latencia_ms ?? "—"} ms`;
    this.el.preProposalJson.textContent = JSON.stringify(data, null, 2);

    if (data.valido && canConfirm) {
      this.el.badgeProposalStatus.textContent = "Pendiente de confirmación";
      this.el.badgeProposalStatus.className = "badge text-bg-warning";
      this.el.btnConfirm.disabled = false;
      this.el.btnReject.disabled = false;
    } else {
      this.el.badgeProposalStatus.textContent = "Propuesta rechazada";
      this.el.badgeProposalStatus.className = "badge text-bg-danger";
      this.el.btnConfirm.disabled = true;
      this.el.btnReject.disabled = true;
    }
  }

  setLatency(ms) {
    this.el.badgeLatency.textContent = `Última latencia: ${ms} ms`;
  }

  log(message, level = "info") {
    const line = document.createElement("div");
    line.className = `log-line log-${level}`;
    const time = new Date().toLocaleTimeString("es-MX", { hour12: false });
    line.textContent = `[${time}] ${message}`;
    this.el.consoleLog.appendChild(line);
    this.el.consoleLog.scrollTop = this.el.consoleLog.scrollHeight;
  }

  clearLog() {
    this.el.consoleLog.replaceChildren();
  }

  setAssistantState(state) {
    const map = {
      idle: ["Inactivo", "badge text-bg-secondary", "🤖 Activar Asistente \"Dora\"", false],
      listening: ["Escuchando...", "badge text-bg-info", "⏹ Detener Asistente", true],
      processing: ["Interpretando...", "badge text-bg-warning", "⏹ Detener Asistente", true],
    };
    const [label, badgeClass, btnText, active] = map[state] || map.idle;
    this.el.badgeAssistantState.textContent = label;
    this.el.badgeAssistantState.className = badgeClass;
    this.el.btnToggleAssistant.textContent = btnText;
    this.el.btnToggleAssistant.classList.toggle("btn-danger", active);
    this.el.btnToggleAssistant.classList.toggle("btn-info", !active);
    this.el.btnToggleAssistant.classList.toggle("recording-pulse", state === "listening");
  }

  setAssistantLive(text) {
    this.el.txtAssistantLive.textContent = text;
  }
}