# Blog: los 7 artículos (29 de noviembre de 2026)

Una página por artículo en `ny-workcafe/blog-<slug>.html` (plana, junto a las demás páginas, para que las rutas relativas de assets, header y footer sigan funcionando). Plantilla: hero `.cat-hero--articulo` con la foto de la tarjeta del blog, `<article>` con h1 y h2, fecha en `<time>`, tiempo de lectura, lista "Fuentes" y "Consultado en noviembre de 2026". Cada página tiene su propio title, meta description, canonical, og:* y JSON-LD `Article`. blog.html: enlace "Leer" en las 7 tarjetas (el head no cambió). sitemap.xml: 7 URLs nuevas. Tests: `tests/blog.spec.js` (más `ARTICULOS` en `tests/paginas.js`).

El recuento de palabras es del cuerpo más la entradilla, sin la lista de fuentes. Los recuentos de abajo son los de la **primera versión**; los actuales y los tiempos de lectura están en la sección "Revisión" al final. Todos los precios citados coinciden con la carta (el test lo comprueba contra `tests/fixtures/catalogo.json`).

## 1. ¿Por qué el espresso colombiano es diferente al resto del mundo?
- Archivo: `blog-espresso-colombiano.html`, 981 palabras, 5 min. Fecha: **Mayo 2025** (blog.html no muestra fecha para el destacado; la elegí como la más reciente. Hay que confirmarla).
- Fuentes:
  - https://perfectdailygrind.com/2026/09/colombian-coffees-competitions-auctions/
  - https://perfectdailygrind.com/2019/02/how-to-improve-quality-when-processing-washed-coffees/
  - https://colombia.travel/es/regiones-de-cafe
- Matices: el artículo aclara que el espresso es un método y no un origen. No dice que el café de NY Workcafe sea colombiano: el sitio solo dice "café puro 100 % arábica". No hay cifras de cosecha por región (las fuentes no coinciden) y queda solo "se cosecha durante todo el año", tomado de Colombia Travel. La única cita es la de Santiago Gamboa en PDG, traducida. Dejé fuera las afirmaciones de que el lavado da "una taza limpia" porque solo las encontré en resúmenes de búsqueda. El Paisaje Cultural Cafetero aparece tal como lo describe Colombia Travel: la página de la UNESCO devolvió 403, así que no se dice que Manizales esté dentro.

## 2. 5 razones para elegir cold brew sobre el café regular
- Archivo: `blog-cold-brew.html`, 738 palabras, 4 min, Abril 2025.
- Fuentes:
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC6207714/ (Rao y Fuller, Scientific Reports 2018)
  - https://www.healthline.com/nutrition/cold-brew-caffeine
  - https://www.americastestkitchen.com/articles/86-how-to-make-cold-brew-coffee
- Matices: **la entradilla de la tarjeta en blog.html (que no toqué) dice "más cafeína, menos acidez ... y cómo lo preparamos". Las fuentes contradicen las dos primeras afirmaciones, y la carta no tiene cold brew.** El artículo lo corrige: el pH es comparable (4,85 a 5,13), no es una solución para molestias estomacales y en general tiene igual o algo menos cafeína que el café caliente del mismo tamaño. Remite a la carta de bebidas frías (Americano frío y Shaken Espresso) y aclara que esas bebidas no son cold brew. Recomiendo cambiar la entradilla de la tarjeta.

## 3. Cómo organizar tu día cuando trabajas desde un café
- Archivo: `blog-trabajar-desde-un-cafe.html`, 964 palabras, 5 min, Marzo 2025.
- Fuentes:
  - https://todoist.com/productivity-methods/time-blocking
  - https://todoist.com/productivity-methods/pomodoro-technique
  - https://news.illinois.edu/research-too-much-too-little-noise-turns-off-consumers-creativity/
  - https://www.makeuseof.com/best-tips-tools-working-from-coffee-shop/
