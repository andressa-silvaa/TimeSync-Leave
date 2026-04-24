const crypto = require('crypto');
const { HttpException, Injectable, InternalServerErrorException } = require('@nestjs/common');
const { PrismaService } = require('../database/prisma.service');
const { conflict } = require('../common/errors');
const { error } = require('../common/http-response');

class IdempotencyService {
  constructor(prisma) {
    this.prisma = prisma;
    this.locks = new Map();
  }

  async execute(options) {
    if (!options.key) {
      return options.execute();
    }

    return this.withKeyLock(options.key, async () => {
      const existingForKey = await this.prisma.idempotencyKey.findFirst({
        where: {
          key: options.key,
        },
        orderBy: {
          createdAt: 'asc',
        },
      });

      if (
        existingForKey &&
        (existingForKey.method !== options.method || existingForKey.path !== options.path)
      ) {
        throw conflict('Idempotency-Key cannot be reused for a different operation.', {
          key: options.key,
          existingMethod: existingForKey.method,
          existingPath: existingForKey.path,
        });
      }

      const requestHash = this.buildRequestHash(options.requestData);
      const record = await this.prisma.idempotencyKey.findUnique({
        where: {
          key_method_path: {
            key: options.key,
            method: options.method,
            path: options.path,
          },
        },
      });

      if (record) {
        if (record.requestHash !== requestHash) {
          throw conflict('Idempotency-Key was already used with a different request payload.', {
            key: options.key,
            method: options.method,
            path: options.path,
          });
        }

        return this.replay(record);
      }

      const createdRecord = await this.prisma.idempotencyKey.create({
        data: {
          key: options.key,
          method: options.method,
          path: options.path,
          requestHash,
          responseStatus: 102,
          responseBody: JSON.stringify({
            pending: true,
          }),
        },
      });

      try {
        const result = await options.execute();

        await this.prisma.idempotencyKey.update({
          where: {
            id: createdRecord.id,
          },
          data: {
            responseStatus: options.successStatus,
            responseBody: this.serialize(result),
          },
        });

        return result;
      } catch (operationError) {
        const replayableError = this.toReplayableError(operationError);

        await this.prisma.idempotencyKey.update({
          where: {
            id: createdRecord.id,
          },
          data: {
            responseStatus: replayableError.status,
            responseBody: this.serialize(replayableError.body),
          },
        });

        throw replayableError.originalError;
      }
    });
  }

  replay(record) {
    if (record.responseStatus === 102) {
      throw conflict('An operation with this Idempotency-Key is already in progress.', {
        key: record.key,
        method: record.method,
        path: record.path,
      });
    }

    const parsedBody = JSON.parse(record.responseBody);

    if (record.responseStatus >= 400) {
      throw new HttpException(parsedBody, record.responseStatus);
    }

    return parsedBody;
  }

  buildRequestHash(value) {
    return crypto.createHash('sha256').update(this.serialize(value)).digest('hex');
  }

  serialize(value) {
    return JSON.stringify(this.normalize(value));
  }

  normalize(value) {
    if (value instanceof Date) {
      return value.toISOString();
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.normalize(item));
    }

    if (value && typeof value === 'object') {
      const sortedKeys = Object.keys(value).sort();
      const normalized = {};

      for (const key of sortedKeys) {
        normalized[key] = this.normalize(value[key]);
      }

      return normalized;
    }

    return value;
  }

  toReplayableError(operationError) {
    if (operationError instanceof HttpException) {
      return {
        status: operationError.getStatus(),
        body: operationError.getResponse(),
        originalError: operationError,
      };
    }

    const body = error('INTERNAL_SERVER_ERROR', 'Unexpected error during idempotent operation.');
    const originalError = new InternalServerErrorException(body);

    return {
      status: 500,
      body,
      originalError,
    };
  }

  async withKeyLock(key, callback) {
    const release = await this.acquire(key);

    try {
      return await callback();
    } finally {
      release();
    }
  }

  async acquire(key) {
    let entry = this.locks.get(key);

    if (!entry) {
      entry = {
        locked: false,
        waiters: [],
      };
      this.locks.set(key, entry);
    }

    if (entry.locked) {
      await new Promise((resolve) => {
        entry.waiters.push(resolve);
      });
    }

    entry.locked = true;

    let released = false;

    return () => {
      if (released) {
        return;
      }

      released = true;

      const nextWaiter = entry.waiters.shift();

      if (nextWaiter) {
        nextWaiter();
        return;
      }

      entry.locked = false;
      this.locks.delete(key);
    };
  }
}

Injectable()(IdempotencyService);
Reflect.defineMetadata('design:paramtypes', [PrismaService], IdempotencyService);

module.exports = {
  IdempotencyService,
};
