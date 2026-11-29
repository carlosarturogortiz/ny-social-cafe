import { defineConfig, devices } from '@playwright/test';

export const NUEVO = 'http://127.0.0.1:8080';
export const VIEJO = 'http://127.0.0.1:8081';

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
  webServer: [
    { command: 'npx http-server ny-workcafe -p 8080 -c-1 -s', url: NUEVO, reuseExistingServer: false },
    { command: 'npx http-server ny-workcafe-respaldo-2026-11-28 -p 8081 -c-1 -s', url: VIEJO, reuseExistingServer: false },
  ],
});
