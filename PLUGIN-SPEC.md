# PLUGIN-SPEC — Plugin de solo lectura para karaoke LyricSync

**Estado:** Aprobado
**Fecha:** 2026-09-18
**Proyecto de origen:** LyricSync (`lyricsync_v9.6`)
**Formato objetivo:** `lyricsync-json` **version 1** (+ formato plano heredado)

---

## 1. Propósito y alcance

### 1.1 Objetivo
Construir un **plugin de solo lectura** para una app Electron que detecte el
archivo de sincronización **JSON más completo** exportado por LyricSync ubicado
**junto al archivo de audio**, lo lea, lo valide, lo modele y renderice un
karaoke sincronizado **línea → palabra → letra**, incluyendo el barrido lento
sobre letras sostenidas (`hermooosoooooo`).

### 1.2 El plugin SÍ hace
- Detecta y lee el JSON que acompaña al audio (mismo basename).
- Valida el JSON contra el contrato (sección 3).
- Normaliza los datos a un modelo tipado (sección 6).
- Calcula el estado de reproducción en tiempo real (línea activa, palabras
  `now`/`done`, progreso por palabra y por letra) usando el algoritmo de
  LyricSync (sección 7).
- Renderiza la vista de karaoke actual + siguiente + barra global de progreso.
- Reporta errores **estructurados** sin crashear la app.

### 1.3 El plugin NO hace (límites de solo lectura)
- **Nunca escribe** en disco, ni modifica el JSON, ni los metadatos del audio.
- No controla la reproducción (play/pause/seek/reloj): la app controla el audio
  y le pasa el tiempo por frame.
- No observa el archivo para recargarlo en caliente (`fs.watch` queda fuera de
  alcance; ver 9.4).
- No exporta ni vuelve a serializar los datos de sync.
- No realiza llamadas de red.

### 1.4 Audiencia
- Desarrollador/a de la app Electron que integrará el plugin.
- Cualquiera que necesite reproducir la lógica de sincronización por letra de
  LyricSync fuera del propio LyricSync.

---

## 2. Arquitectura en Electron

### 2.1 Capas
```
┌────────────────────────────────────────────┐
│ Renderer (sandbox: ON, contextIsolation: ON)│
│  └ plugin/ (carpeta del plugin)             │
│      ├ plugin.json   (manifiesto)           │
│      ├ index.mjs     (entrada ES module)    │
│      └ docs/…                              │
└─────────────────┬──────────────────────────┘
                  │ ipcRenderer.invoke('plugin:read-json', path)
                  ▼
┌─────────────────┴──────────────────────────┐
│ Preload (contextBridge)                    │
│  expose: readJsonFile(candidatePaths[])    │
└─────────────────┬──────────────────────────┘
                  │ ipcMain.handle(...) → fs.readFile (solo lectura)
                  ▼
┌─────────────────┴──────────────────────────┐
│ Main process (Node)                        │
│  - abre el audio, deriva ruta JSON         │
│  - expone handshake de tipos MIME          │
└────────────────────────────────────────────┘
```

- **Sandbox habilitado** en el renderer. El plugin **no** tiene acceso a `fs`,
  `process`, ni `require` de Node.
- Toda lectura de disco pasa por un único canal IPC de **solo lectura**
  (`plugin:read-json`) manejado en el main. El main valida que la ruta pedida
  exista, sea un `.json`, y esté dentro de un directorio permitido (el de la
  pista de audio o su carpeta de plugins).
- El preload expone exactamente la API mínima del puente (2.4).

### 2.2 Manifiesto del plugin (`plugin.json`)
```jsonc
{
  "id": "com.example.lyricsync-karaoke",
  "name": "LyricSync Karaoke",
  "version": "1.0.0",
  "type": "readonly",                       // fijo: "readonly"
  "entry": "./index.mjs",                   // entrada ES module
  "formats": ["lyricsync-json"],            // contratos que soporta
  "config": {
    "jsonExtension": ".json"                // sufijo a buscar junto al audio
  }
}
```
- `type: "readonly"` lo marca como plugin que **solo lee**. La app **puede
  negarse a cargar** un plugin de este tipo si no cumple el contrato de
  inmutabilidad (sección 8).
