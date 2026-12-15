const env = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/db');
const logger = require('./utils/logger');
const app = require('./app');

async function startServer() {
  try {
    await connectDatabase(env.mongodbUri);

    const server = app.listen(env.port, () => {
      logger.info('Server listening', {
        port: env.port,
        env: env.nodeEnv,
      });
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}, shutting down gracefully`);
      server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    logger.error('Failed to start server', { error: err.message, stack: err.stack });
    process.exit(1);
  }
}

startServer();
