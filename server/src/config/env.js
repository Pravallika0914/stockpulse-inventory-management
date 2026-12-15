const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const mongodbUri = process.env.MONGODB_URI || (nodeEnv === 'test' ? '' : 'mongodb://127.0.0.1:27017/smart_inventory');
const jwtSecret =
  process.env.JWT_SECRET ||
  (nodeEnv === 'test' ? 'test-jwt-secret-key-at-least-32-chars' : '');

if (nodeEnv === 'production') {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable must be set in production');
  }
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable must be set in production');
  }
}

const env = {
  nodeEnv,
  port: Number(process.env.PORT) || 5000,
  mongodbUri,
  jwtSecret: jwtSecret || 'dev-only-insecure-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = env;
