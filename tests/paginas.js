export const NUEVO = 'http://127.0.0.1:8080';
export const VIEJO = 'http://127.0.0.1:8081';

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
  return decodeURIComponent(new URL(url).searchParams.get('text') ?? '');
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
