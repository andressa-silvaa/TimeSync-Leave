const { Controller, Get } = require('@nestjs/common');
const { success } = require('../common/http-response');
const { HealthService } = require('./health.service');

class HealthController {
  constructor(healthService) {
    this.healthService = healthService;
  }

  getHealth() {
    return success(this.healthService.getStatus());
  }
}

Reflect.defineMetadata('design:paramtypes', [HealthService], HealthController);
Get()(HealthController.prototype, 'getHealth', Object.getOwnPropertyDescriptor(HealthController.prototype, 'getHealth'));
Controller('health')(HealthController);

module.exports = {
  HealthController,
};
