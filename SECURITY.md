# Seguridad

## Versiones soportadas

| Versión | Soporte |
| ------- | ------- |
| 11.x    | Sí      |

## Cómo reportar una vulnerabilidad

No abras un issue público para problemas de seguridad. Usa
[GitHub Security Advisories](https://github.com/danielxceron/lyricsync/security/advisories/new)
o escribe a **danielxceron@gmail.com** con:

- Versión de LyricSync y sistema operativo.
- Descripción del problema y pasos para reproducirlo.
- Impacto que crees que tiene.

Responderé lo antes posible y coordinaré contigo la divulgación.

## Alcance

LyricSync es una aplicación de escritorio local:

- No envía telemetría ni datos a servidores propios.
- Solo lee los archivos de audio y proyecto que el usuario abre.
- El protocolo interno `lsmedia://` sirve únicamente archivos con extensión de
  audio y se usa para la reproducción local.
- El renderer se ejecuta con `sandbox`, `contextIsolation` y sin integración de
  Node.js; toda la comunicación pasa por el preload.
