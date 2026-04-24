const { Module } = require('@nestjs/common');
const { HcmClient } = require('./hcm.client');
const { MockHcmController } = require('./mock-hcm.controller');
const { HcmService } = require('./hcm.service');

class HcmModule {}

Module({
  controllers: [MockHcmController],
  providers: [HcmService, HcmClient],
  exports: [HcmService, HcmClient],
})(HcmModule);

module.exports = {
  HcmModule,
};
