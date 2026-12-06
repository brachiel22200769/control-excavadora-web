import { CONFIG } from "./config.js";

const PREFERRED_MIMES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/ogg",
];

export class AudioManager {
  constructor({ canvas, onTick, onFinish, onCancel, onError }) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext("2d") : null;
    this.onTick = onTick;
    this.onFinish = onFinish;
    this.onCancel = onCancel;
    this.onError = onError;

    this.stream = null;
    this.recorder = null;
    this.chunks = [];
    this.audioCtx = null;
    this.analyser = null;
    this.rafId = null;
    this.tickTimer = null;
    this.maxTimer = null;
    this.startedAt = 0;
    this.cancelled = false;
    this.peakLevel = 0;
    this.mimeType = "";
  }

  isRecording() {
    return this.recorder !== null && this.recorder.state === "recording";
  }

  _pickSupportedMime() {
    if (typeof MediaRecorder === "undefined") return "";
    for (const mime of PREFERRED_MIMES) {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return "";
  }

  async start() {
    if (this.isRecording()) return;

    if (!window.isSecureContext && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
      this.onError("El micrófono requiere HTTPS (GitHub Pages o localhost).");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      this.onError("Este navegador no soporta grabación con MediaRecorder.");
      return;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      this.onError(`Permiso de micrófono denegado o no disponible (${err?.name || "Error"}).`);
      return;
    }

    this.mimeType = this._pickSupportedMime();
    this.chunks = [];
    this.cancelled = false;
    this.peakLevel = 0;

    try {
      this.recorder = this.mimeType
        ? new MediaRecorder(this.stream, { mimeType: this.mimeType })
        : new MediaRecorder(this.stream);
    } catch {
      this._releaseResources();
      this.onError("No se pudo inicializar MediaRecorder con un formato compatible.");
      return;
    }

    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
    };

    this.recorder.onstop = () => {
      const durationSec = Math.max(0.1, (performance.now() - this.startedAt) / 1000);
      const wasCancelled = this.cancelled;
      const peak = this.peakLevel;
      const finalMime = (this.recorder?.mimeType || this.mimeType || "audio/webm").split(";")[0];
      const blob = new Blob(this.chunks, { type: finalMime });

      this._releaseResources();

      if (wasCancelled) {
        this.onCancel();
        return;
      }
      if (blob.size === 0) {
        this.onError("La grabación quedó vacía.");
        return;
      }
      if (blob.size > CONFIG.AUDIO_MAX_BYTES) {
        this.onError("El audio superó el límite de 2 MB.");
        return;
      }
      if (peak < 0.015) {
        this.onError("Se detectó silencio en el micrófono. Habla más cerca e intenta de nuevo.");
        return;
      }

      this.onFinish({ blob, mimeType: finalMime, durationSec, sizeBytes: blob.size });
    };

    this._startWaveform();
    this.startedAt = performance.now();
    this.recorder.start();

    this.tickTimer = setInterval(() => {
      const elapsedSec = (performance.now() - this.startedAt) / 1000;
      this.onTick(elapsedSec);
    }, 100);

    this.maxTimer = setTimeout(() => {
      if (this.isRecording()) this.stop();
    }, CONFIG.AUDIO_MAX_DURATION_MS);
  }

  stop() {
    if (this.isRecording()) {
      this.recorder.stop();
    }
  }

  cancel() {
    this.cancelled = true;
    if (this.isRecording()) {
      this.recorder.stop();
    } else {
      this._releaseResources();
      this.onCancel();
    }
  }

  _startWaveform() {
    if (!this.ctx || !this.stream) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    this.audioCtx = new AudioContextClass();
    const source = this.audioCtx.createMediaStreamSource(this.stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 1024;
    source.connect(this.analyser);

    const buffer = new Uint8Array(this.analyser.fftSize);
    const draw = () => {
      if (!this.analyser || !this.ctx) return;
      this.rafId = requestAnimationFrame(draw);
      this.analyser.getByteTimeDomainData(buffer);

      const { width, height } = this.canvas;
      this.ctx.fillStyle = "#090d12";
      this.ctx.fillRect(0, 0, width, height);
      this.ctx.lineWidth = 2;
      this.ctx.strokeStyle = "#38bdf8";
      this.ctx.beginPath();

      const slice = width / buffer.length;
      let x = 0;
      for (let i = 0; i < buffer.length; i++) {
        const norm = (buffer[i] - 128) / 128;
        const abs = Math.abs(norm);
        if (abs > this.peakLevel) this.peakLevel = abs;
        const y = (height / 2) + norm * (height * 0.42);
        if (i === 0) this.ctx.moveTo(x, y);
        else this.ctx.lineTo(x, y);
        x += slice;
      }
      this.ctx.stroke();
    };
    draw();
  }

  _clearWaveform() {
    if (!this.ctx || !this.canvas) return;
    this.ctx.fillStyle = "#090d12";
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.strokeStyle = "#334155";
    this.ctx.beginPath();
    this.ctx.moveTo(0, this.canvas.height / 2);
    this.ctx.lineTo(this.canvas.width, this.canvas.height / 2);
    this.ctx.stroke();
  }

  _releaseResources() {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.maxTimer) clearTimeout(this.maxTimer);
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.tickTimer = null;
    this.maxTimer = null;
    this.rafId = null;

    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;

    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.recorder = null;
    this._clearWaveform();
  }
}