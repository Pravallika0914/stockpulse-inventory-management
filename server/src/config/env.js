const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const mongodbUri =
  process.env.MONGODB_URI || (nodeEnv === 'test' ? '' : 'mongodb://127.0.0.1:27017/smart_inventory');
const jwtSecret =
  process.env.JWT_SECRET ||
  (nodeEnv === 'test' ? 'test-jwt-secret-key-at-least-32-chars' : '');

if (nodeEnv === 'production') {
  if (!process.env.MONGODB_URI || process.env.MONGODB_URI.includes('<db_password>')) {
    throw new Error('A valid persistent MONGODB_URI environment variable must be set in production');
  }
  if (
    !process.env.JWT_SECRET ||
    process.env.JWT_SECRET.startsWith('replace-with-') ||
    process.env.JWT_SECRET.startsWith('dev-only-')
  ) {
    throw new Error('A strong JWT_SECRET environment variable must be set in production');
  }
  if (!process.env.CLIENT_ORIGIN) {
    throw new Error('CLIENT_ORIGIN environment variable must be set in production');
  }
}

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const env = {
  nodeEnv,
  port: Number(process.env.PORT) || 5000,
  mongodbUri,
  jwtSecret: jwtSecret || 'dev-only-insecure-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  allowedOrigins,
  allowVercelPreviews: process.env.CORS_ALLOW_VERCEL_PREVIEWS === 'true',
  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = env;
