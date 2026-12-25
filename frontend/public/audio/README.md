# Biblioteca de Audio de Kimawen (`public/audio/`)

Esta carpeta permite reemplazar **sin tocar código** cualquier pista musical (BGM), capa ambiental o efecto de sonido (SFX) del motor híbrido de Kimawen por archivos reales `.ogg` (preferido) o `.mp3`.

## Cómo activar un archivo real

1. Colocá tu archivo optimizado (`.ogg` o `.mp3`, normalizado alrededor de `-14 LUFS` para BGM) en:
   - `frontend/public/audio/bgm/` (música en bucle)
   - `frontend/public/audio/ambient/` (capas ambientales en bucle)
   - `frontend/public/audio/sfx/` (efectos cortos)
2. Registralo en `frontend/public/audio/manifest.json` usando el ID exacto del catálogo (ver `referencias/01-vision-e-ideas/guia-audio-musica-y-sfx.md`).
3. Si usaste **ElevenMusic** u otra fuente que requiera atribución, agregá el crédito en `"credits"` para que aparezca automáticamente en **Acerca** y **Ajustes > Audio**.

### Ejemplo de `manifest.json`

```json
{
  "version": 1,
  "tracks": {
    "bgm_menu_atardecer": "bgm/bgm_menu_atardecer.ogg",
    "bgm_valle_dia": "bgm/bgm_valle_dia.ogg",
    "sfx_libro_pagina": "sfx/sfx_libro_pagina.ogg",
    "sfx_tala_golpe": "sfx/sfx_tala_golpe.ogg"
  },
  "credits": [
    "Made with ElevenMusic"
  ]
}
```

Cualquier ID que **no** figure en `tracks` continúa sonando automáticamente con la síntesis cálida Web Audio integrada, sin generar errores 404 en consola.
