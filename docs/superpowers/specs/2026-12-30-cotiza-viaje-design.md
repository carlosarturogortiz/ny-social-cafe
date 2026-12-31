# "Cotiza tu evento": viaje en metro (prueba, 2026-12-30, rama `metro-cotiza`)

**Por qué**: el dueño quiere ver esta idea ("intentemos con el viaje en metro") después de tener "La mesa se sirve".
**Qué**: el visitante va dentro de un vagón de la Línea B. Cada pregunta es una estación (Evento, Invitados, Fecha, Paquete);
la última es NY Workcafe: se abren las puertas y sale a su mesa, ya servida (la escena de `mesa.js`, sin cambios).

- Evento → la estación toma el nombre de la respuesta y un aviso del vagón lo repite. Invitados → un vaso de café por
  persona se sienta en las bancas. Fecha → aviso con la fecha. Paquete → el letrero luminoso. Datos → puertas abiertas y mesa.
- El formulario no espera al tren: la pregunta cambia de una vez y la escena la sigue (2 s). Mismos campos, mensajes y WhatsApp.

## Enfoques
- **Capas renderizadas y movimiento en CSS/WAAPI (elegido)**: vagón con ventanas huecas, puertas, túnel y estación detrás.
- Three.js: ~600 KB de motor y peor luz en teléfonos. Video: no puede escribir las respuestas ni volver atrás bien.
- El tren visto de lado con Nueva York: ya está en la portada (oferta de 24 oz); aquí se repetiría.

## Restricciones
- Las de la mesa: decorativa (aria-hidden), nada antes del load, sin CLS, movimiento reducido = los mismos estados sin
  animación, sin JS el formulario de siempre. Paleta de la casa. Sin personas, marcas ni logos ajenos.
- Peso propio: ≤ 450 KB escritorio, ≤ 280 KB teléfono; las capas de la mesa solo se piden al acercarse a la última estación.
- Si la escena falla, queda la mesa de siempre.
