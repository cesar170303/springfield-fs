import { defineConfig } from '@playwright/test'

// E2E contra el Supabase LOCAL (npm run db:start y npm run db:reset antes). Nunca toca la nube: la URL y las claves
// salen de `supabase status` (scripts/dev-local.mjs y e2e/global-setup.js).
const PORT = 5177

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.js',
  // El recorrido comparte la base de datos: un solo worker y en orden.
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // El Chrome instalado: no se descarga ningún navegador.
    channel: 'chrome',
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node scripts/dev-local.mjs',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
