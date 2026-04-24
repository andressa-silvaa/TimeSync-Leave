const { Injectable } = require('@nestjs/common');
const { PrismaClient } = require('@prisma/client');

class PrismaService extends PrismaClient {
  constructor() {
    super({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

Injectable()(PrismaService);
Reflect.defineMetadata('design:paramtypes', [], PrismaService);

module.exports = {
  PrismaService,
};
