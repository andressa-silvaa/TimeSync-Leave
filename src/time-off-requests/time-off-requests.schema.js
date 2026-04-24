const { z } = require('zod');

const createTimeOffRequestSchema = z.object({
  employeeId: z.string().trim().min(1, 'employeeId is required'),
  locationId: z.string().trim().min(1, 'locationId is required'),
  days: z.coerce.number().positive('days must be greater than zero'),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
}).superRefine((value, ctx) => {
  if (value.endDate < value.startDate) {
    ctx.addIssue({
      code: 'custom',
      path: ['endDate'],
      message: 'endDate must be greater than or equal to startDate',
    });
  }
});

module.exports = {
  createTimeOffRequestSchema,
};
