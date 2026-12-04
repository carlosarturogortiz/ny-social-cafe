import { defineConfig, devices } from '@playwright/test';
import { NUEVO, VIEJO } from './tests/paginas.js';

// webkit solo se incluye al pedirlo con --project webkit (o --project=webkit).
// Los workers heredan el entorno pero no los argumentos, por eso se fija NYW_WEBKIT en el proceso principal.
if (process.argv.some((a, i, v) => a === '--project=webkit' || (a === '--project' && v[i + 1] === 'webkit'))) process.env.NYW_WEBKIT = '1';
const conWebkit = process.env.NYW_WEBKIT === '1';

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.js',
  reporter: 'list',
  use: { baseURL: NUEVO },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    {
      name: 'movil',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 } } },
    ...(conWebkit
      ? [{ name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } }]
      : []),
  ],
  // Fuera de CI se reutiliza un servidor ya abierto (p. ej. la vista previa de .claude/launch.json en :8080).
  webServer: [
    { command: `npx http-server ny-workcafe -p ${new URL(NUEVO).port} -c-1 -s`, url: NUEVO, reuseExistingServer: !process.env.CI },
    { command: `npx http-server ny-workcafe-respaldo-2026-11-28 -p ${new URL(VIEJO).port} -c-1 -s`, url: VIEJO, reuseExistingServer: !process.env.CI },
  ],
});
