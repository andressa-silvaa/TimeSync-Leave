const { Body, Controller, HttpCode, Post } = require('@nestjs/common');
const { success } = require('../common/http-response');
const { SyncService } = require('./sync.service');

class SyncController {
  constructor(syncService) {
    this.syncService = syncService;
  }

  async batchSync(body) {
    const result = await this.syncService.batchSync(body);
    return success(result);
  }
}

Reflect.defineMetadata('design:paramtypes', [SyncService], SyncController);
Body()(SyncController.prototype, 'batchSync', 0);
HttpCode(200)(SyncController.prototype, 'batchSync', Object.getOwnPropertyDescriptor(SyncController.prototype, 'batchSync'));
Post('batch-sync')(SyncController.prototype, 'batchSync', Object.getOwnPropertyDescriptor(SyncController.prototype, 'batchSync'));
Controller('hcm')(SyncController);

module.exports = {
  SyncController,
};
