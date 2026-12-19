# TDD progress

This file is supplementary. **The Git history is the evidence**: run `git log --oneline` and read the
commits. Nothing here replaces it, and nothing in the history was rewritten or back-dated.

## What was and was not developed test-first

| Part of the project                                      | Test-first? | Evidence                                                                                                                               |
| -------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Original application (auth, events, bookings, admin, UI) | **No**      | `41d867f`. Code and tests were written together by AI in one session.                                                                  |
| Docker files and CI image builds                         | No          | `d8faaee`. Infrastructure; checked by building the images.                                                                             |
| Regression tests for existing behaviour                  | **No**      | `c14f626`, `fde9deb`. Written after the code; they passed on the first run. They guard behaviour, but they are not Red-Green evidence. |
| 10-ticket limit per booking (API and booking form)       | Yes         | Two cycles below.                                                                                                                      |
| Groq provider, booking policies and the six AI features  | Yes         | Cycles below.                                                                                                                          |

## How each cycle was run

RED: the test was written first, run, and its failure read before committing. GREEN: the smallest
implementation, then the focused tests, then the whole suite. REFACTOR only where there was
something real to improve; several cycles have no refactor commit because none was needed.

Where a RED suite contained tests that already passed (for example the 401 and 403 cases, which the
existing admin mount already enforced), that is noted below instead of being hidden.

## Genuine test-first cycles

Hashes are abbreviated commit ids. "Tests" is the number in the new file(s).

| Feature                           | Tests | RED       | GREEN     | REFACTOR  | Notes                                                                                                                                                                                                                    |
| --------------------------------- | ----- | --------- | --------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Booking limit, API                | 2     | `17e818e` | `d84e37b` | `a823277` | Done in an earlier session. `389afbc` on `main` is a byte-identical copy of the RED test; its failure ("rejects 11 tickets") was confirmed on `main` before the merge. The branch's other red runs were not re-observed. |
| Booking limit, form               | 1     | `4e8483a` | `dddab46` | `0c60434` | Same earlier session. Recorded in `4af458d`. Commits are stamped within about a minute of each other.                                                                                                                    |
| Groq provider and config          | 8     | `787d250` | `b0854eb` | none      | One config test ("disabled with no key") already passed.                                                                                                                                                                 |
| Booking policies                  | 11    | `5cc0248` | `f073a39` | none      | Checks the wording is present; it cannot prove the wording matches the rules.                                                                                                                                            |
| Event content service             | 16    | `4a08419` | `175c939` | none      |                                                                                                                                                                                                                          |
| Prompt fence escape (`</event>`)  | 1     | `3b38b08` | `dff08c7` | none      | A real failing test that exposed a real weakness.                                                                                                                                                                        |
| Admin description endpoint        | 15    | `dfb1697` | `974c751` | none      | 13 failed first; the 401 and 403 cases already passed.                                                                                                                                                                   |
| "Draft with AI" form button       | 4     | `28e358c` | `8f0fe11` | none      | A fifth test was dropped because the test helper could not delay a reply.                                                                                                                                                |
| Search interpreter                | 17    | `f85ebc5` | `e14efef` | none      |                                                                                                                                                                                                                          |
| Interpret-search endpoint         | 13    | `5c8aeb0` | `332cda8` | none      | 12 failed first; the 401 case already passed.                                                                                                                                                                            |
| "Ask in plain English" box        | 5     | `6bd8c71` | `f6da75e` | none      |                                                                                                                                                                                                                          |
| Default Groq model (qwen)         | 1     | `f23e58c` | `88d29ce` | none      | Changed after the live check showed the old default was unavailable.                                                                                                                                                     |
| Support service                   | 16    | `70a5fce` | `b017ada` | none      |                                                                                                                                                                                                                          |
| Support endpoint                  | 14    | `9f4df23` | `22a0065` | none      | All failed first, including 401 (route not mounted).                                                                                                                                                                     |
| Help page                         | 7     | `16489f6` | `d9dec63` | none      |                                                                                                                                                                                                                          |
| Analytics interpreter             | 18    | `9bcf1d1` | `ea0de96` | none      |                                                                                                                                                                                                                          |
| Analytics queries (real Postgres) | 10    | `bfc8592` | `af9d094` | none      | Figures checked against known data, including cancelled bookings excluded from revenue.                                                                                                                                  |
| Analytics endpoint                | 15    | `d7015e3` | `8c69f0d` | none      | 13 failed first; 401 and 403 already passed.                                                                                                                                                                             |
| Analytics page                    | 7     | `764dae9` | `1ea3a23` | `3ff77d0` |                                                                                                                                                                                                                          |
| Insights endpoint                 | 21    | `cc697a2` | `d454cd7` | none      | 19 failed first; 401 and 403 already passed.                                                                                                                                                                             |
| Insights page                     | 8     | `8a7ecf8` | `a1ecdad` | `ef0636d` | Refactor shares one table component between Analytics and Insights.                                                                                                                                                      |
| Recommendations endpoint          | 26    | `6c9a3a4` | `05f57d4` | none      | All failed first.                                                                                                                                                                                                        |
| Recommendations page              | 11    | `3bdaaff` | `5bdf684` | none      |                                                                                                                                                                                                                          |