- La app descubre el plugin en su ruta de plugins, lee el manifiesto, y solo
  entonces carga `entry` mediante `import()` dinámico.

### 2.3 Ciclo de vida
| Fase | Quién | Acción |
|---|---|---|
| `discover` | App | Escanea carpeta de plugins, lee `plugin.json` |
| `load` | App | `await import(entry)` del módulo del plugin |
| `onAudioLoaded(metadata)` | App→Plugin | Informa ruta absoluta del audio y duración; el plugin deriva la ruta JSON y la lee (IPC) |
| `mount(env)` | App→Plugin | Adjunta el plugin al contenedor DOM y arranca el bucle |
| `frame(ms)` | App→Plugin | Cada rAF: tiempo actual en ms (ver 9.1) |
| `onAudioEnded()` | App→Plugin | Fin de pista; el plugin limpia estado |
| `unmount()` | App→Plugin | Libera DOM, listeners y estado |

### 2.4 API pública de la entrada (`index.mjs`)
```js
export function getCapabilities() {
  return { type: 'readonly', formats: ['lyricsync-json'], version: 1 }
}

export async function mount(env) {
  // env:
  //   container        HTMLElement   raíz donde el plugin pinta el karaoke
  //   bridge           { readJsonFile(candidates: string[]): Promise<ReadResult> }
  //   getAudioDurationMs(): number|null
  // Retorna el "remoto" del plugin usado por la app:
  return {
    async onAudioLoaded(meta) {},      // meta: { path, basename, dir, durationMs }
    frame(ms) {},                       // tick de sincronización (solo lectura)
    async onAudioEnded() {},
    dispose() {}                        // == unmount
  }
}
```
- `mount` **no** recibe la reproducción ni el *media element*: solo el reloj
  externo. El plugin jamás invoca `.play()`/`.pause()`/`currentTime =`.
- Todos los métodos son **void / lecturas**; no se espera salida mutante.

---

## 3. Contrato del archivo JSON (`lyricsync-json` v1)

### 3.1 Ubicación y convención de nombres
- El JSON vive en el **mismo directorio** y con el **mismo basename** que el
  archivo de audio, cambiando solo la extensión final por `.json`:
  - `cancion.mp3`  → `cancion.json`
  - `Una.Canción.Mix.flac` → `Una.Canción.Mix.json`
  - `cualquiera.m4a` → `cualquiera.json`
- **Regla de basename:** se elimina **solo la última extensión** del nombre del
  audio (puntos intermedios se conservan).
- Codificación: **UTF-8** (sin BOM). Texto plano JSON.
- Si el archivo no existe → estado `inactive` (ver 9.2). Sin gesto de error.

### 3.2 El plugin acepta dos formas

**Forma A — Envuelta (nueva, preferida; la que LyricSync exportará en adelante)**
```json
{
  "format": "lyricsync-json",
  "version": 1,
  "exportedAt": "2026-09-18T10:00:00.000Z",
  "source": "LyricSync",
  "offset": 0,
  "defaultDuration": 2000,
  "includeWords": true,
  "lines": [ /* ver 3.3 */ ]
}
```

**Forma B — Array plano (heredada; la que LyricSync exporta hoy)**
```json
[ /* ver 3.3 */ ]
```
- Si el documento raíz es un **array** → se interpreta como `{ lines: <array>, version: 0 }`.
- Si es un **objeto**: debe tener `lines` y, si existe `format`, debe ser
  `"lyricsync-json"`. `version` puede faltar (→ se asume 1 si `format` existe).
