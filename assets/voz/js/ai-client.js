import { CONFIG } from "./config.js";

export class AiClient {
  constructor(apiClient, timeoutMs = CONFIG.AI_TIMEOUT_MS) {
    this.api = apiClient;
    this.timeoutMs = timeoutMs;
  }

  async interpretVoice({ blob, mimeType, durationSec, provider }) {
    const token = this.api.getToken();
    if (!token) {
      return {
        ok: false,
        status: 401,
        data: { detail: "Inicia sesión antes de consultar el intérprete de voz IA." },
        latencyMs: 0,
      };
    }

    const ext = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
    const formData = new FormData();
    formData.append("audio", blob, `orden.${ext}`);
    formData.append("provider", provider);
    formData.append("duration_sec", String(Number(durationSec.toFixed(2))));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const t0 = performance.now();

    try {
      const res = await fetch(`${CONFIG.API_BASE_URL}/voice/interpret`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "ngrok-skip-browser-warning": "true",
        },
        body: formData,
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
        data: {
          detail: isTimeout
            ? "Tiempo de espera agotado al interpretar el audio con IA."
            : "Error de red al enviar el audio al servicio auxiliar.",
        },
        latencyMs,
      };
    } finally {
      clearTimeout(timer);
    }
  }
  async interpretText({ texto, provider }) {
    const token = this.api.getToken();
    if (!token) {
      return {
        ok: false,
        status: 401,
        data: { detail: "Inicia sesión antes de activar el asistente inteligente." },
        latencyMs: 0,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const t0 = performance.now();

    try {
      const res = await fetch(`${CONFIG.API_BASE_URL}/voice/interpret-text`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify({ texto, provider }),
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
        data: {
          detail: isTimeout
            ? "Tiempo de espera agotado al consultar el asistente IA."
            : "Error de red al consultar el asistente IA.",
        },
        latencyMs,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}