### Catalogue, home page, admin and top bar

| Feature                                                  | Tests     | RED       | GREEN     | REFACTOR  | Notes                                                                                                                  |
| -------------------------------------------------------- | --------- | --------- | --------- | --------- | ---------------------------------------------------------------------------------------------------------------------- |
| 43-event sample catalogue                                | 11        | `e9d5fc9` | `b520a58` | none      | Every event is validated against the real event rules. The data is invented; see the notice in `seed-data.ts`.         |
| Home page search                                         | 4         | `5610fd9` | `7c5c2c6` | none      |                                                                                                                        |
| Weekday and city helpers                                 | 5         | `95f20f0` | `ed1aba3` | none      |                                                                                                                        |
| Poster art: negative rectangle height                    | 1 of 5    | `28239a5` | `4c10dc0` | none      | A real bug found in the browser console; the test reproduced the exact `-5`.                                           |
| Clear Groq setup errors and logging                      | 8         | `7fbbf54` | `6002742` | none      | Found when a live call returned a vague 502 for a retired model.                                                       |
| Admin access explanation and role re-check               | 9         | `6b0c52e` | `6297ce1` | none      | Three existing tests were rewritten because they encoded the old silent redirect.                                      |
| Bookit top bar (logo, links, search, city, account menu) | 22        | `87eb9d9` | `776c1f4` | none      | Three existing tests now open the account menu first.                                                                  |
| Supplied logo artwork and tab icon                       | 4         | `d820b6e` | `1d69057` | none      | One test was corrected in the GREEN commit: an image with an empty alt has no `img` role.                              |
| Categories dropdown under Events                         | 6         | `b483740` | `b03da39` | none      |                                                                                                                        |
| Remove the search and filter panels                      | 8         | `9c577b1` | `216ece7` | none      | 6 of 8 failed first (the commit message says 7, which is wrong). The removed panels' own tests were deleted with them. |
| Poster cards                                             | 12        | `d1dbd79` | `e1f8a07` | none      | 3 of 12 failed first; the rest already held.                                                                           |
| Portrait poster art                                      | 2         | `b0118c3` | `e1f8a07` | none      | Green landed in the cards commit.                                                                                      |
| Theatre shown as Movies, shorter dropdown                | 4         | `30cc858` | `bb4dd6d` | none      | Label only; the stored category is still `theatre`.                                                                    |
| 87 events with film screenings                           | 12        | `9c6b576` | `f051113` | none      |                                                                                                                        |
| Event photos and credits                                 | 7         | `c9fdc4a` | `d011449` | none      |                                                                                                                        |
| Home page photo banner                                   | 5         | `e302601` | `41effbe` | none      |                                                                                                                        |
| City selector as a dropdown                              | 8 failing | `3c754ed` | `fd6d9c9` | `781fdae` | Refactor moves both header menus onto one hook.                                                                        |
| Filters beside the events                                | 9         | `487070f` | `5dd860c` | none      | Brings back date and price filtering on screen.                                                                        |

Not test-first: the black-and-white visual redesign (`ce24fd9`, verified from screenshots with the
existing tests unchanged), the e2e port settings and journey fixes for the larger catalogue
(`a6a819c`, `d38ed1c`), and small style and docs commits (`e9041d5`, `864a29e`).

### Redis