- **Versiones futuras:** si `version` es un entero `> 1` (el máximo soportado),
  el plugin **rechaza** la carga con error `UNSUPPORTED_VERSION` (ver 9.5).
- Campos desconocidos adicionales se ignoran (tolerancia forward-compat dentro
  de la versión 1).

### 3.3 Esquema de una línea (idéntico en ambas formas)
```jsonc
{
  "index": 1,                       // (int ≥1) número de línea 1-based
  "text": "Hermoso canto",          // texto completo incl. puntuación
  "start": 1200,                    // (ms int|null) inicio absoluto de la línea
  "end": 4500,                      // (ms int|null) fin; ver 3.4 resolución
  "words": [                        // solo si includeWords
    {
      "word": "Hermoso",
      "start": 1200,                // (ms int|null) inicio abs. de la palabra
      "end": 3000,                  // (ms int|null) fin abs. (puede ser null)
      "letters": [                  // SOLO si alguna letra tiene ms/endMs
        { "ch": "H", "ms": 1200,   "endMs": null },   // posición 0 del carácter
        { "ch": "e", "ms": 1380,   "endMs": null },
        { "ch": "r", "ms": 1520,   "endMs": null },
        { "ch": "m", "ms": 1670,   "endMs": null },
        { "ch": "o", "ms": 1800,   "endMs": null },
        { "ch": "s", "ms": 1950,   "endMs": null },
        { "ch": "o", "ms": 2100,   "endMs": 4100 }    // sostén manual (ver 3.6)
      ]
    }
  ]
}
```

### 3.4 Semántica de tiempos
- **Todos los tiempos son absolutos**, en **milisegundos**, e **incluyen el
  offset global** aplicado en la exportación. El plugin **no aplica ningún
  offset adicional**.
- `end` de línea se **resuelve en la exportación** como:
  `line.endMs ?? (line.startMs ?? 0) + defaultDuration` (+ offset). Por tanto el
  plugin **siempre recibe `end` numérico** (puede conservar null si el archivo
  fue escrito a mano).
- `start` de línea es `null` cuando la línea no está sincronizada.
- `words[].start` / `words[].end` pueden ser `null` (palabra no sincronizada
  / fin no capturado). El fin *efectivo* de la palabra se deriva a nivel de
  lectura (sección 7.2), **no** se escribe en el archivo.

### 3.5 Reglas de `letters`
- El array **contiene TODAS las posiciones de la palabra**, una por carácter
  (`letters.length === words[].word.length`). **El índice del array es la
  posición del carácter dentro de la palabra.**
- `ms`: tiempo de inicio de la letra o `null` si no se sincronizó.
- `endMs`: final del sostén (rama de la vocal larga) o `null`. Ver 3.6.
- Los `ms` presentes deben estar **no decrecientes** en el orden del array
  (las letras se marcan en orden de voz). Un `ms` descendente entre letras
  siguientes es **warning** (se mantiene, validación 3.7).
- Si ninguna letra tiene `ms`/`endMs`, el array se **omite** en el archivo.
  En su ausencia el plugin degrada a render línea/palabra (sección 7.3).

### 3.6 `endMs` — sostén manual de letra larga
- `endMs` codifica el momento exacto en que el cantante corta una letra
  sostenida (capturado en LyricSync manteniendo presionada la última letra).
- Contracto: `endMs === null` **o** (`endMs > ms` cuando `ms != null`).
- El algoritmo de barrido (7.4) usa `endMs` de la última letra como ancla
  precisa de fin; sin `endMs` usa el fin efectivo de palabra (`wE`).

