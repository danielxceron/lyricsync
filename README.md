# LyricSync Desktop

Editor profesional de sincronización de letras con línea de tiempo, empaquetado como
aplicación de escritorio con **Electron + React + TypeScript**.

La interfaz está inspirada en las herramientas de creación de Adobe (tema oscuro,
acento azul `#0d99ff`) y la línea de tiempo sigue el modelo de edición de vídeo:
pistas de audio, líneas, palabras y letras, selección múltiple, *ripple*, marcadores
y atajos tipo Premiere.

## Organización de la interfaz

- **Inspector contextual**: muestra solo la línea seleccionada (texto, tiempos,
  duración y acciones). Sin selección, resume el proyecto y ofrece accesos directos a
  los modales. Ya no tiene pestañas.
- **Vista previa 16:9**: el marco del karaoke mantiene una relación de aspecto exacta
  de 16:9 y se centra en el panel. Doble clic abre la presentación.
- **Centro en dos columnas**: la vista previa queda a la izquierda y la lista de letra
  a la derecha, cada una con su propia altura completa. El reparto se adapta al ancho
  de la ventana y la letra se reordena siempre según su posición en el timeline.
- **Volumen del audio**: control en la barra de transporte (altavoz + slider). `M`
  silencia o restaura; el nivel y el silencio se recuerdan entre sesiones como
  preferencia local, no se guardan dentro del `.lsproj`.
- **Ajustes** (`Ctrl+,` o el engranaje): modal con secciones a la izquierda
  (Sincronización, Reproducción y latencia, Apariencia, Pistas, Avanzado). Los
  cambios se aplican en vivo; `Cerrar` los conserva y `Restablecer` vuelve a los
  valores por defecto.
- **Exportar** (`Ctrl+E` o Archivo → Exportar…): modal con los siete formatos a la
  izquierda y opciones, vista previa y acciones a la derecha.
- **Propiedades del proyecto** (Archivo → Propiedades del proyecto…): datos
  generales, resumen/estadísticas y mantenimiento.
- **Importar letra** (Archivo → Importar letra…): pestañas para pegar texto o abrir
  un archivo.

## Ripple

Con **Ripple** activo (`R` o el botón de la barra), arrastrar un bloque de líneas
desplaza en bloque todo lo que empieza después de su final, conservando las
distancias relativas. Al mover una línea también viajan sus palabras y letras, de
modo que la sincronización fina nunca se desalinea.

## Edición en la línea de tiempo

- **Líneas**: arrastra el cuerpo para mover el bloque; usa los tiradores de los
  bordes para ajustar inicio y fin.
- **Palabras**: el cuerpo mueve el bloque conservando su duración (y desplaza sus
  letras); los tiradores izquierdo y derecho recortan el inicio y el fin. La
  palabra queda acotada al rango de su línea.
- **Letras**: cada marca se coloca y se arrastra de forma independiente.
- **Seguir cursor y selección**: con el toggle **Seguir** activo (cabecera del
  timeline o menú Ver), el carril se desplaza para mantener a la vista el playhead y
  la línea seleccionada. Funciona también en pausa: al hacer clic en una línea de la
  lista de letra, al saltar con las flechas, `Home`/`End` o «Ir», y al elegir la
  línea con `↑`/`↓`. Si el punto ya se ve, no mueve el scroll.
- **Copiar y pegar**: `Ctrl+C` copia las líneas seleccionadas (texto, palabras,
  letras y tiempos) a un portapapeles interno. `Ctrl+V` las pega como líneas nuevas
  ancladas al playhead, conservando las distancias relativas del bloque y recortando
  al final del audio. El menú contextual del clip ofrece «Copiar línea» y el del
  carril «Pegar aquí», en el punto donde se hizo clic. Pegar es un solo paso de
  deshacer.

---

## Requisitos

- **Node.js 20+** (probado con 26)
- **Windows 10/11 x64** para el empaquetado (`nsis` + `portable`)

```bash
npm install
```

## Scripts

| Script                 | Descripción                                              |
| ---------------------- | -------------------------------------------------------- |
| `npm run dev`          | Arranca la app en modo desarrollo con HMR                |
| `npm run build`        | Compila `main`, `preload` y `renderer` en `out/`         |
| `npm run preview`      | Previsualiza la build de producción                      |
| `npm run typecheck`    | Verifica tipos (`tsc --noEmit`)                          |
| `npm test`             | Ejecuta la suite de Vitest                               |
| `npm run package`      | Genera instalador NSIS + portable en `release/`          |
| `npm run package:dir`  | Genera la app desempaquetada en `release/win-unpacked/`  |

