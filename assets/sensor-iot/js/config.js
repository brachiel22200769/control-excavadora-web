export const CONFIG = {
  API_BASE_URL: "https://mutual-spearhead-factoid.ngrok-free.dev/api",
  WS_BASE_URL: "wss://mutual-spearhead-factoid.ngrok-free.dev",
  SWAGGER_URL: "https://mutual-spearhead-factoid.ngrok-free.dev/docs",
  COMMAND_ORIGIN: "Sensor_Movil",
  HTTP_TIMEOUT_MS: 6000,
  HEALTH_POLL_MS: 10000,

  WS: {
    INITIAL_RETRY_MS: 1500,
    MAX_RETRY_MS: 15000,
    MAX_RETRIES: 6,
  },

  CATALOG_CODES: {
    1: "GIRANDO IZQUIERDA",
    2: "AVANZANDO",
    3: "RETROCEDIENDO",
    4: "GIRANDO DERECHA",
    5: "SONIDO ON/OFF",
    6: "ON/OFF",
    7: "LUCES ON/OFF",
    8: "MODO AUX",
    9: "ROTANDO CABINA IZQ",
    10: "SUBIR BRAZO",
    11: "BAJAR BRAZO",
    12: "ROTANDO CABINA DER",
    13: "DETENIDO",
  },

  // Mapeo inicial alineado a tu main.js (editable en vivo desde la UI)
  DEFAULT_ACTION_MAP: {
    TILT_FORWARD: 2,   // Beta adelante -> AVANZANDO
    TILT_BACKWARD: 3,  // Beta atrás    -> RETROCEDIENDO
    TILT_LEFT: 4,      // Gamma izq     -> (igual a main.js)
    TILT_RIGHT: 1,     // Gamma der     -> (igual a main.js)
    ROTATE_LEFT: 9,    // Alpha izq     -> ROTANDO CABINA IZQ
    ROTATE_RIGHT: 12,  // Alpha der     -> ROTANDO CABINA DER
    SHAKE_UP: 10,      // Sacudida ↑    -> SUBIR BRAZO (pala)
    SHAKE_DOWN: 11,    // Sacudida ↓    -> BAJAR BRAZO (pala)
  },

  THRESHOLDS: {
    TRACKS_DEADZONE_DEG: 10,   // Zona muerta orugas (beta / gamma)
    CABIN_DEADZONE_DEG: 15,    // Zona muerta cabina (alpha)
    HOLD_CONFIRM_MS: 250,      // Estabilidad antes de emitir
    SHAKE_THRESHOLD_MS2: 5.0,  // Aceleración mínima vertical (m/s²)
    SHAKE_WINDOW_MIN_MS: 100,  // Ventana mínima de frenado
    SHAKE_WINDOW_MAX_MS: 300,  // Ventana máxima de frenado
    SHAKE_LOCKOUT_MS: 800,     // Bloqueo anti doble conteo
    SHAKE_PULSE_MS: 500,       // Pulso simulado de pala
    STALE_DATA_MS: 700,        // Tiempo máximo sin muestras antes de STOP
    STOP_CODE: 13,
  },

  AUX_BUTTONS: [
    { code: 7, label: "💡 Luces (7)" },
    { code: 5, label: "🔊 Sonido (5)" },
    { code: 8, label: "✨ Aux / Demo (8)" },
    { code: 6, label: "⏻ On/Off (6)" },
  ],
};