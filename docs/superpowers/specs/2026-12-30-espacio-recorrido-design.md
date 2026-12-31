# "Nuestro espacio": Entrar al café (prueba, 2026-12-30, rama `entrar-cafe`)

**Por qué** (dueño): "no quiero ese diseño, quiero que uses las imágenes de nuestro local y nos lleves en diferentes tomas en
inmersión a sentirnos dentro del café, mientras sacas algunas frases brutales que caracterizan el concepto".
**Qué**: el collage de `brunch-privados.html` pasa a ser una caminata a pantalla completa por el local, movida por el scroll.

| Toma | Foto | Frase |
|---|---|---|
| 1 | el salón vacío; se encienden las luces | Nueva York queda en la Calle 22. |
| 2 | los arcos de Broadway | Aquí Broadway huele a café colombiano. |
| 3 | la barra y la vitrina | La ciudad que nunca duerme empezó por un café. |
| 4 | las mesas, con el portátil | Tu oficina, pero con mejor café. |
| 5 | el café frío junto a la ventana | El afán se queda afuera. |
| 6 | el salón vacío otra vez | Por unas horas, todo esto es tuyo. (y "Coordinar una visita al espacio") |

## Opciones
- **Entrar al café** (elegida): fotos reales con profundidad; la cámara avanza y lo cercano se mueve más que lo lejano.
- La otra caminata que se le propuso al dueño, descartada por él.

## Decisiones
- Solo fotos reales del local. Nada se genera ni se envía a un servicio, sin costo. La profundidad se mide en el Mac con un
  modelo de Apple (50 MB, aprobado por el dueño, no va en el repo). `hero-bg` de `v2` es una versión retocada con IA: se usa la original.
- Poco scroll: 270svh para las seis tomas. La cámara no se detiene entre tomas; la siguiente se funde encima.
- Encuadres en los que casi no se ven las caras de los clientes.
- Sin JavaScript, con movimiento reducido o si `cotiza.js`/`recorrido.js` no llega: la lista de fotos con su frase. Sin WebGL o sin
  los relieves: la misma escena con las fotos fundiéndose.
- Salen los granos y el vertido de café de esta sección (eran del collage).
