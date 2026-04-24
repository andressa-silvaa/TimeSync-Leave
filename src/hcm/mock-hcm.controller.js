const { Body, Controller, Get, Post, Query } = require('@nestjs/common');
const { success } = require('../common/http-response');
const { badRequest, notFound } = require('../common/errors');
const { ZodValidationPipe } = require('../common/zod-validation.pipe');
const { HcmService } = require('./hcm.service');
const {
  hcmBalanceQuerySchema,
  hcmBatchBalancesSchema,
  hcmTimeOffSchema,
} = require('./hcm.schema');

class MockHcmController {
  constructor(hcmService) {
    this.hcmService = hcmService;
  }

  async getBalance(query) {
    const balance = await this.hcmService.getBalance(query.employeeId, query.locationId);

    if (!balance) {
      throw notFound('Mock HCM balance not found for the provided employee and location.');
    }

    return success(balance);
  }

  async createTimeOff(body) {
    const result = await this.hcmService.createTimeOffRequest(body);

    if (!result.accepted) {
      throw badRequest('Mock HCM time-off request was rejected.', result);
    }

    return success(result);
  }

  async batchBalances(body) {
    return success(await this.hcmService.batchUpsertBalances(body));
  }
}

Reflect.defineMetadata('design:paramtypes', [HcmService], MockHcmController);
Query(new ZodValidationPipe(hcmBalanceQuerySchema))(MockHcmController.prototype, 'getBalance', 0);
Get('balances')(MockHcmController.prototype, 'getBalance', Object.getOwnPropertyDescriptor(MockHcmController.prototype, 'getBalance'));
Body(new ZodValidationPipe(hcmTimeOffSchema))(MockHcmController.prototype, 'createTimeOff', 0);
Post('time-off')(MockHcmController.prototype, 'createTimeOff', Object.getOwnPropertyDescriptor(MockHcmController.prototype, 'createTimeOff'));
Body(new ZodValidationPipe(hcmBatchBalancesSchema))(MockHcmController.prototype, 'batchBalances', 0);
Post('batch-balances')(MockHcmController.prototype, 'batchBalances', Object.getOwnPropertyDescriptor(MockHcmController.prototype, 'batchBalances'));
Controller('mock-hcm')(MockHcmController);

module.exports = {
  MockHcmController,
};
