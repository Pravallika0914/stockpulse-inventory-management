const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const TokenBlacklist = require('../models/TokenBlacklist');
const { UnauthorizedError, ForbiddenError } = require('../utils/errors');

async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid authorization header');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedError('Authentication token is required');
    }

    const payload = jwt.verify(token, env.jwtSecret);

    if (payload.jti) {
      const revoked = await TokenBlacklist.exists({ jti: payload.jti });
      if (revoked) {
        throw new UnauthorizedError('Token has been revoked');
      }
    }

    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedError('User account is inactive or no longer exists');
    }

    if (typeof payload.tokenVersion === 'number' && payload.tokenVersion !== user.tokenVersion) {
      throw new UnauthorizedError('Session has expired. Please sign in again');
    }

    req.user = user;
    req.auth = payload;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
      return next(new UnauthorizedError('Invalid or expired authentication token'));
    }
    return next(err);
  }
}

function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError(`Access restricted to: ${allowedRoles.join(', ')}`));
    }
    return next();
  };
}

module.exports = {
  authenticate,
  authorize,
};