| Feature                         | Tests | RED       | GREEN     | Notes                                                                                       |
| ------------------------------- | ----- | --------- | --------- | ------------------------------------------------------------------------------------------- |
| Cache-aside layer               | 13    | `e538ce2` | `2925df3` |                                                                                             |
| Event caching and invalidation  | 13    | `535802a` | `b163d54` | 3 failed first; the other 10 assert fresh data, which an app without a cache already gives. |
| Rate limits with local fallback | 12    | `b40d37a` | `3c5726d` |                                                                                             |
| Upstash configuration           | 17    | `6ea5785` | `8176a74` | 6 failed first.                                                                             |

### Scaling

| Feature                                   | Tests     | RED                  | GREEN     | Notes                                                                                                                           |
| ----------------------------------------- | --------- | -------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Busy responses, identity cache, readiness | 7         | `ad7850f`            | `c0d233c` | 5 failed first; the two admin and `/me` safety checks already passed.                                                           |
| Lock time limit per connection            | 0 new     | none                 | `7b91167` | The test edit ran green before the change; not a true RED.                                                                      |
| Refuse requests when the queue is long    | 4         | `5832f4b`            | `aeea902` | 3 failed first.                                                                                                                 |
| Comedy posters and banner                 | 7         | `688d485`            | `0eff044` |                                                                                                                                 |
| Posters shared fairly                     | 2         | `4d76b50`            | `0983969` | A real bug: one poster was never used.                                                                                          |
| Sports posters and banner                 | 17        | `195e162`            | `78ed91b` |                                                                                                                                 |
| "From" price in green on cards            | 3 failing | `41175c0`            | `48e5bcf` |                                                                                                                                 |
| Floating Ask AI button                    | 9         | `1ea420c`            | `5b60ef7` | 3 of the 9 passed before the button existed (they check it is absent).                                                          |
| Concert posters                           | 5         | `fc9946c`            | `d86c514` | The photo and comedy tests moved their ordinary-photo example from a concert to a workshop.                                     |
| Banners removed                           | 9         | `f87fd82`            | `f0ee573` | The banner tests, and the home "Book" regression test that depended on the banner, were deleted with them.                      |
| Movie posters                             | 3         | `a97da48`            | `ac8ce8a` |                                                                                                                                 |
| Coffee workshop poster                    | 4         | `e812bfa`            | `e27e891` | 3 of 4 failed first.                                                                                                            |
| Other workshop posters                    | 12        | `22ef391`            | `ccd9e83` | 12 failed first. Three older tests moved their ordinary-photo example from a workshop to a conference.                          |
| Festival posters                          | 14        | `b991c57`            | `fe1b16a` | 12 of 14 failed first; the two for unchanged behaviour already passed.                                                          |
| No conference section                     | 5         | `b3e6c04`            | `9286e8b` | The home page test first failed for a wrong mock; fixed with the feature, then checked to fail with the category restored.      |
| Assistant backend (retrieval, search)     | 25        | `aaf16cc`            | `c485664` | The policy documents were written first, in their own commit.                                                                   |
| Chat, policy pages and footer             | 10        | `03ae533`            | `f1f83e7` | Four older test files changed for the new endpoint and repeated footer links.                                                   |
| Chat scroll crash                         | 1         | `80e290d`            | `f1f83e7` | Found by a browser screenshot run; jsdom has no scrollIntoView.                                                                 |
| No chat introduction                      | 2         | `cf455ec`            | `25352dc` | Both failed first.                                                                                                              |
| Glass Send button                         | 1         | `2978c5f`            | `5e432e6` | Failed first.                                                                                                                   |
| Liquid glass Ask AI button                | 1         | `48e19e5`            | `e493737` | Failed first. An older test now looks for the new glass class.                                                                  |
| Old Ask AI button on glass                | 1         | `40e131c`            | `f0c0daa` | Failed first. Replaces the orb and chevron design.                                                                              |
| No drag handle in chat                    | 1         | `22adc3c`            | `cac784e` | Failed first.                                                                                                                   |
| Filter icon button                        | 1         | `5557415`            | `7b4bdbb` | Failed first.                                                                                                                   |
| Sorting the events list                   | 11        | `45892bb`            | `fc713b2` | Three of the four page tests first failed for a test mistake; fixed with the feature, then all four checked to fail without it. |
| Filters button and phone layout           | 2         | `6d31517`            | `8d4cdf5` | Both failed first.                                                                                                              |
| Sharing through ngrok                     | 5         | `84adc2a`            | `a407167` | The config check is read as text; importing Vite's config fails in jsdom.                                                       |
| No zoom when typing on phones             | 2         | `09410c4`            | `4c09ff7` | One failed first; the other guards that pinch zoom stays on.                                                                    |
| City from location                        | 18        | `b6036b1`            | `8277301` | The new test file could not load before the module existed.                                                                     |
| Home page heading                         | 1         | `3426783`            | `47e0f91` | Failed first.                                                                                                                   |
| Open mic poster                           | 5         | `b992351`            | `6450383` | 4 of 5 failed first.                                                                                                            |
| Open mic by name only                     | 1         | `33c3d66`            | `0c46b0f` | Failed first; corrects the row above.                                                                                           |
| Magnetic Fields, Ziro and NH7 posters     | 5         | `b8d53cc`            | `3bf6e0c` | All failed first. Two older tests moved off these three events.                                                                 |
| Staying signed in                         | 21        | `caf9503`, `7b99d7a` | `e5719ee` | 13 backend and 7 browser tests failed first. The end-to-end journey was added with the fix, not before it.                      |
| Top bar spacing                           | 1         | `3d53ad7`            | `341cd17` | Failed first.                                                                                                                   |
| Frontend Docker build                     | 1         | `607dfee`            | `9010be9` | Found by CI. The image build was also checked locally.                                                                          |
| Book fair poster                          | 4         | `669c5cd`            | `78b3eaf` | 3 of 4 failed first.                                                                                                            |
| Fourteen films                            | 1         | `e962007`            | `c10c24c` | Failed first. The browser journey's event was renamed with the test.                                                            |
| A poster for each film                    | 16        | `034ac89`            | `874cbb7` | 15 of 16 failed first.                                                                                                          |
| Seats for films (API)                     | 19        | `e6d03ea`            | `f16e0ca` | 13 failed first; the others already passed by rejecting.                                                                        |
| Seat map (screen)                         | 6         | `17475f3`            | `306eb23` | All failed first. The banner check now allows the poster in the summary.                                                        |
| Stands for cricket and football (API)     | 16        | `8142dbe`            | `e101c60` | 12 failed first.                                                                                                                |
| Stand map (screen)                        | 7         | `3f391de`            | `467828f` | 6 failed first.                                                                                                                 |
| Mock payment gateway                      | 16        | `c9080da`            | `5a747cc` | Older booking tests now pay with a test card.                                                                                   |
| Hall and ground layouts                   | 7         | `689cb6f`            | `3824c7d` | Screens were also checked in a browser at four widths.                                                                          |
| Admin tabs on small phones                | 1         | `fff9fdb`            | `e1b2b74` | Found by the width check.                                                                                                       |
| Narrow screens and empty order            | 4         | `2fd98a3`            | `0a7bf2e` | Found by looking at phone screenshots.                                                                                          |
| Compact match header                      | 1         | `36cec6e`            | `96ebbd9` | Failed first.                                                                                                                   |
| Hall rows in line                         | 1         | `6bb8a69`            | `eaba633` | Found in a screenshot.                                                                                                          |
| Smaller dropdown arrows                   | 1         | `1db8a0e`            | `79d8f12` | Failed first.                                                                                                                   |
| Centred links on phones                   | 1         | `2a063a3`            | `3670987` | Failed first.                                                                                                                   |
| Film booking on phones                    | 4         | `b813936`            | `e36f52c` | 3 of 4 failed first.                                                                                                            |
| Live search suggestions                   | 9         | `b516f90`            | `123e3d1` | 8 of 9 failed first.                                                                                                            |
| Suggestions when ready, gone on leaving   | 10        | `837eef3`            | `0db2d11` | 4 failed first. The recommendations were removed.                                                                               |
| Ticket types for concerts and comedy      | 13        | `5d35fbf`            | `059dd4b` | 8 failed first. Two older stand tests moved to a sports example.                                                                |
| Spider-Man film                           | 2         | `098b0bb`            | `f8556c6` | Failed first.                                                                                                                   |
| City from location on opening             | 7         | `8614629`            | `6672ad0` | 4 failed first. An older test expecting no automatic question was removed.                                                      |
| 3:4 event covers                          | 2         | `45d054e`            | `719fef1` | Both failed first.                                                                                                              |
| Taller 2:3 covers                         | 2         | `b182f12`            | `5f02ece` | Failed first; replaces 3:4.                                                                                                     |
| Slim header on some pages                 | 6         | `0f8f0c2`            | `7302be1` | 5 failed first. A browser journey changed with it.                                                                              |
| Covers and admin search (API)             | 10        | `b053b80`            | `63fce27` | 9 of 10 failed first.                                                                                                           |
| Covers and admin search (screens)         | 7         | `0ee9fca`            | `4402ace` | All failed first.                                                                                                               |
| Cropping covers                           | 6         | `02ba04f`            | `e8dcc86` | Drawing is faked in jsdom; it was also checked in a browser.                                                                    |
| Featured banner                           | 4         | `5afc909`            | `dcee3e9` | 3 of 4 failed first.                                                                                                            |
| 16:9 banner                               | 1         | `a6ad9e8`            | `92854ad` | Failed first.                                                                                                                   |
| Banner management (API)                   | 6         | `a275086`            | `b5c0cc6` | All failed first.                                                                                                               |
| Banner management (screens)               | 8         | `05bb5f7`            | `1a65d58` | All failed first.                                                                                                               |
| Razorpay (API)                            | 25        | `b7909b4`            | `1d7316a` | Against a stand-in for Razorpay; not yet run with real test keys.                                                               |
| Razorpay (screens)                        | 5         | `aea89d1`            | `2409938` | All failed first.                                                                                                               |
| Bill page and no home buttons             | 4         | `01f05f5`            | `b750f4b` | Older tests of the buttons, the Close button and the test-mode notice changed with it.                                          |
| Black Back link                           | 3         | `7975ca8`            | `e76737a` | All failed first.                                                                                                               |
| Ticket stepper, bill and Back button      | 7         | `a835894`            | `4d0bd32` | All failed first. One bill assertion was wrong and was corrected in a follow-up test commit.                                    |
| Smaller banner with previews              | 5         | `614ab27`            | `9957bcd` | 3 of 5 failed first.                                                                                                            |
| Bill on the page, with the logo           | 2         | `a2e2cc9`            | `8152f83` | Both failed first.                                                                                                              |
| Content-based recommendations (API)       | 7         | `84986c1`            | `5d01d56` | All failed first.                                                                                                               |
| Home sections and smaller hall            | 5         | `d7344fd`            | `0b156b9` | 4 of 5 failed first.                                                                                                            |
| Tennis poster                             | 2         | `0fdd74a`            | `dc70660` | Both failed first.                                                                                                              |
| Badminton poster and full-width banners   | 3         | `86cd94a`            | `fd0f278` | All failed first.                                                                                                               |
| Slightly smaller banner                   | 1         | `e5968ee`            | `765b8db` | Failed first.                                                                                                                   |
| No line under the top bar                 | 3         | `84373f0`            | `4c6c3de` | All failed first.                                                                                                               |

