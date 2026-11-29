# Blog: los 7 artículos (29 de noviembre de 2026)

Una página por artículo en `ny-workcafe/blog-<slug>.html` (plana, junto a las demás páginas, para que las rutas relativas de assets, header y footer sigan funcionando). Plantilla: hero `.cat-hero--articulo` con la foto de la tarjeta del blog, `<article>` con h1 y h2, fecha en `<time>`, tiempo de lectura, lista "Fuentes" y "Consultado en noviembre de 2026". Cada página tiene su propio title, meta description, canonical, og:* y JSON-LD `Article`. blog.html: enlace "Leer" en las 7 tarjetas (el head no cambió). sitemap.xml: 7 URLs nuevas. Tests: `tests/blog.spec.js` (más `ARTICULOS` en `tests/paginas.js`).

El recuento de palabras es del cuerpo más la entradilla, sin la lista de fuentes. A 200 palabras por minuto, los de 4 minutos quedan algo cortos (730 a 775 palabras). Todos los precios citados coinciden con la carta (el test lo comprueba contra `tests/fixtures/catalogo.json`).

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

## Pendiente para el dueño
- Confirmar la fecha del artículo destacado (Mayo 2025 es una suposición).
- Revisar las entradillas de las tarjetas de cold brew, matcha y chai en blog.html. No las cambié porque el encargo era dejar blog.html igual salvo los enlaces "Leer".
