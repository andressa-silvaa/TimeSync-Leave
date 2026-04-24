const { Module } = require('@nestjs/common');
const { SyncController } = require('./sync.controller');
const { SyncLogsController } = require('./sync-logs.controller');
const { SyncService } = require('./sync.service');

class SyncModule {}

Module({
  controllers: [SyncController, SyncLogsController],
  providers: [SyncService],
  exports: [SyncService],
})(SyncModule);

module.exports = {
  SyncModule,
};
