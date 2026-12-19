# Test report

Run on 20 December 2026 on `7c58922` (branch `fix/cache-and-docs`, not merged), with Windows 11,
Node 26, PostgreSQL 16 in Docker and Playwright Chromium. Supabase and Groq were **not** involved in the automated tests; see
[testing.md](testing.md) for the stand-ins.

| Check                          | Command                | Result               |
| ------------------------------ | ---------------------- | -------------------- |
| Formatting                     | `npm run format:check` | Pass                 |
| Lint                           | `npm run lint`         | Pass                 |
| Type check                     | `npm run typecheck`    | Pass                 |
| Backend unit and API tests     | `npm test -w backend`  | 657 passed, 0 failed |
| Frontend component tests       | `npm test -w frontend` | 537 passed, 0 failed |
| End-to-end journeys (Chromium) | `npm run test:e2e`     | 5 passed, 0 failed   |

The production build, dependency audit and Docker images were last checked on `5628fc6` (main), where
they passed. This commit has not been pushed, so GitHub Actions has not run on it.

## Known limitations

- The frontend suite is timing-sensitive: a few typing-heavy tests failed intermittently when every
  file ran in parallel on a busy machine. Timeouts were raised (`d5188cb`); under deliberately
  extreme load one failure in five runs was still seen.
- Not run: automated tests against a live Supabase project or the real Groq API (use
  `npm run ai:check`).
- See [tdd-progress.md](tdd-progress.md) for which tests were written first and which were not.

## Checks on the tests themselves

From the initial generation and not repeated since: with the event row lock removed from the code,
the "never oversells" test failed, then passed once the lock was restored.
