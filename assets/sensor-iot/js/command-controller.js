import { CONFIG } from "./config.js";

export class CommandController {
  constructor({ onCommandEmit, onStateChange } = {}) {
    this.onCommandEmit = onCommandEmit || (() => {});
    this.onStateChange = onStateChange || (() => {});
    this.stopCode = CONFIG.THRESHOLDS.STOP_CODE;
    this.holdConfirmMs = CONFIG.THRESHOLDS.HOLD_CONFIRM_MS;

    this.realModeEnabled = false;  // Switch Modo Local vs Envío Real
    this.holdToOperate = false;    // Botón "Mantener presionado para operar"
    this.armed = false;            // Solo true cuando holdToOperate && neutral verificado
    this.requireNeutral = true;    // Exige pasar por neutral antes de permitir movimiento

    this.lastEmittedCode = this.stopCode;
    this.pendingCode = null;
    this.pendingSinceMs = 0;
    this.inShakePulse = false;
  }

  setHoldConfirmMs(ms) {
    this.holdConfirmMs = Math.max(50, Number(ms) || CONFIG.THRESHOLDS.HOLD_CONFIRM_MS);
  }

  setRealMode(enabled, reason = "CAMBIO_MODO") {
    const next = Boolean(enabled);
    if (this.realModeEnabled === next) return;
    if (!next && this.armed) {
      this.disarmAndStop(reason, true);
    }
    this.realModeEnabled = next;
    this.requireNeutral = true;
    this._notify();
  }

  /**
   * Habilitación mantenida (Dead-Man's Switch).
   * Exige postura neutral para armar; al soltar desarma y solicita STOP (13).
   */
  setHoldToOperate(pressed, isCurrentlyNeutral, reason = "HOLD_SWITCH") {
    const next = Boolean(pressed);
    if (!next) {
      const wasArmed = this.armed;
      this.holdToOperate = false;
      this.armed = false;
      this.requireNeutral = true;
      this.pendingCode = null;
      this.inShakePulse = false;
      if (wasArmed) {
        this._emit(this.stopCode, `${reason}_SOLTADO`, true);
      }
      this._notify();
      return { ok: true, armed: false };
    }

    if (!isCurrentlyNeutral) {
      this.holdToOperate = false;
      this.armed = false;
      this._notify();
      return { ok: false, armed: false, message: "Coloca el teléfono en postura NEUTRAL antes de armar." };
    }

    this.holdToOperate = true;
    this.armed = true;
    this.requireNeutral = false;
    this.pendingCode = null;
    this._notify();
    return { ok: true, armed: true };
  }

  disarmAndStop(reason = "SEGURIDAD", emitStop = true) {
    const wasActive = this.armed || this.lastEmittedCode !== this.stopCode;
    this.holdToOperate = false;
    this.armed = false;
    this.requireNeutral = true;
    this.pendingCode = null;
    this.inShakePulse = false;

    if (emitStop && wasActive) {
      this._emit(this.stopCode, reason, true);
    }
    this._notify();
  }

  triggerEmergencyStop(reason = "STOP_PRIORITARIO") {
    this.holdToOperate = false;
    this.armed = false;
    this.requireNeutral = true;
    this.pendingCode = null;
    this.inShakePulse = false;
    this._emit(this.stopCode, reason, true);
    this._notify();
  }

  triggerManualAux(code, reason = "BOTON_AUXILIAR") {
    this._emit(Number(code), reason, true);
  }

  /**
   * Procesa en cada ciclo el resultado combinado de orientación y sacudida.
   */
  processFrame(orientEval, shakeEval, nowMs) {
    if (!this.armed) return;

    // 1. Fallo o falta de datos de orientación -> STOP inmediato y desarme
    if (!orientEval || orientEval.status === "NO_DATA" || orientEval.status === "UNCALIBRATED") {
      this.disarmAndStop("PERDIDA_DATOS_SENSORES", true);
      return;
    }

    // 2. Prioridad de sacudida: suspende orientación durante reconocimiento y pulso
    if (shakeEval && shakeEval.isRecognizing) {
      this.pendingCode = null;
      if (shakeEval.pulseActive && shakeEval.commandCode != null) {
        this.inShakePulse = true;
        if (shakeEval.commandCode !== this.lastEmittedCode) {
          this._emit(shakeEval.commandCode, `SACUDIDA_${shakeEval.gesture}`, false);
        }
      }
      return;
    }

    // Si acaba de terminar el pulso de sacudida (500 ms), volver a STOP y exigir neutral
    if (this.inShakePulse) {
      this.inShakePulse = false;
      this.requireNeutral = true;
      this._emit(this.stopCode, "FIN_PULSO_SACUDIDA", true);
      this._notify();
      return;
    }

    // 3. Conflicto entre ejes -> STOP inmediato y exigir neutral
    if (orientEval.immediateStop || orientEval.status === "CONFLICT") {
      this.pendingCode = null;
      this.requireNeutral = true;
      if (this.lastEmittedCode !== this.stopCode) {
        this._emit(this.stopCode, orientEval.gesture || "CONFLICTO_EJES", true);
      }
      this._notify();
      return;
    }

    // 4. Postura neutral -> liberar bloqueo de rearmado y enviar STOP si estaba en movimiento
    if (orientEval.isNeutral) {
      this.pendingCode = null;
      if (this.requireNeutral) {
        this.requireNeutral = false;
        this._notify();
      }
      if (this.lastEmittedCode !== this.stopCode) {
        this._emit(this.stopCode, "POSTURA_NEUTRAL", false);
      }
      return;
    }

    // Si aún se requiere pasar por neutral tras conflicto o pulso, no emitir movimiento
    if (this.requireNeutral) return;

    // 5. Confirmación de estabilidad (250 ms) para movimiento por orientación
    const targetCode = orientEval.commandCode;
    if (targetCode === this.lastEmittedCode) {
      this.pendingCode = null;
      return;
    }

    if (this.pendingCode !== targetCode) {
      this.pendingCode = targetCode;
      this.pendingSinceMs = nowMs;
      return;
    }

    if (nowMs - this.pendingSinceMs >= this.holdConfirmMs) {
      this.pendingCode = null;
      this._emit(targetCode, `ORIENTACION_${orientEval.gesture}`, false);
    }
  }

  _emit(code, reason, force) {
    if (!force && code === this.lastEmittedCode) return;
    this.lastEmittedCode = code;
    this.onCommandEmit({
      code,
      reason,
      realMode: this.realModeEnabled,
      armed: this.armed,
    });
  }

  _notify() {
    this.onStateChange({
      realModeEnabled: this.realModeEnabled,
      holdToOperate: this.holdToOperate,
      armed: this.armed,
      requireNeutral: this.requireNeutral,
      lastEmittedCode: this.lastEmittedCode,
    });
  }
}