## Arquitectura

```
src/
├─ main/            # Proceso principal de Electron
│  ├─ index.ts         # Ventana principal, ciclo de vida, consola en dev
│  ├─ ipc.ts           # Handlers de IPC (diálogos, autosave, recientes…)
│  ├─ media-protocol.ts# Protocolo lsmedia:// con Range requests
│  └─ presenter.ts     # Ventana de presentación (segunda BrowserWindow)
├─ preload/
│  └─ index.ts         # contextBridge (CJS, sandbox)
├─ shared/          # Contratos compartidos (types.ts, ipc.ts)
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

- **Aislamiento**: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
  El renderer solo habla con el proceso principal a través del preload.
- **Audio**: se sirve por el protocolo propio `lsmedia://file/?p=<ruta>` con soporte de
  `Range` para que `HTMLAudioElement` pueda hacer *seek*. El reloj se toma de
  `audioElement.currentTime`, no de un temporizador propio.
- **Estado**: Zustand + Immer. El historial de *undo/redo* se apila por gestos
  (`beginGesture` / `endGesture`), de modo que un arrastre completo es un solo paso.
- **Autosave**: `app.getPath('userData')/autosave/session.lsproj` cada pocos segundos.
  Al arrancar, si existe una sesión sin guardar se ofrece recuperarla o descartarla.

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

## Formatos de importación y exportación

**Importar**: LRC (simple y mejorado con `<mm:ss.xx>`), SRT, WebVTT, ASS/SSA,
`lyricsync-json` v1 y texto plano (una línea por renglón).

**Exportar**: SRT, SRT por palabra, SRT karaoke `{\kf}`, WebVTT, LRC (con tags de
palabra), ASS karaoke y `lyricsync-json` v1. Las salidas respetan el *offset global*,
la duración automática y los cortes con duración cero (se sustituyen por la duración
por defecto para no generar subtítulos vacíos).

La compatibilidad con el plugin web se mantiene a través de `PLUGIN-SPEC.md`.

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

| Tecla            | Acción                                       |
| ---------------- | -------------------------------------------- |
| `Enter`          | Marcar línea seleccionada en el playhead     |
| `I` / `O`        | Fijar inicio / fin de la línea en el playhead|
| `,` / `.`        | Nudge de la selección −10 / +10 ms           |
| `Supr`           | Borrar sincronización de la selección        |
| `Shift+Supr`     | Eliminar las líneas seleccionadas            |
| `Ctrl+K`         | Dividir la línea bajo el playhead            |
| `Ctrl+D`         | Duplicar la selección                        |
| `Ctrl+C`         | Copiar las líneas seleccionadas              |
| `Ctrl+V`         | Pegar en el playhead                         |

### Edición y vista

| Tecla                | Acción                          |
| -------------------- | ------------------------------- |
| `Ctrl+Z` / `Ctrl+Y`  | Deshacer / rehacer              |
| `Ctrl+A`             | Seleccionar todas las líneas    |
| `S`                  | Alternar snap                   |
| `R`                  | Alternar ripple                 |
| `F`                  | Ajustar timeline a la ventana   |
| `+` / `-`            | Zoom in / out                   |
| `Ctrl+rueda`         | Zoom sobre el cursor            |
| `↑` / `↓`            | Seleccionar línea anterior/siguiente |
| `Esc`                | Limpiar selección               |
| `?`                  | Ver todos los atajos            |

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

`F5` abre una segunda `BrowserWindow` de 16:9 (1280×720 de contenido) con el karaoke.
El renderer principal empuja *frames* (~20 fps) por IPC con la línea activa, el
progreso de palabra/letra y el tema; el presentador solo dibuja. Se puede mover a un
segundo monitor y alternar pantalla completa con `F11`; `Esc` cierra la ventana de
presentación. Los atajos `F5`, `F11`, `Ctrl+,` y `F12` funcionan aunque el foco esté
en un campo de texto.

## Calibración de latencia

En *Ajustes → Reproducción y latencia → Calibrar*, LyricSync emite una secuencia de
clics a 96 BPM y mide el desfase medio al marcar. El valor resultante
(`reactionOffset`) se resta automáticamente al capturar el playhead, compensando la
latencia humana al pulsar.

## Empaquetado

```bash
npm run package
```

Genera en `release/`:

- `LyricSync-11.0.0-x64.exe` — instalador NSIS (por usuario, permite elegir carpeta)
- `LyricSync-11.0.0-portable.exe` — ejecutable portable

El icono de la app está en `build/icon.png` (512×512). El `asar` está activado.
