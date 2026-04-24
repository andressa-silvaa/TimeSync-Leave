require('reflect-metadata');

const { Module } = require('@nestjs/common');
const { BalancesModule } = require('./balances/balances.module');
const { DatabaseModule } = require('./database/database.module');
const { HealthModule } = require('./health/health.module');
const { HcmModule } = require('./hcm/hcm.module');
const { SyncModule } = require('./sync/sync.module');
const { TimeOffRequestsModule } = require('./time-off-requests/time-off-requests.module');

class AppModule {}

Module({
  imports: [
    DatabaseModule,
    HealthModule,
    BalancesModule,
    HcmModule,
    TimeOffRequestsModule,
    SyncModule,
  ],
})(AppModule);

module.exports = {
  AppModule,
};
