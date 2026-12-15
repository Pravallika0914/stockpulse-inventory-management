const { z } = require('zod');
const { optionalPaginationQuery } = require('./common');

const createWarehouseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Warehouse code must be at least 2 characters')
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, hyphens, and underscores')
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, 'Warehouse name is required').max(140),
  address: z.string().trim().min(3, 'Address is required').max(250),
  city: z.string().trim().min(2, 'City is required').max(80),
  state: z.string().trim().max(80).optional().default(''),
  country: z.string().trim().max(80).optional().default('USA'),
  capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1').optional().default(10000),
  contactEmail: z
    .union([z.string().trim().email('Invalid contact email'), z.literal('')])
    .optional()
    .default(''),
  isActive: z.boolean().optional().default(true),
});

const updateWarehouseSchema = createWarehouseSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

const listWarehousesQuerySchema = z.object({
  ...optionalPaginationQuery,
  city: z.string().trim().max(80).optional(),
  isActive: z.enum(['true', 'false']).optional(),
});

module.exports = {
  createWarehouseSchema,
  updateWarehouseSchema,
  listWarehousesQuerySchema,
};
