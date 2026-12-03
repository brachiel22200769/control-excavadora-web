import { CONFIG } from "./config.js";

export class CommandController {
  constructor({ onCommandEmit, onStateChange } = {}) {
    this.onCommandEmit = onCommandEmit || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.holdConfirmMs = CONFIG.CONTROL.HOLD_CONFIRM_MS;
    this.lossStopMs = CONFIG.CONTROL.LOSS_STOP_MS;
    this.stopCode = CONFIG.CONTROL.STOP_CODE;

    this.armed = false; // Inicia desarmado (modo simulación local)
    this.activeCommand = this.stopCode;
    this.candidateCode = null;
    this.candidateSince = null;
    this.lossSince = null;
    this.lastReason = "INICIO_DESARMADO";
  }

  setHoldConfirmMs(ms) {
    this.holdConfirmMs = Math.max(100, Number(ms) || CONFIG.CONTROL.HOLD_CONFIRM_MS);
  }

  setArmed(enabled, reason = "USUARIO") {
    const next = Boolean(enabled);
    if (this.armed === next) return;
    this.armed = next;
    this.candidateCode = null;
    this.candidateSince = null;
    this.lossSince = null;
    this.lastReason = reason;
    this.onStateChange({ armed: this.armed, activeCommand: this.activeCommand, reason });
  }

  processEvaluation(evaluation, nowMs) {
    // 1. Prioridad inmediata: puño(s) cerrado(s) o conflicto entre manos -> STOP
    if (evaluation.immediateStop || evaluation.status === "IMMEDIATE_STOP" || evaluation.status === "CONFLICT") {
      this.candidateCode = null;
      this.candidateSince = null;
      this.lossSince = null;
      this._emitIfChanged(this.stopCode, evaluation.gestureName, true);
      return;
    }

    // 2. Pérdida de seguimiento o gesto ambiguo -> esperar 200 ms y detener
    if (evaluation.status === "NO_HANDS" || evaluation.status === "AMBIGUOUS" || evaluation.commandCode === null) {
      this.candidateCode = null;
      this.candidateSince = null;

      if (this.activeCommand !== this.stopCode) {
        if (this.lossSince === null) {
          this.lossSince = nowMs;
        } else if (nowMs - this.lossSince >= this.lossStopMs) {
          this.lossSince = null;
          this._emitIfChanged(this.stopCode, `PERDIDA_O_AMBIGUO_${this.lossStopMs}MS`, true);
        }
      }
      return;
    }

    // 3. Gesto válido: confirmar estabilidad durante holdConfirmMs (250 ms)
    this.lossSince = null;
    const code = evaluation.commandCode;

    if (code === this.activeCommand) {
      this.candidateCode = null;
      this.candidateSince = null;
      return;
    }

    if (this.candidateCode !== code) {
      this.candidateCode = code;
      this.candidateSince = nowMs;
      return;
    }

    if (nowMs - this.candidateSince >= this.holdConfirmMs) {
      this.candidateCode = null;
      this.candidateSince = null;
      this._emitIfChanged(code, evaluation.gestureName, false);
    }
  }

  triggerEmergencyStop(reason = "BOTON_DETENER", forceEmit = true) {
    this.candidateCode = null;
    this.candidateSince = null;
    this.lossSince = null;
    this.activeCommand = this.stopCode;
    this.lastReason = reason;

    if (forceEmit) {
      this.onCommandEmit({
        code: this.stopCode,
        reason,
        armed: this.armed,
        priority: true,
        timestamp: Date.now(),
      });
    }
    this.onStateChange({ armed: this.armed, activeCommand: this.activeCommand, reason });
  }

  disarmAndStop(reason = "DESARME_SEGURO", sendStopIfArmed = true) {
    const wasArmed = this.armed;
    this.armed = false;
    this.candidateCode = null;
    this.candidateSince = null;
    this.lossSince = null;
    this.activeCommand = this.stopCode;
    this.lastReason = reason;

    if (sendStopIfArmed && wasArmed) {
      this.onCommandEmit({
        code: this.stopCode,
        reason,
        armed: true, // Solicita un último STOP al canal disponible antes de quedar desarmado
        priority: true,
        timestamp: Date.now(),
      });
    }
    this.onStateChange({ armed: false, activeCommand: this.stopCode, reason });
  }

  _emitIfChanged(code, reason, priority) {
    if (this.activeCommand === code) return;
    this.activeCommand = code;
    this.lastReason = reason;
    this.onCommandEmit({
      code,
      reason,
      armed: this.armed,
      priority,
      timestamp: Date.now(),
    });
    this.onStateChange({ armed: this.armed, activeCommand: this.activeCommand, reason });
  }
}