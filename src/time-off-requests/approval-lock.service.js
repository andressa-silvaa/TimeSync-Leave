const { Injectable } = require('@nestjs/common');

class ApprovalLockService {
  constructor() {
    this.locks = new Map();
  }

  // This in-memory lock serializes approvals per employee/location key.
  // It is acceptable for this SQLite take-home because the app runs as a single process,
  // but production should replace it with cross-process coordination.
  async withLock(key, callback) {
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

Injectable()(ApprovalLockService);
Reflect.defineMetadata('design:paramtypes', [], ApprovalLockService);

module.exports = {
  ApprovalLockService,
};
