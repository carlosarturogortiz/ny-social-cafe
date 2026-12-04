# Medición de LCP y CLS

`lcp.mjs` reproduce las cifras de `docs/superpowers/specs/2026-11-28-verificacion.md` (secciones 3 y 3d).

```bash
npx http-server ny-workcafe -p 8080 -c-1     # el sitio (o el servidor que ya esté abierto)
node tools/medicion/lcp.mjs                  # http://localhost:8080/, 3 cargas
node tools/medicion/lcp.mjs http://localhost:8080/bebidas-calientes.html 5
FUENTES=1 node tools/medicion/lcp.mjs        # además, qué elementos mueven el CLS
```

Perfil (Chromium de Playwright + CDP), una carga por contexto nuevo:

- Red: latencia 150 ms, 1,44 Mbit/s de bajada, 0,75 Mbit/s de subida; caché desactivada.
- CPU: ralentización 4x.
- Móvil: dispositivo `iPhone 13` con viewport 390x844 y DPR 3. Escritorio: 1440x900.
- Cada carga espera 6 s tras el evento `load`, para que el CLS incluya la carga progresiva de los fotogramas de los banners.
- Se informa la mediana del LCP y el CLS máximo de las cargas, el elemento LCP y cuántos fotogramas de la secuencia de los banners pidió la página (`fotogramas`; sin scroll solo se cargan los fijos y la ventana alrededor del fotograma 0 tras el `load`).

El servidor `http-server` sirve sin gzip (`-g` lo activa para la variante "gzip" de la verificación). El resultado varía unas décimas de segundo entre ejecuciones.
