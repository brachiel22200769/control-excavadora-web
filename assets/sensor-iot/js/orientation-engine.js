import { CONFIG } from "./config.js";

/**
 * Diferencia angular mínima en [-180, 180] para evitar saltos en el cruce 359° / 0°.
 */
export function circularDiffDeg(currentDeg, referenceDeg) {
  let diff = ((currentDeg - referenceDeg + 540) % 360) - 180;
  if (diff === -180) diff = 180;
  return diff;
}

export class OrientationEngine {
  constructor(thresholds = {}, actionMap = {}) {
    this.thresholds = {
      TRACKS_DEADZONE_DEG: CONFIG.THRESHOLDS.TRACKS_DEADZONE_DEG,
      CABIN_DEADZONE_DEG: CONFIG.THRESHOLDS.CABIN_DEADZONE_DEG,
      STOP_CODE: CONFIG.THRESHOLDS.STOP_CODE,
      ...thresholds,
    };
    this.actionMap = { ...CONFIG.DEFAULT_ACTION_MAP, ...actionMap };
    this.neutral = null; // { alpha, beta, gamma }
  }

  setThresholds(partial) {
    this.thresholds = { ...this.thresholds, ...partial };
  }

  setActionMap(partial) {
    this.actionMap = { ...this.actionMap, ...partial };
  }

  calibrate(sample) {
    if (
      !sample ||
      !Number.isFinite(sample.alpha) ||
      !Number.isFinite(sample.beta) ||
      !Number.isFinite(sample.gamma)
    ) {
      return false;
    }
    this.neutral = {
      alpha: sample.alpha,
      beta: sample.beta,
      gamma: sample.gamma,
    };
    return true;
  }

  resetCalibration() {
    this.neutral = null;
  }

  isCalibrated() {
    return this.neutral !== null;
  }

  evaluate(sample) {
    if (
      !sample ||
      !Number.isFinite(sample.alpha) ||
      !Number.isFinite(sample.beta) ||
      !Number.isFinite(sample.gamma)
    ) {
      return {
        status: "NO_DATA",
        gesture: "SIN_DATOS_ORIENTACION",
        commandCode: this.thresholds.STOP_CODE,
        isNeutral: false,
        immediateStop: true,
        relative: { alpha: 0, beta: 0, gamma: 0 },
      };
    }

    if (!this.neutral) {
      return {
        status: "UNCALIBRATED",
        gesture: "SIN_CALIBRAR",
        commandCode: this.thresholds.STOP_CODE,
        isNeutral: false,
        immediateStop: true,
        relative: { alpha: 0, beta: 0, gamma: 0 },
      };
    }

    const relAlpha = circularDiffDeg(sample.alpha, this.neutral.alpha);
    const relBeta = sample.beta - this.neutral.beta;
    const relGamma = sample.gamma - this.neutral.gamma;

    const dzTracks = this.thresholds.TRACKS_DEADZONE_DEG;
    const dzCabin = this.thresholds.CABIN_DEADZONE_DEG;

    const active = [];

    // Beta: inclinar hacia adelante (negativo o positivo según postura; aquí beta < -dz = adelante)
    if (Math.abs(relBeta) > dzTracks) {
      active.push({
        axis: "beta",
        gesture: relBeta < 0 ? "TILT_FORWARD" : "TILT_BACKWARD",
        magnitude: Math.abs(relBeta),
      });
    }

    // Gamma: inclinar a la izquierda/derecha
    if (Math.abs(relGamma) > dzTracks) {
      active.push({
        axis: "gamma",
        gesture: relGamma < 0 ? "TILT_LEFT" : "TILT_RIGHT",
        magnitude: Math.abs(relGamma),
      });
    }

    // Alpha: rotar dirección de cabina (antihorario positivo -> izquierda)
    if (Math.abs(relAlpha) > dzCabin) {
      active.push({
        axis: "alpha",
        gesture: relAlpha > 0 ? "ROTATE_LEFT" : "ROTATE_RIGHT",
        magnitude: Math.abs(relAlpha),
      });
    }

    const relative = { alpha: relAlpha, beta: relBeta, gamma: relGamma };

    if (active.length === 0) {
      return {
        status: "NEUTRAL",
        gesture: "NEUTRAL",
        commandCode: this.thresholds.STOP_CODE,
        isNeutral: true,
        immediateStop: false,
        relative,
      };
    }

    if (active.length > 1) {
      return {
        status: "CONFLICT",
        gesture: `CONFLICTO_${active.map((a) => a.axis.toUpperCase()).join("_")}`,
        commandCode: this.thresholds.STOP_CODE,
        isNeutral: false,
        immediateStop: true,
        relative,
      };
    }

    const winner = active[0];
    const commandCode = Number(this.actionMap[winner.gesture] ?? this.thresholds.STOP_CODE);

    return {
      status: "ACTIVE",
      gesture: winner.gesture,
      commandCode,
      isNeutral: false,
      immediateStop: false,
      relative,
    };
  }
}