- Matices: el estudio del ruido (Mehta, 70 dB frente a 85 dB) se presenta como experimento de laboratorio sobre tareas creativas, no como algo medido en un café. La única cita es la de Mehta, traducida. Datos del café tomados del sitio: horario, dirección, WiFi, mesas, parqueadero cercano, Combo AM y brunch privados con proyector.

## 4. Los 5 beneficios del matcha que tal vez no conocías
- Archivo: `blog-beneficios-del-matcha.html`, 545 palabras, 3 min, Febrero 2025.
- Fuentes:
  - https://www.health.harvard.edu/nutrition/matcha-a-look-at-possible-health-benefits (redirige a harvardhealth.org; el contenido leído es el de Harvard Health Publishing)
  - https://health.clevelandclinic.org/matcha-health-benefits
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC9792400/ (Sokary et al., 2022)
- Matices: todo va en condicional y con su fuente, y lleva el aviso de que no es consejo médico. El efecto de las catequinas sobre la presión arterial y el LDL se presenta como del té verde en general. Los efectos sobre metabolismo y peso se presentan como observados solo en animales. No se incluyó nada sobre cáncer ni pérdida de peso. **La tarjeta de blog.html promete "energía sostenida sin el bajón del café"; ninguna fuente lo respalda y el artículo no lo repite.**

## 5. ¿Qué hace especial a un buen croissant? Lo que debes buscar
- Archivo: `blog-buen-croissant.html`, 774 palabras, 4 min, Enero 2025.
- Fuentes:
  - https://www.kingarthurbaking.com/blog/2021/10/19/fewer-folds-makes-better-croissants
  - https://www.aol.com/spot-bad-croissant-according-french-101500963.html (artículo de Simply Recipes con Dominique Ansel, reproducido en AOL; MasterClass devolvió 403)
  - https://www.france.fr/en/article/croissants-france-favorite-snack/
- Matices: no se dice que NY Workcafe hornee sus croissants. Quité dos ideas sin fuente: que un buen croissant "pesa poco" y que se recupera recalentándolo. La historia del kipfel se presenta como leyenda, igual que en la fuente.

## 6. Cómo hacer de tu próximo evento algo memorable
- Archivo: `blog-eventos-memorables.html`, 918 palabras, 5 min, Diciembre 2024.
- Fuentes:
  - https://www.tagvenue.com/blog/event-planning-checklist/
  - https://thedecisionlab.com/biases/peak-end-rule
  - https://blog.hubspot.com/marketing/creating-memorable-events-culturecon-founder
- Matices: el estudio del agua fría de 1993 se resume sin cifras de temperatura, porque la fuente era confusa en ese punto. Los datos de los paquetes, la capacidad, el anticipo y la antelación son los de brunch-privados.html.

## 7. Chai Latte: La bebida que conquistó el mundo desde India
- Archivo: `blog-chai-latte.html`, 730 palabras, 4 min, Noviembre 2024.
- Fuentes:
  - https://www.dishoom.com/digests/chai/
  - https://www.thetakeout.com/1723117/chai-latte-america-history/
  - https://thebetterindia.com/78265/chai-tea-history-india
- Matices: no aparece la cifra popular de "5.000 años" (está en disputa). El chai de NY Workcafe se describe solo como "té negro con canela y cardamomo", tal como dice la carta. **La tarjeta de blog.html nombra además clavo, jengibre y pimienta negra; la carta no los menciona.**

## Pendiente para el dueño (primera versión, ya resuelto en la revisión)
- La fecha del destacado y las entradillas de cold brew, matcha y chai se resolvieron más abajo.

## Revisión (29 de noviembre de 2026, tras la revisión contra las fuentes)

**Fechas.** Las fechas de las tarjetas viejas (nov. 2024 a abr. 2025) nunca fueron publicaciones reales, y el artículo del espresso cita una fuente de septiembre de 2026. Decisión: los 7 artículos se publican ahora. `datePublished`, `article:published_time`, `<time datetime="2026-11-29">` y las fechas visibles en blog.html y en los artículos dicen "Noviembre 2026". El test `contenido.spec.js` › "el blog conserva sus artículos" ya no exige las fechas del sitio viejo; ahora comprueba "Noviembre 2026" en las 6 tarjetas.

