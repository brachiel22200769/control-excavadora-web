import { CONFIG } from "./config.js";

export class ShakeEngine {
  constructor(thresholds = {}, actionMap = {}) {
    this.thresholds = {
      SHAKE_THRESHOLD_MS2: CONFIG.THRESHOLDS.SHAKE_THRESHOLD_MS2,
      SHAKE_WINDOW_MIN_MS: CONFIG.THRESHOLDS.SHAKE_WINDOW_MIN_MS,
      SHAKE_WINDOW_MAX_MS: CONFIG.THRESHOLDS.SHAKE_WINDOW_MAX_MS,
      SHAKE_LOCKOUT_MS: CONFIG.THRESHOLDS.SHAKE_LOCKOUT_MS,
      SHAKE_PULSE_MS: CONFIG.THRESHOLDS.SHAKE_PULSE_MS,
      STOP_CODE: CONFIG.THRESHOLDS.STOP_CODE,
      ...thresholds,
    };
    this.actionMap = { ...CONFIG.DEFAULT_ACTION_MAP, ...actionMap };
    this.reset();
  }

  setThresholds(partial) {
    this.thresholds = { ...this.thresholds, ...partial };
  }

  setActionMap(partial) {
    this.actionMap = { ...this.actionMap, ...partial };
  }

  reset() {
    this.phase = "IDLE"; // IDLE | FIRST_PHASE | PULSE | LOCKOUT
    this.firstSign = 0;  // +1 (arriba) o -1 (abajo)
    this.firstPeakAtMs = 0;
    this.pulseUntilMs = 0;
    this.lockoutUntilMs = 0;
    this.activeGesture = null;
    this.activeCommandCode = null;
  }

  /**
   * @param {number|null} worldAz Aceleración lineal en el eje vertical del mundo (m/s²)
   * @param {number} nowMs Tiempo monotónico en milisegundos
   */
  evaluate(worldAz, nowMs) {
    if (!Number.isFinite(worldAz)) {
      return {
        status: "NO_DATA",
        isRecognizing: false,
        pulseActive: false,
        gesture: null,
        commandCode: null,
      };
    }

    // 1. Si hay un pulso activo (500 ms), mantenerlo hasta vencer
    if (this.phase === "PULSE") {
      if (nowMs < this.pulseUntilMs) {
        return {
          status: "PULSE_ACTIVE",
          isRecognizing: true,
          pulseActive: true,
          gesture: this.activeGesture,
          commandCode: this.activeCommandCode,
        };
      }
      // Termina el pulso y pasa a resto del bloqueo (800 ms desde el disparo)
      this.phase = nowMs < this.lockoutUntilMs ? "LOCKOUT" : "IDLE";
      this.activeGesture = null;
      this.activeCommandCode = null;
    }

    // 2. Bloqueo post-sacudida para evitar doble conteo por rebote
    if (this.phase === "LOCKOUT") {
      if (nowMs < this.lockoutUntilMs) {
        return {
          status: "LOCKOUT",
          isRecognizing: false,
          pulseActive: false,
          gesture: "BLOQUEO_POST_SACUDIDA",
          commandCode: null,
        };
      }
      this.phase = "IDLE";
    }

    const th = this.thresholds.SHAKE_THRESHOLD_MS2;

    // 3. Esperando primera fase de aceleración
    if (this.phase === "IDLE") {
      if (Math.abs(worldAz) >= th) {
        this.phase = "FIRST_PHASE";
        this.firstSign = worldAz > 0 ? 1 : -1;
        this.firstPeakAtMs = nowMs;
        return {
          status: "RECOGNIZING",
          isRecognizing: true,
          pulseActive: false,
          gesture: this.firstSign > 0 ? "INICIO_SACUDIDA_ARRIBA" : "INICIO_SACUDIDA_ABAJO",
          commandCode: null,
        };
      }
      return {
        status: "IDLE",
        isRecognizing: false,
        pulseActive: false,
        gesture: null,
        commandCode: null,
      };
    }

    // 4. Buscando frenado de signo contrario dentro de la ventana [100, 300] ms
    if (this.phase === "FIRST_PHASE") {
      const elapsed = nowMs - this.firstPeakAtMs;

      if (elapsed > this.thresholds.SHAKE_WINDOW_MAX_MS) {
        this.phase = "IDLE";
        this.firstSign = 0;
        return {
          status: "IDLE",
          isRecognizing: false,
          pulseActive: false,
          gesture: null,
          commandCode: null,
        };
      }

      const brakingThreshold = th * 0.45;
      const isBrakingOpposite = worldAz * this.firstSign <= -brakingThreshold;

      if (elapsed >= this.thresholds.SHAKE_WINDOW_MIN_MS && isBrakingOpposite) {
        const gestureKey = this.firstSign > 0 ? "SHAKE_UP" : "SHAKE_DOWN";
        const cmdCode = Number(this.actionMap[gestureKey] ?? this.thresholds.STOP_CODE);

        this.phase = "PULSE";
        this.activeGesture = gestureKey;
        this.activeCommandCode = cmdCode;
        this.pulseUntilMs = nowMs + this.thresholds.SHAKE_PULSE_MS;
        this.lockoutUntilMs = nowMs + this.thresholds.SHAKE_LOCKOUT_MS;
        this.firstSign = 0;

        return {
          status: "TRIGGERED",
          isRecognizing: true,
          pulseActive: true,
          gesture: gestureKey,
          commandCode: cmdCode,
        };
      }

      return {
        status: "RECOGNIZING",
        isRecognizing: true,
        pulseActive: false,
        gesture: this.firstSign > 0 ? "ESPERANDO_FRENADO_ARRIBA" : "ESPERANDO_FRENADO_ABAJO",
        commandCode: null,
      };
    }

    return {
      status: "IDLE",
      isRecognizing: false,
      pulseActive: false,
      gesture: null,
      commandCode: null,
    };
  }
}