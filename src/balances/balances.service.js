const { Injectable } = require('@nestjs/common');
const { PrismaService } = require('../database/prisma.service');
const { notFound } = require('../common/errors');

class BalancesService {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async getSnapshot(query) {
    const snapshot = await this.prisma.balanceSnapshot.findUnique({
      where: {
        employeeId_locationId: {
          employeeId: query.employeeId,
          locationId: query.locationId,
        },
      },
    });

    if (!snapshot) {
      throw notFound('Balance snapshot not found for the provided employee and location.');
    }

    return snapshot;
  }
}

Injectable()(BalancesService);
Reflect.defineMetadata('design:paramtypes', [PrismaService], BalancesService);

module.exports = {
  BalancesService,
};
