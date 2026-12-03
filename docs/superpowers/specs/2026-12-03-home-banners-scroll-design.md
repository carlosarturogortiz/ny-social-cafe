# Home: animación continua con el scroll a través de banners — diseño

Fecha: 2026-12-03 · Página: `ny-workcafe/index.html` (solo la home) · Reemplaza: el hook de reproducción automática
de `2026-12-02-latte-autoplay-design.md` y `2026-12-03-latte-maquina-design.md`.

## Qué pide el dueño y por qué

El dueño compartió un video de referencia (sitio de café "Velvet", contenido de IA de @enkywebstudio) y pidió que la
home **luzca muy similar: esa paleta, una animación muy parecida, y que la animación continúe mientras baja,
encontrando banners horizontales con nuestra información**. Señaló en especial que **los hielos caen con naturalidad**
y que **la animación dura varios banners**. Alcance elegido por el dueño: **solo la home**.

Referencia (descrita, no copiada): fondo crema cálido, botones y títulos café oscuro, acentos caramelo; títulos serif
grandes en mayúsculas con un "kicker" pequeño numerado encima ("01 · …"); tres franjas horizontales numeradas; una sola
animación guiada por el scroll que las atraviesa: vaso de latte flotando con hielos cayendo → el café se derrama en un
chorro → se enrosca con la leche en una espiral con hielos girando → termina salpicando dentro de un vaso con logo.

## Metas

- Una animación **continua y guiada por el scroll** (avanza y retrocede con el dedo/rueda) que atraviesa **4 banners**.
- **Hielos con física real** (caen con peso, chocan y rebotan), café y leche líquidos creíbles: calidad de anuncio.
- La estética de la referencia adaptada a la marca NY Workcafe: vaso con sticker NY, la máquina Nuova Simonelli real,
  textos y datos del café. **No se copia** el nombre, logo, textos ni imágenes del sitio de referencia.

## No metas

- No cambian las otras páginas (salvo que compartan tokens; la paleta del sitio ya es crema/oscuro).
- No cambian precios, productos, carrito ni el mensaje de WhatsApp.

## Anti-metas

- Que la home cargue lento (LCP > 2,5 s en el perfil estricto) o se mueva el layout (CLS > 0,1).
- Que el scroll se sienta "secuestrado" o que no se pueda llegar al resto de la home.
- Hielos o líquido que se vean de plástico.

## Enfoques

| | Enfoque | Gana | Pierde |
|---|---|---|---|
| **1 (elegido — decisión de Claude; el dueño delegó el cómo)** | Secuencia de fotogramas de Blender (≈ 200–240) dibujada en `<canvas>` fijo detrás de los banners, avanzando con el scroll; carga progresiva | Fiel al video, suave en ambos sentidos, fotográfico, física real, US$ 0 | Más peso que un video; requiere carga por etapas |
| 2 | Un `<video>` cuyo `currentTime` sigue al scroll | Ligero | Se traba al adelantar/retroceder en iPhone/Safari |
| 3 | 3D en tiempo real (Three.js) | Interactivo | Vidrio, hielo y líquido mucho menos reales; lento en celulares modestos |

## Diseño

### Historia y banners (aprobados por el dueño)

| Banner | Texto | Animación detrás |
|---|---|---|
| **01 · El ritual** | h1 actual "Café estilo New York en Manizales" + Ver la carta / Pedir por WhatsApp | Plano cerrado del grupo de la máquina: solo el portafiltro (maneral) con sus dos boquillas, del que caen dos chorros al vaso NY; los hielos caen y rebotan |
| **02 · Café y leche** | "Café y leche, sin prisa." + texto breve de las bebidas (del sitio actual) | El café se derrama y se enrosca con la leche en una espiral, hielos girando alrededor |
| **03 · El espacio** | Trabaja, reúnete, quédate: WiFi, brunch privados, horario 7:30 a.m. (datos existentes del sitio) | La espiral cae y salpica dentro del vaso con el logo NY |
| **04 · Latte Frío** | Precios P/M/G + "Agregar al pedido" (mismos controles `.add` de hoy) | Los tres vasos P·M·G se alinean y cae un pitillo verde dentro de cada uno |

Después del banner 04 la home sigue como hoy (el resto de secciones).

### Visual

Fondo crema cálido (afinar `--c-crema`/`--c-latte` hacia el crema de la referencia, AA garantizado), títulos serif
grandes en mayúsculas con kicker numerado ("01 · EL RITUAL"), botones café oscuro redondeados, acentos caramelo.
Tipografías del sitio (Instrument Serif / Sans) salvo que el constructor proponga y el dueño apruebe otra.

### Comportamiento

- La animación ocupa un escenario fijo (`position: sticky`) a pantalla completa; los banners pasan por encima en su
  propio carril (texto a un lado, la animación visible al otro), y el fotograma depende de la posición del scroll en
  todo el tramo de los 4 banners. Sin bloqueo del scroll: el usuario baja a su ritmo.
