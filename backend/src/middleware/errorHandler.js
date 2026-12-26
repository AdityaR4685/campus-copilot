import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
}

export function errorHandler(err, _req, res, _next) {
  const isAppError = err instanceof AppError;
  const statusCode = isAppError ? err.statusCode : 500;
  const code = isAppError ? err.code : 'INTERNAL_ERROR';

  // Never leak stack traces or internal database credentials in responses
  if (statusCode >= 500) {
    console.error('[CampusCopilot API Error]', {
      code,
      message: err?.message,
      ...(env.nodeEnv === 'development' ? { stack: err?.stack } : {}),
    });
  }

  const safeMessage =
    statusCode >= 500 && !isAppError && env.nodeEnv === 'production'
      ? 'An unexpected server error occurred. Please try again.'
      : err?.message || 'An unexpected error occurred.';

  res.status(statusCode).json({
    error: {
      code,
      message: safeMessage,
      ...(isAppError && err.details ? { details: err.details } : {}),
    },
  });
}
