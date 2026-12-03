# 🚜 Excavadora IoT - Interfaz Web de Teleoperación, Visión, Sensores y Administración

Frontend web responsivo para el control en tiempo real, gestión de secuencias autónomas (**Demos**), teleoperación avanzada por **Visión por Computadora (Gestos)** y **Electrónica Sensorial (Giroscopio / Acelerómetro)**, y administración comercial de vehículos IoT basados en **ESP8266 + 74HC595**.

🌐 **Despliegue en producción (GitHub Pages):**
`https://brachiel22200769.github.io/control-excavadora-web/`

---

## ✨ Funcionalidades Principales

- **Autenticación JWT, Control por Roles y Herencia de Sesión:**
  - **Inicio de sesión y registro** para usuarios propietarios (`USUARIO`).
  - **Modo Invitado** con reserva exclusiva de 5 minutos, cronómetro en vivo y acceso directo a la unidad en exhibición con su **Demo de Fábrica**.
  - **Panel de Administración (`ADMIN`)** con métricas en tiempo real, gestión de inventario de unidades, catálogo de modelos comerciales, asignación de propietarios y bitácora de auditoría.
  - **Sesión compartida entre módulos:** Al navegar desde el control principal hacia **✋ Control por Gestos** o **📱 Giroscopio**, la app transfiere automáticamente el JWT, el usuario y la unidad activa mediante `sessionStorage` (`excavadora_shared_session`) sin requerir un segundo inicio de sesión.
- **Control de Teleoperación Clásico (`index.html`):**
  - Joysticks virtuales para **Orugas** (`Fwd`, `Rev`, `Izq`, `Der`) y **Cabina / Brazo** (`Sube`, `Baja`, `C.Izq`, `C.Der`) con botón de paro de emergencia **`DETENER TODO (13)`**.
  - Botones centrales **LUCES**, **SONIDO** y **AUX** con estado visual tipo *toggle* fijo en amarillo hasta volver a presionarlos.
  - **Animación Fantasma (Ghosting):** Los controles reaccionan visualmente a los eventos recibidos por WebSocket durante la ejecución de rutinas automáticas.
- **✋ Control por Gestos — Visión por Computadora (`gestos.html`):**
  - Seguimiento de manos en tiempo real en el navegador mediante **MediaPipe Hand Landmarker** sobre HTTPS.
  - Calibración de centro, ajuste de zona muerta, tiempo de confirmación y límite de FPS.
  - Inicia en **Modo Simulación Local** por seguridad, requiere habilitación explícita para envío real (REST + WSS) y ejecuta **STOP prioritario (`13`)** con la tecla `Espacio`, al ocultar la pestaña o al perder conexión.
