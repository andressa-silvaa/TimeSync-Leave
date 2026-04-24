const request = require('supertest');
const { closeTestApp, createTestApp } = require('./helpers/test-app');
const { resetTestState } = require('./helpers/test-db');
const { getMockHcmBalance, seedHcmBalances } = require('./helpers/hcm-test-helpers');

jest.setTimeout(30000);

describe('Idempotency e2e', () => {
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

  async function approveTimeOffRequest(id, idempotencyKey, expectedStatus = 200) {
    const apiRequest = request(context.httpServer).post(`/time-off-requests/${id}/approve`);

    if (idempotencyKey) {
      apiRequest.set('Idempotency-Key', idempotencyKey);
    }

    return apiRequest.expect(expectedStatus);
  }

  it('reusing the same Idempotency-Key on create returns the same request', async () => {
    const key = 'create-request-key-1';
    const payload = {
      employeeId: 'emp-1',
      locationId: 'BR-SP',
      days: 2,
      startDate: '2026-05-10',
      endDate: '2026-05-11',
    };

    const firstResponse = await request(context.httpServer)
      .post('/time-off-requests')
      .set('Idempotency-Key', key)
      .send(payload)
      .expect(201);

    const secondResponse = await request(context.httpServer)
      .post('/time-off-requests')
      .set('Idempotency-Key', key)
      .send(payload)
      .expect(201);

    expect(secondResponse.body).toEqual(firstResponse.body);

    const requests = await context.prisma.timeOffRequest.findMany();
    expect(requests).toHaveLength(1);
  });

  it('reusing the same Idempotency-Key with a different create payload returns 409', async () => {
    const key = 'create-request-key-2';

    await request(context.httpServer)
      .post('/time-off-requests')
      .set('Idempotency-Key', key)
      .send({
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        days: 2,
        startDate: '2026-05-10',
        endDate: '2026-05-11',
      })
      .expect(201);

    const response = await request(context.httpServer)
      .post('/time-off-requests')
      .set('Idempotency-Key', key)
      .send({
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        days: 4,
        startDate: '2026-05-10',
        endDate: '2026-05-13',
      })
      .expect(409);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('CONFLICT');
  });

  it('reusing the same Idempotency-Key on approve does not consume HCM balance twice', async () => {
    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 10,
        hcmVersion: 'wd-v1',
      },
    ]);

    const createdRequest = await createTimeOffRequest();
    const idempotencyKey = 'approve-request-key-1';

    const firstResponse = await approveTimeOffRequest(createdRequest.id, idempotencyKey);
    const secondResponse = await approveTimeOffRequest(createdRequest.id, idempotencyKey);

    expect(secondResponse.body).toEqual(firstResponse.body);
    expect(context.hcmService.timeOffRequests).toHaveLength(1);

    const hcmBalance = await getMockHcmBalance(context.httpServer, 'emp-1', 'BR-SP');
    expect(hcmBalance.availableDays).toBe(7);
  });

  it('reusing the same Idempotency-Key on a different request returns 409', async () => {
    await seedHcmBalances(context.httpServer, [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 20,
        hcmVersion: 'wd-v1',
      },
    ]);

    const requestA = await createTimeOffRequest({ days: 3 });
    const requestB = await createTimeOffRequest({ days: 2 });
    const idempotencyKey = 'approve-request-key-2';

    await approveTimeOffRequest(requestA.id, idempotencyKey);

    const response = await approveTimeOffRequest(requestB.id, idempotencyKey, 409);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('CONFLICT');
  });
});
