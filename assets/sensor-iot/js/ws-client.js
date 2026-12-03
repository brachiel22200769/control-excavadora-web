import { CONFIG } from "./config.js";

export class WsClient {
  constructor({ onStatusChange, onEvent, onRevoked } = {}) {
    this.onStatusChange = onStatusChange || (() => {});
    this.onEvent = onEvent || (() => {});
    this.onRevoked = onRevoked || (() => {});

    this.socket = null;
    this.vehicleId = null;
    this.token = null;
    this.manualClose = false;
    this.retries = 0;
    this.retryTimer = null;
  }

  connect(vehicleId, token) {
    this.disconnect();
    if (!vehicleId || !token) return;

    this.vehicleId = Number(vehicleId);
    this.token = token;
    this.manualClose = false;
    this.retries = 0;
    this._openSocket();
  }

  disconnect() {
    this.manualClose = true;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onerror = null;
      this.socket.onclose = null;
      this.socket.close();
      this.socket = null;
    }
    this.onStatusChange("CLOSED", "Desconectado");
  }

  _openSocket() {
    const url = `${CONFIG.WS_BASE_URL}/ws/vehiculos/${this.vehicleId}?token=${encodeURIComponent(this.token)}`;
    this.onStatusChange("CONNECTING", "Conectando...");

    try {
      this.socket = new WebSocket(url);

      this.socket.onopen = () => {
        this.retries = 0;
        this.onStatusChange("OPEN", `Conectado (Unidad #${this.vehicleId})`);
      };

      this.socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === "SESION_REVOCADA") {
            this.manualClose = true;
            this.disconnect();
            this.onRevoked(data.motivo || "Sesión revocada por el servidor");
            return;
          }
          if (data.vehiculo !== undefined && Number(data.vehiculo) !== this.vehicleId) {
            return;
          }
          this.onEvent(data);
        } catch {
          // Ignorar mensajes no JSON
        }
      };

      this.socket.onerror = () => {
        this.onStatusChange("ERROR", "Error de conexión WSS");
      };

      this.socket.onclose = () => {
        this.socket = null;
        if (this.manualClose) {
          this.onStatusChange("CLOSED", "Desconectado");
          return;
        }
        if (this.retries >= CONFIG.WS.MAX_RETRIES) {
          this.onStatusChange("ERROR", "Límite de reconexiones alcanzado");
          return;
        }
        const delay = Math.min(
          CONFIG.WS.INITIAL_RETRY_MS * Math.pow(2, this.retries),
          CONFIG.WS.MAX_RETRY_MS
        );
        this.retries += 1;
        this.onStatusChange("RECONNECTING", `Reintentando (${this.retries}/${CONFIG.WS.MAX_RETRIES})...`);
        this.retryTimer = setTimeout(() => this._openSocket(), delay);
      };
    } catch {
      this.onStatusChange("ERROR", "No se pudo abrir WebSocket");
    }
  }
}