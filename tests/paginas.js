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
