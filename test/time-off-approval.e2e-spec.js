const request = require('supertest');
const { closeTestApp, createTestApp } = require('./helpers/test-app');
const { resetTestState } = require('./helpers/test-db');
const { getMockHcmBalance, seedHcmBalances } = require('./helpers/hcm-test-helpers');

jest.setTimeout(30000);

describe('Time-off approval e2e', () => {
  let context;

  beforeAll(async () => {
    context = await createTestApp();
  });

  beforeEach(async () => {
    await resetTestState(context.prisma, context.hcmService);
  });

  afterAll(async () => {
    await closeTestApp(context);
  });

  async function createTimeOffRequest(overrides) {
    const payload = {
      employeeId: 'emp-1',
      locationId: 'BR-SP',
      days: 3,
      startDate: '2026-05-10',
      endDate: '2026-05-12',
      ...overrides,
    };

    const response = await request(context.httpServer)
      .post('/time-off-requests')
      .send(payload)
      .expect(201);

    return response.body.data;
  }

  async function getLocalBalance(employeeId, locationId) {
    const response = await request(context.httpServer)
      .get('/balances')
      .query({ employeeId, locationId })
      .expect(200);

    return response.body.data;
  }

  it('POST /time-off-requests/:id/approve succeeds when HCM has enough balance', async () => {
    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 10,
        hcmVersion: 'wd-v1',
      },
    ]);

    const createdRequest = await createTimeOffRequest();

    const approveResponse = await request(context.httpServer)
      .post(`/time-off-requests/${createdRequest.id}/approve`)
      .expect(200);

    expect(approveResponse.body.success).toBe(true);
    expect(approveResponse.body.data.status).toBe('APPROVED');
    expect(approveResponse.body.data.hcmReferenceId).toMatch(/^mock-hcm-/);

    const persistedRequest = await context.prisma.timeOffRequest.findUnique({
      where: { id: createdRequest.id },
    });

    expect(persistedRequest.status).toBe('APPROVED');
    expect(persistedRequest.hcmReferenceId).toMatch(/^mock-hcm-/);

    const balanceResponse = await getLocalBalance('emp-1', 'BR-SP');

    expect(balanceResponse.availableDays).toBe(7);
    expect(balanceResponse.source).toBe('HCM_REALTIME');
    expect(balanceResponse.hcmVersion).toBe('wd-v2');
  });

  it('POST /time-off-requests/:id/approve fails when HCM balance is insufficient', async () => {
    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 2,
        hcmVersion: 'wd-v1',
      },
    ]);

    const createdRequest = await createTimeOffRequest({ days: 3 });

    const approveResponse = await request(context.httpServer)
      .post(`/time-off-requests/${createdRequest.id}/approve`)
      .expect(409);

    expect(approveResponse.body.success).toBe(false);
    expect(approveResponse.body.error.code).toBe('CONFLICT');

    const persistedRequest = await context.prisma.timeOffRequest.findUnique({
      where: { id: createdRequest.id },
    });

    expect(persistedRequest.status).toBe('FAILED');
    expect(persistedRequest.failureReason).toBe('INSUFFICIENT_HCM_BALANCE');
  });

  it('POST /time-off-requests/:id/approve fails when HCM employee/location is invalid', async () => {
    const createdRequest = await createTimeOffRequest({
      employeeId: 'emp-missing',
      locationId: 'BR-RJ',
    });

    const approveResponse = await request(context.httpServer)
      .post(`/time-off-requests/${createdRequest.id}/approve`)
      .expect(409);

    expect(approveResponse.body.success).toBe(false);

    const persistedRequest = await context.prisma.timeOffRequest.findUnique({
      where: { id: createdRequest.id },
    });

    expect(persistedRequest.status).toBe('FAILED');
    expect(persistedRequest.failureReason).toBe('HCM_EMPLOYEE_LOCATION_NOT_FOUND');
  });

  it('POST /time-off-requests/:id/approve fails when the request is already finalized', async () => {
    const statuses = ['APPROVED', 'REJECTED', 'FAILED'];

    for (const status of statuses) {
      const existingRequest = await context.prisma.timeOffRequest.create({
        data: {
          employeeId: `emp-${status.toLowerCase()}`,
          locationId: 'BR-SP',
          days: 1,
          startDate: new Date('2026-05-10'),
          endDate: new Date('2026-05-10'),
          status,
          failureReason: status === 'FAILED' ? 'PREVIOUS_FAILURE' : null,
          hcmReferenceId: status === 'APPROVED' ? 'mock-hcm-existing' : null,
        },
      });

      const approveResponse = await request(context.httpServer)
        .post(`/time-off-requests/${existingRequest.id}/approve`)
        .expect(409);

      expect(approveResponse.body.success).toBe(false);

      const persistedRequest = await context.prisma.timeOffRequest.findUnique({
        where: { id: existingRequest.id },
      });

      expect(persistedRequest.status).toBe(status);
    }
  });

  it('approval fails when local snapshot says enough but HCM says insufficient', async () => {
    await context.prisma.balanceSnapshot.create({
      data: {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 20,
        source: 'HCM_BATCH',
        hcmVersion: 'local-v1',
        lastSyncedAt: new Date('2026-05-01T00:00:00.000Z'),
      },
    });

    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 1,
        hcmVersion: 'wd-v1',
      },
    ]);

    const createdRequest = await createTimeOffRequest({ days: 3 });

    await request(context.httpServer)
      .post(`/time-off-requests/${createdRequest.id}/approve`)
      .expect(409);

    const persistedRequest = await context.prisma.timeOffRequest.findUnique({
      where: { id: createdRequest.id },
    });

    expect(persistedRequest.status).toBe('FAILED');
    expect(persistedRequest.failureReason).toBe('INSUFFICIENT_HCM_BALANCE');
  });

  it('approval may succeed when local snapshot says insufficient but HCM says enough', async () => {
    await context.prisma.balanceSnapshot.create({
      data: {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 1,
        source: 'HCM_BATCH',
        hcmVersion: 'local-v1',
        lastSyncedAt: new Date('2026-05-01T00:00:00.000Z'),
      },
    });

    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 10,
        hcmVersion: 'wd-v1',
      },
    ]);

    const createdRequest = await createTimeOffRequest({ days: 3 });

    const approveResponse = await request(context.httpServer)
      .post(`/time-off-requests/${createdRequest.id}/approve`)
      .expect(200);

    expect(approveResponse.body.data.status).toBe('APPROVED');

    const balanceResponse = await getLocalBalance('emp-1', 'BR-SP');

    expect(balanceResponse.availableDays).toBe(7);
    expect(balanceResponse.source).toBe('HCM_REALTIME');
  });

  it('POST /time-off-requests/:id/approve does not approve when the HCM mock errors', async () => {
    const createdRequest = await createTimeOffRequest({
      employeeId: 'emp-hcm-error',
      locationId: 'BR-SP',
    });

    const approveResponse = await request(context.httpServer)
      .post(`/time-off-requests/${createdRequest.id}/approve`)
      .expect(502);

    expect(approveResponse.body.success).toBe(false);
    expect(approveResponse.body.error.code).toBe('BAD_GATEWAY');

    const persistedRequest = await context.prisma.timeOffRequest.findUnique({
      where: { id: createdRequest.id },
    });

    expect(persistedRequest.status).toBe('FAILED');
    expect(persistedRequest.failureReason).toBe('HCM_REALTIME_BALANCE_ERROR');
  });

  it('behavior without Idempotency-Key still works', async () => {
    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 15,
        hcmVersion: 'wd-v1',
      },
    ]);

    const firstRequest = await createTimeOffRequest({ days: 2 });
    const secondRequest = await createTimeOffRequest({ days: 2 });

    expect(firstRequest.id).not.toBe(secondRequest.id);

    await request(context.httpServer)
      .post(`/time-off-requests/${firstRequest.id}/approve`)
      .expect(200);

    const hcmBalance = await getMockHcmBalance(context.httpServer, 'emp-1', 'BR-SP');
    expect(hcmBalance.availableDays).toBe(13);
  });
});
