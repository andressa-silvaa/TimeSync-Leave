const { z } = require('zod');

const balanceQuerySchema = z.object({
  employeeId: z.string().trim().min(1, 'employeeId is required'),
  locationId: z.string().trim().min(1, 'locationId is required'),
});

module.exports = {
  balanceQuerySchema,
};
