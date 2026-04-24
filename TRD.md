# Technical Requirements Document

## Problem Statement

Employees need a reliable way to request time off through an internal service while the HCM platform remains the authoritative source for leave balances. The system must support local request lifecycle management without creating false confidence that cached balances are safe for final approval decisions.

## Key Requirements

- Expose REST endpoints for health, balances, time-off requests, mock HCM, and batch sync.
- Store time-off requests locally with an explicit lifecycle.
- Store balance snapshots locally as cache only.
- Approvals must validate and consume against the HCM realtime source of truth before local approval is persisted.
- Add defensive concurrency protection for approvals on the same employee and location pair.
- Support idempotent create and approve operations to protect against retries and duplicate submissions.
- Support batch synchronization of HCM balances into local snapshots.
- Audit both successful and failed HCM batch sync attempts.
- Use modular architecture with thin controllers and service-owned business logic.
- Use Prisma with SQLite for local development simplicity.
- Use Zod for request validation.
- Provide executable e2e tests for the initial API surface.

## Non-Goals

- Authentication and authorization.
- Event-driven integrations or queues.
- Advanced reporting or analytics.
- Production-grade distributed concurrency control.

## Personas

- Employee: submits time-off requests through an internal system.
- Manager or approver: reviews and approves or rejects requests.
- HR operations: depends on HCM correctness and auditability.
- Platform engineer: maintains integration reliability and operational traceability.

## Proposed Architecture

- `HealthModule`: service health endpoint.
- `BalancesModule`: reads local balance snapshots.
- `TimeOffRequestsModule`: creates, lists, fetches, rejects, and approves requests with per-balance-key locking.
- `HcmModule`: contains the mock HCM controller, in-memory HCM service, and client abstraction for future outbound integration.
- `SyncModule`: validates batch payloads, upserts local snapshots, and exposes sync log retrieval for audit visibility.
- `PrismaService`: centralizes ORM access and connection lifecycle.
- `ApprovalLockService`: provides an in-memory keyed mutex for SQLite-compatible approval serialization in a single app process.
- `IdempotencyService`: persists idempotency records and replays prior create or approve responses for repeated keys.

## Data Model

### BalanceSnapshot

- Identifies an employee and location pair.
- Stores available days as a snapshot only.
- Tracks source, HCM version, and last sync timestamp.
- Enforces uniqueness on `employeeId + locationId`.

### TimeOffRequest

- Captures request identity, requested days, date range, and lifecycle status.
- Keeps optional HCM reference and failure reason fields for future approval and reconciliation flows.

### SyncLog

- Tracks batch sync attempts and outcomes for operational visibility.
- Stores success and failure audit entries for HCM-driven balance refreshes.

### IdempotencyKey

- Stores the key, normalized operation identity, request hash, response status, and response body for replayable POST requests.
- Prevents duplicate request creation and duplicate approval side effects when clients retry.

## API Overview

- `GET /health`: returns service status.
- `GET /balances`: returns the local cached snapshot for an employee and location.
- `POST /time-off-requests`: creates a new request in `PENDING`.
- `GET /time-off-requests`: lists requests.
- `GET /time-off-requests/:id`: fetches one request.
- `POST /time-off-requests/:id/approve`: validates and consumes against realtime HCM, then marks the request as approved if HCM confirms success.
- `POST /time-off-requests/:id/reject`: marks the request as rejected.
- `GET /mock-hcm/balances`: mock HCM balance lookup.
- `POST /mock-hcm/time-off`: mock HCM time-off submission.
- `POST /mock-hcm/batch-balances`: seeds or updates mock HCM balances in memory.
- `POST /hcm/batch-sync`: writes HCM batch data into local snapshots.
- `GET /sync-logs`: returns latest sync audit records first.

## HCM Source of Truth Strategy

The HCM system is the source of truth for balances. Local balance records are treated strictly as snapshots or cache. Approval must never rely solely on local balance data. The architecture preserves this rule by separating request creation from approval and by introducing an `HcmClient` boundary for future realtime validation.

## Approval Flow

Approval reloads the request, ensures it is still `PENDING`, queries the realtime HCM balance, validates available days, submits time-off consumption to HCM, updates the local snapshot from the HCM response, and only then marks the request as `APPROVED`. HCM-driven failures mark the request as `FAILED` with a clear failure reason.

## Batch Sync Strategy

Batch sync accepts arrays of balances from HCM, validates the full batch before processing, rejects the entire request if any item is invalid, upserts local `BalanceSnapshot` records, stamps `lastSyncedAt`, and labels the source as `HCM_BATCH`. The service records `SyncLog` entries for both successful and failed attempts so refresh history remains auditable.

## Realtime Validation Strategy

Approval always loads the latest request state, queries the HCM realtime balance, validates available days, submits time-off consumption to HCM, and only then marks the request as approved. Local snapshots are refreshed from the HCM approval response and are never used as the authority for approval decisions.

## Concurrency Strategy

The take-home implementation uses an application-layer lock keyed by `employeeId:locationId`. This ensures that only one approval for the same balance domain runs at a time in the current SQLite-friendly single-process deployment model, while approvals for different keys can proceed independently.

In production, this in-memory approach should be replaced by a stronger coordination mechanism based on the real deployment and HCM contract. Viable options include a distributed lock, database row-level locking where supported, idempotency keys, or an HCM-side atomic reservation/consume operation if the upstream API supports it.

## Idempotency Strategy

The service accepts an optional `Idempotency-Key` header on request creation and approval endpoints. The implementation stores an `IdempotencyKey` record keyed by `key + method + normalized path`, along with a hash of the normalized request body and route params. If the same key is retried with the same request, the original result is replayed. If the same key is reused with a different request shape or a different target approval, the service returns a conflict response.

This protects the take-home implementation from common retry scenarios such as client timeouts, duplicate button clicks, and transient network failures. The current design is intentionally simple and optimized for a single-process SQLite setup.

## Failure Handling Strategy

- Request validation failures return structured bad request responses.
- Missing resources return not found responses.
- Batch sync validation or processing failures create failed sync logs and return clear error responses.
- HCM integration failures prevent approval and persist explicit failure reasons on requests.
- Idempotency conflicts return `409 Conflict` without repeating side effects.

## Testing Strategy

- E2E coverage validates the initial REST surface end to end.
- Tests cover health, request creation, request listing, request rejection, approval success and failure paths, batch sync validation, snapshot reads, sync log ordering, concurrent approval scenarios, and idempotent retries.
- Service-oriented module boundaries make later unit tests straightforward.

## Alternatives Considered

- Making the local database authoritative for balances: rejected because it violates the core business rule and creates approval risk.
- Relying only on local snapshots during approval: rejected because cached balances can be stale and unsafe under concurrent approvals.
- Using only an in-memory lock in production: rejected because it would not protect multi-instance deployments.
- Handling retries without persisted idempotency records: rejected because duplicate POST side effects would still be possible after timeouts or client retries.
- Using TypeScript: rejected for this take-home because the requirement is JavaScript only.
- Using Postgres from day one: deferred because SQLite keeps setup lightweight for local execution and tests.
