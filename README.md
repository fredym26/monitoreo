# Sistema de Monitoreo de Pruebas — Prototipo

Aplicación web construida con **Angular 21** que permite aplicar evaluaciones en línea con monitoreo activo del candidato mediante captura automática de pantalla y cámara durante la prueba.

---

## Tabla de contenidos

- [Descripción general](#descripción-general)
- [Tecnologías](#tecnologías)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Instalación y ejecución](#instalación-y-ejecución)
- [Rutas de la aplicación](#rutas-de-la-aplicación)
- [Componentes](#componentes)
  - [HomeComponent](#homecomponent)
  - [CargarPruebaComponent](#cargarprueba-component)
- [Flujo de la prueba](#flujo-de-la-prueba)
- [Captura de evidencias](#captura-de-evidencias)
- [Consideraciones de compatibilidad](#consideraciones-de-compatibilidad)
- [Limitaciones conocidas](#limitaciones-conocidas)

---

## Descripción general

El sistema muestra al candidato una prueba de opción múltiple. Antes de iniciarla, solicita permisos de **cámara** y **captura de pantalla**. Una vez concedidos, toma capturas automáticamente cada minuto y las guarda en carpetas locales seleccionadas por el usuario mediante la **File System Access API** del navegador.

---

## Tecnologías

| Tecnología | Versión |
|---|---|
| Angular | 21.2.x |
| TypeScript | 5.9.x |
| Angular SSR (`@angular/ssr`) | 21.2.11 |
| Express | 5.1.x |
| RxJS | 7.8.x |
| Node.js | ≥ 20 |
| npm | 10.9.7 |

---

## Estructura del proyecto

```
monitoreo/
├── src/
│   ├── index.html               # HTML raíz
│   ├── main.ts                  # Bootstrap del cliente
│   ├── main.server.ts           # Bootstrap SSR
│   ├── server.ts                # Servidor Express (SSR)
│   ├── styles.css               # Estilos globales
│   ├── app/
│   │   ├── app.ts               # Componente raíz
│   │   ├── app.html             # Template raíz
│   │   ├── app.css              # Estilos raíz
│   │   ├── app.config.ts        # Configuración del cliente (providers)
│   │   ├── app.config.server.ts # Configuración SSR
│   │   ├── app.routes.ts        # Definición de rutas
│   │   └── app.routes.server.ts # Rutas SSR
│   └── components/
│       ├── home/                # Página de inicio
│       │   ├── home.component.ts
│       │   ├── home.component.html
│       │   └── home.component.css
│       └── cargar-prueba/       # Módulo de evaluación con monitoreo
│           ├── cargar-prueba.component.ts
│           ├── cargar-prueba.component.html
│           └── cargar-prueba.component.css
├── public/                      # Activos estáticos
├── angular.json                 # Configuración Angular CLI
├── package.json
├── tsconfig.json
├── tsconfig.app.json
└── tsconfig.spec.json
```

---

## Instalación y ejecución

### Requisitos previos

- Node.js 20 o superior
- npm 10 o superior

### Pasos

```bash
# 1. Instalar dependencias
npm install

# 2. Iniciar servidor de desarrollo
npm start
# La aplicación queda disponible en http://localhost:4200

# 3. Build de producción
npm run build

# 4. Ejecutar en modo SSR (producción)
npm run serve:ssr:monitoreo
```

---

## Rutas de la aplicación

| Ruta | Componente | Descripción |
|---|---|---|
| `/` | `HomeComponent` | Pantalla de inicio con acceso a la prueba |
| `/iniciar-prueba` | `CargarPruebaComponent` | Evaluación con monitoreo activo |
| `**` | — | Redirige a `/` |

---

## Componentes

### HomeComponent

Pantalla de bienvenida que presenta el sistema y un botón de navegación hacia `/iniciar-prueba`.

**Archivo:** `src/components/home/home.component.ts`

---

### CargarPrueba Component

Componente principal de la evaluación. Orquesta el flujo completo de permisos, monitoreo y presentación de la prueba.

**Archivo:** `src/components/cargar-prueba/cargar-prueba.component.ts`

#### Propiedades públicas

| Propiedad | Tipo | Descripción |
|---|---|---|
| `mostrarModal` | `boolean` | Controla la visibilidad del modal de permisos |
| `cargandoPermisos` | `boolean` | Estado de espera mientras se solicitan permisos |
| `errorPermisos` | `string` | Mensaje de error mostrado en el modal |
| `pregunta` | `string` | Enunciado de la pregunta de la prueba |
| `opciones` | `Opcion[]` | Lista de opciones de respuesta con estado de selección |
| `enviado` | `boolean` | Indica si la respuesta fue enviada |
| `seleccionadas` | `string[]` | Opciones marcadas por el usuario al enviar |

#### Propiedades privadas

| Propiedad | Tipo | Descripción |
|---|---|---|
| `dirHandle` | `FileSystemDirectoryHandle` | Referencia a la carpeta de capturas de pantalla |
| `displayStream` | `MediaStream` | Stream de captura de pantalla activo |
| `capturaInterval` | `ReturnType<setInterval>` | Intervalo de captura de pantalla (cada 60 s) |
| `camDirHandle` | `FileSystemDirectoryHandle` | Referencia a la carpeta de fotos de cámara |
| `cameraStream` | `MediaStream` | Stream de cámara activo |
| `camaraInterval` | `ReturnType<setInterval>` | Intervalo de foto de cámara (cada 60 s) |

#### Métodos

| Método | Descripción |
|---|---|
| `aceptarPermisos()` | Solicita permisos de cámara y pantalla, valida superficie compartida, abre los selectores de carpeta y arranca los intervalos de captura |
| `rechazarPermisos()` | Muestra mensaje de error indicando que los permisos son obligatorios |
| `capturarPantalla()` | Captura un frame del stream de pantalla con `ImageCapture.grabFrame()`, lo convierte a PNG y lo guarda en la carpeta de capturas |
| `capturarCamara()` | Toma una foto desde la cámara con `ImageCapture.takePhoto()` y la guarda en la carpeta de usuario |
| `enviar()` | Recoge las opciones seleccionadas y marca la prueba como enviada |
| `reiniciar()` | Resetea todas las selecciones y el estado de envío |
| `ngOnDestroy()` | Limpia los intervalos y detiene todos los MediaStreams activos |

---

## Flujo de la prueba

```
Usuario accede a /iniciar-prueba
        │
        ▼
  Modal de permisos
        │
        ├── [Cancelar] ──► Mensaje de error, modal permanece
        │
        └── [Aceptar y continuar]
                │
                ▼
        Solicitud simultánea:
        ├── getUserMedia({ video: true })   ← cámara
        └── getDisplayMedia({ displaySurface: 'monitor' }) ← pantalla
                │
                ├── [Permiso denegado] ──► Mensaje de error
                │
                ├── [Superficie ≠ monitor] ──► Streams detenidos + mensaje de error
                │
                └── [OK] ──► showDirectoryPicker x2
                              (carpeta pantalla / carpeta cámara)
                                    │
                                    ▼
                          Intervalos activos (60 s):
                          ├── capturarPantalla() → Capturas/
                          └── capturarCamara()   → Usuario/
                                    │
                                    ▼
                          Formulario de evaluación visible
                                    │
                          ┌─────────┴─────────┐
                          │                   │
                     [Enviar]           [Reiniciar]
                          │
                          ▼
                  Resultado mostrado
```

---

## Captura de evidencias

### Carpeta de capturas de pantalla

Ruta sugerida: `C:\Users\Temporal\Documents\Prototipo\Capturas`

- Captura un frame del monitor completo cada **60 segundos**
- Usa `ImageCapture.grabFrame()` sobre el `MediaStream` activo
- El frame se renderiza en un `<canvas>` y se exporta como PNG

### Carpeta de fotos de cámara

Ruta sugerida: `C:\Users\Temporal\Documents\Prototipo\Usuario`

- Toma una foto de la cámara frontal cada **60 segundos**
- Usa `ImageCapture.takePhoto()` directamente (devuelve un `Blob`, no requiere canvas)

### Formato de nombre de archivo

```
idUsuario_idPrueba_DD-MM-YYYY_HH-MM-SS.png
```

Ejemplo: `idUsuario_idPrueba_19-05-2026_14-30-00.png`

> La zona horaria utilizada es **America/Bogota (UTC-5)** mediante `Intl.DateTimeFormat`, independientemente de la configuración del sistema operativo.

### Guardado local (File System Access API)

El navegador no puede escribir en rutas arbitrarias del sistema de archivos por seguridad. El flujo es:

1. `showDirectoryPicker({ mode: 'readwrite' })` — el usuario navega y selecciona la carpeta una vez
2. La app retiene el `FileSystemDirectoryHandle` en memoria durante toda la sesión
3. Cada captura crea el archivo con `getFileHandle(..., { create: true })` + `createWritable()`

---

## Consideraciones de compatibilidad

| API | Chrome | Edge | Firefox | Safari |
|---|---|---|---|---|
| `getDisplayMedia` | ✅ | ✅ | ✅ | ✅ |
| `displaySurface: 'monitor'` (hint) | ✅ | ✅ | ⚠️ ignorado | ⚠️ ignorado |
| `selfBrowserSurface: 'exclude'` | ✅ 107+ | ✅ | ❌ | ❌ |
| `ImageCapture` | ✅ | ✅ | ⚠️ parcial | ❌ |
| **File System Access API** | ✅ | ✅ | ❌ | ❌ |

> **Navegador recomendado:** Google Chrome 107 o superior / Microsoft Edge 107 o superior.

---

## Limitaciones conocidas

- **No es posible ocultar completamente** las opciones de "Ventana" y "Pestaña" del selector nativo de `getDisplayMedia`. El navegador controla esa UI. Se aplica validación post-captura: si el usuario selecciona algo diferente a pantalla completa, los streams se detienen y se muestra un error.
- **File System Access API no está disponible en Firefox ni Safari.** La aplicación no funcionará correctamente en esos navegadores.
- **`getDisplayMedia` requiere gesto del usuario.** No puede invocarse programáticamente sin interacción previa.
- Las carpetas de destino (`Capturas/` y `Usuario/`) **deben existir** antes de seleccionarlas con el picker.
- En entornos SSR, las APIs de MediaDevices y File System Access no están disponibles; el componente de prueba debe ejecutarse exclusivamente en el cliente.
