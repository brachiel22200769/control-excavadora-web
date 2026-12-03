import { CONFIG } from "./config.js";

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export class HandTracker {
  constructor({ mirror = true } = {}) {
    this.mirror = mirror;
    this.handLandmarker = null;
    this.lastTimestampMs = -1;
  }

  async init() {
    if (this.handLandmarker) return;
    const vision = await import(CONFIG.MEDIAPIPE.BUNDLE_URL);
    const filesetResolver = await vision.FilesetResolver.forVisionTasks(CONFIG.MEDIAPIPE.WASM_URL);

    this.handLandmarker = await vision.HandLandmarker.createFromOptions(filesetResolver, {
      baseOptions: {
        modelAssetPath: CONFIG.MEDIAPIPE.MODEL_URL,
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numHands: CONFIG.MEDIAPIPE.NUM_HANDS,
      minHandDetectionConfidence: CONFIG.MEDIAPIPE.MIN_DETECTION_CONFIDENCE,
      minHandPresenceConfidence: CONFIG.MEDIAPIPE.MIN_PRESENCE_CONFIDENCE,
      minTrackingConfidence: CONFIG.MEDIAPIPE.MIN_TRACKING_CONFIDENCE,
    });
  }

  detect(videoElement, nowMs) {
    if (!this.handLandmarker || videoElement.readyState < 2) {
      return [];
    }
    // Garantiza tiempo estrictamente monotónico para MediaPipe VIDEO
    const safeTs = nowMs <= this.lastTimestampMs ? this.lastTimestampMs + 1 : nowMs;
    this.lastTimestampMs = safeTs;

    const result = this.handLandmarker.detectForVideo(videoElement, safeTs);
    if (!result || !result.landmarks || !result.landmarks.length) {
      return [];
    }

    return result.landmarks.map((landmarks, idx) => {
      const rawCat = result.handedness?.[idx]?.[0];
      const rawLabel = rawCat?.categoryName || "Unknown";
      // En cámara frontal con espejo visual, la mano física derecha aparece como "Left" en el frame crudo
      let userHand = rawLabel;
      if (this.mirror) {
        if (rawLabel === "Left") userHand = "Right";
        else if (rawLabel === "Right") userHand = "Left";
      }

      const normalizedLandmarks = this.mirror
        ? landmarks.map((pt) => ({ x: 1 - pt.x, y: pt.y, z: pt.z }))
        : landmarks.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z }));

      return {
        handedness: userHand, // "Left" | "Right" desde perspectiva del operador
        handednessScore: Number((rawCat?.score ?? 0).toFixed(2)),
        landmarks: normalizedLandmarks,
      };
    });
  }

  drawFrame(canvas, videoElement, hands) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    if (this.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(videoElement, 0, 0, w, h);
    ctx.restore();

    for (const hand of hands) {
      const color = hand.handedness === "Left" ? "#38bdf8" : "#4ade80";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;

      for (const [a, b] of HAND_CONNECTIONS) {
        const p1 = hand.landmarks[a];
        const p2 = hand.landmarks[b];
        ctx.beginPath();
        ctx.moveTo(p1.x * w, p1.y * h);
        ctx.lineTo(p2.x * w, p2.y * h);
        ctx.stroke();
      }

      for (let i = 0; i < hand.landmarks.length; i++) {
        const pt = hand.landmarks[i];
        ctx.fillStyle = i === 8 ? "#f5b700" : color;
        ctx.beginPath();
        ctx.arc(pt.x * w, pt.y * h, i === 8 ? 5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      const wrist = hand.landmarks[0];
      const label = hand.handedness === "Left" ? "IZQUIERDA (Orugas)" : "DERECHA (Brazo)";
      const lx = Math.max(8, Math.min(w - 165, wrist.x * w - 55));
      const ly = Math.max(22, wrist.y * h + 22);

      ctx.fillStyle = "rgba(13, 17, 23, 0.82)";
      ctx.fillRect(lx - 6, ly - 15, 165, 22);
      ctx.fillStyle = color;
      ctx.font = "bold 12px system-ui, sans-serif";
      ctx.fillText(`${label} ${Math.round(hand.handednessScore * 100)}%`, lx, ly);
    }
  }

  close() {
    if (this.handLandmarker) {
      this.handLandmarker.close();
      this.handLandmarker = null;
    }
    this.lastTimestampMs = -1;
  }
}