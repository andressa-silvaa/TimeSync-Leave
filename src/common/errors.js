const {
  BadRequestException,
  BadGatewayException,
  ConflictException,
  NotFoundException,
  NotImplementedException,
} = require('@nestjs/common');
const { error } = require('./http-response');

function badRequest(message, details) {
  return new BadRequestException(error('BAD_REQUEST', message, details));
}

function conflict(message, details) {
  return new ConflictException(error('CONFLICT', message, details));
}

function badGateway(message, details) {
  return new BadGatewayException(error('BAD_GATEWAY', message, details));
}

function notFound(message) {
  return new NotFoundException(error('NOT_FOUND', message));
}

function notImplemented(message) {
  return new NotImplementedException(error('NOT_IMPLEMENTED', message));
}

module.exports = {
  badRequest,
  conflict,
  badGateway,
  notFound,
  notImplemented,
};
