import { defineConfig, devices } from '@playwright/test';

const apiPort = Number(process.env.E2E_API_PORT ?? 4000);
const webPort = Number(process.env.E2E_WEB_PORT ?? 5173);

export default defineConfig({
  testDir: './tests',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  // On GitHub, also say which journey failed in the run's annotations.
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ...(process.env.CI ? [['github'] as const] : []),
  ],
  use: { baseURL: `http://localhost:${webPort}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
  // Both servers start fresh: the API one resets and seeds the _e2e database.
  webServer: [
    {
      command: 'npx tsx test/support/e2e-server.ts',
      env: { E2E_API_PORT: String(apiPort), E2E_WEB_PORT: String(webPort) },
      cwd: '../backend',
      url: `http://localhost:${apiPort}/health`,
      reuseExistingServer: false,
    },
    {
      command: `npm run dev -- --port ${webPort}`,
      cwd: '../frontend',
      url: `http://localhost:${webPort}`,
      reuseExistingServer: false,
      env: { VITE_API_URL: `http://localhost:${apiPort}` },
    },
  ],
});
