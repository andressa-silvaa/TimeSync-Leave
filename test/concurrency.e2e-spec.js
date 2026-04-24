const request = require('supertest');
const { closeTestApp, createTestApp } = require('./helpers/test-app');
const { resetTestState } = require('./helpers/test-db');
const { getMockHcmBalance, seedHcmBalances } = require('./helpers/hcm-test-helpers');

jest.setTimeout(30000);

describe('Concurrency e2e', () => {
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

  it('two concurrent approvals on the same balance key only allow one success', async () => {
    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 10,
        hcmVersion: 'wd-v1',
      },
    ]);

    const requestA = await createTimeOffRequest({ days: 7 });
    const requestB = await createTimeOffRequest({ days: 7 });

    const [responseA, responseB] = await Promise.all([
      request(context.httpServer).post(`/time-off-requests/${requestA.id}/approve`),
      request(context.httpServer).post(`/time-off-requests/${requestB.id}/approve`),
    ]);

    const statuses = [responseA.status, responseB.status].sort((left, right) => left - right);
    expect(statuses).toEqual([200, 409]);

    const persistedRequests = await context.prisma.timeOffRequest.findMany({
      where: {
        id: {
          in: [requestA.id, requestB.id],
        },
      },
    });

    const approvedCount = persistedRequests.filter((item) => item.status === 'APPROVED').length;
    const failedCount = persistedRequests.filter((item) => item.status === 'FAILED').length;

    expect(approvedCount).toBe(1);
    expect(failedCount).toBe(1);
    expect(
      persistedRequests.some((item) => item.failureReason === 'INSUFFICIENT_HCM_BALANCE'),
    ).toBe(true);

    const hcmBalance = await getMockHcmBalance(context.httpServer, 'emp-1', 'BR-SP');
    expect(hcmBalance.availableDays).toBe(3);

    const localBalance = await getLocalBalance('emp-1', 'BR-SP');
    expect(localBalance.availableDays).toBe(3);
    expect(localBalance.source).toBe('HCM_REALTIME');
  });

  it('two concurrent approvals for different balance keys both succeed', async () => {
    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 10,
        hcmVersion: 'wd-v1',
      },
      {
        employeeId: 'emp-2',
        locationId: 'US-NY',
        availableDays: 8,
        hcmVersion: 'sap-v1',
      },
    ]);

    const requestA = await createTimeOffRequest({
      employeeId: 'emp-1',
      locationId: 'BR-SP',
      days: 7,
    });
    const requestB = await createTimeOffRequest({
      employeeId: 'emp-2',
      locationId: 'US-NY',
      days: 4,
    });

    const [responseA, responseB] = await Promise.all([
      request(context.httpServer).post(`/time-off-requests/${requestA.id}/approve`),
      request(context.httpServer).post(`/time-off-requests/${requestB.id}/approve`),
    ]);

    expect(responseA.status).toBe(200);
    expect(responseB.status).toBe(200);

    const balanceA = await getMockHcmBalance(context.httpServer, 'emp-1', 'BR-SP');
    const balanceB = await getMockHcmBalance(context.httpServer, 'emp-2', 'US-NY');

    expect(balanceA.availableDays).toBe(3);
    expect(balanceB.availableDays).toBe(4);
  });

  it('two concurrent approvals for the same request do not approve it twice', async () => {
    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 10,
        hcmVersion: 'wd-v1',
      },
    ]);

    const createdRequest = await createTimeOffRequest({ days: 7 });

    const [responseA, responseB] = await Promise.all([
      request(context.httpServer).post(`/time-off-requests/${createdRequest.id}/approve`),
      request(context.httpServer).post(`/time-off-requests/${createdRequest.id}/approve`),
    ]);

    const statuses = [responseA.status, responseB.status].sort((left, right) => left - right);
    expect(statuses).toEqual([200, 409]);

    const persistedRequest = await context.prisma.timeOffRequest.findUnique({
      where: { id: createdRequest.id },
    });

    expect(persistedRequest.status).toBe('APPROVED');
    expect(persistedRequest.hcmReferenceId).toMatch(/^mock-hcm-/);
    expect(context.hcmService.timeOffRequests).toHaveLength(1);

    const hcmBalance = await getMockHcmBalance(context.httpServer, 'emp-1', 'BR-SP');
    expect(hcmBalance.availableDays).toBe(3);
  });

  it('local balance snapshot matches final HCM balance after concurrent approvals', async () => {
    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 10,
        hcmVersion: 'wd-v1',
      },
    ]);

    const requestA = await createTimeOffRequest({ days: 7 });
    const requestB = await createTimeOffRequest({ days: 7 });

    await Promise.all([
      request(context.httpServer).post(`/time-off-requests/${requestA.id}/approve`),
      request(context.httpServer).post(`/time-off-requests/${requestB.id}/approve`),
    ]);

    const hcmBalance = await getMockHcmBalance(context.httpServer, 'emp-1', 'BR-SP');
    const localBalance = await getLocalBalance('emp-1', 'BR-SP');

    expect(localBalance.availableDays).toBe(hcmBalance.availableDays);
    expect(localBalance.hcmVersion).toBe(hcmBalance.hcmVersion);
  });
});
