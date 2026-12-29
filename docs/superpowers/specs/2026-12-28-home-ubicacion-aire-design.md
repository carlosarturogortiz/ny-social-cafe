# Home · "Te esperamos en la Calle 22 # 23-23": Del aire a la esquina (diseño)

Fecha: 2026-12-28 · Rama: `ubicacion-aire` (desde main cb78c6e) · Sección: `index.html`,
`section.invite[data-section="invite"]` (h2 "Te esperamos en la Calle 22 # 23-23").

## Por qué

El dueño aprobó que la última sección de la home sea inmersiva como las demás, y dio la razón que manda sobre todo lo
demás: "puede ayudar de guía para que los clientes conozcan nuestra ubicación". Hoy la sección tiene una foto de Nueva
York de noche (decorativa) y un mapa plano de OpenStreetMap en gris: dice dónde estamos, pero no ayuda a reconocer el
lugar. La escena tiene que funcionar como una guía: que alguien que conoce el centro de Manizales entienda en un
vistazo que el café está en la esquina de la Catedral, a una cuadra de la Plaza de Bolívar.

## Objetivos

- **Una escena real de Manizales en Blender (US$0, sin IA generativa)**, al atardecer (la hora dorada que pasa a la hora
  azul): las montañas de los Andes con su relieve real, café en las laderas, la ciudad sobre su cuchilla con las luces que
  se encienden. Realista, no una maqueta (lección de la finca a NY: nada de bruma sepia ni lomas turbias; bruma solo a
  lo lejos, volúmenes y materiales creíbles, faroles).
- **Del aire a la esquina**: con el scroll la cámara baja desde lo alto de la ciudad hasta la cuadra real de la
  Calle 22 # 23-23 (Edificio Concha López, Local 102). Calles y huellas de los edificios de **OpenStreetMap** (Overpass;
  crédito "© colaboradores de OpenStreetMap" siempre visible), relieve de las teselas abiertas de AWS (SRTM).
- **Guía**: en la esquina, dos letreros verdes al estilo de Nueva York, "Calle 22" y "Carrera 23" (sin logos oficiales);
  un pin dorado con el logo de NY Workcafe que aterriza en el café; y las referencias que la gente conoce, con su
  distancia calculada sobre la red de calles de OSM (no adivinada).
- **Contenido igual y en HTML**: h2, entradilla, "Pedir por WhatsApp" y "Cómo llegar" (Google Maps), horario, teléfono y
  dirección; AA. "Cómo llegar" sigue siendo la acción más visible; la escena tiene además su propio botón "Abrir en
  Google Maps".
- **Poco scroll** (pedido del dueño para toda la home): la bajada termina en ≈ 0,8 pantallas mientras la sección pasa,
  sin fijar el scroll.
- **Rendimiento**: nada antes del `load`; arranca a ~1,5 pantallas. Escritorio ≤ ~1,2 MB, teléfono ≤ ~700 KB para todo
  el efecto; LCP ≤ 2,5 s y CLS ≤ 0,1 sin empeorar contra main.

## No objetivos

- La fachada real del café (no hay foto): el edificio es un volumen genérico, como sus vecinos.
- Un mapa interactivo (iframe, teselas en vivo, rutas): Google Maps sigue siendo el destino de "Cómo llegar".
- Tocar las otras secciones de la home (se comprueba byte a byte).

## Datos y geografía (verificados)

- **La puerta**: OSM tiene el Edificio Concha López (way 538813982, 8 pisos). La Calle 22 "Cauca" corre de norte a sur y
  la Carrera 23 de oeste a este; la esquina de sus ejes queda a (−22,8; 24,5) m del centro de la huella y la dirección
  "# 23-23" (23 m desde la Carrera 23 por la Calle 22) cae justo en la fachada oeste del Concha López:
  **5.0668466, −75.5175604**. Cuadra con `mapa.webp` (centrado en 5.0668299, −75.517433 = el centro de la huella del
  mismo edificio, plan del rediseño) y con el `geo` del JSON-LD; el pin queda en la puerta sobre la Calle 22, a 14 m de
  ese centro. La esquina misma es el Edificio Sanz (histórico, 5 pisos).
- **Referencias** (distancia a pie desde la puerta por la red de OSM, con la Plaza de Bolívar peatonal; cuadras = las
  carreras que se cruzan): Catedral Basílica, al frente cruzando la Carrera 23 (41 m); Plaza de Bolívar, 1 cuadra
  (98 m); Gobernación de Caldas, 2 cuadras (176 m); Palacio de Justicia, al otro lado de la Calle 22 (46 m). Lo calcula
  `tools/blender/ubicacion_datos.py` (y lo imprime con `--distancias`).
