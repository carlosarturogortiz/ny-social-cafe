# "Cotiza tu evento": viaje en metro (prueba, 2026-12-30, rama `metro-cotiza`)

**Por qué**: el dueño quiere ver esta idea ("intentemos con el viaje en metro") después de tener "La mesa se sirve".
**Qué**: el visitante va dentro de un vagón de la Línea B. Cada pregunta es una estación (Evento, Invitados, Fecha, Paquete);
la última es NY Workcafe: se abren las puertas y sale a su mesa, ya servida (la escena de `mesa.js`, sin cambios).

- Evento → la estación toma el nombre de la respuesta y un aviso del vagón lo repite. Invitados → un vaso de café por
  persona, en portavasos sobre las bancas. Fecha → aviso con la fecha. Paquete → el letrero luminoso. Datos → puertas abiertas y mesa.
- El formulario no espera al tren: la pregunta cambia de una vez y la escena la sigue (2,4 s; 5 s al cruzar el puente). Mismos campos, mensajes y WhatsApp.

## Segunda vuelta: más Nueva York (dueño, mismo día)
"Me gusta pero involucra más aspectos de New York, pueden ser imágenes que ya tienes, dar la sensación que el tren va pasando
por el puente de Brooklyn." El recorrido ahora es real en espíritu: la línea B cruza el río con ese puente en la ventana.

| Paso | Lugar | Qué se ve |
|---|---|---|
| Evento | Dumbo, Brooklyn | andén al aire libre; foto de la casa teñida de atardecer |
| Invitados | Puente de Brooklyn | el río, los ferris, las dos torres y Manhattan; cada invitado adelanta el tren |
| Fecha | Midtown | andén al aire libre; foto de la casa del Empire State |
| Paquete | bajo tierra | azulejo y la foto de la pasarela del puente como mural |
| Datos | NY Workcafe | se abren las puertas y la mesa está servida |

- El puente va en 3D (`vagon.py --capa panorama`): las fotos son de frente o desde abajo y no se pueden recorrer de lado.
- Tres profundidades: ciudad lenta, vigas rápidas, vagón quieto con la luz del sol y las sombras de las vigas pasando.
- El paisaje cambia solo cuando el túnel tapa todas las ventanas. A toda marcha las vigas son un velo parejo: nada parpadea.
- Los dos avisos del vagón muestran fotos de Nueva York hasta que tienen una respuesta que contar.
- Sin gasto: ninguna imagen se generó ni se envió a un servicio; el recorte de Dumbo no incluye personas.

## Los invitados: el café del grupo (dueño, mismo día)
"Quiero que cambies el efecto cuando pones los vasos de café, que se vea como más real, o definir los invitados de otra manera."
- Antes: vasos idénticos que caían con rebote y quedaban sueltos en filas. Ahora: portavasos de cartón para cuatro en las bancas;
  cada invitado pone su vaso en su puesto, a lado y lado, de atrás hacia adelante.
- Cada vaso es su propio render (giro, tamaño y manga cambian), ya recortado por el cartón y la baranda que tiene delante.
- Baja despacio, sin rebote, y suelta un hilo de vapor una sola vez. En marcha se mueven con el vagón, no cada uno por su lado.
- Se descartó poner personas: a este tamaño y sin fotos reales se verían de juguete.

## Enfoques
- **Capas renderizadas y movimiento en CSS/WAAPI (elegido)**: vagón con ventanas huecas, puertas, túnel y estación detrás.
- Three.js: ~600 KB de motor y peor luz en teléfonos. Video: no puede escribir las respuestas ni volver atrás bien.
- El tren visto de lado con Nueva York: ya está en la portada (oferta de 24 oz); aquí se repetiría.

## Restricciones
- Las de la mesa: decorativa (aria-hidden), nada antes del load, sin CLS, movimiento reducido = los mismos estados sin
  animación, sin JS el formulario de siempre. Paleta de la casa. Sin personas, marcas ni logos ajenos.
- Peso propio, con las imágenes comunes: ≤ 500 KB escritorio, ≤ 420 KB teléfono, pedidas una parada antes; las capas de la mesa solo se piden al acercarse a la última estación.
- Si la escena falla, queda la mesa de siempre.
