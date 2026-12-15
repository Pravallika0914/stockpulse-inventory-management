const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const TokenBlacklist = require('../models/TokenBlacklist');
const env = require('../config/env');
const {
  ConflictError,
  UnauthorizedError,
  NotFoundError,
  BadRequestError,
} = require('../utils/errors');
const { parsePagination, buildPaginationMeta, escapeRegex } = require('../utils/pagination');

const SALT_ROUNDS = 12;

function signAccessToken(user) {
  const jti = crypto.randomUUID();
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      tokenVersion: user.tokenVersion,
      jti,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

async function registerUser({ name, email, password }) {
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role: 'staff',
  });

  const token = signAccessToken(user);
  return { user, token };
}

async function loginUser({ email, password }) {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  if (!user.isActive) {
    throw new UnauthorizedError('Your account has been deactivated. Contact an administrator');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const token = signAccessToken(user);
  return { user: user.toJSON(), token };
}

async function logoutUser(userId, authPayload) {
  await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } });

  if (authPayload && authPayload.jti && authPayload.exp) {
    await TokenBlacklist.findOneAndUpdate(
      { jti: authPayload.jti },
      {
        jti: authPayload.jti,
        expiresAt: new Date(authPayload.exp * 1000),
      },
      { upsert: true }
    );
  }
}

async function listUsers(query) {
  const { page, limit, skip, sort } = parsePagination(query, {
    defaultLimit: 10,
    allowedSortFields: ['name', 'email', 'role', 'createdAt', 'isActive'],
    defaultSortBy: 'createdAt',
    defaultSortOrder: 'desc',
  });

  const filter = {};
  if (query.role) {
    filter.role = query.role;
  }
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === 'true';
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort(sort).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    items: users,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

async function updateUserRole(targetUserId, role, actorId) {
  if (String(targetUserId) === String(actorId) && role !== 'admin') {
    throw new BadRequestError('Administrators cannot demote their own account');
  }

  const user = await User.findByIdAndUpdate(
    targetUserId,
    { $set: { role }, $inc: { tokenVersion: 1 } },
    { new: true, runValidators: true }
  );

  if (!user) {
    throw new NotFoundError('User');
  }

  return user;
}

async function updateUserStatus(targetUserId, isActive, actorId) {
  if (String(targetUserId) === String(actorId) && !isActive) {
    throw new BadRequestError('You cannot deactivate your own account');
  }

  const user = await User.findByIdAndUpdate(
    targetUserId,
    { $set: { isActive }, $inc: { tokenVersion: 1 } },
    { new: true, runValidators: true }
  );

  if (!user) {
    throw new NotFoundError('User');
  }

  return user;
}

module.exports = {
  registerUser,
  loginUser,
  logoutUser,
  listUsers,
  updateUserRole,
  updateUserStatus,
};
