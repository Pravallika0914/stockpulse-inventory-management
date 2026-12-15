const { z } = require('zod');
const { objectIdSchema, optionalPaginationQuery } = require('./common');

const orderItemInputSchema = z.object({
  productId: objectIdSchema,
  warehouseId: objectIdSchema,
  quantity: z.coerce.number().int().min(1, 'Item quantity must be at least 1'),
});

const createOrderSchema = z.object({
  customerName: z.string().trim().min(2, 'Customer name is required').max(140),
  customerEmail: z.string().trim().email('Valid customer email is required').toLowerCase(),
  shippingAddress: z.string().trim().min(5, 'Shipping address is required').max(400),
  notes: z.string().trim().max(1000).optional().default(''),
  items: z.array(orderItemInputSchema).min(1, 'Order must contain at least one item').max(50),
});

const updateOrderStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED']),
  note: z.string().trim().max(500).optional().default(''),
});

const cancelOrderSchema = z.object({
  reason: z.string().trim().max(500).optional().default('Cancelled by operator'),
});

const listOrdersQuerySchema = z.object({
  ...optionalPaginationQuery,
  status: z
    .enum(['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'])
    .optional(),
  warehouseId: objectIdSchema.optional(),
  dateFrom: z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  dateTo: z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
});

module.exports = {
  createOrderSchema,
  updateOrderStatusSchema,
  cancelOrderSchema,
  listOrdersQuerySchema,
};
