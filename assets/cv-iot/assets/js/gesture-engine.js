import { CONFIG } from "./config.js";

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function angleDeg(a, b, c) {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (mag < 1e-6) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

function isFingerExtended(lm, mcpIdx, pipIdx, tipIdx, minAngleDeg) {
  const mcp = lm[mcpIdx];
  const pipAngle = angleDeg(mcp, lm[pipIdx], lm[tipIdx]);
  const tipFurther = dist2D(mcp, lm[tipIdx]) > dist2D(mcp, lm[pipIdx]) * 1.4;
  return pipAngle >= minAngleDeg && tipFurther;
}

function isFingerCurled(lm, mcpIdx, pipIdx, tipIdx, maxAngleDeg) {
  const mcp = lm[mcpIdx];
  const pipAngle = angleDeg(mcp, lm[pipIdx], lm[tipIdx]);
  const tipCloser = dist2D(mcp, lm[tipIdx]) <= dist2D(mcp, lm[pipIdx]) * 1.35;
  return pipAngle <= maxAngleDeg || tipCloser;
}
export class GestureEngine {
  constructor(thresholds = {}) {
    this.thresholds = { ...CONFIG.GESTURE_THRESHOLDS, ...thresholds };
    this.calibration = {
      Left: { dx: 0, dy: 0 },
      Right: { dx: 0, dy: 0 },
    };
    this.lastDirection = { Left: null, Right: null };
  }

  setThresholds(partial) {
    this.thresholds = { ...this.thresholds, ...partial };
  }

  calibrateFromHands(hands) {
    const updated = [];
    for (const hand of hands) {
      if (!hand?.landmarks || hand.landmarks.length < 21) continue;
      const palm = dist2D(hand.landmarks[0], hand.landmarks[9]);
      if (palm < 1e-4) continue;
      const vx = (hand.landmarks[8].x - hand.landmarks[5].x) / palm;
      const vy = (hand.landmarks[8].y - hand.landmarks[5].y) / palm;
      if (hand.handedness === "Left" || hand.handedness === "Right") {
        // Guarda un pequeño sesgo de postura neutra acotado para no anular gestos reales
        this.calibration[hand.handedness] = {
          dx: Math.max(-0.2, Math.min(0.2, vx * 0.25)),
          dy: Math.max(-0.2, Math.min(0.2, vy * 0.25)),
        };
        updated.push(hand.handedness);
      }
    }
    return updated;
  }

  resetCalibration() {
    this.calibration = { Left: { dx: 0, dy: 0 }, Right: { dx: 0, dy: 0 } };
    this.lastDirection = { Left: null, Right: null };
  }

  analyzeSingleHand(hand) {
    const lm = hand.landmarks;
    const palmSize = dist2D(lm[0], lm[9]);
    if (palmSize < 1e-4) {
      return { gesture: "AMBIGUO", commandCode: null, heuristicScore: 0, immediateStop: false };
    }

    // Vector muñeca (0) -> MCP medio (9) y distancia pulgar (4) -> índice (8) normalizada
    const palmVec = { x: (lm[9].x - lm[0].x) / palmSize, y: (lm[9].y - lm[0].y) / palmSize };
    const pinchRatio = dist2D(lm[4], lm[8]) / palmSize;

    const extMin = this.thresholds.FINGER_EXTENDED_ANGLE_DEG;
    const curlMax = this.thresholds.FINGER_CURLED_ANGLE_DEG;

    const indexExt = isFingerExtended(lm, 5, 6, 8, extMin);
    const middleExt = isFingerExtended(lm, 9, 10, 12, extMin);
    const ringExt = isFingerExtended(lm, 13, 14, 16, extMin);
    const pinkyExt = isFingerExtended(lm, 17, 18, 20, extMin);

    const indexCurled = isFingerCurled(lm, 5, 6, 8, curlMax);
    const middleCurled = isFingerCurled(lm, 9, 10, 12, curlMax);
    const ringCurled = isFingerCurled(lm, 13, 14, 16, curlMax);
    const pinkyCurled = isFingerCurled(lm, 17, 18, 20, curlMax);

    const extendedCount = [indexExt, middleExt, ringExt, pinkyExt].filter(Boolean).length;

    // 1. Puño cerrado (prioridad inmediata -> DETENIDO 13)
    if (indexCurled && middleCurled && ringCurled && pinkyCurled) {
      this.lastDirection[hand.handedness] = null;
      return {
        gesture: "PUNO_STOP",
        commandCode: 13,
        heuristicScore: 0.95,
        immediateStop: true,
        metrics: { palmSize, palmVec, pinchRatio, extendedCount: 0 },
      };
    }

    // 2. Gesto de cuernos (🤘: índice + meñique arriba, medio + anular doblados) -> MODO DEMO (8)
    if (indexExt && middleCurled && ringCurled && pinkyExt) {
      this.lastDirection[hand.handedness] = null;
      return {
        gesture: "CUERNOS_DEMO",
        commandCode: 8,
        heuristicScore: 0.92,
        immediateStop: false,
        metrics: { palmSize, palmVec, pinchRatio, extendedCount: 2 },
      };
    }
    // Mano abierta (4/5 dedos) -> postura neutra para evitar falsos positivos
    if (indexExt && middleExt && ringExt && pinkyExt) {
      this.lastDirection[hand.handedness] = null;
      return {
        gesture: "MANO_ABIERTA_NEUTRO",
        commandCode: null,
        heuristicScore: 0.5,
        immediateStop: false,
        metrics: { palmSize, palmVec, pinchRatio, extendedCount: 4 },
      };
    }
    if (indexExt && middleExt && ringExt && pinkyCurled) {
      this.lastDirection[hand.handedness] = null;
      return {
        gesture: "TRES_DEDOS_SONIDO",
        commandCode: 5,
        heuristicScore: 0.88,
        immediateStop: false,
        metrics: { palmSize, palmVec, pinchRatio, extendedCount: 3 },
      };
    }
    if (indexExt && middleExt && ringCurled && pinkyCurled) {
      this.lastDirection[hand.handedness] = null;
      return {
        gesture: "DOS_DEDOS_LUZ",
        commandCode: 7,
        heuristicScore: 0.88,
        immediateStop: false,
        metrics: { palmSize, palmVec, pinchRatio, extendedCount: 2 },
      };
    }

    // 3. Un solo dedo índice apuntando (arriba / abajo / izquierda / derecha)
    if (indexExt && middleCurled && ringCurled && pinkyCurled) {
      const cal = this.calibration[hand.handedness] || { dx: 0, dy: 0 };
      const dx = (lm[8].x - lm[5].x) / palmSize - cal.dx;
      const dy = (lm[8].y - lm[5].y) / palmSize - cal.dy;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      const prevDir = this.lastDirection[hand.handedness];
      const enterThr = this.thresholds.DEADZONE;
      const exitThr = Math.max(0.08, enterThr - this.thresholds.HYSTERESIS);

      let dir = null;
      if (absY >= absX) {
        const thr = prevDir === "UP" || prevDir === "DOWN" ? exitThr : enterThr;
        if (absY >= thr) dir = dy < 0 ? "UP" : "DOWN";
      } else {
        const thr = prevDir === "LEFT" || prevDir === "RIGHT" ? exitThr : enterThr;
        if (absX >= thr) dir = dx < 0 ? "LEFT" : "RIGHT";
      }

      this.lastDirection[hand.handedness] = dir;
      if (!dir) {
        return {
          gesture: "ZONA_MUERTA",
          commandCode: null,
          heuristicScore: 0.5,
          immediateStop: false,
          metrics: { palmSize, palmVec, pinchRatio, dx, dy, extendedCount: 1 },
        };
      }

      const mapLeft = { UP: 2, DOWN: 3, LEFT: 1, RIGHT: 4 };      // Orugas
      const mapRight = { UP: 10, DOWN: 11, LEFT: 9, RIGHT: 12 };  // Cabina / Brazo
      const codeMap = hand.handedness === "Left" ? mapLeft : mapRight;
      const dominance = Math.min(1, Math.max(absX, absY) / (enterThr * 2));

      return {
        gesture: `${hand.handedness.toUpperCase()}_INDICE_${dir}`,
        commandCode: codeMap[dir],
        heuristicScore: Number((0.65 + dominance * 0.3).toFixed(2)),
        immediateStop: false,
        metrics: { palmSize, palmVec, pinchRatio, dx, dy, extendedCount: 1 },
      };
    }

    this.lastDirection[hand.handedness] = null;
    return {
      gesture: "AMBIGUO",
      commandCode: null,
      heuristicScore: 0.35,
      immediateStop: false,
      metrics: { palmSize, palmVec, pinchRatio, extendedCount },
    };
  }

  evaluate(hands) {
    if (!hands || hands.length === 0) {
      return {
        status: "NO_HANDS",
        commandCode: null,
        gestureName: "SIN_MANOS",
        heuristicScore: 0,
        immediateStop: false,
        handsSummary: [],
      };
    }

    const analyses = hands.map((h) => ({
      handedness: h.handedness,
      handednessScore: h.handednessScore,
      ...this.analyzeSingleHand(h),
    }));

    // Prioridad absoluta: cualquier puño cerrado (o ambos puños) detiene inmediatamente
    const stopHand = analyses.find((a) => a.immediateStop);
    if (stopHand) {
      return {
        status: "IMMEDIATE_STOP",
        commandCode: CONFIG.CONTROL.STOP_CODE,
        gestureName: analyses.every((a) => a.immediateStop) && analyses.length > 1 ? "AMBOS_PUNOS_STOP" : "PUNO_STOP",
        heuristicScore: stopHand.heuristicScore,
        immediateStop: true,
        handsSummary: analyses,
      };
    }

    const active = analyses.filter((a) => a.commandCode !== null);
    if (active.length === 0) {
      return {
        status: "AMBIGUOUS",
        commandCode: null,
        gestureName: analyses[0].gesture,
        heuristicScore: analyses[0].heuristicScore,
        immediateStop: false,
        handsSummary: analyses,
      };
    }

    // Conflicto: dos manos pidiendo comandos diferentes -> STOP
    const uniqueCodes = [...new Set(active.map((a) => a.commandCode))];
    if (uniqueCodes.length > 1) {
      return {
        status: "CONFLICT",
        commandCode: CONFIG.CONTROL.STOP_CODE,
        gestureName: "CONFLICTO_MANOS_STOP",
        heuristicScore: 0.9,
        immediateStop: true,
        handsSummary: analyses,
      };
    }

    const winner = active[0];
    return {
      status: "VALID",
      commandCode: winner.commandCode,
      gestureName: winner.gesture,
      heuristicScore: winner.heuristicScore,
      immediateStop: false,
      handsSummary: analyses,
    };
  }
}