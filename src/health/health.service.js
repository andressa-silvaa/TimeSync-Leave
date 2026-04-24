const { Injectable } = require('@nestjs/common');

class HealthService {
  getStatus() {
    return {
      status: 'ok',
      service: 'timesync-leave',
      timestamp: new Date().toISOString(),
    };
  }
}

Injectable()(HealthService);
Reflect.defineMetadata('design:paramtypes', [], HealthService);

module.exports = {
  HealthService,
};
