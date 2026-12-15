const { z } = require('zod');
const { optionalPaginationQuery } = require('./common');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const updateUserRoleSchema = z.object({
  role: z.enum(['admin', 'staff']),
});

const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

const listUsersQuerySchema = z.object({
  ...optionalPaginationQuery,
  role: z.enum(['admin', 'staff']).optional(),
  isActive: z.enum(['true', 'false']).optional(),
});

module.exports = {
  registerSchema,
  loginSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
  listUsersQuerySchema,
};
