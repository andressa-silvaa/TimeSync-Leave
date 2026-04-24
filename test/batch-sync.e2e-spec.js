const request = require('supertest');
const { closeTestApp, createTestApp } = require('./helpers/test-app');
const { resetTestState } = require('./helpers/test-db');

jest.setTimeout(30000);

describe('Batch sync e2e', () => {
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

  async function getLocalBalance(employeeId, locationId) {
    const response = await request(context.httpServer)
      .get('/balances')
      .query({ employeeId, locationId })
      .expect(200);

    return response.body.data;
  }

  async function getSyncLogs() {
    const response = await request(context.httpServer)
      .get('/sync-logs')
      .expect(200);

    return response.body.data;
  }

  async function wait(ms) {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  it('POST /hcm/batch-sync updates balance snapshot and GET /balances returns it', async () => {
    const batchPayload = [
      {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 12,
        hcmVersion: 'wd-42',
      },
    ];

    const syncResponse = await request(context.httpServer)
      .post('/hcm/batch-sync')
      .send(batchPayload)
      .expect(200);

    expect(syncResponse.body.success).toBe(true);
    expect(syncResponse.body.data.syncedCount).toBe(1);
    expect(syncResponse.body.data.snapshots[0].source).toBe('HCM_BATCH');

    const balanceResponse = await getLocalBalance('emp-1', 'BR-SP');

    expect(balanceResponse.availableDays).toBe(12);
    expect(balanceResponse.source).toBe('HCM_BATCH');
  });

  it('valid batch updates multiple balance snapshots', async () => {
    const response = await request(context.httpServer)
      .post('/hcm/batch-sync')
      .send([
        {
          employeeId: 'emp-1',
          locationId: 'BR-SP',
          availableDays: 12,
          hcmVersion: 'wd-v1',
        },
        {
          employeeId: 'emp-2',
          locationId: 'US-NY',
          availableDays: 18,
          hcmVersion: 'sap-v1',
        },
      ])
      .expect(200);

    expect(response.body.data.syncedCount).toBe(2);

    const balanceA = await getLocalBalance('emp-1', 'BR-SP');
    const balanceB = await getLocalBalance('emp-2', 'US-NY');

    expect(balanceA.availableDays).toBe(12);
    expect(balanceB.availableDays).toBe(18);
    expect(balanceA.source).toBe('HCM_BATCH');
    expect(balanceB.source).toBe('HCM_BATCH');
  });

  it('batch updates existing snapshot instead of duplicating', async () => {
    await context.prisma.balanceSnapshot.create({
      data: {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        availableDays: 5,
        source: 'MANUAL',
        hcmVersion: 'old-v1',
        lastSyncedAt: new Date('2026-05-01T00:00:00.000Z'),
      },
    });

    await request(context.httpServer)
      .post('/hcm/batch-sync')
      .send([
        {
          employeeId: 'emp-1',
          locationId: 'BR-SP',
          availableDays: 14,
          hcmVersion: 'wd-v7',
        },
      ])
      .expect(200);

    const snapshots = await context.prisma.balanceSnapshot.findMany({
      where: {
        employeeId: 'emp-1',
        locationId: 'BR-SP',
      },
    });

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].availableDays).toBe(14);
    expect(snapshots[0].source).toBe('HCM_BATCH');
    expect(snapshots[0].hcmVersion).toBe('wd-v7');
  });

  it('invalid batch item rejects the entire batch', async () => {
    const response = await request(context.httpServer)
      .post('/hcm/batch-sync')
      .send([
        {
          employeeId: 'emp-1',
          locationId: 'BR-SP',
          availableDays: 10,
        },
        {
          employeeId: 'emp-2',
          locationId: '',
          availableDays: -1,
        },
      ])
      .expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('BAD_REQUEST');

    const snapshotCount = await context.prisma.balanceSnapshot.count();
    expect(snapshotCount).toBe(0);
  });

  it('failed batch creates FAILED SyncLog', async () => {
    await request(context.httpServer)
      .post('/hcm/batch-sync')
      .send([
        {
          employeeId: 'emp-1',
          locationId: '',
          availableDays: -1,
        },
      ])
      .expect(400);

    const logs = await getSyncLogs();

    expect(logs[0].type).toBe('HCM_BATCH');
    expect(logs[0].status).toBe('FAILED');
    expect(logs[0].message).toContain('Batch validation failed');
  });

  it('successful batch creates SUCCESS SyncLog', async () => {
    await request(context.httpServer)
      .post('/hcm/batch-sync')
      .send([
        {
          employeeId: 'emp-1',
          locationId: 'BR-SP',
          availableDays: 12,
        },
        {
          employeeId: 'emp-2',
          locationId: 'US-NY',
          availableDays: 7,
        },
      ])
      .expect(200);

    const logs = await getSyncLogs();

    expect(logs[0].type).toBe('HCM_BATCH');
    expect(logs[0].status).toBe('SUCCESS');
    expect(logs[0].message).toContain('Processed 2 HCM batch balance record(s) successfully.');
  });

  it('GET /sync-logs returns latest logs first', async () => {
    await request(context.httpServer)
      .post('/hcm/batch-sync')
      .send([
        {
          employeeId: 'emp-1',
          locationId: '',
          availableDays: -1,
        },
      ])
      .expect(400);

    await wait(20);

    await request(context.httpServer)
      .post('/hcm/batch-sync')
      .send([
        {
          employeeId: 'emp-1',
          locationId: 'BR-SP',
          availableDays: 9,
        },
      ])
      .expect(200);

    const logs = await getSyncLogs();

    expect(logs[0].status).toBe('SUCCESS');
    expect(logs[1].status).toBe('FAILED');
  });
});
