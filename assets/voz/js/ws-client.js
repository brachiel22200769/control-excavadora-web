import { CONFIG } from "./config.js";

export class WsClient {
  constructor({ onStatus, onMessage, onLog }) {
    this.onStatus = onStatus;
    this.onMessage = onMessage;
    this.onLog = onLog;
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
    this._open();
  }

  _open() {
    const url = `${CONFIG.WS_BASE_URL}/ws/vehiculos/${this.vehicleId}?token=${encodeURIComponent(this.token)}`;
    this.onStatus("connecting");

    try {
      this.ws = new WebSocket(url);
    } catch {
      this.onStatus("error");
      return;
    }

    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.onStatus("connected");
      this.onLog(`WSS conectado a unidad #${this.vehicleId}.`, "wss");
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.vehiculo !== undefined && Number(msg.vehiculo) !== this.vehicleId) {
          return;
        }
        this.onMessage(msg);
      } catch {
        this.onLog("WSS recibió un mensaje no JSON.", "warn");
      }
    };

    this.ws.onerror = () => {
      this.onStatus("error");
    };

    this.ws.onclose = (ev) => {
      this.ws = null;
      if (this.manualClose) {
        this.onStatus("disconnected");
        return;
      }
      this.onStatus("disconnected");
      this.onLog(`WSS cerrado (código ${ev.code}). No se reenviarán comandos pendientes.`, "warn");

      if (ev.code === 4003) {
        this.onLog("WSS rechazado por autorización (4003).", "err");
        return;
      }
      if (this.reconnectAttempts < CONFIG.WS_MAX_RECONNECTS) {
        this.reconnectAttempts += 1;
        const delay = CONFIG.WS_BASE_DELAY_MS * this.reconnectAttempts;
        this.reconnectTimer = setTimeout(() => this._open(), delay);
      } else {
        this.onLog("Se alcanzó el máximo de reconexiones WSS.", "err");
      }
    };
  }

  disconnect() {
    this.manualClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, "Cierre manual");
      } catch {
        // ignorar
      }
      this.ws = null;
    }
    this.onStatus("disconnected");
  }

  isConnected() {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}