### 3.7 Validación (reglas del plugin)
| # | Regla | Severidad |
|---|---|---|
| V1 | Raíz: array **o** objeto con `lines[]` | `INVALID_ROOT` (error) |
| V2 | `format` presente ⇒ debe ser `"lyricsync-json"` | `UNKNOWN_FORMAT` (error) |
| V3 | `version` entero; `> 1` ⇒ rechazo | `UNSUPPORTED_VERSION` (error) |
| V4 | `text` string (puede ser vacío si hay `words`) | `INVALID_TEXT` (error) |
| V5 | `start`/`end`/`word.start`/`word.end`/`letters[].ms`/`letters[].endMs`: int ≥ 0 o `null` | `INVALID_TIME` (error o coerce a null) |
| V6 | `endMs` sin `ms`, o `endMs <= ms` | `INVALID_HOLD` (se limpia `endMs`) |
| V7 | `letters.length !== word.length` | `LETTER_MISMATCH` (warning + se trunca/ignora letters) |
| V8 | `ms` no descendente (letra siguiente < letra anterior) | `UNORDERED_LETTERS` (warning) |
| V9 | Líneas sin `text` ni `words`, o sin ningún campo de tiempo | `EMPTY_LINE` (warning, se salta en render) |

- **Error** ⇒ la carga falla con `LoadResult { ok:false, error }` (9.5).
- **Warning** ⇒ la carga sigue; los warnings se acumulan y se exponen en
  `getCapabilities`/estado (para registro o UI no bloqueante).

---

## 4. Cambio en LyricSync para cumplir el contrato

> Este cambio se implementa **después** de aprobar este spec y es del
> **proyecto LyricSync** (no del plugin). Su objetivo es que el export "más
> completo" lleve la metadata que el plugin valida.

### 4.1 `src/exporters.js` — `genJSON`
Emitir la forma envuelta:
```js
const data = {
  format: 'lyricsync-json',
  version: 1,
  exportedAt: new Date().toISOString(),
  source: 'LyricSync',
  offset: o.offset,
  defaultDuration: o.defaultDuration,
  includeWords: o.includeWords,
  lines: lines.map((l, i) => ({ /* igual que hoy */ }))
}
```
- Se mantiene la estructura de línea actual (3.3) y las reglas de `words` /
  `letters` de hoy (incluidas todas las posiciones con `{ch, ms, endMs}`).

### 4.2 `src/parsers.js` — `parseLyricJson`
Aceptar **ambas formas**:
```js
const data = JSON.parse(text)
const arr = Array.isArray(data) ? data : (data && Array.isArray(data.lines) ? data.lines : [])
// ... mapeo actual de líneas y campos (ya lee ch/ms/endMs)
```

### 4.3 Ajustes asociados
- Revisar cualquier llamador que esperaba el array (p. ej. preview del panel
  derecha y la función de export) para que muestre/deserialice el wrapper.
- Tests: añadir casos `parseLyricJson` con wrapper y con array plano; añadir
  `genJSON` que verifique `format`/`version` y el redondeo de ida y vuelta.

### 4.4 Compatibilidad
- El export envuelto **es retrocompatible hacia atrás** a nivel de *líneas*:
  quienes lean arrays siguen pudiendo usar `data.lines` (o el plugin acepta la
  forma B). LyricSync seguirá *pudiendo importar* arrays planos exportados por
  versiones antiguas.

---

## 5. (Reservado) — sin contenido

---

## 6. Modelo de datos del plugin (normalización)

Al cargar, el plugin **hace un clon estructural** del JSON (ver 8.1) y lo
normaliza a tipos fuertes:

```
Lyrics {
  format,            // 'lyricsync-json' | 'legacy-array'
  version,           // 1 | 0
  exportedAt?,       // string ISO
  offset, defaultDuration, includeWords,
  warnings: Warning[],           // validaciones no fatales (V7–V9)
  lines: Line[]
}
Line {
  index, text,
  startMs: number|null,          // absoluto
  endMs: number|null,            // absoluto (ya resuelto si venía en el archivo)
  words: Word[]
}
Word {
  word,
  startMs: number|null,
  endMs: number|null,
  letters: Letter[] | null       // null si el archivo no trae letters
}
Letter { ch, ms: number|null, endMs: number|null }
```
- El clon garantiza que el plugin **no mute el objeto original** leído, aunque
  las validaciones V6/V7 normalicen localmente (`endMs` limpiado, `letters`
  truncado) en **su copia**, jamás en disco.
