import base from './playwright.config';

const webPort = Number(process.env.E2E_WEB_PORT ?? 5173);
const apiPort = Number(process.env.E2E_API_PORT ?? 4000);

/**
 * `npx playwright test -c screenshots.config.ts` regenerates docs/screenshots.
 * The pictures come from a production build, so they show the real fonts (the dev server drops
 * them when the project folder name contains an apostrophe).
 */
export default {
  ...base,
  testDir: './screenshots',
  webServer: [
    (base.webServer as unknown[])[0],
    {
      command: `npm run build && npm run preview -- --port ${webPort} --strictPort`,
      cwd: '../frontend',
      url: `http://localhost:${webPort}`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: { VITE_API_URL: `http://localhost:${apiPort}` },
    },
  ],
};
