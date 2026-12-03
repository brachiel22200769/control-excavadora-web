export class CameraManager {
  constructor(videoElement, { width = 640, height = 480 } = {}) {
    this.video = videoElement;
    this.width = width;
    this.height = height;
    this.stream = null;
  }

  static isSupported() {
    return Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function");
  }

  async start() {
    if (!CameraManager.isSupported()) {
      throw new Error("Este navegador no soporta getUserMedia o no estás en un contexto seguro (HTTPS/localhost).");
    }
    this.stop();

    const constraints = {
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: this.width },
        height: { ideal: this.height },
      },
    };

    this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    this.video.srcObject = this.stream;

    await new Promise((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error("No se pudieron cargar los metadatos del flujo de video."));
      };
      const cleanup = () => {
        this.video.removeEventListener("loadedmetadata", onLoaded);
        this.video.removeEventListener("error", onError);
      };
      this.video.addEventListener("loadedmetadata", onLoaded);
      this.video.addEventListener("error", onError);
    });

    await this.video.play();
    return {
      width: this.video.videoWidth || this.width,
      height: this.video.videoHeight || this.height,
    };
  }

  stop() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
    }
  }

  isActive() {
    return Boolean(this.stream && this.stream.active);
  }
}