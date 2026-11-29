# LyricSync

[![CI](https://github.com/danielxceron/lyricsync/actions/workflows/ci.yml/badge.svg)](https://github.com/danielxceron/lyricsync/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0d99ff.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/danielxceron/lyricsync?color=0d99ff)](https://github.com/danielxceron/lyricsync/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-1e1e1e.svg)](#descarga-e-instalación)

**LyricSync** es un editor de escritorio para sincronizar letras con audio. Trabaja
con una línea de tiempo multipista —audio, líneas, palabras y letras— y genera
karaoke a nivel de línea, palabra y letra, además de subtítulos en los formatos
habituales.

> **English summary** — LyricSync is a desktop lyrics-sync editor built with
> Electron, React and TypeScript. It provides a multi-track timeline (audio, lines,
> words, letters), line/word/letter karaoke authoring, a 16:9 preview and presenter
> window, and import/export for LRC, SRT, WebVTT, ASS and a JSON project format.

![Editor de LyricSync](docs/screenshots/editor.png)

## Características

- **Timeline multipista** con pistas de audio, líneas, palabras y letras; zoom,
  snap, ripple, loop A/B y desplazamiento del playhead.
- **Sincronización en tres niveles**: marca líneas completas, después palabras y
  finalmente letras individuales.
- **Etiquetas de color**: paleta de 18 colores compartida por texto exacto.
  Las líneas repetidas se colorean automáticamente (configurable en Ajustes) y
  los colores manuales tienen prioridad; `Supr` borra solo la letra, palabra o
  línea seleccionada.
- **Vista previa 16:9** integrada y **ventana de presentación** para un segundo
  monitor, con pantalla completa.
- **Inspector contextual** para editar texto, tiempos y duración de la selección.
- **Panel de letra** siempre ordenado por su posición temporal, con búsqueda y
  edición en línea.
- **Seguir cursor y selección**: el timeline acompaña al playhead y a la línea
  seleccionada, también en pausa.
- **Copiar y pegar líneas** en el playhead conservando palabras, letras y tiempos.
- **Calibración de latencia** con clics a 96 BPM para compensar el tiempo de
  reacción.
- **Autoguardado** y recuperación de la sesión si la app se cierra sin guardar.
- **Protección de cambios**: aviso Guardar / Descartar / Cancelar al cerrar,
  abrir o crear proyectos, importar letras o soltar archivos.
- **Re-vinculación de audio**: si el archivo se movió, LyricSync lo busca junto
  al proyecto y permite elegir una nueva ruta sin perder la sincronización.
- **Integración de escritorio**: asociación de `.lsproj`, apertura desde el
  explorador y memoria de tamaño, posición y maximizado de la ventana.
- **Pantalla de inicio** con recientes, proyecto de ejemplo y accesos rápidos.
- **Importación y exportación** de los formatos más usados (ver más abajo).
- **Tema oscuro** con acento azul, atajos inspirados en editores de vídeo.
- **Atajos y accesibilidad**: buscador en el diálogo de atajos y controles de
  icono con `aria-label` y estados `aria-pressed`.

### Capturas

| Línea de tiempo | Presentación |
| --- | --- |
| ![Detalle de la línea de tiempo](docs/screenshots/timeline.png) | ![Modo presentación](docs/screenshots/presenter.png) |

## Descarga e instalación

Descarga la última versión desde
[**Releases**](https://github.com/danielxceron/lyricsync/releases):

- `LyricSync-11.2.0-x64.exe` — instalador NSIS por usuario; permite elegir la
  carpeta de instalación y asocia los archivos `.lsproj`.
- `LyricSync-11.2.0-portable.exe` — ejecutable portable, sin instalación. No
  registra la asociación de `.lsproj`.

Requisitos: **Windows 10/11 x64**.

> Los ejecutables **no están firmados digitalmente**, así que Windows SmartScreen
> puede mostrar un aviso la primera vez. Usa «Más información → Ejecutar de todas
> formas» si confías en el binario. Puedes compilarlo tú mismo con las
> instrucciones de desarrollo.

LyricSync no incluye audio ni letras: abre tus propios archivos. Eres responsable
de los derechos de las canciones que uses.

## Requisitos de desarrollo

- **Node.js 20 o superior** (probado con Node 26).
- **Windows 10/11 x64** para generar los instaladores. El código de Electron es
  multiplataforma, pero el empaquetado configurado es para Windows.

```bash
npm install
npm run dev
```

## Scripts

| Script                | Descripción                                             |
| --------------------- | ------------------------------------------------------- |
| `npm run dev`         | Arranca la app en modo desarrollo con HMR               |
| `npm run build`       | Compila `main`, `preload` y `renderer` en `out/`        |
| `npm run preview`     | Previsualiza la build de producción                     |
| `npm run typecheck`   | Verifica tipos (`tsc --noEmit`)                         |
| `npm test`            | Ejecuta la suite de Vitest                              |
| `npm run package`     | Genera instalador NSIS + portable en `release/`         |
| `npm run package:dir` | Genera la app desempaquetada en `release/win-unpacked/` |

## Arquitectura

```text
src/
├─ main/            # Proceso principal de Electron
│  ├─ index.ts         # Ventana principal, ciclo de vida, consola en dev
│  ├─ ipc.ts           # Handlers de IPC (diálogos, autosave, recientes…)
│  ├─ demo.ts          # Proyecto de ejemplo generado en userData
│  ├─ window-state.ts  # Memoria de tamaño, posición y maximizado
│  ├─ media-protocol.ts# Protocolo lsmedia:// con Range requests
│  └─ presenter.ts     # Ventana de presentación (segunda BrowserWindow)
├─ preload/
│  └─ index.ts         # contextBridge (CJS, sandbox)
├─ shared/          # Contratos compartidos (types.ts, ipc.ts, api.ts)
├─ core/            # Lógica pura, sin Electron ni React (testeable)
│  ├─ parsers.ts       # LRC, SRT, VTT, ASS, JSON → Line[]
│  ├─ exporters.ts     # Line[] → SRT/VTT/LRC/ASS/JSON
│  ├─ karaoke.ts       # Progreso karaoke y línea activa
│  ├─ timeline-math.ts # Zoom, snap, mover/redimensionar, split
│  ├─ timestamps.ts    # Formateo de timecodes
│  └─ audio-engine.ts  # Reloj de reproducción + peaks + calibración
└─ renderer/        # UI React
   ├─ store/           # Zustand: project (historial), transport, ui
   ├─ lib/             # api, media, audio-actions, project-actions, commands
   ├─ hooks/           # useAudio, useAutosave, useShortcuts, usePresenterSync
   └─ components/      # AppBar, Toolbar, Timeline, LyricsPanel, Inspector…
```

### Decisiones clave

- **Aislamiento**: `contextIsolation: true`, `sandbox: true`,
  `nodeIntegration: false`. El renderer solo habla con el proceso principal a
  través del preload.
- **Audio**: se sirve por el protocolo propio `lsmedia://file/?p=<ruta>` con
  soporte de `Range` para que `HTMLAudioElement` pueda hacer *seek*. El reloj se
  toma de `audioElement.currentTime`, no de un temporizador propio.
- **Estado**: Zustand + Immer. El historial de *undo/redo* se apila por gestos
  (`beginGesture` / `endGesture`), de modo que un arrastre completo es un solo
  paso.
- **Orden de las líneas**: tras cualquier mutación, `project.lines` se ordena por
  tiempo de inicio; las líneas sin sincronizar quedan al final conservando su
  orden relativo. Los exportadores recorren ese mismo array.
- **Autosave**: `app.getPath('userData')/autosave/session.lsproj` cada pocos
  segundos. Al arrancar, si existe una sesión sin guardar se ofrece recuperarla o
  descartarla.

## Formatos de importación y exportación

**Importar**: LRC (simple y mejorado con `<mm:ss.xx>`), SRT, WebVTT, ASS/SSA,
`lyricsync-json` v1 y texto plano (una línea por renglón).

**Exportar**: SRT, SRT por palabra, SRT karaoke `{\kf}`, WebVTT, LRC (con tags de
palabra), ASS karaoke y `lyricsync-json` v1. Las salidas respetan el *offset
global*, la duración automática y los cortes con duración cero (se sustituyen por
la duración por defecto para no generar subtítulos vacíos).

La compatibilidad con el plugin web se documenta en
[`PLUGIN-SPEC.md`](PLUGIN-SPEC.md).

## Formato de proyecto (`.lsproj`)

JSON con el contrato `lyricsync-project` v1:

```json
{
  "format": "lyricsync-project",
  "version": 1,
  "audio": { "path": "C:/musica/tema.mp3", "name": "tema.mp3", "durationMs": 213000 },
  "lines": [
    {
      "id": "l_...",
      "text": "Hola mundo",
      "startMs": 12500,
      "endMs": 15200,
      "words": [
        { "id": "w_...", "word": "Hola", "startMs": 12500, "endMs": 13200,
          "letters": [{ "ch": "H", "ms": 12500, "endMs": 12580 }] }
      ]
    }
  ],
  "opts": { "defaultDuration": 2000, "globalOffset": 0, "reactionOffset": 0, "...": "..." },
  "view": { "pxPerSecond": 90, "scrollMs": 0, "collapsedTracks": [] },
  "meta": { "title": "…", "artist": "…", "createdAt": "…", "updatedAt": "…" }
}
```

## Atajos

### Transporte

| Tecla            | Acción                              |
| ---------------- | ----------------------------------- |
| `Espacio`        | Reproducir / pausar                 |
| `J` / `K` / `L`  | −5 s / pausa / reproducir           |
| `←` / `→`        | ±1 s (`Shift` ±10 s, `Alt` ±100 ms) |
| `Home` / `End`   | Ir al inicio / final                |
| `[` / `]`        | Marcar loop A / B                   |
| `Ctrl+L`         | Activar / desactivar loop           |
| `M`              | Silenciar / restaurar el audio      |

### Sincronización

| Tecla            | Acción                                        |
| ---------------- | --------------------------------------------- |
| `Enter`          | Marcar línea seleccionada en el playhead      |
| `I` / `O`        | Fijar inicio / fin de la línea en el playhead |
| `,` / `.`        | Nudge de la selección −10 / +10 ms            |
| `Supr`           | Borrar sincronización de la selección         |
| `Shift+Supr`     | Eliminar las líneas seleccionadas             |
| `Ctrl+K`         | Dividir la línea bajo el playhead             |
| `Ctrl+D`         | Duplicar la selección                         |
| `Ctrl+C`         | Copiar las líneas seleccionadas               |
| `Ctrl+V`         | Pegar en el playhead                          |

### Edición y vista

| Tecla                | Acción                               |
| -------------------- | ------------------------------------ |
| `Ctrl+Z` / `Ctrl+Y`  | Deshacer / rehacer                   |
| `Ctrl+A`             | Seleccionar todas las líneas         |
| `S`                  | Alternar snap                        |
| `R`                  | Alternar ripple                      |
| `F`                  | Ajustar timeline a la ventana        |
| `+` / `-`            | Zoom in / out                        |
| `Ctrl+rueda`         | Zoom sobre el cursor                 |
| `↑` / `↓`            | Seleccionar línea anterior/siguiente |
| `Esc`                | Limpiar selección                    |
| `?`                  | Ver todos los atajos                 |

### Archivo y ventanas

| Tecla                | Acción                                   |
| -------------------- | ---------------------------------------- |
| `Ctrl+N`             | Proyecto nuevo                           |
| `Ctrl+O`             | Abrir proyecto (`.lsproj`)               |
| `Ctrl+Shift+O`       | Abrir audio                              |
| `Ctrl+S`             | Guardar                                  |
| `Ctrl+Shift+S`       | Guardar como                             |
| `Ctrl+E`             | Abrir el modal de exportación            |
| `Ctrl+,`             | Abrir Ajustes                            |
| `F5`                 | Abrir / cerrar ventana de presentación   |
| `F11`                | Pantalla completa del presentador        |
| `F12`                | DevTools                                 |

## Presentación

`F5` abre una segunda `BrowserWindow` de 16:9 (1280×720 de contenido) con el
karaoke. El renderer principal empuja *frames* (~20 fps) por IPC con la línea
activa, el progreso de palabra/letra y el tema; el presentador solo dibuja. Se
puede mover a un segundo monitor y alternar pantalla completa con `F11`; `Esc`
cierra la ventana de presentación. Los atajos `F5`, `F11`, `Ctrl+,` y `F12`
funcionan aunque el foco esté en un campo de texto.

## Calibración de latencia

En *Ajustes → Reproducción y latencia → Calibrar*, LyricSync emite una secuencia
de clics a 96 BPM y mide el desfase medio al marcar. El valor resultante
(`reactionOffset`) se resta automáticamente al capturar el playhead, compensando
la latencia humana al pulsar.

## Empaquetado

```bash
npm run package
```

Genera en `release/`:

- `LyricSync-11.2.0-x64.exe` — instalador NSIS (por usuario, permite elegir
  carpeta y asocia `.lsproj`).
- `LyricSync-11.2.0-portable.exe` — ejecutable portable.

El icono de la app está en `build/icon.png` (512×512). El `asar` está activado.
Los binarios no están firmados; consulta el aviso de SmartScreen en
[Descarga e instalación](#descarga-e-instalación). Para publicar una versión,
sigue la checklist de [`RELEASING.md`](RELEASING.md).

## Limitaciones y hoja de ruta

- El empaquetado oficial es solo para **Windows x64**. El código de Electron es
  multiplataforma, pero no hay builds firmados para macOS/Linux.
- Los ejecutables **no están firmados**, por lo que SmartScreen puede avisar.
- La asociación de `.lsproj` solo la registra el **instalador**; el portable no
  modifica el registro de Windows.
- La interfaz está **solo en español**.
- No hay sincronización en la nube, cuentas ni telemetría.
- La sincronización por letra es manual; no hay detección automática de voz.

Ideas para futuras versiones: builds para macOS/Linux, firma de código,
traducción de la interfaz y un modo de edición por lotes.

## Contribuir

Las contribuciones son bienvenidas. Lee [`CONTRIBUTING.md`](CONTRIBUTING.md) para
el flujo de trabajo, los requisitos y las normas de estilo. Si encuentras un
fallo, abre un
[issue](https://github.com/danielxceron/lyricsync/issues) con los pasos para
reproducirlo.

## Seguridad

Para reportar una vulnerabilidad, sigue [`SECURITY.md`](SECURITY.md). No uses
issues públicos para problemas de seguridad.

## Licencia

Distribuido bajo la licencia [MIT](LICENSE).

Copyright © 2026 Daniel Cerón Claros.

## Créditos

Construido con [Electron](https://www.electronjs.org/),
[React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/),
[Vite](https://vite.dev/), [Zustand](https://zustand.docs.pmnd.rs/),
[Immer](https://immerjs.github.io/immer/),
[Radix UI](https://www.radix-ui.com/) y
[Lucide](https://lucide.dev/). Las pruebas usan
[Vitest](https://vitest.dev/).

## Aviso

LyricSync no está afiliado a Adobe ni a ninguna otra empresa cuyos productos se
mencionan solo como referencia de diseño. Las letras, el audio y cualquier otro
contenido que abras con la aplicación son responsabilidad de quien los usa.
