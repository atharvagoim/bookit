# API

Full contract: [`backend/openapi.yaml`](../backend/openapi.yaml), served at
`http://localhost:4000/api/docs`.

| Method and path                               | Who           | Notes                                                                                                 |
| --------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------- |
| `POST /api/auth/register`                     | Anyone        | `{ name, email, password, age? }`                                                                     |
| `POST /api/auth/login`                        | Anyone        | `{ email, password }`                                                                                 |
| `GET /api/auth/demo`                          | Anyone        | `{ available }`                                                                                       |
| `POST /api/auth/demo`                         | Anyone        | `{ role }`, customer or admin. 404 unless `DEMO_PASSWORD` is set                                      |
| `GET /api/auth/me`                            | User          |                                                                                                       |
| `PUT /api/auth/account/avatar`                | User          | A JPEG, PNG or WebP body, up to 1 MB                                                                  |
| `DELETE /api/auth/account/avatar`             | User          | Removes the photo                                                                                     |
| `GET /api/auth/account/avatar/:id`            | Anyone        | The photo itself                                                                                      |
| `PUT /api/auth/account/name`                  | User          | `{ name }`                                                                                            |
| `PUT /api/auth/account/email`                 | User          | `{ email, password }`; `pending` while the new address awaits confirmation                            |
| `PUT /api/auth/account/password`              | User          | `{ currentPassword, newPassword }`; ends other sessions                                               |
| `POST /api/auth/account/sign-out-everywhere`  | User          | Ends every session                                                                                    |
| `GET /api/public/events...`                   | Anyone        | The same answers as the five `GET /api/events...` reads below, for guests                             |
| `GET /api/public/banners`, `/recommendations` | Anyone        | The home page's banners, and a random few events                                                      |
| `GET /api/events`                             | User          | Upcoming, `page`, `limit`                                                                             |
| `POST /api/auth/refresh`, `/logout`           | Cookie        | Renews the access token, or ends the session                                                          |
| `POST /api/assistant/ask`                     | User          | `{ question, history? }`. Returns the answer, matching events and policy sources                      |
| `GET /api/policies`, `/:slug`                 | Public        | The customer policies                                                                                 |
| `GET /api/events/search`                      | User          | `name`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice`, `sort`                             |
| `GET /api/events/:id`                         | User          |                                                                                                       |
| `POST /api/events`                            | Admin         |                                                                                                       |
| `PUT /api/events/:id`                         | Admin         | Any subset of details                                                                                 |
| `DELETE /api/events/:id`                      | Admin         | 409 if bookings exist                                                                                 |
| `POST /api/events/:id/add-seats`              | Admin         | `{ "seats": 50 }`                                                                                     |
| `POST /api/events/:id/book`                   | User          | `{ "tickets": 2 }`, optional `Idempotency-Key`                                                        |
| `GET /api/events/:id/seats`                   | User          | Films only. The hall and taken seats; book them with `{ seats: ["A1"] }`                              |
| `GET /api/events/:id/stands`                  | User          | Cricket and football. Book with `{ stand: "PAV", tickets: 2 }`                                        |
| `POST /api/events/:id/order`                  | User          | Razorpay only: holds the seats as a pending booking and makes its order. Optional `Idempotency-Key`   |
| `POST /api/bookings/:id/confirm`              | User          | `{ payment: { orderId, paymentId, signature } }`. Confirms once; `409 HOLD_EXPIRED` if the seats went |
| `POST /api/payments/razorpay/webhook`         | Razorpay      | Signed with `RAZORPAY_WEBHOOK_SECRET`. `payment.authorized` and `payment.captured`                    |
| `GET` or `POST /api/internal/sweep`           | Cron          | `Authorization: Bearer CRON_SECRET`. Ends run-out holds and retries refunds                           |
| `PUT`/`DELETE /api/events/:id/cover`          | Admin         | Add, change or remove a cover; `GET` it without signing in                                            |
| `GET /api/admin/events?q=`                    | Admin         | Search the inventory by name or code                                                                  |
| `GET /api/recommendations`                    | User          | Picked from your bookings, or at random without any                                                   |
| `GET /api/banners`                            | User          | The home page banners                                                                                 |
| `/api/admin/banners`                          | Admin         | Add, point at another event, `/:id/move`, `/:id/image`, delete                                        |
| `GET /api/events/:id/stands`                  | User          | Cricket and football. Book with `{ stand: "PAV", tickets: 2 }`                                        |
| `GET /api/bookings/me`                        | User          | Paid and cancelled bookings; held and run-out ones are left out                                       |
| `POST /api/bookings/:id/cancel`               | Booking owner |                                                                                                       |
| `GET /api/admin/overview?days=`               | Admin         | Figures, days, top and nearly full events for 7, 30 or 90 days                                        |
| `GET /api/admin/events`                       | Admin         | Includes past events                                                                                  |
| `GET /api/admin/bookings`                     | Admin         | Paid and cancelled bookings only; held and run-out ones are left out                                  |
| `GET /api/payments/config`                    | User          | `{ provider }`: `mock`, `razorpay` or `none`                                                          |
| `GET /api/banners/:id/image`                  | Anyone        | A banner's own picture                                                                                |
| `GET /health`, `/health/ready`                | Anyone        | Up, and able to reach the database                                                                    |

### AI endpoints

These need `GROQ_API_KEY` on the server; without it they answer 503 `AI_NOT_CONFIGURED`. They share
a stricter rate limit (20 requests per 15 minutes per account by default). Other errors: 400 invalid
input, 422 (analytics only) question outside the supported reports, 502 unusable model output
or `AI_MISCONFIGURED` (the Groq key or model is rejected; the server logs the reason),
503 model unavailable.

| Method and path                     | Who   | Notes                                                                             |
| ----------------------------------- | ----- | --------------------------------------------------------------------------------- |
| `POST /api/events/interpret-search` | User  | `{ query }`. Returns search filters only; the browser then runs the normal search |
| `POST /api/recommendations`         | User  | Optional `{ budget, notes }`. Picks only from real, bookable events               |
| `POST /api/support/ask`             | User  | `{ question }`. Answers from the caller's own bookings and the policies           |
| `POST /api/admin/ai/event-content`  | Admin | `{ name, venue, category, eventDate, notes? }`. Nothing is saved                  |
| `POST /api/admin/ai/analytics`      | Admin | `{ question }`. The AI picks a predefined report; figures come from SQL           |
| `POST /api/admin/ai/insights`       | Admin | Optional `{ days: 7 \| 30 \| 90 }`. AI summary of computed figures                |

Authenticated calls send `Authorization: Bearer <accessToken>`. Success replies are
`{ "data": ... }`, with `meta` on paged lists. Errors are
`{ "error": { "code", "message", "details" } }` with status 400, 401, 403, 404, 409, 413, 429,
500, 502 or 503.
