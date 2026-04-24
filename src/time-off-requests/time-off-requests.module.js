const { Module } = require('@nestjs/common');
const { HcmModule } = require('../hcm/hcm.module');
const { ApprovalLockService } = require('./approval-lock.service');
const { IdempotencyService } = require('./idempotency.service');
const { TimeOffRequestsController } = require('./time-off-requests.controller');
const { TimeOffRequestsService } = require('./time-off-requests.service');

class TimeOffRequestsModule {}

Module({
  imports: [HcmModule],
  controllers: [TimeOffRequestsController],
  providers: [TimeOffRequestsService, ApprovalLockService, IdempotencyService],
  exports: [TimeOffRequestsService],
})(TimeOffRequestsModule);

module.exports = {
  TimeOffRequestsModule,
};