- `words` siempre se completa: si el archivo no trae `words`, se derivan
  dividiendo `text` por espacios (regla de LyricSync: `splitWords`).

---

## 7. Algoritmo de sincronización y render

> El plugin **replica** el comportamiento de LyricSync
> (`src/karaoke.js`, `src/render.js`) para que la salida visual sea
> equivalente. No se exige una réplica pixel-exacta del CSS, pero **sí** el
> mismo comportamiento de estados y progreso.

### 7.1 Línea activa (`findActiveLineIdx`)
Dado `ms` y las líneas sincronizadas (`startMs != null`):
- `active =` el índice más grande `i` tal que `lines[i].startMs <= ms`
  (las líneas se suponen ordenadas por `startMs`; si no, se ordena una copia
  local solo para cálculo).
- `active < 0` ⇒ nada activo (previos a la primera línea / sin líneas sync).

### 7.2 Fin efectivo de palabra (`wE`)
Resolución en orden (idéntica a `applyWordStates` / `letterProgress`):
1. `word.endMs` (si `!= null`)
2. `nextWord.startMs` (inicio de la siguiente palabra de la misma línea, si existe y `!= null`)
3. `line.endMs` (si `!= null`; en el JSON suele venir ya resuelto a número)
4. `word.startMs + defaultDuration` (fallback del archivo, o los mismos 2000 ms por defecto si faltara)

### 7.3 Estados por palabra (para `ms` dado)
| Estado | Condición | Efecto visual |
|---|---|---|
| `done` | `ms > wE` | Palabra 100 % rellena, clase `kw-done` |
| `now` | `startMs <= ms <= wE` | Palabra activa; `--progress` = progreso (7.4/7.5), clase `kw-now` |
| (inactiva) | `ms < startMs` o palabra sin sync | Sin relleno, clase base |

### 7.4 Progreso por letras (`letterProgress`)
Solo cuando `word.letters` existe y alguna letra tiene `ms`. Construye
**anclas** `{ f, t }`:

1. **Inicios** de letras marcadas: `f = i / n`, `t = letters[i].ms` (n = nº de letras).
2. **Sostén manual**: si `letters[i].ms != null && letters[i].endMs != null && endMs > ms` → ancla `f = (i + 1) / n`, `t = endMs`.
3. **Ancla final** (barrido lento de la última letra / rama):
   - Si `wE > maxT` (donde `maxT` = mayor `t` de las anclas) → ancla `f = 1.0`, `t = wE`: la barra sube **despacio** de la última letra a 100 % hasta que el cantante corta / empieza la siguiente sílaba.
   - Si no hay `wE` disponible (o `wE <= maxT`) → **retrocompatibilidad**: ancla de corte instantáneo `f = (lastIdx + 1) / n` en `t = maxT` (la palabra se llena hasta su fracción de golpe, como en versiones anteriores sin sostén).
4. **Interpolación** entre anclas ordenadas por `t`:
   - `ms < t0` ⇒ `f0` (fracción previa a la primera letra).
   - `ms >= tLast` ⇒ `fLast` (fracción final).
   - entre `tk` y `tk+1`: `f = fk + (ms − tk)/(tk+1 − tk) * (fk+1 − fk)`.
- Resultado: `progress% = f * 100`, truncado a `[0, 100]`, con **1 decimal**.

### 7.5 Progreso por palabra sin letras (degradado)
Si no hay letras sincronizadas (o el archivo no trae `letters`):
```
progress = clamp((ms - wS) / (wE - wS)) * 100
```
(comportamiento lineal de LyricSync).

