const { Body, Controller, Get, Headers, HttpCode, Param, Post } = require('@nestjs/common');
const { success } = require('../common/http-response');
const { ZodValidationPipe } = require('../common/zod-validation.pipe');
const { createTimeOffRequestSchema } = require('./time-off-requests.schema');
const { TimeOffRequestsService } = require('./time-off-requests.service');

class TimeOffRequestsController {
  constructor(timeOffRequestsService) {
    this.timeOffRequestsService = timeOffRequestsService;
  }

  async create(body, idempotencyKey) {
    const request = await this.timeOffRequestsService.create(body, idempotencyKey);
    return success(request);
  }

  async list() {
    const requests = await this.timeOffRequestsService.list();
    return success(requests);
  }

  async getById(id) {
    const request = await this.timeOffRequestsService.getById(id);
    return success(request);
  }

  async approve(id, idempotencyKey) {
    const request = await this.timeOffRequestsService.approve(id, idempotencyKey);
    return success(request);
  }

  async reject(id) {
    const request = await this.timeOffRequestsService.reject(id);
    return success(request);
  }
}

Reflect.defineMetadata('design:paramtypes', [TimeOffRequestsService], TimeOffRequestsController);
Body(new ZodValidationPipe(createTimeOffRequestSchema))(TimeOffRequestsController.prototype, 'create', 0);
Headers('idempotency-key')(TimeOffRequestsController.prototype, 'create', 1);
Post()(TimeOffRequestsController.prototype, 'create', Object.getOwnPropertyDescriptor(TimeOffRequestsController.prototype, 'create'));
Get()(TimeOffRequestsController.prototype, 'list', Object.getOwnPropertyDescriptor(TimeOffRequestsController.prototype, 'list'));
Param('id')(TimeOffRequestsController.prototype, 'getById', 0);
Get(':id')(TimeOffRequestsController.prototype, 'getById', Object.getOwnPropertyDescriptor(TimeOffRequestsController.prototype, 'getById'));
Param('id')(TimeOffRequestsController.prototype, 'approve', 0);
Headers('idempotency-key')(TimeOffRequestsController.prototype, 'approve', 1);
HttpCode(200)(TimeOffRequestsController.prototype, 'approve', Object.getOwnPropertyDescriptor(TimeOffRequestsController.prototype, 'approve'));
Post(':id/approve')(TimeOffRequestsController.prototype, 'approve', Object.getOwnPropertyDescriptor(TimeOffRequestsController.prototype, 'approve'));
Param('id')(TimeOffRequestsController.prototype, 'reject', 0);
HttpCode(200)(TimeOffRequestsController.prototype, 'reject', Object.getOwnPropertyDescriptor(TimeOffRequestsController.prototype, 'reject'));
Post(':id/reject')(TimeOffRequestsController.prototype, 'reject', Object.getOwnPropertyDescriptor(TimeOffRequestsController.prototype, 'reject'));
Controller('time-off-requests')(TimeOffRequestsController);

module.exports = {
  TimeOffRequestsController,
};
