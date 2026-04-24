const { Module } = require('@nestjs/common');
const { BalancesController } = require('./balances.controller');
const { BalancesService } = require('./balances.service');

class BalancesModule {}

Module({
  controllers: [BalancesController],
  providers: [BalancesService],
  exports: [BalancesService],
})(BalancesModule);

module.exports = {
  BalancesModule,
};
