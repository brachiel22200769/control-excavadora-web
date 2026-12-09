# 🎮 Plataforma Web IoT — Control, Telemetría, IA y Gemelo Digital 3D (Excavadora 970 TOP)

Aplicación web modular (HTML5, Bootstrap 5, JavaScript ES6+ Modules y **Three.js**) desplegada en **GitHub Pages (HTTPS)** para el control, monitoreo y simulación en tiempo real de una excavadora IoT sobre AWS (**FastAPI + Amazon RDS + WebSockets WSS**).

Integra cuatro interfaces de control (**Joystick Web**, **Gestos CV**, **Giroscopio/Sensores** e **IA Multimodal por Voz "Dora"**), sesión compartida entre módulos y un **Gemelo Digital 3D en tiempo real (Práctica 5.4)** basado en la excavadora **RC 970 TOP / TRUCK**, presente en todas las vistas y sincronizado con los eventos del WebSocket.

---

## Módulos Integrados

| Módulo | Archivo | Descripción |
| :--- | :--- | :--- |
| **Control Principal, Demos y Admin** | `index.html` | Login, Registro, Modo Invitado (5 min), joysticks de orugas y cabina/brazo, botones auxiliares, ejecución/editor de Demos, Historial en Vivo (RDS) y Panel de Administración. |
| **Control por Gestos (CV)** | `gestos.html` | Detección de manos con **MediaPipe Hand Landmarker**, calibración de centro, zona muerta ajustable, modo simulación local y armado de envío real (REST + WSS). |
| **Giroscopio / Sensores** | `giroscopio.html` | Control mediante `DeviceOrientation` y `DeviceMotion` (inclinación + sacudida vertical), *Dead-Man's Switch*, simulador de escritorio y reasignación de acciones. |
| **Control por Voz IA ("Dora")** | `voz.html` | Grabación explícita de audio (máx. 8 s / 2 MB) con onda en vivo y confirmación manual, más **Asistente Inteligente Manos Libres ("Dora")** con reconocimiento continuo, respuesta por voz y ejecución automática. Soporta **Gemini** y **Groq**. |
| **Gemelo Digital 3D (`970 TOP`)** | `assets/excavator-3d-widget.js` + `assets/twin/` | Visor 3D interactivo en **Three.js** (`OrbitControls`, sombras, pantalla completa, `resize` y contador de **FPS**) integrado en todas las pestañas y sincronizado en vivo con el WebSocket. |

---

## Arquitectura del Gemelo Digital (Práctica 5.4)

El gemelo digital sigue principios de separación de responsabilidades (**SRP**) mediante módulos ES6+ desacoplados:

* **`assets/twin/specs.js`**: centraliza el catálogo oficial de comandos (`1–13`), dimensiones a escala 1:18 (metros), velocidades estimadas, límites mecánicos y parámetros de seguridad (*delta* máximo y *watchdog* visual).
* **`assets/twin/kinematics.js`**: motor de cinemática pura sin dependencias de DOM ni WebGL. Calcula desplazamiento diferencial de orugas independientes (`CMD 1–4`), giro acotado de torreta (`CMD 9, 12`), articulación coordinada de pluma/brazo/cucharón (`CMD 10, 11`), normalización angular contra deriva numérica y parada automática por *watchdog* (`15 s` sin `STOP`).
* **`assets/twin/wss-bridge.js`**: puente de validación de telemetría WSS. Filtra eventos por `id_vehiculo`, descarta paquetes obsoletos por secuencia (`seq` / `id_evento`), evita duplicados en ventana corta (respetando toggles y `STOP 13`), evita *replay* tras reconexión y etiqueta el estado como **`Pose estimada`** al no existir sensores/encoders físicos de retorno.
* **`assets/twin/model-970.js`**: réplica PBR de la excavadora **970 TOP / TRUCK** con jerarquía `raíz → chasis (orugas independientes con scroll UV) → plataforma/torreta (cabina blanca con LED en techo y baliza) → pluma curva (2 tramos + calcomanía TRUCK) → brazo secundario → cucharón metálico con dientes`, más **3 pistones hidráulicos animados dinámicamente entre anclajes reales**.
* **`assets/excavator-3d-widget.js`**: fachada del visor flotante (minimizable y expandible a pantalla completa), configuración de luces, sombras proyectadas (`PCFSoftShadowMap`), cámara en 3.ª persona con `OrbitControls`, observador `ResizeObserver`, manejo de errores WebGL, contador de FPS y parada visual inmediata ante pérdida de conexión WSS.

---

## Fase 1 — Tabla de Medidas, Supuestos y Desviaciones (`970 TOP / TRUCK`)

Al tomarse como referencia inicial la vista comercial del vehículo físico (escala aproximada 1:18 RC), las siguientes dimensiones y límites mecánicos se declaran explícitamente como **supuestos calibrables** pendientes de validación con flexómetro y seis vistas reales:

