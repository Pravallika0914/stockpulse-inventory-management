const { z } = require('zod');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const objectIdSchema = z
  .string({ required_error: 'Identifier is required' })
  .regex(objectIdRegex, 'Invalid MongoDB ObjectId format');

const idParamsSchema = z.object({
  id: objectIdSchema,
});

const optionalPaginationQuery = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  sortBy: z.string().trim().max(40).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  search: z.string().trim().max(120).optional(),
};

module.exports = {
  objectIdSchema,
  idParamsSchema,
  optionalPaginationQuery,
};