### 7.6 Referencia del cálculo (casos canónicos)
| Caso | Datos | Esperado |
|---|---|---|
| Rampa a `wE` | 4 letras, `ms` 1000/1100/1200/1300, `wE` = 2300 | `1300→75 %`, `1800→87,5 %`, `2300→100 %` |
| Sin `wE` | ídem, sin fin | `1300→100 %` (cap antiguo) |
| Sostén `endMs` | última letra `endMs`=2100, `wE`=5000 | `1600→84,4 %`, `2100→100 %` |
| Interpolación | marcadas índices 1 y 3 (100/500) | `300→50 %` |
| Degradado | sin letras | lineal `(ms−wS)/(wE−wS)` |

(Espejo de `src/karaoke.test.js`.)

---

## 8. Solo lectura e inmutabilidad

1. **Sin escritura en disco**: el plugin usa solo `bridge.readJsonFile` (lectura).
   No hay `writeFile`, `rename`, `watch`, ni `sendFile`.
2. **Clonado**: al cargar, `structuredClone` del objeto parseado; las
   normalizaciones mutan **solo la copia local**.
3. **Sin API mutante**: la interfaz pública (2.4) no expone setters de datos,
   ni reproducción, ni manejo de audio.
4. **Auditoría**: el manifiesto `type: "readonly"` permite a la app inspeccionar
   (lint estático opcional) que la entrada solo importe el puente de lectura.
   La app **rechaza la carga** si el plugin solicita capacidades fuera de
   `readJsonFile` (p. ej. escritura) por contrato declarado en `getCapabilities`.
5. **Restricción de rutas en el main**: el IPC solo permite leer archivos
   `.json` cuyo directorio esté en la lista blanca (`dir` del audio actual,
   carpetas de plugins). Nada más.

---

## 9. Detección, errores y casos límite

### 9.1 Reloj y `frame`
- La app llama `frame(ms)` **una vez por rAF** con el tiempo de reproducción
  actual del *media element* (reloj Web Audio de LyricSync en el editor o el
  `currentTime` nativo). `ms` es entero en ms.
- El plugin **no** corre su propio `setInterval/rAF` alternativo de
  reproducción; solo reacciona a `frame`, `onAudioLoaded`, `seek` y `ended`.
- **Seek / rebase**: la app informa `<frame>` con el nuevo ms tras un seek; el
  plugin recalcula estado y **fuerza repintado** de la línea activa (evita
  ventanas «cuadro muerto»). Tolerancia de difuso: no repintar si
  `|ms − lastMs|` < 40 ms **y** no cambió la línea activa.

### 9.2 Estados del plugin
| Estado | Cuándo |
|---|---|
| `inactive` | No existe JSON junto al audio, o el audio no tiene pista |
| `loaded` | JSON leído, validado y normalizado; esperando reproducción |
| `loading` | Lectura IPC / parseo en curso |
| `error` | JSON inválido (9.5); se informa en la app, sin crash |
| `playing` | Hay reproducción activa (transición `loaded ↔ playing`) |

- `container` permanece **vacío/oculto** en `inactive` y `error` informado.

### 9.3 JSON sin sincronizar / degradación
- JSON válido pero sin líneas con `startMs` → estado `loaded`, pantalla vacía
  (sin mensaje de error).
- Línea sync sin palabras con `ms` → la palabra `now` usa degradado lineal (7.5).
- Palabra sync sin `letters` → igual; se pintan todos los `kword` según 7.3.
- Letras con `V7` (desalineadas) → se ignoran las `letters` de esa palabra y se
  usa 7.5 (con warning).

### 9.4 (Fuera de alcance) Watch
- La app **no** abre el JSON a través del plugin; si se desea actualización en
  caliente, será la app o un plugin distinto quienes la implementen. El plugin
  `readonly` **solo se relee** si la app vuelve a llamar `onAudioLoaded`.

