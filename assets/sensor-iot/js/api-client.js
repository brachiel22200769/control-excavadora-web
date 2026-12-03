import { CONFIG } from "./config.js";

export class ApiClient {
  constructor(baseUrl = CONFIG.API_BASE_URL) {
    this.baseUrl = baseUrl;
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
    const timer = setTimeout(() => controller.abort(), CONFIG.HTTP_TIMEOUT_MS);

    const headers = {
      "ngrok-skip-browser-warning": "true",
    };
    if (body !== null) {
      headers["Content-Type"] = "application/json";
    }
    if (auth && this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { raw: text };
      }

      if (!response.ok) {
        const msg = data?.detail || data?.message || `HTTP ${response.status}`;
        return { ok: false, status: response.status, error: String(msg), data };
      }
      return { ok: true, status: response.status, data };
    } catch (err) {
      const msg = err.name === "AbortError" ? "Tiempo de espera agotado (timeout)" : err.message;
      return { ok: false, status: 0, error: msg, data: null };
    } finally {
      clearTimeout(timer);
    }
  }

  getHealth() {
    return this._request("/health", { method: "GET", auth: false });
  }

  async login(username, password) {
    const res = await this._request("/auth/login", {
      method: "POST",
      auth: false,
      body: { username: String(username).trim(), password: String(password) },
    });
    if (res.ok && res.data?.access_token) {
      this.setToken(res.data.access_token);
    }
    return res;
  }

  async startGuest() {
    const res = await this._request("/auth/guest", { method: "POST", auth: false });
    if (res.ok && res.data?.access_token) {
      this.setToken(res.data.access_token);
    }
    return res;
  }

  async logout() {
    if (!this.token) return { ok: true, status: 200 };
    const res = await this._request("/auth/logout", { method: "POST", auth: true });
    this.setToken(null);
    return res;
  }

  getMyVehicles() {
    return this._request("/vehiculos/mios", { method: "GET", auth: true });
  }

  getVehicleCommands(vehicleId) {
    return this._request(`/vehiculos/${Number(vehicleId)}/comandos`, { method: "GET", auth: true });
  }

  sendMovement(vehicleId, idComando, origen = CONFIG.COMMAND_ORIGIN) {
    return this._request(`/vehiculos/${Number(vehicleId)}/movimiento`, {
      method: "POST",
      auth: true,
      body: { id_comando: Number(idComando), origen },
    });
  }
}