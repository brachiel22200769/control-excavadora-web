import { CONFIG } from "./config.js";

export class ApiClient {
  constructor(baseUrl = CONFIG.API_BASE_URL, timeoutMs = CONFIG.HTTP_TIMEOUT_MS) {
    this.baseUrl = baseUrl;
    this.timeoutMs = timeoutMs;
    this.token = null;
  }

  setToken(token) {
    this.token = token || null;
  }

  getToken() {
    return this.token;
  }

  async _request(path, { method = "GET", body = null, auth = true } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const headers = { "ngrok-skip-browser-warning": "true" };

    if (auth && this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    if (body !== null) {
      headers["Content-Type"] = "application/json";
    }

    const t0 = performance.now();
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const latencyMs = Math.round(performance.now() - t0);
      const data = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data, latencyMs };
    } catch (err) {
      const latencyMs = Math.round(performance.now() - t0);
      const isTimeout = err?.name === "AbortError";
      return {
        ok: false,
        status: 0,
        data: { detail: isTimeout ? "Timeout de red al consultar la API." : "Error de conexión con la API." },
        latencyMs,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  health() {
    return this._request("/health", { method: "GET", auth: false });
  }

  login(username, password) {
    return this._request("/auth/login", {
      method: "POST",
      auth: false,
      body: { username, password },
    });
  }

  guestLogin() {
    return this._request("/auth/guest", { method: "POST", auth: false });
  }

  logout() {
    return this._request("/auth/logout", { method: "POST", auth: true });
  }

  getMyVehicles() {
    return this._request("/vehiculos/mios", { method: "GET", auth: true });
  }

  getVehicleCommands(vehicleId) {
    return this._request(`/vehiculos/${vehicleId}/comandos`, { method: "GET", auth: true });
  }

  sendMovement(vehicleId, commandId, origen = CONFIG.ORIGIN_LABEL) {
    return this._request(`/vehiculos/${vehicleId}/movimiento`, {
      method: "POST",
      auth: true,
      body: { id_comando: Number(commandId), origen },
    });
  }
}