### 9.5 Errores estructurados (`LoadResult`)
```ts
type LoadResult =
  | { ok: true, lyrics: Lyrics }
  | { ok: false, error: {
      code:
        | 'NOT_FOUND'            // no existe el .json con el basename del audio
        | 'INVALID_JSON'         // JSON.parse falló
        | 'INVALID_ROOT'         // V1
        | 'UNKNOWN_FORMAT'       // V2
        | 'UNSUPPORTED_VERSION'  // V3
        | 'INVALID_TEXT'         // V4
        | 'INVALID_TIME'         // V5
        | 'READ_FAILED'          // error de IPC/fs (permisos, ENOENT inesperado)
      message: string,
      path?: string,             // ruta del archivo (si aplica)
      line?: number,             // línea aprox. del JSON (si aplica)
      cause?: unknown,
    } }
```
- El plugin **nunca lanza excepciones no capturadas** fuera de `mount`: los
  errores de lectura/parseo se devuelven vía `LoadResult` o un evento
  `onError` opcional del remoto (`env.onError(err)`).
- `UNSUPPORTED_VERSION`: mensaje humano tipo
  `"Archivo lyricsync-json v{N} no soportado: este plugin admite hasta v1"`.

### 9.6 Rendimiento
- Clonado y validación en carga única (O(n) sobre líneas/palabras/letras;
  coste despreciable para letras típicas).
- Por `frame`: solo se pinta la **línea activa y sus `kword`** (mismo patrón
  `applyWordStates`); no se re-renderiza el DOM completo. `--progress` solo se
  toca si cambia en ≥ 0,1 %.
- Transiciones DOM solo en cambio de línea activa (clases `anim-in-*`).

---

## 10. Criterios de aceptación

### 10.1 Fixtures
- `fixtures/v1-envuelto.json` — mismo JSON envolto con palabras/letras/endMs.
- `fixtures/v0-array.json` — array plano heredado (idénticas líneas) → debe
  dar **el mismo modelo** que el envuelto (salvo `format`/`version`).
- `fixtures/v2-futuro.json` — wrapper con `version: 2` → `UNSUPPORTED_VERSION`.
- `fixtures/invalid*.json` — mal JSON, falta `lines`, `text` no-string, etc.

### 10.2 Pruebas unitarias del algoritmo (espejo de `src/karaoke.test.js`)
1. `letterProgress` rampa a `wE` (7.4/7.6) — números exactos.
2. `letterProgress` sin `wE` → cap inmediato (retrocompat).
3. `letterProgress` con `endMs` → corte preciso en el sostén.
4. `letterProgress` interpola entre anclas; `ms` previo → fracción; posterior → cap.
5. `findActiveLineIdx` con offsets y líneas sin sync.
6. `applyWordStates`: transición `now→done`, progreso a 1 decimal, `--progress=0%`
   al salir del rango.

### 10.3 Pruebas de integración Electron
- Cargar audio `cancion.mp3` con `cancion.json` al lado ⇒ `loaded`/`playing`,
  panel de karaoke con línea `now` + `nxt` y barra global al reproducir.
- Sin `.json` ⇒ `inactive`, app sigue funcionando.
- JSON inválido ⇒ `error` con `code` y `message`, sin crash.
- `unmount()` ⇒ DOM limpio y sin listeners colgados.
- Verificación de solo lectura: tras cargar, el `sha256` del archivo no cambia.

### 10.4 Que no rompa
- La suite de LyricSync (`npm test`), `smoke.mjs` y build (`npm run build`)
  siguen verdes tras los cambios de la sección 4.

---

## 11. Entregables
1. `PLUGIN-SPEC.md` (este documento).
2. Cambios de LyricSync (sección 4) + tests, en el repositorio de LyricSync.
3. Esqueleto del plugin (opcional, fuera de este spec): carpeta de plugin
   `plugin.json` + `index.mjs` implementando la API 2.4.