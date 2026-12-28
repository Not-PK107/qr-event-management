const config = require('../config/env');

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`
  });
}

function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';

  if (statusCode >= 500) {
    console.error('[Error]', err);
  }

  const payload = {
    success: false,
    code,
    message: err.message || 'An unexpected error occurred'
  };

  if (err.details) {
    payload.details = err.details;
  }
  if (config.nodeEnv !== 'production' && statusCode >= 500 && err.stack) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}

module.exports = {
  notFoundHandler,
  errorHandler
};
