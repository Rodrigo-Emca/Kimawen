# 17 - Ícono Oficial en Ejecutables PC (Portable e Instalador)

- **Fecha:** 16/12/2026
- **Rama:** `017-mejora-icono-ejecutables-pc`
- **Tipo:** Mejora (`#05`)

---

## 1. Objetivo

Reemplazar el ícono genérico de Electron en las distribuciones de escritorio Windows x64 (`PC-PORTABLE/` y `PC-INSTALADOR/`) por el emblema oficial de Kimawen (`public/favicon.ico`, multi-resolución `16×16`, `32×32`, `48×48` y `256×256`).

---

## 2. Cambios Realizados

- **`frontend/scripts/build-exe.mjs`**:
  - Validación de existencia de `public/favicon.ico` antes de empaquetar.
  - Enlace de `icon: appIconPath` en `@electron/packager` para incrustar el ícono oficial en `PC-PORTABLE/Kimawen v<version>/Kimawen.exe`.
- **`frontend/electron-builder.json`**:
  - Configurado `win.icon` (`public/favicon.ico`) y los recursos NSIS `installerIcon`, `uninstallerIcon` e `installerHeaderIcon`.
  - Registrado el hook `"afterPack": "./scripts/after-pack-icon.cjs"`.
- **`frontend/scripts/after-pack-icon.cjs`** *(nuevo)*:
  - Incrusta `public/favicon.ico` dentro del binario `Kimawen.exe` empaquetado por `electron-builder` usando `resedit` en puro JavaScript, manteniendo `"signAndEditExecutable": false` para evitar fallos de extracción de symlinks de `winCodeSign` en Windows sin privilegios elevados.
- **`frontend/electron/main.cjs`**: ya enlazaba `dist/favicon.ico` para la ventana y barra de tareas en ejecución.
- **`frontend/docs/mejoras-e-issues.md`**: mejora `#05` marcada como **Realizada**.

---

## 3. Verificación

- `node frontend/scripts/build-exe.mjs` → generado `frontend/PC-PORTABLE/Kimawen v0.3.1/Kimawen.exe`.
- `node frontend/scripts/build-installer.mjs` → generado `frontend/PC-INSTALADOR/Kimawen Setup 0.3.1.exe`.
- Inspección directa de recursos PE (`IconGroupEntry` con `resedit`) en ambos `.exe`: confirmadas las 4 resoluciones exactas del emblema oficial (`16×16`, `32×32`, `48×48`, `256×256`).
