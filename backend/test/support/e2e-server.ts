/**
 * API server for Playwright: real app and real PostgreSQL, with the local auth stand-in
 * instead of Supabase. Lives under test/ so it can never ship in a production build.
 */
import { MockPaymentGateway } from '../../src/modules/payments/mock-gateway.js';
import pg from 'pg';
import { pino } from 'pino';
import { seedEvents } from '../../scripts/seed-data.js';
import { createApp } from '../../src/app.js';
import { createDatabase } from '../../src/db/client.js';
import { events } from '../../src/db/schema.js';
import { DEMO } from '../../src/modules/auth/demo.js';
import { createSupabaseTokenVerifier } from '../../src/modules/auth/token-verifier.js';
import { appUrl, resetDatabase } from './database.js';
import { LocalAuthProvider, TEST_JWT_SECRET, TEST_SUPABASE_URL } from './local-auth-provider.js';

// Ports can be moved (E2E_API_PORT, E2E_WEB_PORT) so the suite can run next to a dev server.
const apiPort = Number(process.env.E2E_API_PORT ?? 4000);
const webPort = Number(process.env.E2E_WEB_PORT ?? 5173);

const url =
  process.env.E2E_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/tickets_e2e';
await resetDatabase(url);

const owner = new pg.Pool({ connectionString: url, max: 4 });
const authProvider = new LocalAuthProvider(owner);

await authProvider.signUp({
  name: 'Asha Admin',
  email: 'admin@example.test',
  password: 'e2e-admin-pass',
});
await owner.query("UPDATE profiles SET role = 'admin' WHERE email = 'admin@example.test'");

// The one-click demo, as scripts/demo-setup.ts makes it in Supabase.
const demoPassword = 'e2e-demo-password';
for (const { email, name } of Object.values(DEMO)) {
  await authProvider.signUp({ name, email, password: demoPassword });
}
await owner.query("UPDATE profiles SET role = 'admin' WHERE email = $1", [DEMO.admin.email]);

const { db } = createDatabase(appUrl(url));
await db.insert(events).values(seedEvents());

createApp({
  db,
  payments: new MockPaymentGateway(),
  authProvider,
  demoPassword,
  tokenVerifier: createSupabaseTokenVerifier({
    supabaseUrl: TEST_SUPABASE_URL,
    jwtSecret: TEST_JWT_SECRET,
  }),
  logger: pino({ level: 'warn' }),
  corsOrigins: [`http://localhost:${webPort}`],
  rateLimits: { general: 100_000, auth: 100_000 },
}).listen(apiPort, () => console.log(`E2E API on http://localhost:${apiPort}`));