The atomic seat reservation is a refactor under the existing booking tests.

## Corrections made along the way

These are honest fix-ups, not extra TDD cycles. Nothing was amended; each is its own commit.

| Commit               | What it fixed                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `836d345`, `0a0f953` | Typing slips in my own test helpers (TypeScript errors).                                                                                                                        |
| `5fb5817`            | A fake that threw a plain `Error` where the real provider throws `AppError`.                                                                                                    |
| `eb613d9`, `7dd9143` | A default parameter that turned "missing question" into a valid request, and a leftover line that broke the file (`eb613d9` was committed in a broken state and fixed forward). |
| `e026cdf`            | A test asserted before the router had updated the URL.                                                                                                                          |
| `5e6383d`            | A shared test app hit the real AI rate limit (429s).                                                                                                                            |
| `201cb15`            | A lint error (type-only import).                                                                                                                                                |
| `3e8c97a`            | A test file committed before it was formatted.                                                                                                                                  |
| `d5188cb`            | Frontend test timeouts raised after intermittent failures under load; no assertion changed.                                                                                     |
| `4beefb5`            | A test that matched an email appearing twice on the admin access page.                                                                                                          |

`8d85481` (`npm run ai:check`) has no automated test; it was verified by running it against Groq.

## Merges

Normal merges, nothing squashed or rebased: `92a95f7` (booking limit), `bcca62b`, `4a240ce`,
`f99c8ee`, `d273e93`, `f3b3a8f`, `f4b589f`, `de2625a`, `5241963`, `e9287e2`.

