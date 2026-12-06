import { CONFIG } from "./config.js";

export class CommandController {
  constructor({ sendMovementFn, onStateChange, onLog }) {
    this.sendMovementFn = sendMovementFn;
    this.onStateChange = onStateChange || (() => { });
    this.onLog = onLog || (() => { });

    this.realMode = false;
    this.vehicleId = null;
    this.commandMap = new Map(); // codigo (1..13) -> id_comando real del vehículo
    this.pendingProposal = null;
    this.proposalExpiresAt = 0;
    this.activeCode = CONFIG.STOP_CODE;
    this.activeTimer = null;
    this.inFlight = false;
  }

  setVehicle(vehicleId, vehicleCommands = []) {
    this.vehicleId = vehicleId ? Number(vehicleId) : null;
    this.commandMap.clear();
    for (const c of vehicleCommands) {
      if (c && c.activo !== false && c.codigo !== undefined) {
        this.commandMap.set(Number(c.codigo), Number(c.id_comando ?? c.codigo));
      }
    }
    this.clearProposal("Unidad cambiada");
    this._emit();
  }

  setRealMode(enabled) {
    this.realMode = Boolean(enabled);
    if (!this.realMode) {
      this._clearActiveTimer();
      this.activeCode = CONFIG.STOP_CODE;
    }
    this.onLog(
      this.realMode
        ? "Modo ENVÍO REAL habilitado (requiere confirmación explícita por comando)."
        : "Modo LOCAL (simulación) activado. No se enviarán comandos a la API.",
      this.realMode ? "warn" : "info"
    );
    this._emit();
  }

  receiveProposal(proposal, now = Date.now()) {
    if (!proposal || !proposal.valido || proposal.codigo === null || proposal.codigo === undefined) {
      this.pendingProposal = null;
      this.proposalExpiresAt = 0;
      this._emit();
      return { accepted: false, reason: proposal?.motivo || "Propuesta rechazada por validación." };
    }

    const code = Number(proposal.codigo);
    if (!CONFIG.CATALOG[code]) {
      this.pendingProposal = null;
      this.proposalExpiresAt = 0;
      this._emit();
      return { accepted: false, reason: `Código ${code} fuera del catálogo permitido.` };
    }

    this.pendingProposal = { ...proposal, codigo: code };
    this.proposalExpiresAt = now + CONFIG.PROPOSAL_TTL_MS;
    this._emit();
    return { accepted: true };
  }

  hasValidProposal(now = Date.now()) {
    return this.pendingProposal !== null && now <= this.proposalExpiresAt;
  }

  clearProposal(reason = "Propuesta cancelada por el operador.") {
    if (this.pendingProposal) {
      this.pendingProposal = null;
      this.proposalExpiresAt = 0;
      this.onLog(reason, "info");
      this._emit();
    }
  }

  _resolveCommandId(code) {
    return this.commandMap.get(Number(code)) ?? Number(code);
  }

  async confirmProposal(now = Date.now()) {
    if (!this.pendingProposal) {
      return { ok: false, reason: "No hay ninguna propuesta pendiente." };
    }
    if (now > this.proposalExpiresAt) {
      this.clearProposal("La propuesta expiró (más de 30 s). Graba una nueva orden.");
      return { ok: false, reason: "Propuesta expirada." };
    }
    if (this.inFlight) {
      return { ok: false, reason: "Ya hay un comando en tránsito." };
    }

    const proposal = this.pendingProposal;
    this.pendingProposal = null;
    this.proposalExpiresAt = 0;
    this._clearActiveTimer();

    const code = proposal.codigo;
    const cmdName = CONFIG.CATALOG[code] || `CMD_${code}`;

    if (!this.realMode) {
      this.activeCode = code;
      this.onLog(
        `[SIMULACIÓN LOCAL] Confirmado código ${code} (${cmdName}) · duración ${proposal.duracion_ms ?? 0} ms.`,
        "ok"
      );
      this._scheduleAutoStop(code, proposal.duracion_ms);
      this._emit();
      return { ok: true, simulated: true, codigo: code };
    }

    if (!this.vehicleId) {
      this.disarm("No hay vehículo seleccionado.");
      return { ok: false, reason: "Sin vehículo seleccionado." };
    }

    this.inFlight = true;
    this._emit();
    try {
      const cmdId = this._resolveCommandId(code);
      const res = await this.sendMovementFn(this.vehicleId, cmdId, CONFIG.ORIGIN_LABEL);
      if (!res.ok) {
        this.disarm(`Fallo HTTP ${res.status} al enviar comando: ${res.data?.detail || "Error"}`);
        return { ok: false, status: res.status, data: res.data, latencyMs: res.latencyMs };
      }

      this.activeCode = code;
      this.onLog(
        `[HTTP ${res.status} · ${res.latencyMs} ms] Aceptado código ${code} (${cmdName}). Esperando confirmación WSS...`,
        "ok"
      );
      this._scheduleAutoStop(code, proposal.duracion_ms);
      this._emit();
      return { ok: true, simulated: false, status: res.status, data: res.data, latencyMs: res.latencyMs };
    } finally {
      this.inFlight = false;
      this._emit();
    }
  }

  async stopDirect(reason = "STOP directo solicitado por el operador.") {
    this._clearActiveTimer();
    this.pendingProposal = null;
    this.proposalExpiresAt = 0;
    this.activeCode = CONFIG.STOP_CODE;

    if (!this.realMode || !this.vehicleId) {
      this.onLog(`[STOP LOCAL · 13] ${reason}`, "warn");
      this._emit();
      return { ok: true, simulated: true, codigo: CONFIG.STOP_CODE };
    }

    const cmdId = this._resolveCommandId(CONFIG.STOP_CODE);
    const res = await this.sendMovementFn(this.vehicleId, cmdId, CONFIG.ORIGIN_LABEL);
    if (res.ok) {
      this.onLog(`[STOP HTTP ${res.status} · ${res.latencyMs} ms] DETENIDO (13) enviado. (${reason})`, "warn");
    } else {
      this.onLog(`[STOP ERROR HTTP ${res.status}] No se confirmó STOP en red. Desarmando.`, "err");
      this.realMode = false;
    }
    this._emit();
    return res;
  }

  disarm(reason = "Sistema desarmado por seguridad.") {
    this._clearActiveTimer();
    this.pendingProposal = null;
    this.proposalExpiresAt = 0;
    this.realMode = false;
    this.activeCode = CONFIG.STOP_CODE;
    this.onLog(`[FAILSAFE] ${reason}`, "err");
    this._emit();
  }

  _scheduleAutoStop(code, durationMs) {
    const continuousCodes = new Set([1, 2, 3, 4, 9, 10, 11, 12]);
    if (continuousCodes.has(Number(code)) && Number(durationMs) > 0) {
      this.activeTimer = setTimeout(() => {
        this.stopDirect(`Fin de duración acotada (${durationMs} ms).`);
      }, Number(durationMs));
    }
  }

  _clearActiveTimer() {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
  }

  _emit() {
    this.onStateChange({
      realMode: this.realMode,
      vehicleId: this.vehicleId,
      pendingProposal: this.pendingProposal,
      activeCode: this.activeCode,
      inFlight: this.inFlight,
    });
  }
}