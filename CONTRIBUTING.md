# Contribuir

Gracias por querer mejorar LyricSync. Este documento resume el flujo de trabajo.

## Requisitos

- Node.js 20 o superior.
- Windows 10/11 x64 para generar los instaladores (el código de Electron es
  multiplataforma, pero el empaquetado configurado es para Windows).

## Puesta en marcha

```bash
npm install
npm run dev
```

Antes de abrir un pull request:

```bash
npm run typecheck
npm test
npm run build
```

## Estilo

- TypeScript estricto; mantén los tipos compartidos en `src/shared`.
- La lógica pura va en `src/core` y debe ser testeable sin Electron ni React.
- La interfaz está en español; conserva los textos y el tono existentes.
- Sigue el formato y la estructura de los archivos que ya están en el proyecto.
- No incluyas letras, audio ni capturas con derechos de autor en tests o
  documentación. Usa texto de ejemplo propio.

## Pull requests

1. Crea una rama descriptiva (`fix/...`, `feat/...`).
2. Añade o actualiza tests cuando cambies lógica.
3. Describe el cambio y cómo lo has verificado.
4. Si afecta a la interfaz, adjunta una captura.

## Licencia

Al contribuir aceptas que tu aportación se publique bajo la licencia MIT de este
repositorio.
