# "Cotiza tu evento": la mesa se sirve (2026-12-29)

El dueño: "En la sección Cotiza tu evento haz que el formulario sea inmersivo e interesante rellenar". Eligió "La mesa se
sirve" entre tres (la comanda del mesero, el viaje en metro).

## Qué es
Una mesa larga de brunch en un salón neoyorquino (render de Blender, sin fotos ni personas) que se arma con cada
respuesta. El formulario se contesta un paso a la vez:

| paso | pregunta | en la escena |
|---|---|---|
| 1 Evento | tipo (7) | llega la decoración de ese evento |
| 2 Invitados | 8 a 25 (−, +, deslizador o número) | aparece un puesto (silla, plato, taza) por persona |
| 3 Fecha | fecha | el calendario de la mesa muestra el día y el mes |
| 4 Paquete | básico, medio, full, aún no sé | llega la comida de ese paquete |
| 5 Tus datos | nombre, correo, celular, comentario | el letrero colgante dice "Reservado para Ana"; al completar, se encienden las luces |

## Lo que no cambia
Los mismos campos, validaciones, mensajes de error, estimado y texto de WhatsApp (carácter por carácter); no se guarda ni
se envía nada a terceros; "Elegir" y los tipos de arriba siguen llevando al formulario (ahora, a su paso). Sin JS queda el
formulario de siempre, entero.

## Enfoques
- **Capas renderizadas sobre una cámara fija (elegido)**: una placa y capas con alfa recortadas (decoración, puestos,
  comida, luces). Ligero, nítido, sin WebGL; cada respuesta es una clase CSS.
- Three.js en vivo: girable, pero ~600 KB de motor más modelos y peor luz en teléfonos.
- Video por estado: 7 × 3 × 18 combinaciones, inviable.

## Restricciones
- Escena decorativa (aria-hidden): todo lo que dice está también en el formulario. Teclado y lector de pantalla completos;
  cada paso anuncia "Paso 2 de 5". AA en textos.
- Movimiento reducido: los mismos estados, sin animación.
- Nada de la escena antes del load; el LCP de la página no empeora. Sin CLS.
- Presupuesto de imágenes: ≤ 1,3 MB escritorio, ≤ 700 KB teléfono si se vieran todas las opciones.
- Teléfono: la escena arriba (1:1) y la pregunta debajo, juntas en una pantalla.