## Verification status (12 December 2026, Windows 11, Node 26, local PostgreSQL 16)

| Check                                     | Result                |
| ----------------------------------------- | --------------------- |
| Backend tests                             | 359 passed (26 files) |
| Frontend tests                            | 147 passed (19 files) |
| End-to-end (Playwright, Chromium)         | 3 passed              |
| Type check, lint, format check            | Pass                  |
| Production build                          | Pass                  |
| `npm run audit` (production dependencies) | 0 vulnerabilities     |

## What is not verified

- **Real Groq behaviour.** Every automated AI test uses a fake model. Beyond `npm run ai:check`, the
  description generator and the search interpreter were run once against the live model and gave
  sensible output. The support, analytics, insights and recommendations features have never been
  run against it, so answer quality is unknown.
- **A live Supabase project.** Tests use a local stand-in (see [testing.md](testing.md)).
- **GitHub Actions.** The workflow has never been run on GitHub.
- **End-to-end coverage of the AI pages.** No Playwright test covers them. The three journeys do
  cover the new top bar, and were run three times in a row against it.
- **The 10-ticket cycles.** Their RED and GREEN runs happened in an earlier session and were not
  re-observed here.

## Banner without a "Book now" button

- **RED:** the home banner test now expects no "Book now" text; it failed (1 failed, 4 passed).
- **GREEN:** the button is gone from both banner layouts; the whole banner is still the link.
  Frontend: 438 tests passed, with lint, typecheck and format clean.

