// Orígenes de los dos servidores; playwright.config.js los importa de aquí (una sola definición).
// Por defecto :8080 (sitio nuevo) y :8081 (respaldo). Para probar otra copia del repo (p. ej. un worktree) mientras
// la vista previa ocupa esos puertos: NYW_NUEVO=http://127.0.0.1:8095 NYW_VIEJO=http://127.0.0.1:8096 npx playwright test
export const NUEVO = process.env.NYW_NUEVO || 'http://127.0.0.1:8080';
export const VIEJO = process.env.NYW_VIEJO || 'http://127.0.0.1:8081';

export const PAGINAS = [
  'index.html',
  'bebidas-calientes.html',
  'bebidas-frias.html',
  'bebidas-saludables.html',
  'blog.html',
  'brunch-privados.html',
  'brunch.html',
  'jugos-naturales.html',
  'nosotros.html',
  'panaderia.html',
  'reposteria.html',
  'sodas-saborizadas.html',
];

// Páginas nuevas, que no existían en el sitio viejo (no se comparan con él). carta.html: la carta (2026-12-14), a la que
// lleva "Carta" del header; recomendados de la casa y las ocho secciones (tests/carta-pagina.spec.js).
export const NUEVAS = ['carta.html'];

// Los 7 artículos del blog (noviembre de 2026). No forman parte de PAGINAS: no existían en el sitio viejo.
export const ARTICULOS = [
  { archivo: 'blog-espresso-colombiano.html', titulo: '¿Por qué el espresso colombiano es diferente al resto del mundo?' },
  { archivo: 'blog-cold-brew.html', titulo: '5 razones para elegir cold brew sobre el café regular' },
  { archivo: 'blog-trabajar-desde-un-cafe.html', titulo: 'Cómo organizar tu día cuando trabajas desde un café' },
  { archivo: 'blog-beneficios-del-matcha.html', titulo: 'Los 5 beneficios del matcha que tal vez no conocías' },
  { archivo: 'blog-buen-croissant.html', titulo: '¿Qué hace especial a un buen croissant? Lo que debes buscar' },
  { archivo: 'blog-eventos-memorables.html', titulo: 'Cómo hacer de tu próximo evento algo memorable' },
  { archivo: 'blog-chai-latte.html', titulo: 'Chai Latte: La bebida que conquistó el mundo desde India' },
];

// Dispara NYWCart.checkout() con window.open interceptado y devuelve el mensaje decodificado.
export async function mensajeWhatsApp(page) {
  const url = await page.evaluate(() => {
    let capturada = null;
    const original = window.open;
    window.open = (u) => { capturada = u; return null; };
    try { NYWCart.checkout(); } finally { window.open = original; }
    return capturada;
  });
  if (!url) throw new Error('checkout no llamó a window.open');
  // searchParams.get ya decodifica: un segundo decodeURIComponent rompería un "%" del texto.
  return new URL(url).searchParams.get('text') ?? '';
}

// Expande cada control .add de la página en sus pares [nombre, precio] (uno por talla),
// sin duplicados y con el mismo orden que tests/fixtures/catalogo.json.
export async function paresDePagina(page) {
  const crudos = await page.$$eval('.add', (els) =>
    els.flatMap((el) => {
      const producto = el.dataset.product;
      if (el.dataset.sizes) {
        return Object.entries(JSON.parse(el.dataset.sizes)).map(([talla, precio]) => [`${producto} (${talla})`, Number(precio)]);
      }
      return [[producto, Number(el.dataset.price)]];
    }));
  const vistos = new Map(crudos.map((p) => [`${p[0]}\u0000${p[1]}`, p]));
  return [...vistos.values()].sort((a, b) => a[0].localeCompare(b[0], 'es') || a[1] - b[1]);
}
