const request = require('supertest');
const { closeTestApp, createTestApp } = require('./helpers/test-app');
const { resetTestState } = require('./helpers/test-db');

jest.setTimeout(30000);

describe('Health e2e', () => {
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

  it('GET /health returns service status', async () => {
    const response = await request(context.httpServer)
      .get('/health')
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('ok');
    expect(response.body.data.service).toBe('timesync-leave');
  });
});
