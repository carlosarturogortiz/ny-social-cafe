// Fallback de codificación webp (ffmpeg local no trae libwebp): node png2webp.cjs <entrada.png> <salida.webp> [calidad 0-100]
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [, , entrada, salida, q = '78'] = process.argv;
  const b64 = fs.readFileSync(entrada).toString('base64');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const data = await page.evaluate(async ([b64, q]) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', q / 100));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  }, [b64, Number(q)]);
  fs.writeFileSync(salida, Buffer.from(data, 'base64'));
  await browser.close();
})();
