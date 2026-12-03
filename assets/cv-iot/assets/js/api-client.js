import { CONFIG } from "./config.js";

export class ApiClient {
  constructor(baseUrl = CONFIG.API_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.token = null;
    this.validCodes = new Set(Object.keys(CONFIG.CATALOG_CODES).map(Number));
  }

  setToken(token) {
    this.token = token || null;
  }

  getToken() {
    return this.token;
  }

  setCatalog(commands) {
    if (!Array.isArray(commands) || !commands.length) return;
    const codes = commands
      .filter((c) => c && c.activo !== false && Number.isInteger(Number(c.codigo)))
      .map((c) => Number(c.codigo));
    if (codes.length) {
      this.validCodes = new Set(codes);
    }
  }

  async _request(path, { method = "GET", body = null, auth = true, timeoutMs = CONFIG.HTTP_TIMEOUT_MS } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const headers = {
      Accept: "application/json",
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

      const contentType = response.headers.get("content-type") || "";
      let data = null;
      if (contentType.includes("application/json")) {
        data = await response.json();
      } else {
        const text = await response.text();
        data = text ? { raw: text } : null;
      }

      if (!response.ok) {
        const detail = data?.detail || data?.mensaje || `HTTP ${response.status}`;
        return { ok: false, status: response.status, error: String(detail), data };
      }

      return { ok: true, status: response.status, data };
    } catch (err) {
      const isTimeout = err?.name === "AbortError";
      return {
        ok: false,
        status: 0,
        error: isTimeout ? `Timeout (${timeoutMs} ms)` : (err?.message || "Error de red"),
        data: null,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async getHealth() {
    return this._request("/health", { method: "GET", auth: false });
  }

  async login(username, password) {
    const u = String(username || "").trim();
    const p = String(password || "");
    if (u.length < 3 || p.length < 4) {
      return { ok: false, status: 400, error: "Usuario o contraseña inválidos." };
    }
    const res = await this._request("/auth/login", {
      method: "POST",
      auth: false,
      body: { username: u, password: p },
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

  async getMyVehicles() {
    return this._request("/vehiculos/mios", { method: "GET", auth: true });
  }

  async getVehicleCommands(vehicleId) {
    const id = Number(vehicleId);
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, status: 400, error: "ID de vehículo inválido." };
    }
    const res = await this._request(`/vehiculos/${id}/comandos`, { method: "GET", auth: true });
    if (res.ok && Array.isArray(res.data)) {
      this.setCatalog(res.data);
    }
    return res;
  }

  async sendMovement(vehicleId, commandCode, origin = CONFIG.COMMAND_ORIGIN) {
    const id = Number(vehicleId);
    const code = Number(commandCode);

    if (!this.token) {
      return { ok: false, status: 401, error: "Sin token de sesión activo." };
    }
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, status: 400, error: "ID de vehículo inválido." };
    }
    if (!Number.isInteger(code) || !this.validCodes.has(code)) {
      return { ok: false, status: 400, error: `Código de comando fuera de catálogo: ${code}` };
    }

    return this._request(`/vehiculos/${id}/movimiento`, {
      method: "POST",
      auth: true,
      body: { id_comando: code, origen: String(origin).slice(0, 30) },
    });
  }
}