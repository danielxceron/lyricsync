# Changelog

Todas las novedades relevantes de LyricSync se documentan aquí. El formato sigue
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el versionado
[SemVer](https://semver.org/lang/es/).

## [11.1.0] - 2026-11-28

Versión centrada en proteger el trabajo del usuario y en integrar mejor la app
con el escritorio.

### Añadido

- Aviso **Guardar / Descartar / Cancelar** antes de cerrar la ventana, abrir o
  crear un proyecto, importar una letra o soltar archivos sobre la app.
- Re-vinculación de audio perdido: se busca junto al proyecto y, si no aparece,
  un diálogo permite **Buscar audio…**, **Mantener ruta** o **Quitar audio**.
- Asociación de archivos `.lsproj` en el instalador: doble clic y «Abrir con»,
  con soporte de segunda instancia.
- Pantalla de inicio con proyecto nuevo, abrir, importar, proyecto de ejemplo y
  proyectos recientes.
- Proyecto de ejemplo generado localmente con audio sintético y ocho líneas
  sincronizadas, accesible desde la pantalla de inicio y desde Ayuda.
- Buscador en el diálogo de atajos de teclado.
- Avisos con acción: **Mostrar en carpeta** al guardar o exportar y **Deshacer**
  al borrar líneas o sincronización.
- Eliminación individual de proyectos recientes y limpieza automática de las
  entradas que ya no existen.
- «Mostrar proyecto en carpeta» en el menú Archivo.
- La ventana recuerda tamaño, posición y estado maximizado.
- Indicador de **autoguardado** con la hora en la barra de estado.

### Cambiado

- Arrastrar y soltar usa el mismo flujo que abrir desde el menú: guardia de
  cambios, recientes y autoguardado. Se añade una capa visual al arrastrar.
- El formato y las opciones de exportación se recuerdan entre sesiones.
- Botones de icono con `aria-label` y estados `aria-pressed`.

### Corregido

- Abrir un proyecto desde recientes ya no descarta cambios sin preguntar ni deja
  entradas rotas en la lista.
- El cierre de la ventana espera la confirmación del usuario sin cerrarse por
  tiempo de espera.
- El autoguardado se elimina al descartar cambios y al guardar el proyecto.

## [11.0.0] - 2026-11-28

Primera versión pública.

### Añadido

- Editor de escritorio con Electron, React y TypeScript.
- Timeline multipista de audio, líneas, palabras y letras, con zoom, snap,
  ripple, loop A/B y desplazamiento del playhead.
- Sincronización por línea, palabra y letra, con calibración de latencia.
- Vista previa 16:9 y ventana de presentación para un segundo monitor.
- Inspector contextual, panel de letra reordenado por tiempo y centro en dos
  columnas.
- Seguir cursor y selección, también en pausa.
- Copiar y pegar líneas en el playhead, conservando palabras, letras y tiempos.
- Control de volumen con silencio y persistencia local.
- Importación de LRC, SRT, WebVTT, ASS/SSA, `lyricsync-json` v1 y texto plano.
- Exportación a SRT, SRT por palabra, SRT karaoke, WebVTT, LRC, ASS karaoke y
  `lyricsync-json` v1.
- Autoguardado y recuperación de sesiones.
- Instalador NSIS y ejecutable portable para Windows x64.
