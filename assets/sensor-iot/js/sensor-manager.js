export class SensorManager {
  constructor({ smoothingAlpha = 0.25, gravityAlpha = 0.8 } = {}) {
    this.smoothingAlpha = smoothingAlpha;
    this.gravityAlpha = gravityAlpha;

    this.active = false;
    this.simMode = false;
    this.permissionState = "IDLE"; // IDLE | GRANTED | DENIED | UNSUPPORTED

    this.orientation = null; // { alpha, beta, gamma, timestamp }
    this.motion = null;      // { ax, ay, az, worldAz, usedGravityEstimate, timestamp }
    this.gravity = { x: 0, y: 0, z: 9.81 };

    this._onOrientation = this._handleOrientation.bind(this);
    this._onMotion = this._handleMotion.bind(this);
  }

  static isSecureAndSupported() {
    return {
      isSecure: window.isSecureContext,
      hasOrientation: typeof window.DeviceOrientationEvent !== "undefined",
      hasMotion: typeof window.DeviceMotionEvent !== "undefined",
    };
  }

  async requestPermissionsAndStart() {
    if (!window.isSecureContext) {
      throw new Error("Los sensores inerciales requieren HTTPS (o localhost).");
    }

    const needOrientPerm =
      typeof window.DeviceOrientationEvent !== "undefined" &&
      typeof window.DeviceOrientationEvent.requestPermission === "function";
    const needMotionPerm =
      typeof window.DeviceMotionEvent !== "undefined" &&
      typeof window.DeviceMotionEvent.requestPermission === "function";

    if (needOrientPerm) {
      const res = await window.DeviceOrientationEvent.requestPermission();
      if (res !== "granted") {
        this.permissionState = "DENIED";
        throw new Error("Permiso de orientación denegado por el usuario.");
      }
    }

    if (needMotionPerm) {
      const res = await window.DeviceMotionEvent.requestPermission();
      if (res !== "granted") {
        this.permissionState = "DENIED";
        throw new Error("Permiso de acelerómetro denegado por el usuario.");
      }
    }

    this.stop();
    this.simMode = false;
    this.permissionState = "GRANTED";
    this.active = true;

    window.addEventListener("deviceorientation", this._onOrientation, true);
    window.addEventListener("devicemotion", this._onMotion, true);
    return true;
  }

  startSimulator() {
    this.stop();
    this.simMode = true;
    this.active = true;
    this.permissionState = "SIMULATED";
    const now = performance.now();
    this.orientation = { alpha: 0, beta: 0, gamma: 0, timestamp: now };
    this.motion = { ax: 0, ay: 0, az: 0, worldAz: 0, usedGravityEstimate: false, timestamp: now };
  }

  setSimulatedOrientation({ alpha, beta, gamma }) {
    if (!this.simMode || !this.active) return;
    this.orientation = {
      alpha: ((Number(alpha) % 360) + 360) % 360,
      beta: Number(beta),
      gamma: Number(gamma),
      timestamp: performance.now(),
    };
  }

  setSimulatedMotion({ ax = 0, ay = 0, az = 0 }) {
    if (!this.simMode || !this.active) return;
    const now = performance.now();
    const worldAz = this._projectToWorldZ(ax, ay, az, this.orientation);
    this.motion = { ax, ay, az, worldAz, usedGravityEstimate: false, timestamp: now };
  }

  stop() {
    window.removeEventListener("deviceorientation", this._onOrientation, true);
    window.removeEventListener("devicemotion", this._onMotion, true);
    this.active = false;
    this.simMode = false;
    this.orientation = null;
    this.motion = null;
  }

  isActive() {
    return this.active;
  }

  isSimulated() {
    return this.simMode;
  }

  getSnapshot(nowMs = performance.now(), staleMs = 700) {
    if (!this.active) {
      return {
        active: false,
        simulated: false,
        orientation: null,
        motion: null,
        isOrientationStale: true,
        isMotionStale: true,
      };
    }

    // En simulador refrescamos la marca temporal si sigue activo
    if (this.simMode && this.orientation) {
      this.orientation.timestamp = nowMs;
      if (this.motion) this.motion.timestamp = nowMs;
    }

    const isOrientationStale = !this.orientation || nowMs - this.orientation.timestamp > staleMs;
    const isMotionStale = !this.motion || nowMs - this.motion.timestamp > staleMs;

    return {
      active: this.active,
      simulated: this.simMode,
      orientation: isOrientationStale ? null : { ...this.orientation },
      motion: isMotionStale ? null : { ...this.motion },
      isOrientationStale,
      isMotionStale,
    };
  }

  _getScreenAngle() {
    if (window.screen?.orientation && Number.isFinite(window.screen.orientation.angle)) {
      return window.screen.orientation.angle;
    }
    return Number(window.orientation) || 0;
  }

  _normalizeOrientationByScreen(alpha, beta, gamma) {
    const angle = this._getScreenAngle();
    if (angle === 90) return { alpha, beta: -gamma, gamma: beta };
    if (angle === -90 || angle === 270) return { alpha, beta: gamma, gamma: -beta };
    if (angle === 180) return { alpha, beta: -beta, gamma: -gamma };
    return { alpha, beta, gamma };
  }

  _normalizeAccelByScreen(x, y, z) {
    const angle = this._getScreenAngle();
    if (angle === 90) return { x: -y, y: x, z };
    if (angle === -90 || angle === 270) return { x: y, y: -x, z };
    if (angle === 180) return { x: -x, y: -y, z };
    return { x, y, z };
  }

  _smoothAngleCircular(prev, next, a) {
    let diff = ((next - prev + 540) % 360) - 180;
    return (((prev + a * diff) % 360) + 360) % 360;
  }

  _handleOrientation(e) {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    if (!Number.isFinite(e.alpha) || !Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;

    const norm = this._normalizeOrientationByScreen(e.alpha, e.beta, e.gamma);
    const now = performance.now();

    if (!this.orientation) {
      this.orientation = { ...norm, timestamp: now };
      return;
    }

    const a = this.smoothingAlpha;
    this.orientation = {
      alpha: this._smoothAngleCircular(this.orientation.alpha, norm.alpha, a),
      beta: this.orientation.beta + a * (norm.beta - this.orientation.beta),
      gamma: this.orientation.gamma + a * (norm.gamma - this.orientation.gamma),
      timestamp: now,
    };
  }

  _handleMotion(e) {
    const now = performance.now();
    const acc = e.acceleration;
    const accG = e.accelerationIncludingGravity;

    let rawX = null;
    let rawY = null;
    let rawZ = null;
    let usedGravityEstimate = false;

    if (acc && Number.isFinite(acc.x) && Number.isFinite(acc.y) && Number.isFinite(acc.z)) {
      rawX = acc.x;
      rawY = acc.y;
      rawZ = acc.z;
    } else if (accG && Number.isFinite(accG.x) && Number.isFinite(accG.y) && Number.isFinite(accG.z)) {
      // Filtro pasa-bajas para estimar gravedad cuando acceleration es null
      const gA = this.gravityAlpha;
      this.gravity.x = gA * this.gravity.x + (1 - gA) * accG.x;
      this.gravity.y = gA * this.gravity.y + (1 - gA) * accG.y;
      this.gravity.z = gA * this.gravity.z + (1 - gA) * accG.z;
      rawX = accG.x - this.gravity.x;
      rawY = accG.y - this.gravity.y;
      rawZ = accG.z - this.gravity.z;
      usedGravityEstimate = true;
    } else {
      return;
    }

    const norm = this._normalizeAccelByScreen(rawX, rawY, rawZ);
    const worldAz = this._projectToWorldZ(norm.x, norm.y, norm.z, this.orientation);

    this.motion = {
      ax: norm.x,
      ay: norm.y,
      az: norm.z,
      worldAz,
      usedGravityEstimate,
      timestamp: now,
    };
  }

  /**
   * Proyección exacta del vector de aceleración lineal al eje Z vertical del mundo
   * usando la tercera fila de R_z(alpha) * R_x(beta) * R_y(gamma).
   */
  _projectToWorldZ(ax, ay, az, orient) {
    if (!orient) return az;
    const b = (orient.beta * Math.PI) / 180;
    const g = (orient.gamma * Math.PI) / 180;
    const r31 = -Math.cos(b) * Math.sin(g);
    const r32 = Math.sin(b);
    const r33 = Math.cos(b) * Math.cos(g);
    return r31 * ax + r32 * ay + r33 * az;
  }
}