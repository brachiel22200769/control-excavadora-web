import { CONFIG } from "./config.js";

export class WsClient {
  constructor({ onStatusChange, onEvent, onRevoked } = {}) {
    this.onStatusChange = onStatusChange || (() => {});
    this.onEvent = onEvent || (() => {});
    this.onRevoked = onRevoked || (() => {});

    this.ws = null;
    this.vehicleId = null;
    this.token = null;
    this.manualClose = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
  }

  connect(vehicleId, token) {
    this.disconnect();
    if (!vehicleId || !token) return;

    this.vehicleId = Number(vehicleId);
    this.token = token;
    this.manualClose = false;
    this.reconnectAttempts = 0;
    this._openSocket();
  }

  _openSocket() {
    if (this.manualClose || !this.vehicleId || !this.token) return;

    const url = `${CONFIG.WS_BASE_URL}/ws/vehiculos/${this.vehicleId}?token=${encodeURIComponent(this.token)}`;
    this.onStatusChange("CONNECTING", `Conectando a vehículo ${this.vehicleId}`);

    try {
      this.ws = new WebSocket(url);
    } catch (err) {
      this.onStatusChange("ERROR", err?.message || "Error al crear WebSocket");
      this._scheduleReconnect();
      return;
    }

    this.ws.addEventListener("open", () => {
      this.reconnectAttempts = 0;
      this.onStatusChange("OPEN", "Canal WSS conectado");
    });

    this.ws.addEventListener("message", (evt) => {
      let payload = null;
      try {
        payload = JSON.parse(evt.data);
      } catch {
        return;
      }

      if (payload?.type === "SESION_REVOCADA") {
        this.manualClose = true;
        this.onRevoked(payload.motivo || "Sesión revocada por el servidor");
        this.disconnect();
        return;
      }

      // Filtra estrictamente por el vehículo activo
      if (payload?.vehiculo !== undefined && Number(payload.vehiculo) !== this.vehicleId) {
        return;
      }

      this.onEvent({
        ...payload,
        receivedAt: new Date(),
      });
    });

    this.ws.addEventListener("error", () => {
      this.onStatusChange("ERROR", "Error en canal WebSocket");
    });

    this.ws.addEventListener("close", (evt) => {
      this.ws = null;
      if (this.manualClose || evt.code === 4003) {
        this.onStatusChange("CLOSED", evt.code === 4003 ? "Rechazado (4003)" : "Desconectado");
        return;
      }
      this.onStatusChange("CLOSED", `Cerrado (código ${evt.code})`);
      this._scheduleReconnect();
    });
  }

  _scheduleReconnect() {
    if (this.manualClose) return;
    if (this.reconnectAttempts >= CONFIG.WS_RECONNECT.MAX_ATTEMPTS) {
      this.onStatusChange("ERROR", "Límite de reconexión alcanzado");
      return;
    }
    this.reconnectAttempts += 1;
    const delay = Math.min(
      CONFIG.WS_RECONNECT.BASE_DELAY_MS * Math.pow(2, this.reconnectAttempts - 1),
      CONFIG.WS_RECONNECT.MAX_DELAY_MS
    );
    this.onStatusChange("RECONNECTING", `Reintento ${this.reconnectAttempts}/${CONFIG.WS_RECONNECT.MAX_ATTEMPTS} en ${delay} ms`);
    this.reconnectTimer = setTimeout(() => this._openSocket(), delay);
  }

  isConnected() {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  disconnect() {
    this.manualClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, "Cierre controlado");
      } catch {
        // noop
      }
      this.ws = null;
    }
    this.onStatusChange("CLOSED", "Desconectado");
  }
}