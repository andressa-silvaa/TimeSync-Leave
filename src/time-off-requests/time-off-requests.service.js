const { Injectable } = require('@nestjs/common');
const { PrismaService } = require('../database/prisma.service');
const { badGateway, conflict, notFound } = require('../common/errors');
const { HcmClient } = require('../hcm/hcm.client');
const { ApprovalLockService } = require('./approval-lock.service');
const { IdempotencyService } = require('./idempotency.service');

class TimeOffRequestsService {
  constructor(prisma, hcmClient, approvalLockService, idempotencyService) {
    this.prisma = prisma;
    this.hcmClient = hcmClient;
    this.approvalLockService = approvalLockService;
    this.idempotencyService = idempotencyService;
  }

  async create(payload, idempotencyKey) {
    return this.idempotencyService.execute({
      key: idempotencyKey,
      method: 'POST',
      path: '/time-off-requests',
      requestData: {
        body: payload,
      },
      successStatus: 201,
      execute: async () => this.createRequest(payload),
    });
  }

  async list() {
    return this.prisma.timeOffRequest.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async getById(id) {
    const request = await this.prisma.timeOffRequest.findUnique({
      where: { id },
    });

    if (!request) {
      throw notFound('Time-off request not found.');
    }

    return request;
  }

  async approve(id, idempotencyKey) {
    return this.idempotencyService.execute({
      key: idempotencyKey,
      method: 'POST',
      path: '/time-off-requests/:id/approve',
      requestData: {
        params: {
          id,
        },
      },
      successStatus: 200,
      execute: async () => this.approveRequest(id),
    });
  }

  async reject(id) {
    await this.getById(id);

    return this.prisma.timeOffRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        failureReason: null,
      },
    });
  }

  async markFailed(id, failureReason) {
    return this.prisma.timeOffRequest.update({
      where: { id },
      data: {
        status: 'FAILED',
        failureReason,
      },
    });
  }

  async upsertBalanceSnapshot(tx, balance) {
    return tx.balanceSnapshot.upsert({
      where: {
        employeeId_locationId: {
          employeeId: balance.employeeId,
          locationId: balance.locationId,
        },
      },
      create: {
        employeeId: balance.employeeId,
        locationId: balance.locationId,
        availableDays: balance.availableDays,
        source: 'HCM_REALTIME',
        hcmVersion: balance.hcmVersion || null,
        lastSyncedAt: new Date(balance.lastSyncedAt || new Date().toISOString()),
      },
      update: {
        availableDays: balance.availableDays,
        source: 'HCM_REALTIME',
        hcmVersion: balance.hcmVersion || null,
        lastSyncedAt: new Date(balance.lastSyncedAt || new Date().toISOString()),
      },
    });
  }

  buildApprovalLockKey(employeeId, locationId) {
    return `${employeeId}:${locationId}`;
  }

  async createRequest(payload) {
    return this.prisma.timeOffRequest.create({
      data: {
        employeeId: payload.employeeId,
        locationId: payload.locationId,
        days: payload.days,
        startDate: payload.startDate,
        endDate: payload.endDate,
        status: 'PENDING',
      },
    });
  }

  async approveRequest(id) {
    const initialRequest = await this.getById(id);
    const lockKey = this.buildApprovalLockKey(initialRequest.employeeId, initialRequest.locationId);

    // SQLite does not give us a practical per-balance row lock in this take-home setup,
    // so we serialize approvals in-process by employee/location and still defer truth to HCM.
    return this.approvalLockService.withLock(lockKey, async () => {
      const request = await this.getById(id);

      if (request.status !== 'PENDING') {
        throw conflict(
          `Only PENDING time-off requests can be approved. Current status is ${request.status}.`,
          {
            requestId: request.id,
            currentStatus: request.status,
          },
        );
      }

      let realtimeBalance;

      try {
        realtimeBalance = await this.hcmClient.getBalance(request.employeeId, request.locationId);
      } catch (approvalError) {
        const failedRequest = await this.markFailed(request.id, 'HCM_REALTIME_BALANCE_ERROR');

        throw badGateway(
          'Failed to validate balance against the HCM realtime source of truth. Request marked as FAILED.',
          {
            requestId: failedRequest.id,
            failureReason: failedRequest.failureReason,
          },
        );
      }

      if (!realtimeBalance) {
        const failedRequest = await this.markFailed(request.id, 'HCM_EMPLOYEE_LOCATION_NOT_FOUND');

        throw conflict(
          'HCM does not contain the provided employee and location combination. Request marked as FAILED.',
          {
            requestId: failedRequest.id,
            failureReason: failedRequest.failureReason,
          },
        );
      }

      if (realtimeBalance.availableDays < request.days) {
        const failedRequest = await this.markFailed(request.id, 'INSUFFICIENT_HCM_BALANCE');

        throw conflict(
          'HCM balance is insufficient to approve this time-off request. Request marked as FAILED.',
          {
            requestId: failedRequest.id,
            failureReason: failedRequest.failureReason,
            requestedDays: request.days,
            availableDays: realtimeBalance.availableDays,
          },
        );
      }

      let hcmApproval;

      try {
        hcmApproval = await this.hcmClient.submitTimeOffConsumption({
          requestId: request.id,
          employeeId: request.employeeId,
          locationId: request.locationId,
          days: request.days,
          startDate: request.startDate,
          endDate: request.endDate,
        });
      } catch (approvalError) {
        const failedRequest = await this.markFailed(request.id, 'HCM_TIME_OFF_SUBMISSION_ERROR');

        throw badGateway(
          'HCM failed while confirming time-off consumption. Request marked as FAILED.',
          {
            requestId: failedRequest.id,
            failureReason: failedRequest.failureReason,
          },
        );
      }

      if (!hcmApproval || !hcmApproval.accepted || !hcmApproval.balance) {
        const failureReason =
          (hcmApproval && hcmApproval.failureReason) || 'HCM_UNEXPECTED_APPROVAL_RESPONSE';
        const failedRequest = await this.markFailed(request.id, failureReason);

        if (
          failureReason === 'INSUFFICIENT_HCM_BALANCE' ||
          failureReason === 'HCM_EMPLOYEE_LOCATION_NOT_FOUND'
        ) {
          throw conflict(
            'HCM rejected the approval request based on current balance data. Request marked as FAILED.',
            {
              requestId: failedRequest.id,
              failureReason: failedRequest.failureReason,
            },
          );
        }

        throw badGateway(
          'HCM returned an unexpected approval response. Request marked as FAILED.',
          {
            requestId: failedRequest.id,
            failureReason: failedRequest.failureReason,
          },
        );
      }

      return this.prisma.$transaction(async (tx) => {
        await this.upsertBalanceSnapshot(tx, hcmApproval.balance);

        return tx.timeOffRequest.update({
          where: { id: request.id },
          data: {
            status: 'APPROVED',
            failureReason: null,
            hcmReferenceId: hcmApproval.referenceId || null,
          },
        });
      });
    });
  }
}

Injectable()(TimeOffRequestsService);
Reflect.defineMetadata('design:paramtypes', [PrismaService, HcmClient, ApprovalLockService, IdempotencyService], TimeOffRequestsService);

module.exports = {
  TimeOffRequestsService,
};
