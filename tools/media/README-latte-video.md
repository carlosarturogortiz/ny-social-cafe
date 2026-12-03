# Vídeo del hook (latte): cómo reconstruirlo

Los MP4 de la home salen de 5 clips aprobados de Kling 3.0 (lote 9 en `lotes.json`; los originales están en
`tools/media/crudo/lote-9/`, y los clips recortados a 121 fotogramas, `clip0.mp4`…`clip4.mp4`, en `tools/media/crudo/latte2-clips/`;
`crudo/` no se versiona).

```bash
tools/media/latte-video.sh                          # clips por defecto -> ny-workcafe/assets/video/
tools/media/latte-video.sh <clips> <carpeta>        # p. ej. una carpeta temporal para comparar
SIN_POSTER=1 tools/media/latte-video.sh <clips> <carpeta>   # sin regenerar latte-movil-poster.webp
```

Requiere `ffmpeg` (libx264) y `python3`; el póster usa `png2webp.cjs` (Playwright). Calendario, aceleraciones y recorte 8:7:
cabecera de `latte-video.sh` y `latte-video-movil.py`. Si cambia la duración, actualizar `marcas`/`duracion` en `index.html`.