- **📱 Control por Giroscopio y Acelerómetro — Electrónica Sensorial (`giroscopio.html`):**
  - Lectura de `DeviceOrientation` y `DeviceMotion` en HTTPS con soporte de `requestPermission()` para iOS, normalización por orientación de pantalla, filtro de ruido y proyección de aceleración lineal al eje Z del mundo.
  - Representación 3D interactiva del teléfono, calibración neutral, diferencia circular de `alpha` (cruce `359° ↔ 0°`), detección de sacudida vertical con frenado y bloqueo anti doble conteo, además de reasignación personalizada de movimientos.
  - Seguridad mediante **habilitación mantenida (*Dead-Man's Switch*)** que exige postura neutral para armar y solicita `STOP (13)` al soltar, detectar conflicto entre ejes o perder datos; incluye simulador de escritorio exclusivo para Modo Local.
- **Editor de Secuencias ("Mis Demos"):** Creación, edición y eliminación de demos personalizadas paso a paso (comando, orden, duración y pausa en milisegundos).
- **Historial en Vivo con Hora Local:** Muestra los últimos 10 movimientos persistidos en Amazon RDS, convirtiendo automáticamente las marcas de tiempo UTC del servidor a la zona horaria **`America/Mexico_City`**.
- **UX Adaptativa e Indicadores de Salud (LEDs):** Interfaz con efecto *Liquid Glass*, scroll adaptativo y monitoreo independiente de **API**, **RDS**, **WSS** y estado de conexión del **ESP8266** físico.

---

## 🗂️ Estructura del Proyecto

```text
control_excavadora_web/
├── IMG/
│   └── Fondo.jpg                    # Imagen de fondo principal
├── assets/
│   ├── cv-iot/assets/               # Módulo independiente de Visión por Computadora (Práctica 5.1)
│   │   ├── css/style.css
│   │   └── js/
│   │       ├── config.js            # Contratos API/WSS y parámetros de cámara/MediaPipe
│   │       ├── camera.js            # Gestión de cámara web
│   │       ├── hand-tracker.js      # Integración MediaPipe Hand Landmarker
│   │       ├── gesture-engine.js    # Motor puro de interpretación de gestos
│   │       ├── command-controller.js# Máquina de estados segura y STOP prioritario
│   │       ├── api-client.js        # Cliente REST con timeout y JWT
│   │       ├── ws-client.js         # Cliente WSS con reconexión
│   │       ├── ui.js                # Renderizado seguro y consola
│   │       └── app.js               # Orquestador + herencia de sesión desde CONTROL
│   ├── sensor-iot/                  # Módulo independiente de Electrónica Sensorial (Práctica 5.2)
│   │   ├── css/style.css
│   │   └── js/
│   │       ├── config.js            # Contratos API/WSS, catálogo, origen Sensor_Movil y umbrales
│   │       ├── sensor-manager.js    # Permisos HTTPS, filtro EMA, gravedad y eje Z mundo
│   │       ├── orientation-engine.js# Motor puro de orientación con diferencia circular de alpha
│   │       ├── shake-engine.js      # Motor puro de sacudida vertical con frenado y bloqueo
│   │       ├── command-controller.js# Habilitación mantenida, neutral obligatorio y failsafe
│   │       ├── api-client.js        # Cliente REST con timeout y JWT
│   │       ├── ws-client.js         # Cliente WSS con reconexión exponencial
│   │       ├── ui.js                # Modelo 3D del teléfono, remapeo de acciones y consola
│   │       └── app.js               # Orquestador + herencia de sesión desde CONTROL
│   ├── config.js                    # Configuración centralizada del control principal (HTTPS/WSS)
│   ├── api.js                       # Cliente HTTP REST con inyección automática de JWT
│   ├── main.js                      # Controlador principal: Auth, roles, WSS, teleoperación y puente de sesión
│   ├── demoEditor.js                # CRUD completo de Demos y pasos de secuencia
│   ├── admin.js                     # Lógica del Panel de Administración (Inventario, Modelos y Bitácora)
│   ├── style.css                    # Estilos base del control y componentes Liquid Glass
│   └── admin-theme.css              # Tema oscuro, layout proporcional del control, toggles y scroll adaptativo
├── index.html                       # Aplicación principal (Login, Control/Demos/Historial y Admin)
├── gestos.html                      # Vista integrada de Control por Gestos (Cámara + MediaPipe)
├── giroscopio.html                  # Vista integrada de Control Sensorial (Giroscopio + Acelerómetro)
├── .nojekyll                        # Desactiva procesamiento Jekyll en GitHub Pages
├── favicon.ico
└── README.md
```

---

## ⚙️ Configuración y Despliegue

1. **Apuntar al backend activo** editando el host HTTPS/WSS en:
   - `assets/config.js` (control principal)
   - `assets/cv-iot/assets/js/config.js` (módulo de gestos)
   - `assets/sensor-iot/js/config.js` (módulo de giroscopio)

   ```javascript
   const NGROK_HOST = "mutual-spearhead-factoid.ngrok-free.dev";

   export const CONFIG = {
       API_BASE: `https://${NGROK_HOST}/api`,
       WS_BASE: `wss://${NGROK_HOST}`,
   };
   ```

2. **Pruebas locales:** Abrir `index.html` con **Live Server** en VS Code. *(Nota: el acceso a cámara y sensores inerciales en dispositivos móviles requiere HTTPS, por lo que las pruebas físicas se validan sobre GitHub Pages).*
3. **Publicación en GitHub Pages:**
   ```powershell
   git add .
   git commit -m "Actualización de interfaz de control IoT con Gestos y Giroscopio"
   git push origin main
   ```

---

## ✅ Flujo de Comprobación y Testing

1. **Carga inicial (Login):**
   - Los indicadores **API** y **RDS** deben encender en verde mediante `GET /api/health` y el catálogo público de modelos debe cargarse desde RDS.
2. **Panel de Administración (`ADMIN`):**
   - Al iniciar sesión como administrador, se muestran las pestañas **Inventario**, **Modelos Comerciales** y **Bitácora de Auditoría** con fechas en hora local de México. *(El LED `WSS` permanece en amarillo/espera porque el administrador opera solo por API REST).*
3. **Teleoperación (`USUARIO`):**
   - Al iniciar sesión como propietario, el LED **WSS** cambia a verde al abrir `/ws/vehiculos/{id}?token=<JWT>`.
   - Al conectar el ESP8266 físico al endpoint `/ws/device/{id}?key=...`, el indicador superior cambia a **`ESP8266: Conectado`**.
   - Cada comando manual se registra en **Historial en Vivo** con la hora local y en **Mis Demos** se pueden gestionar rutinas personalizadas.
4. **Modo Invitado (`INVITADO`):**
   - Reserva la unidad en `EXHIBICION` por 5 minutos, muestra el cronómetro regresivo y permite operar manualmente o ejecutar la **`Demo de Fábrica`**.
   - Al presionar **DETENER TODO (13)** o **CANCELAR**, la rutina se interrumpe de inmediato enviando `status: 13`.
5. **Control por Gestos (`gestos.html`):**
   - Al dar clic en **✋ Control por Gestos** con sesión iniciada, hereda usuario, unidad y abre el canal WSS automáticamente.
   - Tras iniciar la cámara y calibrar, permite validar comandos primero en simulación local y después en envío real (REST + WSS).
6. **Control por Giroscopio (`giroscopio.html`):**
   - Al dar clic en **📱 Giroscopio** desde el teléfono en HTTPS, hereda la sesión y la unidad activa con WSS en verde.
   - Tras activar sensores, calibrar postura neutral y habilitar envío real, el botón **Mantener presionado para operar** permite comandar orugas, cabina y pala enviando `STOP (13)` automáticamente al soltar o ante cualquier fallo.

---

Desarrollado por **Erick Brachiel Silva Barriga** — Ingeniería en Sistemas Computacionales, Instituto Tecnológico de Pachuca (2026).