- **Relieve**: el centro está a ~2.140 m sobre una cuchilla; el Nevado del Ruiz a 29 km al sureste. Al atardecer de
  finales de diciembre el sol se pone al oeste-suroeste (azimut ~247°): las fachadas oeste (la de la puerta del café) y
  la Catedral reciben la última luz.

## Enfoque

- **Escena** `tools/blender/ubicacion.py` (datos de `ubicacion_datos.py`, en caché en `tools/media/crudo/ubicacion/`):
  terreno en tres niveles (región, ciudad, centro) con laderas de cafetal en surcos que siguen las curvas de nivel,
  monte y potrero; los ~11.800 edificios del centro extruidos desde sus huellas (pisos de OSM o estimados), con
  fachadas de ventanas que se encienden, techos con tanques; las calles con andenes y faroles; la Catedral (planta en
  cruz, torres con agujas y la torre central de ~106 m) y la Plaza de Bolívar modeladas aparte; las luces de los barrios
  (los centroides de ~50.000 edificios) sobre las lomas; el cielo del atardecer y la luz que pasa de dorada a azul con
  la bajada.
- **Cámara**: empieza alta sobre la ciudad con las montañas y el Nevado, baja y gira hasta un plano de dron bajo desde
  el suroeste: el café y la esquina delante, la Catedral detrás, la plaza y la Gobernación al fondo. El teléfono tiene su
  propia cámara vertical (no un recorte).
- **Página**: una secuencia de fotogramas WebP (pocos, con fundido entre vecinos en el lienzo) más un fijo nítido del
  final; los letreros de las calles y las etiquetas de las referencias son HTML encima del lienzo, colocados con la
  proyección de la cámara de cada fotograma (el manifest los trae) y legibles a 390 px. Sin JS, con movimiento reducido o
  pantallas bajas: el fijo de la esquina con el pin y las etiquetas en su sitio.
- **Pruebas**: `tests/home-ubicacion.spec.js` (estructura, AA, enlaces, crédito OSM, carga perezosa, reducido, sin JS,
  recorrido ≤ 0,8 pantallas, el resto de la home byte a byte igual).

## Decisiones

- **Etiquetas en HTML, no pintadas en el render**: a la altura del plano final un letrero real de esquina mide 2-3 px; en
  HTML se leen a 390 px, pasan AA y no hay que volver a renderizar para cambiar un texto. El render lleva el poste
  verde a su tamaño real; el HTML pone los nombres.
- **Fotogramas, no vídeo**: el mismo patrón de la home (banners, metro); un vídeo no se deja recorrer con el scroll de
  forma fiable en Safari sin pesar mucho más.
- **Sin escenario fijo**: la bajada ocurre mientras la sección pasa (como el metro); fijarla alargaría el scroll.
- **El final mira al sureste desde la Plaza (ronda de pulido, 2026-12-28)**: la primera versión terminaba en el eje de la
  Calle 22 al sur del café, mirando al norte; desde ahí la esquina queda justo detrás del pin (están sobre la misma
  calle, a 23 m) y los letreros verdes lo tapaban. Desde ~85 m sobre la esquina noroeste de la Plaza de Bolívar, mirando
  al sureste, la esquina y el pin se separan, la Catedral queda entre la Plaza y el café (el camino que haría un cliente:
  la Plaza, la Catedral, cruzar la Carrera 23) y el Nevado sale al fondo. El pin crece (cabeza de 8,5 m, un marcador más
  alto que una casa), lleva el logo en crema sobre carbón (con el disco crema se lavaba) y deja un charco de luz cálida
  en la calle. Las etiquetas crecen con la escena (unidades `cqi`): ≥ 15 px en una escena de escritorio de 1440.
- **Un solo gesto (2026-12-29; el dueño: "quiero que el movimiento no se vea tan brusco, que sea más armónico")**: el
  trayecto por claves de posición zigzagueaba (el café iba a un lado, al otro y volvía) y se acercaba a tirones. Ahora la
  distancia al café baja en escala logarítmica, la cámara casi no gira (~4°) y el café deriva una sola vez hacia su sitio
  final; empieza más cerca (3 km en vez de 4,9), todavía sobre la ciudad con las montañas y el Nevado. El plano final
  aprobado no cambia. En la página, lo que se ve persigue al scroll con un suavizado corto (0,13 s) y los fotogramas
  vecinos se alinean con sus cámaras antes de mezclarse (WebGL; si no hay, el fundido de antes): sin imágenes dobles. El
  scroll sigue en 0,8 pantallas, sin fijar. Presupuesto nuevo: escritorio ≤ 1,6 MB, teléfono ≤ 900 KB.
