> **RETIRADO (2026-12-03).** El vídeo del gancho de la home (MP4, `latte-autoplay.js`, pósters k0/k5) ya no existe en el sitio: la home usa la secuencia de fotogramas `ny-workcafe/assets/img/banners/` (`tools/blender/banners.py` + `tools/media/banners-export.sh`, ver `tools/blender/README.md` y CLAUDE.md). Este documento y `latte-video.sh` / `latte-video-movil.py` se conservan solo como historia del proceso; no los uses para la home.

# Vídeo del hook (latte): cómo reconstruirlo

Los MP4 de la home salen de 5 clips aprobados de Kling 3.0 (lote 10 en `lotes.json`, keyframes latte3; los originales están en
`tools/media/crudo/lote-10/`, y los clips a 121 fotogramas, `clip0.mp4`…`clip4.mp4`, en `tools/media/crudo/latte3-clips/`;
`crudo/` no se versiona).
Los `clipN.mp4` son copias byte a byte (mismo md5; sin recodificar ni recortar: ya venían a 121 fotogramas, h264, 1920×1080, 24 fps) de los originales de `lote-10/`, renombradas por orden de generación (hora del nombre): 104459 → `clip0` (máquina → K0→K1), 105025 → `clip1`, 105521 → `clip2`, 105858 → `clip3`, 110253 → `clip4`. Para rehacerlos: `cp` de cada original, en ese orden, a `crudo/latte3-clips/clipN.mp4`.

```bash
tools/media/latte-video.sh                          # clips por defecto (latte3-clips) -> ny-workcafe/assets/video/
tools/media/latte-video.sh <clips> <carpeta>        # p. ej. una carpeta temporal para comparar
SIN_POSTER=1 tools/media/latte-video.sh <clips> <carpeta>   # sin regenerar latte-movil-poster.webp ni latte-movil-final.webp
```

Requiere `ffmpeg` (libx264) y `python3`; el póster usa `png2webp.cjs` (Playwright). Calendario, aceleraciones y recorte 8:7:
cabecera de `latte-video.sh` y `latte-video-movil.py`. El script también deja `latte-movil-poster.webp` (primer fotograma móvil) y `latte-movil-final.webp` (último). Los `k0-*.webp`/`k5-*.webp` salen de `crudo/latte3/k0-ancho.png` y `k5.png` con `node tools/media/png2webp.cjs <png 960|1600|1920 de ancho> <salida> 82`. Si cambia la duración, actualizar `marcas`/`duracion` en `index.html`.
