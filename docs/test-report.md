# Test report

Run on 12 December 2026 (updated after the Bookit top-bar change) in the project working tree (Windows 11, Node 26, PostgreSQL 16 in Docker,
Playwright Chromium). Supabase and Groq were **not** involved in the automated tests; see
[testing.md](testing.md) for the stand-ins. This replaces the earlier report from the initial
generation, whose figures are no longer current.

| Check                          | Command                 | Result                               |
| ------------------------------ | ----------------------- | ------------------------------------ |
| Formatting                     | `npm run format:check`  | Pass                                 |
| Lint                           | `npm run lint`          | Pass                                 |
| Type check                     | `npm run typecheck`     | Pass                                 |
| Backend unit and API tests     | `npm run test:coverage` | 359 passed, 0 failed (26 files)      |
| Frontend component tests       | `npm run test:coverage` | 147 passed, 0 failed (19 files)      |
| End-to-end journeys (Chromium) | `npm run test:e2e`      | 3 passed, 0 failed (3 runs in a row) |
| Production build               | `npm run build`         | Pass                                 |
| Production dependency audit    | `npm run audit`         | 0 vulnerabilities                    |

## Coverage

The coverage figures were measured before the poster cards, photos and banner changes.

|          | Statements | Branches | Functions | Lines  |
| -------- | ---------- | -------- | --------- | ------ |
| Backend  | 96.51%     | 90.58%   | 96.81%    | 98.27% |
| Frontend | 91.90%     | 86.94%   | 89.58%    | 93.79% |

## Known limitations

- The frontend suite is timing-sensitive: a few typing-heavy tests failed intermittently when every
  file ran in parallel on a busy machine. Timeouts were raised (`d5188cb`); under deliberately
  extreme load one failure in five runs was still seen.
- Not run: a clean-checkout run of the latest commits, GitHub Actions, a live Supabase project, and
  automated tests against the real Groq API (use `npm run ai:check`).
- See [tdd-progress.md](tdd-progress.md) for which tests were written first and which were not.

## Checks on the tests themselves

From the initial generation and not repeated since: with the event row lock removed from the code,
the "never oversells" test failed, then passed once the lock was restored.
