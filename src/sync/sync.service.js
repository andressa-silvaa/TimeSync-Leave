const { Injectable, InternalServerErrorException } = require('@nestjs/common');
const { badRequest } = require('../common/errors');
const { PrismaService } = require('../database/prisma.service');
const { error } = require('../common/http-response');
const { batchSyncSchema } = require('./sync.schema');

class SyncService {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async batchSync(balances) {
    const validationResult = batchSyncSchema.safeParse(balances);

    if (!validationResult.success) {
      const validationDetails = validationResult.error.flatten();

      await this.prisma.syncLog.create({
        data: {
          type: 'HCM_BATCH',
          status: 'FAILED',
          message: `Batch validation failed: ${JSON.stringify(validationDetails)}`,
        },
      });

      throw badRequest('Batch validation failed.', validationDetails);
    }

    const syncedAt = new Date();

    try {
      const validBalances = validationResult.data;

      return await this.prisma.$transaction(async (tx) => {
        const snapshots = [];

        for (const entry of validBalances) {
          const snapshot = await tx.balanceSnapshot.upsert({
            where: {
              employeeId_locationId: {
                employeeId: entry.employeeId,
                locationId: entry.locationId,
              },
            },
            create: {
              employeeId: entry.employeeId,
              locationId: entry.locationId,
              availableDays: entry.availableDays,
              source: 'HCM_BATCH',
              hcmVersion: entry.hcmVersion || null,
              lastSyncedAt: syncedAt,
            },
            update: {
              availableDays: entry.availableDays,
              source: 'HCM_BATCH',
              hcmVersion: entry.hcmVersion || null,
              lastSyncedAt: syncedAt,
            },
          });

          snapshots.push(snapshot);
        }

        const syncLog = await tx.syncLog.create({
          data: {
            type: 'HCM_BATCH',
            status: 'SUCCESS',
            message: `Processed ${snapshots.length} HCM batch balance record(s) successfully.`,
          },
        });

        return {
          syncedCount: snapshots.length,
          lastSyncedAt: syncedAt,
          snapshots,
          syncLog,
        };
      });
    } catch (syncError) {
      await this.prisma.syncLog.create({
        data: {
          type: 'HCM_BATCH',
          status: 'FAILED',
          message: `Batch sync processing failed: ${syncError.message}`,
        },
      });

      throw new InternalServerErrorException(
        error('SYNC_FAILED', 'Failed to synchronize balances from HCM batch.'),
      );
    }
  }

  async listSyncLogs() {
    return this.prisma.syncLog.findMany({
      orderBy: [
        {
          createdAt: 'desc',
        },
        {
          id: 'desc',
        },
      ],
    });
  }
}

Injectable()(SyncService);
Reflect.defineMetadata('design:paramtypes', [PrismaService], SyncService);

module.exports = {
  SyncService,
};
