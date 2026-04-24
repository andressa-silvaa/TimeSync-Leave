process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test.db';

const { PrismaClient } = require('@prisma/client');
const { Test } = require('@nestjs/testing');
const { HcmService } = require('../../src/hcm/hcm.service');

async function createTestApp() {
  const { AppModule } = require('../../src/app.module');

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication();
  await app.init();

  const prisma = new PrismaClient();
  await prisma.$connect();

  const hcmService = app.get(HcmService);

  return {
    app,
    prisma,
    hcmService,
    httpServer: app.getHttpServer(),
  };
}

async function closeTestApp(context) {
  if (context && context.app) {
    await context.app.close();
  }

  if (context && context.prisma) {
    await context.prisma.$disconnect();
  }
}

module.exports = {
  createTestApp,
  closeTestApp,
};