## Sliding banners

- **RED:** three banner tests failed (neighbours must be there to slide, the same slide element must
  travel to the middle, and a gap under the top bar); 5 passed.
- **GREEN:** the banners sit on one track that moves sideways and never rewinds. Frontend: 440 tests
  passed. A browser screenshot taken mid-slide showed them moving together, with no sideways scroll
  at 390px or 1280px.

## Tickets on My bookings

- **RED:** four new tests (compact rows; a ticket on tapping one; a different code per booking; no
  code once cancelled), all failing.
- **GREEN:** compact rows, and a ticket with the show, date, time, seats, holder, amount, reference
  and a QR picture. The QR is a mock: nothing can be scanned from it. Frontend: 444 tests passed,
  with lint, typecheck and format clean; checked in a browser at 390px and 1280px.

## Account settings and dark mode

- **RED:** eight API tests (name, email, password, sign out everywhere) failed, and the account page
  tests could not load because the page and theme did not exist. One API test was then corrected, in
  its own commit: a name change follows the sign-in token, not the cookie.
- **GREEN:** backend 571 passed, frontend 450 passed. Five older tests that described the previous
  menu and button colours were updated, and one test fake gained the four new methods.
- **Not verified:** the real Supabase calls. Migration `0006_account_sync.sql` has only been applied
  to the local test database.

## Banner arrows, the ticket's close button, and booking emails

- **RED:** two frontend tests (no arrows; the ticket opens without focusing Close) failed, and two of
  four email tests failed (the other two describe what must not happen, so they passed already).
- **GREEN:** frontend 451 passed, backend 575 passed. Emails are sent over SMTP with `nodemailer`,
  only when `SMTP_URL` and `MAIL_FROM` are set, and never hold up or undo a booking.
- **Not verified:** no real email has been sent, because no SMTP account is configured.

## Smaller home page headings

- **RED:** two tests expecting the smaller size failed.
- **GREEN:** all three section headings are smaller. One older layout test still named the old size
  and was updated. Frontend: 451 of 452 passed on the full run, and that one passed once updated.

## White, ticket-sized popup

- **RED:** two tests (no box round the ticket; white in either theme) failed; 5 passed.
- **GREEN:** the popup is the ticket itself. Frontend: 454 passed, with lint and format clean, and
  checked in a browser at 390px.

## Icons, plain headings, booking rows, Help, back arrow and empty totals

