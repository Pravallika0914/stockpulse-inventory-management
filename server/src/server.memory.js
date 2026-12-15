const { MongoMemoryServer } = require('mongodb-memory-server');
const env = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/db');
const { seedDatabase } = require('./seed/seedData');
const logger = require('./utils/logger');
const app = require('./app');

async function startInMemoryServer() {
  if (env.nodeEnv === 'production') {
    throw new Error(
      'In-memory MongoDB is strictly for testing/local evaluation and cannot run in production. Configure MONGODB_URI and run server.js instead.'
    );
  }

  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await connectDatabase(uri);
  await seedDatabase();

  const server = app.listen(env.port, () => {
    logger.info('Server listening with in-memory MongoDB', {
      port: env.port,
      uri,
    });
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down in-memory server`);
    server.close(async () => {
      await disconnectDatabase();
      await mongod.stop();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startInMemoryServer().catch((err) => {
  logger.error('Failed to start in-memory server', { error: err.message, stack: err.stack });
  process.exit(1);
});
