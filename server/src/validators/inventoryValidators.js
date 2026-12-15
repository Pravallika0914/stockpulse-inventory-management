const { z } = require('zod');
const { objectIdSchema, optionalPaginationQuery } = require('./common');

const adjustInventorySchema = z.object({
  productId: objectIdSchema,
  warehouseId: objectIdSchema,
  quantityDelta: z.coerce
    .number()
    .int('Quantity delta must be an integer')
    .refine((val) => val !== 0, 'Quantity delta cannot be zero'),
  type: z.enum(['RESTOCK', 'ADJUSTMENT']).optional(),
  reorderPoint: z.preprocess(
    (v) => (v === null || v === undefined || v === '' ? null : Number(v)),
    z.number().int().min(0).nullable()
  ).optional(),
  reason: z.string().trim().max(500).optional().default(''),
});

const transferStockSchema = z
  .object({
    productId: objectIdSchema,
    fromWarehouseId: objectIdSchema,
    toWarehouseId: objectIdSchema,
    quantity: z.coerce.number().int().min(1, 'Transfer quantity must be at least 1'),
    reason: z.string().trim().max(500).optional().default(''),
  })
  .refine((data) => data.fromWarehouseId !== data.toWarehouseId, {
    message: 'Source and destination warehouses must be different',
    path: ['toWarehouseId'],
  });

const listInventoryQuerySchema = z.object({
  ...optionalPaginationQuery,
  warehouseId: objectIdSchema.optional(),
  productId: objectIdSchema.optional(),
  category: z.string().trim().max(80).optional(),
  lowStockOnly: z.enum(['true', 'false']).optional(),
  outOfStockOnly: z.enum(['true', 'false']).optional(),
});

const listMovementsQuerySchema = z.object({
  ...optionalPaginationQuery,
  warehouseId: objectIdSchema.optional(),
  productId: objectIdSchema.optional(),
  orderId: objectIdSchema.optional(),
  type: z
    .enum(['RESTOCK', 'ADJUSTMENT', 'TRANSFER_OUT', 'TRANSFER_IN', 'RESERVE', 'RELEASE', 'FULFILL'])
    .optional(),
});

module.exports = {
  adjustInventorySchema,
  transferStockSchema,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
};
