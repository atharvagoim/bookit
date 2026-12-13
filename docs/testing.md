# Testing

## Database

Backend and end-to-end tests need a **local** PostgreSQL 16. The suites **drop and recreate** the
schema, and refuse to run unless the host is `localhost` and the database name ends in `_test` or
`_e2e`. Do not point them at Supabase.

```bash
docker compose up -d --wait      # creates tickets_test and tickets_e2e
```

Without Docker, create those two databases in any local PostgreSQL and set `TEST_DATABASE_URL` and
`E2E_DATABASE_URL` in the shell (the test runners do not read `.env`). The user needs `CREATEROLE`.

## Commands (from the project root)

```bash
npm test                # backend (Vitest + Supertest) and frontend (Testing Library)
npm run test:coverage   # same, with HTML reports in backend/coverage and frontend/coverage
npx playwright install chromium   # once
npm run test:e2e        # report: e2e/playwright-report

# Next to a running dev server (which holds ports 4000 and 5173), move the e2e ports:
E2E_API_PORT=4100 E2E_WEB_PORT=5273 npm run test:e2e   # PowerShell: $env:E2E_API_PORT=4100; ...
```

To regenerate screenshots: `cd e2e && npx playwright test -c screenshots.config.ts`.

## What stands in for Supabase

Tests run the real application, real migrations and the real token verifier (HS256 mode). Two
things are substituted: `test/support/auth-stub.sql` provides `auth.users`, `auth.uid()` and the
`anon`/`authenticated` roles, and `LocalAuthProvider` replaces the Supabase sign-up and sign-in
calls. `SupabaseAuthProvider` is unit tested against a fake client.

**Not covered:** a live Supabase project, JWKS (asymmetric) verification, and hosted deployment.

## Test report

See [test-report.md](test-report.md). Update it from real runs only.

## Working test-first from here

1. Red: write one failing test, run it, commit it (`test: ...`).
2. Green: the smallest change that passes, commit (`feat: ...` or `fix: ...`).
3. Refactor with tests green, commit (`refactor: ...`).

For AI-assisted commits, describe the help in the body and end with a co-author trailer, for example:

```
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

Earlier commits use `AI@users.noreply.github.com`, which GitHub links to an unrelated person (see the README).

### Built this way so far

The 10-ticket booking limit, the Groq integration and the six AI features were added test-first
with AI assistance, in `test:`, `feat:` and `refactor:` commits. The original application and some
later regression tests were not. [tdd-progress.md](tdd-progress.md) lists each cycle with its commit
hashes and says plainly which tests were written after the code.

## Testing the AI features

- Backend tests give the app a **fake `LlmProvider`**, so no network call and no key is needed. They
  check what is sent to the model (no customer details, fenced untrusted text), what comes back
  (validated, bad output becomes a 502) and the HTTP behaviour against real PostgreSQL.
- `GroqProvider` itself is tested with a fake `fetch`: request shape, error mapping, timeouts, and
  that the key never appears in an error.
- `npm run ai:check -w backend` is the **live** check. It reads `GROQ_API_KEY` from `backend/.env`,
  sends two tiny prompts and prints PASS or FAIL only. It prints SKIPPED without a key. It is not
  part of `npm test`, so tests never spend API credit.
- Model quality (good descriptions, correct dates, useful recommendations) is **not** covered by
  automated tests. Try the features by hand with a real key.
