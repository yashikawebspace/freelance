# FreelanceOS REST + Realtime API

Base path: `/api`. All request bodies are JSON validated by the zod schemas in
`shared/src/schemas.ts` (unknown keys → `400`). All responses use the DTO types in
`shared/src/dto.ts`. Money = integer minor units (USD cents / INR paise). Dates = ISO strings.

Errors: `{ "error": { "code": "VALIDATION_ERROR" | "UNAUTHORIZED" | "TOTP_REQUIRED" | "NOT_FOUND" | "CONFLICT" | "RATE_LIMITED" | ..., "message": "...", "details"?: ..., "requestId": "..." } }`

## Auth model
* `POST /api/auth/login` → `LoginResponse` and sets an httpOnly `fos_rt` refresh cookie (`Path=/api/auth`, `SameSite=Strict`, `Secure` in prod).
* Access token: **memory only** on the client, sent as `Authorization: Bearer <token>`; lifetime 10 min.
* `POST /api/auth/refresh` (cookie + header `X-Requested-With: fos`) → new `LoginResponse`, rotates the refresh cookie. Call on app boot and on any `401`.
* Every state-changing request must also send `X-Requested-With: fos` (CSRF defence-in-depth).

| Method | Path | Body / Query | Response |
|---|---|---|---|
| POST | /auth/login | `loginSchema` | `LoginResponse` / 401 `TOTP_REQUIRED` |
| POST | /auth/refresh | – | `LoginResponse` |
| POST | /auth/logout | – | 204 |
| GET | /auth/me | – | `UserDTO` |
| POST | /auth/password | `changePasswordSchema` | 204 (revokes all sessions) |
| POST | /auth/totp/setup | – | `{ otpauthUrl, secret }` |
| POST | /auth/totp/enable | `totpCodeSchema` | `UserDTO` |
| POST | /auth/totp/disable | `totpDisableSchema` | `UserDTO` |

## Dashboard
| GET | /overview | – | `OverviewDTO` (header + sidebar badges) |
| GET | /fx | – | `FxDTO` |
| GET | /settings | – | `SettingsDTO` |
| PUT | /settings | `settingsUpdateSchema` | `SettingsDTO` |

## Jobs (Live Radar)
| GET | /jobs | `jobListQuery` (status, minFit, limit, cursor) | `Page<JobSummaryDTO>` newest first |
| GET | /jobs/:id | – | `JobDetailDTO` |
| POST | /jobs | `jobIngestSchema` (manual paste) | `JobDetailDTO` (201; AI runs async → `job.updated` event) |
| PATCH | /jobs/:id | `jobPatchSchema` | `JobDetailDTO` |
| POST | /jobs/:id/analyze | – | 202 (re-run AI) |
| POST | /ingest/webhook | `jobIngestSchema` + HMAC headers `X-FOS-Timestamp`, `X-FOS-Signature: sha256=<hex(HMAC(secret, ts + "." + rawBody))>` | 202 |

## Bids & Connects wallet
| GET | /bids | `bidListQuery` | `Page<BidDTO>` |
| GET | /bids/stats | – | `BidStatsDTO` |
| POST | /bids | `bidCreateSchema` + header `Idempotency-Key` (uuid) | `BidDTO` 201 (atomically deducts Connects; 409 `INSUFFICIENT_CONNECTS`) |
| PATCH | /bids/:id | `bidPatchSchema` | `BidDTO` (stage `JOB_CANCELLED_REFUNDED` refunds Connects) |
| GET | /wallet | – | `WalletDTO` |
| POST | /wallet/adjust | `walletAdjustSchema` | `WalletDTO` |

## CRM / contracts
| GET | /contracts | `contractListQuery` | `Page<ContractDTO>` |
| GET | /contracts/:id | – | `ContractDTO` |
| POST | /contracts | `contractCreateSchema` (with `sourceBidId` → marks bid WON) | `ContractDTO` 201 |
| PATCH | /contracts/:id | `contractUpdateSchema` | `ContractDTO` |
| POST | /contracts/:id/milestones | `milestoneInputSchema` | `ContractDTO` |
| PATCH | /contracts/:id/milestones/:mid | `milestonePatchSchema` | `ContractDTO` |
| DELETE | /contracts/:id/milestones/:mid | – | `ContractDTO` (only if not invoiced) |
| POST | /contracts/sow-draft | `sowDraftSchema` | `SowDraftDTO` (AI, not persisted) |

## Invoices
| GET | /invoices | `invoiceListQuery` | `Page<InvoiceDTO>` |
| GET | /invoices/:id | – | `InvoiceDTO` |
| POST | /invoices | `invoiceCreateSchema` | `InvoiceDTO` 201 (number `PI-2026-001` / `INV-2026-001`, FY based) |
| PATCH | /invoices/:id | `invoicePatchSchema` (PROFORMA in DRAFT/SENT only) | `InvoiceDTO` |
| POST | /invoices/:id/convert | – | `InvoiceDTO` (the new FINAL invoice) |
| POST | /invoices/:id/payment | `recordPaymentSchema` (FINAL only) | `InvoiceDTO` |
| POST | /invoices/:id/void | – | `InvoiceDTO` |

## Expenses & finance
| GET | /expenses | `expenseListQuery` | `Page<ExpenseDTO>` |
| POST | /expenses | `expenseCreateSchema` (connects purchase tops up wallet) | `ExpenseDTO` 201 |
| PATCH | /expenses/:id | `expenseUpdateSchema` | `ExpenseDTO` |
| DELETE | /expenses/:id | – | 204 |
| GET | /finance/summary | `financeQuery` (fy) | `FinanceSummaryDTO` |
| GET | /finance/export.csv | `financeQuery` | CSV download (CA-ready) |

## Portfolio KB
| GET | /portfolio | – | `PortfolioItemDTO[]` |
| POST | /portfolio | `portfolioCreateSchema` | `PortfolioItemDTO` 201 |
| PATCH | /portfolio/:id | `portfolioUpdateSchema` | `PortfolioItemDTO` |
| DELETE | /portfolio/:id | – | 204 |

## Realtime (Socket.IO, path `/socket.io`)
* Connect with `io({ auth: (cb) => cb({ token: accessToken }), transports: ['websocket'] })`.
* Server joins the socket to the owner's private room; unauthenticated sockets are rejected; sockets are disconnected when the token expires (client reconnects with a fresh token).
* Single event: `fos:event` → `RealtimeEvent` (`shared/src/events.ts`). `job/created` carries a `JobSummaryDTO` in `data` for instant prepend; everything else → invalidate `INVALIDATION_MAP[entity]`.

## Health
`GET /api/health` → `{ ok: true }` (no auth, no internals).
