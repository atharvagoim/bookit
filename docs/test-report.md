# Test report

Run on 13 December 2026, before merging `6b86aec` into `main` (Windows 11, Node 26, PostgreSQL 16
in Docker, Playwright Chromium). Supabase and Groq were **not** involved in the automated tests; see
[testing.md](testing.md) for the stand-ins.

| Check                          | Command                | Result               |
| ------------------------------ | ---------------------- | -------------------- |
| Formatting                     | `npm run format:check` | Pass                 |
| Lint                           | `npm run lint`         | Pass                 |
| Type check                     | `npm run typecheck`    | Pass                 |
| Backend unit and API tests     | `npm test -w backend`  | 524 passed, 0 failed |
| Frontend component tests       | `npm test -w frontend` | 396 passed, 0 failed |
| End-to-end journeys (Chromium) | `npm run test:e2e`     | 4 passed, 0 failed   |
| Production build               | `npm run build`        | Pass                 |
| Production dependency audit    | `npm run audit`        | 0 vulnerabilities    |
| API and web Docker images      | `docker build`         | Both build           |

GitHub Actions passed for the same commit
([run](https://github.com/atharvagoim/event-tickets/actions/runs/49049875067)). Coverage was not
re-measured for this report; CI produces it as an artifact.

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
