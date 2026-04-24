const { Injectable } = require('@nestjs/common');
const { HcmService } = require('./hcm.service');

class HcmClient {
  constructor(hcmService) {
    this.hcmService = hcmService;
  }

  // This adapter is the seam where future outbound HTTP integration will live.
  async getBalance(employeeId, locationId) {
    return await this.hcmService.getBalance(employeeId, locationId);
  }

  async createTimeOffRequest(payload) {
    return await this.hcmService.createTimeOffRequest(payload);
  }

  async submitTimeOffConsumption(payload) {
    return await this.createTimeOffRequest(payload);
  }

  async batchBalances(entries) {
    return await this.hcmService.batchUpsertBalances(entries);
  }
}

Injectable()(HcmClient);
Reflect.defineMetadata('design:paramtypes', [HcmService], HcmClient);

module.exports = {
  HcmClient,
};
