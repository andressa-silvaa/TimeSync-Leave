const { Controller, Get } = require('@nestjs/common');
const { success } = require('../common/http-response');
const { SyncService } = require('./sync.service');

class SyncLogsController {
  constructor(syncService) {
    this.syncService = syncService;
  }

  async list() {
    const logs = await this.syncService.listSyncLogs();
    return success(logs);
  }
}

Reflect.defineMetadata('design:paramtypes', [SyncService], SyncLogsController);
Get()(SyncLogsController.prototype, 'list', Object.getOwnPropertyDescriptor(SyncLogsController.prototype, 'list'));
Controller('sync-logs')(SyncLogsController);

module.exports = {
  SyncLogsController,
};
