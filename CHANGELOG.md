# Changelog

Todas las novedades relevantes de LyricSync se documentan aquí. El formato sigue
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el versionado
[SemVer](https://semver.org/lang/es/).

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
