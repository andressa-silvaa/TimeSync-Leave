const { Module } = require('@nestjs/common');
const { HealthController } = require('./health.controller');
const { HealthService } = require('./health.service');

class HealthModule {}

Module({
  controllers: [HealthController],
  providers: [HealthService],
})(HealthModule);

module.exports = {
  HealthModule,
};