- Desktop 16:9; celular vertical (encuadre propio renderizado en Blender, no un recorte), banners con texto sobre un
  velo crema donde haga falta para AA.
- **Carga**: el primer fotograma es la imagen LCP (`fetchpriority="high"`); los demás se cargan tras `load`, primero
  uno de cada 4 y luego el resto (la animación funciona desde el inicio, más fluida a medida que llegan). Presupuesto:
  ≤ 4 MB desktop y ≤ 2,5 MB móvil en total.
- **Reduced motion / sin JS**: sin animación; cada banner muestra un fotograma fijo representativo de su tramo.
- Accesibilidad: textos reales en HTML (no en el canvas), escenario `aria-hidden`, foco y teclado normales.

### La máquina (pedido del dueño)

**No se ve la máquina completa**: solo un plano cerrado de la parte de donde sale el café — el grupo con el
**portafiltro (maneral)** y sus dos boquillas, entrando desde arriba del encuadre — con los dos chorros cayendo al vaso.
Mismo modelo y materiales de la Nuova Simonelli ya modelada (acero, mango negro).

### El vaso (pedido del dueño)

**Vaso de vidrio como el de la referencia**: vaso de vidrio transparente y grueso (tipo highball / vaso recto
ligeramente cónico), con **gotas de condensación** por fuera, el latte en capas visible a través del vidrio y el
logo NY Workcafe aplicado en el vidrio (serigrafía/sticker). Por ahora es **solo para la animación** de la home (incluye los tres
vasos del final); el resto del sitio, incluida la carta (vitrina), conserva sus vasos ya aprobados.

### Producción (Blender, US$ 0)

Una escena nueva basada en `tools/blender/latte.py` (vaso, sticker, crema, luces, máquina) con: simulación de cuerpos
rígidos para los hielos (cubos irregulares ya aprobados), líquido (Mantaflow o mallas animadas/ribbon) para el chorro,
la espiral y la salpicadura, y los tres vasos con pitillos del final. Render de ambos encuadres.

### Puntos de control del dueño

1. **Animatic** (render rápido de baja calidad de toda la secuencia, desktop) antes de los renders finales.
2. **Secuencia final** (video de revisión) antes de integrarla.
3. **Home en local** (desktop y celular) antes de integrar a main.

## Decisiones de Claude tras la revisión del constructor

- **Presupuesto de peso**: solo la secuencia de fotogramas, total transferido en todo el recorrido: ≤ 4 MB escritorio
  (≈ 1280×720) y ≤ 2,5 MB móvil (≈ 720×1080 vertical). La primera pasada (1 de cada 4 fotogramas) ≤ 1 MB, para que
  la animación funcione en cuanto carga. Si el vidrio/hielo no aguanta la compresión dentro del presupuesto, se reporta
  con muestras antes de subirlo.
- **El hook actual se retira**: `latte-autoplay.js`, los MP4, los pósters K0/K5 y su CSS salen del sitio (quedan en git);
  la suite `latte.spec.js` se reemplaza por una nueva para los banners. El banner 04 usa los controles estándar `.add`
  de la carta (P/M/G + "Agregar", mismo carrito). CLAUDE.md se actualiza.
- **LCP**: un `<img>` del fotograma 0 (portafiltro + vaso de vidrio) con `fetchpriority="high"` queda bajo el `<canvas>`
  (mismos píxeles); el canvas lo cubre cuando está listo. LCP ≤ 2,5 s y CLS ≤ 0,1 siguen siendo obligatorios.
- **Scroll**: cada banner mide ≈ 100svh; el fotograma se calcula de la posición real del scroll (`scrollY` leído en
  rAF), con tramos por banner y una pausa corta cuando el texto de cada banner está centrado. Funciona con o sin Lenis.
- **Celular**: secuencia vertical propia (misma historia, puede tener menos fotogramas); el texto de cada banner va en
  el tercio inferior sobre un velo crema (AA). Se acepta el segundo render.
- **Líquido**: si la simulación de fluidos no convence o es muy lenta, se aceptan mallas animadas/cintas modeladas para
  el chorro, la espiral y la salpicadura. Los **hielos sí deben ser física de cuerpos rígidos** (punto explícito del
  dueño). Tope orientativo: 3 min por fotograma final en el M3.
- **Banner 04**: tres vasos de vidrio nuevos P/M/G (escala 0,78 / 0,885 / 1,0) con pitillo verde dentro de cada uno.
- **Paleta**: el crema nuevo se aplica solo en la home (tokens con alcance de página); las demás páginas no cambian.

## Queda al constructor

Número exacto de fotogramas, formato (WebP/AVIF), técnica de líquido en Blender, curvas de scroll por banner,
el ancho de los carriles de texto, y el detalle de la carga progresiva — dentro de los presupuestos de arriba.
