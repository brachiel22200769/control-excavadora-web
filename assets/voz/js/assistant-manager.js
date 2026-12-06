import { CONFIG } from "./config.js";

function normalizeText(str) {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export class AssistantManager {
  constructor({ onStatus, onHeard, onWakeCommand, onError }) {
    this.onStatus = onStatus || (() => {});
    this.onHeard = onHeard || (() => {});
    this.onWakeCommand = onWakeCommand || (() => {});
    this.onError = onError || (() => {});

    this.RecognitionClass = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    this.recognition = null;
    this.active = false;
    this.busy = false;
    this.voiceReply = true;
    this.lastSentText = "";
    this.lastSentAt = 0;
  }

  isSupported() {
    return this.RecognitionClass !== null;
  }

  isActive() {
    return this.active;
  }

  setVoiceReply(enabled) {
    this.voiceReply = Boolean(enabled);
  }

  setBusy(isBusy) {
    this.busy = Boolean(isBusy);
    if (this.active) {
      this.onStatus(this.busy ? "processing" : "listening");
    }
  }

  speak(text) {
    if (!this.voiceReply || !("speechSynthesis" in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "es-MX";
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignorar si el navegador bloquea síntesis
    }
  }

  start() {
    if (this.active) return;
    if (!this.isSupported()) {
      this.onError("Tu navegador no soporta escucha continua (usa Chrome, Edge o Android Chrome).");
      return;
    }

    this.active = true;
    this._createAndStart();
    this.onStatus("listening");
  }

  stop() {
    this.active = false;
    this.busy = false;
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch {
        // ignorar
      }
      this.recognition = null;
    }
    this.onStatus("idle");
  }

  _createAndStart() {
    const rec = new this.RecognitionClass();
    rec.lang = "es-MX";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      if (!this.active || this.busy) return;

      let interim = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) {
          finalChunk += " " + transcript;
        } else {
          interim += " " + transcript;
        }
      }

      const display = (finalChunk || interim).trim();
      if (display) {
        this.onHeard(display, Boolean(finalChunk.trim()));
      }

      if (!finalChunk.trim()) return;

      const commandPhrase = this._extractFromWakeWord(finalChunk.trim());
      if (!commandPhrase) return;

      // Evita duplicados en menos de 1.5 s
      const now = Date.now();
      if (commandPhrase === this.lastSentText && now - this.lastSentAt < 1500) {
        return;
      }
      this.lastSentText = commandPhrase;
      this.lastSentAt = now;

      this.onWakeCommand(commandPhrase);
    };

    rec.onerror = (event) => {
      if (!this.active) return;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        this.stop();
        this.onError("Permiso de micrófono denegado para el asistente continuo.");
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        this.onError(`Error de reconocimiento continuo: ${event.error}`);
      }
    };

    rec.onend = () => {
      // Reinicio automático para que escuche todo el tiempo hasta que se desactive
      if (this.active) {
        setTimeout(() => {
          if (this.active) {
            try {
              rec.start();
            } catch {
              this._createAndStart();
            }
          }
        }, 250);
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this.stop();
      this.onError("No se pudo iniciar la escucha continua del micrófono.");
    }
  }

  _extractFromWakeWord(rawText) {
    const wake = normalizeText(CONFIG.WAKE_WORD);
    const norm = normalizeText(rawText);
    const regex = new RegExp(`\\b${wake}\\b`, "i");
    const match = norm.match(regex);
    if (!match || match.index === undefined) return null;
    // Devuelve desde "dora" hasta el final de la frase
    return norm.slice(match.index).trim();
  }
}