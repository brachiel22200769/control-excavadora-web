# 🎮 Plataforma Web IoT — Control, Telemetría, IA y Visor 3D (Excavadora IoT)

Aplicación web modular (HTML5, Bootstrap 5, JavaScript ES Modules y **Three.js**) desplegada en **GitHub Pages (HTTPS)** para el control y monitoreo en tiempo real de una excavadora IoT sobre AWS (FastAPI + Amazon RDS + WebSockets).

Integra control táctil/web, visión por computadora, sensores inerciales, control por voz con IA multimodal (**"Dora"**), sesión compartida entre pestañas y un **visor 3D en vivo conectado al WebSocket** presente en todos los módulos.

---

## Módulos Integrados

| Módulo | Archivo | Descripción |
| :--- | :--- | :--- |
| **Control Principal, Demos y Admin** | `index.html` | Login, Registro, Modo Invitado (5 min), joysticks de orugas y cabina/brazo, botones auxiliares, ejecución/editor de Demos, Historial en Vivo (RDS) y Panel de Administración. |
| **Control por Gestos (CV)** | `gestos.html` | Detección de manos con **MediaPipe Hand Landmarker**, calibración de centro, zona muerta ajustable, modo simulación local y armado de envío real (REST + WSS). |
| **Giroscopio / Sensores** | `giroscopio.html` | Control mediante `DeviceOrientation` y `DeviceMotion` (inclinación + sacudida vertical), *Dead-Man's Switch*, simulador de escritorio y reasignación de acciones. |
| **Control por Voz IA ("Dora")** | `voz.html` | Grabación explícita de audio (máx. 8 s / 2 MB) con onda en vivo y confirmación manual, más **Asistente Inteligente Manos Libres ("Dora")** con reconocimiento continuo, respuesta por voz y ejecución automática. Soporta **Gemini** y **Groq**. |
| **Visor 3D en Tiempo Real** | `assets/excavator-3d-widget.js` | Widget flotante en **Three.js** presente en todas las vistas, conectado directamente al WebSocket para animar en vivo orugas, giro de cabina, brazo/garra articulados, faros, baliza de demo y pulso de claxon (comandos `1–13`). |

---

## Características Clave

* **Indicadores independientes en tiempo real:** LEDs separados para **API**, **RDS** y **WSS** (más estado de **IA** en `voz.html`).
* **Sesión compartida entre módulos:** al iniciar sesión en `index.html` y navegar hacia `gestos.html`, `giroscopio.html` o `voz.html`, la sesión JWT y la unidad activa se heredan automáticamente vía `sessionStorage` (`excavadora_shared_session`) sin volver a pedir contraseña.
* **Seguridad operativa:**
  * Todos los módulos avanzados arrancan en **Modo Local (simulación)** antes de armar el envío real.
  * Paro prioritario **`STOP (Código 13)`** en botón dedicado y tecla `Espacio`.
  * Desarmado automático al ocultar la pestaña (`visibilitychange`), cerrar ventana o perder conexión WSS.
* **Sincronización visual:** animación fantasma de joysticks en `index.html` y modelo 3D minimizable en la esquina inferior derecha sincronizado con cada evento del WebSocket.

---

## Estructura del Proyecto

```text
control_excavadora_web/
├── index.html                        # Panel principal (Control, Historial, Mis Demos, Admin)
├── gestos.html                       # Módulo Control por Gestos (MediaPipe)
├── giroscopio.html                   # Módulo Giroscopio / Sensores Inerciales
├── voz.html                          # Módulo Control por Voz IA y Asistente "Dora"
└── assets/
    ├── main.js                       # Lógica principal, joysticks, WSS y sesión compartida
    ├── api.js                        # Cliente REST y manejo de sesión
    ├── admin.js                      # Panel de administración (inventario, modelos, auditoría)
    ├── demoEditor.js                 # Editor de secuencias DEMO
    ├── config.js                     # Endpoints API / WSS
    ├── excavator-3d-widget.js        # Visor 3D flotante en Three.js conectado a WSS
    ├── style.css / admin-theme.css   # Estilos del panel principal y administración
    ├── cv-iot/                       # Scripts y estilos aislados de gestos.html
    │   └── assets/
    │       ├── css/style.css
    │       └── js/ (app.js, camera.js, hand-tracker.js, gesture-engine.js, ws-client.js, ...)
    ├── sensor-iot/                   # Scripts y estilos aislados de giroscopio.html
    │   ├── css/style.css
    │   └── js/ (app.js, sensor-manager.js, orientation-engine.js, shake-engine.js, ...)
    └── voz/                          # Scripts y estilos aislados de voz.html
        ├── css/style.css
        └── js/ (app.js, ai-client.js, assistant-manager.js, audio-manager.js, ...)
```

---

## Requisitos y Despliegue

* **HTTPS obligatorio** (GitHub Pages o `localhost`) para acceso a cámara, micrófono, reconocimiento de voz (`Web Speech API`) y sensores inerciales del navegador.
* No requiere proceso de compilación (*build*); funciona directamente con módulos ES nativos y CDN (Bootstrap 5, MediaPipe y Three.js).
* Para apuntar a otro backend, actualiza la URL base en `assets/config.js` y en los `config.js` de cada submódulo (`cv-iot`, `sensor-iot`, `voz`).

---

## Autor

**Erick Brachiel Silva Barriga**  
Ingeniería en Sistemas Computacionales — Instituto Tecnológico de Pachuca (2026)
