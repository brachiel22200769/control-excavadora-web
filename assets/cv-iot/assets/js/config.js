const BACKEND_HOST = "mutual-spearhead-factoid.ngrok-free.dev";

export const CONFIG = Object.freeze({
  API_BASE_URL: `https://${BACKEND_HOST}/api`,
  WS_BASE_URL: `wss://${BACKEND_HOST}`,
  SWAGGER_URL: `https://${BACKEND_HOST}/docs`,
  DEFAULT_VEHICLE_ID: 1,
  COMMAND_ORIGIN: "CV_GESTOS",
  HTTP_TIMEOUT_MS: 6000,
  HEALTH_POLL_MS: 12000,
  MAX_LOG_ENTRIES: 60,

  MEDIAPIPE: Object.freeze({
    VERSION: "0.10.14",
    BUNDLE_URL: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm",
    WASM_URL: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm",
    MODEL_URL: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    NUM_HANDS: 2,
    MIN_DETECTION_CONFIDENCE: 0.6,
    MIN_PRESENCE_CONFIDENCE: 0.6,
    MIN_TRACKING_CONFIDENCE: 0.6,
  }),

  CAMERA: Object.freeze({
    WIDTH: 640,
    HEIGHT: 480,
    MIRROR: true,
    DEFAULT_MAX_FPS: 20,
  }),

  CONTROL: Object.freeze({
    HOLD_CONFIRM_MS: 250,
    LOSS_STOP_MS: 200,
    STOP_CODE: 13,
  }),

  GESTURE_THRESHOLDS: Object.freeze({
    DEADZONE: 0.28,
    HYSTERESIS: 0.07,
    FINGER_EXTENDED_ANGLE_DEG: 145,
    FINGER_CURLED_ANGLE_DEG: 115,
    PINCH_RATIO_MAX: 0.38,
  }),

  WS_RECONNECT: Object.freeze({
    BASE_DELAY_MS: 1000,
    MAX_DELAY_MS: 15000,
    MAX_ATTEMPTS: 6,
  }),

  CATALOG_CODES: Object.freeze({
    1: "GIRANDO IZQUIERDA",
    2: "AVANZANDO",
    3: "RETROCEDIENDO",
    4: "GIRANDO DERECHA",
    5: "SONIDO",
    6: "ON/OFF",
    7: "LUZ",
    8: "MODO DEMO",
    9: "BRAZO IZQUIERDA",
    10: "GARRA ARRIBA",
    11: "GARRA ABAJO",
    12: "BRAZO DERECHA",
    13: "DETENIDO",
  }),
});