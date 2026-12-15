const { z } = require('zod');
const { optionalPaginationQuery } = require('./common');

const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(2, 'SKU must be at least 2 characters')
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, 'SKU may only contain letters, numbers, hyphens, and underscores')
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, 'Product name is required').max(160),
  description: z.string().trim().max(2000).optional().default(''),
  category: z.string().trim().min(2, 'Category is required').max(80),
  unit: z.string().trim().min(1).max(30).optional().default('pcs'),
  unitPrice: z.coerce.number().min(0, 'Unit price cannot be negative'),
  costPrice: z.coerce.number().min(0, 'Cost price cannot be negative').optional().default(0),
  reorderPoint: z.coerce.number().int().min(0, 'Reorder point must be >= 0').optional().default(10),
  isActive: z.boolean().optional().default(true),
});

const updateProductSchema = createProductSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

const listProductsQuerySchema = z.object({
  ...optionalPaginationQuery,
  category: z.string().trim().max(80).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
});

module.exports = {
  createProductSchema,
  updateProductSchema,
  listProductsQuerySchema,
};
