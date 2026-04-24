const { badRequest } = require('./errors');

class ZodValidationPipe {
  constructor(schema) {
    this.schema = schema;
  }

  transform(value) {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      throw badRequest('Validation failed', result.error.flatten());
    }

    return result.data;
  }
}

module.exports = {
  ZodValidationPipe,
};