| Componente | Dimensión supuesta (m) | Referencia en `specs.js` / `model-970.js` | Desviación estimada | Estado |
| :--- | :---: | :--- | :---: | :--- |
| Largo total de orugas | `0.190 m` (19.0 cm) | `dimensions.trackLength` | ±1.5 cm | Supuesto (pendiente medir) |
| Ancho total entre orugas | `0.125 m` (12.5 cm) | `dimensions.trackGauge + trackWidth` | ±1.0 cm | Supuesto (pendiente medir) |
| Altura de orugas | `0.042 m` (4.2 cm) | `dimensions.trackHeight` | ±0.5 cm | Supuesto (pendiente medir) |
| Plataforma / cuerpo amarillo (`970 TOP`) | `0.145 × 0.105 × 0.052 m` | `dimensions.body*` | ±1.0 cm | Supuesto |
| Cabina blanca izquierda + LED techo | `0.068 × 0.050 × 0.062 m` | `dimensions.cabin*` | ±0.8 cm | Supuesto |
| Pluma principal curva (`TRUCK`) | `0.105 m + 0.095 m` (2 tramos) | `dimensions.boomSeg1 / boomSeg2` | ±1.5 cm | Supuesto |
| Brazo secundario (stick) | `0.115 m` | `dimensions.stickLength` | ±1.0 cm | Supuesto |
| Cucharón metálico con 4 dientes | `0.046 × 0.036 × 0.044 m` | `dimensions.bucketWidth` | ±0.8 cm | Supuesto |
| Giro de cabina (`CMD 9 / 12`) | Tope ±340° (`±1.88π rad`) | `limits.turretMinRad / turretMaxRad` | Pendiente verificar | Supuesto |
| Articulación de brazo (`CMD 10 / 11`) | Coordinada + 3 pistones | `armProgress ∈ [0.0, 1.0]` | Pendiente verificar | Supuesto |

---

## Seguridad Operativa y Sesión Compartida

* **Indicadores independientes en tiempo real:** LEDs separados para **API**, **RDS** y **WSS** (más estado de **IA** en `voz.html` y estado WSS/FPS en el gemelo 3D).
* **Sesión compartida entre módulos:** al iniciar sesión en `index.html` y navegar hacia `gestos.html`, `giroscopio.html` o `voz.html`, el token JWT y la unidad activa se heredan automáticamente vía `sessionStorage` (`excavadora_shared_session`).
* **Protecciones activas:**
  * Inicio en **Modo Local (simulación)** en los módulos avanzados antes de habilitar envío real.
  * Paro prioritario **`STOP (Código 13)`** en botón dedicado y tecla `Espacio`.
  * Pérdida de conexión WSS → desarme automático y parada visual inmediata (`WSS OFF`) en el gemelo digital.
  * Desarmado al ocultar pestaña (`visibilitychange`) o cerrar ventana (`beforeunload`).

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
    ├── excavator-3d-widget.js        # Fachada y visor Three.js (OrbitControls, sombras, FPS)
    ├── style.css / admin-theme.css   # Estilos del panel principal y administración
    ├── twin/                         # Módulos del Gemelo Digital 970 TOP (Práctica 5.4)
    │   ├── specs.js                  # Catálogo, dimensiones, velocidades y límites
    │   ├── kinematics.js             # Cinemática diferencial, límites y watchdog visual
    │   ├── wss-bridge.js             # Filtrado WSS (vehículo, secuencia, duplicados)
    │   ├── model-970.js              # Modelo 3D PBR 970 TOP + 3 pistones dinámicos
    │   └── tests/
    │       └── twin.test.mjs         # Pruebas unitarias de cinemática y WSS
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

## Pruebas Unitarias (Cinemática y Puente WSS)

El módulo del gemelo digital incluye pruebas unitarias nativas en Node.js (`node:assert/strict`) que verifican:
1. Límites superior e inferior del brazo (`armProgress ∈ [0, 1]`) sin interpenetración.
2. Signos de rotación y movimiento diferencial de orugas (`CMD 1` izquierda / `CMD 4` derecha).
3. Paro prioritario (`forceStop`) y activación del *watchdog* visual ante comandos sin `STOP`.
4. Filtrado de eventos WSS por vehículo, secuencia obsoleta, duplicados y paso garantizado de `CMD 13`.

Para ejecutarlas desde la raíz de `control_excavadora_web`:

```bash
node assets/twin/tests/twin.test.mjs
```

Salida esperada:
```text
✅ Todas las pruebas unitarias de cinemática y WSS pasaron.
```

---

## Requisitos y Despliegue

* **HTTPS obligatorio** (GitHub Pages o `localhost`) para acceso a cámara, micrófono, `Web Speech API` y sensores inerciales del navegador.
* No requiere proceso de compilación (*build*); funciona con módulos ES6+ nativos y CDN (Bootstrap 5, MediaPipe y Three.js / OrbitControls).
* Para apuntar a otro backend, actualiza la URL base en `assets/config.js` y en los `config.js` de cada submódulo (`cv-iot`, `sensor-iot`, `voz`).

---

## Autor

**Erick Brachiel Silva Barriga**  
Ingeniería en Sistemas Computacionales — Instituto Tecnológico de Pachuca (2026)
