# TimeSync Leave

TimeSync Leave is the foundation for a Time-Off microservice where employees request leave locally while the HCM platform remains the source of truth for balances.

## Purpose

This service stores local time-off requests and cached balance snapshots so internal workflows can move quickly without treating the local database as authoritative. Any future balance-consuming action, especially approval, must validate against the HCM realtime API before the request is finalized.

## Tech Stack

- NestJS
- JavaScript (CommonJS)
- Prisma ORM
- SQLite
- Zod
- Jest
- Supertest

## Environment

Copy the example environment file before running the service:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Current variables:

- `PORT`: HTTP port for the NestJS service
- `DATABASE_URL`: SQLite connection string used by Prisma
- `NODE_ENV`: environment mode

## Install

```bash
npm install
```

## Run Migrations

Generate the Prisma client and create the local SQLite schema:

```bash
npm run prisma:generate
npm run prisma:migrate
```

If you just want to align the database schema without creating a named migration during local exploration:

```bash
npm run prisma:push
```

## Run the App

```bash
npm start
```

The service starts on `http://localhost:3000` by default.

## Run Tests

```bash
npm test
```

The e2e suite uses a separate SQLite database file (`test.db`) and runs Prisma schema sync before Jest starts.

## Architecture Summary

The service is organized by domain-oriented NestJS modules:

- `HealthModule`: liveness/status endpoint
- `BalancesModule`: read access to local balance snapshots
- `TimeOffRequestsModule`: request creation, listing, rejection, approval, concurrency protection, and idempotency handling
- `HcmModule`: in-memory mock HCM plus client abstraction for future outbound integration
- `SyncModule`: HCM batch sync ingestion and audit log retrieval
- `DatabaseModule`: shared Prisma client lifecycle management

Controllers stay thin and delegate business rules to services. Prisma access is centralized through `PrismaService`. Request validation uses Zod. Approval logic validates against realtime HCM before any local approval state is written.

## HCM Source of Truth

The local `BalanceSnapshot` table is only a snapshot/cache. It is useful for reads, reporting, and batch refreshes, but it must never be treated as the final authority for balance consumption. Any critical operation that approves time off or consumes balance must validate against the HCM realtime API first.

## Approval And Concurrency

Approval uses realtime HCM balance validation, submits the time-off consumption to HCM, and only then marks the local request as `APPROVED`. For the take-home SQLite setup, approvals are serialized in-process per `employeeId:locationId` so concurrent approvals for the same balance key cannot over-consume HCM balance.

## Idempotency Support

Retries, browser double-submits, and network timeouts can otherwise create duplicate requests or duplicate approvals. To reduce that risk, the service supports an optional `Idempotency-Key` header on:

- `POST /time-off-requests`
- `POST /time-off-requests/:id/approve`

Behavior:

- Reusing the same key with the same request input replays the original result.
- Reusing the same key with different input returns `409 Conflict`.
- Reusing the same approval key for a different request also returns `409 Conflict`.
- If no `Idempotency-Key` is provided, behavior is unchanged.

Implementation notes:

- Idempotency records are persisted in SQLite in the `IdempotencyKey` table.
- Request comparison is based on a hash of the normalized request body and relevant route params.
- This take-home implementation is designed for a single service instance. In production, cross-instance coordination and stronger idempotency guarantees may require distributed coordination or upstream idempotent APIs.

## Batch Sync And Auditability

`POST /hcm/batch-sync` is designed for full-corpus balance refreshes coming from HCM after events such as annual resets, work anniversary grants, or manual corrections.

Behavior:

- Every batch item is validated with Zod before processing.
- If any item is invalid, the entire batch is rejected with `400 Bad Request`.
- Valid batches upsert `BalanceSnapshot` records by `employeeId + locationId`.
- Synced records are marked with `source = HCM_BATCH` and a fresh `lastSyncedAt`.
- Every batch attempt writes a `SyncLog` record for auditability.

Audit endpoint:

- `GET /sync-logs` returns the latest sync logs first.

Current limitation:

- The batch flow records request-level success or failure, but it does not yet support partial acceptance, resumable imports, or file-based ingestion workflows.

## Initial API Surface

- `GET /health`
- `GET /balances?employeeId=emp-1&locationId=BR-SP`
- `POST /time-off-requests`
- `GET /time-off-requests`
- `GET /time-off-requests/:id`
- `POST /time-off-requests/:id/approve` with optional `Idempotency-Key`
- `POST /time-off-requests/:id/reject`
- `GET /mock-hcm/balances`
- `POST /mock-hcm/time-off`
- `POST /mock-hcm/batch-balances`
- `POST /hcm/batch-sync`
- `GET /sync-logs`
