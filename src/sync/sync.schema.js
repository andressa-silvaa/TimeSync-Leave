const { z } = require('zod');

const batchSyncSchema = z.array(
  z.object({
    employeeId: z.string().trim().min(1, 'employeeId is required'),
    locationId: z.string().trim().min(1, 'locationId is required'),
    availableDays: z.coerce.number().min(0, 'availableDays cannot be negative'),
    hcmVersion: z.string().trim().min(1).optional(),
  }),
).min(1, 'At least one balance entry is required');

module.exports = {
  batchSyncSchema,
};
