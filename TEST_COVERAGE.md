# Test Coverage

## Current Test Command

```bash
npm test
```

## Current Passing Test Count

- `27` passing e2e tests

## Test Organization

- `test/health.e2e-spec.js`: health endpoint coverage
- `test/time-off-create.e2e-spec.js`: request creation, listing, and rejection coverage
- `test/time-off-approval.e2e-spec.js`: approval success and failure behavior
- `test/concurrency.e2e-spec.js`: concurrent approval protection
- `test/idempotency.e2e-spec.js`: create and approve idempotency behavior
- `test/batch-sync.e2e-spec.js`: HCM batch sync and sync log audit behavior
- `test/helpers/test-app.js`: shared NestJS app bootstrap/teardown
- `test/helpers/test-db.js`: shared database and HCM reset utility
- `test/helpers/hcm-test-helpers.js`: shared mock HCM seeding and lookup helpers

## Covered Scenarios

### Health Check

- `GET /health` returns service status

Why it matters:
- Confirms the application boots correctly and exposes a baseline operational endpoint.

### Time-Off Request Creation

- Creates a `PENDING` request
- Reuses the same create `Idempotency-Key` safely
- Rejects create idempotency reuse with a different payload
- Behavior without `Idempotency-Key` still works

Why it matters:
- Protects the initial request lifecycle and prevents duplicate requests from retries or double clicks.

### Time-Off Request Reads And Rejection

- Lists requests
- Rejects a request successfully

Why it matters:
- Validates basic request lifecycle operations and read behavior.

### Approval Flow

- Approves a pending request when HCM has enough balance
- Stores `hcmReferenceId`
- Updates the local balance snapshot from HCM
- Fails when HCM balance is insufficient
- Fails when the HCM employee/location does not exist
- Fails when the request is already finalized
- Fails when the HCM mock errors
- Honors HCM as source of truth even when local snapshots disagree

Why it matters:
- Validates the core business rule that approval decisions must be made from realtime HCM state, not cached balances.

### Approval Idempotency

- Reuses the same approve `Idempotency-Key` without consuming HCM twice
- Rejects idempotency key reuse against a different request

Why it matters:
- Prevents duplicated approvals and duplicate HCM consumption during retries and timeouts.

### Approval Concurrency Protection

- Two concurrent approvals on the same balance key only allow one success when the combined requested days exceed HCM balance
- Two concurrent approvals on different balance keys both succeed
- Two concurrent approvals for the same request do not approve twice
- Local balance snapshot matches the final HCM balance after concurrent approvals

Why it matters:
- Confirms the application-level lock protects the take-home SQLite setup from race conditions while preserving HCM as the source of truth.

### Batch Sync And Audit Logs

- Valid batch updates multiple snapshots
- Batch upserts existing snapshots instead of duplicating
- Invalid batch items reject the entire batch
- Failed batches create `FAILED` sync logs
- Successful batches create `SUCCESS` sync logs
- `GET /sync-logs` returns latest logs first

Why it matters:
- Validates the full-corpus HCM refresh path and ensures successful and failed sync attempts are auditable.
