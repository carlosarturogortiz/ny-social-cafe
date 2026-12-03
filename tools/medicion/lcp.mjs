// Mide LCP y CLS de la home con el perfil estricto de la verificación (ver README.md).
//   node tools/medicion/lcp.mjs [url] [cargas]      (por defecto http://localhost:8080/ y 3)
//   FUENTES=1 node tools/medicion/lcp.mjs           (además, lista los elementos que mueven el CLS)
import { chromium, devices } from 'playwright';

const url = process.argv[2] || 'http://localhost:8080/';
const cargas = Number(process.argv[3]) || 3;
const fuentes = process.env.FUENTES === '1';
const b = await chromium.launch();

async function run(nombre, opciones) {
  const res = [];
  for (let i = 0; i < cargas; i++) {
    const ctx = await b.newContext(opciones);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.44 * 1024 * 1024) / 8, uploadThroughput: (0.75 * 1024 * 1024) / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    await page.addInitScript(() => {
      window.__lcp = 0; window.__el = ''; window.__cls = 0; window.__src = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__lcp = e.startTime; window.__el = (e.element && (e.element.currentSrc || e.element.tagName)) || ''; } }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) {
          if (e.hadRecentInput) continue;
          window.__cls += e.value;
          window.__src.push(...(e.sources || []).map((s) => [e.value.toFixed(4), s.node && (s.node.className || s.node.nodeName)]));
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(6000); // tras el load: que el CLS incluya la carga del vídeo del hook (sin gesto de scroll: se queda en inicio)
    const r = await page.evaluate(() => ({ lcp: Math.round(window.__lcp), el: window.__el.split('/').pop(), cls: +window.__cls.toFixed(3), fuentes: window.__src }));
    // Peticiones a cada MP4 del hook (con 0 gestos de scroll el vídeo solo se precarga; Safari/Chromium pueden partirlo).
    r.mp4Escritorio = pedidos.filter((u) => /latte-escritorio\.mp4/.test(u)).length;
    r.mp4Movil = pedidos.filter((u) => /latte-movil\.mp4/.test(u)).length;
    if (!fuentes) delete r.fuentes;
    res.push(r);
    await ctx.close();
  }
  console.log(nombre, JSON.stringify(res));
  const lcps = res.map((r) => r.lcp).sort((a, c) => a - c);
  console.log(`  mediana LCP ${(lcps[Math.floor(lcps.length / 2)] / 1000).toFixed(2)} s, CLS máx. ${Math.max(...res.map((r) => r.cls))}`);
}

await run('movil', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
await run('escritorio', { viewport: { width: 1440, height: 900 } });
await b.close();
