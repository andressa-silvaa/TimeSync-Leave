const { Controller, Get, Query } = require('@nestjs/common');
const { success } = require('../common/http-response');
const { ZodValidationPipe } = require('../common/zod-validation.pipe');
const { BalancesService } = require('./balances.service');
const { balanceQuerySchema } = require('./balances.schema');

class BalancesController {
  constructor(balancesService) {
    this.balancesService = balancesService;
  }

  async getBalance(query) {
    const snapshot = await this.balancesService.getSnapshot(query);
    return success(snapshot);
  }
}

Reflect.defineMetadata('design:paramtypes', [BalancesService], BalancesController);
Query(new ZodValidationPipe(balanceQuerySchema))(BalancesController.prototype, 'getBalance', 0);
Get()(BalancesController.prototype, 'getBalance', Object.getOwnPropertyDescriptor(BalancesController.prototype, 'getBalance'));
Controller('balances')(BalancesController);

module.exports = {
  BalancesController,
};
