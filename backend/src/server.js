const app = require('./app');
const config = require('./config/env');

const server = app.listen(config.port, () => {
  console.log(`[Server] Event Management API listening on port ${config.port} (${config.nodeEnv})`);
});

process.on('SIGTERM', () => {
  console.log('[Server] SIGTERM received, shutting down gracefully...');
  server.close(() => process.exit(0));
});
