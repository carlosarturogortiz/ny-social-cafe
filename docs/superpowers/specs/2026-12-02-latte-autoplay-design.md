# Latte frío: reproducción con un solo scroll y pitillo al final — diseño

Fecha: 2026-12-02 · Página: `ny-workcafe/index.html` (sección `hook`) · Cambia: `2026-11-30-latte-inmersivo-design.md`

## Qué pide el dueño y por qué

1. **"Que se desarrolle en un solo scroll"**: hoy la historia avanza con el scroll durante 3 pantallas.
   El dueño eligió que **se reproduzca sola**: un gesto de scroll (rueda, dedo, teclado) dispara la
   animación completa como vídeo; al terminar, la página sigue normal.
2. **Sin pitillo durante la animación; el pitillo aparece al final**: cuando los tres vasos están
   alineados, cae un pitillo verde en cada uno.
3. (Proyecto aparte, después) Las demás páginas se ven básicas frente a la home: se diseña después.

## Enfoques (cómo)

| | Enfoque | Gana | Pierde |
|---|---|---|---|
| **1 (decisión de Claude)** | Un `<video>` 16:9 en escritorio (y el 8:7 en móvil) que se reproduce una vez al primer gesto; los textos 01/02/03 se sincronizan con `currentTime` | Mucho más ligero y fluido que 241 fotogramas (decodificación por hardware); código más simple | Se retira la secuencia de fotogramas y gran parte de `latte-sequence.js` |
| 2 | Mantener la secuencia de fotogramas y avanzarla por tiempo | Reutiliza lo hecho | 5,4 MB de imágenes y decodificación en JS para algo que un vídeo hace mejor |
| 3 | Reproducir sin fijar la sección | Nada de "secuestro" del scroll | La sección se va de pantalla a mitad de la animación |

## Diseño

- **Disparo**: al cargar se ve K1 (vaso con hielo, sin pitillo) con el h1. El primer intento de
  scroll (rueda, toque/arrastre, flechas/espacio/AvPág) **no mueve la página**: arranca la
  animación. La sección queda fija mientras dura.
- **Duración**: ~7,1 s en total (los clips se aceleran; antes eran 20 s). Los textos cambian solos:
  01 (h1) → 02 ("Café y leche, sin prisa.") → 03 (Latte Frío, precios P/M/G y CTA).
- **Final**: los tres vasos alineados reciben su pitillo; aparecen precios y CTA; la página se
  libera y el siguiente scroll baja normal. La sección queda mostrando el estado final.
- **Saltar**: un segundo gesto de scroll, Esc o el botón visible "Saltar animación" lleva al final
  al instante. Volver arriba no la repite; un botón discreto "Ver de nuevo" la reproduce.
- **Móvil y tablets táctiles**: el mismo comportamiento con el vídeo 8:7 (se reproduce una vez al
  primer gesto, sin bucle; mantiene "Saltar" y "Ver de nuevo").
- **Reduced motion**: no hay reproducción automática ni bloqueo; se ve el estado final (tres vasos
  con pitillo, precios y CTA) y los tres textos, como hoy.
- **Sin JS / si el vídeo falla**: estado final estático, sin bloqueo.
- **Accesibilidad**: el bloqueo nunca dura más que la animación (7,1 s, más un tope duro de 1 s), se puede saltar con
  teclado, el foco no queda atrapado, y el resumen para lectores de pantalla se mantiene.

## Producción

- **Blender**: re-render de K1–K4 **sin pitillo** (misma cámara, luz y materiales) y un **K5** = K4
  con un pitillo verde en cada vaso.
- **Estudio** (Kling 3.0, primer/último fotograma, mismos prompts aprobados): K1→K2, K2→K3, K3→K4 y
  un clip nuevo K4→K5 ("a green straw drops into each cup"). Sub-tope **US$ 4** (quedan US$ 8,79 del
  tope de US$ 15). Máximo 3 intentos por clip.
- **Puntos de control del dueño**: imágenes K1–K5 antes de gastar; clips antes de publicar.
- **Exportación**: MP4 16:9 (escritorio) y 8:7 (móvil), ambos ≤ 2,5 MB, h264, faststart, sin
  audio, a ~7,1 s; pósters de K1 (inicio) y K5 (final). Se borran del sitio `assets/img/latte-seq/`
  y los fotogramas que ya no se usan (quedan en git).

## No cambia

Textos y precios aprobados, h1, colores, header claro, resto de la home y demás páginas, SEO,
carrito y WhatsApp. Siguen vigentes las restricciones de los specs anteriores.
