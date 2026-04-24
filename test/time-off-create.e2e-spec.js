const request = require('supertest');
const { closeTestApp, createTestApp } = require('./helpers/test-app');
const { resetTestState } = require('./helpers/test-db');

jest.setTimeout(30000);

describe('Time-off create e2e', () => {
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

  it('POST /time-off-requests creates a PENDING request', async () => {
    const payload = {
      employeeId: 'emp-1',
      locationId: 'BR-SP',
      days: 3,
      startDate: '2026-05-10',
      endDate: '2026-05-12',
    };

    const response = await request(context.httpServer)
      .post('/time-off-requests')
      .send(payload)
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(response.body.data.employeeId).toBe(payload.employeeId);
    expect(response.body.data.status).toBe('PENDING');
  });

  it('GET /time-off-requests lists requests', async () => {
    await context.prisma.timeOffRequest.create({
      data: {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        days: 2,
        startDate: new Date('2026-05-10'),
        endDate: new Date('2026-05-11'),
        status: 'PENDING',
      },
    });

    const response = await request(context.httpServer)
      .get('/time-off-requests')
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].employeeId).toBe('emp-1');
  });

  it('POST /time-off-requests/:id/reject changes status to REJECTED', async () => {
    const created = await context.prisma.timeOffRequest.create({
      data: {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        days: 1,
        startDate: new Date('2026-05-10'),
        endDate: new Date('2026-05-10'),
        status: 'PENDING',
      },
    });

    const response = await request(context.httpServer)
      .post(`/time-off-requests/${created.id}/reject`)
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('REJECTED');
  });
});