- **Icons:** the icon tests were committed before being run. They were run afterwards against the
  previous code, where all four failed. The implementation commit for this step is `eb25bed`.
- **RED then GREEN** for each of the others: headings without icons (2 failing), tidier booking rows
  and Help page (4), the back arrow and no browse card (5), no dash before anything is chosen (1).
- Two test mistakes were fixed in their own commits: two icon tests mocked the wrong request, and the
  arrow test matched a hover style as if it were a background.

## Booking page header and a smaller seat map

- **RED:** four tests (a header with the way back and three steps, and a narrower seat map) failed.
- **GREEN:** frontend 466 passed; checked in a browser at 390px and 1280px.

## Date under the poster, and coverage timeouts

- **RED:** one test (the date is not on the poster) failed; **GREEN:** the date sits under it.
- A full coverage run overran the 5 second wait in the live search tests (7 failures), though they
  passed alone and without coverage. The test time limits were raised.

## Account menu without "For you", and the sign-in pages

- **RED:** two menu tests and five sign-in page tests failed first.
- **GREEN:** frontend 475 passed, after updating one older test that expected a top bar on the sign-in
  page. Checked in a browser at 320px, 390px and 1280px.
- The stage photograph in `public/auth` was supplied by the project owner; its rights are not
  recorded and should be confirmed before a public deployment.

## Full-width booking header

- **RED:** three header tests failed; **GREEN:** frontend 475 passed, checked in a browser at 390px
  and 1280px with no sideways scrolling.

## Full-screen sign-in

- **RED:** two tests (the card fills the screen, with the photograph as its second panel) failed;
  **GREEN:** frontend 477 passed, checked in a browser from 320px to 1280px.

## See-through sign-in, animations, purple focus and smaller side banners

- **RED then GREEN:** the see-through card with one logo (4 failing first); animations, purple focus
  ring, smaller side banners and themed menus (6). Frontend: 484 passed.
- Fixed on the way: the city, category and sort menus stayed white in dark mode.
- Animations stop for people who ask their device for less motion.

## Smaller theatre map

- **RED:** one test failed; **GREEN:** frontend 484 passed, checked in a browser.

## Sign-in forms, age and agreement

- **RED:** icons, show-password and policy links (4 failing); age, tick box and curved panel (7 in the
  frontend, 5 in the API). **GREEN:** backend 580, frontend 495, 4 end-to-end journeys passed.
- Age is kept in Supabase user metadata. The API accepts it as optional; the sign-up form requires
  it, and the tick box is checked only in the browser. The minimum age of 13 is an assumption.

## Profile photos, account sections, Ask button, phone banner and the help chat

- **RED then GREEN**, each in its own commits: photos and sections that open (8 frontend and 3 API
  tests failing first), the Ask button and phone banner (13), a question mark and a clear answer when
  photos are not ready (2), the help chat window (2).
- **Found by tests:** renaming the floating button to "Ask" clashed with the Help and Insights
  buttons, so it is read aloud as "Ask the assistant"; and an answer arriving after "New chat"
  appeared in the new chat (1 failing test, then fixed).
- Three database permission tests timed out once while both suites ran together; they passed alone.
- **Migration `0007_avatars.sql`** was applied to Supabase on 2026-12-13, with approval.

## Ask me, the plain chat window, placeholders and a typed search hint

- **RED:** 31 tests failed. **GREEN:** frontend 508 passed; checked in a browser in light and dark.
- The Help page and the popup now share one chat window. A test about the browser's scrollIntoView
  was removed, as that method is no longer called.
- **Live search timeouts, the cause:** those tests ran on the photo credits page, whose hundreds of
  links are scanned on every query. They now run on an empty page. Raising the limits had only
  hidden this.

## Admin portal

- **RED:** 5 API tests for the overview and 18 frontend tests failed. **GREEN:** 6 API tests and 517
  frontend tests passed, and the 4 end-to-end journeys.
- The chart is one measure on one axis, can be read by pointer or arrow keys, and has a table. Its
  colour was checked for contrast in light and dark.
- The journeys failed three times at sign-in with the usual 5 second waits while the machine had
  about 0.6 GB of memory free. Sign-in measured 0.15 to 0.4 seconds on its own, and all four passed
  with longer waits. The committed waits were not changed.

## More charts, and browsing as a guest

