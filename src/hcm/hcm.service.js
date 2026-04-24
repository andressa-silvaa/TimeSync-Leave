const { Injectable } = require('@nestjs/common');

class HcmService {
  constructor() {
    this.reset();
    this.delayMs = 15;
  }

  async getBalance(employeeId, locationId) {
    this.assertNoSimulatedError(employeeId, locationId);
    await this.delay();

    const key = this.buildBalanceKey(employeeId, locationId);
    return this.balanceStore.get(key) || null;
  }

  async createTimeOffRequest(payload) {
    this.assertNoSimulatedError(payload.employeeId, payload.locationId);
    await this.delay();

    const key = this.buildBalanceKey(payload.employeeId, payload.locationId);
    const currentBalance = this.balanceStore.get(key);

    if (!currentBalance) {
      return {
        accepted: false,
        failureReason: 'HCM_EMPLOYEE_LOCATION_NOT_FOUND',
        balance: null,
      };
    }

    if (currentBalance.availableDays < payload.days) {
      return {
        accepted: false,
        failureReason: 'INSUFFICIENT_HCM_BALANCE',
        balance: {
          ...currentBalance,
          source: 'HCM_REALTIME',
          lastSyncedAt: new Date().toISOString(),
        },
      };
    }

    const updatedBalance = {
      ...currentBalance,
      availableDays: Number((currentBalance.availableDays - payload.days).toFixed(2)),
      source: 'HCM_REALTIME',
      hcmVersion: this.nextVersion(currentBalance.hcmVersion),
      lastSyncedAt: new Date().toISOString(),
    };

    this.balanceStore.set(key, updatedBalance);

    const reference = {
      referenceId: `mock-hcm-${this.timeOffRequests.length + 1}`,
      accepted: true,
      submittedAt: new Date().toISOString(),
      balance: updatedBalance,
      payload,
    };

    this.timeOffRequests.push(reference);
    return reference;
  }

  async batchUpsertBalances(entries) {
    const syncedAt = new Date().toISOString();

    const balances = entries.map((entry, index) => {
      this.assertNoSimulatedError(entry.employeeId, entry.locationId);

      const value = {
        employeeId: entry.employeeId,
        locationId: entry.locationId,
        availableDays: entry.availableDays,
        source: 'HCM_BATCH',
        hcmVersion: entry.hcmVersion || `mock-batch-${index + 1}`,
        lastSyncedAt: syncedAt,
      };

      this.balanceStore.set(this.buildBalanceKey(entry.employeeId, entry.locationId), value);
      return value;
    });

    return {
      count: balances.length,
      balances,
      syncedAt,
    };
  }

  reset() {
    this.balanceStore = new Map();
    this.timeOffRequests = [];
  }

  buildBalanceKey(employeeId, locationId) {
    return `${employeeId}:${locationId}`;
  }

  assertNoSimulatedError(employeeId, locationId) {
    if (employeeId === 'emp-hcm-error' || locationId === 'ERR-HCM') {
      throw new Error('Mock HCM upstream error');
    }
  }

  nextVersion(currentVersion) {
    if (!currentVersion) {
      return 'mock-v1';
    }

    const versionMatch = /^(.*-v)(\d+)$/.exec(currentVersion);

    if (!versionMatch) {
      return `${currentVersion}-v2`;
    }

    return `${versionMatch[1]}${Number(versionMatch[2]) + 1}`;
  }

  async delay() {
    if (!this.delayMs) {
      return;
    }

    await new Promise((resolve) => {
      setTimeout(resolve, this.delayMs);
    });
  }
}

Injectable()(HcmService);
Reflect.defineMetadata('design:paramtypes', [], HcmService);

module.exports = {
  HcmService,
};
