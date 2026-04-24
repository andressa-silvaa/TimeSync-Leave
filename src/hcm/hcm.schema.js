const { z } = require('zod');

const hcmBalanceQuerySchema = z.object({
  employeeId: z.string().trim().min(1, 'employeeId is required'),
  locationId: z.string().trim().min(1, 'locationId is required'),
});

const hcmTimeOffSchema = z.object({
  employeeId: z.string().trim().min(1, 'employeeId is required'),
  locationId: z.string().trim().min(1, 'locationId is required'),
  days: z.coerce.number().positive('days must be greater than zero'),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  requestId: z.string().trim().min(1).optional(),
}).superRefine((value, ctx) => {
  if (value.endDate < value.startDate) {
    ctx.addIssue({
      code: 'custom',
      path: ['endDate'],
      message: 'endDate must be greater than or equal to startDate',
    });
  }
});

const hcmBatchBalancesSchema = z.array(
  z.object({
    employeeId: z.string().trim().min(1, 'employeeId is required'),
    locationId: z.string().trim().min(1, 'locationId is required'),
    availableDays: z.coerce.number().min(0, 'availableDays cannot be negative'),
    hcmVersion: z.string().trim().min(1).optional(),
  }),
).min(1, 'At least one balance is required');

module.exports = {
  hcmBalanceQuerySchema,
  hcmTimeOffSchema,
  hcmBatchBalancesSchema,
};
