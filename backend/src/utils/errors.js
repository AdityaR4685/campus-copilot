export class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} statusCode
   * @param {string} code
   * @param {unknown} [details]
   */
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) =>
  new AppError(message, 400, 'BAD_REQUEST', details);

export const unauthorized = (message = 'Authentication required') =>
  new AppError(message, 401, 'UNAUTHORIZED');

export const forbidden = (message = 'You do not have permission to access this resource') =>
  new AppError(message, 403, 'FORBIDDEN');

export const notFound = (message = 'Resource not found') =>
  new AppError(message, 404, 'NOT_FOUND');

export const configurationError = (missingKeys = []) =>
  new AppError(
    `Server configuration incomplete. Missing required environment variable(s): ${missingKeys.join(', ')}. Check backend/.env and README.md.`,
    503,
    'CONFIGURATION_ERROR',
    { missing: missingKeys }
  );

export const serviceUnavailable = (message, details) =>
  new AppError(message, 503, 'SERVICE_UNAVAILABLE', details);