- **Charts, RED:** 3 API and 5 frontend tests failed (a fourth API test failed once on a slow machine
  and passed afterwards). **GREEN:** 9 and 15 passed.
- **Guests, RED:** 3 API and 6 frontend tests failed. **GREEN:** 5 and 7 passed. Four older tests that
  expected the events page to demand an account were updated. The 4 journeys passed, one of them now
  starting as a guest; they were run with longer waits.
- The assessment lists the event endpoints as protected, so they were left so; guests use a separate
  read-only route, and a test checks that the protected ones still answer 401.

## Leaner and faster

Measured first, and only what the numbers supported was changed.

- **N+1:** a new test counts the statements each list sends with one row and with seven. Moving a
  banner was the only one that grew (5 to 8); it is now a single statement. Seven lists were already
  constant.
- **Waiting in turn:** the seats, covers and refunds of a list of bookings are read side by side, and
  the assistant reads at most ten bookings, while the model is planning rather than after it.
- **First download:** 595 KB to 370 KB of JavaScript (184 to 118 KB compressed), by fetching every
  page but the first two when opened. If a page cannot be fetched it reloads once, then says so.
- **Pictures:** 45 posters from 7.3 MB to 3.8 MB, at the size they are shown; the logo from 166 KB to
  24 KB, trimmed of the empty border that negative margins had been working round.
- **Removed:** margins that only undid the padding round them, one type, one helper, one style and two
  icons that nothing used, and exports nothing imported.
- **Checks:** backend 607 and frontend 530 tests, and the 4 journeys with the usual waits.

## Deploying to Vercel as services

- **RED:** 7 tests for running on Vercel failed, then one more for a folder losing its closing slash.
  **GREEN:** all pass.
- The suggested configuration was built with Vercel's CLI, offline, in a Linux container. It built, but
  started the wrong file, answered 404 for page addresses, and left the API unable to find its own files.
  After the changes the built output was laid out as Vercel does, started against the local test
  database, and answered correctly for health, policies, events, protected events and the API docs.
- **Not verified:** a real deployment, the region setting, and sending email from Vercel.

## One home page, and demo accounts

- **API, RED:** the demo tests could not load, as there was no demo module, and 1 guest test failed.
  **GREEN:** 81 tests in the related files, then all 623.
- **Pages, RED:** 7 tests failed. One renders the home page as a guest and signed in, and compares the
  two. **GREEN:** all 535. The old test of a welcome for visitors was changed, as there is none now.
- A journey opens both demo accounts in a real browser; all 5 journeys passed with the usual waits.
- **Not covered by a test:** `scripts/demo-setup.ts` writes to Supabase's own auth tables, which the test
  database only imitates.

## One Login button

- **RED:** 3 header and session tests failed. **GREEN:** all 45 in those files.

## Hold the seats, then pay

- **API, RED:** 33 tests failed (new: holds, webhook, sweep, late payments; changed: the Razorpay
  tests, which booked with a payment directly). **GREEN:** all 652.
- Two of the new tests were wrong and were corrected while going green: one sweep test paid its order
  by accident, so the sweep rightly booked it, and one used seat C1, which a 20-seat hall lacks.
- The gateway's unit tests were rewritten with the code, as the method they tested (`charge`) was
  split into verify and capture.
- **Pages, RED:** 4 tests failed. **GREEN:** all pass.
- **Not verified:** real Razorpay, a real webhook delivery, and Vercel Cron calling the sweep.
  Migration 0008 is not applied to Supabase yet.

## No quote under the lock, and a cache that survives a rush

- **Price quote:** already gone since the seat holds: an order prices itself inside the one short
  transaction that holds the seats. A test now proves there is one transaction, nothing rolled back
  and one event-row lock. It passed at once, as expected; no code changed.
- **Cache, RED:** 2 of 4 new tests failed: the list and event were cleared by every booking, and seat
  counts were not cached apart. The other two (counts at most a few seconds old; fresh when Redis is
  down) passed before the change too, as fresh counts meet both. One older test, which expected the
  count to change at once after booking, was replaced by them. **GREEN:** all 657.
- The tests for both went into one `test:` commit, though they were asked for separately.
- **Docs:** checked against the code and corrected (sessions, tables, serverless scaling, the cache,
  the API, the README). Not testable; one `docs:` commit.