**Entradillas de las tarjetas en blog.html** (el head sigue idéntico byte a byte), reemplazadas por textos fieles a cada artículo. Esto resuelve los problemas señalados arriba: cold brew ("más cafeína, menos acidez", "cómo lo preparamos"), matcha ("energía sostenida sin el bajón") y chai (clavo, jengibre, pimienta). En el destacado y en la entradilla del artículo ya no aparecen "nuestro grano" ni "mayores productores".

**Pasajes reescritos para no seguir una sola fuente en orden ni casi con sus palabras:**
- Espresso: la sección de regiones se rearmó alrededor de la idea de que la diversidad de alturas, suelos y lluvias cambia la taza, con muchas menos cifras. Se quitaron el orden de Huila, Antioquia, Tolima y Cauca, los suelos volcánicos del Huila, la Sierra Nevada y el Paisaje Cultural, el dato de catar cerca de la cosecha y la frase de que los perfiles regionales "funcionan bien" en espresso. Volví a leer la cita de Gamboa en PDG; el original dice "Colombia can feel like many coffee origins within one country" y ahora va traducida fielmente: "puede sentirse como muchos orígenes de café dentro de un solo país". Lo de las competencias y los precios ahora sigue lo que dice la nota ("a very visible economic reward for quality"), parafraseado.
- Cold brew: el marco pasa a ser "cinco cosas que conviene saber", con tres razones y dos ideas para matizar. Las dos ideas pasaron a ser las secciones 4 ("No es mucho menos ácido") y 5 ("No siempre tiene más cafeína"), y se eliminó la antigua razón 5 sobre el hielo que se derrite. La receta de ATK quedó en una instrucción genérica, sin la sal, sin revolver a los diez minutos y sin "12 a 72 horas". La lista de factores de Healthline quedó en una frase con dos factores. El título y el h1 no cambiaron.
- Trabajar: las listas de pasos de Todoist (bloques y Pomodoro) se juntaron en una sola sección con un punto propio: en un café lo que cuesta es retomar el tema después de cada interrupción. Se quitaron "cinco minutos", agrupar tareas atribuido a Todoist o Newport y los temas por día. Lo del ruido de fondo ahora "podría ayudar a explicar".
- Matcha: "menos nerviosismo" pasó a "calma y concentración", con "la evidencia es limitada".
- Croissant: de King Arthur queda un solo dato (menos dobleces, miga más abierta). Se quitaron 163 y 25 capas, "textura de pan", "un doblez casi triplica", la Coupe du Monde y la miga "como pan de molde". Los descriptores de Ansel se cambiaron por una lista propia de cuatro puntos, y lo de Ansel ahora dice "según Simply Recipes". Se quitaron "si no deja rastro…" y un párrafo que repetía cosas.
- Eventos: los consejos de Ellis quedaron en una sola sección, con tres de ellos (recorrido del invitado, comodidad, que cada persona se sienta tenida en cuenta) y ejemplos propios.
- Chai: lo de The Takeout se corrigió. Los estadounidenses conocieron en India *el chai*, no el chai latte, y las marcas popularizaron después una versión occidental. La comparación entre masala chai y chai latte está reescrita, sin lista. Se eliminaron los párrafos de The Better India sobre la leche, la hora del té, la *assamica* y el CTC. Los trucos de Dishoom quedaron en dos líneas.

**Palabras y tiempo de lectura actuales (a unas 200 palabras por minuto):** espresso 838 → 4 min; cold brew 553 → 3 min; trabajar 804 → 4 min; matcha 550 → 3 min; croissant 600 → 3 min; eventos 824 → 4 min; chai 566 → 3 min. Las tarjetas muestran los mismos minutos (un test lo comprueba).

**Tests añadidos:** `datePublished` y `<time>` iguales a 2026-11-29; fecha y minutos de cada tarjeta iguales a los del artículo.

Ya no hay pendientes de fechas ni de entradillas para el dueño.
