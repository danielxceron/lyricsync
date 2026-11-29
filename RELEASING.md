# Publicar una versión

Checklist para publicar LyricSync en GitHub Releases. El flujo asume que `main`
está verde y que la versión sigue [SemVer](https://semver.org/lang/es/).

## 1. Preparar la versión

```bash
npm version <major|minor|patch> --no-git-tag-version
```

Esto actualiza `package.json` y `package-lock.json`. Después:

1. Añade la sección correspondiente al principio de `CHANGELOG.md` con
   `## [x.y.z] - AAAA-MM-DD` y las categorías **Añadido**, **Cambiado**,
   **Corregido** y **Eliminado** cuando apliquen.
2. Actualiza en `README.md` los nombres de los ejecutables
   (`LyricSync-x.y.z-x64.exe` y `LyricSync-x.y.z-portable.exe`), la lista de
   funciones y las limitaciones si cambian.
3. Revisa que `electron-builder.yml` siga apuntando a Windows x64 y que la
   versión de `package.json` sea la correcta.

## 2. Verificar antes de publicar

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run package
```

Comprueba en `release/` que se generan el instalador NSIS y el portable. Si hay
cambios de UI, prueba también con `npm run dev`.

## 3. Commit y etiqueta

```bash
git add -A
git commit -m "release: vX.Y.Z"
git push origin main
git tag -a vX.Y.Z -m "LyricSync X.Y.Z"
git push origin vX.Y.Z
```

El workflow `.github/workflows/release.yml` se dispara con tags `v*`. Compila en
`windows-latest`, ejecuta `npm run package` con `--publish never` y adjunta los
dos `.exe` a la Release mediante `softprops/action-gh-release`.

## 4. Completar las notas de la Release

La acción crea la Release con un enlace de comparación, pero no copia el
changelog. Edita las notas en GitHub y pega:

1. La sección `## [x.y.z]` de `CHANGELOG.md`.
2. Una lista de descargas con el instalador, el portable y la nota sobre la
   asociación de `.lsproj` y SmartScreen.

Mantén el mismo texto en el repositorio y en la Release para que no se
desincronicen.

## 5. Verificar la Release

1. Abre la pestaña **Actions** y confirma que el workflow del tag termina en
   verde.
2. Abre **Releases** y comprueba que `vX.Y.Z` tiene:
   - `LyricSync-X.Y.Z-x64.exe`
   - `LyricSync-X.Y.Z-portable.exe`
3. Descarga el instalador en una carpeta limpia, instala y abre la app.
4. Comprueba que `latest` apunta a la versión nueva y que la Release anterior
   sigue publicada.
5. Prueba los flujos críticos: abrir un `.lsproj` desde el explorador, recuperar
   una sesión sin guardar, re-vincular un audio movido y exportar un SRT.

## 6. Si algo falla

- Si electron-builder intenta publicar sin token, confirma que el script
  `package` incluye `--publish never`; la subida la hace la acción de GitHub.
- Si el tag ya existe, no lo muevas en silencio: elimina la Release y el tag
  remoto, corrige y vuelve a etiquetar.
- No publiques binarios generados localmente si el workflow puede hacerlo: así
  la Release queda reproducible desde el tag.
